// Caixas de diálogo do editor de Texto, como as do Word: Parágrafo, Fonte, Configurar
// Página, Marca d'água, Bordas da página, Colunas, Números de linha e Opções.
import { useState } from "react";

const FONTE_UI = "'Segoe UI', system-ui, -apple-system, sans-serif";
const GOLD = "#9a6e1e";

export const FONTES = ["Arial", "Arial Narrow", "Book Antiqua", "Calibri", "Cambria", "Century Gothic", "Courier New", "Garamond", "Georgia", "Palatino Linotype", "Segoe UI", "Tahoma", "Times New Roman", "Trebuchet MS", "Verdana"];

export const estilosDialogo = {
  fundo: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 90, display: "flex", alignItems: "center", justifyContent: "center", padding: 10 },
  caixa: { background: "#fff", border: "1px solid #b9b2a3", boxShadow: "0 10px 40px rgba(0,0,0,0.35)", width: "100%", maxHeight: "94vh", overflowY: "auto", fontFamily: FONTE_UI, fontSize: 13, color: "#222" },
  titulo: { background: "#f3efe6", padding: "8px 12px", fontWeight: 600, display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2dccd", position: "sticky", top: 0, zIndex: 1 },
  fechar: { border: 0, background: "none", fontSize: 18, cursor: "pointer", color: "#555", lineHeight: 1 },
  abas: { display: "flex", gap: 2, padding: "8px 12px 0", borderBottom: "1px solid #cfc8b8", flexWrap: "wrap" },
  aba: (on) => ({ padding: "5px 12px", border: "1px solid #cfc8b8", borderBottom: on ? "1px solid #fff" : "1px solid #cfc8b8", marginBottom: -1, background: on ? "#fff" : "#f6f4ef", fontWeight: on ? 600 : 400, cursor: "pointer", fontSize: 12.5, fontFamily: FONTE_UI, borderRadius: "3px 3px 0 0" }),
  corpo: { padding: "4px 14px 6px" },
  grupo: { marginTop: 10 },
  legenda: { color: GOLD, fontWeight: 600, fontSize: 12.5, display: "flex", alignItems: "center", gap: 8, marginBottom: 6 },
  linhaLeg: { flex: 1, height: 1, background: "#e3dccb" },
  grade: { display: "grid", gridTemplateColumns: "88px 1fr 88px 1fr", gap: "7px 10px", alignItems: "center" },
  campo: { height: 26, border: "1px solid #c9c0ad", borderRadius: 2, background: "#fff", fontSize: 13, padding: "0 6px", fontFamily: FONTE_UI, boxSizing: "border-box", width: "100%" },
  botoes: { display: "flex", justifyContent: "space-between", gap: 8, padding: "10px 14px 12px", flexWrap: "wrap", borderTop: "1px solid #eee", marginTop: 8 },
  botao: (pri) => ({ border: `1px solid ${pri ? GOLD : "#bbb"}`, background: pri ? GOLD : "#f6f6f6", color: pri ? "#fff" : "#222", padding: "5px 14px", borderRadius: 2, cursor: "pointer", fontSize: 13, fontFamily: FONTE_UI, minWidth: 76 }),
  previa: { border: "1px solid #ccc", background: "#fafafa", padding: "8px 12px", overflow: "hidden" },
  check: { display: "flex", alignItems: "center", gap: 6, margin: "4px 0" },
};
const s = estilosDialogo;

export function Dialogo({ titulo, largura = 460, fechar, abas, aba, setAba, children, ok, padrao, extra }) {
  return (
    <div style={s.fundo} onMouseDown={fechar}>
      <div style={{ ...s.caixa, maxWidth: largura }} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={titulo}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); fechar(); } if (e.key === "Enter" && e.target.tagName !== "TEXTAREA" && ok) { e.preventDefault(); e.stopPropagation(); ok(); } }}>
        <div style={s.titulo}><span>{titulo}</span><button style={s.fechar} onClick={fechar} title="Fechar">✕</button></div>
        {abas && <div style={s.abas}>{abas.map(([id, t]) => <button key={id} style={s.aba(aba === id)} onClick={() => setAba(id)}>{t}</button>)}</div>}
        <div style={s.corpo}>{children}</div>
        <div style={s.botoes}>
          <div style={{ display: "flex", gap: 8 }}>{extra}{padrao && <button style={s.botao(false)} onClick={padrao} title="Usar estes valores nos documentos novos">Definir como Padrão</button>}</div>
          <div style={{ display: "flex", gap: 8 }}>
            {ok && <button style={s.botao(true)} onClick={ok}>OK</button>}
            <button style={s.botao(false)} onClick={fechar}>{ok ? "Cancelar" : "Fechar"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Grupo({ titulo, children }) {
  return (
    <div style={s.grupo}>
      <div style={s.legenda}>{titulo}<span style={s.linhaLeg} /></div>
      {children}
    </div>
  );
}

// Campo numérico com setinhas (como os do Word) e unidade: "2,5 cm", "6 pt".
export function Numero({ valor, mudar, passo = 0.1, min = 0, max = 99, unidade, largura, desab }) {
  const [txt, setTxt] = useState(null);
  const mostra = txt ?? (valor === "" || valor === null || valor === undefined ? "" : String(Math.round(valor * 100) / 100).replace(".", ","));
  const fixar = (v) => { const n = Math.min(max, Math.max(min, Math.round(v * 100) / 100)); mudar(n); setTxt(null); };
  const ler = (t) => { const n = parseFloat(String(t).replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const seta = { display: "block", border: 0, background: "none", fontSize: 7, lineHeight: "11px", height: 11, padding: "0 4px", cursor: "pointer", color: "#555" };
  return (
    <span style={{ display: "inline-flex", alignItems: "stretch", border: "1px solid #c9c0ad", background: desab ? "#f3f3f3" : "#fff", borderRadius: 2, height: 24, width: largura || "100%", boxSizing: "border-box", opacity: desab ? 0.6 : 1 }}>
      <input value={mostra} disabled={desab} onChange={(e) => setTxt(e.target.value)} onBlur={() => { if (txt !== null) { const n = ler(txt); if (n !== null) fixar(n); else setTxt(null); } }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); fixar((ler(mostra) ?? 0) + (e.key === "ArrowUp" ? passo : -passo)); }
          if (e.key === "Enter" && txt !== null) { const n = ler(txt); if (n !== null) fixar(n); }
        }}
        style={{ border: 0, outline: "none", width: "100%", minWidth: 0, fontSize: 13, padding: "0 4px 0 6px", fontFamily: FONTE_UI, background: "transparent" }} />
      {unidade && <span style={{ alignSelf: "center", color: "#666", fontSize: 12, paddingRight: 3 }}>{unidade}</span>}
      <span style={{ borderLeft: "1px solid #e2dccd", display: "flex", flexDirection: "column" }}>
        <button type="button" disabled={desab} style={seta} onMouseDown={(e) => e.preventDefault()} onClick={() => fixar((ler(mostra) ?? 0) + passo)} tabIndex={-1}>▲</button>
        <button type="button" disabled={desab} style={seta} onMouseDown={(e) => e.preventDefault()} onClick={() => fixar((ler(mostra) ?? 0) - passo)} tabIndex={-1}>▼</button>
      </span>
    </span>
  );
}

const Sel = ({ valor, mudar, opcoes, largura }) => (
  <select value={valor} onChange={(e) => mudar(e.target.value)} style={{ ...s.campo, width: largura || "100%" }}>
    {opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
  </select>
);
const Check = ({ valor, mudar, children, desab }) => (
  <label style={{ ...s.check, opacity: desab ? 0.5 : 1 }}><input type="checkbox" checked={!!valor} disabled={desab} onChange={(e) => mudar(e.target.checked)} /> {children}</label>
);

// ---------------- Parágrafo ----------------

export const ENTRELINHAS = [["1", "Simples"], ["1.15", "1,15"], ["1.5", "1,5 linha"], ["2", "Duplo"], ["minimo", "Pelo menos"], ["exato", "Exatamente"], ["multiplo", "Múltiplos"]];

// valores: { alinhamento, esq, dir, especial ("" | "primeira" | "deslocamento"), por, antes, depois,
//   entre (uma das ENTRELINHAS), em, manterProximo, manterLinhas, quebraAntes }
export function DialogoParagrafo({ inicial, aplicar, fechar, definirPadrao, abrirTabulacao }) {
  const [v, setV] = useState(inicial);
  const [aba, setAba] = useState("recuos");
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const emUnidade = v.entre === "minimo" || v.entre === "exato" ? "pt" : v.entre === "multiplo" ? "" : null;
  // Prévia: linhas cinza antes/depois e o parágrafo em preto com recuos e espaçamento.
  const escala = 9; // px por cm na prévia
  const entre = v.entre === "multiplo" ? v.em || 1 : v.entre === "minimo" || v.entre === "exato" ? (v.em || 12) / 12 : Number(v.entre) || 1;
  const linhasPrev = (n, cor, alt) => Array.from({ length: n }, (_, i) => (
    <div key={i} style={{ height: 3, background: cor, margin: `${alt}px 0`, width: i === n - 1 ? "60%" : "100%" }} />
  ));
  return (
    <Dialogo titulo="Parágrafo" fechar={fechar} abas={[["recuos", "Recuos e espaçamento"], ["quebras", "Quebras de linha e de página"]]} aba={aba} setAba={setAba}
      ok={() => aplicar(v)} padrao={definirPadrao && (() => definirPadrao(v))}
      extra={abrirTabulacao && <button style={s.botao(false)} onClick={abrirTabulacao}>Tabulação…</button>}>
      {aba === "recuos" ? <>
        <Grupo titulo="Geral">
          <div style={s.grade}>
            <span>Alinhamento:</span>
            <Sel valor={v.alinhamento} mudar={set("alinhamento")} opcoes={[["left", "Esquerda"], ["center", "Centralizado"], ["right", "Direita"], ["justify", "Justificado"]]} />
            <span />
            <span />
          </div>
        </Grupo>
        <Grupo titulo="Recuo">
          <div style={s.grade}>
            <span>Esquerdo:</span><Numero valor={v.esq} mudar={set("esq")} unidade="cm" min={-5} max={20} />
            <span>Especial:</span><Sel valor={v.especial} mudar={set("especial")} opcoes={[["", "(nenhum)"], ["primeira", "Primeira linha"], ["deslocamento", "Deslocamento"]]} />
            <span>Direito:</span><Numero valor={v.dir} mudar={set("dir")} unidade="cm" min={-5} max={20} />
            <span>Por:</span><Numero valor={v.especial ? v.por : ""} mudar={set("por")} unidade="cm" max={20} desab={!v.especial} />
          </div>
        </Grupo>
        <Grupo titulo="Espaçamento">
          <div style={s.grade}>
            <span>Antes:</span><Numero valor={v.antes} mudar={set("antes")} unidade="pt" passo={6} max={200} />
            <span>Entre linhas:</span><Sel valor={v.entre} mudar={(x) => setV((o) => ({ ...o, entre: x, em: x === "minimo" || x === "exato" ? o.em > 4 ? o.em : 12 : x === "multiplo" ? o.em > 0 && o.em < 5 ? o.em : 3 : o.em }))} opcoes={ENTRELINHAS} />
            <span>Depois:</span><Numero valor={v.depois} mudar={set("depois")} unidade="pt" passo={6} max={200} />
            <span>Em:</span><Numero valor={emUnidade !== null ? v.em : ""} mudar={set("em")} unidade={emUnidade || ""} passo={emUnidade === "pt" ? 1 : 0.25} max={emUnidade === "pt" ? 200 : 10} desab={emUnidade === null} />
          </div>
        </Grupo>
        <Grupo titulo="Visualização">
          <div style={{ ...s.previa, textAlign: v.alinhamento }}>
            {linhasPrev(2, "#ddd", 2)}
            <div style={{ paddingLeft: Math.max(0, v.esq * escala), paddingRight: Math.max(0, v.dir * escala), marginTop: v.antes / 2, marginBottom: v.depois / 2 }}>
              {Array.from({ length: 4 }, (_, i) => {
                const recuo = v.especial === "primeira" && i === 0 ? v.por * escala : v.especial === "deslocamento" && i > 0 ? v.por * escala : 0;
                return <div key={i} style={{ height: 4, background: "#555", margin: `${Math.max(1, (entre - 1) * 4 + 1.5)}px 0`, marginLeft: recuo, width: i === 3 ? "55%" : undefined }} />;
              })}
            </div>
            {linhasPrev(2, "#ddd", 2)}
          </div>
        </Grupo>
      </> : <>
        <Grupo titulo="Paginação">
          <Check valor mudar={() => {}} desab>Controle de linhas órfãs/viúvas (sempre ligado)</Check>
          <Check valor={v.manterProximo} mudar={set("manterProximo")}>Manter com o próximo</Check>
          <Check valor={v.manterLinhas} mudar={set("manterLinhas")}>Manter linhas juntas</Check>
          <Check valor={v.quebraAntes} mudar={set("quebraAntes")}>Quebrar página antes</Check>
        </Grupo>
        <div style={{ color: "#777", fontSize: 12, marginTop: 10 }}>Valem na tela, na impressão, no PDF e no Word.</div>
      </>}
    </Dialogo>
  );
}

// ---------------- Fonte ----------------

// valores: { fonte, estilo ("normal" | "italico" | "negrito" | "negritoItalico"), tamanho, cor, sublinhado ("" | "simples" | "duplo" | "pontilhado" | "tracejado" | "ondulado"),
//   corSublinhado, tachado, tachadoDuplo, sobrescrito, subscrito, versalete, maiusculas, oculto, espacamento (pt), escala (%) }
export function DialogoFonte({ inicial, aplicar, fechar, definirPadrao }) {
  const [v, setV] = useState(inicial);
  const [aba, setAba] = useState("fonte");
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const negrito = v.estilo === "negrito" || v.estilo === "negritoItalico";
  const italico = v.estilo === "italico" || v.estilo === "negritoItalico";
  const deco = [v.sublinhado && "underline", (v.tachado || v.tachadoDuplo) && "line-through"].filter(Boolean).join(" ");
  const estiloPrevia = {
    fontFamily: `'${v.fonte}'`, fontSize: `${Math.min(28, v.tamanho || 11)}pt`, fontWeight: negrito ? "bold" : "normal", fontStyle: italico ? "italic" : "normal", color: v.cor,
    textDecorationLine: deco || "none", textDecorationStyle: v.sublinhado === "duplo" || v.tachadoDuplo ? "double" : v.sublinhado === "pontilhado" ? "dotted" : v.sublinhado === "tracejado" ? "dashed" : v.sublinhado === "ondulado" ? "wavy" : "solid",
    textDecorationColor: v.corSublinhado || undefined, fontVariant: v.versalete ? "small-caps" : "normal", textTransform: v.maiusculas ? "uppercase" : "none",
    letterSpacing: v.espacamento ? `${v.espacamento}pt` : "normal", verticalAlign: v.sobrescrito ? "super" : v.subscrito ? "sub" : "baseline",
  };
  return (
    <Dialogo titulo="Fonte" largura={500} fechar={fechar} abas={[["fonte", "Fonte"], ["avancado", "Avançado"]]} aba={aba} setAba={setAba}
      ok={() => aplicar(v)} padrao={definirPadrao && (() => definirPadrao(v))}>
      {aba === "fonte" ? <>
        <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr 0.7fr", gap: 10, marginTop: 10 }}>
          <label>Fonte:<br />
            <input list="lista-fontes" value={v.fonte} onChange={(e) => set("fonte")(e.target.value)} style={s.campo} />
            <div style={{ border: "1px solid #c9c0ad", height: 120, overflowY: "auto", marginTop: 3 }}>
              {FONTES.map((f) => <div key={f} onClick={() => set("fonte")(f)} style={{ padding: "2px 6px", cursor: "pointer", fontFamily: `'${f}'`, background: f === v.fonte ? "#f0e2c2" : "none" }}>{f}</div>)}
            </div>
          </label>
          <label>Estilo:<br />
            <div style={{ border: "1px solid #c9c0ad", height: 147, overflowY: "auto" }}>
              {[["normal", "Normal"], ["italico", "Itálico"], ["negrito", "Negrito"], ["negritoItalico", "Negrito Itálico"]].map(([k, t]) => (
                <div key={k} onClick={() => set("estilo")(k)} style={{ padding: "3px 6px", cursor: "pointer", fontWeight: /negrito/i.test(k) ? "bold" : "normal", fontStyle: /talico/.test(k) ? "italic" : "normal", background: k === v.estilo ? "#f0e2c2" : "none" }}>{t}</div>
              ))}
            </div>
          </label>
          <label>Tamanho:<br />
            <Numero valor={v.tamanho} mudar={set("tamanho")} passo={0.5} min={1} max={400} />
            <div style={{ border: "1px solid #c9c0ad", height: 117, overflowY: "auto", marginTop: 3 }}>
              {[8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36, 48, 72].map((t) => <div key={t} onClick={() => set("tamanho")(t)} style={{ padding: "1px 6px", cursor: "pointer", background: t === v.tamanho ? "#f0e2c2" : "none" }}>{String(t).replace(".", ",")}</div>)}
            </div>
          </label>
        </div>
        <datalist id="lista-fontes">{FONTES.map((f) => <option key={f} value={f} />)}</datalist>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 10 }}>
          <label>Cor da fonte:<br /><input type="color" value={v.cor || "#000000"} onChange={(e) => set("cor")(e.target.value)} style={{ ...s.campo, padding: 2 }} /></label>
          <label>Estilo de sublinhado:<br /><Sel valor={v.sublinhado} mudar={set("sublinhado")} opcoes={[["", "(nenhum)"], ["simples", "Simples"], ["duplo", "Duplo"], ["pontilhado", "Pontilhado"], ["tracejado", "Tracejado"], ["ondulado", "Ondulado"]]} /></label>
          <label>Cor do sublinhado:<br /><input type="color" value={v.corSublinhado || "#000000"} disabled={!v.sublinhado} onChange={(e) => set("corSublinhado")(e.target.value)} style={{ ...s.campo, padding: 2 }} /></label>
        </div>
        <Grupo titulo="Efeitos">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 16 }}>
            <Check valor={v.tachado} mudar={(x) => setV((o) => ({ ...o, tachado: x, tachadoDuplo: x ? false : o.tachadoDuplo }))}>Tachado</Check>
            <Check valor={v.versalete} mudar={(x) => setV((o) => ({ ...o, versalete: x, maiusculas: x ? false : o.maiusculas }))}>Versalete</Check>
            <Check valor={v.tachadoDuplo} mudar={(x) => setV((o) => ({ ...o, tachadoDuplo: x, tachado: x ? false : o.tachado }))}>Tachado duplo</Check>
            <Check valor={v.maiusculas} mudar={(x) => setV((o) => ({ ...o, maiusculas: x, versalete: x ? false : o.versalete }))}>Todas em maiúsculas</Check>
            <Check valor={v.sobrescrito} mudar={(x) => setV((o) => ({ ...o, sobrescrito: x, subscrito: x ? false : o.subscrito }))}>Sobrescrito</Check>
            <Check valor={v.subscrito} mudar={(x) => setV((o) => ({ ...o, subscrito: x, sobrescrito: x ? false : o.sobrescrito }))}>Subscrito</Check>
          </div>
        </Grupo>
      </> : <>
        <Grupo titulo="Espaçamento de caracteres">
          <div style={s.grade}>
            <span>Espaçamento:</span>
            <Sel valor={v.espacamento > 0 ? "exp" : v.espacamento < 0 ? "cond" : ""} mudar={(x) => set("espacamento")(x === "exp" ? Math.abs(v.espacamento) || 1 : x === "cond" ? -(Math.abs(v.espacamento) || 0.5) : 0)}
              opcoes={[["", "Normal"], ["exp", "Expandido"], ["cond", "Condensado"]]} />
            <span>Por:</span>
            <Numero valor={Math.abs(v.espacamento || 0)} mudar={(x) => set("espacamento")(v.espacamento < 0 ? -x : x)} unidade="pt" passo={0.1} max={20} desab={!v.espacamento} />
          </div>
        </Grupo>
        <div style={{ color: "#777", fontSize: 12, marginTop: 10 }}>Expandido afasta as letras; condensado aproxima. Vale na tela, no PDF e no Word.</div>
      </>}
      <Grupo titulo="Visualização">
        <div style={{ ...s.previa, height: 54, display: "flex", alignItems: "center", justifyContent: "center", background: "#fff" }}>
          <span style={estiloPrevia}>{v.fonte || "Fonte"}</span>
        </div>
      </Grupo>
    </Dialogo>
  );
}

// ---------------- Configurar Página ----------------

export function DialogoPagina({ inicial, aplicar, fechar, definirPadrao, abaInicial = "margens" }) {
  const [v, setV] = useState(inicial);
  const [aba, setAba] = useState(abaInicial);
  const m = v.margens;
  const setM = (k) => (x) => setV((o) => ({ ...o, margens: { ...o.margens, [k]: x } }));
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const [w, h] = { A4: [21, 29.7], Oficio: [21.6, 33], Carta: [21.59, 27.94] }[v.tam] || [21, 29.7];
  const [pw, ph] = v.orient === "paisagem" ? [h, w] : [w, h];
  const k = 70 / Math.max(pw, ph);
  return (
    <Dialogo titulo="Configurar Página" largura={480} fechar={fechar} abas={[["margens", "Margens"], ["papel", "Papel"], ["layout", "Layout"]]} aba={aba} setAba={setAba}
      ok={() => aplicar(v)} padrao={definirPadrao && (() => definirPadrao(v))}>
      {aba === "margens" && <>
        <Grupo titulo="Margens">
          <div style={s.grade}>
            <span>Superior:</span><Numero valor={m.sup} mudar={setM("sup")} unidade="cm" />
            <span>Inferior:</span><Numero valor={m.inf} mudar={setM("inf")} unidade="cm" />
            <span>Esquerda:</span><Numero valor={m.esq} mudar={setM("esq")} unidade="cm" />
            <span>Direita:</span><Numero valor={m.dir} mudar={setM("dir")} unidade="cm" />
          </div>
          <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[["ABNT (3/2/3/2)", { sup: 3, inf: 2, esq: 3, dir: 2 }], ["Normal (2,5/3)", { sup: 2.5, inf: 2.5, esq: 3, dir: 3 }], ["Estreita (1,27)", { sup: 1.27, inf: 1.27, esq: 1.27, dir: 1.27 }], ["Moderada", { sup: 2.54, inf: 2.54, esq: 1.91, dir: 1.91 }]].map(([t, mm]) => (
              <button key={t} style={{ ...s.botao(false), minWidth: 0, padding: "3px 8px", fontSize: 12 }} onClick={() => setV((o) => ({ ...o, margens: mm }))}>{t}</button>
            ))}
          </div>
        </Grupo>
        <Grupo titulo="Orientação">
          <div style={{ display: "flex", gap: 14 }}>
            {[["retrato", "Retrato", 22, 30], ["paisagem", "Paisagem", 30, 22]].map(([o, t, ww, hh]) => (
              <button key={o} onClick={() => set("orient")(o)} style={{ border: `1px solid ${v.orient === o ? GOLD : "#ccc"}`, background: v.orient === o ? "#f8efd9" : "#fff", padding: "6px 14px", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, fontFamily: FONTE_UI, fontSize: 12 }}>
                <span style={{ width: ww, height: hh, border: "1px solid #666", background: "#fff" }} />{t}
              </button>
            ))}
          </div>
        </Grupo>
      </>}
      {aba === "papel" && (
        <Grupo titulo="Tamanho do papel">
          <Sel valor={v.tam} mudar={set("tam")} opcoes={[["A4", "A4 (21 × 29,7 cm)"], ["Oficio", "Ofício (21,6 × 33 cm)"], ["Carta", "Carta (21,59 × 27,94 cm)"]]} />
        </Grupo>
      )}
      {aba === "layout" && <>
        <Grupo titulo="Cabeçalhos e rodapés">
          <Check valor={v.primeiraDiferente} mudar={set("primeiraDiferente")}>Primeira página diferente</Check>
          <div style={{ ...s.grade, marginTop: 6 }}>
            <span>Número de página:</span>
            <Sel valor={v.numPag || ""} mudar={set("numPag")} opcoes={[["", "Sem número"], ["direita", "No rodapé, à direita"], ["centro", "No rodapé, centralizado"], ["xdey", "\"Página X de Y\", centralizado"]]} />
            <span /><span />
          </div>
        </Grupo>
        <Grupo titulo="Página">
          <div style={s.grade}>
            <span>Alinhamento vertical:</span>
            <Sel valor={v.alinhaVertical || "top"} mudar={set("alinhaVertical")} opcoes={[["top", "Superior"], ["center", "Centralizado"], ["bottom", "Inferior"]]} />
            <span /><span />
          </div>
          <div style={{ color: "#777", fontSize: 12, marginTop: 4 }}>O alinhamento vertical vale no Word (útil para capas e folhas de rosto).</div>
        </Grupo>
      </>}
      <Grupo titulo="Visualização">
        <div style={{ display: "flex", justifyContent: "center", padding: 6 }}>
          <div style={{ width: pw * k, height: ph * k, border: "1px solid #888", background: "#fff", position: "relative", boxShadow: "2px 2px 4px rgba(0,0,0,0.2)" }}>
            <div style={{ position: "absolute", left: m.esq * k, right: m.dir * k, top: m.sup * k, bottom: m.inf * k, background: "repeating-linear-gradient(#bbb 0 1.5px, transparent 1.5px 4.5px)" }} />
          </div>
        </div>
      </Grupo>
    </Dialogo>
  );
}

// ---------------- Design: marca d'água e bordas da página ----------------

export function DialogoMarcaDagua({ inicial, aplicar, fechar }) {
  const [v, setV] = useState(inicial || { tipo: "texto", texto: "RASCUNHO", fonte: "Arial", cor: "#c0c0c0", layout: "diagonal", semitransparente: true });
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  return (
    <Dialogo titulo="Marca d'água impressa" largura={430} fechar={fechar} ok={() => aplicar(v.tipo === "nenhuma" ? null : v)}>
      <Grupo titulo="Tipo">
        <label style={s.check}><input type="radio" checked={v.tipo === "nenhuma"} onChange={() => set("tipo")("nenhuma")} /> Sem marca d'água</label>
        <label style={s.check}><input type="radio" checked={v.tipo === "texto"} onChange={() => set("tipo")("texto")} /> Marca d'água de texto</label>
      </Grupo>
      <div style={{ ...s.grade, gridTemplateColumns: "auto 1fr", marginTop: 8, opacity: v.tipo === "texto" ? 1 : 0.5, pointerEvents: v.tipo === "texto" ? "auto" : "none" }}>
        <span>Texto:</span>
        <span><input list="textos-marca" value={v.texto} onChange={(e) => set("texto")(e.target.value)} style={s.campo} />
          <datalist id="textos-marca">{["RASCUNHO", "CÓPIA", "CONFIDENCIAL", "MINUTA", "NÃO COPIAR", "URGENTE", "SIGILOSO"].map((t) => <option key={t} value={t} />)}</datalist></span>
        <span>Fonte:</span><Sel valor={v.fonte} mudar={set("fonte")} opcoes={FONTES.map((f) => [f, f])} />
        <span>Cor:</span><span style={{ display: "flex", gap: 10, alignItems: "center" }}><input type="color" value={v.cor} onChange={(e) => set("cor")(e.target.value)} style={{ ...s.campo, width: 60, padding: 2 }} /><Check valor={v.semitransparente} mudar={set("semitransparente")}>Semitransparente</Check></span>
        <span>Layout:</span><span style={{ display: "flex", gap: 14 }}>
          <label style={s.check}><input type="radio" checked={v.layout === "diagonal"} onChange={() => set("layout")("diagonal")} /> Diagonal</label>
          <label style={s.check}><input type="radio" checked={v.layout === "horizontal"} onChange={() => set("layout")("horizontal")} /> Horizontal</label>
        </span>
      </div>
    </Dialogo>
  );
}

export function DialogoBordasPagina({ inicial, aplicar, fechar }) {
  const [v, setV] = useState(inicial || { estilo: "solid", cor: "#000000", largura: 1, distancia: 24 });
  const [sem, setSem] = useState(!inicial);
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  return (
    <Dialogo titulo="Bordas da página" largura={420} fechar={fechar} ok={() => aplicar(sem ? null : v)}>
      <Grupo titulo="Configuração">
        <label style={s.check}><input type="radio" checked={sem} onChange={() => setSem(true)} /> Nenhuma</label>
        <label style={s.check}><input type="radio" checked={!sem} onChange={() => setSem(false)} /> Caixa</label>
      </Grupo>
      <div style={{ ...s.grade, gridTemplateColumns: "auto 1fr", marginTop: 8, opacity: sem ? 0.5 : 1, pointerEvents: sem ? "none" : "auto" }}>
        <span>Estilo:</span><Sel valor={v.estilo} mudar={set("estilo")} opcoes={[["solid", "Simples"], ["double", "Dupla"], ["dashed", "Tracejada"], ["dotted", "Pontilhada"]]} />
        <span>Cor:</span><input type="color" value={v.cor} onChange={(e) => set("cor")(e.target.value)} style={{ ...s.campo, width: 60, padding: 2 }} />
        <span>Largura:</span><Sel valor={String(v.largura)} mudar={(x) => set("largura")(Number(x))} opcoes={[["0.5", "½ pt"], ["1", "1 pt"], ["1.5", "1 ½ pt"], ["2.25", "2 ¼ pt"], ["3", "3 pt"], ["4.5", "4 ½ pt"]]} />
        <span>Distância da borda do papel:</span><Numero valor={v.distancia} mudar={set("distancia")} unidade="pt" passo={1} max={31} />
      </div>
      <Grupo titulo="Visualização">
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div style={{ width: 70, height: 96, background: "#fff", border: "1px solid #888", position: "relative" }}>
            {!sem && <div style={{ position: "absolute", inset: Math.max(2, v.distancia / 4), border: `${Math.max(1, v.largura)}px ${v.estilo} ${v.cor}`, ...(v.estilo === "double" ? { borderWidth: 3 } : {}) }} />}
          </div>
        </div>
      </Grupo>
    </Dialogo>
  );
}

// ---------------- Layout: colunas e números de linha ----------------

export function DialogoColunas({ inicial, aplicar, fechar }) {
  const [v, setV] = useState(inicial || { n: 1, espaco: 1.25, linha: false });
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  return (
    <Dialogo titulo="Colunas" largura={400} fechar={fechar} ok={() => aplicar(v.n > 1 ? v : null)}>
      <Grupo titulo="Predefinições">
        <div style={{ display: "flex", gap: 10 }}>
          {[1, 2, 3].map((n) => (
            <button key={n} onClick={() => set("n")(n)} style={{ border: `1px solid ${v.n === n ? GOLD : "#ccc"}`, background: v.n === n ? "#f8efd9" : "#fff", padding: 6, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, fontSize: 12, fontFamily: FONTE_UI }}>
              <span style={{ display: "flex", gap: 3, width: 40, height: 46, border: "1px solid #888", padding: 4, boxSizing: "border-box", background: "#fff" }}>
                {Array.from({ length: n }, (_, i) => <span key={i} style={{ flex: 1, background: "repeating-linear-gradient(#999 0 1.5px, transparent 1.5px 4px)" }} />)}
              </span>
              {["Uma", "Duas", "Três"][n - 1]}
            </button>
          ))}
        </div>
      </Grupo>
      <div style={{ ...s.grade, gridTemplateColumns: "auto 1fr", marginTop: 10 }}>
        <span>Número de colunas:</span><Numero valor={v.n} mudar={(x) => set("n")(Math.round(x))} passo={1} min={1} max={4} />
        <span>Espaçamento entre elas:</span><Numero valor={v.espaco} mudar={set("espaco")} unidade="cm" passo={0.25} max={5} desab={v.n < 2} />
      </div>
      <Check valor={v.linha} mudar={set("linha")} desab={v.n < 2}>Linha entre colunas</Check>
      <div style={{ color: "#777", fontSize: 12, marginTop: 8 }}>Vale para o documento inteiro: na tela (Layout de Impressão, no Chrome ou no Edge), no PDF e no Word.</div>
    </Dialogo>
  );
}

export function DialogoNumerosLinha({ inicial, aplicar, fechar }) {
  const [v, setV] = useState(inicial || { cada: 1, reinicia: "pagina" });
  const [ativo, setAtivo] = useState(!!inicial);
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  return (
    <Dialogo titulo="Números de linha" largura={400} fechar={fechar} ok={() => aplicar(ativo ? v : null)}>
      <Check valor={ativo} mudar={setAtivo}>Adicionar números de linha</Check>
      <div style={{ ...s.grade, gridTemplateColumns: "auto 1fr", marginTop: 8, opacity: ativo ? 1 : 0.5, pointerEvents: ativo ? "auto" : "none" }}>
        <span>Intervalo de contagem:</span><Numero valor={v.cada} mudar={(x) => set("cada")(Math.max(1, Math.round(x)))} passo={1} min={1} max={100} />
        <span>Numeração:</span>
        <Sel valor={v.reinicia} mudar={set("reinicia")} opcoes={[["pagina", "Reiniciar cada página"], ["continua", "Contínua"]]} />
      </div>
      <div style={{ color: "#777", fontSize: 12, marginTop: 8 }}>Os números aparecem na margem esquerda, na tela, no PDF e no Word. Linhas de tabelas não são contadas, como no Word.</div>
    </Dialogo>
  );
}

// ---------------- Opções ----------------

export function DialogoOpcoes({ inicial, aplicar, fechar }) {
  const [v, setV] = useState(inicial);
  const [aba, setAba] = useState("geral");
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const setP = (k) => (x) => setV((o) => ({ ...o, padrao: { ...o.padrao, [k]: x } }));
  const p = v.padrao;
  return (
    <Dialogo titulo="Opções do editor de Texto" largura={500} fechar={fechar} abas={[["geral", "Geral"], ["novos", "Documentos novos"], ["revisao", "Revisão de texto"], ["exibir", "Exibir"]]} aba={aba} setAba={setAba} ok={() => aplicar(v)}>
      {aba === "geral" && <Grupo titulo="Personalizar">
        <div style={{ ...s.grade, gridTemplateColumns: "auto 1fr" }}>
          <span>Nome de usuário:</span><input value={v.autor} onChange={(e) => set("autor")(e.target.value)} style={s.campo} placeholder="Aparece nos comentários e nas alterações" />
          <span>Abrir com zoom de:</span><Numero valor={v.zoom} mudar={(x) => set("zoom")(Math.round(x / 10) * 10)} unidade="%" passo={10} min={50} max={200} />
        </div>
        <Check valor={v.fundoEscuro} mudar={set("fundoEscuro")}>Fundo escuro em volta da página</Check>
      </Grupo>}
      {aba === "novos" && <>
        <Grupo titulo="Fonte e parágrafo">
          <div style={s.grade}>
            <span>Fonte:</span><Sel valor={p.fonte} mudar={setP("fonte")} opcoes={FONTES.map((f) => [f, f])} />
            <span>Tamanho:</span><Numero valor={p.tamanho} mudar={setP("tamanho")} unidade="pt" passo={0.5} min={6} max={72} />
            <span>Entrelinhas:</span><Sel valor={String(p.entrelinhas)} mudar={(x) => setP("entrelinhas")(Number(x))} opcoes={[["1", "1,0"], ["1.15", "1,15"], ["1.5", "1,5"], ["2", "2,0"]]} />
            <span>Alinhamento:</span><Sel valor={p.alinhamento} mudar={setP("alinhamento")} opcoes={[["left", "Esquerda"], ["justify", "Justificado"]]} />
            <span>Recuo 1ª linha:</span><Numero valor={p.recuo} mudar={setP("recuo")} unidade="cm" passo={0.25} max={10} />
            <span>Espaço depois:</span><Numero valor={p.depois} mudar={setP("depois")} unidade="pt" passo={6} max={72} />
          </div>
        </Grupo>
        <Grupo titulo="Página">
          <div style={s.grade}>
            <span>Papel:</span><Sel valor={p.tam} mudar={setP("tam")} opcoes={[["A4", "A4"], ["Oficio", "Ofício"], ["Carta", "Carta"]]} />
            <span /><span />
            <span>Superior:</span><Numero valor={p.margens.sup} mudar={(x) => setP("margens")({ ...p.margens, sup: x })} unidade="cm" />
            <span>Inferior:</span><Numero valor={p.margens.inf} mudar={(x) => setP("margens")({ ...p.margens, inf: x })} unidade="cm" />
            <span>Esquerda:</span><Numero valor={p.margens.esq} mudar={(x) => setP("margens")({ ...p.margens, esq: x })} unidade="cm" />
            <span>Direita:</span><Numero valor={p.margens.dir} mudar={(x) => setP("margens")({ ...p.margens, dir: x })} unidade="cm" />
          </div>
        </Grupo>
        <div style={{ color: "#777", fontSize: 12, marginTop: 8 }}>Valem para os documentos criados daqui em diante. Ficam guardadas só neste navegador (não vão para o servidor).</div>
      </>}
      {aba === "revisao" && <Grupo titulo="Ao digitar">
        <Check valor={v.ortografia} mudar={set("ortografia")}>Verificar ortografia ao digitar (sublinhado vermelho do navegador)</Check>
        <Check valor={v.autoCorrecao} mudar={set("autoCorrecao")}>Correção automática: aspas curvas (“ ”), travessão (--), reticências (...), 1ª letra da frase maiúscula</Check>
        <Check valor={v.hifenizar} mudar={set("hifenizar")}>Hifenização automática nos documentos novos</Check>
      </Grupo>}
      {aba === "exibir" && <Grupo titulo="Mostrar">
        <Check valor={v.regua} mudar={set("regua")}>Régua</Check>
        <Check valor={v.paginasSeparadas} mudar={set("paginasSeparadas")}>Páginas separadas (Layout de Impressão)</Check>
        <Check valor={v.grade} mudar={set("grade")}>Linhas de grade das tabelas</Check>
      </Grupo>}
    </Dialogo>
  );
}
