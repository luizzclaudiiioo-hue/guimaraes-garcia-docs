import { calcularPrazo } from "./prazos.js";
import { pecaPorId } from "./pecas.js";
import { OpcoesPecas, dataComDia, faltaPara, situacao } from "./CalculadoraPrazo.jsx";
import Agenda from "./Agenda.jsx";
import { useDados } from "./dados.jsx";

// Página inicial: faixa da calculadora de prazo e três colunas (prazos, publicações novas,
// documentos e ferramentas).
const GOLD = "#9a6e1e";
const sCard = { background: "rgba(255,255,255,0.7)", border: "1px solid rgba(154,110,30,0.3)", borderRadius: 12, padding: "14px 16px", fontFamily: "sans-serif" };
const sTit = { display: "flex", justifyContent: "space-between", alignItems: "baseline", fontFamily: "Georgia, serif", color: GOLD, fontSize: 15, fontWeight: "bold", margin: "0 0 8px" };
const sMais = { background: "none", border: "none", padding: 0, color: GOLD, cursor: "pointer", fontSize: 12, fontFamily: "sans-serif", fontWeight: "normal", textDecoration: "underline" };
const sAtalho = { border: "1px solid rgba(154,110,30,0.45)", borderRadius: 10, padding: "9px 8px", color: GOLD, fontSize: 13, background: "rgba(255,255,255,0.55)", cursor: "pointer", fontFamily: "sans-serif", textAlign: "center" };
const sCampo = { background: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.35)", borderRadius: 8, color: "#fff", padding: "6px 8px", fontSize: 14, fontFamily: "sans-serif", outline: "none" };

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}
function dataBR(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? `${m[3]}/${m[2]}` : s;
}

export const ATALHOS_DOCS = [
  { id: "procuracao", icone: "📋", nome: "Procuração" },
  { id: "contrato", icone: "⚖️", nome: "Contrato" },
  { id: "declaracao", icone: "📝", nome: "Justiça gratuita" },
  { id: "habilitacao", icone: "🧾", nome: "Habilitação" },
  { id: "outros", icone: "📄", nome: "Outros" },
  { id: "kit", icone: "🗂️", nome: "Pacote de documentos" },
];
const ATALHOS_FERRAMENTAS = [
  { id: "texto", icone: "📝", nome: "Texto" },
  { id: "juntar", icone: "📚", nome: "Juntar PDF" },
  { id: "comprimir", icone: "🗜️", nome: "Comprimir PDF" },
  { id: "word-pdf", icone: "📑", nome: "Word → PDF" },
];

export default function Inicio({ irPara, abrirDocumento, abrirFerramenta }) {
  const { calc, setCalc, extras, comPrazo, lista, lidas, carregando, erro } = useDados();
  const peca = pecaPorId(calc.peca);
  const r = calc.dias > 0 ? calcularPrazo(calc.data, calc.dias, { extras, emDobro: calc.dobro, corridos: calc.corridos, semSuspensao: calc.semSuspensao }) : null;
  const sit = r ? situacao(faltaPara(r, extras), calc.corridos) : null;
  const escolherPeca = (id) => { const p = pecaPorId(id); setCalc(p ? { ...calc, peca: id, dias: p.dias, corridos: p.corridos } : { ...calc, peca: "" }); };
  const mudarDias = (v) => { const dias = Math.min(120, Math.max(0, Number(v) || 0)); setCalc({ ...calc, dias, peca: peca && peca.dias !== dias ? "" : calc.peca }); };
  const novas = (lista || []).filter((p) => !lidas[p.id] && !p.cancelada).sort((a, b) => String(b.data).localeCompare(String(a.data)));
  const hojeTxt = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const hoje = hojeTxt.charAt(0).toUpperCase() + hojeTxt.slice(1);

  return (
    <div>
      <h1 style={{ fontFamily: "Georgia, serif", fontWeight: "normal", color: "#5a4410", fontSize: 24, margin: 0 }}>{saudacao()}</h1>
      <div style={{ fontFamily: "sans-serif", color: "#666", fontSize: 13, margin: "3px 0 16px" }}>{hoje}</div>

      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", background: `linear-gradient(135deg, ${GOLD}, #b8891f)`, color: "#fff", borderRadius: 12, padding: "10px 14px", marginBottom: 16, fontFamily: "sans-serif", fontSize: 13 }}>
        <span style={{ fontWeight: "bold" }}>⏱ Calcular prazo</span>
        <select value={calc.peca || ""} onChange={(e) => escolherPeca(e.target.value)} className="pz-in" style={{ ...sCampo, maxWidth: 230 }} aria-label="Peça">
          <option value="">Escolha a peça</option>
          <OpcoesPecas />
        </select>
        <input type="date" value={calc.data} onChange={(e) => setCalc({ ...calc, data: e.target.value })} className="pz-in" style={sCampo} aria-label="Disponibilizada em" />
        <span style={{ whiteSpace: "nowrap" }}>
          <input type="number" inputMode="numeric" min={1} max={120} value={calc.dias || ""} onChange={(e) => mudarDias(e.target.value)} className="pz-in" style={{ ...sCampo, width: 58 }} aria-label="Dias" />
          {" "}dias {calc.corridos ? "corridos" : "úteis"}
        </span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          {r ? <b style={{ fontSize: 16 }}>Vence {dataComDia(r.vencimento)}</b> : <span>Informe a data e os dias</span>}
          {sit && <span style={{ background: "rgba(255,255,255,0.9)", color: sit.cor, borderRadius: 10, padding: "1px 8px", fontWeight: "bold", fontSize: 11 }}>{sit.texto}</span>}
          <button onClick={() => irPara("prazos")} style={{ ...sMais, color: "#fff" }}>detalhes</button>
        </span>
      </div>

      <div className="ini-cols">
        <div style={sCard}>
          <div style={sTit}>Prazos <button onClick={() => irPara("prazos")} style={sMais}>todos</button></div>
          <Agenda comPrazo={comPrazo} lidas={lidas} carregando={carregando} temBusca={!!lista} onIrPara={irPara} limite={5} compacta />
        </div>

        <div style={sCard}>
          <div style={sTit}>Publicações novas{novas.length ? ` (${novas.length})` : ""} <button onClick={() => irPara("publicacoes")} style={sMais}>todas</button></div>
          {carregando && <div style={{ fontSize: 12, color: "#777" }}>Buscando no DJEN…</div>}
          {!carregando && erro && <div style={{ fontSize: 12, color: "#8a3a1a" }}>{erro}</div>}
          {!carregando && !lista && !erro && <div style={{ fontSize: 12, color: "#777" }}>Cadastre sua OAB e busque em <button onClick={() => irPara("publicacoes")} style={sMais}>Publicações</button>.</div>}
          {!carregando && lista && novas.length === 0 && <div style={{ fontSize: 12, color: "#777" }}>Nenhuma publicação nova.</div>}
          {novas.slice(0, 4).map((p) => (
            <div key={p.id} style={{ padding: "8px 0", borderTop: "1px solid rgba(0,0,0,0.07)", fontSize: 12 }}>
              <div style={{ fontWeight: "bold", color: "#2a2a2a" }}>{[p.tribunal, p.tipo, dataBR(p.data)].filter(Boolean).join(" · ")}</div>
              <div style={{ color: "#777", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{p.texto}</div>
            </div>
          ))}
          {novas.length > 4 && <button onClick={() => irPara("publicacoes")} style={{ ...sMais, marginTop: 6 }}>mais {novas.length - 4}</button>}
        </div>

        <div style={sCard}>
          <div style={sTit}>Documentos</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {ATALHOS_DOCS.map((d) => <button key={d.id} onClick={() => abrirDocumento(d.id)} style={sAtalho}>{d.icone} {d.nome}</button>)}
          </div>
          <div style={{ ...sTit, marginTop: 14 }}>Ferramentas</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {ATALHOS_FERRAMENTAS.map((f) => <button key={f.id} onClick={() => abrirFerramenta(f.id)} style={sAtalho}>{f.icone} {f.nome}</button>)}
          </div>
        </div>
      </div>
    </div>
  );
}
