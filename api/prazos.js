import { exigirSessao } from './_auth.js';

// Guarda no servidor as escolhas de prazo (prazo de cada publicação, prazo padrão e feriados
// locais), para valerem no computador e no celular. Usa o Upstash Redis (Vercel → Storage →
// Upstash for Redis), pela API REST, sem pacote a mais. Sem o banco configurado, responde 501
// e o app continua guardando só no navegador.
const CHAVE = 'guimaraes:prazos';
const MAX_BYTES = 200 * 1024;

function banco() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

async function comando(db, args) {
  const res = await fetch(db.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${db.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.error) throw new Error(data?.error || `Banco de dados respondeu ${res.status}.`);
  return data.result;
}

// Aceita só o formato esperado: { prazoPadrao, feriados, prazos: { id: { dias, dobro, corridos, semSuspensao, peca } } }.
export function limpar(entrada) {
  const e = entrada && typeof entrada === 'object' ? entrada : {};
  const num = (v) => (v == null || v === '' ? undefined : Math.min(120, Math.max(0, Math.floor(Number(v) || 0))));
  const prazos = {};
  for (const [id, p] of Object.entries(e.prazos && typeof e.prazos === 'object' ? e.prazos : {})) {
    if (!p || typeof p !== 'object' || String(id).length > 100) continue;
    const item = {};
    if (num(p.dias) !== undefined) item.dias = num(p.dias);
    if (p.dobro) item.dobro = true;
    if (p.corridos) item.corridos = true;
    if (p.corridos && p.semSuspensao) item.semSuspensao = true;
    if (typeof p.peca === 'string' && /^[a-z0-9-]{1,60}$/.test(p.peca)) item.peca = p.peca;
    if (Object.keys(item).length) prazos[id] = item;
  }
  return {
    prazoPadrao: num(e.prazoPadrao) ?? 5,
    feriados: String(e.feriados || '').slice(0, 5000),
    prazos,
    atualizado: new Date().toISOString(),
  };
}

export default async function handler(req, res) {
  if (!exigirSessao(req, res)) return;
  const db = banco();
  if (!db) return res.status(501).json({ error: 'Banco de dados não configurado: as escolhas ficam só neste navegador.' });

  try {
    if (req.method === 'GET') {
      const valor = await comando(db, ['GET', CHAVE]);
      return res.status(200).json({ dados: valor ? JSON.parse(valor) : null });
    }
    if (req.method === 'PUT') {
      const corpo = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
      const dados = limpar(corpo);
      const texto = JSON.stringify(dados);
      if (Buffer.byteLength(texto) > MAX_BYTES) return res.status(413).json({ error: 'Dados grandes demais.' });
      await comando(db, ['SET', CHAVE, texto]);
      return res.status(200).json({ dados });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(502).json({ error: `Não foi possível falar com o banco de dados: ${error.message}` });
  }
}
