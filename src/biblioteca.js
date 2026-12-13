// Sincroniza os modelos e trechos do editor com o servidor (api/biblioteca.js).
// Cada item tem "atualizado" (data da última mudança): vale o mais novo, item a item.

const semData = (x) => { const { atualizado, ...resto } = x; return JSON.stringify(resto); };

// Marca com a data de agora os itens que mudaram.
export function carimbar(antigos, novos) {
  const porId = new Map(antigos.map((x) => [x.id, x]));
  const agora = Date.now();
  return novos.map((x) => { const a = porId.get(x.id); return !a || semData(a) !== semData(x) ? { ...x, atualizado: agora } : x; });
}

// O que mudou de uma lista para a outra: { salvar: [...], apagar: [ids] }.
export function diferencas(antigos, novos) {
  const porId = new Map(antigos.map((x) => [x.id, x]));
  const salvar = novos.filter((x) => { const a = porId.get(x.id); return !a || JSON.stringify(a) !== JSON.stringify(x); });
  const ids = new Set(novos.map((x) => x.id));
  return { salvar, apagar: antigos.filter((x) => !ids.has(x.id)).map((x) => x.id) };
}

// Junta a lista deste navegador com a do servidor. Devolve { lista, enviar } (enviar: itens daqui
// mais novos que os do servidor, ou que o servidor não tem).
export function juntar(locais, { itens = [], apagados = {} } = {}, limpar = (x) => x) {
  const doServidor = new Map(itens.map((x) => [x.id, x]));
  const lista = [], enviar = [];
  for (const x of locais) {
    const s = doServidor.get(x.id);
    if (s) {
      doServidor.delete(x.id);
      if ((s.atualizado || 0) > (x.atualizado || 0)) lista.push(limpar(s));
      else { lista.push(x); if ((x.atualizado || 0) > (s.atualizado || 0)) enviar.push(x); }
    } else if (apagados[x.id] && apagados[x.id] >= (x.atualizado || 0)) {
      // apagado em outro aparelho depois da última mudança daqui
    } else {
      lista.push(x); enviar.push(x);
    }
  }
  for (const s of doServidor.values()) lista.push(limpar(s));
  return { lista, enviar };
}

// Envia em lotes de até ~800 KB (limite do banco por pedido). Devolve "ok", "local" (sem banco) ou a mensagem de erro.
export async function enviar(tipo, { salvar = [], apagar = [] }) {
  const lotes = [];
  let lote = [], tam = 0;
  for (const x of salvar) {
    const t = JSON.stringify(x).length;
    if (lote.length && tam + t > 800 * 1024) { lotes.push(lote); lote = []; tam = 0; }
    lote.push(x); tam += t;
  }
  if (lote.length || apagar.length) lotes.push(lote);
  for (let i = 0; i < lotes.length; i++) {
    const res = await fetch("/api/biblioteca", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo, salvar: lotes[i], apagar: i === 0 ? apagar : [] }) });
    if (res.status === 501) return "local";
    if (!res.ok) { const j = await res.json().catch(() => ({})); return j.error || `Erro ${res.status}`; }
  }
  return "ok";
}

export async function baixar(tipo) {
  const res = await fetch(`/api/biblioteca?tipo=${tipo}`);
  if (res.status === 501) return null;
  if (!res.ok) throw new Error(`Erro ${res.status}`);
  return res.json();
}
