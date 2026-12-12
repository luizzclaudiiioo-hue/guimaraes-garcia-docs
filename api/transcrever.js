// Leitura de página escaneada com IA (Claude), usada pelo Conversor (PDF → Word) quando a
// página do PDF é só imagem, sem texto selecionável. Recebe uma página em JPEG e devolve os
// parágrafos transcritos, com alinhamento e negrito/itálico/sublinhado por trecho.
import Anthropic from '@anthropic-ai/sdk';
import { exigirSessao } from './_auth.js';

const MODELO = 'claude-opus-5-5';
// A Vercel aceita até 4,5 MB por envio; o navegador já reduz a página antes de mandar.
const MAX_BASE64 = 4_200_000;

const INSTRUCOES = `Você transcreve páginas digitalizadas de documentos (em geral jurídicos, em português do Brasil) para que virem um arquivo Word editável.
Transcreva TODO o texto visível da página, na ordem de leitura, exatamente como está escrito:
- não corrija, não resuma, não traduza e não acrescente nada; mantenha números, datas, valores, nomes e pontuação;
- junte as linhas que pertencem ao mesmo parágrafo (a quebra de linha da página não é fim de parágrafo); palavras hifenizadas no fim da linha voltam a ser uma palavra só;
- cabeçalho, rodapé, carimbos e textos manuscritos legíveis também entram, cada um como parágrafo próprio;
- trecho ilegível vira [ilegível]; assinatura vira [assinatura];
- indique o alinhamento de cada parágrafo (left, center, right ou justify) e marque negrito, itálico e sublinhado só nos trechos em que aparecem;
- tabelas: uma linha da tabela por parágrafo, com as células separadas por " | ".
Se a página não tiver texto, devolva a lista vazia.`;

const ESQUEMA = {
  type: 'object',
  properties: {
    paragrafos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          alinhamento: { type: 'string', enum: ['left', 'center', 'right', 'justify'] },
          trechos: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                texto: { type: 'string' },
                negrito: { type: 'boolean' },
                italico: { type: 'boolean' },
                sublinhado: { type: 'boolean' },
              },
              required: ['texto', 'negrito', 'italico', 'sublinhado'],
              additionalProperties: false,
            },
          },
        },
        required: ['alinhamento', 'trechos'],
        additionalProperties: false,
      },
    },
  },
  required: ['paragrafos'],
  additionalProperties: false,
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  if (!exigirSessao(req, res)) return;
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'Chave da API não configurada no servidor.' });

  const { imagem } = req.body || {};
  if (typeof imagem !== 'string' || !imagem || imagem.length > MAX_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(imagem)) {
    return res.status(400).json({ error: 'Imagem da página inválida ou grande demais.' });
  }

  try {
    const client = new Anthropic();
    const resposta = await client.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      // Se o modelo recusar o pedido (filtro de segurança), outro modelo da Anthropic assume.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: INSTRUCOES,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imagem } },
          { type: 'text', text: 'Transcreva esta página.' },
        ],
      }],
    });
    if (resposta.stop_reason === 'refusal') return res.status(422).json({ error: 'A IA não leu esta página.' });
    if (resposta.stop_reason === 'max_tokens') return res.status(422).json({ error: 'Página com texto demais para ler de uma vez.' });
    const texto = resposta.content.find((b) => b.type === 'text')?.text || '{"paragrafos":[]}';
    const { paragrafos } = JSON.parse(texto);
    return res.status(200).json({ paragrafos });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'Muitos pedidos ao mesmo tempo; tente de novo em instantes.' });
    if (e instanceof Anthropic.APIError) return res.status(502).json({ error: `Serviço de IA indisponível (${e.status ?? 'erro'}).` });
    return res.status(500).json({ error: 'Não foi possível ler a página: ' + (e?.message || e) });
  }
}
