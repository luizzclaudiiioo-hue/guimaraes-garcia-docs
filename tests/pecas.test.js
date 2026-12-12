// Testes da lista de prazos por peça (src/pecas.js). Rodar com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PECAS, pecaPorId, GRUPOS } from "../src/pecas.js";

test("cada peça tem id único, dias, tipo de contagem e artigo", () => {
  assert.equal(new Set(PECAS.map((p) => p.id)).size, PECAS.length);
  for (const p of PECAS) {
    assert.ok(p.nome && p.artigo, p.id);
    assert.ok(Number.isInteger(p.dias) && p.dias > 0 && p.dias <= 120, p.id);
    assert.equal(p.corridos, /CPP|Criminal/.test(p.grupo), `${p.id}: civil em dias úteis, penal em dias corridos`);
  }
});

test("prazos principais conferidos", () => {
  const dias = (id) => pecaPorId(id).dias;
  assert.equal(dias("cpc-contestacao"), 15);
  assert.equal(dias("cpc-embargos-declaracao"), 5);
  assert.equal(dias("cpc-apelacao"), 15);
  assert.equal(dias("jec-recurso-inominado"), 10);
  assert.equal(dias("cpp-resposta-acusacao"), 10);
  assert.equal(dias("cpp-apelacao"), 5);
  assert.equal(dias("cpp-razoes-apelacao"), 8);
  assert.equal(dias("cpp-rese"), 5);
  assert.equal(dias("cpp-razoes-rese"), 2);
  assert.equal(dias("cpp-embargos-declaracao"), 2);
  assert.equal(dias("cpp-memoriais"), 5);
  assert.equal(pecaPorId("nao-existe"), null);
  assert.deepEqual(GRUPOS, ["CPC (dias úteis)", "Juizado Especial Cível (dias úteis)", "CPP (dias corridos)", "Juizado Especial Criminal (dias corridos)"]);
});
