import { useEffect, useMemo, useRef, useState } from "react";
import { calcularPrazo, dataBR as dataPrazo, lerExtras, prazoNoTexto } from "./prazos.js";
import CalculadoraPrazo, { OpcoesPecas, dataComDia, faltaPara, situacao } from "./CalculadoraPrazo.jsx";
import { pecaPorId } from "./pecas.js";

const GOLD = "#9a6e1e";
const GOLD_L = "#b8891f";

const RESUMO_PROMPT = `Você é um assistente jurídico. Resuma a publicação judicial abaixo em até 4 linhas, em português, indicando:
1. O que foi decidido ou determinado;
2. Se há providência a ser tomada pelo advogado e qual;
3. O prazo mencionado, se houver (apenas o que consta no texto; não calcule datas).
Responda em texto simples, sem markdown.

Publicação:`;

const sLabel = { display: "block", fontSize: 11, color: "#555555", marginBottom: 5, fontFamily: "sans-serif", letterSpacing: 1, textTransform: "uppercase" };
const sInput = { width: "100%", boxSizing: "border-box", background: "rgba(0,0,0,0.06)", border: "1px solid rgba(90,122,90,0.3)", borderRadius: 8, color: "#2a2a2a", fontSize: 14, padding: "10px 12px", fontFamily: "sans-serif", outline: "none" };
const sBtn = (dis) => ({ marginTop: 16, width: "100%", padding: "14px 0", background: dis ? "rgba(201,168,76,0.3)" : `linear-gradient(135deg, ${GOLD}, ${GOLD_L})`, border: "none", borderRadius: 10, color: "#1a2940", fontSize: 15, fontWeight: "bold", cursor: dis ? "not-allowed" : "pointer", fontFamily: "sans-serif", letterSpacing: 1 });
// Campos com a classe "pz-in": 14px; no iPhone, 16px (abaixo disso ele dá zoom na tela ao tocar no campo).
const sMiniInput = { width: 64, boxSizing: "border-box", padding: "4px 7px", borderRadius: 6, border: "1px solid rgba(0,0,0,0.25)", fontSize: 14, fontFamily: "sans-serif", background: "#fff" };

const sLink = { background: "none", border: "none", padding: "6px 0", color: GOLD, cursor: "pointer", fontSize: 13, fontFamily: "sans-serif", textDecoration: "underline" };

// localStorage pode falhar (aba anônima, bloqueio do navegador): o app segue sem ele.
function ler(chave, padrao) {
  try { const v = localStorage.getItem(chave); return v === null ? padrao : JSON.parse(v); } catch { return padrao; }
}
function gravar(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* ignora */ }
}

function isoLocal(d) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function diasAtras(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoLocal(d);
}
function dataBR(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}
function textoPlano(html) {
  const doc = new DOMParser().parseFromString(String(html).replace(/<br\s*\/?>/gi, "\n"), "text/html");
  return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
}

export default function Publicacoes() {
  const [oab, setOab] = useState(() => ler("pub_oab", ""));
  const [uf, setUf] = useState(() => ler("pub_uf", "SP"));
  const [inicio, setInicio] = useState(diasAtras(7));
  const [fim, setFim] = useState(isoLocal(new Date()));
  const [lista, setLista] = useState(null);
  const [totalDjen, setTotalDjen] = useState(0);
  const [incompleto, setIncompleto] = useState(false);
  const [lidas, setLidas] = useState(() => ler("pub_lidas", {}));
  const [soNaoLidas, setSoNaoLidas] = useState(true);
  const [abertas, setAbertas] = useState({});
  const [resumos, setResumos] = useState({});
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  // Prazos
  const [prazoPadrao, setPrazoPadrao] = useState(() => ler("pub_prazo_padrao", 5));
  const [prazos, setPrazos] = useState(() => ler("pub_prazos", {})); // { id: { dias, dobro } }
  const [feriadosTexto, setFeriadosTexto] = useState(() => ler("pub_feriados", ""));
  const [verFeriados, setVerFeriados] = useState(false);
  const [porVencimento, setPorVencimento] = useState(() => ler("pub_por_vencimento", false));
  const extras = useMemo(() => lerExtras(feriadosTexto), [feriadosTexto]);
  // Calculadora avulsa
  const [calcAberta, setCalcAberta] = useState(() => ler("pub_calc_aberta", true));
  const [calc, setCalc] = useState(() => ({ data: isoLocal(new Date()), dias: ler("pub_prazo_padrao", 5) || 15, dobro: false, corridos: false, semSuspensao: false, peca: "" }));
  const calcRef = useRef(null);
  const feriadosRef = useRef(null);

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
          setPrazoPadrao(d.prazoPadrao ?? 5); gravar("pub_prazo_padrao", d.prazoPadrao ?? 5);
          setFeriadosTexto(d.feriados || ""); gravar("pub_feriados", d.feriados || "");
          setPrazos(d.prazos || {}); gravar("pub_prazos", d.prazos || {});
        }
        nuvemPronta.current = data.dados ? "aplicado" : "enviar"; // sem nada no servidor: envia o que está aqui
        setNuvem("ok");
      } catch {
        if (vivo) setNuvem("erro");
      }
    })();
    return () => { vivo = false; };
  }, []);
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
  }, [prazoPadrao, feriadosTexto, prazos, nuvem === "carregando"]);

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

  function abrirNaCalculadora(p, pz) {
    const e = prazos[p.id] || {};
    setCalc({ data: String(p.data).slice(0, 10), dias: pz.diasBase || prazoPadrao || 5, dobro: !!e.dobro, corridos: !!e.corridos, semSuspensao: !!e.semSuspensao, peca: e.peca || "" });
    setCalcAberta(true); gravar("pub_calc_aberta", true);
    setTimeout(() => calcRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }

  function abrirFeriados() {
    setVerFeriados(true);
    setTimeout(() => feriadosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }

  // Prazo de cada publicação: o escolhido, o que aparece no texto, ou o padrão.
  function prazoDe(p) {
    if (p.cancelada) return { dias: 0, origem: "cancelada" };
    const escolhido = prazos[p.id]?.dias;
    const doTexto = prazoNoTexto(p.texto);
    const original = doTexto ?? prazoPadrao; // o que valeria sem a escolha manual
    const dias = escolhido ?? original;
    const origem = escolhido != null ? "escolhido" : doTexto ? "texto" : "padrao";
    const base = { diasBase: dias, origem, original, origemOriginal: doTexto ? "lido no texto" : "padrão" };
    if (!dias) return { dias: 0, ...base };
    const r = calcularPrazo(p.data, dias, { extras, emDobro: !!prazos[p.id]?.dobro, corridos: !!prazos[p.id]?.corridos, semSuspensao: !!prazos[p.id]?.semSuspensao });
    return r ? { ...r, ...base, falta: faltaPara(r, extras) } : { dias: 0, ...base };
  }

  async function buscar() {
    setCarregando(true); setErro("");
    gravar("pub_oab", oab); gravar("pub_uf", uf);
    try {
      const params = new URLSearchParams({ oab, uf, inicio, fim });
      const res = await fetch(`/api/publicacoes?${params}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || `Erro na consulta (${res.status}). Tente de novo.`);
      setLista(data.publicacoes.map((p) => ({ ...p, texto: textoPlano(p.texto) })));
      setTotalDjen(data.total || data.publicacoes.length);
      setIncompleto(!!data.incompleto);
    } catch (e) {
      setErro(e.message);
      setLista(null);
      setIncompleto(false);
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

  async function resumir(p) {
    setResumos((r) => ({ ...r, [p.id]: { carregando: true } }));
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ max_tokens: 500, messages: [{ role: "user", content: RESUMO_PROMPT + "\n\n" + p.texto }] }),
      });
      const data = await res.json();
      const texto = data.content?.[0]?.text;
      if (!texto) throw new Error();
      setResumos((r) => ({ ...r, [p.id]: { texto } }));
    } catch {
      setResumos((r) => ({ ...r, [p.id]: { erro: "Não foi possível gerar o resumo." } }));
    }
  }

  const naoLidas = lista ? lista.filter((p) => !lidas[p.id] && !p.cancelada).length : 0;
  const comPrazo = lista ? lista.map((p) => ({ p, pz: prazoDe(p) })) : [];
  const visiveis = comPrazo.filter(({ p }) => !soNaoLidas || !lidas[p.id])
    .sort((a, b) => (porVencimento ? (a.pz.vencimento ? a.pz.vencimento.getTime() : Infinity) - (b.pz.vencimento ? b.pz.vencimento.getTime() : Infinity) : 0));
  const urgentes = comPrazo.filter(({ p, pz }) => !lidas[p.id] && pz.vencimento && pz.falta >= 0 && pz.falta <= 3).length;
  const podeBuscar = oab.trim() && uf.trim().length === 2 && inicio && fim && !carregando;

  return (
    <>
      {/* Caixinhas de marcar maiores, mais fáceis de tocar no celular. */}
      <style>{`.pub-lista input[type="checkbox"] { width: 18px; height: 18px; vertical-align: middle; margin: 0 6px 0 0; }
        @supports (-webkit-touch-callout: none) { .pz-in { font-size: 16px !important; } }`}</style>
      <div ref={calcRef} style={{ scrollMarginTop: 12 }}>
        <CalculadoraPrazo valor={calc} onChange={setCalc} extras={extras} aberta={calcAberta}
          onAlternar={() => { setCalcAberta(!calcAberta); gravar("pub_calc_aberta", !calcAberta); }} onFeriados={abrirFeriados} />
      </div>
      <div style={{ fontFamily: "sans-serif", fontSize: 12, color: "#555", margin: "0 0 16px", display: "flex", gap: "6px 12px", flexWrap: "wrap", alignItems: "center" }}>
        <label>Prazo padrão: <input type="number" inputMode="numeric" min={0} max={120} value={prazoPadrao} onChange={(e) => { const v = Math.min(120, Math.max(0, Number(e.target.value) || 0)); setPrazoPadrao(v); gravar("pub_prazo_padrao", v); }} className="pz-in" style={sMiniInput} /> dias úteis</label>
        <span style={{ color: "#888", fontSize: 11 }}>quando a publicação não diz o prazo (CPC, art. 218, § 3º: 5 dias)</span>
        <button onClick={() => setVerFeriados((v) => !v)} style={{ ...sLink, padding: "4px 0" }}>{verFeriados ? "Fechar feriados" : `Feriados locais e suspensões${extras.size ? ` (${extras.size})` : ""}`}</button>
        <span style={{ fontSize: 11, color: nuvem === "ok" ? "#2f5a2f" : "#888", flexBasis: "100%" }}>
          {nuvem === "ok" && "✓ Prazos, padrão e feriados salvos no servidor: valem no computador e no celular."}
          {nuvem === "local" && "Prazos, padrão e feriados ficam só neste navegador (o banco de dados do servidor ainda não foi ligado)."}
          {nuvem === "erro" && "Sem contato com o servidor agora: as mudanças ficam neste navegador e serão enviadas na próxima alteração."}
        </span>
      </div>
      {verFeriados && (
        <div ref={feriadosRef} style={{ fontFamily: "sans-serif", fontSize: 12, color: "#555", margin: "-6px 0 16px", background: "rgba(255,255,255,0.6)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8, padding: "10px 12px", lineHeight: 1.5 }}>
          Já contam sozinhos: fins de semana, feriados nacionais, Carnaval, Sexta-feira Santa, Corpus Christi e a suspensão de 20/12 a 20/01 (CPC, art. 220).
          Acrescente feriados municipais e estaduais e dias de suspensão do tribunal, uma data por linha (dd/mm/aaaa):
          <textarea value={feriadosTexto} onChange={(e) => { setFeriadosTexto(e.target.value); gravar("pub_feriados", e.target.value); }} placeholder={"25/01/2027 (aniversário de São Paulo)\n09/07/2027 (Revolução Constitucionalista)"}
            className="pz-in" style={{ ...sInput, minHeight: 90, marginTop: 8, fontSize: 14 }} />
        </div>
      )}
      <div style={{ fontFamily: "Georgia, serif", color: GOLD, fontSize: 17, fontWeight: "bold", margin: "0 0 10px" }}>📰 Publicações do DJEN</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 12 }}>
        <div>
          <label style={sLabel}>Nº OAB</label>
          <input value={oab} onChange={(e) => setOab(e.target.value)} placeholder="123456" inputMode="numeric" style={sInput} />
        </div>
        <div>
          <label style={sLabel}>UF</label>
          <input value={uf} onChange={(e) => setUf(e.target.value.toUpperCase().slice(0, 2))} placeholder="SP" style={sInput} />
        </div>
        <div>
          <label style={sLabel}>De</label>
          <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} style={sInput} />
        </div>
        <div>
          <label style={sLabel}>Até</label>
          <input type="date" value={fim} onChange={(e) => setFim(e.target.value)} style={sInput} />
        </div>
      </div>
      <button onClick={buscar} disabled={!podeBuscar} style={sBtn(!podeBuscar)}>
        {carregando ? "⚙️  Consultando o DJEN..." : "🔎  Buscar publicações"}
      </button>
      {erro && <p style={{ color: "#e05050", fontSize: 13, marginTop: 12, fontFamily: "sans-serif" }}>{erro}</p>}

      {lista && (
        <div className="pub-lista">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, margin: "24px 0 12px", fontFamily: "sans-serif", fontSize: 13, color: "#555555" }}>
            <span>{incompleto ? `${lista.length} de ${totalDjen}` : lista.length} publicação(ões) · <strong style={{ color: GOLD }}>{naoLidas} não lida(s)</strong>{urgentes > 0 && <> · <strong style={{ color: "#8a3a1a" }}>⏰ {urgentes} vencendo em até 3 dias úteis</strong></>}</span>
            <span style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              <label style={{ cursor: "pointer" }}>
                <input type="checkbox" checked={porVencimento} onChange={(e) => { setPorVencimento(e.target.checked); gravar("pub_por_vencimento", e.target.checked); }} /> Ordenar por vencimento
              </label>
              <label style={{ cursor: "pointer" }}>
                <input type="checkbox" checked={soNaoLidas} onChange={(e) => setSoNaoLidas(e.target.checked)} /> Mostrar só não lidas
              </label>
            </span>
          </div>
          {incompleto && (
            <p style={{ fontFamily: "sans-serif", fontSize: 13, color: "#8a3a1a", background: "rgba(138,58,26,0.08)", borderRadius: 8, padding: "8px 12px", margin: "0 0 12px" }}>
              {lista.length === 0
                ? <>⚠️ O DJEN informa {totalDjen} publicação(ões) neste período, mas não devolveu a lista. Tente de novo em alguns minutos ou confira no site comunica.pje.jus.br.</>
                : <>⚠️ O DJEN tem {totalDjen} publicações neste período, mas só {lista.length} vieram nesta busca. Reduza o período (por exemplo, um mês de cada vez) para ver todas.</>}
            </p>
          )}
          {lista.length > 0 && (
            <p style={{ fontFamily: "sans-serif", fontSize: 11, color: "#777", margin: "0 0 12px", lineHeight: 1.5 }}>
              Contagem a partir da disponibilização no DJEN: publicação no 1º dia útil seguinte e prazo a partir do dia útil seguinte à publicação. É uma estimativa: confira feriados locais, suspensões do tribunal e regras especiais.
            </p>
          )}
          {visiveis.length === 0 && (
            <p style={{ textAlign: "center", color: "#888888", fontFamily: "sans-serif", fontSize: 14, padding: "16px 0" }}>Nenhuma publicação para exibir.</p>
          )}

          {visiveis.map(({ p, pz }) => {
            const lida = !!lidas[p.id];
            const sit = pz.vencimento ? situacao(pz.falta, pz.corridos) : null;
            const aberta = !!abertas[p.id];
            const resumo = resumos[p.id];
            const longo = p.texto.length > 400;
            return (
              <div key={p.id} style={{ background: "rgba(255,255,255,0.7)", border: `1px solid ${lida ? "rgba(0,0,0,0.08)" : "rgba(154,110,30,0.45)"}`, borderRadius: 12, padding: "16px 16px 12px", marginBottom: 12, opacity: lida ? 0.65 : 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontFamily: "sans-serif", fontSize: 12, color: "#555555", marginBottom: 6 }}>
                  <span><strong style={{ color: GOLD }}>{dataBR(p.data)}</strong> · {p.tribunal} · {p.tipo}</span>
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    {p.cancelada && <span style={{ color: "#8a3a1a", background: "rgba(138,58,26,0.12)", borderRadius: 10, padding: "1px 8px", fontWeight: "bold" }} title={p.motivoCancelamento || undefined}>CANCELADA</span>}
                    {sit && !lida && <span style={{ color: sit.cor, background: sit.fundo, borderRadius: 10, padding: "1px 8px", fontWeight: "bold" }}>⏰ {sit.texto}</span>}
                    {!lida && !p.cancelada && <span style={{ color: GOLD, fontWeight: "bold" }}>● NOVA</span>}
                  </span>
                </div>
                <div style={{ fontSize: 15, fontWeight: "bold", marginBottom: 4, wordBreak: "break-word" }}>{p.processo || "Processo não informado"}</div>
                <div style={{ fontFamily: "sans-serif", fontSize: 12, color: "#555555", marginBottom: 10 }}>
                  {[p.classe, p.orgao].filter(Boolean).join(" · ")}
                  {p.partes.length > 0 && <div>Partes: {p.partes.join("; ")}</div>}
                </div>
                <div style={{ fontFamily: "sans-serif", fontSize: 13, lineHeight: 1.55, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                  {aberta || !longo ? p.texto : p.texto.slice(0, 400) + "…"}
                </div>
                {p.cancelada ? (
                <div style={{ fontFamily: "sans-serif", fontSize: 12, color: "#8a3a1a", margin: "0 0 10px", padding: "8px 10px", borderRadius: 8, background: "rgba(138,58,26,0.08)" }}>
                  Publicação cancelada pelo tribunal{p.motivoCancelamento ? `: ${p.motivoCancelamento}` : ""}. Sem prazo a contar.
                </div>
                ) : (
                <div style={{ fontFamily: "sans-serif", fontSize: 12, color: "#444", margin: "0 0 10px", padding: "8px 10px", borderRadius: 8, background: sit ? sit.fundo : "rgba(0,0,0,0.04)", lineHeight: 1.5 }}>
                  <select value={prazos[p.id]?.peca || ""} onChange={(e) => mudarPrazo(p.id, "peca", e.target.value)} className="pz-in" style={{ ...sMiniInput, width: "100%", maxWidth: 320, marginBottom: 8, padding: "5px 6px" }} aria-label="Peça">
                    <option value="">Escolher peça (opcional)</option>
                    <OpcoesPecas />
                  </select>
                  {pecaPorId(prazos[p.id]?.peca) && <div style={{ color: "#555", fontSize: 11, margin: "-4px 0 6px" }}>{pecaPorId(prazos[p.id].peca).artigo}{pecaPorId(prazos[p.id].peca).obs ? ` · ${pecaPorId(prazos[p.id].peca).obs}` : ""}</div>}
                  <div style={{ display: "flex", gap: "6px 14px", flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ whiteSpace: "nowrap" }}>⏱ Prazo: <input type="number" inputMode="numeric" min={0} max={120} value={pz.diasBase ?? 0} onChange={(e) => mudarPrazo(p.id, "dias", Math.min(120, Math.max(0, Number(e.target.value) || 0)))} className="pz-in" style={sMiniInput} aria-label="Dias de prazo (0 = sem prazo)" /> dias{" "}
                      <select value={prazos[p.id]?.corridos ? "corridos" : "uteis"} onChange={(e) => mudarPrazo(p.id, "corridos", e.target.value === "corridos")} className="pz-in" style={{ ...sMiniInput, width: "auto" }} aria-label="Tipo de contagem">
                        <option value="uteis">úteis</option><option value="corridos">corridos</option>
                      </select></span>
                    {pz.origem !== "escolhido" && pz.diasBase > 0 && <span style={{ color: "#777" }}>({pz.origem === "texto" ? "lido no texto" : "padrão"})</span>}
                    <label style={{ cursor: "pointer" }}><input type="checkbox" checked={!!prazos[p.id]?.dobro} onChange={(e) => mudarPrazo(p.id, "dobro", e.target.checked)} /> em dobro</label>
                    {prazos[p.id]?.corridos && <label style={{ cursor: "pointer" }} title="Réu preso, Lei Maria da Penha ou medida urgente: não para de 20/12 a 20/01 (CPP, art. 798-A)"><input type="checkbox" checked={!!prazos[p.id]?.semSuspensao} onChange={(e) => mudarPrazo(p.id, "semSuspensao", e.target.checked)} /> réu preso / urgente</label>}
                    {pz.origem === "escolhido" && pz.original !== pz.diasBase && (
                      <button onClick={() => mudarPrazo(p.id, "dias", undefined)} style={{ ...sLink, padding: 0, fontSize: 12 }}>voltar para {pz.original} ({pz.origemOriginal})</button>
                    )}
                  </div>
                  {pz.vencimento
                    ? <>
                        <div style={{ marginTop: 6 }}><strong style={{ color: sit.cor, fontSize: 13 }}>Vence {dataComDia(pz.vencimento)}</strong></div>
                        <div style={{ color: "#555" }}>Publicada {dataPrazo(pz.publicacao)} · 1º dia {dataPrazo(pz.inicio)} · {pz.dias} dias {pz.corridos ? "corridos" : "úteis"}{pz.semSuspensao ? ", sem suspensão" : ""}</div>
                        {pz.pulados.length > 0 && <div style={{ color: "#6a4a10", fontSize: 11 }}>Não contou: {pz.pulados.join("; ")}.</div>}
                      </>
                    : <div style={{ color: "#777", marginTop: 4 }}>Sem prazo (0 dias). Digite o número de dias para calcular.</div>}
                  <button onClick={() => abrirNaCalculadora(p, pz)} style={{ ...sLink, padding: "4px 0 0", fontSize: 12 }}>Abrir na calculadora</button>
                </div>
                )}
                {resumo && (
                  <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 8, background: "rgba(154,110,30,0.08)", fontFamily: "sans-serif", fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
                    {resumo.carregando ? "⚙️  Resumindo..." : resumo.erro ? <span style={{ color: "#e05050" }}>{resumo.erro}</span> : <><strong style={{ color: GOLD }}>Resumo (IA — confira no texto):</strong>{"\n"}{resumo.texto}</>}
                  </div>
                )}
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 12 }}>
                  {longo && <button onClick={() => setAbertas((a) => ({ ...a, [p.id]: !aberta }))} style={sLink}>{aberta ? "Recolher texto" : "Ver texto completo"}</button>}
                  {!resumo?.texto && !resumo?.carregando && <button onClick={() => resumir(p)} style={sLink}>Resumir com IA</button>}
                  {p.link && <a href={p.link} target="_blank" rel="noreferrer" style={{ ...sLink, display: "inline-block" }}>Abrir documento</a>}
                  <button onClick={() => alternarLida(p.id)} style={sLink}>{lida ? "Marcar como não lida" : "✓ Marcar como lida"}</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
