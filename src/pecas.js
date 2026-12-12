// Prazos das principais peças, para escolher na calculadora e em cada publicação.
// CPC e Juizado Cível: dias úteis (CPC, art. 219; Lei 9.099/1995, art. 12-A).
// CPP e Juizado Criminal: dias corridos (CPP, art. 798), suspensos de 20/12 a 20/01 (CPP,
// art. 798-A), salvo réu preso, Lei Maria da Penha e medidas urgentes.
// Conferido em dez/2026. É um atalho: confira o prazo do caso concreto.

const civel = (id, nome, dias, artigo, obs) => ({ id, grupo: "CPC (dias úteis)", nome, dias, corridos: false, artigo, obs });
const jec = (id, nome, dias, artigo) => ({ id, grupo: "Juizado Especial Cível (dias úteis)", nome, dias, corridos: false, artigo });
const penal = (id, nome, dias, artigo, obs) => ({ id, grupo: "CPP (dias corridos)", nome, dias, corridos: true, artigo, obs });
const jecrim = (id, nome, dias, artigo) => ({ id, grupo: "Juizado Especial Criminal (dias corridos)", nome, dias, corridos: true, artigo });

export const PECAS = [
  civel("cpc-contestacao", "Contestação", 15, "CPC, art. 335"),
  civel("cpc-replica", "Réplica", 15, "CPC, arts. 350 e 351"),
  civel("cpc-manifestacao", "Manifestação (sem prazo)", 5, "CPC, art. 218, § 3º", "quando o juiz não fixa prazo"),
  civel("cpc-embargos-declaracao", "Embargos de declaração", 5, "CPC, art. 1.023"),
  civel("cpc-apelacao", "Apelação", 15, "CPC, arts. 1.003, § 5º, e 1.009"),
  civel("cpc-contrarrazoes", "Contrarrazões de recurso", 15, "CPC, arts. 1.010, § 1º, 1.019, II, e 1.030"),
  civel("cpc-agravo-instrumento", "Agravo de instrumento", 15, "CPC, arts. 1.003, § 5º, e 1.015"),
  civel("cpc-agravo-interno", "Agravo interno", 15, "CPC, arts. 1.003, § 5º, e 1.021"),
  civel("cpc-resp", "Recurso especial", 15, "CPC, arts. 1.003, § 5º, e 1.029"),
  civel("cpc-re", "Recurso extraordinário", 15, "CPC, arts. 1.003, § 5º, e 1.029"),
  civel("cpc-agravo-resp", "Agravo em REsp/RE", 15, "CPC, arts. 1.003, § 5º, e 1.042"),
  civel("cpc-embargos-divergencia", "Embargos de divergência", 15, "CPC, arts. 1.003, § 5º, e 1.043"),
  civel("cpc-recurso-ordinario", "Recurso ordinário", 15, "CPC, arts. 1.003, § 5º, e 1.027"),
  civel("cpc-embargos-monitorios", "Embargos à ação monitória", 15, "CPC, arts. 701 e 702"),
  civel("cpc-pagamento", "Pagamento voluntário", 15, "CPC, art. 523", "cumprimento de sentença"),
  civel("cpc-impugnacao", "Impugnação (cumprimento)", 15, "CPC, art. 525", "começa depois dos 15 dias para pagar (art. 523)"),
  civel("cpc-embargos-execucao", "Embargos à execução", 15, "CPC, art. 915"),
  jec("jec-recurso-inominado", "Recurso inominado", 10, "Lei 9.099/1995, art. 42"),
  jec("jec-contrarrazoes", "Contrarrazões (inominado)", 10, "Lei 9.099/1995, art. 42, § 2º"),
  jec("jec-embargos-declaracao", "Embargos de declaração", 5, "Lei 9.099/1995, art. 49"),
  penal("cpp-resposta-acusacao", "Resposta à acusação", 10, "CPP, arts. 396 e 396-A"),
  penal("cpp-defesa-previa-drogas", "Defesa prévia (Drogas)", 10, "Lei 11.343/2006, art. 55"),
  penal("cpp-memoriais", "Alegações finais", 5, "CPP, art. 403, § 3º", "por memoriais"),
  penal("cpp-embargos-declaracao", "Embargos de declaração", 2, "CPP, arts. 382 e 619"),
  penal("cpp-apelacao", "Apelação (interposição)", 5, "CPP, art. 593"),
  penal("cpp-razoes-apelacao", "Razões de apelação", 8, "CPP, art. 600", "vale também para as contrarrazões"),
  penal("cpp-rese", "RESE (interposição)", 5, "CPP, art. 586"),
  penal("cpp-razoes-rese", "Razões do RESE", 2, "CPP, art. 588", "vale também para as contrarrazões"),
  penal("cpp-embargos-infringentes", "Embargos infringentes", 10, "CPP, art. 609, parágrafo único", "e de nulidade"),
  penal("cpp-agravo-execucao", "Agravo em execução", 5, "LEP, art. 197; Súmula 700 do STF"),
  penal("cpp-resp-re", "REsp ou RE penal", 15, "CPC, art. 1.003, § 5º, contado em dias corridos (CPP, art. 798)"),
  penal("cpp-agravo-resp", "Agravo em REsp/RE penal", 15, "CPC, art. 1.042, contado em dias corridos (CPP, art. 798)"),
  penal("cpp-agravo-regimental", "Agravo regimental", 5, "Lei 8.038/1990, art. 39; RISTJ, art. 258", "STJ e STF, matéria penal"),
  jecrim("jecrim-apelacao", "Apelação (com razões)", 10, "Lei 9.099/1995, art. 82, § 1º"),
  jecrim("jecrim-embargos-declaracao", "Embargos de declaração", 5, "Lei 9.099/1995, art. 83, § 1º"),
];

export const pecaPorId = (id) => PECAS.find((p) => p.id === id) || null;
export const GRUPOS = [...new Set(PECAS.map((p) => p.grupo))];
