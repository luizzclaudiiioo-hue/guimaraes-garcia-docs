// Testes do limite de tentativas de senha (api/login.js). Rodar com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
process.env.SENHA_1 = "senha-certa-de-teste";
delete process.env.KV_REST_API_URL; delete process.env.UPSTASH_REDIS_REST_URL;
const { default: handler } = await import("../api/login.js");

function chamar(senha, ip) {
  return new Promise((ok) => {
    const res = { code: 0, setHeader() {}, status(c) { this.code = c; return this; }, json(d) { ok({ code: this.code, data: d }); return this; } };
    handler({ method: "POST", body: { senha }, headers: { "x-real-ip": ip } }, res);
  });
}

test("bloqueia o endereço depois de 10 senhas erradas", { timeout: 30000 }, async () => {
  const r = await Promise.all(Array.from({ length: 10 }, () => chamar("errada", "1.1.1.1")));
  assert.ok(r.every((x) => x.code === 401));
  // 30 de uma vez: as que passam do limite são recusadas sem conferir a senha
  const rajada = await Promise.all(Array.from({ length: 30 }, () => chamar("errada", "3.3.3.3")));
  assert.equal(rajada.filter((x) => x.code === 401).length, 10);
  assert.equal((await chamar("errada", "1.1.1.1")).code, 429);
  assert.equal((await chamar("senha-certa-de-teste", "1.1.1.1")).code, 429); // nem a certa, durante 1 hora
  assert.equal((await chamar("senha-certa-de-teste", "2.2.2.2")).code, 200); // outro endereço entra
});
