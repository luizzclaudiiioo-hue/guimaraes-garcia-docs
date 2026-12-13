import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { lerExtras } from "./prazos.js";
import { pecaPorId } from "./pecas.js";
import { prazoDaPublicacao } from "./prazoPublicacao.js";

// Dados que a página inicial, Prazos e Publicações usam juntos: as publicações da última busca
// no DJEN, as marcadas como lidas, as escolhas de prazo (salvas no servidor quando ele tem banco)
// e a calculadora. Assim, trocar de tela não perde nada.

// localStorage pode falhar (aba anônima, bloqueio do navegador): o app segue sem ele.
export function ler(chave, padrao, area = "local") {
  try { const s = area === "sessao" ? sessionStorage : localStorage; const v = s.getItem(chave); return v === null ? padrao : JSON.parse(v); } catch { return padrao; }
}
export function gravar(chave, valor, area = "local") {
  try { (area === "sessao" ? sessionStorage : localStorage).setItem(chave, JSON.stringify(valor)); } catch { /* ignora */ }
}

export function isoLocal(d) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function diasAtras(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoLocal(d);
}
function textoPlano(html) {
  const doc = new DOMParser().parseFromString(String(html).replace(/<br\s*\/?>/gi, "\n"), "text/html");
  return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
}

const Contexto = createContext(null);
export const useDados = () => useContext(Contexto);

export function DadosProvider({ children }) {
  // Escolhas de prazo
  const [prazoPadrao, setPrazoPadraoBruto] = useState(() => ler("pub_prazo_padrao", 5));
  const [prazos, setPrazos] = useState(() => ler("pub_prazos", {})); // { id: { dias, dobro, corridos, semSuspensao, peca } }
  const [feriadosTexto, setFeriadosTextoBruto] = useState(() => ler("pub_feriados", ""));
  const extras = useMemo(() => lerExtras(feriadosTexto), [feriadosTexto]);

  // Calculadora (a mesma na página inicial e em Prazos)
  const [calc, setCalc] = useState(() => ({ data: isoLocal(new Date()), dias: ler("pub_prazo_padrao", 5) || 15, dobro: false, corridos: false, semSuspensao: false, peca: "" }));

  // Busca no DJEN: a última fica guardada nesta sessão do navegador.
  const ultima = ler("pub_ultima_busca", null, "sessao");
  const [oab, setOab] = useState(() => ler("pub_oab", ""));
  const [uf, setUf] = useState(() => ler("pub_uf", "SP"));
  const [inicio, setInicio] = useState(() => ultima?.inicio || diasAtras(7));
  const [fim, setFim] = useState(() => ultima?.fim || isoLocal(new Date()));
  const [lista, setLista] = useState(() => ultima?.lista || null);
  const [totalDjen, setTotalDjen] = useState(() => ultima?.total || 0);
  const [incompleto, setIncompleto] = useState(() => !!ultima?.incompleto);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [lidas, setLidas] = useState(() => ler("pub_lidas", {}));

  async function buscar(periodo = {}) {
    const p = { oab, uf, inicio, fim, ...periodo };
    if (!String(p.oab).trim() || String(p.uf).trim().length !== 2) return;
    setCarregando(true); setErro("");
    gravar("pub_oab", p.oab); gravar("pub_uf", p.uf);
    try {
      const res = await fetch(`/api/publicacoes?${new URLSearchParams(p)}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || `Erro na consulta (${res.status}). Tente de novo.`);
      const nova = data.publicacoes.map((x) => ({ ...x, texto: textoPlano(x.texto) }));
      const total = data.total || data.publicacoes.length;
      setLista(nova); setTotalDjen(total); setIncompleto(!!data.incompleto);
      setInicio(p.inicio); setFim(p.fim);
      gravar("pub_ultima_busca", { inicio: p.inicio, fim: p.fim, lista: nova, total, incompleto: !!data.incompleto }, "sessao");
    } catch (e) {
      setErro(e.message); setLista(null); setIncompleto(false);
    } finally {
      setCarregando(false);
    }
  }

  function alternarLida(id) {
    setLidas((prev) => {
      const novo = { ...prev };
      if (novo[id]) delete novo[id]; else novo[id] = true;
      gravar("pub_lidas", novo);
      return novo;
    });
  }

  // Mudanças ainda não confirmadas pelo servidor (sobrevivem a recarregar a página e à falta de
  // internet): ids de publicações e se o padrão ou os feriados mudaram.
  const pendentes = useRef(ler("pub_prazos_pendentes", { prazos: {}, prazoPadrao: false, feriados: false }));
  const [versaoPendente, setVersaoPendente] = useState(0);
  function marcarPendente(f) {
    f(pendentes.current);
    gravar("pub_prazos_pendentes", pendentes.current);
    setVersaoPendente((v) => v + 1);
  }
  const setPrazoPadrao = (v) => { setPrazoPadraoBruto(v); gravar("pub_prazo_padrao", v); marcarPendente((x) => { x.prazoPadrao = true; }); };
  const setFeriadosTexto = (v) => { setFeriadosTextoBruto(v); gravar("pub_feriados", v); marcarPendente((x) => { x.feriados = true; }); };

  function mudarPrazo(id, campo, valor) {
    setPrazos((prev) => {
      const item = { ...prev[id], [campo]: valor };
      // "corridos" guarda também o false: é a escolha de contar em dias úteis uma publicação penal.
      if (valor === undefined || (valor === false && campo !== "corridos") || valor === "") delete item[campo];
      // Escolher a peça preenche dias e contagem; mudar um deles à mão desfaz a peça.
      if (campo === "peca") { const pc = pecaPorId(valor); if (pc) { item.dias = pc.dias; item.corridos = !!pc.corridos; } }
      else if ((campo === "dias" || campo === "corridos") && item.peca) { const pc = pecaPorId(item.peca); if (!pc || item.dias !== pc.dias || !!item.corridos !== pc.corridos) delete item.peca; }
      if (!item.corridos) delete item.semSuspensao;
      const novo = { ...prev, [id]: item };
      if (!Object.keys(item).length) delete novo[id];
      gravar("pub_prazos", novo);
      return novo;
    });
    marcarPendente((x) => { x.prazos[id] = true; });
  }

  // Escolhas de prazo guardadas no servidor (valem em todos os aparelhos); sem servidor, só no navegador.
  // Cada publicação é gravada separadamente: o servidor junta as mudanças de cada aparelho, em vez
  // de um aparelho gravar a lista inteira por cima do outro.
  // nuvem: carregando | ok | local (banco não configurado) | erro
  const [nuvem, setNuvem] = useState("carregando");
  const estadoRef = useRef({});
  estadoRef.current = { prazos, prazoPadrao, feriadosTexto };

  // Junta o que veio do servidor com o que ainda está pendente neste aparelho.
  function aplicarDoServidor(d) {
    if (!d) return;
    const pend = pendentes.current, local = estadoRef.current;
    const prazosNovos = { ...(d.prazos || {}) };
    for (const id of Object.keys(pend.prazos)) {
      if (local.prazos[id]) prazosNovos[id] = local.prazos[id]; else delete prazosNovos[id];
    }
    setPrazos(prazosNovos); gravar("pub_prazos", prazosNovos);
    if (!pend.prazoPadrao) { setPrazoPadraoBruto(d.prazoPadrao ?? 5); gravar("pub_prazo_padrao", d.prazoPadrao ?? 5); }
    if (!pend.feriados) { setFeriadosTextoBruto(d.feriados || ""); gravar("pub_feriados", d.feriados || ""); }
  }

  async function baixarDoServidor() {
    try {
      const res = await fetch("/api/prazos");
      if (res.status === 501) { setNuvem("local"); return false; }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error();
      if (data.dados) aplicarDoServidor(data.dados);
      else marcarPendente((x) => { // servidor vazio: envia o que está neste aparelho
        for (const id of Object.keys(estadoRef.current.prazos)) x.prazos[id] = true;
        x.prazoPadrao = true; x.feriados = true;
      });
      setNuvem("ok");
      return true;
    } catch {
      setNuvem("erro");
      return false;
    }
  }

  const enviando = useRef(false);
  async function enviarPendentes() {
    const pend = pendentes.current, local = estadoRef.current;
    const ids = Object.keys(pend.prazos);
    if (enviando.current || (!ids.length && !pend.prazoPadrao && !pend.feriados)) return;
    enviando.current = true;
    const enviado = JSON.stringify(pend);
    const corpo = { prazos: Object.fromEntries(ids.map((id) => [id, local.prazos[id] || null])) };
    if (pend.prazoPadrao) corpo.prazoPadrao = local.prazoPadrao;
    if (pend.feriados) corpo.feriados = local.feriadosTexto;
    try {
      const res = await fetch("/api/prazos", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      if (res.status === 501) { setNuvem("local"); return; }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error();
      // Só limpa o que não mudou de novo enquanto o pedido ia e voltava.
      if (JSON.stringify(pendentes.current) === enviado) pendentes.current = { prazos: {}, prazoPadrao: false, feriados: false };
      else {
        const antes = JSON.parse(enviado);
        for (const id of Object.keys(antes.prazos)) if (JSON.stringify(local.prazos[id]) === JSON.stringify(estadoRef.current.prazos[id])) delete pendentes.current.prazos[id];
      }
      gravar("pub_prazos_pendentes", pendentes.current);
      aplicarDoServidor(data.dados);
      setNuvem("ok");
    } catch {
      setNuvem("erro");
    } finally {
      enviando.current = false;
    }
  }

  // Ao abrir: busca o que está no servidor e envia o que ficou pendente (ex.: feito sem internet).
  useEffect(() => {
    (async () => { if (await baixarDoServidor()) enviarPendentes(); })();
    // Ao voltar para a aba (ex.: computador que ficou aberto o dia todo), atualiza com o servidor.
    const aoVoltar = () => { if (document.visibilityState === "visible") baixarDoServidor().then((ok) => ok && enviarPendentes()); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!versaoPendente || nuvem === "local") return;
    const t = setTimeout(enviarPendentes, 800);
    return () => clearTimeout(t);
  }, [versaoPendente]); // eslint-disable-line react-hooks/exhaustive-deps

  const prazoDe = (p) => prazoDaPublicacao(p, { prazos, prazoPadrao, extras });
  const comPrazo = useMemo(() => (lista || []).map((p) => ({ p, pz: prazoDaPublicacao(p, { prazos, prazoPadrao, extras }) })), [lista, prazos, prazoPadrao, extras]);

  const valor = {
    prazoPadrao, setPrazoPadrao, prazos, mudarPrazo, feriadosTexto, setFeriadosTexto, extras, nuvem,
    calc, setCalc,
    oab, setOab, uf, setUf, inicio, setInicio, fim, setFim,
    lista, totalDjen, incompleto, carregando, erro, buscar,
    lidas, alternarLida, prazoDe, comPrazo,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
