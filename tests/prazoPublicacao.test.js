// Testes do prazo de cada publicação (src/prazoPublicacao.js). Rodar com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { prazoDaPublicacao } from "../src/prazoPublicacao.js";

const iso = (d) => d.toISOString().slice(0, 10);
const pub = (texto, extra = {}) => ({ id: 7, data: "2026-03-02", texto, ...extra });

test("usa o prazo lido no texto, senão o padrão", () => {
  const r = prazoDaPublicacao(pub("Manifeste-se no prazo de 15 (quinze) dias."));
  assert.equal(r.origem, "texto");
  assert.equal(r.dias, 15);
  const p = prazoDaPublicacao(pub("Ciência às partes."), { prazoPadrao: 5 });
  assert.equal(p.origem, "padrao");
  assert.equal(iso(p.vencimento), "2026-03-10");
});

test("a escolha manual e a peça valem mais que o texto", () => {
  const prazos = { 7: { dias: 10, corridos: true, peca: "cpp-resposta-acusacao" } };
  const r = prazoDaPublicacao(pub("prazo de 15 dias"), { prazos });
  assert.equal(r.origem, "escolhido");
  assert.equal(r.original, 15);
  assert.equal(r.peca.nome, "Resposta à acusação");
  assert.equal(r.corridos, true);
  assert.equal(iso(r.vencimento), "2026-03-13"); // começa 04/03, 10 dias corridos → 13/03
});

test("cancelada ou com 0 dias: sem prazo", () => {
  assert.equal(prazoDaPublicacao(pub("prazo de 15 dias", { cancelada: true })).dias, 0);
  assert.equal(prazoDaPublicacao(pub("x"), { prazos: { 7: { dias: 0 } } }).dias, 0);
});
