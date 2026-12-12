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
  const setPrazoPadrao = (v) => { setPrazoPadraoBruto(v); gravar("pub_prazo_padrao", v); };
  const setFeriadosTexto = (v) => { setFeriadosTextoBruto(v); gravar("pub_feriados", v); };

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

  // Ao abrir o app com a OAB já cadastrada, busca os últimos 30 dias (para a página inicial e Prazos).
  useEffect(() => {
    if (!ultima && oab.trim() && uf.trim().length === 2) buscar({ inicio: diasAtras(30), fim: isoLocal(new Date()) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function alternarLida(id) {
    setLidas((prev) => {
      const novo = { ...prev };
      if (novo[id]) delete novo[id]; else novo[id] = true;
      gravar("pub_lidas", novo);
      return novo;
    });
  }

  function mudarPrazo(id, campo, valor) {
    setPrazos((prev) => {
      const item = { ...prev[id], [campo]: valor };
      if (valor === undefined || valor === false || valor === "") delete item[campo];
      // Escolher a peça preenche dias e contagem; mudar um deles à mão desfaz a peça.
      if (campo === "peca") { const pc = pecaPorId(valor); if (pc) { item.dias = pc.dias; if (pc.corridos) item.corridos = true; else delete item.corridos; } }
      else if ((campo === "dias" || campo === "corridos") && item.peca) { const pc = pecaPorId(item.peca); if (!pc || item.dias !== pc.dias || !!item.corridos !== pc.corridos) delete item.peca; }
      if (!item.corridos) delete item.semSuspensao;
      const novo = { ...prev, [id]: item };
      if (!Object.keys(item).length) delete novo[id];
      gravar("pub_prazos", novo);
      return novo;
    });
  }

  // Escolhas de prazo guardadas no servidor (valem em todos os aparelhos); sem servidor, só no navegador.
  // nuvem: carregando | ok | local (banco não configurado) | erro
  const [nuvem, setNuvem] = useState("carregando");
  const nuvemPronta = useRef(false);
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const res = await fetch("/api/prazos");
        if (res.status === 501) { if (vivo) setNuvem("local"); return; }
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error();
        if (!vivo) return;
        if (data.dados) {
          const d = data.dados;
          setPrazoPadrao(d.prazoPadrao ?? 5);
          setFeriadosTexto(d.feriados || "");
          setPrazos(d.prazos || {}); gravar("pub_prazos", d.prazos || {});
        }
        nuvemPronta.current = data.dados ? "aplicado" : "enviar"; // sem nada no servidor: envia o que está aqui
        setNuvem("ok");
      } catch {
        if (vivo) setNuvem("erro");
      }
    })();
    return () => { vivo = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!nuvemPronta.current) return;
    if (nuvemPronta.current === "aplicado") { nuvemPronta.current = "enviar"; return; } // acabou de vir do servidor
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/prazos", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prazoPadrao, feriados: feriadosTexto, prazos }) });
        setNuvem(res.ok ? "ok" : "erro");
      } catch { setNuvem("erro"); }
    }, 800);
    return () => clearTimeout(t);
  }, [prazoPadrao, feriadosTexto, prazos, nuvem === "carregando"]); // eslint-disable-line react-hooks/exhaustive-deps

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
