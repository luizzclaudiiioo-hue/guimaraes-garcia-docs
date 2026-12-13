import { exigirSessao } from './_auth.js';
import { banco, comando } from './_banco.js';

// Guarda no servidor as escolhas de prazo (prazo de cada publicação, prazo padrão e feriados
// locais), para valerem no computador e no celular. Sem o banco configurado, responde 501
// e o app continua guardando só no navegador.
// PATCH (e PUT) junta as mudanças ao que já está guardado, publicação por publicação: um aparelho
// não apaga o que outro gravou. Nas publicações, null apaga a escolha.
const CHAVE = 'guimaraes:prazos';
const MAX_BYTES = 200 * 1024;

const num = (v) => (v == null || v === '' ? undefined : Math.min(120, Math.max(0, Math.floor(Number(v) || 0))));

// Uma escolha de prazo, só com os campos conhecidos (ou null se não sobrar nada).
export function limparItem(p) {
  if (!p || typeof p !== 'object') return null;
  const item = {};
  if (num(p.dias) !== undefined) item.dias = num(p.dias);
  if (p.dobro) item.dobro = true;
  // corridos: true, ou false para "dias úteis escolhidos à mão" numa publicação penal.
  if (p.corridos === false) item.corridos = false;
  else if (p.corridos) item.corridos = true;
  if (item.corridos && p.semSuspensao) item.semSuspensao = true;
  if (typeof p.peca === 'string' && /^[a-z0-9-]{1,60}$/.test(p.peca)) item.peca = p.peca;
  return Object.keys(item).length ? item : null;
}

// Aceita só o formato esperado: { prazoPadrao, feriados, prazos: { id: { dias, dobro, corridos, semSuspensao, peca } } }.
export function limpar(entrada) {
  const e = entrada && typeof entrada === 'object' ? entrada : {};
  const prazos = {};
  for (const [id, p] of Object.entries(e.prazos && typeof e.prazos === 'object' ? e.prazos : {})) {
    if (String(id).length > 100) continue;
    const item = limparItem(p);
    if (item) prazos[id] = item;
  }
  return {
    prazoPadrao: num(e.prazoPadrao) ?? 5,
    feriados: String(e.feriados || '').slice(0, 5000),
    prazos,
    atualizado: new Date().toISOString(),
  };
}

// Junta as mudanças recebidas ao que está guardado.
export function mesclar(atual, mudancas) {
  const base = limpar(atual || {});
  const m = mudancas && typeof mudancas === 'object' ? mudancas : {};
  if ('prazoPadrao' in m) base.prazoPadrao = num(m.prazoPadrao) ?? 5;
  if ('feriados' in m) base.feriados = String(m.feriados || '').slice(0, 5000);
  for (const [id, p] of Object.entries(m.prazos && typeof m.prazos === 'object' ? m.prazos : {})) {
    if (String(id).length > 100) continue;
    const item = limparItem(p);
    if (item) base.prazos[id] = item; else delete base.prazos[id];
  }
  base.atualizado = new Date().toISOString();
  return base;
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
    if (req.method === 'PATCH' || req.method === 'PUT') {
      const corpo = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
      const guardado = await comando(db, ['GET', CHAVE]);
      const dados = mesclar(guardado ? JSON.parse(guardado) : null, corpo);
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
