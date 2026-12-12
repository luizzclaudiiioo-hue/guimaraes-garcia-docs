import { useEffect, useRef, useState } from "react";
import { renderAsync } from "docx-preview";
import { fontesSubstitutas } from "./fontesPdf.js";
import fonte400 from "@fontsource/archivo-narrow/files/archivo-narrow-latin-400-normal.woff2?url";
import fonte400i from "@fontsource/archivo-narrow/files/archivo-narrow-latin-400-italic.woff2?url";
import fonte700 from "@fontsource/archivo-narrow/files/archivo-narrow-latin-700-normal.woff2?url";
import fonte700i from "@fontsource/archivo-narrow/files/archivo-narrow-latin-700-italic.woff2?url";

const GOLD = "#9a6e1e";
const GOLD_L = "#b8891f";
const LARGURA_PAGINA = 794; // A4 (21cm) em px

// Os modelos usam "Arial Nova Cond" (fonte do Office). Se o aparelho não tiver,
// tenta Arial Narrow e, por fim, a Archivo Narrow que vai junto com o app.
// Cada variação aponta para o arquivo dela ("Arial Nova Cond Bold" etc.): apontar o
// negrito para a fonte normal instalada fazia o negrito sumir no PDF.
function cssFontes(embutidas) {
  const abs = (u) => embutidas?.[u] || new URL(u, window.location.href).href;
  const face = (url, peso, estilo, sufixo) => {
    const locais = sufixo
      ? [`Arial Nova Cond ${sufixo}`, `ArialNovaCond-${sufixo.replace(" ", "")}`, `ArialNova-Cond${sufixo.replace(" ", "")}`, `Arial Narrow ${sufixo}`, `ArialNarrow-${sufixo.replace(" ", "")}`]
      : ["Arial Nova Cond", "ArialNovaCond", "ArialNova-Cond", "Arial Narrow", "ArialNarrow"];
    return `@font-face { font-family: "Arial Nova Cond"; font-weight: ${peso}; font-style: ${estilo};
    src: ${locais.map((n) => `local("${n}")`).join(", ")}, url("${abs(url)}") format("woff2"); }`;
  };
  return [face(fonte400, 400, "normal", ""), face(fonte400i, 400, "italic", "Italic"), face(fonte700, 700, "normal", "Bold"), face(fonte700i, 700, "italic", "Bold Italic")].join("\n");
}

// experimental: calcula as tabulações (sem isso cada tabulação vira um espaço fixo).
const OPCOES_RENDER = { className: "docx", inWrapper: true, breakPages: true, renderHeaders: true, renderFooters: true, experimental: true };

// Altura de uma linha "simples" no Word, em proporção ao tamanho da letra: vem das medidas
// de cada fonte. O espaçamento "1,5" do Word é 1,5 × esse valor; o navegador, sem isto,
// usaria 1,5 × o tamanho da letra e as linhas ficariam mais juntas que no Word.
const LINHA_SIMPLES = [
  [/calibri|carlito/i, 1.221], [/cambria|caladea/i, 1.172], [/book antiqua|palatino/i, 1.172],
  [/segoe/i, 1.33], [/century gothic/i, 1.225], [/verdana/i, 1.215], [/tahoma/i, 1.207],
  [/georgia|gelasio/i, 1.136], [/courier/i, 1.133], [/garamond/i, 1.127],
];
const linhaSimples = (familia) => LINHA_SIMPLES.find(([re]) => re.test(familia))?.[1] ?? 1.15; // Arial, Times e afins: 1,15

// Acertos no que o docx-preview desenha, para ficar como no Word:
// 1) o estilo padrão de parágrafo ("Normal") não chegava ao texto: a regra saía como
//    ".docx p, p.docx_normal span" e a fonte/tamanho ficavam no <p>, perdendo para o padrão
//    do documento aplicado em cada <span>;
// 2) espaçamento entre linhas "múltiplo" passa a considerar a fonte (LINHA_SIMPLES), e
//    "pelo menos X pt" passa a ser o maior entre X e a linha simples;
// 3) espera o cálculo das tabulações, que o docx-preview faz meio segundo depois.
async function acertarDocx(container) {
  // Espaçamento "múltiplo" (1,5 etc.) e "pelo menos X pt": o docx-preview somava X ao tamanho
  // da letra (calc(100% + X)), deixando contratos quase em espaço duplo.
  const multiplo = (css) => css
    .replace(/line-height:\s*([\d.]+)\s*(;|$|})/g, (_, n, fim) => `line-height: calc(${n} * var(--linha-simples, 1.15))${fim}`)
    .replace(/line-height:\s*calc\(100% \+ ([\d.]+(?:pt|px))\)/g, (_, min) => `line-height: max(${min}, calc(var(--linha-simples, 1.15) * 1em))`);
  for (const st of container.querySelectorAll("style")) {
    let css = st.textContent;
    if (!css.includes(".docx")) continue;
    css = css.replace(/\.docx (\w+), (\w+)\.(docx_[\w-]+) ([^{},]+)\{/g, (_, alvo, alvo2, classe, filho) => `.docx :where(${alvo}) ${filho.trim()}, ${alvo2}.${classe} ${filho}{`);
    // Estilo de tabela não vence o estilo do parágrafo (no Word, o "Normal" prevalece dentro da tabela).
    css = css.replace(/(table\.docx_[\w-]+) (p|span)\b/g, ":where($1) $2");
    // Listas numeradas: o número ocupa o recuo deslocado, e o texto começa alinhado, como no Word.
    const recuos = {};
    css.replace(/p\.(docx-num-[\w-]+) \{[^}]*text-indent:\s*-([\d.]+pt)/g, (_, cls, rec) => { recuos[cls] = rec; return ""; });
    css = css.replace(/p\.(docx-num-[\w-]+):before \{/g, (m, cls) => (recuos[cls] ? `${m} display: inline-block; min-width: ${recuos[cls]}; text-indent: 0;` : m));
    // O docx-preview liga a hifenização automática; o Word só hifeniza se o documento pedir.
    css = css.replace(/hyphens:\s*auto/g, "hyphens: manual");
    st.textContent = multiplo(css);
  }
  for (const el of container.querySelectorAll("[style*='line-height']")) el.setAttribute("style", multiplo(el.getAttribute("style")));
  // Cada parágrafo usa a medida da fonte do seu texto (a do primeiro trecho com letras).
  for (const p of container.querySelectorAll("section.docx p")) {
    const trecho = [...p.querySelectorAll("span")].find((s) => s.textContent.trim()) || p;
    p.style.setProperty("--linha-simples", String(linhaSimples(getComputedStyle(trecho).fontFamily)));
  }
  if (container.querySelector("[class$='-tab-stop']")) await new Promise((ok) => setTimeout(ok, 650));
}

const px = (v) => parseFloat(v) || 0;

// Monta o HTML para impressão: o texto corre livre entre as páginas, com margens do Word;
// cabeçalho e rodapé ficam fixos (repetem em toda página) e os espaçadores de thead/tfoot
// reservam a área deles em cada página.
function htmlImpressao(container, titulo, fontes = cssFontes()) {
  const secoes = Array.from(container.querySelectorAll("section.docx"));
  const sec = secoes[0];
  const cs = getComputedStyle(sec);
  const [padT, padR, padB, padL] = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(px);
  const cab = sec.querySelector(":scope > header");
  const rod = sec.querySelector(":scope > footer");
  const cabTopo = cab ? padT + px(getComputedStyle(cab).marginTop) : 0;
  const rodBase = rod ? padB + px(getComputedStyle(rod).marginBottom) : 0;
  const estilos = Array.from(container.querySelectorAll("style")).map((el) => el.outerHTML).join("\n");
  // Tamanho do papel do próprio documento (A4, Ofício, Carta, paisagem…); sem a medida, A4.
  const medida = (v) => (/^[\d.]+(pt|px|cm|mm|in)$/.test(v || "") ? v : "");
  const [largPapel, altPapel] = [medida(sec.style.width), medida(sec.style.minHeight || sec.style.height)];
  const papel = largPapel && altPapel ? `${largPapel} ${altPapel}` : "A4";
  const artigos = secoes.map((s, i) => {
    const art = s.querySelector(":scope > article");
    return `<div class="${i > 0 ? "quebra" : ""}">${art ? art.innerHTML : ""}</div>`;
  }).join("");

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${titulo.replace(/[<>&"]/g, "")}</title>
    <style>${fontes}</style>${estilos}
    <style>
      @page { size: ${papel}; margin: 0; }
      html, body { margin: 0; padding: 0; background: #fff; font-family: "Arial Nova Cond", sans-serif; }
      .docx-wrapper { background: #fff !important; padding: 0 !important; display: block !important; }
      .docx-wrapper > section.docx { padding: 0 !important; margin: 0 !important; width: auto !important; min-height: 0 !important; box-shadow: none !important; display: block !important; }
      .cab, .rod { position: fixed; left: ${padL}px; right: ${padR}px; margin: 0 !important; min-height: 0 !important; }
      .cab { top: ${cabTopo}px; } .rod { bottom: ${rodBase}px; }
      table.pg { border-collapse: collapse; width: 100%; table-layout: fixed; }
      table.pg > * > tr > td { padding: 0 ${padR}px 0 ${padL}px; }
      .quebra { break-before: page; page-break-before: always; }
      .aviso { font: 14px sans-serif; background: #fdf3dc; color: #5a4210; padding: 12px 16px; border-bottom: 1px solid #e4cf9c; position: relative; z-index: 1; }
      @media screen { .cab, .rod { position: static; } }
      @media print { .aviso { display: none; } }
    </style></head>
    <body><div class="aviso">Na janela de impressão, escolha <b>Salvar como PDF</b> como destino.
    No iPhone: toque em Compartilhar → Imprimir → Compartilhar novamente → Salvar em Arquivos.</div>
    <div class="docx-wrapper"><section class="docx">
      ${cab ? `<header class="cab">${cab.innerHTML}</header>` : ""}
      ${rod ? `<footer class="rod">${rod.innerHTML}</footer>` : ""}
      <table class="pg">
        <thead><tr><td><div id="esp-topo" data-min="${padT}" data-inicio="${cabTopo}"></div></td></tr></thead>
        <tfoot><tr><td><div id="esp-base" data-min="${padB}" data-inicio="${rodBase}"></div></td></tr></tfoot>
        <tbody><tr><td>${artigos}</td></tr></tbody>
      </table>
    </section></div></body></html>`;
}

// Reserva no topo e na base de cada página a área ocupada pelo cabeçalho e pelo rodapé.
// A altura é medida já na aba de impressão, com o cabeçalho na posição fixa.
function ajustarEspacos(doc) {
  [["esp-topo", ".cab"], ["esp-base", ".rod"]].forEach(([id, sel]) => {
    const esp = doc.getElementById(id);
    const el = doc.querySelector(sel);
    let altura = 0;
    if (el) {
      el.style.position = "fixed";
      altura = el.offsetHeight;
      el.style.position = "";
    }
    const total = Math.max(Number(esp.dataset.min), el ? Number(esp.dataset.inicio) + altura : 0);
    esp.style.height = `${total}px`;
  });
}

// Arquivos de fonte em base64, para a página do PDF ir completa ao servidor.
const cacheFontes = {};
async function fontesEmbutidas() {
  for (const u of [fonte400, fonte400i, fonte700, fonte700i]) {
    if (!cacheFontes[u]) {
      const b = await (await fetch(u)).blob();
      cacheFontes[u] = await new Promise((ok, erro) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = erro; fr.readAsDataURL(b); });
    }
  }
  return cssFontes(cacheFontes);
}

// O servidor (api/pdf.js, o mesmo do editor de Texto) abre a página, ajusta os espaços do
// cabeçalho/rodapé e devolve o PDF pronto para baixar.
// Fotos grandes (ex.: laudo com fotos do celular) passam do limite de envio da Vercel.
// Cada imagem pesada é refeita no tamanho em que aparece na página, a `dpi` pontos por
// polegada: continua nítida no PDF e fica bem mais leve. Imagens pequenas ficam como estão.
const carregarImagem = (src) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });
async function reduzirImagens(container, dpi) {
  for (const img of container.querySelectorAll("img[src^='data:']")) {
    const src = img.getAttribute("src");
    if (src.length < 150000 || /^data:image\/(svg|gif)/.test(src)) continue;
    const r = img.getBoundingClientRect();
    const larguraCss = r.width || img.width || 600;
    const alturaCss = r.height || img.height || 600;
    let foto;
    try { foto = await carregarImagem(src); } catch { continue; }
    const fator = Math.min(1, (larguraCss * dpi) / 96 / foto.naturalWidth, (alturaCss * dpi) / 96 / foto.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(foto.naturalWidth * fator));
    canvas.height = Math.max(1, Math.round(foto.naturalHeight * fator));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(foto, 0, 0, canvas.width, canvas.height);
    // PNG com transparência continua PNG (logotipos sobre fundo colorido); o resto vira JPEG.
    let transparente = false;
    if (/^data:image\/png/.test(src)) {
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < px.length; i += 4 * 7) if (px[i] < 250) { transparente = true; break; }
    }
    if (!transparente) { ctx.globalCompositeOperation = "destination-over"; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    const novo = canvas.toDataURL(transparente ? "image/png" : "image/jpeg", 0.85);
    if (novo.length < src.length) img.setAttribute("src", novo);
  }
}

async function pdfNoServidor(container, titulo) {
  const fontes = await fontesEmbutidas();
  const montar = async () => {
    let h = htmlImpressao(container, titulo, fontes);
    // Outras fontes do modelo (ex.: Arial no rodapé): equivalentes embutidas, o servidor não as tem.
    const extras = await fontesSubstitutas(h);
    if (extras) h = h.replace("</head>", () => `<style>${extras}</style></head>`);
    const script = `<script>(async () => { try { await document.fonts.ready; (${ajustarEspacos.toString()})(document);
      window.__pdfPronto = true; } catch (e) { window.__pdfErro = String((e && e.message) || e); } })();</script>`;
    return h.replace("</body></html>", () => `${script}</body></html>`);
  };
  let html = await montar();
  // A Vercel aceita até 4,5 MB por envio: reduz as fotos (300 dpi; se ainda não couber, menos).
  for (const dpi of [300, 200, 150, 110]) {
    if (html.length <= 4.3e6) break;
    await reduzirImagens(container, dpi);
    html = await montar();
  }
  if (html.length > 4.3e6) throw new Error("o documento tem imagens demais para gerar o PDF no servidor");
  const r = await fetch("/api/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ html }) });
  if (!r.ok || !/pdf/.test(r.headers.get("content-type") || "")) {
    const j = await r.json().catch(() => ({}));
    throw new Error(j.error || (r.status === 404 ? "servidor de PDF indisponível" : `erro ${r.status}`));
  }
  return r.blob();
}

// Word → PDF sem passar pela tela (usado também pelo Conversor): desenha o .docx fora da
// tela, com as imagens em base64, e o servidor devolve o PDF.
export async function docxParaPdf(blob, nome = "documento") {
  const oculto = document.createElement("div");
  oculto.style.cssText = "position:absolute;left:-10000px;top:0;width:900px";
  document.body.appendChild(oculto);
  try {
    await renderAsync(blob, oculto, null, { ...OPCOES_RENDER, ignoreLastRenderedPageBreak: true, useBase64URL: true });
    await acertarDocx(oculto);
    if (!oculto.querySelector("section.docx")) throw new Error("documento vazio ou inválido");
    await document.fonts.ready;
    return await pdfNoServidor(oculto, nome);
  } finally {
    oculto.remove();
  }
}

function baixar(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PreviaDocumento({ blob, nomeArquivo, titulo, onVoltar, onNovo, onMesmoCliente, onEnviar, textoVoltar = "← Corrigir dados" }) {
  const areaRef = useRef(null);
  const docRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [status, setStatus] = useState("carregando");

  useEffect(() => {
    let ativo = true;
    setStatus("carregando");
    renderAsync(blob, docRef.current, null, { ...OPCOES_RENDER, ignoreLastRenderedPageBreak: false })
      .then(() => acertarDocx(docRef.current))
      .then(() => ativo && setStatus("ok"))
      .catch(() => ativo && setStatus("erro"));
    return () => { ativo = false; };
  }, [blob]);

  // Reduz a página A4 para caber na largura da tela (celular)
  useEffect(() => {
    const ajustar = () => {
      const largura = areaRef.current?.clientWidth || LARGURA_PAGINA;
      setZoom(Math.min(1, largura / (LARGURA_PAGINA + 24)));
    };
    ajustar();
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, []);

  // Abre o documento numa aba própria e chama a impressão: "Salvar como PDF"
  // gera um PDF com texto pesquisável, aceito pelos sistemas dos tribunais.
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [erroPdf, setErroPdf] = useState("");

  // Baixar PDF: gerado no servidor e baixado direto, sem a janela de impressão.
  async function baixarPdf() {
    if (gerandoPdf) return;
    setGerandoPdf(true);
    setErroPdf("");
    try {
      // Imagens em base64 (o servidor não alcança os endereços temporários do navegador)
      baixar(await docxParaPdf(blob, nomeArquivo), nomeArquivo + ".pdf");
    } catch (e) {
      setErroPdf(e.message || String(e));
    } finally {
      setGerandoPdf(false);
    }
  }

  // Leva o PDF para as ferramentas de PDF do app (juntar com outros arquivos, numerar…).
  async function enviarPdf() {
    if (gerandoPdf) return;
    setGerandoPdf(true);
    setErroPdf("");
    try {
      onEnviar([new File([await docxParaPdf(blob, nomeArquivo)], nomeArquivo + ".pdf", { type: "application/pdf" })], "juntar");
    } catch (e) {
      setErroPdf(e.message || String(e));
    } finally {
      setGerandoPdf(false);
    }
  }

  // Reserva: abre o documento numa aba e chama a impressão ("Salvar como PDF").
  async function imprimirPdf() {
    // A aba precisa ser aberta já no clique, senão o navegador a bloqueia
    const janela = window.open("", "_blank");
    if (!janela) {
      alert("O navegador bloqueou a nova aba. Permita pop-ups para este site e tente de novo.");
      return;
    }
    janela.document.write('<p style="font-family:sans-serif;padding:16px">Preparando o PDF...</p>');

    // Renderiza de novo, fora da tela e sem zoom, só com as quebras de página explícitas
    const oculto = document.createElement("div");
    oculto.style.cssText = "position:absolute;left:-10000px;top:0;width:900px";
    document.body.appendChild(oculto);
    try {
      await renderAsync(blob, oculto, null, { ...OPCOES_RENDER, ignoreLastRenderedPageBreak: true });
      await acertarDocx(oculto);
      await document.fonts.ready;
      const html = htmlImpressao(oculto, nomeArquivo);
      janela.document.open();
      janela.document.write(html);
      janela.document.close();
      await janela.document.fonts.ready;
      ajustarEspacos(janela.document);
      setTimeout(() => { janela.focus(); janela.print(); }, 300);
    } catch {
      janela.close();
      alert("Não foi possível gerar o PDF. Baixe o arquivo Word.");
    } finally {
      oculto.remove();
    }
  }

  const sEnviar = { background: "#fff", border: "1px solid rgba(154,110,30,0.45)", borderRadius: 8, padding: "6px 12px", cursor: "pointer", fontSize: 13, color: "#5a4210", fontFamily: "sans-serif" };
  const sBtnAcao = (primario) => ({ flex: "1 1 160px", padding: "13px 0", borderRadius: 10, cursor: "pointer", fontFamily: "sans-serif", fontSize: 14, fontWeight: "bold", letterSpacing: 0.5,
    border: primario ? "none" : `1px solid ${GOLD}`, background: primario ? `linear-gradient(135deg, ${GOLD}, ${GOLD_L})` : "rgba(255,255,255,0.7)", color: primario ? "#1a2940" : GOLD });

  return (
    <>
      <style>{cssFontes()}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8 }}>
        <span style={{ fontSize: 11, color: "#555555", fontFamily: "sans-serif", letterSpacing: 1, textTransform: "uppercase" }}>Prévia — {titulo}</span>
        <button onClick={onVoltar} style={{ background: "none", border: "none", color: "#666666", cursor: "pointer", fontSize: 13, fontFamily: "sans-serif", whiteSpace: "nowrap" }}>{textoVoltar}</button>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        <button onClick={() => baixar(blob, nomeArquivo + ".docx")} style={sBtnAcao(true)}>📄 Baixar Word</button>
        <button onClick={baixarPdf} disabled={status !== "ok" || gerandoPdf} style={{ ...sBtnAcao(false), opacity: status === "ok" && !gerandoPdf ? 1 : 0.5 }}>{gerandoPdf ? "⏳ Gerando PDF..." : "📑 Baixar PDF"}</button>
      </div>
      {onEnviar && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", margin: "-4px 0 14px", fontFamily: "sans-serif", fontSize: 13, color: "#555" }}>
          <span>Continuar neste documento:</span>
          <button onClick={() => onEnviar([new File([blob], nomeArquivo + ".docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })], "texto")} style={sEnviar}>✏️ Editar no editor de texto</button>
          <button onClick={enviarPdf} disabled={status !== "ok" || gerandoPdf} style={{ ...sEnviar, opacity: status === "ok" && !gerandoPdf ? 1 : 0.5 }}>🔄 Enviar ao Conversor</button>
        </div>
      )}
      {erroPdf && (
        <p style={{ fontSize: 13, color: "#8a3a1a", fontFamily: "sans-serif", margin: "0 0 12px", lineHeight: 1.5 }}>
          Não foi possível gerar o PDF direto ({erroPdf}).{" "}
          <button onClick={imprimirPdf} style={{ background: "none", border: "none", color: GOLD, textDecoration: "underline", cursor: "pointer", padding: 0, font: "inherit" }}>Abrir a janela de impressão</button> e escolher "Salvar como PDF".
        </p>
      )}

      <div ref={areaRef} style={{ background: "#9aa39a", borderRadius: 10, padding: 12, maxHeight: "70vh", overflow: "auto" }}>
        {status === "carregando" && <p style={{ textAlign: "center", color: "#fff", fontFamily: "sans-serif" }}>Montando a prévia...</p>}
        {status === "erro" && <p style={{ textAlign: "center", color: "#fff", fontFamily: "sans-serif" }}>Não foi possível mostrar a prévia. Você ainda pode baixar o arquivo Word.</p>}
        <div ref={docRef} className="previa-docx" style={{ zoom }} />
      </div>
      <style>{`.previa-docx .docx-wrapper { background: transparent; padding: 0; } .previa-docx section.docx { margin-bottom: 12px; }`}</style>

      <p style={{ color: "#666666", fontSize: 12, fontFamily: "sans-serif", lineHeight: 1.5, margin: "12px 0 20px" }}>
        A prévia e o PDF podem ter pequenas diferenças de fonte e quebra de página em relação ao Word. Confira antes de protocolar.
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {onMesmoCliente && (
          <button onClick={onMesmoCliente} style={{ flex: "1 1 200px", padding: "12px 0", background: "none", border: `1px solid ${GOLD}`, borderRadius: 10, color: GOLD, fontSize: 14, cursor: "pointer", fontFamily: "sans-serif" }}>
            + Outro documento para este cliente
          </button>
        )}
        <button onClick={onNovo} style={{ flex: "1 1 200px", padding: "12px 0", background: "none", border: "1px solid rgba(0,0,0,0.15)", borderRadius: 10, color: "#555555", fontSize: 14, cursor: "pointer", fontFamily: "sans-serif" }}>
          {onMesmoCliente ? "+ Novo cliente" : "+ Novo Documento"}
        </button>
      </div>
    </>
  );
}
