// Desenho das imagens da aba Reels no navegador (canvas), no modelo do escritório:
// logo no topo com o número da imagem, filete dourado, chamada, título em serifa verde,
// filete curto, texto com destaques em **negrito verde** e faixa com nome e OAB embaixo.
// O logo é desenhado aqui (não é o PNG do app) para o nome poder ser trocado.

export const FORMATOS = {
  reels: { nome: "Reels / Stories (1080 × 1920)", w: 1080, h: 1920 },
  feed: { nome: "Feed retrato (1080 × 1350)", w: 1080, h: 1350 },
  quadrado: { nome: "Quadrado (1080 × 1080)", w: 1080, h: 1080 },
};

export const CORES = {
  fundo: "#f8f5ef",
  verde: "#2d4a1e",
  marrom: "#5a3e14",
  ouro: "#9a6e1e",
  faixa: "#ddcfb3",
};

const SERIFA = "Tinos, 'Times New Roman', Times, serif";
const SANS = "Arimo, Arial, Helvetica, sans-serif";

// Fontes de mesmas medidas que Times New Roman e Arial (já instaladas no app), carregadas
// antes de desenhar: no celular o canvas não teria Times/Arial e trocaria a fonte.
const ARQUIVOS = [
  ["Tinos", "400", new URL("../node_modules/@fontsource/tinos/files/tinos-latin-400-normal.woff2", import.meta.url).href],
  ["Tinos", "700", new URL("../node_modules/@fontsource/tinos/files/tinos-latin-700-normal.woff2", import.meta.url).href],
  ["Arimo", "400", new URL("../node_modules/@fontsource/arimo/files/arimo-latin-400-normal.woff2", import.meta.url).href],
  ["Arimo", "700", new URL("../node_modules/@fontsource/arimo/files/arimo-latin-700-normal.woff2", import.meta.url).href],
];
let fontesProntas = null;
export function carregarFontes() {
  if (!fontesProntas) {
    fontesProntas = Promise.all(ARQUIVOS.map(async ([familia, peso, url]) => {
      try { const f = new FontFace(familia, `url(${url})`, { weight: peso }); await f.load(); document.fonts.add(f); } catch { /* usa a fonte de reserva */ }
    }));
  }
  return fontesProntas;
}

// Texto com espaço entre as letras (o canvas nem sempre tem letterSpacing).
function larguraEspacada(ctx, txt, esp) {
  let w = 0;
  for (const c of txt) w += ctx.measureText(c).width;
  return w + esp * Math.max(0, [...txt].length - 1);
}
function textoEspacado(ctx, txt, x, y, esp, alinhar = "left") {
  const total = larguraEspacada(ctx, txt, esp);
  let px = alinhar === "center" ? x - total / 2 : alinhar === "right" ? x - total : x;
  const antes = ctx.textAlign; ctx.textAlign = "left";
  for (const c of txt) { ctx.fillText(c, px, y); px += ctx.measureText(c).width + esp; }
  ctx.textAlign = antes;
}

// Logo: duas barras verdes com traços dourados, filete vertical, nome e "ADVOCACIA ESTRATÉGICA".
// Medidas em unidades do logo original (altura 190), multiplicadas por s.
function larguraLogo(ctx, nome, s) {
  ctx.font = `400 ${62 * s}px ${SERIFA}`;
  const wNome = ctx.measureText(nome).width;
  ctx.font = `400 ${21 * s}px ${SANS}`;
  const wSub = larguraEspacada(ctx, "ADVOCACIA ESTRATÉGICA", 10 * s);
  return { total: 140 * s + Math.max(wNome, wSub), wNome };
}
export function desenharLogo(ctx, nome, cx, topo, altura) {
  const s = altura / 190;
  const { total, wNome } = larguraLogo(ctx, nome, s);
  const x = cx - total / 2, y = topo;
  ctx.fillStyle = CORES.verde;
  ctx.fillRect(x + 33 * s, y + 15 * s, 10 * s, 155 * s);
  ctx.fillRect(x + 68 * s, y + 15 * s, 10 * s, 155 * s);
  ctx.fillStyle = CORES.ouro;
  ctx.fillRect(x + 12 * s, y + 49 * s, 50 * s, 7 * s);
  ctx.fillRect(x + 52 * s, y + 127 * s, 50 * s, 7 * s);
  ctx.fillStyle = "rgba(45,74,30,0.55)";
  ctx.fillRect(x + 117 * s, y + 25 * s, 2 * s, 137 * s);
  ctx.fillStyle = CORES.marrom;
  ctx.font = `400 ${62 * s}px ${SERIFA}`;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.fillText(nome, x + 140 * s, y + 100 * s);
  ctx.fillStyle = CORES.ouro;
  ctx.fillRect(x + 140 * s, y + 114 * s, Math.max(wNome, total - 140 * s), Math.max(1, 2 * s));
  ctx.fillStyle = CORES.verde;
  ctx.font = `400 ${21 * s}px ${SANS}`;
  textoEspacado(ctx, "ADVOCACIA ESTRATÉGICA", x + 140 * s, y + 150 * s, 10 * s);
}

// "**palavra**" vira trecho em negrito verde. Quebras de linha digitadas são respeitadas.
function pedacos(texto) {
  return String(texto || "").split(/\n/).map((linha) => {
    const palavras = [];
    const partes = linha.split("**");
    partes.forEach((parte, i) => {
      const negrito = i % 2 === 1;
      // Palavra grudada no trecho anterior (ex.: "**benefício**." ou "**R$**100").
      const grudaInicio = i > 0 && !/^\s/.test(parte) && !/\s$/.test(partes[i - 1]);
      parte.split(/\s+/).filter(Boolean).forEach((t, j) => palavras.push({ t, b: negrito, colado: j === 0 && grudaInicio && palavras.length > 0 }));
    });
    return palavras;
  });
}

function quebrar(ctx, texto, larguraMax, fonte, fonteNegrito) {
  const linhas = [];
  ctx.font = fonte;
  const espaco = ctx.measureText(" ").width;
  for (const paragrafo of pedacos(texto)) {
    let atual = [], w = 0;
    for (const p of paragrafo) {
      ctx.font = p.b ? fonteNegrito : fonte;
      const wp = ctx.measureText(p.t).width;
      let sep = atual.length && !p.colado ? espaco : 0;
      if (atual.length && !p.colado && w + sep + wp > larguraMax) { linhas.push({ itens: atual, w }); atual = []; w = 0; sep = 0; }
      atual.push({ ...p, wp, sep });
      w += sep + wp;
    }
    if (atual.length) linhas.push({ itens: atual, w });
  }
  return linhas;
}

function desenharLinhas(ctx, linhas, cx, y, alturaLinha, fonte, fonteNegrito, cor, corNegrito) {
  linhas.forEach((l, i) => {
    let x = cx - l.w / 2;
    const base = y + alturaLinha * i;
    l.itens.forEach((p, j) => {
      if (j > 0) x += p.sep;
      ctx.font = p.b ? fonteNegrito : fonte;
      ctx.fillStyle = p.b ? corNegrito : cor;
      ctx.fillText(p.t, x, base);
      x += p.wp;
    });
  });
}

// Desenha uma imagem. slide = { chamada, titulo, texto }; opcoes = { formato, nomeLogo,
// rodapeNome, rodapeOab, numero, total, arraste }.
export function desenharSlide(canvas, slide, op) {
  const F = FORMATOS[op.formato] || FORMATOS.quadrado;
  const W = F.w, H = F.h;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = CORES.fundo; ctx.fillRect(0, 0, W, H);

  // No Reels, o topo e o rodapé ficam sob os botões do Instagram: o conteúdo desce e sobe.
  const reels = op.formato === "reels";
  const topo = reels ? 170 : 0;
  // Rodapé: "normal" (duas linhas), "menor" (duas linhas, letras menores) ou "compacto" (uma linha).
  const RODAPES = { normal: { h: 140, nome: 27, oab: 23 }, menor: { h: 100, nome: 23, oab: 19 }, compacto: { h: 72, nome: 21, oab: 21 } };
  const rod = RODAPES[op.rodape] || RODAPES.normal;
  const alturaFaixa = rod.h + (reels ? 240 : 0);
  const inicioFaixa = H - alturaFaixa;

  // Cabeçalho: logo, número e filete.
  const alturaLogo = op.alturaLogo || 140;
  const regua = topo + 34 + alturaLogo + 34;
  desenharLogo(ctx, op.nomeLogo || "Luiz Claudio Guimarães R. Matos", W / 2, topo + 34, alturaLogo);
  if (op.total > 1) {
    ctx.fillStyle = CORES.marrom; ctx.font = `400 23px ${SANS}`; ctx.textAlign = "right";
    ctx.fillText(`${op.numero}/${op.total}`, 990, topo + 34 + alturaLogo / 2 + 8);
    ctx.textAlign = "left";
  }
  ctx.fillStyle = CORES.ouro; ctx.fillRect(90, regua, 900, 4);

  // Faixa de baixo.
  ctx.fillStyle = CORES.faixa; ctx.fillRect(0, inicioFaixa, W, alturaFaixa);
  ctx.textAlign = "center";
  if (op.rodape === "compacto") {
    // Nome e OAB na mesma linha, separados por um ponto.
    const partes = [[op.rodapeNome, `700 ${rod.nome}px ${SANS}`, CORES.verde], [op.rodapeNome && op.rodapeOab ? "  ·  " : "", `400 ${rod.oab}px ${SANS}`, CORES.ouro], [op.rodapeOab, `400 ${rod.oab}px ${SANS}`, CORES.marrom]].filter((p) => p[0]);
    const larg = partes.map(([t, f]) => { ctx.font = f; return ctx.measureText(t).width; });
    let x = W / 2 - larg.reduce((a, b) => a + b, 0) / 2;
    ctx.textAlign = "left";
    partes.forEach(([t, f, cor], k) => { ctx.font = f; ctx.fillStyle = cor; ctx.fillText(t, x, inicioFaixa + rod.h / 2 + rod.nome * 0.35); x += larg[k]; });
  } else {
    const y1 = inicioFaixa + rod.h / 2 - rod.oab * 0.45, y2 = y1 + rod.nome + 11;
    if (op.rodapeNome) { ctx.fillStyle = CORES.verde; ctx.font = `700 ${rod.nome}px ${SANS}`; ctx.fillText(op.rodapeNome, W / 2, y1); }
    if (op.rodapeOab) { ctx.fillStyle = CORES.marrom; ctx.font = `400 ${rod.oab}px ${SANS}`; ctx.fillText(op.rodapeOab, W / 2, y2); }
  }
  ctx.textAlign = "left";

  // Conteúdo: o tamanho das letras diminui até tudo caber entre o filete e a faixa.
  const areaTopo = regua + 4 + 50, areaFim = inicioFaixa - 50;
  const disponivel = areaFim - areaTopo;
  const chamada = String(slide.chamada || "").trim().toUpperCase();
  const titulo = String(slide.titulo || "").trim();
  const texto = String(slide.texto || "").trim();
  const arraste = op.arraste ? "Arraste para o lado →" : "";

  let tamTitulo = reels ? 104 : 96, tamTexto = reels ? 38 : 36;
  let medida;
  for (let tentativa = 0; tentativa < 40; tentativa++) {
    const fTit = `700 ${tamTitulo}px ${SERIFA}`;
    const fTxt = `400 ${tamTexto}px ${SANS}`, fTxtN = `700 ${tamTexto}px ${SANS}`;
    const lTit = titulo ? quebrar(ctx, titulo, 900, fTit, fTit) : [];
    const lTxt = texto ? quebrar(ctx, texto, 820, fTxt, fTxtN) : [];
    const hTit = lTit.length * tamTitulo * 1.02;
    const hTxt = lTxt.length * tamTexto * 1.35;
    const blocos = [chamada && 26, titulo && hTit, (titulo && texto) && 4, texto && hTxt, arraste && 28].filter(Boolean);
    const altura = blocos.reduce((a, b) => a + b, 0) + Math.max(0, blocos.length - 1) * 44;
    medida = { fTit, fTxt, fTxtN, lTit, lTxt, hTit, hTxt, altura };
    if (altura <= disponivel || tamTitulo <= 48) break;
    tamTitulo -= 4; tamTexto = Math.max(24, tamTexto - 1);
  }

  let y = areaTopo + Math.max(0, (disponivel - medida.altura) / 2);
  const cx = W / 2;
  const avancar = (h) => { y += h + 44; };
  if (chamada) {
    ctx.fillStyle = CORES.ouro; ctx.font = `700 25px ${SANS}`;
    textoEspacado(ctx, chamada, cx, y + 22, 3.5, "center");
    avancar(26);
  }
  if (titulo) {
    desenharLinhas(ctx, medida.lTit, cx, y + tamTitulo * 0.8, tamTitulo * 1.02, medida.fTit, medida.fTit, CORES.verde, CORES.verde);
    avancar(medida.hTit);
  }
  if (titulo && texto) { ctx.fillStyle = CORES.ouro; ctx.fillRect(cx - 60, y, 120, 4); avancar(4); }
  if (texto) {
    desenharLinhas(ctx, medida.lTxt, cx, y + tamTexto * 1.0, tamTexto * 1.35, medida.fTxt, medida.fTxtN, CORES.marrom, CORES.verde);
    avancar(medida.hTxt);
  }
  if (arraste) {
    ctx.fillStyle = CORES.ouro; ctx.font = `400 27px ${SANS}`; ctx.textAlign = "center";
    ctx.fillText(arraste, cx, y + 24); ctx.textAlign = "left";
  }
  return canvas;
}

export function canvasParaBlob(canvas) {
  return new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error("Não foi possível gerar a imagem."))), "image/png"));
}
