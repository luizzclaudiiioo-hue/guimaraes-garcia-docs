// Sugestão de textos para as imagens de Reels / carrossel (aba Reels).
// Três pedidos: "tema" (a IA escreve a partir de um tema), "roteiro" (a IA divide em
// imagens um roteiro já pronto, sem inventar conteúdo) e "corrigir" (a IA refaz uma
// versão anterior seguindo a correção pedida). As imagens são desenhadas no navegador:
// aqui só sai o texto, em JSON com formato fixo.
import Anthropic from '@anthropic-ai/sdk';
import { exigirSessao } from './_auth.js';

const MODELO = 'claude-opus-5-5';
const MAX_TOKENS = 16000;
const MAX_CARACTERES = 20000;

const SISTEMA = `Você escreve os textos das imagens de posts (Reels e carrossel do Instagram) de um escritório de advocacia brasileiro. O público é leigo: linguagem simples, direta e correta, sem juridiquês.

Cada imagem tem:
- "chamada": rótulo curto em maiúsculas sobre a área e o assunto (ex.: "DIREITO TRIBUTÁRIO · MEI"), até 30 caracteres; pode ficar vazio.
- "titulo": frase de impacto, até 45 caracteres.
- "texto": explicação de 1 a 3 frases, até 200 caracteres. Destaque de 1 a 6 palavras importantes com **dois asteriscos** (no máximo dois destaques por imagem).

A primeira imagem é a capa (gancho que faz a pessoa querer ver as próximas). A última fecha o assunto e convida a tirar dúvidas com um advogado, sem pressão.

Regras de ética da OAB (Código de Ética e Provimento 205/2021), obrigatórias:
- Caráter informativo; nada de sensacionalismo, promessa de resultado, garantia de êxito, menção a preço, gratuidade ou "consulta grátis", nem comparação com outros advogados.
- Nada de expressões como "ganhe já", "garantido", "100%".

Precisão jurídica:
- Não invente números de lei, artigos, datas, prazos ou valores. Cite um só quando tiver certeza; na dúvida, escreva sem o número.
- Em "conferir", liste cada fato que o advogado deve confirmar antes de publicar (lei, artigo, prazo, valor, data citados). Lista vazia se não houver.

"legenda": legenda do post, de 2 a 5 frases, no mesmo tom, terminando com um convite para comentar ou enviar mensagem. "hashtags": de 5 a 10, sem o símbolo #.`;

const ESQUEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['slides', 'legenda', 'hashtags', 'conferir'],
  properties: {
    slides: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['chamada', 'titulo', 'texto'],
        properties: { chamada: { type: 'string' }, titulo: { type: 'string' }, texto: { type: 'string' } },
      },
    },
    legenda: { type: 'string' },
    hashtags: { type: 'array', items: { type: 'string' } },
    conferir: { type: 'array', items: { type: 'string' } },
  },
};

function pedido({ modo, texto, quantidade, anterior, correcao }) {
  const qtd = Math.min(10, Math.max(1, parseInt(quantidade, 10) || 5));
  if (modo === 'tema') {
    return `Escreva ${qtd} imagens sobre este tema:\n\n${texto}`;
  }
  if (modo === 'roteiro') {
    return `Divida este roteiro em imagens (de preferência ${qtd}, mas siga a divisão natural do texto). Use o conteúdo do roteiro: não acrescente informações novas; só encurte e organize para caber em cada imagem. Se o roteiro tiver erro jurídico ou violar a ética da OAB, ajuste e aponte em "conferir".\n\n<roteiro>\n${texto}\n</roteiro>`;
  }
  // corrigir
  return `Esta é a versão atual (pode ter sido editada à mão pelo advogado):\n\n<versao>\n${JSON.stringify(anterior)}\n</versao>\n\nRefaça seguindo esta correção, mantendo o que não foi pedido para mudar:\n\n${correcao}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!exigirSessao(req, res)) return;
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'Chave da API não configurada no servidor.' });

  const corpo = req.body || {};
  if (!['tema', 'roteiro', 'corrigir'].includes(corpo.modo)) return res.status(400).json({ error: 'Pedido inválido.' });
  if (corpo.modo === 'corrigir' ? !String(corpo.correcao || '').trim() || !corpo.anterior : !String(corpo.texto || '').trim()) {
    return res.status(400).json({ error: corpo.modo === 'corrigir' ? 'Escreva o que deve ser corrigido.' : 'Escreva o tema ou cole o roteiro.' });
  }
  if (JSON.stringify(corpo).length > MAX_CARACTERES) return res.status(400).json({ error: 'Texto muito longo.' });

  try {
    const client = new Anthropic();
    const resposta = await client.beta.messages.create({
      model: MODELO,
      max_tokens: MAX_TOKENS,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      // "medium": pensa um pouco mais que as outras rotas, porque é texto jurídico publicado.
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA } },
      system: SISTEMA,
      messages: [{ role: 'user', content: pedido(corpo) }],
    });
    if (resposta.stop_reason === 'refusal') return res.status(422).json({ error: 'A IA não processou este pedido.' });
    if (resposta.stop_reason === 'max_tokens') return res.status(422).json({ error: 'Pedido grande demais; tente com menos imagens.' });
    const texto = resposta.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    const sugestao = JSON.parse(texto);
    const u = resposta.usage || {};
    return res.status(200).json({ sugestao, uso: { entrada: u.input_tokens || 0, saida: u.output_tokens || 0 } });
  } catch (e) {
    if (e instanceof SyntaxError) return res.status(502).json({ error: 'A IA respondeu fora do formato; tente de novo.' });
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'Muitos pedidos ao mesmo tempo; tente de novo em instantes.' });
    if (e instanceof Anthropic.APIError) return res.status(502).json({ error: `Serviço de IA indisponível (${e.status ?? 'erro'}).` });
    return res.status(500).json({ error: 'Erro ao consultar a IA: ' + (e?.message || e) });
  }
}
