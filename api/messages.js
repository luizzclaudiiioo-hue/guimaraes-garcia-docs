// Chamada simples à IA (Claude) usada pelo Gerador (extração dos dados do cliente) e pelo
// resumo das Publicações. O servidor define o modelo e os limites; o navegador envia só as mensagens.
// A resposta mantém o formato { content: [{ type: 'text', text }] } que as telas já leem.
import Anthropic from '@anthropic-ai/sdk';
import { exigirSessao } from './_auth.js';

// Obs.: o claude-sonnet-4-5 usado antes foi desativado pela Anthropic em 30/11/2026.
const MODELO = 'claude-opus-5-5';
// O modelo sempre "pensa" antes de responder, e esse raciocínio conta no limite de tokens;
// por isso o limite é folgado (a resposta em si continua curta).
const MAX_TOKENS = 16000;
const MAX_CARACTERES = 60000;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!exigirSessao(req, res)) return;
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'Chave da API não configurada no servidor.' });

  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 4) {
    return res.status(400).json({ error: 'Mensagens inválidas.' });
  }
  if (JSON.stringify(messages).length > MAX_CARACTERES) {
    return res.status(400).json({ error: 'Texto muito longo.' });
  }

  try {
    const client = new Anthropic();
    const resposta = await client.beta.messages.create({
      model: MODELO,
      max_tokens: MAX_TOKENS,
      // Se o modelo recusar o pedido (filtro de segurança), outro modelo da Anthropic assume.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      // Tarefas simples (extrair dados, resumir): pouco raciocínio, resposta mais rápida.
      output_config: { effort: 'low' },
      messages,
    });
    if (resposta.stop_reason === 'refusal') return res.status(422).json({ error: 'A IA não processou este texto.' });
    if (resposta.stop_reason === 'max_tokens') return res.status(422).json({ error: 'Texto grande demais para processar de uma vez.' });
    const texto = resposta.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return res.status(200).json({ content: [{ type: 'text', text: texto }] });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'Muitos pedidos ao mesmo tempo; tente de novo em instantes.' });
    if (e instanceof Anthropic.APIError) return res.status(502).json({ error: `Serviço de IA indisponível (${e.status ?? 'erro'}).` });
    return res.status(500).json({ error: 'Erro ao consultar a IA: ' + (e?.message || e) });
  }
}
