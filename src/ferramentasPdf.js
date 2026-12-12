// Ferramentas de PDF do Conversor: juntar, comprimir, separar, girar e numerar páginas.
// Tudo é feito no navegador (os arquivos não saem do computador) e sem IA.

import { abrirPdf, canvasParaBlob, desenharPagina, imagensParaPdf, nomeBase } from "./conversoes.js";

const pdfLib = () => import("pdf-lib");
const MB = 1048576;
const blobPdf = (bytes) => new Blob([bytes], { type: "application/pdf" });

export const ehPdf = (f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf";

// Páginas do PDF como imagens num PDF novo (mesmo tamanho de página). Usado para PDFs
// protegidos, que o pdf-lib não consegue editar, e na compressão máxima.
async function pdfComoImagens(arquivo, { dpi = 200, qualidade = 0.8, aoProgredir } = {}) {
  const { PDFDocument } = await pdfLib();
  const doc = await abrirPdf(arquivo);
  const novo = await PDFDocument.create();
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      aoProgredir?.(`página ${n} de ${doc.numPages}…`);
      const pag = await doc.getPage(n);
      const vp = pag.getViewport({ scale: 1 });
      const canvas = await desenharPagina(pag, dpi / 72);
      const img = await novo.embedJpg(await (await canvasParaBlob(canvas, "image/jpeg", qualidade)).arrayBuffer());
      canvas.width = canvas.height = 0;
      novo.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
      pag.cleanup();
    }
  } finally {
    doc.fechar();
  }
  return novo;
}

// PDF com assinatura digital (ICP-Brasil, gov.br etc.): qualquer alteração invalida a
// assinatura, então avisamos. A marca "/ByteRange" só existe em PDFs assinados.
function assinado(bytes) {
  const alvo = [47, 66, 121, 116, 101, 82, 97, 110, 103, 101]; // "/ByteRange"
  outer: for (let i = 0, n = bytes.length - alvo.length; i <= n; i++) {
    if (bytes[i] !== 47) continue;
    for (let k = 1; k < alvo.length; k++) if (bytes[i + k] !== alvo[k]) continue outer;
    return true;
  }
  return false;
}
const avisoAssinatura = (nome) => `"${nome}" tem assinatura digital: o arquivo novo não mantém a validade da assinatura. Para protocolar um documento assinado, use o original (ou assine de novo depois).`;

// Abre o PDF para editar. Se ele tiver proteção (restrição de edição), as páginas entram
// como imagem, com aviso: o conteúdo continua igual, mas o texto deixa de ser selecionável.
async function carregarPdf(arquivo, aoProgredir) {
  const { PDFDocument } = await pdfLib();
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const avisos = assinado(bytes) ? [avisoAssinatura(arquivo.name)] : [];
  try {
    return { doc: await PDFDocument.load(bytes, { updateMetadata: false }), avisos };
  } catch (e) {
    if (!/encrypt/i.test(e?.message || "")) throw new Error(`"${arquivo.name}" não é um PDF válido.`);
    const doc = await pdfComoImagens(arquivo, { aoProgredir: (t) => aoProgredir?.(`${arquivo.name} (protegido): ${t}`) });
    return { doc, avisos: [...avisos, `"${arquivo.name}" tem proteção contra edição: as páginas dele entraram como imagem (o texto não fica selecionável).`] };
  }
}

async function salvar(doc) {
  return blobPdf(await doc.save({ useObjectStreams: true }));
}

// ---------- 1. Juntar ----------
// PDFs e imagens, na ordem da lista, num PDF só. Imagens entram numa folha A4 com margem
// ou do tamanho da imagem.
export async function juntarArquivos(arquivos, { paginaImg = "a4", aoProgredir } = {}) {
  const { PDFDocument } = await pdfLib();
  const saida = await PDFDocument.create();
  const avisos = [];
  for (const [i, f] of arquivos.entries()) {
    aoProgredir?.(`Juntando ${i + 1} de ${arquivos.length} (“${f.name}”)…`);
    let doc;
    if (ehPdf(f)) {
      const r = await carregarPdf(f, aoProgredir);
      doc = r.doc;
      avisos.push(...r.avisos);
    } else {
      doc = await PDFDocument.load(await (await imagensParaPdf([f], { pagina: paginaImg })).arrayBuffer());
    }
    const pags = await saida.copyPages(doc, doc.getPageIndices());
    pags.forEach((p) => saida.addPage(p));
  }
  aoProgredir?.("Gravando o PDF…");
  return { blob: await salvar(saida), paginas: saida.getPageCount(), avisos };
}

// ---------- 2. Comprimir ----------
// As imagens dentro do PDF (fotos, digitalizações) são reduzidas e regravadas em JPEG; o
// texto continua texto. Cada nível limita a resolução das imagens (em dpi, para uma folha A4)
// e a qualidade do JPEG.
export const NIVEIS = [
  { id: "leve", nome: "Leve (melhor qualidade)", dpi: 200, q: 0.8 },
  { id: "recomendado", nome: "Recomendada", dpi: 150, q: 0.72 },
  { id: "forte", nome: "Forte", dpi: 110, q: 0.6 },
  { id: "maxima", nome: "Máxima (arquivo menor)", dpi: 80, q: 0.5 },
];

async function recomprimirImagens(doc, { dpi, q }, aoProgredir) {
  const { PDFName, PDFRawStream, PDFNumber, PDFArray, decodePDFRawStream } = await pdfLib();
  const N = (s) => PDFName.of(s);
  const imagens = doc.context.enumerateIndirectObjects()
    .filter(([, o]) => o instanceof PDFRawStream && o.dict.get(N("Subtype")) === N("Image"));
  const ladoMax = Math.round(dpi * 11.7); // lado maior de uma folha A4, em polegadas
  let mexidas = 0;
  for (const [k, [ref, obj]] of imagens.entries()) {
    aoProgredir?.(`imagem ${k + 1} de ${imagens.length}…`);
    const d = obj.dict;
    const num = (chave) => { const v = d.lookup(N(chave)); return v instanceof PDFNumber ? v.asNumber() : null; };
    const w = num("Width"), h = num("Height");
    if (!w || !h || num("BitsPerComponent") !== 8 || d.get(N("ImageMask")) || d.get(N("Decode")) || w * h > 40e6) continue;
    let filtro = d.lookup(N("Filter"));
    if (filtro instanceof PDFArray) { if (filtro.size() !== 1) continue; filtro = filtro.lookup(0); }
    const cs = d.lookup(N("ColorSpace"));
    let comps = cs === N("DeviceRGB") ? 3 : cs === N("DeviceGray") ? 1 : null;
    if (cs instanceof PDFArray && cs.lookup(0) === N("ICCBased")) comps = cs.lookup(1)?.dict?.lookup(N("N"))?.asNumber?.() ?? null;
    if (comps !== 1 && comps !== 3) continue; // CMYK, cores indexadas etc. ficam como estão
    const antes = obj.contents.length;
    let fonte;
    try {
      if (filtro === N("DCTDecode")) {
        fonte = await createImageBitmap(new Blob([obj.contents], { type: "image/jpeg" }));
      } else if (filtro === N("FlateDecode") || !filtro) {
        if (d.get(N("DecodeParms")) || w * h < 40000) continue; // imagens pequenas (ícones) não valem a pena
        const px = filtro ? decodePDFRawStream(obj).decode() : obj.contents;
        if (px.length < w * h * comps) continue;
        const rgba = new Uint8ClampedArray(w * h * 4);
        for (let i = 0, j = 0; i < w * h; i++, j += 4) {
          if (comps === 3) { rgba[j] = px[i * 3]; rgba[j + 1] = px[i * 3 + 1]; rgba[j + 2] = px[i * 3 + 2]; }
          else rgba[j] = rgba[j + 1] = rgba[j + 2] = px[i];
          rgba[j + 3] = 255;
        }
        fonte = await createImageBitmap(new ImageData(rgba, w, h));
      } else continue;
    } catch { continue; }
    const red = Math.min(1, ladoMax / Math.max(w, h));
    const nw = Math.max(1, Math.round(w * red)), nh = Math.max(1, Math.round(h * red));
    const canvas = document.createElement("canvas");
    canvas.width = nw; canvas.height = nh;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, nw, nh);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(fonte, 0, 0, nw, nh);
    fonte.close?.();
    const jpg = new Uint8Array(await (await canvasParaBlob(canvas, "image/jpeg", q)).arrayBuffer());
    canvas.width = canvas.height = 0;
    if (jpg.length >= antes * 0.9) continue; // não ganhou nada: mantém a original
    const novo = doc.context.stream(jpg, { Type: "XObject", Subtype: "Image", Width: nw, Height: nh, ColorSpace: "DeviceRGB", BitsPerComponent: 8, Filter: "DCTDecode" });
    const mascara = d.get(N("SMask")); // transparência (logotipos em PNG) continua valendo
    if (mascara) novo.dict.set(N("SMask"), mascara);
    doc.context.assign(ref, novo);
    mexidas++;
  }
  return mexidas;
}

// alvoMB: tamanho desejado. Sem ele, usa o nível escolhido; com ele, vai do nível mais leve ao
// mais forte até caber. paginasComoImagem: se nem o nível máximo bastar, transforma as páginas
// em imagem (o texto deixa de ser selecionável), reduzindo até caber.
export async function comprimirPdf(arquivo, { nivel = "recomendado", alvoMB = null, paginasComoImagem = false, aoProgredir } = {}) {
  const { PDFDocument } = await pdfLib();
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const antes = bytes.length;
  const alvo = alvoMB ? alvoMB * MB : null;
  const avisos = [];
  const temAssinatura = assinado(bytes);
  try {
    await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (!/encrypt/i.test(e?.message || "")) throw new Error(`"${arquivo.name}" não é um PDF válido.`);
    if (!paginasComoImagem) throw new Error(`"${arquivo.name}" tem proteção contra edição. Marque "Se precisar, transformar as páginas em imagem" para comprimir assim mesmo.`);
  }
  const tentativas = alvo ? NIVEIS : NIVEIS.filter((n) => n.id === nivel);
  let melhor = null;
  for (const n of tentativas) {
    let blob;
    try {
      const doc = await PDFDocument.load(bytes, { updateMetadata: false });
      await recomprimirImagens(doc, n, (t) => aoProgredir?.(`${arquivo.name} · ${n.nome.split(" ")[0].toLowerCase()}: ${t}`));
      aoProgredir?.(`${arquivo.name}: gravando…`);
      blob = await salvar(doc);
    } catch (e) {
      if (/encrypt/i.test(e?.message || "")) break;
      throw e;
    }
    if (!melhor || blob.size < melhor.blob.size) melhor = { blob, como: n.nome };
    if (!alvo || blob.size <= alvo) break;
  }
  if (alvo && (!melhor || melhor.blob.size > alvo) && paginasComoImagem) {
    for (const [dpi, qualidade] of [[150, 0.65], [120, 0.6], [100, 0.55], [80, 0.5], [65, 0.45]]) {
      const doc = await pdfComoImagens(arquivo, { dpi, qualidade, aoProgredir: (t) => aoProgredir?.(`${arquivo.name} · páginas como imagem (${dpi} dpi): ${t}`) });
      const blob = await salvar(doc);
      if (!melhor || blob.size < melhor.blob.size) melhor = { blob, como: `páginas como imagem, ${dpi} dpi`, imagem: true };
      if (blob.size <= alvo) break;
    }
    if (melhor?.imagem) avisos.push(`"${arquivo.name}": para chegar ao tamanho, as páginas viraram imagem (o texto não fica selecionável).`);
  }
  if (!melhor || melhor.blob.size >= antes) {
    avisos.push(`"${arquivo.name}" já estava compacto: não foi possível reduzir mais sem perder conteúdo. O arquivo baixado é o original.`);
    return { blob: blobPdf(bytes), antes, depois: antes, avisos };
  }
  if (temAssinatura) avisos.push(avisoAssinatura(arquivo.name));
  if (alvo && melhor.blob.size > alvo) {
    avisos.push(`"${arquivo.name}" ficou com ${(melhor.blob.size / MB).toFixed(1)} MB, acima de ${alvoMB} MB.${paginasComoImagem ? "" : ' Marque "Se precisar, transformar as páginas em imagem" ou use "Separar" por tamanho máximo.'}`);
  }
  return { blob: melhor.blob, antes, depois: melhor.blob.size, como: melhor.como, avisos };
}

// ---------- 3. Separar / extrair ----------
// Lê "1-3, 5, 8-" (8- = da 8 até o fim). Devolve grupos de índices (base 0), um por trecho.
export function lerIntervalos(texto, total) {
  const grupos = [];
  for (const parte of String(texto).split(/[,;]+/).map((s) => s.trim()).filter(Boolean)) {
    const m = parte.match(/^(\d*)\s*(?:-|–|a|até)\s*(\d*)$/i) || parte.match(/^(\d+)$/);
    if (!m) throw new Error(`Não entendi "${parte}". Use, por exemplo: 1-3, 5, 8-12.`);
    const ini = Number(m[1] || 1);
    const fim = m[2] === undefined ? ini : Number(m[2] || total);
    if (ini < 1 || fim < 1 || ini > total || fim > total) throw new Error(`"${parte}": o PDF tem ${total} página${total > 1 ? "s" : ""}.`);
    const g = [];
    for (let p = Math.min(ini, fim); p <= Math.max(ini, fim); p++) g.push(p - 1);
    if (fim < ini) g.reverse();
    grupos.push(g);
  }
  if (!grupos.length) throw new Error("Informe as páginas, por exemplo: 1-3, 5, 8-12.");
  return grupos;
}

const faixa = (g) => (g.length === 1 ? `pag ${g[0] + 1}` : g.every((p, i) => !i || p === g[i - 1] + 1) ? `pags ${g[0] + 1}-${g.at(-1) + 1}` : `${g.length} pags`);

async function montar(doc, indices) {
  const { PDFDocument } = await pdfLib();
  const novo = await PDFDocument.create();
  (await novo.copyPages(doc, indices)).forEach((p) => novo.addPage(p));
  return salvar(novo);
}

export async function contarPaginas(arquivo) {
  const { PDFDocument } = await pdfLib();
  try {
    return (await PDFDocument.load(await arquivo.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })).getPageCount();
  } catch {
    return null;
  }
}

// modo: "intervalos" (juntos num PDF ou um arquivo por trecho), "cada" (a cada N páginas)
// ou "tamanho" (partes de até maxMB). Devolve [{ nome, blob }].
export async function separarPdf(arquivo, { modo = "intervalos", intervalos = "", separados = false, cada = 1, maxMB = 5, aoProgredir } = {}) {
  const { doc, avisos } = await carregarPdf(arquivo, aoProgredir);
  const total = doc.getPageCount();
  const base = nomeBase(arquivo.name);
  let grupos;
  if (modo === "intervalos") {
    grupos = lerIntervalos(intervalos, total);
    if (!separados) grupos = [grupos.flat()];
  } else if (modo === "cada") {
    const n = Math.max(1, Math.floor(Number(cada) || 1));
    grupos = [];
    for (let i = 0; i < total; i += n) grupos.push(Array.from({ length: Math.min(n, total - i) }, (_, k) => i + k));
  } else {
    // Por tamanho: cada parte leva o máximo de páginas que cabe no limite (busca binária).
    const max = Math.max(0.1, Number(maxMB) || 5) * MB;
    const saida = [];
    let ini = 0;
    const tam = async (fim) => montar(doc, Array.from({ length: fim - ini }, (_, k) => ini + k));
    while (ini < total) {
      aoProgredir?.(`Parte ${saida.length + 1} (a partir da página ${ini + 1})…`);
      let bom = ini + 1, blobBom = await tam(bom);
      if (blobBom.size > max) avisos.push(`A página ${ini + 1} sozinha tem ${(blobBom.size / MB).toFixed(1)} MB, acima do limite: use "Comprimir" nela.`);
      else {
        let passo = 1, ruim = null;
        while (ruim === null) { // dobra até passar do limite
          const t = Math.min(total, bom + passo);
          if (t === bom) break;
          const b = await tam(t);
          if (b.size <= max) { bom = t; blobBom = b; passo *= 2; if (t === total) break; } else ruim = t;
        }
        while (ruim !== null && ruim - bom > 1) {
          const meio = Math.floor((bom + ruim) / 2);
          const b = await tam(meio);
          if (b.size <= max) { bom = meio; blobBom = b; } else ruim = meio;
        }
      }
      saida.push({ g: Array.from({ length: bom - ini }, (_, k) => ini + k), blob: blobBom });
      ini = bom;
    }
    const dig = String(saida.length).length;
    return {
      arquivos: saida.map((s, i) => ({ nome: saida.length === 1 ? `${base}.pdf` : `${base} - parte ${String(i + 1).padStart(dig, "0")} (${faixa(s.g)}).pdf`, blob: s.blob })),
      avisos,
    };
  }
  const arquivos = [];
  const dig = String(grupos.length).length;
  for (const [i, g] of grupos.entries()) {
    aoProgredir?.(`Montando ${i + 1} de ${grupos.length}…`);
    const nome = grupos.length === 1 ? `${base} (${faixa(g)}).pdf` : `${base} - parte ${String(i + 1).padStart(dig, "0")} (${faixa(g)}).pdf`;
    arquivos.push({ nome, blob: await montar(doc, g) });
  }
  return { arquivos, avisos };
}

// ---------- 4. Girar ----------
// Miniaturas das páginas, para escolher o que girar. Devolve [{ url, largura, altura }].
export async function miniaturas(arquivo, { largura = 120, aoCada } = {}) {
  const doc = await abrirPdf(arquivo);
  const lista = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const pag = await doc.getPage(n);
      const vp = pag.getViewport({ scale: 1 });
      const canvas = await desenharPagina(pag, largura / Math.max(vp.width, vp.height));
      const m = { url: URL.createObjectURL(await canvasParaBlob(canvas, "image/jpeg", 0.7)), largura: canvas.width, altura: canvas.height };
      canvas.width = canvas.height = 0;
      lista.push(m);
      aoCada?.(m, n - 1, doc.numPages);
      pag.cleanup();
    }
  } finally {
    doc.fechar();
  }
  return lista;
}

// giros: graus a somar em cada página (múltiplos de 90), na ordem das páginas.
export async function girarPaginas(arquivo, giros) {
  const { degrees } = await pdfLib();
  const { doc, avisos } = await carregarPdf(arquivo);
  doc.getPages().forEach((p, i) => {
    const g = giros[i] || 0;
    if (g % 360) p.setRotation(degrees((((p.getRotation().angle + g) % 360) + 360) % 360));
  });
  return { blob: await salvar(doc), avisos };
}

// ---------- 5. Numerar ----------
export const FORMATOS = {
  "pagina-de": { nome: "Página 1 de 10", f: (n, t) => `Página ${n} de ${t}` },
  numero: { nome: "1", f: (n) => String(n) },
  barra: { nome: "1/10", f: (n, t) => `${n}/${t}` },
  fls: { nome: "Fls. 1", f: (n) => `Fls. ${n}` },
};
export const POSICOES = {
  "inf-dir": "Embaixo, à direita",
  "inf-centro": "Embaixo, no centro",
  "inf-esq": "Embaixo, à esquerda",
  "sup-dir": "No alto, à direita",
  "sup-centro": "No alto, no centro",
};

export async function numerarPaginas(arquivo, { formato = "pagina-de", posicao = "inf-dir", inicio = 1, pularPrimeira = false, tamanho = 10, aoProgredir } = {}) {
  const { StandardFonts, rgb, degrees } = await pdfLib();
  const { doc, avisos } = await carregarPdf(arquivo, aoProgredir);
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const pags = doc.getPages();
  const ini = Math.floor(Number(inicio) || 1);
  const total = pags.length + ini - 1;
  const margem = 28; // ~1 cm da borda
  pags.forEach((p, i) => {
    if (pularPrimeira && i === 0) return;
    const texto = FORMATOS[formato].f(i + ini, total);
    const larg = fonte.widthOfTextAtSize(texto, tamanho);
    const caixa = p.getCropBox();
    const rot = ((p.getRotation().angle % 360) + 360) % 360;
    // Posição como a página aparece na tela (com o giro), depois convertida para o PDF.
    const [vw, vh] = rot % 180 ? [caixa.height, caixa.width] : [caixa.width, caixa.height];
    const [lado, alto] = [posicao.split("-")[1], posicao.startsWith("sup")];
    const vx = lado === "dir" ? vw - margem - larg : lado === "esq" ? margem : (vw - larg) / 2;
    const vy = alto ? vh - margem - tamanho * 0.75 : margem - tamanho * 0.25;
    const { x, y, width: W, height: H } = caixa;
    const [ux, uy] = rot === 90 ? [x + W - vy, y + vx] : rot === 180 ? [x + W - vx, y + H - vy] : rot === 270 ? [x + vy, y + H - vx] : [x + vx, y + vy];
    p.translateContent(0, 0); // isola o conteúdo original (q … Q) para o número não sair deslocado
    p.drawText(texto, { x: ux, y: uy, size: tamanho, font: fonte, color: rgb(0, 0, 0), rotate: degrees(rot) });
  });
  aoProgredir?.("Gravando…");
  return { blob: await salvar(doc), avisos };
}

// ---------- 6. Organizar páginas ----------
// ordem: índices (base 0) das páginas do original, na nova ordem; as que faltam são excluídas.
export async function organizarPdf(arquivo, ordem) {
  if (!ordem.length) throw new Error("Todas as páginas foram excluídas: deixe pelo menos uma.");
  const { doc, avisos } = await carregarPdf(arquivo);
  return { blob: await montar(doc, ordem), avisos };
}

// ---------- 7. Carimbo / assinatura ----------
// Imagem da página para posicionar o carimbo na tela. Devolve { url, largura, altura, total }.
export async function previaPagina(arquivo, numero, largura = 420) {
  const doc = await abrirPdf(arquivo);
  try {
    const n = Math.min(Math.max(1, numero), doc.numPages);
    const pag = await doc.getPage(n);
    const vp = pag.getViewport({ scale: 1 });
    const canvas = await desenharPagina(pag, largura / vp.width);
    const r = { url: URL.createObjectURL(await canvasParaBlob(canvas, "image/jpeg", 0.8)), largura: canvas.width, altura: canvas.height, total: doc.numPages };
    canvas.width = canvas.height = 0;
    pag.cleanup();
    return r;
  } finally {
    doc.fechar();
  }
}

// Prepara a imagem do carimbo: PNG, com o fundo branco (papel da assinatura escaneada ou
// fotografada) transparente, se pedido. Devolve { blob, url, largura, altura }.
export async function prepararCarimbo(imagem, { tirarFundo = true } = {}) {
  let bmp;
  try {
    bmp = await createImageBitmap(imagem, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`Não foi possível abrir "${imagem.name}". Use JPG ou PNG.`);
  }
  const red = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * red);
  canvas.height = Math.round(bmp.height * red);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  if (tirarFundo) {
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = px.data;
    for (let i = 0; i < d.length; i += 4) {
      const claro = Math.min(d[i], d[i + 1], d[i + 2]);
      // Branco e quase branco somem; tons claros ficam semitransparentes (borda suave).
      if (claro > 225) d[i + 3] = 0;
      else if (claro > 180) d[i + 3] = Math.round(d[i + 3] * (225 - claro) / 45);
    }
    ctx.putImageData(px, 0, 0);
  }
  const blob = await canvasParaBlob(canvas, "image/png");
  return { blob, url: URL.createObjectURL(blob), largura: canvas.width, altura: canvas.height };
}

// Quais páginas: "todas", "primeira", "ultima" ou um intervalo ("1-3, 5"). Base 0.
export function paginasEscolhidas(qual, intervalo, total) {
  if (qual === "todas") return Array.from({ length: total }, (_, i) => i);
  if (qual === "primeira") return [0];
  if (qual === "ultima") return [total - 1];
  return [...new Set(lerIntervalos(intervalo, total).flat())];
}

// pos: { x, y, largura } em frações da página como ela aparece na tela (x/y do canto
// superior esquerdo da imagem). Funciona também em páginas deitadas.
export async function carimbarPdf(arquivo, carimbo, { paginas, pos }) {
  const { degrees } = await pdfLib();
  const { doc, avisos } = await carregarPdf(arquivo);
  const img = await doc.embedPng(await carimbo.blob.arrayBuffer());
  const pags = doc.getPages();
  for (const i of paginas) {
    const p = pags[i];
    if (!p) continue;
    const caixa = p.getCropBox();
    const rot = ((p.getRotation().angle % 360) + 360) % 360;
    const [vw, vh] = rot % 180 ? [caixa.height, caixa.width] : [caixa.width, caixa.height];
    const w = pos.largura * vw;
    const h = w * (carimbo.altura / carimbo.largura);
    const vx = pos.x * vw;
    const vy = vh - pos.y * vh - h; // canto inferior esquerdo, com y para cima
    const { x, y, width: W, height: H } = caixa;
    const [ux, uy] = rot === 90 ? [x + W - vy, y + vx] : rot === 180 ? [x + W - vx, y + H - vy] : rot === 270 ? [x + vy, y + H - vx] : [x + vx, y + vy];
    p.translateContent(0, 0);
    p.drawImage(img, { x: ux, y: uy, width: w, height: h, rotate: degrees(rot) });
  }
  return { blob: await salvar(doc), avisos };
}

// ---------- 8. Proteger com senha ----------
// AES-256. Quem tiver a senha abre e lê; imprimir e copiar texto podem ser bloqueados.
export async function protegerPdf(arquivo, { senha, imprimir = true, copiar = true } = {}) {
  if (!senha || senha.length < 4) throw new Error("A senha precisa ter pelo menos 4 caracteres.");
  const { doc: original, avisos } = await carregarPdf(arquivo);
  const { PDFDocument } = await import("@cantoo/pdf-lib"); // versão do pdf-lib que criptografa
  const doc = await PDFDocument.load(await original.save());
  const dono = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
  doc.encrypt({
    userPassword: senha,
    ownerPassword: dono,
    permissions: { printing: imprimir ? "highResolution" : false, copying: copiar, modifying: false, annotating: false, fillingForms: true, contentAccessibility: true, documentAssembly: false },
  });
  return { blob: blobPdf(await doc.save()), avisos };
}
