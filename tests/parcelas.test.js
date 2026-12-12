// Testes das contas do contrato de honorários (src/parcelas.js). Rodar com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { numeroBR, moedaBR, formatarMoeda, lerData, somarMeses, dataBR, formatarData, calcularParcela, cronograma } from "../src/parcelas.js";

test("valores escritos de vários jeitos", () => {
  assert.equal(numeroBR("10000"), 10000);
  assert.equal(numeroBR("10.000"), 10000);
  assert.equal(numeroBR("R$ 10.000,50"), 10000.5);
  assert.equal(numeroBR("R$10.000,5"), 10000.5);
  assert.equal(numeroBR("1.234.567"), 1234567);
  assert.equal(numeroBR("1500,75"), 1500.75);
  assert.equal(numeroBR("1500.75"), 1500.75);
  assert.equal(numeroBR(""), 0);
  assert.equal(numeroBR("abc"), 0);
  assert.equal(numeroBR(undefined), 0);
});

test("formato em reais", () => {
  assert.equal(moedaBR(10000), "R$ 10.000,00");
  assert.equal(moedaBR(333.33), "R$ 333,33");
  assert.equal(formatarMoeda("10000"), "R$ 10.000,00");
  assert.equal(formatarMoeda("R$10.000,5"), "R$ 10.000,50");
  assert.equal(formatarMoeda(""), "");
});

test("datas", () => {
  assert.equal(dataBR(lerData("05/03/2026")), "05/03/2026");
  assert.equal(lerData("31/02/2026"), null); // não existe
  assert.equal(lerData("2026-03-05"), null);
  assert.equal(formatarData("5/3/26"), "05/03/2026");
  assert.equal(formatarData("05032026"), "05/03/2026");
  assert.equal(formatarData("5-3-2026"), "05/03/2026");
  assert.equal(formatarData("texto"), "texto");
});

test("somar meses mantém o dia ou usa o último do mês", () => {
  const d = lerData("31/01/2026");
  assert.equal(dataBR(somarMeses(d, 1)), "28/02/2026");
  assert.equal(dataBR(somarMeses(d, 2)), "31/03/2026");
  assert.equal(dataBR(somarMeses(d, 3)), "30/04/2026");
  assert.equal(dataBR(somarMeses(lerData("31/01/2028"), 1)), "29/02/2028"); // ano bissexto
  assert.equal(dataBR(somarMeses(lerData("15/11/2026"), 3)), "15/02/2027"); // vira o ano
});

test("valor da parcela", () => {
  assert.equal(calcularParcela({ valorTotal: "10.000", valorEntrada: "1.000", numParcelasRestantes: "3" }), "R$ 3.000,00");
  assert.equal(calcularParcela({ valorTotal: "1000", valorEntrada: "", numParcelasRestantes: "3" }), "R$ 333,33");
  assert.equal(calcularParcela({ valorTotal: "1000", valorEntrada: "1000", numParcelasRestantes: "3" }), ""); // entrada paga tudo
  assert.equal(calcularParcela({ valorTotal: "1000", valorEntrada: "", numParcelasRestantes: "0" }), "");
  assert.equal(calcularParcela({ valorTotal: "", valorEntrada: "", numParcelasRestantes: "3" }), "");
});

test("cronograma sem data da 1ª parcela: um mês após a entrada, mesmo dia", () => {
  const r = cronograma({ valorTotal: "10.000", valorEntrada: "1.000", valorParcela: "3.000", numParcelasRestantes: "3", dataEntrada: "31/01/2026", dataPrimeiraParcela: "" });
  assert.deepEqual(r.itens, [
    { rotulo: "Entrada", valor: 1000, data: "31/01/2026" },
    { rotulo: "1ª parcela", valor: 3000, data: "28/02/2026" },
    { rotulo: "2ª parcela", valor: 3000, data: "31/03/2026" },
    { rotulo: "3ª parcela", valor: 3000, data: "30/04/2026" },
  ]);
  assert.equal(r.soma, 10000);
  assert.equal(r.diferenca, 0);
  assert.equal(r.primeiraAuto, "28/02/2026");
});

test("cronograma com data da 1ª parcela informada", () => {
  const r = cronograma({ valorTotal: "3000", valorEntrada: "", valorParcela: "1000", numParcelasRestantes: "3", dataEntrada: "", dataPrimeiraParcela: "10/12/2026" });
  assert.deepEqual(r.itens.map((i) => i.data), ["10/12/2026", "10/01/2027", "10/02/2027"]);
  assert.equal(r.itens[0].rotulo, "1ª parcela"); // sem entrada, a tabela começa pela parcela
  assert.equal(r.primeiraAuto, "");
});

test("cronograma avisa quando a soma não fecha com o total", () => {
  const r = cronograma({ valorTotal: "1000", valorEntrada: "", valorParcela: "333,33", numParcelasRestantes: "3", dataEntrada: "", dataPrimeiraParcela: "" });
  assert.equal(r.soma, 999.99);
  assert.equal(r.diferenca, 0.01);
  assert.deepEqual(r.itens.map((i) => i.data), ["", "", ""]); // sem datas, fica em branco
});
