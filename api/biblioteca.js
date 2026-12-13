import { exigirSessao } from './_auth.js';
import { banco, comando } from './_banco.js';

// Guarda no servidor os modelos de peças e o banco de trechos do editor de Texto, para não
// dependerem só do navegador (o iPhone apaga os dados de sites pouco usados; limpar o histórico
// também apaga) e valerem em todos os aparelhos. Cada item é gravado separadamente, com a data
// da última mudança; itens apagados deixam um registro, para não "voltarem" de outro aparelho.
// Sem o banco configurado, responde 501 e o editor continua só com o navegador.
const TIPOS = { modelos: 'guimaraes:modelos', trechos: 'guimaraes:trechos' };
const APAGADOS = 'guimaraes:biblioteca:apagados';
const MAX_ITEM = 900 * 1024; // o Upstash aceita até 1 MB por pedido no plano gratuito
const idValido = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(id);

function pares(lista) {
  const o = {};
  for (let i = 0; i + 1 < (lista || []).length; i += 2) o[lista[i]] = lista[i + 1];
  return o;
}

export default async function handler(req, res) {
  if (!exigirSessao(req, res)) return;
  const db = banco();
  if (!db) return res.status(501).json({ error: 'Banco de dados não configurado: modelos e trechos ficam só neste navegador.' });
  const tipo = String(req.query?.tipo || req.body?.tipo || '');
  const chave = TIPOS[tipo];
  if (!chave) return res.status(400).json({ error: 'Tipo inválido.' });

  try {
    if (req.method === 'GET') {
      const itens = Object.values(pares(await comando(db, ['HGETALL', chave]))).map((v) => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean);
      const apagados = {};
      for (const [k, v] of Object.entries(pares(await comando(db, ['HGETALL', APAGADOS])))) {
        if (k.startsWith(tipo + ':')) apagados[k.slice(tipo.length + 1)] = Number(v) || 0;
      }
      return res.status(200).json({ itens, apagados });
    }
    if (req.method === 'PATCH') {
      const { salvar = [], apagar = [] } = req.body || {};
      if (!Array.isArray(salvar) || !Array.isArray(apagar) || salvar.length > 200 || apagar.length > 500) return res.status(400).json({ error: 'Pedido inválido.' });
      const agora = Date.now();
      const hset = [];
      for (const item of salvar) {
        if (!item || typeof item !== 'object' || !idValido(item.id)) return res.status(400).json({ error: 'Item inválido.' });
        const texto = JSON.stringify({ ...item, atualizado: Math.min(Number(item.atualizado) || agora, agora) });
        if (Buffer.byteLength(texto) > MAX_ITEM) return res.status(413).json({ error: `"${item.nome || item.titulo || item.id}" é grande demais para guardar no servidor (imagens ocupam muito espaço).` });
        hset.push(item.id, texto);
      }
      if (hset.length) await comando(db, ['HSET', chave, ...hset]);
      const ids = apagar.filter(idValido);
      if (ids.length) {
        await comando(db, ['HDEL', chave, ...ids]);
        await comando(db, ['HSET', APAGADOS, ...ids.flatMap((id) => [`${tipo}:${id}`, String(agora)])]);
      }
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(502).json({ error: `Não foi possível falar com o banco de dados: ${error.message}` });
  }
}
