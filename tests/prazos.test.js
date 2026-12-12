// Testes da contagem de prazos (src/prazos.js). Rodar com: npm test
// As datas esperadas foram contadas à mão no calendário, com as regras descritas no README.
import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularPrazo, diasUteisAte, diasCorridosAte, diaSemana, feriados, lerExtras, prazoNoTexto, dataBR, lerIso } from "../src/prazos.js";

const iso = (d) => d.toISOString().slice(0, 10);
const prazo = (disp, dias, opcoes) => {
  const r = calcularPrazo(disp, dias, opcoes);
  return { publicacao: iso(r.publicacao), inicio: iso(r.inicio), vencimento: iso(r.vencimento), dias: r.dias };
};

test("feriados móveis calculados pela Páscoa", () => {
  const f2026 = feriados(2026); // Páscoa em 05/04/2026
  assert.equal(f2026.get("2026-02-16"), "Carnaval");
  assert.equal(f2026.get("2026-02-17"), "Carnaval");
  assert.equal(f2026.get("2026-04-03"), "Sexta-feira Santa");
  assert.equal(f2026.get("2026-06-04"), "Corpus Christi");
  assert.equal(feriados(2027).get("2027-03-26"), "Sexta-feira Santa"); // Páscoa em 28/03/2027
  assert.equal(feriados(2025).get("2025-04-18"), "Sexta-feira Santa"); // Páscoa em 20/04/2025
});

test("feriados nacionais fixos", () => {
  const f = feriados(2026);
  for (const d of ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"]) {
    assert.ok(f.has(`2026-${d}`), `faltou ${d}`);
  }
});

test("semana comum: publicação no dia útil seguinte, início no outro", () => {
  // Disponibilizada segunda 02/03/2026 → publicada terça 03/03 → começa quarta 04/03.
  assert.deepEqual(prazo("2026-03-02", 5), { publicacao: "2026-03-03", inicio: "2026-03-04", vencimento: "2026-03-10", dias: 5 });
});

test("disponibilizada na sexta: fim de semana não conta", () => {
  // Sexta 06/03 → publicada segunda 09/03 → começa terça 10/03; 15 dias úteis → 30/03.
  assert.deepEqual(prazo("2026-03-06", 15), { publicacao: "2026-03-09", inicio: "2026-03-10", vencimento: "2026-03-30", dias: 15 });
});

test("Carnaval adia a publicação", () => {
  // Sexta 13/02/2026; segunda e terça de Carnaval → publicada quarta 18/02 → começa 19/02.
  assert.deepEqual(prazo("2026-02-13", 5), { publicacao: "2026-02-18", inicio: "2026-02-19", vencimento: "2026-02-25", dias: 5 });
});

test("Sexta-feira Santa e Tiradentes no meio do prazo", () => {
  // Quinta 02/04/2026; 03/04 é Sexta-feira Santa → publicada 06/04 → começa 07/04;
  // 21/04 (Tiradentes) não conta → 15 dias úteis vencem em 28/04.
  assert.deepEqual(prazo("2026-04-02", 15), { publicacao: "2026-04-06", inicio: "2026-04-07", vencimento: "2026-04-28", dias: 15 });
});

test("suspensão de 20/12 a 20/01 (CPC, art. 220)", () => {
  // Quinta 17/12/2026 → publicada sexta 18/12; prazos suspensos até 20/01 → começa quinta 21/01/2027.
  assert.deepEqual(prazo("2026-12-17", 5), { publicacao: "2026-12-18", inicio: "2027-01-21", vencimento: "2027-01-27", dias: 5 });
});

test("disponibilizada no recesso: publica após 06/01 e conta após 20/01", () => {
  // Sexta 18/12/2026 → sem expediente de 20/12 a 06/01 (fim de semana antes) → publicada quinta 07/01/2027.
  assert.deepEqual(prazo("2026-12-18", 5), { publicacao: "2027-01-07", inicio: "2027-01-21", vencimento: "2027-01-27", dias: 5 });
});

test("prazo que atravessa o início da suspensão", () => {
  // Segunda 14/12/2026 → publicada 15/12 → começa 16/12; contam 16, 17 e 18/12,
  // param de 20/12 a 20/01 e voltam em 21 e 22/01/2027.
  assert.deepEqual(prazo("2026-12-14", 5), { publicacao: "2026-12-15", inicio: "2026-12-16", vencimento: "2027-01-22", dias: 5 });
});

test("prazo em dobro", () => {
  assert.deepEqual(prazo("2026-03-02", 5, { emDobro: true }), { publicacao: "2026-03-03", inicio: "2026-03-04", vencimento: "2026-03-17", dias: 10 });
});

test("feriado local cadastrado não conta", () => {
  const extras = lerExtras("05/03/2026");
  assert.deepEqual(prazo("2026-03-02", 5, { extras }), { publicacao: "2026-03-03", inicio: "2026-03-04", vencimento: "2026-03-11", dias: 5 });
});

test("feriado local no dia seguinte à disponibilização adia a publicação", () => {
  const extras = lerExtras("2026-03-03");
  assert.deepEqual(prazo("2026-03-02", 5, { extras }), { publicacao: "2026-03-04", inicio: "2026-03-05", vencimento: "2026-03-11", dias: 5 });
});

test("lerExtras aceita dd/mm/aaaa e aaaa-mm-dd, separados por vírgula ou linha", () => {
  const s = lerExtras("10/03/2026, 2026-03-11\n1/4/2026");
  assert.deepEqual([...s].sort(), ["2026-03-10", "2026-03-11", "2026-04-01"]);
  assert.equal(lerExtras("").size, 0);
  assert.equal(lerExtras(null).size, 0);
});

test("entradas inválidas", () => {
  assert.equal(calcularPrazo("", 5), null);
  assert.equal(calcularPrazo("sem data", 5), null);
  assert.equal(calcularPrazo("2026-03-02", 0).dias, 1); // mínimo de 1 dia
  assert.equal(calcularPrazo("2026-03-02", "abc").dias, 1);
  assert.equal(calcularPrazo("2026-03-02T10:00:00", 5).vencimento.toISOString().slice(0, 10), "2026-03-10"); // data com hora
});

test("dias úteis até o vencimento", () => {
  const venc = lerIso("2026-03-10");
  const segunda = new Date(2026, 2, 2); // 02/03/2026, hora local
  assert.equal(diasUteisAte(venc, { hoje: segunda }), 6); // 03, 04, 05, 06, 09 e 10/03
  assert.equal(diasUteisAte(venc, { hoje: new Date(2026, 2, 10) }), 0); // vence hoje
  assert.equal(diasUteisAte(lerIso("2026-03-02"), { hoje: new Date(2026, 2, 4) }), -2); // vencido há 2 dias úteis
  assert.equal(diasUteisAte(lerIso("2026-03-07"), { hoje: new Date(2026, 2, 6) }), 1); // vence no sábado: ainda falta 1
});

test("dias úteis até o vencimento pulam a suspensão de fim de ano", () => {
  // Sexta 18/12/2026 até 22/01/2027: só contam 21 e 22/01.
  assert.equal(diasUteisAte(lerIso("2027-01-22"), { hoje: new Date(2026, 11, 18) }), 2);
});

test("prazo lido no texto da intimação", () => {
  assert.equal(prazoNoTexto("Intime-se para, no prazo de 15 (quinze) dias, apresentar réplica."), 15);
  assert.equal(prazoNoTexto("Manifeste-se a parte autora no prazo de cinco dias."), 5);
  assert.equal(prazoNoTexto("Prazo comum de 10 (dez) dias."), 10);
  assert.equal(prazoNoTexto("Cumpra-se em 30 dias úteis."), 30);
  assert.equal(prazoNoTexto("PRAZO DE QUINZE DIAS"), 15);
  assert.equal(prazoNoTexto("Cite-se."), null);
  assert.equal(prazoNoTexto("prazo de 200 dias"), null); // acima de 120 é ignorado
  assert.equal(prazoNoTexto(""), null);
});

test("dataBR", () => {
  assert.equal(dataBR(lerIso("2027-01-05")), "05/01/2027");
  assert.equal(dataBR(null), "");
});

test("prazo em dias corridos: conta fim de semana e termina em dia útil", () => {
  // Segunda 02/03/2026 → publicada 03/03 → começa 04/03; 5 dias corridos → domingo 08/03 → segunda 09/03.
  const r = calcularPrazo("2026-03-02", 5, { corridos: true });
  assert.equal(iso(r.inicio), "2026-03-04");
  assert.equal(iso(r.vencimento), "2026-03-09");
  assert.equal(r.corridos, true);
  // 10 dias corridos a partir de 04/03 → sexta 13/03 (dia útil, fica).
  assert.equal(iso(calcularPrazo("2026-03-02", 10, { corridos: true }).vencimento), "2026-03-13");
});

test("dias corridos param de 20/12 a 20/01 (CPP, art. 798-A)", () => {
  // Quinta 17/12/2026 → publicada 18/12 → prazo só começa quinta 21/01/2027; 5 dias corridos → segunda 25/01.
  const r = calcularPrazo("2026-12-17", 5, { corridos: true });
  assert.equal(iso(r.inicio), "2027-01-21");
  assert.equal(iso(r.vencimento), "2027-01-25");
  assert.deepEqual(r.pulados, ["prazos suspensos de 20/12/2026 a 20/01/2027 (CPP, art. 798-A)"]);
  // Segunda 14/12/2026 → publicada 15/12 → começa 16/12; contam 16 a 19/12 (4 dias), param, voltam 21/01 → 5º dia.
  assert.equal(iso(calcularPrazo("2026-12-14", 5, { corridos: true }).vencimento), "2027-01-21");
});

test("réu preso: dias corridos não param, só o fim passa do recesso", () => {
  // Quinta 17/12/2026 → publicada 18/12 → 1º dia útil seguinte com expediente: quinta 07/01/2027 → 5 dias → 11/01.
  const r = calcularPrazo("2026-12-17", 5, { corridos: true, semSuspensao: true });
  assert.equal(iso(r.inicio), "2027-01-07");
  assert.equal(iso(r.vencimento), "2027-01-11");
  assert.deepEqual(r.pulados, ["recesso forense de 20/12/2026 a 06/01/2027"]);
  // Segunda 14/12/2026 → começa 16/12; 5 dias corridos → domingo 20/12 → recesso → 07/01/2027.
  assert.equal(iso(calcularPrazo("2026-12-14", 5, { corridos: true, semSuspensao: true }).vencimento), "2027-01-07");
});

test("lista do que foi pulado: feriados, feriados locais e suspensão", () => {
  assert.deepEqual(calcularPrazo("2026-04-02", 15).pulados, ["Sexta-feira Santa (03/04)", "Tiradentes (21/04)"]);
  assert.deepEqual(calcularPrazo("2026-03-02", 5, { extras: lerExtras("05/03/2026") }).pulados, ["feriado local ou suspensão (05/03)"]);
  assert.deepEqual(calcularPrazo("2026-12-09", 15).pulados, ["prazos suspensos de 20/12/2026 a 20/01/2027 (CPC, art. 220)"]);
  assert.deepEqual(calcularPrazo("2026-03-02", 5).pulados, []);
});

test("dia da semana e dias corridos até o vencimento", () => {
  assert.equal(diaSemana(lerIso("2027-02-02")), "ter");
  assert.equal(diaSemana(null), "");
  const hoje = new Date(2026, 2, 2); // 02/03/2026, horário local
  assert.equal(diasCorridosAte(lerIso("2026-03-09"), { hoje }), 7);
  assert.equal(diasCorridosAte(lerIso("2026-03-02"), { hoje }), 0);
  assert.equal(diasCorridosAte(lerIso("2026-02-28"), { hoje }), -2);
});
