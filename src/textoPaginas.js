// Páginas separadas na tela, como no Word, sem mexer no texto do documento.
//
// O texto continua num único bloco editável. Esta função mede onde cada página termina
// (sempre entre duas linhas) e devolve um CSS que empurra a linha seguinte para o começo
// da próxima folha, deixando o espaço da margem inferior, do intervalo entre as folhas e
// da margem superior. Nada é inserido no HTML: o desfazer, o .docx e o PDF não mudam.
//
// Como a linha é empurrada:
// - parágrafos, títulos, itens de lista: um ::before flutuante, da largura do parágrafo,
//   cuja área de contorno (shape-outside) é só a faixa a pular. As linhas acima da faixa
//   não são afetadas; a linha que cairia na faixa desce para baixo dela.
// - linhas de tabela e blocos "rígidos" (flex, grid): padding-top maior.

const BLOCOS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "BLOCKQUOTE", "DIV", "UL", "OL", "TABLE", "HR", "PRE", "FIGURE", "SECTION", "ARTICLE", "HEADER", "FOOTER", "DL", "DT", "DD"]);

function temFilhoBloco(el) {
  for (const f of el.children) if (BLOCOS.has(f.tagName)) return true;
  return false;
}

// Seletor CSS do elemento a partir do editor (".ed-texto > :nth-child(3) > :nth-child(1)").
function caminho(ed, el) {
  const partes = [];
  for (let n = el; n && n !== ed; n = n.parentElement) {
    let i = 1;
    for (let s = n.previousElementSibling; s; s = s.previousElementSibling) i++;
    partes.unshift(`:nth-child(${i})`);
  }
  return ".ed-texto > " + partes.join(" > ");
}

// Unidades de paginação na ordem do documento.
function unidades(raiz, lista = []) {
  for (const el of raiz.children) {
    if (el.tagName === "HR") { lista.push({ tipo: el.classList.contains("secao") ? "secao" : "quebra", el }); continue; }
    if (el.tagName === "TABLE") {
      for (const tr of el.rows) if (tr.closest("table") === el) lista.push({ tipo: "rigido", el: tr, celulas: true });
      continue;
    }
    const disp = getComputedStyle(el).display;
    if (disp === "none") continue;
    if (/flex|grid|table/.test(disp) && disp !== "list-item") { lista.push({ tipo: "rigido", el }); continue; }
    if (temFilhoBloco(el)) { unidades(el, lista); continue; }
    lista.push({ tipo: "texto", el });
  }
  return lista;
}

// Linhas de um bloco de texto: [{ t, b }] em px a partir do topo do editor (sem zoom).
function linhas(el, topoEd, z) {
  const r = document.createRange();
  r.selectNodeContents(el);
  const rects = [...r.getClientRects()].filter((x) => x.height > 0).map((x) => ({ t: (x.top - topoEd) / z, b: (x.bottom - topoEd) / z })).sort((a, b) => a.t - b.t);
  const out = [];
  for (const x of rects) {
    const ult = out[out.length - 1];
    if (ult && x.t < ult.b - 2) ult.b = Math.max(ult.b, x.b);
    else out.push({ ...x });
  }
  if (!out.length) {
    const q = el.getBoundingClientRect();
    out.push({ t: (q.top - topoEd) / z, b: (q.bottom - topoEd) / z });
  }
  return out;
}

/**
 * Mede as páginas do editor.
 * opcoes: { H, Houtra, base, G, z, separar }
 *   H / Houtra: altura útil (px) na orientação do documento / na outra;
 *   base: "retrato" | "paisagem"; G: altura do intervalo entre o texto de uma folha e o da
 *   próxima (margem inferior + espaço + margem superior, px); z: zoom; separar: aplicar
 *   o empurrão (páginas separadas) ou só medir (página contínua com linhas tracejadas).
 * Devolve { css, quebras, paginas, altura }:
 *   quebras: onde termina o texto de cada página (px, já com os empurrões);
 *   paginas: [{ topo, H, orient }]; altura: fim da última página.
 */
export function paginar(ed, { H, Houtra, base, G, z = 1, separar = true, estilo }) {
  if (estilo) estilo.textContent = ""; // mede o texto sem os empurrões anteriores
  const topoEd = ed.getBoundingClientRect().top;
  const regrasTexto = new Map(); // el → { y0 (topo do float), faixas: [[ini, alt]] }
  const regrasRigidas = [];
  const quebras = [];
  const paginas = [];
  let orient = base;
  let Hp = H;
  let topo = 0; // topo (na tela) do texto da página atual
  let desloc = 0; // quanto o texto já desceu por causa das páginas anteriores
  paginas.push({ topo, H: Hp, orient });

  function novaPagina(tLinha, unidade, primeiraLinhaTopo) {
    const fim = topo + Hp;
    quebras.push(separar ? fim : tLinha);
    if (separar) {
      const empurrao = Math.max(0, fim - tLinha) + G;
      if (unidade.tipo === "texto") {
        let r = regrasTexto.get(unidade.el);
        if (!r) { r = { y0: primeiraLinhaTopo, faixas: [], soma: 0 }; regrasTexto.set(unidade.el, r); }
        r.faixas.push([tLinha - desloc - r.y0 + r.soma, empurrao]);
        r.soma += empurrao;
      } else if (unidade.el) {
        regrasRigidas.push({ el: unidade.el, celulas: unidade.celulas, empurrao });
      }
      desloc += empurrao;
      topo = fim + G;
    } else {
      topo = tLinha;
    }
  }

  const lista = unidades(ed);
  let anterior = null;
  const numeradas = []; // linhas de texto (para Layout › Números de linha) // última unidade de texto (para manter o título com o parágrafo seguinte)
  for (let i = 0; i < lista.length; i++) {
    const u = lista[i];
    if (u.tipo === "quebra" || u.tipo === "secao") {
      // Quebra de página / de seção: o que vem depois começa numa folha nova.
      if (u.tipo === "secao") orient = u.el.dataset.orient === "paisagem" ? "paisagem" : "retrato";
      const prox = lista[i + 1];
      if (!prox) continue;
      const proxLinhas = prox.tipo === "texto" ? linhas(prox.el, topoEd, z) : [rectDe(prox.el, topoEd, z)];
      const t = proxLinhas[0].t + desloc;
      novaPagina(t, prox, proxLinhas[0].t);
      Hp = orient === base ? H : Houtra;
      paginas.push({ topo, H: Hp, orient });
      lista[i + 1] = { ...prox, linhasProntas: proxLinhas, pular: 1 };
      continue;
    }
    const ls = u.linhasProntas || (u.tipo === "texto" ? linhas(u.el, topoEd, z) : [rectDe(u.el, topoEd, z)]);
    const naTela = []; // topo de cada linha já com os empurrões (para os números de linha)
    // "Quebrar página antes" (Parágrafo › Quebras de linha e de página).
    if (!u.pular && u.el.style?.breakBefore === "page" && ls[0].t + desloc > topo + 0.5) {
      novaPagina(ls[0].t + desloc, u, ls[0].t);
      paginas.push({ topo, H: Hp, orient });
    }
    for (let k = u.pular || 0; k < ls.length; k++) {
      const b = ls[k].b + desloc;
      naTela[k] = ls[k].t + desloc;
      if (b <= topo + Hp + 1 || ls[k].t + desloc <= topo + 0.5) continue;
      // Como o Word: não deixa uma linha sozinha no fim (órfã) nem no começo (viúva) da página.
      let kb = k;
      if (u.tipo === "texto") {
        if (kb === ls.length - 1 && ls.length >= 3) kb--;
        if (kb === 1) kb = 0;
        if (u.el.style?.breakInside === "avoid") kb = 0; // "Manter linhas juntas"
        if (ls[kb].t + desloc <= topo + 0.5) kb = k;
      }
      // Título (ou parágrafo com "Manter com o próximo") no fim da página vai junto com o seguinte.
      const ant = anterior;
      if (kb === 0 && ant && (/^H[1-6]$/.test(ant.u.el.tagName) || ant.u.el.style?.breakAfter === "avoid") && ant.pagina === paginas.length && ant.ls[0].t + desloc > topo + 0.5) {
        const d0 = desloc;
        novaPagina(ant.ls[0].t + desloc, ant.u, ant.ls[0].t);
        for (let i = ant.ini; i < ant.fim; i++) numeradas[i].y += desloc - d0;
      } else {
        novaPagina(ls[kb].t + desloc, u, ls[0].t);
      }
      paginas.push({ topo, H: Hp, orient });
      for (let j = kb; j <= k; j++) naTela[j] = ls[j].t + desloc;
      k = kb;
    }
    const ini = numeradas.length;
    if (u.tipo === "texto" && !u.el.closest("[data-sumario]")) ls.forEach((l, k) => { if (naTela[k] !== undefined) numeradas.push({ y: naTela[k], h: l.b - l.t }); });
    anterior = u.tipo === "texto" ? { u, ls, pagina: paginas.length, ini, fim: numeradas.length } : null;
  }

  let css = "";
  if (separar) {
    for (const [el, r] of regrasTexto) {
      const pts = [];
      for (const [ini, alt] of r.faixas) {
        const a = Math.max(0, ini).toFixed(1), b = (Math.max(0, ini) + alt).toFixed(1);
        pts.push(`0 ${a}px`, `100% ${a}px`, `100% ${b}px`, `0 ${b}px`);
      }
      const ult = r.faixas[r.faixas.length - 1];
      const altura = (Math.max(0, ult[0]) + ult[1]).toFixed(1);
      css += `${caminho(ed, el)}::before { content: ""; float: left; width: 100%; height: ${altura}px; shape-outside: polygon(${pts.join(", ")}); pointer-events: none; }\n`;
    }
    for (const { el, celulas, empurrao } of regrasRigidas) {
      const alvos = celulas ? [...el.cells] : [el];
      const pad = alvos.length ? parseFloat(getComputedStyle(alvos[0]).paddingTop) || 0 : 0;
      css += `${caminho(ed, el)}${celulas ? " > *" : ""} { padding-top: ${(pad + empurrao).toFixed(1)}px !important; }\n`;
    }
    if (estilo) estilo.textContent = css;
  }
  const ultima = paginas[paginas.length - 1];
  return { css, quebras, paginas, altura: ultima.topo + ultima.H, linhas: numeradas };
}

function rectDe(el, topoEd, z) {
  const q = el.getBoundingClientRect();
  return { t: (q.top - topoEd) / z, b: (q.bottom - topoEd) / z };
}

// O navegador sabe dividir em colunas e pular para a "linha" de baixo quando a coluna enche
// (column-height + column-wrap, Chrome e Edge recentes)? Com isso cada linha de colunas vira
// uma página na tela.
export const suportaColunasNaTela = () => typeof CSS !== "undefined" && CSS.supports?.("column-wrap", "wrap") && CSS.supports("column-height", "1px");

/**
 * Páginas com colunas (Layout › Colunas) no modo Layout de Impressão. O próprio navegador
 * distribui o texto: coluna 1, coluna 2… e, quando a página enche, desce para a próxima.
 * opcoes: { H, G, z, n, espacoCm, linha, CM, estilo }
 * Devolve o mesmo formato de paginar().
 */
export function paginarColunas(ed, { H, G, z = 1, n, espacoCm = 1.25, linha = false, CM, estilo }) {
  const css = `.ed-texto { column-count: ${n}; column-gap: ${espacoCm}cm; column-fill: auto; column-height: ${H.toFixed(1)}px; column-wrap: wrap; row-gap: ${G.toFixed(1)}px; ${linha ? "column-rule: 0.75pt solid #444;" : ""} min-height: 0 !important; }`;
  if (estilo) estilo.textContent = css;
  const r0 = ed.getBoundingClientRect();
  const altura = r0.height / z;
  const paginasN = Math.max(1, Math.round((altura + G) / (H + G)));
  const paginas = Array.from({ length: paginasN }, (_, k) => ({ topo: k * (H + G), H, orient: "base" }));
  const quebras = paginas.slice(0, -1).map((p) => p.topo + H);
  // Linhas de texto com a coluna de cada uma (para os números de linha).
  const largCol = (r0.width / z - (n - 1) * espacoCm * CM) / n;
  const linhas = [];
  const folhas = [...ed.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,blockquote,div")].filter((b) => !b.closest("table,[data-sumario]") && ![...b.children].some((c) => BLOCOS.has(c.tagName)));
  for (const b of folhas) {
    const r = document.createRange();
    r.selectNodeContents(b);
    let rects = [...r.getClientRects()].filter((x) => x.height > 0 && x.width > 0);
    if (!rects.length) { const q = b.getBoundingClientRect(); if (q.height > 0) rects = [q]; }
    for (const x of rects) {
      const y = (x.top - r0.top) / z, xx = (x.left - r0.left) / z;
      linhas.push({ y, h: (x.bottom - x.top) / z, col: Math.max(0, Math.min(n - 1, Math.floor((xx + 1) / (largCol + espacoCm * CM)))), pag: Math.min(paginasN - 1, Math.floor((y + 1) / (H + G))) });
    }
  }
  linhas.sort((a, b) => a.pag - b.pag || a.col - b.col || a.y - b.y);
  const juntas = [];
  for (const l of linhas) {
    const u = juntas[juntas.length - 1];
    if (u && u.pag === l.pag && u.col === l.col && l.y < u.y + u.h - 2) u.h = Math.max(u.h, l.y + l.h - u.y);
    else juntas.push({ ...l, x: l.col * (largCol + espacoCm * CM) });
  }
  return { css, quebras, paginas, altura: paginas[paginasN - 1].topo + H, linhas: juntas };
}
