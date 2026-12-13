import { senhaCorreta, criarSessao, sessaoValida } from './_auth.js';
import { banco, comando } from './_banco.js';

// Limite de tentativas erradas, para ninguém descobrir a senha por tentativa e erro:
// 10 por hora a partir do mesmo endereço e 200 por hora no total (de qualquer lugar).
// Com o banco de dados ligado, o limite vale em todos os servidores; sem ele, em cada um.
const JANELA_SEG = 60 * 60;
const MAX_POR_IP = 10;
const MAX_TOTAL = 200;
const memoria = new Map(); // chave → { n, expira }

function ipDe(req) {
  return String(req.headers?.['x-real-ip'] || String(req.headers?.['x-forwarded-for'] || '').split(',')[0] || req.socket?.remoteAddress || 'desconhecido').trim().slice(0, 64);
}

async function contar(chaves, somar) {
  const db = banco();
  const r = {};
  for (const k of chaves) {
    if (db) {
      try {
        if (somar) {
          r[k] = Number(await comando(db, ['INCR', k]));
          if (r[k] === 1) await comando(db, ['EXPIRE', k, String(JANELA_SEG)]);
        } else r[k] = Number(await comando(db, ['GET', k])) || 0;
        continue;
      } catch { /* banco fora do ar: usa a memória */ }
    }
    const agora = Date.now();
    const m = memoria.get(k);
    const atual = m && m.expira > agora ? m : { n: 0, expira: agora + JANELA_SEG * 1000 };
    if (somar) atual.n++;
    memoria.set(k, atual);
    r[k] = atual.n;
  }
  return r;
}

async function zerar(kIp, kTotal) {
  const db = banco();
  if (db) {
    try { await comando(db, ['DEL', kIp]); await comando(db, ['DECR', kTotal]); return; } catch { /* usa a memória */ }
  }
  memoria.delete(kIp);
  const t = memoria.get(kTotal); if (t && t.n > 0) t.n--;
}

export default async function handler(req, res) {
  // GET: informa se a sessão atual ainda vale (ao recarregar a página)
  if (req.method === 'GET') return res.status(sessaoValida(req) ? 200 : 401).json({});
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const kIp = `guimaraes:login:ip:${ipDe(req)}`, kTotal = 'guimaraes:login:total';
    // Conta a tentativa antes de conferir a senha: assim, muitos pedidos ao mesmo tempo também esbarram no limite.
    const n = await contar([kIp, kTotal], true);
    if (n[kIp] > MAX_POR_IP || n[kTotal] > MAX_TOTAL) {
      return res.status(429).json({ error: 'Muitas tentativas erradas. Aguarde uma hora e tente de novo.' });
    }
    if (!senhaCorreta(req.body?.senha)) {
      // Atraso para dificultar tentativas em massa
      await new Promise((r) => setTimeout(r, 1000));
      return res.status(401).json({ error: 'Senha incorreta.' });
    }
    await zerar(kIp, kTotal); // senha certa: a tentativa não conta
    criarSessao(res);
    return res.status(200).json({});
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
