// Testes da rota /api/prazos (guarda as escolhas de prazo no servidor). Rodar com: npm test
// O banco (Upstash Redis) é simulado: nenhum acesso à internet.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.SENHA_1 = "senha-de-teste";
const { criarSessao } = await import("../api/_auth.js");
const { default: handler, limpar } = await import("../api/prazos.js");

function cookieValido() {
  let h = "";
  criarSessao({ setHeader: (_n, v) => { h = v; } });
  return h.split(";")[0];
}
function chamar(method, body, cookie = cookieValido()) {
  return new Promise((ok) => {
    const res = { code: 0, status(c) { this.code = c; return this; }, json(d) { ok({ code: this.code, data: d }); return this; } };
    handler({ method, body, headers: { cookie } }, res);
  });
}

let guardado = null;
let comandos = [];
beforeEach(() => {
  guardado = null; comandos = [];
  delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN;
  globalThis.fetch = async (_url, opts) => {
    const args = JSON.parse(opts.body);
    comandos.push(args[0]);
    if (args[0] === "SET") guardado = args[2];
    return { ok: true, status: 200, json: async () => ({ result: args[0] === "GET" ? guardado : "OK" }) };
  };
});
const configurar = () => { process.env.KV_REST_API_URL = "https://banco.exemplo"; process.env.KV_REST_API_TOKEN = "t"; };

test("sem login: 401", async () => {
  configurar();
  assert.equal((await chamar("GET", null, "")).code, 401);
});

test("sem banco configurado: 501 (o app fica só no navegador)", async () => {
  assert.equal((await chamar("GET")).code, 501);
});

test("grava e lê de volta", async () => {
  configurar();
  assert.deepEqual((await chamar("GET")).data, { dados: null });
  const r = await chamar("PUT", { prazoPadrao: 15, feriados: "25/01/2027", prazos: { 7: { dias: 10, dobro: true } } });
  assert.equal(r.code, 200);
  const lido = (await chamar("GET")).data.dados;
  assert.equal(lido.prazoPadrao, 15);
  assert.equal(lido.feriados, "25/01/2027");
  assert.deepEqual(lido.prazos, { 7: { dias: 10, dobro: true } });
  assert.deepEqual(comandos, ["GET", "GET", "SET", "GET"]);
});

test("limpa dados estranhos antes de gravar", () => {
  const d = limpar({ prazoPadrao: "999", feriados: 123, prazos: { a: { dias: -4, corridos: 1, outro: "x" }, b: null, c: {}, e: { dias: 5, corridos: true, semSuspensao: true, peca: "cpp-apelacao" }, f: { dias: 5, semSuspensao: true, peca: "<script>" } }, extra: true });
  assert.equal(d.prazoPadrao, 120);
  assert.equal(d.feriados, "123");
  assert.deepEqual(d.prazos, { a: { dias: 0, corridos: true }, e: { dias: 5, corridos: true, semSuspensao: true, peca: "cpp-apelacao" }, f: { dias: 5 } });
  assert.equal("extra" in d, false);
  assert.equal(limpar(null).prazoPadrao, 5);
});

test("um aparelho não apaga o que outro gravou", async () => {
  configurar();
  await chamar("PATCH", { prazos: { 1: { dias: 10 } } });          // celular
  await chamar("PATCH", { prazos: { 2: { dias: 5, corridos: false } } }); // computador, com a lista antiga
  assert.deepEqual((await chamar("GET")).data.dados.prazos, { 1: { dias: 10 }, 2: { dias: 5, corridos: false } });
  await chamar("PATCH", { prazos: { 1: null } });
  assert.deepEqual((await chamar("GET")).data.dados.prazos, { 2: { dias: 5, corridos: false } });
  await chamar("PATCH", { feriados: "25/01/2027" });
  const d = (await chamar("GET")).data.dados;
  assert.equal(d.feriados, "25/01/2027");
  assert.equal(d.prazoPadrao, 5);
});

test("outro método: 405", async () => {
  configurar();
  assert.equal((await chamar("DELETE")).code, 405);
});
