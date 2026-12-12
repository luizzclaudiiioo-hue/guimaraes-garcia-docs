import { dataComDia, situacao } from "./CalculadoraPrazo.jsx";

const GOLD = "#9a6e1e";
const sLink = { background: "none", border: "none", padding: "6px 0", color: GOLD, cursor: "pointer", fontSize: 13, fontFamily: "sans-serif", textDecoration: "underline" };

// Agenda: os prazos das publicações buscadas, do mais próximo ao mais distante.
export default function Agenda({ comPrazo, lidas, carregando, temBusca, onIrPara, limite, compacta }) {
  const itens = comPrazo.filter(({ pz }) => pz.vencimento && pz.falta >= -3)
    .sort((a, b) => a.pz.vencimento - b.pz.vencimento)
    .slice(0, limite || undefined);
  return (
    <div style={{ fontFamily: "sans-serif" }}>
      {!compacta && <div style={{ fontFamily: "Georgia, serif", color: GOLD, fontSize: 15, fontWeight: "bold", margin: "0 0 8px" }}>📅 Prazos das publicações</div>}
      {carregando && <div style={{ fontSize: 12, color: "#777", padding: "6px 0" }}>Buscando publicações no DJEN…</div>}
      {!carregando && !temBusca && (
        <div style={{ fontSize: 12, color: "#777", padding: "6px 0" }}>
          Busque suas publicações para ver os prazos aqui.{" "}
          {onIrPara && <button onClick={() => onIrPara("publicacoes")} style={{ ...sLink, padding: 0, fontSize: 12 }}>Ir para Publicações</button>}
        </div>
      )}
      {!carregando && temBusca && itens.length === 0 && <div style={{ fontSize: 12, color: "#777", padding: "6px 0" }}>Nenhum prazo em aberto nas publicações buscadas.</div>}
      {itens.map(({ p, pz }) => {
        const sit = situacao(pz.falta, pz.corridos);
        return (
          <div key={p.id} style={{ padding: "8px 0", borderTop: "1px solid rgba(0,0,0,0.07)", fontSize: 12, color: "#444", opacity: lidas[p.id] ? 0.7 : 1 }}>
            <span style={{ display: "inline-block", color: sit.cor, background: sit.fundo, borderRadius: 10, padding: "1px 8px", fontWeight: "bold", fontSize: 11 }}>{dataComDia(pz.vencimento)} · {sit.texto}</span>
            <div style={{ fontWeight: "bold", color: "#2a2a2a", margin: "3px 0 1px" }}>{pz.peca ? `${pz.peca.nome} · ` : ""}{pz.dias} dias {pz.corridos ? "corridos" : "úteis"}</div>
            <div style={{ color: "#777", wordBreak: "break-word" }}>{p.processo || "Processo não informado"}{p.orgao ? ` · ${p.orgao}` : p.tribunal ? ` · ${p.tribunal}` : ""}</div>
          </div>
        );
      })}
      {!compacta && temBusca && onIrPara && <button onClick={() => onIrPara("publicacoes")} style={{ ...sLink, fontSize: 12 }}>Ver as publicações e mudar o prazo de cada uma</button>}
    </div>
  );
}
