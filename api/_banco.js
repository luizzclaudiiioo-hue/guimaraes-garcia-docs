// Acesso ao Upstash Redis (Vercel → Storage → Upstash for Redis) pela API REST, sem pacote a mais.
// Arquivos de /api que começam com "_" não viram rotas na Vercel.
export function banco() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

export async function comando(db, args) {
  const res = await fetch(db.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${db.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.error) throw new Error(data?.error || `Banco de dados respondeu ${res.status}.`);
  return data.result;
}
