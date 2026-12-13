import { exigirSessao } from './_auth.js';

// Consulta as publicações (intimações) do DJEN — Comunica PJe/CNJ — pela OAB/UF.
const DJEN_URL = 'https://comunicaapi.pje.jus.br/api/v1/comunicacao';
// Integradores relatam que, acima de 50 itens por página, o DJEN pode devolver
// "count" preenchido e "items" vazio, sem erro. Por isso, 50 por página.
const ITENS_POR_PAGINA = 50;
const MAX_PAGINAS = 20; // até 1.000 publicações por busca
// A função tem 60 s (vercel.json): para de buscar páginas aos 45 s e avisa que a lista veio cortada.
const TEMPO_MAX_MS = 45000;

const dataValida = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

// Publicação cancelada pelo tribunal: volta com motivo_cancelamento e/ou status de cancelada.
const cancelada = (p) => !!String(p.motivo_cancelamento || '').trim() || /cancel/i.test(String(p.status || ''));

function erroDoDjen(status) {
  if (status === 403) {
    return 'O DJEN recusou a consulta (erro 403). A API do DJEN só aceita acessos a partir do Brasil: confira se o app está publicado na região de São Paulo.';
  }
  if (status === 429) return 'O DJEN recebeu consultas demais em pouco tempo (erro 429). Aguarde um minuto e tente de novo.';
  if (status >= 500) return `O DJEN está instável no momento (erro ${status}). Tente de novo em alguns minutos.`;
  return `O DJEN respondeu com erro ${status}.`;
}

function converter(p) {
  const motivo = String(p.motivo_cancelamento || '').trim();
  return {
    id: p.id ?? p.hash,
    data: p.data_disponibilizacao || p.datadisponibilizacao || '',
    tribunal: p.siglaTribunal || '',
    orgao: p.nomeOrgao || '',
    processo: p.numeroprocessocommascara || p.numero_processo || '',
    classe: p.nomeClasse || '',
    tipo: p.tipoComunicacao || p.tipoDocumento || '',
    texto: p.texto || '',
    link: p.link || '',
    partes: (p.destinatarios || []).map((d) => d.nome).filter(Boolean),
    cancelada: cancelada(p),
    motivoCancelamento: motivo,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!exigirSessao(req, res)) return;

  const oab = String(req.query.oab || '').replace(/\D/g, '');
  const uf = String(req.query.uf || '').toUpperCase();
  const { inicio, fim } = req.query;

  if (!oab) return res.status(400).json({ error: 'Informe o número da OAB.' });
  if (!/^[A-Z]{2}$/.test(uf)) return res.status(400).json({ error: 'Informe a UF da OAB (ex: SP).' });
  if (!dataValida(inicio) || !dataValida(fim)) return res.status(400).json({ error: 'Período inválido.' });
  if (inicio > fim) return res.status(400).json({ error: 'A data inicial é maior que a final.' });

  try {
    const porId = new Map();
    let recebidos = 0;
    let total = 0;
    let temContagem = false;
    let cortada = false;
    const comeco = Date.now();
    for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
      if (pagina > 1 && Date.now() - comeco > TEMPO_MAX_MS) { cortada = true; break; }
      const params = new URLSearchParams({
        numeroOab: oab,
        ufOab: uf,
        dataDisponibilizacaoInicio: inicio,
        dataDisponibilizacaoFim: fim,
        pagina: String(pagina),
        itensPorPagina: String(ITENS_POR_PAGINA),
      });
      const resp = await fetch(`${DJEN_URL}?${params}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(Math.max(5000, Math.min(20000, TEMPO_MAX_MS + 10000 - (Date.now() - comeco)))),
      });
      const corpo = await resp.text().catch(() => '');
      if (!resp.ok) {
        return res.status(502).json({ error: erroDoDjen(resp.status), detalhe: corpo.slice(0, 300) });
      }
      let data;
      try {
        data = JSON.parse(corpo);
      } catch {
        return res.status(502).json({
          error: 'O DJEN devolveu uma resposta fora do formato esperado (talvez esteja em manutenção). Tente de novo mais tarde.',
          detalhe: corpo.slice(0, 300),
        });
      }
      const lote = Array.isArray(data.items) ? data.items : [];
      // "count" pode faltar: aí só para quando uma página vier incompleta.
      temContagem = Number(data.count) > 0;
      total = Number(data.count) || 0;
      recebidos += lote.length;
      // A mesma publicação pode vir em duas páginas: fica uma só, pelo id.
      for (const p of lote) {
        const id = p.id ?? p.hash;
        if (id == null) continue;
        porId.set(String(id), p);
      }
      if (lote.length < ITENS_POR_PAGINA || (temContagem && recebidos >= total)) break;
      if (pagina === MAX_PAGINAS) cortada = true; // ainda havia páginas
    }

    const publicacoes = [...porId.values()].map(converter);
    publicacoes.sort((a, b) => String(b.data).localeCompare(String(a.data)));

    // "total" é o que o DJEN diz ter; "incompleto" avisa quando o app trouxe menos.
    const incompleto = total > recebidos || cortada;
    return res.status(200).json({ total: Math.max(total, publicacoes.length), incompleto, publicacoes });
  } catch (error) {
    const tempo = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return res.status(502).json({
      error: tempo
        ? 'O DJEN demorou demais para responder. Tente de novo ou reduza o período.'
        : 'Não foi possível consultar o DJEN: ' + error.message,
    });
  }
}
