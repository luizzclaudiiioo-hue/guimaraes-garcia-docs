import { useRef, useState } from "react";
import { dataBR as dataPrazo } from "./prazos.js";
import CalculadoraPrazo, { OpcoesPecas, dataComDia, situacao } from "./CalculadoraPrazo.jsx";
import { pecaPorId } from "./pecas.js";
import { gravar, ler, useDados } from "./dados.jsx";
import Agenda from "./Agenda.jsx";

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

function dataBR(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}
// modo "prazos": calculadora, regras da contagem e agenda dos prazos das publicações.
// modo "publicacoes": busca no DJEN e a lista, com o prazo de cada publicação.
export default function Publicacoes({ modo = "publicacoes", onAbrirCalculadora, onIrPara }) {
  const {
    prazoPadrao, setPrazoPadrao, prazos, mudarPrazo, feriadosTexto, setFeriadosTexto, extras, nuvem,
    calc, setCalc, oab, setOab, uf, setUf, inicio, setInicio, fim, setFim,
    lista, totalDjen, incompleto, carregando, erro, buscar, lidas, alternarLida, comPrazo,
  } = useDados();
  const [soNaoLidas, setSoNaoLidas] = useState(true);
  const [abertas, setAbertas] = useState({});
  const [resumos, setResumos] = useState({});
  const [verFeriados, setVerFeriados] = useState(false);
  const [porVencimento, setPorVencimento] = useState(() => ler("pub_por_vencimento", false));
  const [calcAberta, setCalcAberta] = useState(true);
  const feriadosRef = useRef(null);

  function abrirNaCalculadora(p, pz) {
    const e = prazos[p.id] || {};
    setCalc({ data: String(p.data).slice(0, 10), dias: pz.diasBase || prazoPadrao || 5, dobro: !!e.dobro, corridos: !!e.corridos, semSuspensao: !!e.semSuspensao, peca: e.peca || "" });
    onAbrirCalculadora?.();
  }

  function abrirFeriados() {
    setVerFeriados(true);
    setTimeout(() => feriadosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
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
  const visiveis = comPrazo.filter(({ p }) => !soNaoLidas || !lidas[p.id])
    .sort((a, b) => (porVencimento ? (a.pz.vencimento ? a.pz.vencimento.getTime() : Infinity) - (b.pz.vencimento ? b.pz.vencimento.getTime() : Infinity) : 0));
  // Conta também as já lidas: ler a publicação não cumpre o prazo.
  const urgentes = comPrazo.filter(({ pz }) => pz.vencimento && pz.falta >= 0 && pz.falta <= 3).length;
  const podeBuscar = oab.trim() && uf.trim().length === 2 && inicio && fim && !carregando;

  return (
    <>
      {/* Caixinhas de marcar maiores, mais fáceis de tocar no celular. */}
      <style>{`.pub-lista input[type="checkbox"] { width: 18px; height: 18px; vertical-align: middle; margin: 0 6px 0 0; }
        @supports (-webkit-touch-callout: none) { .pz-in { font-size: 16px !important; } }`}</style>
      {modo === "prazos" && <>
      <CalculadoraPrazo valor={calc} onChange={setCalc} extras={extras} aberta={calcAberta}
        onAlternar={() => setCalcAberta(!calcAberta)} onFeriados={abrirFeriados} />
      <div style={{ fontFamily: "sans-serif", fontSize: 12, color: "#555", margin: "0 0 16px", display: "flex", gap: "6px 12px", flexWrap: "wrap", alignItems: "center" }}>
        <label>Prazo padrão: <input type="number" inputMode="numeric" min={0} max={120} value={prazoPadrao} onChange={(e) => setPrazoPadrao(Math.min(120, Math.max(0, Number(e.target.value) || 0)))} className="pz-in" style={sMiniInput} /> dias úteis</label>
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
          {" "}<strong>Carnaval e Corpus Christi não são feriado nacional por lei:</strong> se o seu tribunal teve expediente num desses dias, escreva a data com um + na frente (ex.: +04/06/2026) para ela voltar a contar.
          {" "}Acrescente feriados municipais e estaduais e dias de suspensão do tribunal, uma data por linha (dd/mm/aaaa):
          <textarea value={feriadosTexto} onChange={(e) => setFeriadosTexto(e.target.value)} placeholder={"25/01/2027 (aniversário de São Paulo)\n09/07/2027 (Revolução Constitucionalista)"}
            className="pz-in" style={{ ...sInput, minHeight: 90, marginTop: 8, fontSize: 14 }} />
          {extras.invalidas?.length > 0 && <div style={{ color: "#8a3a1a", marginTop: 6 }}>⚠️ Data que não existe, ignorada: {extras.invalidas.join(", ")}. Confira o dia e o mês.</div>}
        </div>
      )}
      <Agenda comPrazo={comPrazo} lidas={lidas} carregando={carregando} temBusca={!!lista} onIrPara={onIrPara} />
      </>}

      {modo === "publicacoes" && <>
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
      <button onClick={() => buscar()} disabled={!podeBuscar} style={sBtn(!podeBuscar)}>
        {carregando ? "⚙️  Consultando o DJEN..." : "🔎  Buscar publicações"}
      </button>
      {erro && <p style={{ color: "#e05050", fontSize: 13, marginTop: 12, fontFamily: "sans-serif" }}>{erro}</p>}

      {lista && (
        <div className="pub-lista">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, margin: "24px 0 12px", fontFamily: "sans-serif", fontSize: 13, color: "#555555" }}>
            <span>{incompleto && totalDjen > lista.length ? `${lista.length} de ${totalDjen}` : lista.length} publicação(ões) · <strong style={{ color: GOLD }}>{naoLidas} não lida(s)</strong>{urgentes > 0 && <> · <strong style={{ color: "#8a3a1a" }}>⏰ {urgentes} vencendo em até 3 dias úteis</strong></>}</span>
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
                : totalDjen > lista.length
                  ? <>⚠️ O DJEN tem {totalDjen} publicações neste período, mas só {lista.length} vieram nesta busca. Reduza o período (por exemplo, um mês de cada vez) para ver todas.</>
                  : <>⚠️ A busca parou antes de trazer todas as publicações (são muitas ou o DJEN está lento). Reduza o período (por exemplo, um mês de cada vez) para ver todas.</>}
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
                    {sit && <span style={{ color: sit.cor, background: sit.fundo, borderRadius: 10, padding: "1px 8px", fontWeight: "bold" }}>⏰ {sit.texto}</span>}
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
                      <select value={pz.corridos ? "corridos" : "uteis"} onChange={(e) => mudarPrazo(p.id, "corridos", e.target.value === "corridos")} className="pz-in" style={{ ...sMiniInput, width: "auto" }} aria-label="Tipo de contagem">
                        <option value="uteis">úteis</option><option value="corridos">corridos</option>
                      </select></span>
                    {pz.origem !== "escolhido" && pz.diasBase > 0 && <span style={{ color: "#777" }}>({pz.origem === "texto" ? "lido no texto" : "padrão"})</span>}
                    <label style={{ cursor: "pointer" }}><input type="checkbox" checked={!!prazos[p.id]?.dobro} onChange={(e) => mudarPrazo(p.id, "dobro", e.target.checked)} /> em dobro</label>
                    {pz.corridos && <label style={{ cursor: "pointer" }} title="Réu preso, Lei Maria da Penha ou medida urgente: não para de 20/12 a 20/01 (CPP, art. 798-A)"><input type="checkbox" checked={!!prazos[p.id]?.semSuspensao} onChange={(e) => mudarPrazo(p.id, "semSuspensao", e.target.checked)} /> réu preso / urgente</label>}
                    {pz.origem === "escolhido" && pz.original !== pz.diasBase && (
                      <button onClick={() => mudarPrazo(p.id, "dias", undefined)} style={{ ...sLink, padding: 0, fontSize: 12 }}>voltar para {pz.original} ({pz.origemOriginal})</button>
                    )}
                  </div>
                  {pz.lido?.horas && pz.origem !== "escolhido" && (
                    <div style={{ marginTop: 6, color: "#8a3a1a", fontWeight: "bold" }}>⚠️ Prazo em horas ({pz.lido.horas} h): contado como {pz.lido.dias} dia(s). Prazo em horas conta minuto a minuto (Código Civil, art. 132, § 4º): confira a hora da intimação.</div>
                  )}
                  {pz.corridosAuto && (
                    <div style={{ marginTop: 6, color: "#6a4a10" }}>Matéria penal ({[p.classe, p.orgao].filter(Boolean).join(" · ")}): contado em dias corridos (CPP, art. 798). Se for prazo cível, troque para "úteis".</div>
                  )}
                  {pz.origem === "texto" && pz.lido?.trecho && (
                    <div style={{ marginTop: 6, color: "#555", fontSize: 11 }}>Lido no texto: “{pz.lido.trecho}”{pz.lido.outros?.length ? <strong style={{ color: "#8a3a1a" }}> · O texto fala também em {pz.lido.outros.join(", ")}: confira qual é o seu.</strong> : null}</div>
                  )}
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
      </>}
    </>
  );
}
