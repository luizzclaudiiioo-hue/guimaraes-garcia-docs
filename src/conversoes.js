// Conversões de arquivo do Conversor: imagem → PDF, PDF → JPG e PDF → Word, feitas no
// navegador (o arquivo não sai do computador). Word → PDF usa o gerador de PDF do servidor
// (docxParaPdf, em PreviaDocumento.jsx). Nenhuma conversão usa IA.

// Carregados só quando usados, para não pesar a abertura do app.
async function pdfjs() {
  const [lib, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  if (!lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = worker.default;
  return lib;
}

export async function abrirPdf(arquivo) {
  const lib = await pdfjs();
  try {
    const tarefa = lib.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), fontExtraProperties: true }); // com o nome real das fontes (negrito/itálico)
    const doc = await tarefa.promise;
    // Libera a memória do PDF ao terminar (no pdf.js 6 isso fica na tarefa de carregamento).
    doc.fechar = () => tarefa.destroy().catch(() => {});
    return doc;
  } catch (e) {
    if (e?.name === "PasswordException") throw new Error(`"${arquivo.name}" está protegido por senha.`);
    throw new Error(`"${arquivo.name}" não é um PDF válido.`);
  }
}

export const canvasParaBlob = (canvas, tipo = "image/jpeg", qualidade = 0.9) =>
  new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error("imagem grande demais para o navegador"))), tipo, qualidade));

// Desenha a página do PDF numa imagem (fundo branco).
export async function desenharPagina(pagina, escala) {
  const vp = pagina.getViewport({ scale: escala });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await pagina.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
  return canvas;
}

export const nomeBase = (nome) => String(nome || "arquivo").replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]/g, "-") || "arquivo";

// ---------- Imagens → PDF ----------
// Cada imagem numa página. "a4": folha A4 (retrato ou paisagem, conforme a foto) com margem;
// "imagem": a página fica do tamanho da imagem. A foto passa por um canvas, que respeita a
// rotação gravada pelo celular (EXIF) e reduz arquivos enormes.
export async function imagensParaPdf(arquivos, { pagina = "a4", margemCm = 1, aoProgredir } = {}) {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const PT_CM = 72 / 2.54;
  for (const [i, arq] of arquivos.entries()) {
    aoProgredir?.(`Imagem ${i + 1} de ${arquivos.length}…`);
    let bmp;
    try {
      bmp = await createImageBitmap(arq, { imageOrientation: "from-image" });
    } catch {
      throw new Error(`Não foi possível abrir "${arq.name}". Use JPG, PNG ou WEBP (fotos HEIC do iPhone: exporte como JPG).`);
    }
    // Até ~300 dpi numa folha A4: mais que isso só aumenta o arquivo.
    const LADO_MAX = 3500;
    const red = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * red);
    canvas.height = Math.round(bmp.height * red);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // PNG transparente fica com fundo branco
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const img = await pdf.embedJpg(await (await canvasParaBlob(canvas, "image/jpeg", 0.88)).arrayBuffer());
    if (pagina === "imagem") {
      // 150 dpi: tamanho de página razoável para fotos e prints.
      const w = (canvas.width * 72) / 150, h = (canvas.height * 72) / 150;
      pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
    } else {
      const paisagem = canvas.width > canvas.height;
      const [W, H] = paisagem ? [841.89, 595.28] : [595.28, 841.89];
      const m = margemCm * PT_CM;
      const esc = Math.min((W - 2 * m) / canvas.width, (H - 2 * m) / canvas.height);
      const w = canvas.width * esc, h = canvas.height * esc;
      pdf.addPage([W, H]).drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
    }
  }
  return new Blob([await pdf.save()], { type: "application/pdf" });
}

// ---------- PDF → JPG ----------
// Uma imagem por página. Devolve [{ nome, blob }].
export async function pdfParaImagens(arquivo, { dpi = 200, aoProgredir } = {}) {
  const doc = await abrirPdf(arquivo);
  const saida = [];
  const base = nomeBase(arquivo.name);
  const dig = String(doc.numPages).length;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      aoProgredir?.(`Página ${n} de ${doc.numPages}…`);
      const pag = await doc.getPage(n);
      const canvas = await desenharPagina(pag, dpi / 72);
      saida.push({ nome: doc.numPages === 1 ? `${base}.jpg` : `${base}-pagina-${String(n).padStart(Math.max(2, dig), "0")}.jpg`, blob: await canvasParaBlob(canvas, "image/jpeg", 0.9) });
      pag.cleanup();
    }
  } finally {
    doc.fechar();
  }
  return saida;
}

// ---------- PDF → Word ----------
const mediana = (v) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

function familiaWord(nomePdf) {
  const n = String(nomePdf || "").replace(/^[A-Z]{6}\+/, "");
  if (/arial\s*narrow|arialnarrow|archivo\s*narrow|archivonarrow/i.test(n)) return "Arial Narrow";
  if (/arial\s*nova|arialnova/i.test(n)) return "Arial Nova Cond";
  if (/times|tinos|liberationserif/i.test(n)) return "Times New Roman";
  if (/arial|helvetica|arimo|liberationsans/i.test(n)) return "Arial";
  if (/calibri|carlito/i.test(n)) return "Calibri";
  if (/cambria/i.test(n)) return "Cambria";
  if (/garamond/i.test(n)) return "Garamond";
  if (/book\s*antiqua|bookantiqua|palatino/i.test(n)) return "Book Antiqua";
  if (/georgia/i.test(n)) return "Georgia";
  if (/verdana/i.test(n)) return "Verdana";
  if (/tahoma/i.test(n)) return "Tahoma";
  if (/segoe/i.test(n)) return "Segoe UI";
  if (/century\s*gothic|centurygothic/i.test(n)) return "Century Gothic";
  if (/courier|cousine/i.test(n)) return "Courier New";
  return "";
}

// Lê o texto da página com posição e fonte e o arruma em parágrafos.
async function paragrafosDaPagina(pag) {
  const vp = pag.getViewport({ scale: 1 });
  const conteudo = await pag.getTextContent();
  // Os nomes verdadeiros das fontes (ex.: "Arial-BoldMT") ficam disponíveis depois de lidas.
  const ops = await pag.getOperatorList().catch(() => null);
  const { cobertura, imagens } = await analisarImagens(ops, pag, vp);
  const fonteObj = (id) => { try { return pag.commonObjs.get(id) || {}; } catch { return {}; } };
  const cacheFonte = new Map();
  const infoFonte = (id) => {
    if (!cacheFonte.has(id)) {
      const obj = fonteObj(id);
      const nome = obj.name || "";
      const fam = conteudo.styles[id]?.fontFamily || "";
      cacheFonte.set(id, {
        negrito: !!(obj.bold || obj.black) || /bold|black|heavy|semibold|demi|,b\b/i.test(nome),
        italico: !!obj.italic || /italic|oblique|,i\b/i.test(nome),
        familia: familiaWord(nome) || familiaWord(fam),
      });
    }
    return cacheFonte.get(id);
  };

  // Itens de texto em coordenadas da página (origem no canto superior esquerdo, em pontos).
  const itens = [];
  for (const it of conteudo.items) {
    if (!("str" in it) || !it.str) continue;
    const [a, b, , , e, f] = lib_transform(vp.transform, it.transform);
    const tam = Math.hypot(a, b) || it.height || 10;
    // Texto girado (carimbos na margem etc.) fica de fora do fluxo.
    if (Math.abs(b) > Math.abs(a) * 0.2) continue;
    // Espaçamento entre letras: o pdf.js entrega "l u i z c l a u d i o"; volta a "luizclaudio".
    let str = it.str;
    if (/^(?:\S ){3,}\S$/.test(str.replace(/ {2,}/g, "\u0000"))) str = str.replace(/ {2,}/g, "\u0000").replace(/ /g, "").replace(/\u0000/g, " ");
    itens.push({ str, x: e, y: f, larg: it.width, tam, ...infoFonte(it.fontName) });
  }
  const letrasDoTexto = itens.reduce((n, i) => n + i.str.replace(/\s/g, "").length, 0);
  itens.push(...(await textoDosCampos(pag, vp)));
  // Página escaneada: sem texto, ou uma imagem cobrindo quase toda a página com pouco texto
  // digital por cima (carimbo de protocolo, número de página ou assinatura do sistema do
  // tribunal). Nesses casos o texto de verdade está na imagem.
  const letras = itens.reduce((n, i) => n + i.str.replace(/\s/g, "").length, 0);
  if (!letras || (cobertura >= 0.5 && letrasDoTexto < 400)) return { paragrafos: [], semTexto: true, largura: vp.width, altura: vp.height };
  const figuras = await recortarImagens(pag, imagens).catch(() => []);

  // Linhas: itens com a mesma linha de base (tolerância de 40% da letra).
  itens.sort((p, q) => p.y - q.y || p.x - q.x);
  const linhas = [];
  for (const it of itens) {
    const l = linhas.find((ln) => Math.abs(ln.y - it.y) < Math.max(ln.tam, it.tam) * 0.4);
    if (l) { l.itens.push(it); l.tam = Math.max(l.tam, it.tam); } else linhas.push({ y: it.y, tam: it.tam, itens: [it] });
  }
  linhas.sort((p, q) => p.y - q.y);
  for (const l of linhas) {
    l.itens.sort((p, q) => p.x - q.x);
    // Trechos da linha, com espaço onde há distância entre os pedaços.
    l.trechos = [];
    // Texto com espaçamento entre letras (ex.: rodapé "l u i z…"): cada letra vem separada e
    // a folga normal entre elas não é espaço. Mede essa folga para só pôr espaço onde há mais.
    const folgas = [];
    l.itens.forEach((it, k) => { const ant = l.itens[k - 1]; if (ant && ant.str.trim().length === 1 && it.str.trim().length === 1) folgas.push(it.x - (ant.x + ant.larg)); });
    const entreLetras = folgas.length >= 4 ? Math.max(0, mediana(folgas)) : 0;
    let fimAnt = null;
    // Segmentos: pedaços da linha separados por um vão grande (colunas de tabela).
    l.segmentos = [];
    for (const it of l.itens) {
      let txt = it.str;
      // Espaço "largo" que o pdf.js põe entre colunas: vira um espaço só e não conta como texto.
      if (!txt.trim() && it.larg > it.tam * 1.5) {
        for (const ult of [l.trechos.at(-1), l.segmentos.at(-1)?.trechos.at(-1)]) if (ult && !/\s$/.test(ult.texto)) ult.texto += " ";
        continue;
      }
      const vao = fimAnt === null ? 0 : it.x - fimAnt - entreLetras;
      if (fimAnt === null || (vao > it.tam * 1.5 && it.str.trim())) l.segmentos.push({ ini: it.x, fim: it.x + it.larg, trechos: [] });
      const seg = l.segmentos.at(-1);
      if (fimAnt !== null && vao > it.tam * 0.18 && !/\s$/.test(l.trechos.at(-1)?.texto || "") && !/^\s/.test(txt)) txt = " " + txt;
      for (const lista of [l.trechos, seg.trechos]) {
        const t = lista === seg.trechos && !seg.trechos.length ? txt.trimStart() : txt;
        const ult = lista.at(-1);
        if (ult && ult.negrito === it.negrito && ult.italico === it.italico && Math.abs(ult.tam - it.tam) < 0.6 && ult.familia === it.familia) ult.texto += t;
        else lista.push({ texto: t, negrito: it.negrito, italico: it.italico, tam: it.tam, familia: it.familia });
      }
      fimAnt = Math.max(fimAnt ?? -Infinity, it.x + it.larg);
      seg.fim = Math.max(seg.fim, it.x + it.larg);
    }
    l.segmentos = l.segmentos.filter((sg) => sg.trechos.some((t) => t.texto.trim()));
    l.ini = l.itens[0].x;
    l.fim = fimAnt;
    l.texto = l.trechos.map((t) => t.texto).join("").trim();
  }
  const comTexto = linhas.filter((l) => l.texto);
  const esq = Math.min(...comTexto.map((l) => l.ini));
  const dir = Math.max(...comTexto.map((l) => l.fim));
  const largTexto = Math.max(1, dir - esq);
  const entre = mediana(comTexto.slice(1).map((l, i) => l.y - comTexto[i].y).filter((d) => d > 0));
  const cheia = (l) => l.fim > dir - largTexto * 0.08;
  const centro = (esq + dir) / 2;
  const alinhLinha = (l) => {
    const meio = (l.ini + l.fim) / 2;
    if (l.ini > esq + largTexto * 0.08 && Math.abs(meio - centro) < Math.max(12, largTexto * 0.03)) return "center";
    // Título centralizado quase da largura do texto: sobra igual dos dois lados.
    if (l.ini > esq + 4 && l.fim < dir - 4 && Math.abs(meio - centro) < 3) return "center";
    if (l.ini > centro && l.fim > dir - 6) return "right";
    return "left";
  };

  // Tabelas: duas ou mais linhas seguidas com colunas (vãos grandes) começando nas mesmas
  // posições viram uma tabela no Word, em vez de um parágrafo corrido.
  const tabelaDe = new Map();
  for (let i = 0; i < comTexto.length;) {
    let j = i;
    while (j < comTexto.length && comTexto[j].segmentos.length >= 2 && (j === i || comTexto[j].y - comTexto[j - 1].y < (entre || comTexto[j].tam * 1.2) * 2.6)) j++;
    if (j - i >= 2) {
      const bloco = comTexto.slice(i, j);
      const inicios = bloco.flatMap((l) => l.segmentos.map((sg) => sg.ini)).sort((a, b) => a - b);
      const colunas = [];
      for (const x of inicios) if (!colunas.length || x - colunas.at(-1) > 8) colunas.push(x);
      // Colunas usadas por uma linha só não contam (vão casual dentro de uma linha).
      const usos = colunas.map((c) => bloco.filter((l) => l.segmentos.some((sg) => Math.abs(sg.ini - c) <= 8 || (sg.ini >= c && sg.ini < c + 8))).length);
      if (usos.filter((u) => u >= 2).length >= 2) {
        const linhasTab = bloco.map((l) => {
          const celulas = colunas.map(() => []);
          for (const sg of l.segmentos) {
            let k = 0;
            colunas.forEach((c, ci) => { if (sg.ini + 4 >= c) k = ci; });
            if (celulas[k].length) celulas[k].push({ ...sg.trechos[0], texto: " " });
            celulas[k].push(...sg.trechos.map((t) => ({ ...t })));
          }
          return celulas;
        });
        const fimTab = Math.max(...bloco.map((l) => l.fim));
        const larguras = colunas.map((c, ci) => (colunas[ci + 1] ?? Math.max(fimTab + 16, dir)) - c);
        // Quanto cada coluna precisa (com folga, porque a fonte do Word pode ser um pouco mais larga);
        // a sobra das colunas largas vai para as que ficariam apertadas e quebrariam o texto.
        const precisa = colunas.map((c, ci) => {
          let m = 0;
          for (const l of bloco) for (const sg of l.segmentos) {
            let k = 0;
            colunas.forEach((cc, cj) => { if (sg.ini + 4 >= cc) k = cj; });
            if (k === ci) m = Math.max(m, sg.fim - c);
          }
          return m * 1.2 + 8;
        });
        for (let ci = 0; ci < larguras.length; ci++) {
          let falta = precisa[ci] - larguras[ci];
          for (let cj = 0; falta > 0 && cj < larguras.length; cj++) {
            const sobra = larguras[cj] - precisa[cj];
            if (cj === ci || sobra <= 0) continue;
            const tira = Math.min(sobra, falta);
            larguras[cj] -= tira; larguras[ci] += tira; falta -= tira;
          }
        }
        const tabela = { tabela: { linhas: linhasTab, larguras, recuo: Math.max(0, colunas[0] - esq) }, linhas: bloco, alin: "tabela" };
        bloco.forEach((l) => tabelaDe.set(l, tabela));
      }
    }
    i = Math.max(j, i + 1);
  }

  // Parágrafos: nova linha começa parágrafo quando há espaço maior, quando a anterior acabou
  // antes da margem (fim de parágrafo) ou quando muda o alinhamento.
  const paragrafos = [];
  let atual = null;
  comTexto.forEach((l, i) => {
    const tab = tabelaDe.get(l);
    if (tab) {
      if (!paragrafos.includes(tab)) { tab.antes = i ? Math.max(0, l.y - comTexto[i - 1].y - (entre || l.tam * 1.2)) : 0; paragrafos.push(tab); }
      atual = null;
      return;
    }
    const ant = comTexto[i - 1];
    const alin = alinhLinha(l);
    const salto = ant ? l.y - ant.y : 0;
    const novo = !atual || !ant || salto > (entre || l.tam * 1.2) * 1.45 || !cheia(ant) || alin !== "left" || atual.alin !== "left"
      || Math.abs(l.tam - ant.tam) > 1.5;
    if (novo) {
      atual = { alin, linhas: [l], antes: ant ? Math.max(0, salto - (entre || l.tam * 1.2)) : 0 };
      paragrafos.push(atual);
    } else atual.linhas.push(l);
  });

  const resultado = paragrafos.map((p) => {
    if (p.tabela) return { tabela: p.tabela, antes: p.antes, trechos: p.tabela.linhas.flat(2) };
    const trechos = [];
    p.linhas.forEach((l, i) => {
      const ts = l.trechos.map((t) => ({ ...t }));
      if (i > 0) {
        const ult = trechos.at(-1);
        // Linha que termina em hífen continua colada na seguinte, mantendo o hífen (no Word a
        // quebra em hífen é de palavra composta ou número: "e-mail", "1545673-49"); o hífen
        // opcional (U+00AD) some.
        if (ult && /\u00ad$/.test(ult.texto.trimEnd())) ult.texto = ult.texto.trimEnd().slice(0, -1);
        else if (ult && /[-\u2010\u2011]$/.test(ult.texto.trimEnd())) ult.texto = ult.texto.trimEnd();
        else if (ult && !/\s$/.test(ult.texto)) ult.texto += " ";
        if (ts[0]) ts[0].texto = ts[0].texto.trimStart();
      }
      for (const t of ts) {
        const u = trechos.at(-1);
        if (u && u.negrito === t.negrito && u.italico === t.italico && Math.abs(u.tam - t.tam) < 0.6 && u.familia === t.familia) u.texto += t.texto;
        else trechos.push(t);
      }
    });
    const primeira = p.linhas[0];
    // Várias linhas cheias: texto justificado, como nas peças.
    let alin = p.alin;
    if (alin === "left" && p.linhas.length > 1 && p.linhas.slice(0, -1).every(cheia)) alin = "justify";
    const segunda = p.linhas[1];
    const recuoEsq = Math.max(0, (segunda ? Math.min(segunda.ini, primeira.ini) : primeira.ini) - esq);
    const primeiraLinha = segunda ? primeira.ini - segunda.ini : 0;
    return {
      alinhamento: alin,
      trechos,
      recuoEsq: alin === "left" || alin === "justify" ? recuoEsq : 0,
      primeiraLinha: alin === "left" || alin === "justify" ? primeiraLinha : 0,
      antes: p.antes,
      entrelinhas: p.linhas.length > 1 ? (p.linhas.at(-1).y - primeira.y) / (p.linhas.length - 1) / Math.max(1, primeira.tam) : 0,
    };
  });
  return {
    paragrafos: resultado, figuras, semTexto: false, largura: vp.width, altura: vp.height,
    margens: { esq, dir: vp.width - dir, sup: Math.max(0, comTexto[0].y - comTexto[0].tam), inf: Math.max(0, vp.height - comTexto.at(-1).y) },
  };
}

// Imagens da página: fração coberta pela maior (0 a 1) e a caixa de cada uma, em pontos da
// página (origem no canto superior esquerdo), seguindo as transformações do PDF.
async function analisarImagens(ops, pag, vp) {
  if (!ops?.fnArray) return { cobertura: 0, imagens: [] };
  const { OPS } = await pdfjs();
  const IMAGENS = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat].filter((x) => x !== undefined));
  const [x0, y0, x1, y1] = pag.view;
  const areaPagina = Math.abs((x1 - x0) * (y1 - y0)) || 1;
  let ctm = [1, 0, 0, 1, 0, 0];
  const pilha = [];
  let maior = 0;
  const imagens = [];
  ops.fnArray.forEach((fn, i) => {
    const args = ops.argsArray[i];
    if (fn === OPS.save) pilha.push(ctm);
    else if (fn === OPS.restore) ctm = pilha.pop() || ctm;
    else if (fn === OPS.transform && args?.length >= 6) ctm = lib_transform(ctm, args);
    else if (fn === OPS.paintFormXObjectBegin) { pilha.push(ctm); if (Array.isArray(args?.[0]) || ArrayBuffer.isView(args?.[0])) ctm = lib_transform(ctm, [...args[0]]); }
    else if (fn === OPS.paintFormXObjectEnd) ctm = pilha.pop() || ctm;
    else if (IMAGENS.has(fn) || fn === OPS.paintImageMaskXObject) {
      const fracao = Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]) / areaPagina;
      maior = Math.max(maior, fracao);
      if (!IMAGENS.has(fn)) return; // máscara de recorte não é figura
      const m = lib_transform(vp.transform, ctm);
      const cantos = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]);
      const xs = cantos.map((c) => c[0]), ys = cantos.map((c) => c[1]);
      imagens.push({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), fracao });
    }
  });
  return { cobertura: Math.min(1, maior), imagens };
}

// Recorta as figuras da página (logotipo, assinatura escaneada, fotos) de um desenho da
// página feito sem o texto, para o texto não sair repetido dentro da figura.
async function recortarImagens(pag, imagens) {
  const uteis = imagens.filter((im) => im.fracao < 0.5 && im.w >= 8 && im.h >= 8).slice(0, 40);
  if (!uteis.length) return [];
  const escala = 150 / 72;
  const vp = pag.getViewport({ scale: escala });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillText = () => {};
  ctx.strokeText = () => {};
  await pag.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
  const saida = [];
  for (const im of uteis) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.w * escala));
    c.height = Math.max(1, Math.round(im.h * escala));
    c.getContext("2d").drawImage(canvas, im.x * escala, im.y * escala, im.w * escala, im.h * escala, 0, 0, c.width, c.height);
    saida.push({ ...im, dados: new Uint8Array(await (await canvasParaBlob(c, "image/png")).arrayBuffer()) });
  }
  return saida;
}

// Campos preenchidos de formulário (e caixas de texto anotadas): o valor não faz parte do
// texto da página, então vira item de texto na posição do campo.
async function textoDosCampos(pag, vp) {
  const itens = [];
  const anots = await pag.getAnnotations({ intent: "display" }).catch(() => []);
  for (const a of anots) {
    let txt = "";
    if (a.subtype === "Widget") {
      if (a.checkBox || a.radioButton) txt = a.fieldValue && a.fieldValue !== "Off" && (a.checkBox ? !a.exportValue || a.fieldValue === a.exportValue : a.fieldValue === a.buttonValue) ? "☒" : "";
      else if (Array.isArray(a.fieldValue)) txt = a.fieldValue.join(", ");
      else if (typeof a.fieldValue === "string") txt = a.fieldValue;
    } else if (a.subtype === "FreeText") txt = a.textContent?.join(" ") || a.contentsObj?.str || "";
    if (!txt.trim() || !a.rect) continue;
    const t = vp.transform;
    const ponto = (px, py) => [t[0] * px + t[2] * py + t[4], t[1] * px + t[3] * py + t[5]];
    const [[rx1, ry1], [rx2, ry2]] = [ponto(a.rect[0], a.rect[1]), ponto(a.rect[2], a.rect[3])];
    const [x, y1, y2] = [Math.min(rx1, rx2), Math.min(ry1, ry2), Math.max(ry1, ry2)];
    const linhas = txt.split(/\r?\n/);
    const tam = a.defaultAppearanceData?.fontSize || Math.min(11, ((y2 - y1) / linhas.length) * 0.75) || 10;
    linhas.forEach((l, i) => l.trim() && itens.push({ str: l, x: x + 2, y: y1 + tam * (i + 1) + 1, larg: l.length * tam * 0.5, tam, negrito: false, italico: false, familia: "" }));
  }
  return itens;
}

// Multiplica as matrizes de transformação do PDF (viewport × item), como o pdf.js faz.
function lib_transform(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

// Página inteira como imagem (200 dpi), para o Word ficar idêntico ao PDF.
async function imagemDaPagina(pag) {
  const canvas = await desenharPagina(pag, 200 / 72);
  return new Uint8Array(await (await canvasParaBlob(canvas, "image/jpeg", 0.85)).arrayBuffer());
}

// Seção do Word com a página do PDF como figura, sem margens, no tamanho exato da folha.
function secaoImagem(D, imagem, largura, altura) {
  const paisagem = largura > altura;
  const [w, h] = paisagem ? [altura, largura] : [largura, altura];
  const px = (pt) => (pt * 96) / 72;
  return {
    properties: {
      page: {
        size: { width: Math.round(w * 20), height: Math.round(h * 20), orientation: paisagem ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT },
        margin: { top: 0, bottom: 0, left: 0, right: 0, header: 0, footer: 0 },
      },
    },
    // Figura "atrás do texto", presa ao canto da folha: ocupa a página inteira sem empurrar
    // nada para a página seguinte (uma figura comum do tamanho da folha some ou sobra página).
    children: [new D.Paragraph({
      spacing: { before: 0, after: 0, line: 240 },
      children: [new D.ImageRun({
        type: "jpg", data: imagem,
        transformation: { width: Math.round(px(largura)), height: Math.round(px(altura)) },
        floating: {
          horizontalPosition: { relative: D.HorizontalPositionRelativeFrom.PAGE, offset: 0 },
          verticalPosition: { relative: D.VerticalPositionRelativeFrom.PAGE, offset: 0 },
          behindDocument: true, allowOverlap: true, lockAnchor: true,
          wrap: { type: D.TextWrappingType.NONE },
        },
      })],
    })],
  };
}

const CM_PT = 72 / 2.54;
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

// Devolve { blob, avisos }. modo "original": cada página entra como imagem, idêntica ao PDF.
// modo "texto": o texto vira editável; páginas escaneadas entram como imagem.
export async function pdfParaWord(arquivo, { modo = "original", aoProgredir } = {}) {
  const D = await import("docx");
  const doc = await abrirPdf(arquivo);
  const avisos = [];
  const paginas = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const pag = await doc.getPage(n);
      if (modo === "original") {
        aoProgredir?.(`Página ${n} de ${doc.numPages}…`);
        const vp = pag.getViewport({ scale: 1 });
        paginas.push({ imagem: await imagemDaPagina(pag), largura: vp.width, altura: vp.height, paragrafos: [] });
      } else {
        aoProgredir?.(`Lendo a página ${n} de ${doc.numPages}…`);
        const info = await paragrafosDaPagina(pag);
        if (info.semTexto) info.imagem = await imagemDaPagina(pag);
        paginas.push(info);
      }
      pag.cleanup();
    }
  } finally {
    doc.fechar();
  }
  if (modo === "texto" && paginas.some((p) => p.imagem)) avisos.push(`Página(s) ${paginas.map((p, i) => (p.imagem ? i + 1 : null)).filter(Boolean).join(", ")} escaneada(s): entrou como imagem, igual ao original.`);

  // Tamanho de letra e fonte mais comuns viram o padrão do documento.
  const todos = paginas.flatMap((p) => p.paragrafos.flatMap((q) => q.trechos));
  const pesos = new Map();
  for (const t of todos) if (t.tam) pesos.set(Math.round(t.tam * 2) / 2, (pesos.get(Math.round(t.tam * 2) / 2) || 0) + t.texto.length);
  const tamPadrao = [...pesos.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 12;
  const fams = new Map();
  for (const t of todos) if (t.familia) fams.set(t.familia, (fams.get(t.familia) || 0) + t.texto.length);
  const famPadrao = [...fams.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "Arial";

  // Margens do documento: as menores encontradas nas páginas com texto (uma página que
  // termina no meio não deve virar margem inferior enorme).
  const comMargem = paginas.filter((p) => p.margens);
  const margemDoc = comMargem.length
    ? Object.fromEntries(["esq", "dir", "sup", "inf"].map((k) => [k, Math.min(...comMargem.map((p) => p.margens[k]))]))
    : { esq: 3 * CM_PT, dir: 2 * CM_PT, sup: 2.5 * CM_PT, inf: 2 * CM_PT };
  if (comMargem.length === 1 || margemDoc.inf > 3 * CM_PT) margemDoc.inf = Math.min(margemDoc.inf, 2 * CM_PT);
  const ALIN = { left: D.AlignmentType.LEFT, center: D.AlignmentType.CENTER, right: D.AlignmentType.RIGHT, justify: D.AlignmentType.JUSTIFIED };
  const tw = (pt) => Math.round(pt * 20);
  const secoes = paginas.map((p) => {
    if (p.imagem) return secaoImagem(D, p.imagem, p.largura, p.altura);
    const paisagem = p.largura > p.altura;
    const [w, h] = paisagem ? [p.altura, p.largura] : [p.largura, p.altura];
    const m = margemDoc;
    // Figuras (logotipo, assinatura, fotos) na mesma posição do PDF, atrás do texto, presas
    // ao primeiro parágrafo da página.
    const figuras = (p.figuras || []).map((f) => new D.ImageRun({
      type: "png", data: f.dados,
      transformation: { width: Math.max(1, Math.round((f.w * 96) / 72)), height: Math.max(1, Math.round((f.h * 96) / 72)) },
      floating: {
        horizontalPosition: { relative: D.HorizontalPositionRelativeFrom.PAGE, offset: Math.round(f.x * 12700) },
        verticalPosition: { relative: D.VerticalPositionRelativeFrom.PAGE, offset: Math.round(f.y * 12700) },
        behindDocument: true, allowOverlap: true, lockAnchor: true, wrap: { type: D.TextWrappingType.NONE },
      },
    }));
    const filhos = p.paragrafos.map((q, qi) => q.tabela ? new D.Table({
      columnWidths: q.tabela.larguras.map(tw),
      indent: q.tabela.recuo ? { size: tw(q.tabela.recuo), type: D.WidthType.DXA } : undefined,
      borders: D.TableBorders.NONE,
      rows: q.tabela.linhas.map((cels, li) => new D.TableRow({
        children: cels.map((ts, ci) => new D.TableCell({
          width: { size: tw(q.tabela.larguras[ci]), type: D.WidthType.DXA },
          margins: { top: 20, bottom: 20, left: 40, right: 40 },
          children: [new D.Paragraph({
            spacing: { before: 0, after: 0 },
            children: [...(qi === 0 && li === 0 && ci === 0 ? figuras : []), ...ts.filter((t) => t.texto).map((t) => new D.TextRun({
              text: t.texto, bold: t.negrito || undefined, italics: t.italico || undefined,
              size: t.tam && Math.abs(t.tam - tamPadrao) >= 0.5 ? Math.round(t.tam * 2) : undefined,
              font: t.familia && t.familia !== famPadrao ? t.familia : undefined,
            }))],
          })],
        })),
      })),
    }) : new D.Paragraph({
      alignment: ALIN[q.alinhamento] || D.AlignmentType.LEFT,
      spacing: {
        before: q.antes ? tw(Math.min(q.antes, 36)) : 0,
        after: 0,
        // Entrelinhas medidas no PDF (1 = simples); sem medida, 1,15.
        line: Math.round(limitar(q.entrelinhas ? q.entrelinhas / 1.15 : 1.15, 1, 3) * 240),
      },
      indent: q.recuoEsq || q.primeiraLinha ? { left: tw(Math.max(0, q.recuoEsq)), firstLine: q.primeiraLinha > 2 ? tw(q.primeiraLinha) : undefined, hanging: q.primeiraLinha < -2 ? tw(-q.primeiraLinha) : undefined } : undefined,
      children: [...(qi === 0 ? figuras : []), ...q.trechos.map((t) => new D.TextRun({
        text: t.texto, bold: t.negrito || undefined, italics: t.italico || undefined, underline: t.sublinhado ? {} : undefined,
        size: t.tam && Math.abs(t.tam - tamPadrao) >= 0.5 ? Math.round(t.tam * 2) : undefined,
        font: t.familia && t.familia !== famPadrao ? t.familia : undefined,
      }))],
    }));
    return {
      properties: {
        page: {
          size: { width: tw(w), height: tw(h), orientation: paisagem ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT },
          margin: {
            top: tw(limitar(m.sup, 0.5 * CM_PT, 5 * CM_PT)), bottom: tw(limitar(m.inf, 0.5 * CM_PT, 5 * CM_PT)),
            left: tw(limitar(m.esq, 0.5 * CM_PT, 5 * CM_PT)), right: tw(limitar(m.dir, 0.5 * CM_PT, 5 * CM_PT)),
          },
        },
      },
      // Tabela no fim da página precisa de um parágrafo depois dela (exigência do Word).
      children: filhos.length ? (filhos.at(-1) instanceof D.Table ? [...filhos, new D.Paragraph({ spacing: { before: 0, after: 0 } })] : filhos) : [new D.Paragraph({ children: figuras })],
    };
  });
  const word = new D.Document({
    creator: "Guimarães — Conversor",
    styles: { default: { document: { run: { font: famPadrao, size: Math.round(tamPadrao * 2) } } } },
    sections: secoes,
  });
  return { blob: await D.Packer.toBlob(word), avisos };
}
