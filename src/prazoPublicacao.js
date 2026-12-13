import { calcularPrazo, ehPenal, faltaPara, lerPrazoDoTexto } from "./prazos.js";
import { pecaPorId } from "./pecas.js";

// Prazo de uma publicação: o escolhido, o que aparece no texto, ou o padrão.
// Contagem: a escolhida; sem escolha, dias corridos quando a publicação é de matéria penal
// (CPP, art. 798) e dias úteis nos demais casos (CPC, art. 219).
export function prazoDaPublicacao(p, { prazos = {}, prazoPadrao = 5, extras = new Set() } = {}) {
  if (p.cancelada) return { dias: 0, origem: "cancelada" };
  const e = prazos[p.id] || {};
  const lido = lerPrazoDoTexto(p.texto);
  const doTexto = lido?.dias ?? null;
  const original = doTexto ?? prazoPadrao; // o que valeria sem a escolha manual
  const dias = e.dias ?? original;
  const origem = e.dias != null ? "escolhido" : doTexto ? "texto" : "padrao";
  const penal = ehPenal(p);
  const corridos = typeof e.corridos === "boolean" ? e.corridos : penal;
  const base = {
    diasBase: dias, origem, original, origemOriginal: doTexto ? "lido no texto" : "padrão", peca: pecaPorId(e.peca),
    penal, corridosAuto: typeof e.corridos !== "boolean" && penal,
    lido, // { dias, horas, trecho, outros } ou null
  };
  if (!dias) return { dias: 0, ...base };
  const r = calcularPrazo(p.data, dias, { extras, emDobro: !!e.dobro, corridos, semSuspensao: corridos && !!e.semSuspensao });
  return r ? { ...r, ...base, falta: faltaPara(r, extras) } : { dias: 0, ...base };
}
