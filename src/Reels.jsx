import { useEffect, useRef, useState } from "react";
import { FORMATOS, carregarFontes, desenharSlide, canvasParaBlob } from "./reelsDesenho.js";

// Aba Reels: imagens no modelo do escritório para Reels, Stories e carrossel.
// Três jeitos de começar: tema (a IA escreve), roteiro pronto (a IA divide em imagens) ou
// manual (sem IA). Em todos, o texto fica editável e pode voltar à IA com uma correção;
// as imagens só são geradas quando o texto é aprovado.

const GOLD = "#9a6e1e";
const CHAVE_CONFIG = "reels_config";
const CONFIG_PADRAO = {
  formato: "reels",
  nomeLogo: "Luiz Claudio Guimarães R. Matos",
  rodapeNome: "Luiz Claudio Guimarães Rehem de Matos",
  rodapeOab: "OAB/SP nº 500.731",
  arraste: true,
  rodape: "compacto",
};
// Preço do modelo usado em api/reels.js (Claude Opus 5.5): US$ 4 por milhão de tokens de
// entrada e US$ 20 por milhão de saída. Câmbio só para dar uma ideia em reais.
const US_ENTRADA = 4 / 1e6, US_SAIDA = 20 / 1e6, CAMBIO = 5.5;

const sLabel = { display: "block", fontSize: 11, color: "#555", marginBottom: 5, fontFamily: "sans-serif", letterSpacing: 1, textTransform: "uppercase" };
const sInput = { width: "100%", background: "rgba(0,0,0,0.06)", border: "1px solid rgba(90,122,90,0.3)", borderRadius: 8, color: "#2a2a2a", fontSize: 14, padding: "9px 12px", fontFamily: "sans-serif", outline: "none", boxSizing: "border-box" };
const sCaixa = { background: "rgba(255,255,255,0.5)", border: "1px solid rgba(0,0,0,0.1)", borderRadius: 16, padding: "20px 18px", boxShadow: "0 2px 20px rgba(0,0,0,0.08)", marginBottom: 16 };
const sBtn = (dis) => ({ padding: "12px 18px", background: dis ? "rgba(201,168,76,0.3)" : `linear-gradient(135deg, ${GOLD}, #b8891f)`, border: "none", borderRadius: 10, color: dis ? "#8a7a50" : "#fff", fontSize: 14, fontWeight: "bold", cursor: dis ? "not-allowed" : "pointer", fontFamily: "sans-serif" });
const sBtn2 = { padding: "8px 14px", background: "transparent", border: `1px solid ${GOLD}`, borderRadius: 10, color: GOLD, fontSize: 13, cursor: "pointer", fontFamily: "sans-serif" };
const sAba = (on) => ({ flex: 1, padding: "10px 8px", border: "none", borderRadius: 10, cursor: "pointer", fontFamily: "sans-serif", fontSize: 13, background: on ? GOLD : "rgba(0,0,0,0.06)", color: on ? "#fff" : "#555" });

function lerConfig() {
  try { return { ...CONFIG_PADRAO, ...JSON.parse(localStorage.getItem(CHAVE_CONFIG) || "{}") }; } catch { return CONFIG_PADRAO; }
}
const slideVazio = () => ({ chamada: "", titulo: "", texto: "" });
const custoUS = (u) => u.entrada * US_ENTRADA + u.saida * US_SAIDA;
const dinheiro = (v, moeda) => v.toLocaleString("pt-BR", { style: "currency", currency: moeda, minimumFractionDigits: 2, maximumFractionDigits: v < 0.1 ? 3 : 2 });

// Prévia pequena de uma imagem, redesenhada a cada mudança no texto.
function Previa({ slide, opcoes, fontes, largura = 170 }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) desenharSlide(ref.current, slide, opcoes); }, [slide, opcoes, fontes]);
  const F = FORMATOS[opcoes.formato];
  return <canvas ref={ref} style={{ width: largura, height: (largura * F.h) / F.w, borderRadius: 6, boxShadow: "0 1px 8px rgba(0,0,0,0.18)", background: "#f8f5ef", flexShrink: 0 }} />;
}

export default function Reels() {
  const [config, setConfigEstado] = useState(lerConfig);
  const [verAparencia, setVerAparencia] = useState(false);
  const [modo, setModo] = useState("tema");
  const [entrada, setEntrada] = useState("");
  const [quantidade, setQuantidade] = useState(5);
  const [etapa, setEtapa] = useState("entrada"); // entrada | revisao | imagens
  const [slides, setSlides] = useState([]);
  const [legenda, setLegenda] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [conferir, setConferir] = useState([]);
  const [correcao, setCorrecao] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [usoUltimo, setUsoUltimo] = useState(null);
  const [usoTotal, setUsoTotal] = useState({ entrada: 0, saida: 0 });
  const [imagens, setImagens] = useState([]); // { url, blob, nome }
  const [fontes, setFontes] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => { carregarFontes().then(() => setFontes(true)); }, []);
  useEffect(() => () => imagens.forEach((i) => URL.revokeObjectURL(i.url)), [imagens]);

  function setConfig(chave, valor) {
    setConfigEstado((c) => {
      const n = { ...c, [chave]: valor };
      try { localStorage.setItem(CHAVE_CONFIG, JSON.stringify(n)); } catch { /* ignora */ }
      return n;
    });
  }

  const opcoesDe = (i) => ({ ...config, numero: i + 1, total: slides.length, arraste: config.arraste && i === 0 && slides.length > 1 });

  async function pedirIA(corpo) {
    setCarregando(true); setErro("");
    try {
      const res = await fetch("/api/reels", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
      const s = data.sugestao || {};
      setSlides((s.slides || []).map((x) => ({ chamada: x.chamada || "", titulo: x.titulo || "", texto: x.texto || "" })));
      setLegenda(s.legenda || "");
      setHashtags((s.hashtags || []).map((h) => "#" + String(h).replace(/^#/, "").replace(/\s+/g, "")).join(" "));
      setConferir(s.conferir || []);
      if (data.uso) { setUsoUltimo(data.uso); setUsoTotal((t) => ({ entrada: t.entrada + data.uso.entrada, saida: t.saida + data.uso.saida })); }
      setCorrecao("");
      setEtapa("revisao");
    } catch (e) { setErro(e.message || "Erro ao consultar a IA."); }
    finally { setCarregando(false); }
  }

  function comecar() {
    if (modo === "manual") {
      setSlides([slideVazio(), slideVazio(), slideVazio()]); setLegenda(""); setHashtags(""); setConferir([]); setUsoUltimo(null);
      setEtapa("revisao");
      return;
    }
    pedirIA({ modo, texto: entrada, quantidade });
  }

  function corrigir() {
    pedirIA({ modo: "corrigir", correcao, anterior: { slides, legenda, hashtags: hashtags.split(/\s+/).filter(Boolean), conferir } });
  }

  const mudarSlide = (i, campo, valor) => setSlides((l) => l.map((s, j) => (j === i ? { ...s, [campo]: valor } : s)));
  const moverSlide = (i, d) => setSlides((l) => { const n = [...l]; const j = i + d; if (j < 0 || j >= n.length) return l; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const removerSlide = (i) => setSlides((l) => l.filter((_, j) => j !== i));

  async function gerarImagens() {
    setCarregando(true); setErro("");
    try {
      await carregarFontes();
      const base = (slides[0]?.titulo || "reels").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "reels";
      const novas = [];
      for (let i = 0; i < slides.length; i++) {
        const blob = await canvasParaBlob(desenharSlide(document.createElement("canvas"), slides[i], opcoesDe(i)));
        novas.push({ blob, url: URL.createObjectURL(blob), nome: `${base}_${String(i + 1).padStart(2, "0")}.png` });
      }
      setImagens(novas);
      setEtapa("imagens");
    } catch (e) { setErro(e.message || "Erro ao gerar as imagens."); }
    finally { setCarregando(false); }
  }

  function baixar(blob, nome) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function baixarTodas() {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    imagens.forEach((i) => zip.file(i.nome, i.blob));
    baixar(await zip.generateAsync({ type: "blob" }), imagens[0].nome.replace(/_01\.png$/, "") + ".zip");
  }
  async function copiarLegenda() {
    try { await navigator.clipboard.writeText([legenda, hashtags].filter(Boolean).join("\n\n")); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* ignora */ }
  }
  function recomecar() { setEtapa("entrada"); setImagens([]); setErro(""); }

  const vazio = slides.length === 0 || slides.every((s) => !s.titulo.trim() && !s.texto.trim());

  return (
    <div style={{ fontFamily: "sans-serif" }}>
      {/* Aparência: vale para todas as imagens e fica guardada neste navegador. */}
      <div style={{ ...sCaixa, padding: "12px 18px" }}>
        <button onClick={() => setVerAparencia(!verAparencia)} style={{ ...sBtn2, border: "none", padding: 0 }}>{verAparencia ? "▾" : "▸"} Aparência das imagens · {FORMATOS[config.formato].nome}</button>
        {verAparencia && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginTop: 14 }}>
            <div>
              <label style={sLabel}>Formato</label>
              <select value={config.formato} onChange={(e) => setConfig("formato", e.target.value)} style={sInput}>
                {Object.entries(FORMATOS).map(([id, f]) => <option key={id} value={id}>{f.nome}</option>)}
              </select>
            </div>
            <div><label style={sLabel}>Nome no logo</label><input value={config.nomeLogo} onChange={(e) => setConfig("nomeLogo", e.target.value)} style={sInput} /></div>
            <div>
              <label style={sLabel}>Rodapé</label>
              <select value={config.rodape} onChange={(e) => setConfig("rodape", e.target.value)} style={sInput}>
                <option value="compacto">Compacto (uma linha)</option>
                <option value="menor">Menor (duas linhas)</option>
                <option value="normal">Grande (duas linhas)</option>
              </select>
            </div>
            <div><label style={sLabel}>Nome no rodapé</label><input value={config.rodapeNome} onChange={(e) => setConfig("rodapeNome", e.target.value)} style={sInput} /></div>
            <div><label style={sLabel}>OAB no rodapé</label><input value={config.rodapeOab} onChange={(e) => setConfig("rodapeOab", e.target.value)} style={sInput} /></div>
            <label style={{ fontSize: 13, color: "#444", display: "flex", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={config.arraste} onChange={(e) => setConfig("arraste", e.target.checked)} /> "Arraste para o lado →" na capa
            </label>
          </div>
        )}
      </div>

      {etapa === "entrada" && (
        <div style={sCaixa}>
          <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
            <button style={sAba(modo === "tema")} onClick={() => setModo("tema")}>✨ Tema (IA escreve)</button>
            <button style={sAba(modo === "roteiro")} onClick={() => setModo("roteiro")}>📋 Roteiro pronto</button>
            <button style={sAba(modo === "manual")} onClick={() => setModo("manual")}>✍️ Manual (sem IA)</button>
          </div>
          {modo === "tema" && <>
            <label style={sLabel}>Tema</label>
            <textarea value={entrada} onChange={(e) => setEntrada(e.target.value)} rows={3} style={{ ...sInput, resize: "vertical" }}
              placeholder="Ex.: remissão das dívidas do MEI; quem tem direito e como não perder o benefício" />
          </>}
          {modo === "roteiro" && <>
            <label style={sLabel}>Cole o roteiro</label>
            <textarea value={entrada} onChange={(e) => setEntrada(e.target.value)} rows={10} style={{ ...sInput, resize: "vertical" }}
              placeholder="Cole aqui o roteiro já escrito. A IA só divide em imagens e encurta, sem acrescentar conteúdo." />
          </>}
          {modo !== "manual" && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
              <label style={{ ...sLabel, margin: 0 }}>Imagens</label>
              <input type="number" min={1} max={10} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} style={{ ...sInput, width: 80 }} />
              <span style={{ fontSize: 12, color: "#777" }}>{modo === "roteiro" ? "(sugestão; segue a divisão do roteiro)" : "(de 1 a 10)"}</span>
            </div>
          )}
          {modo === "manual" && <p style={{ fontSize: 13, color: "#555", margin: 0 }}>Escreva os textos de cada imagem na próxima tela. Nada é enviado à IA.</p>}
          <div style={{ marginTop: 16 }}>
            <button onClick={comecar} disabled={carregando || (modo !== "manual" && !entrada.trim())} style={sBtn(carregando || (modo !== "manual" && !entrada.trim()))}>
              {carregando ? "A IA está escrevendo…" : modo === "manual" ? "Escrever as imagens" : "Gerar sugestão"}
            </button>
          </div>
        </div>
      )}

      {etapa === "revisao" && (
        <>
          {conferir.length > 0 && (
            <div style={{ ...sCaixa, background: "rgba(255,235,190,0.6)", borderColor: "rgba(154,110,30,0.4)" }}>
              <strong style={{ fontSize: 13, color: "#6a4a10" }}>⚠️ Confira antes de publicar</strong>
              <ul style={{ margin: "8px 0 0", paddingLeft: 20, fontSize: 13, color: "#444" }}>{conferir.map((c, i) => <li key={i}>{c}</li>)}</ul>
            </div>
          )}

          <div style={sCaixa}>
            <div style={{ fontSize: 12, color: "#777", marginBottom: 12 }}>Edite à vontade. Use <b>**palavra**</b> no texto para destacar em verde e negrito.</div>
            {slides.map((s, i) => (
              <div key={i} style={{ display: "flex", gap: 14, padding: "14px 0", borderTop: i ? "1px solid rgba(0,0,0,0.08)" : "none", flexWrap: "wrap" }}>
                <Previa slide={s} opcoes={opcoesDe(i)} fontes={fontes} />
                <div style={{ flex: 1, minWidth: 220, display: "grid", gap: 8, alignContent: "start" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontSize: 13, color: GOLD }}>{i === 0 ? "Capa" : `Imagem ${i + 1}`}</strong>
                    <span style={{ display: "flex", gap: 4 }}>
                      <button style={{ ...sBtn2, padding: "2px 8px" }} onClick={() => moverSlide(i, -1)} disabled={i === 0} title="Subir">↑</button>
                      <button style={{ ...sBtn2, padding: "2px 8px" }} onClick={() => moverSlide(i, 1)} disabled={i === slides.length - 1} title="Descer">↓</button>
                      <button style={{ ...sBtn2, padding: "2px 8px", color: "#8a3a1a", borderColor: "#8a3a1a" }} onClick={() => removerSlide(i)} title="Excluir">✕</button>
                    </span>
                  </div>
                  <input value={s.chamada} onChange={(e) => mudarSlide(i, "chamada", e.target.value)} placeholder="Chamada (ex.: DIREITO TRIBUTÁRIO · MEI)" style={sInput} />
                  <input value={s.titulo} onChange={(e) => mudarSlide(i, "titulo", e.target.value)} placeholder="Título" style={{ ...sInput, fontWeight: "bold" }} />
                  <textarea value={s.texto} onChange={(e) => mudarSlide(i, "texto", e.target.value)} rows={3} placeholder="Texto" style={{ ...sInput, resize: "vertical" }} />
                </div>
              </div>
            ))}
            <button style={sBtn2} onClick={() => setSlides((l) => [...l, slideVazio()])} disabled={slides.length >= 10}>+ Imagem</button>
          </div>

          <div style={sCaixa}>
            <label style={sLabel}>Legenda do post</label>
            <textarea value={legenda} onChange={(e) => setLegenda(e.target.value)} rows={4} style={{ ...sInput, resize: "vertical" }} />
            <label style={{ ...sLabel, marginTop: 10 }}>Hashtags</label>
            <input value={hashtags} onChange={(e) => setHashtags(e.target.value)} style={sInput} />
          </div>

          <div style={sCaixa}>
            <label style={sLabel}>Pedir correção à IA</label>
            <textarea value={correcao} onChange={(e) => setCorrecao(e.target.value)} rows={2} style={{ ...sInput, resize: "vertical" }}
              placeholder="Ex.: deixe a capa mais curta; troque a imagem 3 por uma sobre o prazo de adesão; tom mais formal" />
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
              <button onClick={corrigir} disabled={carregando || !correcao.trim() || vazio} style={sBtn(carregando || !correcao.trim() || vazio)}>{carregando ? "A IA está corrigindo…" : "Corrigir com a IA"}</button>
              <span style={{ fontSize: 12, color: "#777" }}>A IA parte do texto como está agora, com as suas edições.</span>
            </div>
          </div>

          {erro && <div style={{ color: "#8a3a1a", fontSize: 13, marginBottom: 12 }}>{erro}</div>}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <button onClick={gerarImagens} disabled={carregando || vazio} style={sBtn(carregando || vazio)}>✓ Aprovar e gerar imagens</button>
            <button onClick={recomecar} style={sBtn2}>Começar de novo</button>
          </div>
        </>
      )}

      {etapa === "imagens" && (
        <div style={sCaixa}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
            <button onClick={baixarTodas} style={sBtn(false)}>⬇ Baixar todas (.zip)</button>
            <button onClick={() => setEtapa("revisao")} style={sBtn2}>← Voltar e editar</button>
            <button onClick={recomecar} style={sBtn2}>Novo post</button>
          </div>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            {imagens.map((img) => (
              <div key={img.url} style={{ textAlign: "center" }}>
                <img src={img.url} alt={img.nome} style={{ width: 200, borderRadius: 6, boxShadow: "0 1px 8px rgba(0,0,0,0.18)", display: "block" }} />
                <button onClick={() => baixar(img.blob, img.nome)} style={{ ...sBtn2, marginTop: 6, fontSize: 12 }}>⬇ PNG</button>
              </div>
            ))}
          </div>
          {(legenda || hashtags) && (
            <div style={{ marginTop: 18 }}>
              <label style={sLabel}>Legenda</label>
              <div style={{ whiteSpace: "pre-wrap", fontSize: 14, color: "#333", background: "rgba(0,0,0,0.04)", borderRadius: 8, padding: 12 }}>{[legenda, hashtags].filter(Boolean).join("\n\n")}</div>
              <button onClick={copiarLegenda} style={{ ...sBtn2, marginTop: 8 }}>{copiado ? "Copiada ✓" : "Copiar legenda"}</button>
            </div>
          )}
        </div>
      )}

      {erro && etapa !== "revisao" && <div style={{ color: "#8a3a1a", fontSize: 13, marginTop: 8 }}>{erro}</div>}

      {usoTotal.entrada + usoTotal.saida > 0 && (
        <div style={{ fontSize: 12, color: "#777", marginTop: 8 }}>
          Custo da IA{usoUltimo ? ` · último pedido: ${dinheiro(custoUS(usoUltimo), "USD")}` : ""} · nesta sessão: {dinheiro(custoUS(usoTotal), "USD")} (≈ {dinheiro(custoUS(usoTotal) * CAMBIO, "BRL")})
        </div>
      )}
    </div>
  );
}
