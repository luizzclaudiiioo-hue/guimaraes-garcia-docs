// Contas do contrato de honorários (as mesmas regras de api/gerar.js, que monta a tabela).

export function numeroBR(v) {
  const s = String(v || "").replace(/R\$\s*/i, "").trim();
  if (!s) return 0;
  const n = parseFloat(/,/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/\.(?=\d{3}(\D|$))/g, ""));
  return isNaN(n) ? 0 : n;
}

export const moedaBR = (n) => "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// "10000" ou "10.000" ou "R$10.000,5" → "R$ 10.000,50" (vazio continua vazio).
export const formatarMoeda = (v) => (String(v || "").trim() ? moedaBR(numeroBR(v)) : "");

export function lerData(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || "").trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return d.getUTCMonth() === +m[2] - 1 ? d : null;
}

// Mesmo dia nos meses seguintes; sem esse dia no mês (ex.: 31), o último dia do mês.
export function somarMeses(data, meses) {
  const ano = data.getUTCFullYear(), mes = data.getUTCMonth() + meses, dia = data.getUTCDate();
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes, Math.min(dia, ultimo)));
}

export function dataBR(d) {
  if (!d) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

// "5/3/26" ou "05032026" → "05/03/2026"
export function formatarData(v) {
  const s = String(v || "").trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s) || /^(\d{2})(\d{2})(\d{4})$/.exec(s);
  if (!m) return s;
  const ano = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${m[1].padStart(2, "0")}/${m[2].padStart(2, "0")}/${ano}`;
}

// Valor de cada parcela para fechar o total: (total − entrada) ÷ nº de parcelas.
export function calcularParcela(fin) {
  const total = numeroBR(fin.valorTotal), entrada = numeroBR(fin.valorEntrada);
  const n = parseInt(fin.numParcelasRestantes) || 0;
  if (!total || n < 1 || entrada >= total) return "";
  return moedaBR(Math.round(((total - entrada) / n) * 100) / 100);
}

// Cronograma como sai na tabela do contrato, e a conferência da soma.
export function cronograma(fin) {
  const entrada = numeroBR(fin.valorEntrada), parcela = numeroBR(fin.valorParcela);
  const qtd = Math.min(parseInt(fin.numParcelasRestantes) || 0, 120);
  const dEntrada = lerData(fin.dataEntrada);
  // Sem data da 1ª parcela: um mês depois da entrada, sempre contando do dia da entrada
  // (entrada em 31/01 → 28/02, 31/03, 30/04…).
  const informada = lerData(fin.dataPrimeiraParcela);
  const [base, desloc] = informada ? [informada, 0] : [dEntrada, 1];
  const vencimento = (i) => (base ? dataBR(somarMeses(base, i + desloc)) : "");
  const itens = [];
  if (entrada > 0) itens.push({ rotulo: "Entrada", valor: entrada, data: dataBR(dEntrada) });
  for (let i = 0; i < qtd; i++) itens.push({ rotulo: `${i + 1}ª parcela`, valor: parcela, data: vencimento(i) });
  const soma = Math.round((entrada + parcela * qtd) * 100) / 100;
  const total = numeroBR(fin.valorTotal);
  return { itens, soma, total, diferenca: total ? Math.round((total - soma) * 100) / 100 : 0, primeiraAuto: !informada && base ? vencimento(0) : "" };
}
