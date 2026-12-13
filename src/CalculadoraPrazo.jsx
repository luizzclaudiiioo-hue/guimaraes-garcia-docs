import { calcularPrazo, dataBR, diaSemana, faltaPara } from "./prazos.js";
import { GRUPOS, PECAS, pecaPorId } from "./pecas.js";

const GOLD = "#9a6e1e";

// Cor e texto do aviso de prazo, conforme os dias (úteis ou corridos) que faltam.
export function situacao(falta, corridos = false) {
  const un = (n) => (corridos ? `dia${n > 1 ? "s" : ""}` : `dia${n > 1 ? "s" : ""} úte${n > 1 ? "is" : "il"}`);
  if (falta < 0) return { cor: "#8a3a1a", fundo: "rgba(138,58,26,0.12)", texto: "VENCIDO" };
  if (falta === 0) return { cor: "#8a3a1a", fundo: "rgba(138,58,26,0.12)", texto: "VENCE HOJE" };
  if (falta <= 3) return { cor: "#8a5a10", fundo: "rgba(230,160,40,0.18)", texto: `falta${falta > 1 ? "m" : ""} ${falta} ${un(falta)}` };
  return { cor: "#2f5a2f", fundo: "rgba(74,122,74,0.12)", texto: `faltam ${falta} ${un(falta)}` };
}

export { faltaPara } from "./prazos.js";
// Lista de peças agrupada (CPC, Juizado Cível, CPP, Juizado Criminal), para os <select>.
export function OpcoesPecas() {
  return GRUPOS.map((g) => (
    <optgroup key={g} label={g}>
      {PECAS.filter((p) => p.grupo === g).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
    </optgroup>
  ));
}

export const dataComDia = (d) => `${dataBR(d)} (${diaSemana(d)})`;

const sLabel = { display: "block", fontSize: 10, color: "#555", marginBottom: 4, fontFamily: "sans-serif", letterSpacing: 1, textTransform: "uppercase" };
const sInput = { width: "100%", boxSizing: "border-box", background: "rgba(0,0,0,0.06)", border: "1px solid rgba(90,122,90,0.3)", borderRadius: 8, color: "#2a2a2a", fontSize: 14, padding: "7px 10px", fontFamily: "sans-serif", outline: "none" };
const sChip = (on) => ({ padding: "5px 11px", borderRadius: 16, border: on ? `1px solid ${GOLD}` : "1px solid rgba(154,110,30,0.45)", background: on ? GOLD : "transparent", color: on ? "#fff" : GOLD, fontSize: 12, fontFamily: "sans-serif", cursor: "pointer" });
const sLinha = { display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12, color: "#444", padding: "2px 0" };

// Calcula um prazo avulso, sem buscar no DJEN. "valor" vem de fora para que uma publicação
// possa abrir a calculadora já preenchida.
export default function CalculadoraPrazo({ valor, onChange, extras, aberta, onAlternar, onFeriados }) {
  const { data, dias, dobro, corridos, semSuspensao } = valor;
  const peca = pecaPorId(valor.peca);
  // Mudar dias ou contagem à mão desfaz a escolha da peça, se deixar de bater com ela.
  const mudar = (campo, v) => {
    const novo = { ...valor, [campo]: v };
    if (peca && (novo.dias !== peca.dias || novo.corridos !== peca.corridos)) novo.peca = "";
    onChange(novo);
  };
  const escolherPeca = (id) => {
    const p = pecaPorId(id);
    onChange(p ? { ...valor, peca: id, dias: p.dias, corridos: p.corridos } : { ...valor, peca: "" });
  };
  const r = dias > 0 ? calcularPrazo(data, dias, { extras, emDobro: dobro, corridos, semSuspensao }) : null;
  const sit = r ? situacao(faltaPara(r, extras), corridos) : null;

  return (
    <div style={{ background: "rgba(255,255,255,0.55)", border: "1px solid rgba(154,110,30,0.3)", borderRadius: 12, padding: aberta ? "14px 16px 16px" : "10px 16px", marginBottom: 18, fontFamily: "sans-serif" }}>
      <button onClick={onAlternar} aria-expanded={aberta}
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", background: "none", border: "none", padding: 0, cursor: "pointer", color: GOLD, fontSize: 15, fontWeight: "bold", fontFamily: "Georgia, serif" }}>
        <span>⏱ Calcular prazo</span><span style={{ fontSize: 12, fontFamily: "sans-serif", fontWeight: "normal" }}>{aberta ? "Fechar ▴" : "Abrir ▾"}</span>
      </button>
      {aberta && <>
        <div style={{ fontSize: 11, color: "#666", margin: "3px 0 10px" }}>Não precisa buscar no DJEN. Em cada publicação, "Abrir na calculadora" traz os dados dela para cá.</div>
        <label style={sLabel} htmlFor="calc-peca">Peça</label>
        <select id="calc-peca" value={valor.peca || ""} onChange={(e) => escolherPeca(e.target.value)} className="pz-in" style={{ ...sInput, marginBottom: 6 }}>
          <option value="">Escolha a peça (opcional)</option>
          <OpcoesPecas />
        </select>
        {peca && <div style={{ fontSize: 12, color: "#555", marginBottom: 8 }}>{peca.dias} dias {peca.corridos ? "corridos" : "úteis"} · {peca.artigo}{peca.obs ? ` · ${peca.obs}` : ""}</div>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginTop: peca ? 0 : 6 }}>
          <div>
            <label style={sLabel} htmlFor="calc-data">Disponibilizada em</label>
            <input id="calc-data" type="date" value={data} onChange={(e) => mudar("data", e.target.value)} className="pz-in" style={sInput} />
          </div>
          <div>
            <label style={sLabel} htmlFor="calc-dias">Prazo (dias)</label>
            <input id="calc-dias" type="number" inputMode="numeric" min={1} max={120} value={dias || ""} onChange={(e) => mudar("dias", Math.min(120, Math.max(0, Number(e.target.value) || 0)))} className="pz-in" style={sInput} />
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
          {[5, 10, 15, 30].map((n) => <button key={n} onClick={() => mudar("dias", n)} style={sChip(dias === n)}>{n}</button>)}
          <button onClick={() => mudar("dobro", !dobro)} style={sChip(dobro)} aria-pressed={dobro}>Em dobro</button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <button onClick={() => mudar("corridos", false)} style={sChip(!corridos)} aria-pressed={!corridos}>Dias úteis</button>
          <button onClick={() => mudar("corridos", true)} style={sChip(corridos)} aria-pressed={corridos}>Dias corridos</button>
          {corridos && <button onClick={() => mudar("semSuspensao", !semSuspensao)} style={sChip(semSuspensao)} aria-pressed={!!semSuspensao} title="Réu preso, Lei Maria da Penha ou medida urgente: não para de 20/12 a 20/01 (CPP, art. 798-A)">Réu preso / urgente</button>}
        </div>
        {r ? (
          <div style={{ background: sit.fundo, borderRadius: 10, padding: "10px 12px" }} aria-live="polite">
            <div style={{ fontSize: 17, fontWeight: "bold", color: sit.cor, marginBottom: 3 }}>Vence {dataComDia(r.vencimento)}</div>
            <div style={sLinha}><span>Publicação</span><span>{dataComDia(r.publicacao)}</span></div>
            <div style={sLinha}><span>1º dia do prazo</span><span>{dataComDia(r.inicio)}</span></div>
            <div style={sLinha}><span>Contagem</span><span>{r.dias} dias {corridos ? "corridos" : "úteis"}{dobro ? " (em dobro)" : ""}{r.semSuspensao ? ", sem suspensão" : ""}</span></div>
            <div style={sLinha}><span>Situação hoje</span><strong style={{ color: sit.cor }}>{sit.texto}</strong></div>
            <div style={{ fontSize: 12, color: "#6a4a10", background: "rgba(230,160,40,0.16)", borderRadius: 8, padding: "8px 10px", marginTop: 8, lineHeight: 1.45 }}>
              {r.pulados.length ? <>Não contou: {r.pulados.join("; ")}.</> : <>Nenhum feriado ou suspensão no caminho (só fins de semana{corridos ? ", que contam em dias corridos" : ""}).</>}
              {" "}{extras.size ? `${extras.size} feriado(s) local(is) cadastrado(s).` : "Nenhum feriado local cadastrado."}{" "}
              {r.pulados.some((x) => x.includes("confira")) ? "Carnaval e Corpus Christi não são feriado nacional por lei: se o tribunal trabalhou, marque a data com + nos feriados locais. " : ""}
              <button onClick={onFeriados} style={{ background: "none", border: "none", padding: 0, color: GOLD, textDecoration: "underline", cursor: "pointer", fontSize: 12 }}>Feriados locais</button>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: "#777" }}>Informe a data e o número de dias.</div>
        )}
      </>}
    </div>
  );
}
