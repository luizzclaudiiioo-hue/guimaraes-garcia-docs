import { useRef, useState } from "react";
import { baixar } from "./arquivoLocal.js";
import { docxParaPdf } from "./PreviaDocumento.jsx";
import { imagensParaPdf, nomeBase, pdfParaImagens, pdfParaWord } from "./conversoes.js";

const GOLD = "#9a6e1e";
const GOLD_L = "#b8891f";

const MODOS = [
  { id: "img-pdf", de: "JPG", para: "PDF", icone: "🖼️", titulo: "Imagem → PDF", desc: "Junta fotos e prints (JPG, PNG) num PDF, uma imagem por página.", aceita: "image/*", varios: true },
  { id: "pdf-img", de: "PDF", para: "JPG", icone: "📸", titulo: "PDF → JPG", desc: "Cada página do PDF vira uma imagem JPG.", aceita: ".pdf,application/pdf", varios: true },
  { id: "word-pdf", de: "Word", para: "PDF", icone: "📑", titulo: "Word → PDF", desc: "Gera o PDF de arquivos .docx, pronto para protocolar.", aceita: ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document", varios: true },
  { id: "pdf-word", de: "PDF", para: "Word", icone: "📄", titulo: "PDF → Word", desc: "Transforma o PDF em arquivo Word (.docx), com as páginas iguais às do original.", aceita: ".pdf,application/pdf", varios: true },
];

const sLabel = { display: "block", fontSize: 11, color: "#555555", marginBottom: 5, fontFamily: "sans-serif", letterSpacing: 1, textTransform: "uppercase" };
const sBtn = (dis) => ({ marginTop: 16, width: "100%", padding: "14px 0", background: dis ? "rgba(201,168,76,0.3)" : `linear-gradient(135deg, ${GOLD}, ${GOLD_L})`, border: "none", borderRadius: 10, color: "#1a2940", fontSize: 15, fontWeight: "bold", cursor: dis ? "not-allowed" : "pointer", fontFamily: "sans-serif", letterSpacing: 0.5 });
const sMini = { background: "none", border: "1px solid rgba(0,0,0,0.15)", borderRadius: 6, cursor: "pointer", fontSize: 12, padding: "2px 7px", fontFamily: "sans-serif", color: "#444" };
const sOpcao = { display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontFamily: "sans-serif", color: "#333", cursor: "pointer" };

const tamanho = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function confere(modo, f) {
  if (modo === "img-pdf") return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name);
  if (modo === "word-pdf") return /\.docx$/i.test(f.name);
  return /\.pdf$/i.test(f.name) || f.type === "application/pdf";
}

export default function Conversor() {
  const [modo, setModo] = useState("img-pdf");
  const [arquivos, setArquivos] = useState([]);
  const [convertendo, setConvertendo] = useState(false);
  const [progresso, setProgresso] = useState("");
  const [resultado, setResultado] = useState(null); // { ok: [...nomes], erros: [...], avisos: [...] }
  const [arrastando, setArrastando] = useState(false);
  const [paginaImg, setPaginaImg] = useState("a4");
  const [umPdf, setUmPdf] = useState(true);
  const [dpi, setDpi] = useState(200);
  const [modoWord, setModoWord] = useState("original");
  const entrada = useRef(null);
  const m = MODOS.find((x) => x.id === modo);

  function trocarModo(id) {
    if (convertendo) return;
    setModo(id);
    setArquivos([]);
    setResultado(null);
    setProgresso("");
  }

  function adicionar(lista) {
    const todos = [...lista];
    const validos = todos.filter((f) => confere(modo, f));
    const recusados = todos.filter((f) => !confere(modo, f));
    setResultado(recusados.length ? { ok: [], avisos: [], erros: recusados.map((f) => `"${f.name}" não é ${modo === "img-pdf" ? "uma imagem" : modo === "word-pdf" ? (/\.doc$/i.test(f.name) ? "um .docx (arquivos .doc antigos: abra no Word e salve como .docx)" : "um arquivo Word (.docx)") : "um PDF"}.`) } : null);
    setArquivos((a) => [...a, ...validos.map((f) => ({ id: Math.random().toString(36).slice(2), f }))]);
  }

  function mover(i, d) {
    setArquivos((a) => { const n = [...a]; const j = i + d; if (j < 0 || j >= n.length) return a; [n[i], n[j]] = [n[j], n[i]]; return n; });
  }

  async function converter() {
    if (!arquivos.length || convertendo) return;
    setConvertendo(true);
    setResultado(null);
    const ok = [], erros = [], avisos = [];
    const fs = arquivos.map((a) => a.f);
    try {
      if (modo === "img-pdf") {
        const grupos = umPdf ? [fs] : fs.map((f) => [f]);
        for (const g of grupos) {
          try {
            const nome = `${nomeBase(g[0].name)}.pdf`;
            baixar(await imagensParaPdf(g, { pagina: paginaImg, aoProgredir: setProgresso }), nome);
            ok.push(nome);
          } catch (e) { erros.push(e.message); }
        }
      } else if (modo === "pdf-img") {
        for (const f of fs) {
          try {
            setProgresso(`Abrindo "${f.name}"…`);
            const imgs = await pdfParaImagens(f, { dpi, aoProgredir: (t) => setProgresso(`${f.name}: ${t}`) });
            if (imgs.length === 1) { baixar(imgs[0].blob, imgs[0].nome); ok.push(imgs[0].nome); }
            else {
              // Várias páginas: um .zip com as imagens (o navegador bloqueia muitos downloads seguidos).
              setProgresso(`${f.name}: juntando as ${imgs.length} imagens num .zip…`);
              const JSZip = (await import("jszip")).default;
              const zip = new JSZip();
              imgs.forEach((x) => zip.file(x.nome, x.blob));
              const nome = `${nomeBase(f.name)}-imagens.zip`;
              baixar(await zip.generateAsync({ type: "blob" }), nome);
              ok.push(`${nome} (${imgs.length} imagens)`);
            }
          } catch (e) { erros.push(e.message); }
        }
      } else if (modo === "word-pdf") {
        for (const [i, f] of fs.entries()) {
          try {
            setProgresso(`Gerando o PDF ${fs.length > 1 ? `${i + 1} de ${fs.length} ` : ""}(“${f.name}”)…`);
            const nome = `${nomeBase(f.name)}.pdf`;
            baixar(await docxParaPdf(f, nomeBase(f.name)), nome);
            ok.push(nome);
          } catch (e) { erros.push(`"${f.name}": ${e.message || e}`); }
        }
      } else if (modo === "pdf-word") {
        for (const f of fs) {
          try {
            const { blob, avisos: av } = await pdfParaWord(f, { modo: modoWord, aoProgredir: (t) => setProgresso(`${f.name}: ${t}`) });
            const nome = `${nomeBase(f.name)}.docx`;
            baixar(blob, nome);
            ok.push(nome);
            avisos.push(...av.map((a) => `${f.name}: ${a}`));
          } catch (e) { erros.push(`"${f.name}": ${e.message || e}`); }
        }
      }
    } finally {
      setConvertendo(false);
      setProgresso("");
      setResultado({ ok, erros, avisos });
      if (ok.length && !erros.length) setArquivos([]);
    }
  }

  return (
    <div style={{ fontFamily: "sans-serif" }}>
      <label style={sLabel}>Tipo de conversão</label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, marginBottom: 18 }}>
        {MODOS.map((x) => (
          <button key={x.id} onClick={() => trocarModo(x.id)} disabled={convertendo}
            style={{ padding: "12px 8px", borderRadius: 12, cursor: convertendo ? "default" : "pointer", textAlign: "center",
              border: modo === x.id ? `2px solid ${GOLD}` : "1px solid rgba(0,0,0,0.12)", background: modo === x.id ? "rgba(154,110,30,0.12)" : "rgba(255,255,255,0.6)" }}>
            <div style={{ fontSize: 22 }}>{x.icone}</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: modo === x.id ? GOLD : "#2a2a2a", marginTop: 4 }}>{x.de} → {x.para}</div>
          </button>
        ))}
      </div>

      <p style={{ fontSize: 13, color: "#555", margin: "0 0 12px", lineHeight: 1.5 }}>{m.desc}</p>

      <div
        onClick={() => entrada.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); adicionar(e.dataTransfer.files); }}
        style={{ border: `2px dashed ${arrastando ? GOLD : "rgba(90,122,90,0.45)"}`, borderRadius: 12, padding: "26px 12px", textAlign: "center", cursor: "pointer",
          background: arrastando ? "rgba(154,110,30,0.08)" : "rgba(0,0,0,0.03)", color: "#555", fontSize: 14 }}>
        <div style={{ fontSize: 26, marginBottom: 6 }}>📂</div>
        Arraste {m.de === "JPG" ? "as imagens" : `o${m.varios ? "s" : ""} arquivo${m.varios ? "s" : ""} ${m.de}`} aqui ou <span style={{ color: GOLD, textDecoration: "underline" }}>clique para escolher</span>
        <input ref={entrada} type="file" accept={m.aceita} multiple={m.varios} style={{ display: "none" }}
          onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
      </div>

      {arquivos.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <label style={{ ...sLabel, marginBottom: 6 }}>{arquivos.length} arquivo{arquivos.length > 1 ? "s" : ""}{modo === "img-pdf" && umPdf && arquivos.length > 1 ? " · ordem das páginas" : ""}</label>
            <button onClick={() => setArquivos([])} disabled={convertendo} style={{ ...sMini, border: "none", textDecoration: "underline", color: GOLD }}>limpar</button>
          </div>
          {arquivos.map((a, i) => (
            <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", background: "rgba(255,255,255,0.7)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8, marginBottom: 5, fontSize: 13 }}>
              <span style={{ color: "#888", width: 20 }}>{i + 1}.</span>
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={a.f.name}>{a.f.name}</span>
              <span style={{ color: "#888", fontSize: 12 }}>{tamanho(a.f.size)}</span>
              {modo === "img-pdf" && arquivos.length > 1 && <>
                <button onClick={() => mover(i, -1)} disabled={convertendo || i === 0} style={sMini} title="Subir">↑</button>
                <button onClick={() => mover(i, 1)} disabled={convertendo || i === arquivos.length - 1} style={sMini} title="Descer">↓</button>
              </>}
              <button onClick={() => setArquivos((x) => x.filter((y) => y.id !== a.id))} disabled={convertendo} style={sMini} title="Tirar da lista">✕</button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 22px", marginTop: 14 }}>
        {modo === "img-pdf" && <>
          <label style={sOpcao}><input type="checkbox" checked={umPdf} onChange={(e) => setUmPdf(e.target.checked)} /> Juntar tudo num só PDF</label>
          <label style={sOpcao}>Página:
            <select value={paginaImg} onChange={(e) => setPaginaImg(e.target.value)} style={{ padding: "3px 6px", borderRadius: 6 }}>
              <option value="a4">A4 com margem</option>
              <option value="imagem">Do tamanho da imagem</option>
            </select>
          </label>
        </>}
        {modo === "pdf-img" && (
          <label style={sOpcao}>Qualidade:
            <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))} style={{ padding: "3px 6px", borderRadius: 6 }}>
              <option value={100}>Leve (100 dpi)</option>
              <option value={200}>Normal (200 dpi)</option>
              <option value={300}>Alta (300 dpi)</option>
            </select>
          </label>
        )}
        {modo === "pdf-word" && (
          <label style={sOpcao}>Resultado:
            <select value={modoWord} onChange={(e) => setModoWord(e.target.value)} style={{ padding: "3px 6px", borderRadius: 6 }}>
              <option value="original">Igual ao original (páginas como imagem)</option>
              <option value="texto">Texto editável</option>
            </select>
          </label>
        )}
      </div>

      <button onClick={converter} disabled={!arquivos.length || convertendo} style={sBtn(!arquivos.length || convertendo)}>
        {convertendo ? "⏳ Convertendo…" : `Converter para ${m.para}`}
      </button>
      {progresso && <p style={{ fontSize: 13, color: "#555", margin: "10px 0 0", textAlign: "center" }}>{progresso}</p>}

      {resultado && (resultado.ok.length > 0 || resultado.erros.length > 0) && (
        <div style={{ marginTop: 14, fontSize: 13, lineHeight: 1.55 }}>
          {resultado.ok.length > 0 && (
            <div style={{ background: "rgba(74,122,74,0.12)", border: "1px solid rgba(74,122,74,0.3)", borderRadius: 8, padding: "10px 12px", color: "#2f5a2f", marginBottom: 8 }}>
              ✅ Baixado{resultado.ok.length > 1 ? "s" : ""}: {resultado.ok.join(", ")}
            </div>
          )}
          {resultado.avisos.map((a, i) => (
            <div key={i} style={{ background: "#fdf3dc", border: "1px solid #e4cf9c", borderRadius: 8, padding: "8px 12px", color: "#5a4210", marginBottom: 6 }}>⚠️ {a}</div>
          ))}
          {resultado.erros.map((e, i) => (
            <div key={i} style={{ background: "rgba(138,58,26,0.08)", border: "1px solid rgba(138,58,26,0.25)", borderRadius: 8, padding: "8px 12px", color: "#8a3a1a", marginBottom: 6 }}>❌ {e}</div>
          ))}
        </div>
      )}

      <p style={{ color: "#777", fontSize: 12, lineHeight: 1.5, margin: "18px 0 0" }}>
        {modo === "word-pdf"
          ? "O PDF é montado a partir do Word e pode ter pequenas diferenças de fonte e quebra de página. Para documentos com número de página no rodapé, abra o arquivo na aba 📝 Texto e use Exportar PDF."
          : modo === "pdf-word"
            ? (modoWord === "original"
              ? "Cada página do PDF entra no Word exatamente como é, com timbre, carimbos, assinaturas e imagens. O texto não fica editável. A conversão é feita no seu navegador."
              : "O Word sai com o texto, negrito, itálico, alinhamento e tamanhos do PDF, para editar; imagens e logotipos não vêm, e páginas escaneadas entram como imagem. Confira antes de usar.")
            : "A conversão é feita no seu navegador: os arquivos não são enviados ao servidor."}
      </p>
    </div>
  );
}
