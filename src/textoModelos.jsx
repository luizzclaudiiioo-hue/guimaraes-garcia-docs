// Modelos de peças com campos e banco de trechos (jurisprudência, leis e teses) do editor
// de Texto. Tudo fica guardado só no navegador de quem usa (localStorage): nada vai para o
// servidor. Para levar para outro computador, use Exportar e Importar (arquivo .json).
//
// Campos: qualquer texto entre « e », como «nome do cliente». Ao criar um documento a partir
// do modelo, o editor pergunta o valor de cada campo uma vez e preenche todas as ocorrências
// (no texto, no cabeçalho e no rodapé). Campo deixado em branco continua «assim», para
// preencher depois em Inserir › Preencher Campos.
import { useMemo, useRef, useState } from "react";
import { Dialogo, Grupo, estilosDialogo as s } from "./textoDialogos.jsx";

const GOLD = "#9a6e1e";
export const CHAVE_MODELOS = "editorTexto.modelos";
export const CHAVE_TRECHOS = "editorTexto.trechos";

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const semAcento = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ----- campos «…» -----

const RE_CAMPO = /«([^«»<>\n]{1,80})»/g;

// Nomes dos campos, na ordem em que aparecem, sem repetir (ignora maiúsculas e espaços nas pontas).
export function camposDe(...htmls) {
  const vistos = new Map();
  for (const h of htmls) {
    if (!h) continue;
    const texto = new DOMParser().parseFromString(h, "text/html").body.textContent;
    for (const m of texto.matchAll(RE_CAMPO)) {
      const nome = m[1].trim();
      const k = semAcento(nome);
      if (nome && !vistos.has(k)) vistos.set(k, nome);
    }
  }
  return [...vistos.values()];
}

const valorDe = (valores, nome) => {
  const k = semAcento(nome.trim());
  const achado = Object.entries(valores).find(([n]) => semAcento(n.trim()) === k);
  return achado && String(achado[1]).trim() ? String(achado[1]).trim() : null;
};

// Troca os campos de um HTML pelos valores (só os preenchidos). Só mexe no texto, nunca nas tags.
export function preencherHtml(html, valores) {
  if (!html) return html;
  return html.replace(/(<[^>]*>)|([^<]+)/g, (tudo, tag, txt) => tag || txt.replace(RE_CAMPO, (m, nome) => {
    const v = valorDe(valores, nome);
    return v === null ? m : esc(v);
  }));
}

// O mesmo, direto no texto do editor aberto. Devolve quantas trocas fez.
export function preencherNoDom(raiz, valores) {
  const nos = [];
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) if (w.currentNode.nodeValue.includes("«")) nos.push(w.currentNode);
  let n = 0;
  for (const no of nos) {
    const novo = no.nodeValue.replace(RE_CAMPO, (m, nome) => { const v = valorDe(valores, nome); if (v === null) return m; n++; return v; });
    if (novo !== no.nodeValue) no.nodeValue = novo;
  }
  return n;
}

// ----- guardar no navegador -----

function ler(chave) {
  try { const v = JSON.parse(localStorage.getItem(chave)); return Array.isArray(v) ? v : null; } catch { return null; }
}
function gravar(chave, lista) {
  try { localStorage.setItem(chave, JSON.stringify(lista)); return true; } catch { return false; }
}
export const lerModelos = () => ler(CHAVE_MODELOS) ?? MODELOS_INICIAIS;
export const lerTrechos = () => ler(CHAVE_TRECHOS) ?? TRECHOS_INICIAIS;
export const gravarModelos = (l) => gravar(CHAVE_MODELOS, l);
export const gravarTrechos = (l) => gravar(CHAVE_TRECHOS, l);

// Partes do documento que vão para o modelo (sem nome, comentários, revisões nem vínculo com arquivo).
export const PARTES_MODELO = ["html", "cabecalho", "rodape", "numPag", "primeiraDiferente", "cabecalho1", "rodape1", "pagina", "estilos", "marcaDagua", "bordaPagina", "corPagina", "hifenizar", "numLinhas", "notas"];

function baixarJson(nome, dados) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 1)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Lê um .json exportado antes e junta à lista (o que tem o mesmo nome é substituído).
function importarJson(tipo, lista, sanitizar, pronto) {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".json,application/json";
  inp.onchange = async () => {
    try {
      const dados = JSON.parse(await inp.files[0].text());
      const itens = (Array.isArray(dados) ? dados : dados?.[tipo]) || [];
      const chaveNome = tipo === "modelos" ? "nome" : "titulo";
      const limpos = itens.filter((x) => x && typeof x[chaveNome] === "string").map((x) => {
        const y = { ...x, id: novoId() };
        if (tipo === "modelos") { y.doc = { ...(x.doc || {}) }; for (const k of ["html", "cabecalho", "rodape", "cabecalho1", "rodape1"]) if (typeof y.doc[k] === "string") y.doc[k] = sanitizar(y.doc[k]); }
        else y.html = sanitizar(String(x.html || ""));
        return y;
      });
      const nomes = new Set(limpos.map((x) => semAcento(x[chaveNome])));
      pronto([...limpos, ...lista.filter((x) => !nomes.has(semAcento(x[chaveNome])))], limpos.length);
    } catch { pronto(null, 0); }
  };
  inp.click();
}

// ----- pedaços de tela -----

const sLista = { border: "1px solid #c9c0ad", height: 300, overflowY: "auto", background: "#fff" };
const sItem = (on) => ({ display: "block", width: "100%", textAlign: "left", border: 0, borderBottom: "1px solid #f0ebe0", background: on ? "#f6e7c4" : "#fff", padding: "6px 8px", cursor: "pointer", fontFamily: "inherit", fontSize: 13 });
const sCat = { fontSize: 11, color: "#7a6a4a" };
const sDica = { fontSize: 12, color: "#666", margin: "6px 0" };
const sPrevia = { ...s.previa, height: 170, overflowY: "auto", fontSize: 12, fontFamily: "'Arial Narrow', Arial, sans-serif", lineHeight: 1.35 };

function Busca({ valor, mudar, placeholder }) {
  return <input autoFocus value={valor} onChange={(e) => mudar(e.target.value)} placeholder={placeholder} style={{ ...s.campo, marginBottom: 6 }} />;
}

function CamposForm({ campos, valores, setValores }) {
  if (!campos.length) return <p style={sDica}>Este modelo não tem campos «…»: o documento é criado do jeito que está.</p>;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(110px, 40%) 1fr", gap: "6px 10px", alignItems: "center" }}>
      {campos.map((c, i) => (
        <label key={c} style={{ display: "contents" }}>
          <span style={{ fontSize: 12.5 }}>{c}</span>
          <input autoFocus={i === 0} value={valores[c] || ""} onChange={(e) => setValores({ ...valores, [c]: e.target.value })} style={s.campo} />
        </label>
      ))}
    </div>
  );
}

// ----- Arquivo › Novo de Modelo -----

export function DialogoModelos({ modelos, setModelos, criar, fechar, sanitizar, avisar }) {
  const [busca, setBusca] = useState("");
  const [selId, setSelId] = useState(modelos[0]?.id || null);
  const [valores, setValores] = useState({});
  const [nome, setNome] = useState("");
  const filtrados = modelos.filter((m) => semAcento(m.nome + " " + (m.categoria || "")).includes(semAcento(busca)));
  const sel = modelos.find((m) => m.id === selId);
  const campos = useMemo(() => (sel ? camposDe(sel.doc?.cabecalho1, sel.doc?.cabecalho, sel.doc?.html, sel.doc?.rodape, sel.doc?.rodape1) : []), [sel]);
  const escolher = (m) => { setSelId(m.id); setValores({}); setNome(""); };
  const ok = () => { if (sel) criar(sel, valores, nome.trim() || sel.nome); };
  const excluir = () => {
    if (!sel || !confirm(`Excluir o modelo "${sel.nome}"?`)) return;
    const resto = modelos.filter((m) => m.id !== sel.id);
    setModelos(resto); setSelId(resto[0]?.id || null);
  };
  const grupos = [...new Set(filtrados.map((m) => m.categoria || "Sem categoria"))];
  return (
    <Dialogo titulo="Novo documento a partir de um modelo" largura={820} fechar={fechar} ok={sel ? ok : null}
      extra={<>
        <button style={s.botao(false)} onClick={excluir} disabled={!sel}>Excluir modelo</button>
        <button style={s.botao(false)} onClick={() => baixarJson("modelos-de-pecas.json", { modelos })} title="Baixa um arquivo com todos os modelos, para guardar ou levar a outro computador">Exportar</button>
        <button style={s.botao(false)} onClick={() => importarJson("modelos", modelos, sanitizar, (l, n) => { if (!l) return avisar("Não consegui ler esse arquivo de modelos."); setModelos(l); avisar(`${n} modelo(s) importado(s).`); })}>Importar</button>
      </>}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(200px, 34%) 1fr", gap: 14, marginTop: 10 }}>
        <div>
          <Busca valor={busca} mudar={setBusca} placeholder="Procurar modelo" />
          <div style={sLista}>
            {grupos.map((g) => (
              <div key={g}>
                <div style={{ ...sCat, padding: "6px 8px 2px", fontWeight: 600, background: "#faf7f0" }}>{g}</div>
                {filtrados.filter((m) => (m.categoria || "Sem categoria") === g).map((m) => (
                  <button key={m.id} style={sItem(m.id === selId)} onClick={() => escolher(m)} onDoubleClick={() => { escolher(m); }}>{m.nome}</button>
                ))}
              </div>
            ))}
            {!filtrados.length && <p style={{ ...sDica, padding: 8 }}>Nenhum modelo encontrado.</p>}
          </div>
          <p style={sDica}>Para criar um modelo, abra a peça e use <b>Arquivo › Salvar como Modelo</b>.</p>
        </div>
        <div>
          {sel ? <>
            <Grupo titulo="Prévia">
              <div style={sPrevia} dangerouslySetInnerHTML={{ __html: destacarCampos(sel.doc?.html || "") }} />
            </Grupo>
            <Grupo titulo={`Preencha os campos (${campos.length})`}>
              <div style={{ maxHeight: 220, overflowY: "auto", paddingRight: 4 }}>
                <CamposForm campos={campos} valores={valores} setValores={setValores} />
              </div>
              <p style={sDica}>O que ficar em branco continua «assim» no documento, para preencher depois.</p>
            </Grupo>
            <Grupo titulo="Nome do documento">
              <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder={sel.nome} style={s.campo} />
            </Grupo>
          </> : <p style={sDica}>Escolha um modelo na lista.</p>}
        </div>
      </div>
    </Dialogo>
  );
}

// Mostra os campos em destaque na prévia.
function destacarCampos(html) {
  return html.replace(/(<[^>]*>)|([^<]+)/g, (t, tag, txt) => tag || txt.replace(/«([^«»\n]{1,80})»/g, `<mark style="background:#f6e7c4;color:${GOLD};padding:0 2px">«$1»</mark>`));
}

// ----- Arquivo › Salvar como Modelo -----

export function DialogoSalvarModelo({ doc, modelos, salvar, fechar }) {
  const categorias = [...new Set(["Petições", "Procurações e declarações", "Contratos", "Recursos", ...modelos.map((m) => m.categoria).filter(Boolean)])];
  const [nome, setNome] = useState(doc.nome && !/sem título/i.test(doc.nome) ? doc.nome : "");
  const [categoria, setCategoria] = useState(categorias[0]);
  const campos = camposDe(doc.cabecalho1, doc.cabecalho, doc.html, doc.rodape, doc.rodape1);
  const existe = modelos.find((m) => semAcento(m.nome) === semAcento(nome.trim()));
  const ok = () => { if (nome.trim()) salvar({ nome: nome.trim(), categoria: categoria.trim() || "Sem categoria" }, existe); };
  return (
    <Dialogo titulo="Salvar como modelo" largura={520} fechar={fechar} ok={ok}>
      <Grupo titulo="Modelo">
        <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: "7px 10px", alignItems: "center" }}>
          <span>Nome:</span><input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Petição inicial de cobrança" style={s.campo} />
          <span>Categoria:</span>
          <span><input list="categorias-modelo" value={categoria} onChange={(e) => setCategoria(e.target.value)} style={s.campo} />
            <datalist id="categorias-modelo">{categorias.map((c) => <option key={c} value={c} />)}</datalist></span>
        </div>
        {existe && <p style={{ ...sDica, color: "#9a3a1e" }}>Já existe um modelo com esse nome: ele será substituído.</p>}
      </Grupo>
      <Grupo titulo={`Campos encontrados (${campos.length})`}>
        {campos.length
          ? <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{campos.map((c) => <span key={c} style={{ background: "#f6e7c4", color: GOLD, padding: "1px 6px", borderRadius: 3, fontSize: 12 }}>«{c}»</span>)}</div>
          : <p style={sDica}>Nenhum campo ainda.</p>}
        <p style={sDica}>Campo é o que muda de um caso para outro. Escreva entre « e », como <b>«nome do cliente»</b>, ou use <b>Inserir › Campo</b>. O mesmo campo pode aparecer várias vezes: ele é perguntado uma vez só.</p>
        <p style={sDica}>O modelo leva o texto, o cabeçalho, o rodapé, a página e os estilos. Fica guardado só neste navegador.</p>
      </Grupo>
    </Dialogo>
  );
}

// ----- Inserir › Campo -----

const CAMPOS_COMUNS = ["nome do cliente", "nacionalidade", "estado civil", "profissão", "CPF", "RG", "endereço do cliente", "parte contrária", "CNPJ da parte contrária", "nº do processo", "vara", "comarca", "valor da causa", "cidade", "data", "nome do advogado", "nº OAB", "UF"];

export function DialogoCampo({ usados, inserir, fechar }) {
  const [nome, setNome] = useState("");
  const sugestoes = [...new Set([...usados, ...CAMPOS_COMUNS])];
  const ok = () => { if (nome.trim()) inserir(nome.trim()); };
  return (
    <Dialogo titulo="Inserir campo" largura={440} fechar={fechar} ok={ok}>
      <Grupo titulo="Nome do campo">
        <input autoFocus list="campos-comuns" value={nome} onChange={(e) => setNome(e.target.value.replace(/[«»<>]/g, ""))} placeholder="Ex.: nome do cliente" style={s.campo} />
        <datalist id="campos-comuns">{sugestoes.map((c) => <option key={c} value={c} />)}</datalist>
        <p style={sDica}>Entra no texto como «{nome.trim() || "nome do campo"}». Use o mesmo nome sempre que for o mesmo dado.</p>
        {usados.length > 0 && <>
          <div style={{ ...sCat, marginTop: 6 }}>Já usados neste documento (clique para repetir):</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
            {usados.map((c) => <button key={c} onClick={() => inserir(c)} style={{ border: `1px solid ${GOLD}`, background: "#f6e7c4", color: GOLD, padding: "1px 6px", borderRadius: 3, fontSize: 12, cursor: "pointer" }}>«{c}»</button>)}
          </div>
        </>}
      </Grupo>
    </Dialogo>
  );
}

// ----- Inserir › Preencher Campos (no documento aberto) -----

export function DialogoPreencher({ campos, aplicar, fechar }) {
  const [valores, setValores] = useState({});
  return (
    <Dialogo titulo="Preencher campos" largura={520} fechar={fechar} ok={campos.length ? () => aplicar(valores) : null}>
      <Grupo titulo={campos.length ? `Campos deste documento (${campos.length})` : "Campos"}>
        {campos.length
          ? <div style={{ maxHeight: 360, overflowY: "auto", paddingRight: 4 }}><CamposForm campos={campos} valores={valores} setValores={setValores} /></div>
          : <p style={sDica}>Não há campos «…» para preencher neste documento.</p>}
        {campos.length > 0 && <p style={sDica}>Troca todas as ocorrências no texto, no cabeçalho e no rodapé. O que ficar em branco continua como está.</p>}
      </Grupo>
    </Dialogo>
  );
}

// ----- Inserir › Trechos -----

export const CATEGORIAS_TRECHO = ["Jurisprudência", "Legislação", "Doutrina", "Teses e pedidos", "Outros"];

// HTML que vai para o documento: citação recuada (estilo Citação) com a fonte no fim, ou parágrafos normais.
export function htmlDoTrecho(t) {
  const corpo = /^\s*<(p|div|ul|ol|table|h[1-6])[\s>]/i.test(t.html) ? t.html : `<p>${t.html}</p>`;
  const fonte = t.fonte?.trim() ? `<p>(${esc(t.fonte.trim())})</p>` : "";
  return t.citacao ? `<blockquote>${corpo}${fonte}</blockquote>` : `${corpo}${fonte}`;
}

export function DialogoTrechos({ trechos, setTrechos, inserir, fechar, sanitizar, avisar, editar }) {
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("");
  const [selId, setSelId] = useState(null);
  const termos = semAcento(busca).split(/\s+/).filter(Boolean);
  const filtrados = trechos.filter((t) => (!cat || t.categoria === cat) && termos.every((p) => semAcento(`${t.titulo} ${t.fonte || ""} ${t.categoria} ${(t.html || "").replace(/<[^>]+>/g, " ")}`).includes(p)));
  const sel = trechos.find((t) => t.id === selId) || filtrados[0];
  const excluir = () => {
    if (!sel || !confirm(`Excluir o trecho "${sel.titulo}"?`)) return;
    setTrechos(trechos.filter((t) => t.id !== sel.id)); setSelId(null);
  };
  return (
    <Dialogo titulo="Banco de trechos" largura={860} fechar={fechar} ok={sel ? () => inserir(sel) : null}
      extra={<>
        <button style={s.botao(false)} onClick={() => sel && editar(sel)} disabled={!sel}>Editar</button>
        <button style={s.botao(false)} onClick={excluir} disabled={!sel}>Excluir</button>
        <button style={s.botao(false)} onClick={() => baixarJson("banco-de-trechos.json", { trechos })} title="Baixa um arquivo com todos os trechos, para guardar ou levar a outro computador">Exportar</button>
        <button style={s.botao(false)} onClick={() => importarJson("trechos", trechos, sanitizar, (l, n) => { if (!l) return avisar("Não consegui ler esse arquivo de trechos."); setTrechos(l); avisar(`${n} trecho(s) importado(s).`); })}>Importar</button>
      </>}>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <div style={{ flex: 1 }}><Busca valor={busca} mudar={(v) => { setBusca(v); setSelId(null); }} placeholder="Procurar por palavra, tribunal, número, artigo…" /></div>
        <select value={cat} onChange={(e) => { setCat(e.target.value); setSelId(null); }} style={{ ...s.campo, width: 170 }}>
          <option value="">Todas as categorias</option>
          {CATEGORIAS_TRECHO.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 38%) 1fr", gap: 14 }}>
        <div style={sLista}>
          {filtrados.map((t) => (
            <button key={t.id} style={sItem(sel?.id === t.id)} onClick={() => setSelId(t.id)} onDoubleClick={() => inserir(t)}>
              <div>{t.titulo}</div>
              <div style={sCat}>{t.categoria}{t.fonte ? ` · ${t.fonte}` : ""}</div>
            </button>
          ))}
          {!filtrados.length && <p style={{ ...sDica, padding: 8 }}>{trechos.length ? "Nada encontrado com essa busca." : "Nenhum trecho ainda."}</p>}
        </div>
        <div>
          {sel ? <>
            <div style={{ ...sPrevia, height: 250 }}>
              <div style={sel.citacao ? { marginLeft: 40, fontSize: 11 } : {}} dangerouslySetInnerHTML={{ __html: sel.html }} />
              {sel.fonte && <p style={{ margin: "4px 0 0", ...(sel.citacao ? { marginLeft: 40, fontSize: 11 } : {}) }}>({sel.fonte})</p>}
            </div>
            <p style={sDica}>Entra {sel.citacao ? "como citação recuada (estilo Citação), com a fonte no fim" : "como parágrafo normal"}, onde está o cursor. Clique duas vezes na lista para inserir direto.</p>
          </> : <p style={sDica}>Escolha um trecho.</p>}
        </div>
      </div>
      <p style={sDica}>Para guardar um trecho, selecione-o no documento e use <b>Inserir › Salvar Trecho</b>. Os trechos ficam só neste navegador. Confira sempre a redação vigente das leis e a fonte da jurisprudência.</p>
    </Dialogo>
  );
}

// ----- Inserir › Salvar Trecho (novo ou edição) -----

export function DialogoSalvarTrecho({ inicial, salvar, fechar }) {
  const [v, setV] = useState({ titulo: "", categoria: "Jurisprudência", fonte: "", citacao: true, ...inicial });
  const textoRef = useRef(null);
  const ok = () => { if (v.titulo.trim()) salvar({ ...v, titulo: v.titulo.trim(), html: textoRef.current?.innerHTML || v.html }); };
  return (
    <Dialogo titulo={inicial.id ? "Editar trecho" : "Salvar trecho"} largura={600} fechar={fechar} ok={ok}>
      <Grupo titulo="Trecho">
        <div style={{ display: "grid", gridTemplateColumns: "100px 1fr", gap: "7px 10px", alignItems: "center" }}>
          <span>Título:</span><input autoFocus value={v.titulo} onChange={(e) => setV({ ...v, titulo: e.target.value })} placeholder="Ex.: Dano moral por negativação indevida" style={s.campo} />
          <span>Categoria:</span>
          <select value={v.categoria} onChange={(e) => setV({ ...v, categoria: e.target.value, citacao: ["Jurisprudência", "Legislação", "Doutrina"].includes(e.target.value) })} style={s.campo}>
            {CATEGORIAS_TRECHO.map((c) => <option key={c}>{c}</option>)}
          </select>
          <span>Fonte:</span><input value={v.fonte} onChange={(e) => setV({ ...v, fonte: e.target.value })} placeholder="Ex.: STJ, REsp nº …, Rel. Min. …, julgado em …" style={s.campo} />
          <span />
          <label style={s.check}><input type="checkbox" checked={v.citacao} onChange={(e) => setV({ ...v, citacao: e.target.checked })} /> Inserir como citação recuada (estilo Citação)</label>
        </div>
      </Grupo>
      <Grupo titulo="Texto">
        <div ref={textoRef} contentEditable suppressContentEditableWarning dangerouslySetInnerHTML={{ __html: v.html || "<p><br></p>" }}
          style={{ ...s.previa, background: "#fff", minHeight: 120, maxHeight: 260, overflowY: "auto", fontSize: 12.5, outline: "none" }} />
        <p style={sDica}>Pode corrigir o texto aqui. A fonte entra entre parênteses no fim.</p>
      </Grupo>
    </Dialogo>
  );
}

// ----- conteúdo inicial (pode ser apagado ou alterado à vontade) -----

const P = (t, al) => `<p${al ? ` style="text-align: ${al};"` : ""}>${t}</p>`;
const B = (t) => `<b>${t}</b>`;
const ASSINATURA = P("<br>") + P("_______________________________________", "center") + P("«nome do advogado»", "center") + P("OAB/«UF» nº «nº OAB»", "center");

const MODELOS_INICIAIS = [
  {
    id: "m-procuracao", nome: "Procuração ad judicia", categoria: "Procurações e declarações",
    doc: { html: [
      P(B("PROCURAÇÃO"), "center"), P("<br>"),
      P(`${B("OUTORGANTE:")} «nome do cliente», «nacionalidade», «estado civil», «profissão», inscrito(a) no CPF sob o nº «CPF», residente e domiciliado(a) em «endereço do cliente».`, "justify"),
      P(`${B("OUTORGADO:")} «nome do advogado», advogado(a) inscrito(a) na OAB/«UF» sob o nº «nº OAB», com escritório em «endereço do escritório».`, "justify"),
      P(`${B("PODERES:")} pelo presente instrumento particular, o(a) outorgante nomeia e constitui seu bastante procurador o(a) outorgado(a), a quem confere os poderes da cláusula <i>ad judicia et extra</i>, para o foro em geral, podendo propor as ações competentes e defendê-lo(a) nas contrárias, seguindo umas e outras até final decisão, usando os recursos legais e acompanhando-os, conferindo-lhe, ainda, poderes especiais para confessar, desistir, transigir, firmar compromissos ou acordos, receber e dar quitação, e substabelecer esta a outrem, com ou sem reserva de iguais poderes, especialmente para «finalidade».`, "justify"),
      P("<br>"), P("«cidade», «data».", "right"), P("<br>"),
      P("_______________________________________", "center"), P("«nome do cliente»", "center"),
    ].join("") },
  },
  {
    id: "m-juntada", nome: "Petição de juntada de documentos", categoria: "Petições",
    doc: { html: [
      P(B("EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DE DIREITO DA «vara» DA COMARCA DE «comarca»"), "justify"),
      P("<br>"), P("<br>"), P(`Processo nº «nº do processo»`), P("<br>"),
      P(`${B("«nome do cliente»")}, já qualificado(a) nos autos da «tipo de ação» que move em face de «parte contrária», vem, respeitosamente, à presença de Vossa Excelência, por seu advogado, requerer a juntada dos documentos anexos, «motivo da juntada».`, "justify"),
      P("<br>"), P("Termos em que pede deferimento.", "justify"), P("<br>"), P("«cidade», «data».", "right"), ASSINATURA,
    ].join("") },
  },
  {
    id: "m-substabelecimento", nome: "Substabelecimento", categoria: "Procurações e declarações",
    doc: { html: [
      P(B("SUBSTABELECIMENTO"), "center"), P("<br>"),
      P(`«nome do advogado», advogado(a) inscrito(a) na OAB/«UF» sob o nº «nº OAB», substabelece, «com ou sem» reserva de iguais poderes, na pessoa de «advogado substabelecido», inscrito(a) na OAB/«UF do substabelecido» sob o nº «OAB do substabelecido», os poderes que lhe foram conferidos por «nome do cliente» nos autos do processo nº «nº do processo», em trâmite perante a «vara».`, "justify"),
      P("<br>"), P("«cidade», «data».", "right"), ASSINATURA,
    ].join("") },
  },
];

// Só textos de lei (conferidos em dez/2026). Jurisprudência cada um cadastra a sua, com a fonte.
const TRECHOS_INICIAIS = [
  { id: "t-cf5xxxv", titulo: "Inafastabilidade da jurisdição", categoria: "Legislação", fonte: "CF, art. 5º, XXXV", citacao: true, html: P("a lei não excluirá da apreciação do Poder Judiciário lesão ou ameaça a direito;") },
  { id: "t-cpc98", titulo: "Gratuidade da justiça: quem tem direito", categoria: "Legislação", fonte: "CPC, art. 98, caput", citacao: true, html: P("A pessoa natural ou jurídica, brasileira ou estrangeira, com insuficiência de recursos para pagar as custas, as despesas processuais e os honorários advocatícios tem direito à gratuidade da justiça, na forma da lei.") },
  { id: "t-cpc99p3", titulo: "Gratuidade: presunção para pessoa natural", categoria: "Legislação", fonte: "CPC, art. 99, § 3º", citacao: true, html: P("Presume-se verdadeira a alegação de insuficiência deduzida exclusivamente por pessoa natural.") },
  { id: "t-cpc300", titulo: "Tutela de urgência: requisitos", categoria: "Legislação", fonte: "CPC, art. 300, caput", citacao: true, html: P("A tutela de urgência será concedida quando houver elementos que evidenciem a probabilidade do direito e o perigo de dano ou o risco ao resultado útil do processo.") },
  { id: "t-cdc6viii", titulo: "Inversão do ônus da prova (consumidor)", categoria: "Legislação", fonte: "CDC, art. 6º, VIII", citacao: true, html: P("a facilitação da defesa de seus direitos, inclusive com a inversão do ônus da prova, a seu favor, no processo civil, quando, a critério do juiz, for verossímil a alegação ou quando for ele hipossuficiente, segundo as regras ordinárias de experiências;") },
  { id: "t-pedido-gratuidade", titulo: "Pedido de gratuidade da justiça", categoria: "Teses e pedidos", fonte: "", citacao: false, html: P("O(a) autor(a) não possui condições de arcar com as custas processuais e os honorários advocatícios sem prejuízo do próprio sustento e do de sua família, razão pela qual requer a concessão dos benefícios da gratuidade da justiça, nos termos dos arts. 98 e seguintes do Código de Processo Civil, conforme declaração de hipossuficiência anexa.", "justify") },
];
