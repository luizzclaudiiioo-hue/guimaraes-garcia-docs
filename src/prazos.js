// Contagem de prazos processuais a partir da disponibilização no DJEN.
// Regras: Lei 11.419/2006, art. 4º, §§ 3º e 4º (publicação = 1º dia útil seguinte à
// disponibilização; o prazo começa no 1º dia útil seguinte à publicação); CPC, art. 219
// (só dias úteis), art. 220 (prazos suspensos de 20/12 a 20/01) e art. 224.
// É uma estimativa: feriados locais e suspensões do tribunal entram pela lista "extras".

const iso = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
const somarDias = (d, n) => new Date(d.getTime() + n * 86400000);
export const lerIso = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; };
export const dataBR = (d) => (d ? `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}` : "");

// Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher).
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

const cacheFeriados = new Map();
// Feriados nacionais e dias sem expediente forense em todo o país.
export function feriados(ano) {
  if (cacheFeriados.has(ano)) return cacheFeriados.get(ano);
  const p = pascoa(ano);
  const lista = new Map([
    [`${ano}-01-01`, "Confraternização Universal"],
    [iso(somarDias(p, -48)), "Carnaval"],
    [iso(somarDias(p, -47)), "Carnaval"],
    [iso(somarDias(p, -2)), "Sexta-feira Santa"],
    [`${ano}-04-21`, "Tiradentes"],
    [`${ano}-05-01`, "Dia do Trabalho"],
    [iso(somarDias(p, 60)), "Corpus Christi"],
    [`${ano}-09-07`, "Independência"],
    [`${ano}-10-12`, "Nossa Senhora Aparecida"],
    [`${ano}-11-02`, "Finados"],
    [`${ano}-11-15`, "Proclamação da República"],
    [`${ano}-11-20`, "Consciência Negra"],
    [`${ano}-12-25`, "Natal"],
  ]);
  cacheFeriados.set(ano, lista);
  return lista;
}

// Sem expediente (recesso forense, Res. CNJ 244/2016): 20/12 a 06/01.
const recesso = (d) => (d.getUTCMonth() === 11 && d.getUTCDate() >= 20) || (d.getUTCMonth() === 0 && d.getUTCDate() <= 6);
// Prazos suspensos (CPC, art. 220): 20/12 a 20/01.
const suspensao = (d) => (d.getUTCMonth() === 11 && d.getUTCDate() >= 20) || (d.getUTCMonth() === 0 && d.getUTCDate() <= 20);

// Dia útil para o expediente (publicação) ou para a contagem do prazo.
function util(d, extras, contagem) {
  const sem = d.getUTCDay();
  if (sem === 0 || sem === 6) return false;
  const k = iso(d);
  if (feriados(d.getUTCFullYear()).has(k) || extras.has(k)) return false;
  return contagem ? !suspensao(d) : !recesso(d);
}

function proximoUtil(d, extras, contagem) {
  let x = somarDias(d, 1);
  while (!util(x, extras, contagem)) x = somarDias(x, 1);
  return x;
}

// "10/03/2026, 2026-03-11" → Set de datas ISO (feriados locais e suspensões).
export function lerExtras(texto) {
  const s = new Set();
  for (const m of String(texto || "").matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})|(\d{4})-(\d{2})-(\d{2})/g)) {
    const d = m[1] ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : new Date(Date.UTC(+m[4], +m[5] - 1, +m[6]));
    if (!isNaN(d)) s.add(iso(d));
  }
  return s;
}

// Devolve { publicacao, inicio, vencimento, dias, corridos, pulados } (datas UTC) ou null.
// corridos: conta todos os dias (processo penal, CPP, art. 798); começa no 1º dia útil após a
// publicação, para de 20/12 a 20/01 (CPP, art. 798-A) e, se terminar em dia sem expediente,
// passa para o próximo dia útil. semSuspensao: réu preso, Lei Maria da Penha ou medida urgente
// (não para de 20/12 a 20/01; só o fim do prazo passa do recesso forense).
export function calcularPrazo(disponibilizacao, dias, { extras = new Set(), emDobro = false, corridos = false, semSuspensao = false } = {}) {
  const d0 = lerIso(disponibilizacao);
  const n = Math.max(1, Math.floor(Number(dias) || 0)) * (emDobro ? 2 : 1);
  if (!d0) return null;
  const publicacao = proximoUtil(d0, extras, false);
  let inicio, vencimento;
  if (corridos) {
    const parado = (x) => !semSuspensao && suspensao(x);
    inicio = proximoUtil(publicacao, extras, false);
    while (parado(inicio)) inicio = proximoUtil(inicio, extras, false);
    vencimento = inicio;
    for (let c = 1; c < n;) { vencimento = somarDias(vencimento, 1); if (!parado(vencimento)) c++; }
    while (!util(vencimento, extras, false) || parado(vencimento)) vencimento = somarDias(vencimento, 1);
  } else {
    inicio = proximoUtil(publicacao, extras, true);
    vencimento = inicio;
    for (let i = 1; i < n; i++) vencimento = proximoUtil(vencimento, extras, true);
  }
  return { publicacao, inicio, vencimento, dias: n, corridos, semSuspensao: corridos && semSuspensao, pulados: diasPulados(d0, vencimento, extras, corridos, semSuspensao) };
}

// Por que o prazo andou mais que o calendário: feriados, feriados locais e suspensões
// (sem contar fins de semana) entre a disponibilização e o vencimento, em frases curtas.
export function diasPulados(d0, vencimento, extras = new Set(), corridos = false, semSuspensao = false) {
  const motivos = [];
  let suspenso = null, recessoVisto = null;
  for (let x = somarDias(d0, 1); x < vencimento; x = somarDias(x, 1)) {
    const k = iso(x), ano = x.getUTCFullYear();
    if (!(corridos && semSuspensao) && suspensao(x)) {
      const ini = x.getUTCMonth() === 11 ? ano : ano - 1;
      if (suspenso !== ini) { suspenso = ini; motivos.push(`prazos suspensos de 20/12/${ini} a 20/01/${ini + 1} (${corridos ? "CPP, art. 798-A" : "CPC, art. 220"})`); }
      continue;
    }
    if (corridos && recesso(x)) {
      const ini = x.getUTCMonth() === 11 ? ano : ano - 1;
      if (recessoVisto !== ini) { recessoVisto = ini; motivos.push(`recesso forense de 20/12/${ini} a 06/01/${ini + 1}`); }
      continue;
    }
    const sem = x.getUTCDay();
    if (sem === 0 || sem === 6) continue;
    const nome = feriados(ano).get(k);
    if (nome) motivos.push(`${nome} (${dataBR(x).slice(0, 5)})`);
    else if (extras.has(k)) motivos.push(`feriado local ou suspensão (${dataBR(x).slice(0, 5)})`);
  }
  return [...new Set(motivos)];
}

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const diaSemana = (d) => (d ? SEMANA[d.getUTCDay()] : "");

// Dias úteis de hoje até o vencimento (0 = vence hoje; negativo = vencido).
export function diasUteisAte(vencimento, { extras = new Set(), hoje = new Date() } = {}) {
  const h = new Date(Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()));
  if (iso(h) === iso(vencimento)) return 0;
  const passo = vencimento > h ? 1 : -1;
  let n = 0;
  for (let x = h; iso(x) !== iso(vencimento); x = somarDias(x, passo)) if (util(somarDias(x, passo), extras, true)) n += passo;
  return n === 0 ? passo : n; // vencimento em dia não útil após hoje ainda conta como "falta 1"
}

const NUMEROS = { um: 1, dois: 2, tres: 3, três: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, vinte: 20, trinta: 30, sessenta: 60, noventa: 90 };
// Procura "prazo de 15 (quinze) dias", "no prazo de cinco dias", "em 10 dias úteis" no texto.
export function prazoNoTexto(texto) {
  const t = String(texto || "").toLowerCase();
  const m = /prazo\s+(?:comum\s+|legal\s+|sucessivo\s+)?de\s+(\d{1,3}|[a-zçêã]+)(?:\s*\([^)]{1,25}\))?\s+dias/.exec(t)
    || /\b(?:em|no prazo de|dentro de)\s+(\d{1,3}|[a-zçêã]+)(?:\s*\([^)]{1,25}\))?\s+dias(?:\s+úteis)?/.exec(t);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMEROS[m[1]];
  return n && n <= 120 ? n : null;
}

// Dias de calendário de hoje até o vencimento (0 = vence hoje; negativo = vencido).
export function diasCorridosAte(vencimento, { hoje = new Date() } = {}) {
  const h = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((vencimento.getTime() - h) / 86400000);
}

// Dias que faltam: úteis ou corridos, conforme a contagem do prazo.
export const faltaPara = (r, extras = new Set(), hoje = new Date()) => (r.corridos ? diasCorridosAte(r.vencimento, { hoje }) : diasUteisAte(r.vencimento, { extras, hoje }));
