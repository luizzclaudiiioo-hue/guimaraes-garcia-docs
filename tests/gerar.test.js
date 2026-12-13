// Testes do texto dos documentos (api/gerar.js). Rodar com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
const { flexionar, nacionalidade, estadoCivil, valorExtenso } = await import("../api/gerar.js");

test("qualificação concorda com o gênero", () => {
  assert.equal(nacionalidade({ genero: "feminino" }), "brasileira");
  assert.equal(nacionalidade({ genero: "masculino" }), "brasileiro");
  assert.equal(nacionalidade({}), "brasileiro(a)");
  assert.equal(nacionalidade({ nacionalidade: "portuguesa", genero: "feminino" }), "portuguesa");
  assert.equal(estadoCivil({ estado_civil: "casado(a)", genero: "feminino" }), "casada");
  assert.equal(estadoCivil({ estado_civil: "casado", genero: "feminino" }), "casada");
  assert.equal(estadoCivil({ estado_civil: "viúvo(a)", genero: "masculino" }), "viúvo");
  assert.equal(estadoCivil({ genero: "feminino" }, "solteiro(a)"), "solteira");
  assert.equal(flexionar("divorciado", "feminino"), "divorciada");
});

test("valor por extenso, inclusive milhões", () => {
  assert.equal(valorExtenso("R$ 1.500,00"), "mil e quinhentos reais");
  assert.equal(valorExtenso("R$ 1.000.000,00"), "um milhão de reais");
  assert.equal(valorExtenso("R$ 1.500.000,00"), "um milhão e quinhentos mil reais");
  assert.equal(valorExtenso("R$ 2.250.000,50"), "dois milhões, duzentos e cinquenta mil reais e cinquenta centavos");
});
