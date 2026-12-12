// Resultado de "Vários documentos de uma vez": vários documentos gerados com os mesmos dados.
import { useRef, useState } from "react";
import PreviaDocumento, { docxParaPdf } from "./PreviaDocumento.jsx";
import { baixar } from "./arquivoLocal.js";

const GOLD = "#9a6e1e";
const GOLD_L = "#b8891f";
const sBtnAcao = (primario, dis) => ({ flex: "1 1 200px", padding: "12px 0", borderRadius: 10, cursor: dis ? "default" : "pointer", fontFamily: "sans-serif", fontSize: 14, fontWeight: "bold", opacity: dis ? 0.5 : 1,
  border: primario ? "none" : `1px solid ${GOLD}`, background: primario ? `linear-gradient(135deg, ${GOLD}, ${GOLD_L})` : "rgba(255,255,255,0.7)", color: primario ? "#1a2940" : GOLD });
const sMini = { background: "#fff", border: "1px solid rgba(0,0,0,0.15)", borderRadius: 6, cursor: "pointer", fontSize: 12, padding: "4px 9px", fontFamily: "sans-serif", color: "#444" };

export default function KitPronto({ docs, cliente, onVoltar, onNovo, onMesmoCliente, onEnviar }) {
  const [vendo, setVendo] = useState(null);
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");
  const pdfs = useRef({}).current; // PDFs já gerados (não gera duas vezes o mesmo)

  async function pdfDe(i) {
    if (!pdfs[i]) pdfs[i] = await docxParaPdf(docs[i].blob, docs[i].nome);
    return pdfs[i];
  }

  async function executar(rotulo, fn) {
    if (ocupado) return;
    setOcupado(rotulo); setErro("");
    try { await fn(); } catch (e) { setErro(e.message || String(e)); } finally { setOcupado(""); }
  }

  const baixarZip = (pdf) => executar(pdf ? "zip-pdf" : "zip-word", async () => {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    for (const [i, d] of docs.entries()) {
      if (pdf) setOcupado(`zip-pdf:${i + 1}`);
      zip.file(`${d.nome}.${pdf ? "pdf" : "docx"}`, pdf ? await pdfDe(i) : d.blob);
    }
    baixar(await zip.generateAsync({ type: "blob" }), `Documentos_${cliente.replace(/\s+/g, "_")}${pdf ? "_PDF" : ""}.zip`);
  });

  const pdfUnico = () => executar("unico", async () => {
    const { juntarArquivos } = await import("./ferramentasPdf.js");
    const arquivos = [];
    for (const [i, d] of docs.entries()) {
      setOcupado(`unico:${i + 1}`);
      arquivos.push(new File([await pdfDe(i)], `${d.nome}.pdf`, { type: "application/pdf" }));
    }
    const r = await juntarArquivos(arquivos);
    baixar(r.blob, `Documentos_${cliente.replace(/\s+/g, "_")}.pdf`);
  });

  // Leva todos os PDFs para as ferramentas de PDF do app (juntar com outros arquivos, numerar…).
  const enviarPdfs = () => executar("enviar", async () => {
    const arquivos = [];
    for (const [i, d] of docs.entries()) {
      setOcupado(`enviar:${i + 1}`);
      arquivos.push(new File([await pdfDe(i)], `${d.nome}.pdf`, { type: "application/pdf" }));
    }
    onEnviar(arquivos, "juntar");
  });
  const paraEditor = (d) => onEnviar([new File([d.blob], `${d.nome}.docx`, { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })], "texto");

  if (vendo !== null) {
    const d = docs[vendo];
    return <PreviaDocumento blob={d.blob} nomeArquivo={d.nome} titulo={d.titulo} textoVoltar="← Voltar à lista" onVoltar={() => setVendo(null)} onNovo={onNovo} onMesmoCliente={onMesmoCliente} onEnviar={onEnviar} />;
  }

  const progresso = (chave) => { const [k, n] = ocupado.split(":"); return k === chave ? (n ? ` ${n}/${docs.length}…` : "…") : ""; };

  return (
    <div style={{ fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8 }}>
        <span style={{ fontSize: 11, color: "#555555", letterSpacing: 1, textTransform: "uppercase" }}>Documentos de {cliente}</span>
        <button onClick={onVoltar} style={{ background: "none", border: "none", color: "#666666", cursor: "pointer", fontSize: 13 }}>← Corrigir dados</button>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        <button onClick={pdfUnico} disabled={!!ocupado} style={sBtnAcao(true, ocupado && !ocupado.startsWith("unico"))}>{ocupado.startsWith("unico") ? `⏳ Gerando PDF${progresso("unico")}` : "📑 Tudo num PDF só"}</button>
        <button onClick={() => baixarZip(false)} disabled={!!ocupado} style={sBtnAcao(false, ocupado && ocupado !== "zip-word")}>{ocupado === "zip-word" ? "⏳ Preparando…" : "📄 Todos em Word (.zip)"}</button>
        <button onClick={() => baixarZip(true)} disabled={!!ocupado} style={sBtnAcao(false, ocupado && !ocupado.startsWith("zip-pdf"))}>{ocupado.startsWith("zip-pdf") ? `⏳ Gerando PDFs${progresso("zip-pdf")}` : "🗂️ PDFs separados (.zip)"}</button>
      </div>
      {onEnviar && (
        <div style={{ margin: "-4px 0 14px", fontSize: 13, color: "#555" }}>
          <button onClick={enviarPdfs} disabled={!!ocupado} style={{ ...sMini, background: "#fff", padding: "6px 12px", fontSize: 13 }}>{ocupado.startsWith("enviar") ? `⏳ Gerando PDFs${progresso("enviar")}` : "📚 Levar todos para as ferramentas de PDF"}</button>
          <span style={{ marginLeft: 8 }}>para juntar com outros arquivos, numerar ou comprimir.</span>
        </div>
      )}
      {erro && <p style={{ fontSize: 13, color: "#8a3a1a", margin: "0 0 12px" }}>❌ {erro}</p>}

      {docs.map((d, i) => (
        <div key={d.tipo} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "10px 12px", background: "rgba(255,255,255,0.7)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 10, marginBottom: 8 }}>
          <span style={{ fontSize: 20 }}>{d.icone}</span>
          <span style={{ flex: 1, minWidth: 160, fontSize: 14, color: "#2a2a2a" }}>{d.titulo}</span>
          <button style={sMini} onClick={() => setVendo(i)}>👁 Ver</button>
          {onEnviar && <button style={sMini} onClick={() => paraEditor(d)} title="Abrir no editor de texto do app">✏️ Editar</button>}
          <button style={sMini} onClick={() => baixar(d.blob, `${d.nome}.docx`)}>⬇ Word</button>
          <button style={sMini} disabled={!!ocupado} onClick={() => executar(`pdf${i}`, async () => baixar(await pdfDe(i), `${d.nome}.pdf`))}>{ocupado === `pdf${i}` ? "⏳ PDF…" : "⬇ PDF"}</button>
        </div>
      ))}

      <p style={{ color: "#666666", fontSize: 12, lineHeight: 1.5, margin: "12px 0 20px" }}>
        Use "Ver" para conferir cada documento antes de protocolar. Os PDFs podem ter pequenas diferenças de fonte e quebra de página em relação ao Word.
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button onClick={onMesmoCliente} style={{ flex: "1 1 200px", padding: "12px 0", background: "none", border: `1px solid ${GOLD}`, borderRadius: 10, color: GOLD, fontSize: 14, cursor: "pointer" }}>+ Outro documento para este cliente</button>
        <button onClick={onNovo} style={{ flex: "1 1 200px", padding: "12px 0", background: "none", border: "1px solid rgba(0,0,0,0.15)", borderRadius: 10, color: "#555555", fontSize: 14, cursor: "pointer" }}>+ Novo cliente</button>
      </div>
    </div>
  );
}
