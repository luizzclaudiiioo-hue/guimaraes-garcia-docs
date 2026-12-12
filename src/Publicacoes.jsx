import { useMemo, useState } from "react";
import { calcularPrazo, dataBR as dataPrazo, diasUteisAte, lerExtras, prazoNoTexto } from "./prazos.js";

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
const sMiniInput = { width: 52, boxSizing: "border-box", padding: "3px 6px", borderRadius: 6, border: "1px solid rgba(0,0,0,0.2)", fontSize: 13, fontFamily: "sans-serif" };

// Cor e texto do aviso de prazo, conforme os dias úteis que faltam.
function situacao(falta) {
  if (falta < 0) return { cor: "#8a3a1a", fundo: "rgba(138,58,26,0.12)", texto: "VENCIDO" };
  if (falta === 0) return { cor: "#8a3a1a", fundo: "rgba(138,58,26,0.12)", texto: "VENCE HOJE" };
  if (falta <= 3) return { cor: "#8a5a10", fundo: "rgba(230,160,40,0.18)", texto: `faltam ${falta} dia${falta > 1 ? "s" : ""} úte${falta > 1 ? "is" : "il"}` };
  return { cor: "#2f5a2f", fundo: "rgba(74,122,74,0.12)", texto: `faltam ${falta} dias úteis` };
}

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

  function mudarPrazo(id, campo, valor) {
    setPrazos((prev) => {
      const novo = { ...prev, [id]: { ...prev[id], [campo]: valor } };
      gravar("pub_prazos", novo);
      return novo;
    });
  }

  // Prazo de cada publicação: o escolhido, o que aparece no texto, ou o padrão.
  function prazoDe(p) {
    if (p.cancelada) return { dias: 0, origem: "cancelada" };
    const escolhido = prazos[p.id]?.dias;
    const doTexto = prazoNoTexto(p.texto);
    const dias = escolhido ?? doTexto ?? prazoPadrao;
    const origem = escolhido != null ? "escolhido" : doTexto ? "texto" : "padrao";
    if (!dias) return { dias: 0, origem };
    const r = calcularPrazo(p.data, dias, { extras, emDobro: !!prazos[p.id]?.dobro });
    return r ? { ...r, diasBase: dias, origem, falta: diasUteisAte(r.vencimento, { extras }) } : { dias: 0, origem };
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
      <style>{`.pub-lista input[type="checkbox"] { width: 18px; height: 18px; vertical-align: middle; margin: 0 6px 0 0; }`}</style>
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
          <div style={{ fontFamily: "sans-serif", fontSize: 12, color: "#555", margin: "-4px 0 12px", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <label>Prazo padrão: <input type="number" min={0} max={120} value={prazoPadrao} onChange={(e) => { const v = Math.max(0, Number(e.target.value) || 0); setPrazoPadrao(v); gravar("pub_prazo_padrao", v); }} style={sMiniInput} /> dias úteis <span style={{ color: "#888" }}>(quando a publicação não diz o prazo; CPC, art. 218, § 3º: 5 dias)</span></label>
            <button onClick={() => setVerFeriados((v) => !v)} style={{ ...sLink, fontSize: 12 }}>{verFeriados ? "Fechar" : `Feriados locais e suspensões${extras.size ? ` (${extras.size})` : ""}`}</button>
          </div>
          {incompleto && (
            <p style={{ fontFamily: "sans-serif", fontSize: 13, color: "#8a3a1a", background: "rgba(138,58,26,0.08)", borderRadius: 8, padding: "8px 12px", margin: "0 0 12px" }}>
              {lista.length === 0
                ? <>⚠️ O DJEN informa {totalDjen} publicação(ões) neste período, mas não devolveu a lista. Tente de novo em alguns minutos ou confira no site comunica.pje.jus.br.</>
                : <>⚠️ O DJEN tem {totalDjen} publicações neste período, mas só {lista.length} vieram nesta busca. Reduza o período (por exemplo, um mês de cada vez) para ver todas.</>}
            </p>
          )}
          {verFeriados && (
            <div style={{ fontFamily: "sans-serif", fontSize: 12, color: "#555", marginBottom: 14, background: "rgba(255,255,255,0.6)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8, padding: "10px 12px" }}>
              Já contam: fins de semana, feriados nacionais, Carnaval, Sexta-feira Santa, Corpus Christi e o recesso de 20/12 a 20/01 (CPC, art. 220).
              Acrescente aqui feriados municipais/estaduais e dias de suspensão de prazos do tribunal (uma data por linha, dd/mm/aaaa):
              <textarea value={feriadosTexto} onChange={(e) => { setFeriadosTexto(e.target.value); gravar("pub_feriados", e.target.value); }} placeholder={"25/01/2027 (aniversário de São Paulo)\n09/07/2027 (Revolução Constitucionalista)"}
                style={{ ...sInput, minHeight: 80, marginTop: 8, fontSize: 13 }} />
            </div>
          )}

          {lista.length > 0 && (
            <p style={{ fontFamily: "sans-serif", fontSize: 11, color: "#777", margin: "0 0 12px", lineHeight: 1.5 }}>
              Prazos calculados em dias úteis a partir da disponibilização no DJEN (publicação no 1º dia útil seguinte; contagem a partir do dia útil seguinte à publicação). É uma estimativa: confira feriados locais, suspensões do tribunal e regras especiais (ex.: prazos em dias corridos, Juizado Especial Criminal).
            </p>
          )}
          {visiveis.length === 0 && (
            <p style={{ textAlign: "center", color: "#888888", fontFamily: "sans-serif", fontSize: 14, padding: "16px 0" }}>Nenhuma publicação para exibir.</p>
          )}

          {visiveis.map(({ p, pz }) => {
            const lida = !!lidas[p.id];
            const sit = pz.vencimento ? situacao(pz.falta) : null;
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
                <div style={{ fontFamily: "sans-serif", fontSize: 12, color: "#444", margin: "0 0 10px", padding: "8px 10px", borderRadius: 8, background: sit ? sit.fundo : "rgba(0,0,0,0.04)", display: "flex", gap: "6px 14px", flexWrap: "wrap", alignItems: "center" }}>
                  <span>⏱ Prazo: <input type="number" min={0} max={120} value={pz.diasBase ?? 0} onChange={(e) => mudarPrazo(p.id, "dias", Math.max(0, Number(e.target.value) || 0))} style={sMiniInput} title="0 = sem prazo" /> dias úteis
                    {pz.origem === "texto" && <span style={{ color: "#777" }}> (lido no texto)</span>}
                    {pz.origem === "padrao" && pz.diasBase > 0 && <span style={{ color: "#777" }} title="Sem prazo no texto: CPC, art. 218, § 3º (5 dias), ou o padrão que você definiu"> (padrão)</span>}</span>
                  <label style={{ cursor: "pointer" }}><input type="checkbox" checked={!!prazos[p.id]?.dobro} onChange={(e) => mudarPrazo(p.id, "dobro", e.target.checked)} /> em dobro</label>
                  {pz.vencimento
                    ? <span>Publicada {dataPrazo(pz.publicacao)} · início {dataPrazo(pz.inicio)} · <strong style={{ color: sit.cor }}>vence {dataPrazo(pz.vencimento)}</strong></span>
                    : <span style={{ color: "#777" }}>sem prazo</span>}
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
