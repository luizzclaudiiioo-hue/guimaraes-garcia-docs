import { useEffect, useRef, useState } from "react";
import { baixar as baixarArquivo } from "./arquivoLocal.js";
import { docxParaPdf } from "./PreviaDocumento.jsx";
import { imagensParaPdf, nomeBase, pdfParaImagens, pdfParaWord } from "./conversoes.js";
import { FORMATOS, NIVEIS, POSICOES, carimbarPdf, comprimirPdf, contarPaginas, ehPdf, girarPaginas, juntarArquivos, miniaturas, numerarPaginas, organizarPdf, paginasEscolhidas, prepararCarimbo, previaPagina, protegerPdf, separarPdf } from "./ferramentasPdf.js";

const GOLD = "#9a6e1e";
const GOLD_L = "#b8891f";

const MODOS = [
  { id: "img-pdf", de: "JPG", para: "PDF", icone: "🖼️", titulo: "Imagem → PDF", desc: "Junta fotos e prints (JPG, PNG) num PDF, uma imagem por página.", aceita: "image/*", varios: true },
  { id: "pdf-img", de: "PDF", para: "JPG", icone: "📸", titulo: "PDF → JPG", desc: "Cada página do PDF vira uma imagem JPG.", aceita: ".pdf,application/pdf", varios: true },
  { id: "word-pdf", de: "Word", para: "PDF", icone: "📑", titulo: "Word → PDF", desc: "Gera o PDF de arquivos .docx, pronto para protocolar.", aceita: ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document", varios: true },
  { id: "pdf-word", de: "PDF", para: "Word", icone: "📄", titulo: "PDF → Word", desc: "Transforma o PDF em arquivo Word (.docx), com as páginas iguais às do original.", aceita: ".pdf,application/pdf", varios: true },
  // Ferramentas de PDF
  { id: "juntar", grupo: "pdf", de: "PDF", icone: "📚", titulo: "Juntar", botao: "Juntar num PDF só", desc: "Junta vários PDFs (e também fotos e prints) num PDF só, na ordem da lista.", aceita: ".pdf,application/pdf,image/*", varios: true },
  { id: "comprimir", grupo: "pdf", de: "PDF", icone: "🗜️", titulo: "Comprimir", botao: "Comprimir", desc: "Diminui o tamanho do PDF reduzindo as fotos e digitalizações; o texto continua texto. Útil para o limite de tamanho dos tribunais.", aceita: ".pdf,application/pdf", varios: true },
  { id: "separar", grupo: "pdf", de: "PDF", icone: "✂️", titulo: "Separar", botao: "Separar", desc: "Extrai páginas ou divide o PDF em partes: por intervalo de páginas, a cada tantas páginas ou por tamanho máximo.", aceita: ".pdf,application/pdf", varios: false },
  { id: "girar", grupo: "pdf", de: "PDF", icone: "🔃", titulo: "Girar", botao: "Salvar PDF girado", desc: "Gira páginas que estão de lado ou de cabeça para baixo. Clique na página para girá-la.", aceita: ".pdf,application/pdf", varios: false },
  { id: "numerar", grupo: "pdf", de: "PDF", icone: "🔢", titulo: "Numerar", botao: "Numerar páginas", desc: "Coloca o número da página nas folhas do PDF.", aceita: ".pdf,application/pdf", varios: true },
  { id: "organizar", grupo: "pdf", de: "PDF", icone: "🗂️", titulo: "Organizar", botao: "Salvar nova ordem", desc: "Muda a ordem das páginas (arraste ou use as setas) e exclui as que não servem.", aceita: ".pdf,application/pdf", varios: false },
  { id: "carimbo", grupo: "pdf", de: "PDF", icone: "✒️", titulo: "Assinatura", botao: "Aplicar no PDF", desc: "Coloca uma imagem (assinatura escaneada, carimbo, rubrica) nas páginas que você escolher. Arraste a imagem sobre a página para posicioná-la.", aceita: ".pdf,application/pdf", varios: false },
  { id: "senha", grupo: "pdf", de: "PDF", icone: "🔒", titulo: "Senha", botao: "Proteger com senha", desc: "Gera o PDF com senha para abrir. Opcionalmente bloqueia impressão e cópia do texto.", aceita: ".pdf,application/pdf", varios: true },
];

const sLabel = { display: "block", fontSize: 11, color: "#555555", marginBottom: 5, fontFamily: "sans-serif", letterSpacing: 1, textTransform: "uppercase" };
const sBtn = (dis) => ({ marginTop: 16, width: "100%", padding: "14px 0", background: dis ? "rgba(201,168,76,0.3)" : `linear-gradient(135deg, ${GOLD}, ${GOLD_L})`, border: "none", borderRadius: 10, color: "#1a2940", fontSize: 15, fontWeight: "bold", cursor: dis ? "not-allowed" : "pointer", fontFamily: "sans-serif", letterSpacing: 0.5 });
const sMini = { background: "none", border: "1px solid rgba(0,0,0,0.15)", borderRadius: 6, cursor: "pointer", fontSize: 12, padding: "2px 7px", fontFamily: "sans-serif", color: "#444" };
const sOpcao = { display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontFamily: "sans-serif", color: "#333", cursor: "pointer" };

const tamanho = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const ehImagem = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name);

function confere(modo, f) {
  if (modo === "img-pdf") return ehImagem(f);
  if (modo === "word-pdf") return /\.docx$/i.test(f.name);
  if (modo === "juntar") return ehPdf(f) || ehImagem(f);
  return ehPdf(f);
}

function motivoRecusa(modo, f) {
  if (modo === "img-pdf") return "uma imagem";
  if (modo === "word-pdf") return /\.doc$/i.test(f.name) ? "um .docx (arquivos .doc antigos: abra no Word e salve como .docx)" : "um arquivo Word (.docx)";
  if (modo === "juntar") return "PDF nem imagem";
  return "um PDF";
}

async function baixarVariosArquivos(lista, nomeZip) {
  if (lista.length === 1) { baixarArquivo(lista[0].blob, lista[0].nome); return lista[0].nome; }
  // O navegador bloqueia muitos downloads seguidos: vários arquivos vão num .zip.
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  lista.forEach((x) => zip.file(x.nome, x.blob));
  baixarArquivo(await zip.generateAsync({ type: "blob" }), nomeZip);
  return `${nomeZip} (${lista.length} arquivos)`;
}

const TIPO = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", jpg: "image/jpeg", zip: "application/zip" };
const comoArquivo = (g) => new File([g.blob], g.nome, { type: TIPO[g.nome.split(".").pop().toLowerCase()] || g.blob.type });
const novoItem = (f) => ({ id: Math.random().toString(36).slice(2), f });

const sCampo = { padding: "3px 6px", borderRadius: 6, border: "1px solid rgba(0,0,0,0.2)", fontSize: 13 };

export default function Conversor() {
  const [modo, setModo] = useState("img-pdf");
  const [arquivos, setArquivos] = useState([]);
  const [convertendo, setConvertendo] = useState(false);
  const [progresso, setProgresso] = useState("");
  const [resultado, setResultado] = useState(null); // { ok: [...nomes], erros: [...], avisos: [...] }
  const [arrastando, setArrastando] = useState(false);
  const [paginaImg, setPaginaImg] = useState("a4");
  const [umPdf, setUmPdf] = useState(true);
  const [dpi, setDpi] = useState(200);
  const [modoWord, setModoWord] = useState("original");
  // Ferramentas de PDF
  const [nivel, setNivel] = useState("recomendado");
  const [usarAlvo, setUsarAlvo] = useState(false);
  const [alvoMB, setAlvoMB] = useState("3");
  const [comoImagem, setComoImagem] = useState(false);
  const [sepModo, setSepModo] = useState("intervalos");
  const [intervalos, setIntervalos] = useState("");
  const [separados, setSeparados] = useState(false);
  const [cada, setCada] = useState("1");
  const [maxMB, setMaxMB] = useState("5");
  const [totalPags, setTotalPags] = useState(null);
  const [minis, setMinis] = useState([]);
  const [giros, setGiros] = useState([]);
  const [formato, setFormato] = useState("pagina-de");
  const [posicao, setPosicao] = useState("inf-dir");
  const [inicio, setInicio] = useState("1");
  const [pularPrimeira, setPularPrimeira] = useState(false);
  const [tamNum, setTamNum] = useState(10);
  // Organizar: ordem das páginas (índices do original) e as excluídas
  const [ordem, setOrdem] = useState([]);
  const [excluidas, setExcluidas] = useState({});
  const [arrastada, setArrastada] = useState(null);
  // Assinatura / carimbo
  const [carimbo, setCarimbo] = useState(null); // { arquivo, blob, url, largura, altura }
  const [tirarFundo, setTirarFundo] = useState(true);
  const [pagPrevia, setPagPrevia] = useState(1);
  const [previa, setPrevia] = useState(null);
  const [posCar, setPosCar] = useState({ x: 0.6, y: 0.78, largura: 0.25 });
  const [qualPag, setQualPag] = useState("ultima");
  const [intervaloCar, setIntervaloCar] = useState("");
  const arrasto = useRef(null);
  const entradaCarimbo = useRef(null);
  // Senha
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [imprimir, setImprimir] = useState(true);
  const [copiar, setCopiar] = useState(true);
  // Várias modificações no mesmo documento: o resultado de uma etapa pode seguir para outra.
  const [gerados, setGerados] = useState([]); // [{ nome, blob }] da última etapa
  const [etapas, setEtapas] = useState([]); // nomes das etapas já feitas neste documento
  const [baixarAuto, setBaixarAuto] = useState(() => localStorage.getItem("conversor.baixarAuto") !== "nao");
  const entrada = useRef(null);
  const m = MODOS.find((x) => x.id === modo);
  const unico = arquivos[0]?.f;

  // Separar: mostra quantas páginas o PDF tem. Girar: miniaturas das páginas.
  useEffect(() => {
    setTotalPags(null);
    setMinis([]);
    setGiros([]);
    setOrdem([]);
    setExcluidas({});
    if (!unico || (modo !== "separar" && modo !== "girar" && modo !== "organizar")) return;
    let vivo = true;
    const urls = [];
    if (modo === "separar") contarPaginas(unico).then((n) => vivo && setTotalPags(n));
    else {
      miniaturas(unico, {
        largura: 112,
        aoCada: (mi, i, total) => {
          urls.push(mi.url);
          if (!vivo) return;
          setMinis((a) => [...a, mi]);
          if (i === 0) { setGiros(new Array(total).fill(0)); setOrdem(Array.from({ length: total }, (_, k) => k)); }
        },
      }).catch((e) => vivo && setResultado({ ok: [], avisos: [], erros: [e.message] }));
    }
    return () => { vivo = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [unico, modo]);

  // Assinatura: imagem da página escolhida, para posicionar.
  useEffect(() => {
    if (modo !== "carimbo" || !unico) { setPrevia(null); return; }
    let vivo = true, url = null;
    previaPagina(unico, qualPag === "primeira" ? 1 : qualPag === "ultima" ? 99999 : pagPrevia, 420)
      .then((r) => { url = r.url; if (vivo) setPrevia(r); else URL.revokeObjectURL(r.url); })
      .catch((e) => vivo && setResultado({ ok: [], avisos: [], erros: [e.message] }));
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [unico, modo, pagPrevia, qualPag]);

  // Assinatura: refaz a imagem quando muda a opção de tirar o fundo branco.
  useEffect(() => {
    if (!carimbo?.arquivo) return;
    let vivo = true;
    prepararCarimbo(carimbo.arquivo, { tirarFundo }).then((c) => {
      if (!vivo) { URL.revokeObjectURL(c.url); return; }
      setCarimbo((ant) => { if (ant?.url) URL.revokeObjectURL(ant.url); return { ...c, arquivo: carimbo.arquivo }; });
    }).catch((e) => setResultado({ ok: [], avisos: [], erros: [e.message] }));
    return () => { vivo = false; };
  }, [carimbo?.arquivo, tirarFundo]);

  // Arrasta a assinatura sobre a página (mouse, caneta ou dedo).
  function moverCarimbo(e) {
    const a = arrasto.current;
    if (!a) return;
    const r = a.caixa.getBoundingClientRect();
    const alturaFr = (posCar.largura * r.width * (carimbo.altura / carimbo.largura)) / r.height;
    setPosCar((p) => ({
      ...p,
      x: Math.min(Math.max(0, a.x0 + (e.clientX - a.cx) / r.width), 1 - p.largura),
      y: Math.min(Math.max(0, a.y0 + (e.clientY - a.cy) / r.height), Math.max(0, 1 - alturaFr)),
    }));
  }

  function moverPagina(de, para) {
    setOrdem((o) => {
      if (para < 0 || para >= o.length || de === para) return o;
      const n = [...o];
      const [x] = n.splice(de, 1);
      n.splice(para, 0, x);
      return n;
    });
  }

  // Ao trocar de função, os arquivos que servem para a nova função continuam na lista.
  function trocarModo(id) {
    if (convertendo) return;
    const nm = MODOS.find((x) => x.id === id);
    const ficam = arquivos.filter((a) => confere(id, a.f));
    setModo(id);
    setArquivos(nm.varios ? ficam : ficam.slice(0, 1));
    if (!ficam.length) setEtapas([]);
    setResultado(null);
    setGerados([]);
    setProgresso("");
  }

  // Leva o resultado da última etapa para outra função, sem escolher o arquivo de novo.
  function continuarCom(id) {
    const nm = MODOS.find((x) => x.id === id);
    const fs = gerados.map(comoArquivo).filter((f) => confere(id, f));
    setModo(id);
    setArquivos((nm.varios ? fs : fs.slice(0, 1)).map(novoItem));
    setResultado(null);
    setGerados([]);
    setProgresso("");
  }

  function mudarBaixarAuto(v) {
    setBaixarAuto(v);
    localStorage.setItem("conversor.baixarAuto", v ? "sim" : "nao");
  }

  function adicionar(lista) {
    const todos = [...lista];
    const validos = todos.filter((f) => confere(modo, f));
    const recusados = todos.filter((f) => !confere(modo, f));
    setResultado(recusados.length ? { ok: [], avisos: [], erros: recusados.map((f) => `"${f.name}" não é ${motivoRecusa(modo, f)}.`) } : null);
    const novos = validos.map(novoItem);
    if (novos.length) { setEtapas([]); setGerados([]); }
    if (!m.varios) { if (novos.length) setArquivos(novos.slice(0, 1)); }
    else setArquivos((a) => [...a, ...novos.filter((n) => !a.some((x) => x.f.name === n.f.name && x.f.size === n.f.size && x.f.lastModified === n.f.lastModified))]);
  }

  function mover(i, d) {
    setArquivos((a) => { const n = [...a]; const j = i + d; if (j < 0 || j >= n.length) return a; [n[i], n[j]] = [n[j], n[i]]; return n; });
  }

  async function converter() {
    if (!arquivos.length || convertendo) return;
    setConvertendo(true);
    setResultado(null);
    setGerados([]);
    const ok = [], erros = [], avisos = [], feitos = [];
    const fs = arquivos.map((a) => a.f);
    // Guarda cada arquivo gerado (para continuar com ele) e baixa, se estiver no automático.
    const baixar = (blob, nome) => { feitos.push({ blob, nome }); if (baixarAuto) baixarArquivo(blob, nome); };
    const baixarVarios = async (lista, nomeZip) => {
      feitos.push(...lista);
      if (!baixarAuto) return lista.length === 1 ? lista[0].nome : `${lista.length} arquivos`;
      return baixarVariosArquivos(lista, nomeZip);
    };
    try {
      if (modo === "img-pdf") {
        const grupos = umPdf ? [fs] : fs.map((f) => [f]);
        for (const g of grupos) {
          try {
            const nome = `${nomeBase(g[0].name)}.pdf`;
            baixar(await imagensParaPdf(g, { pagina: paginaImg, aoProgredir: setProgresso }), nome);
            ok.push(nome);
          } catch (e) { erros.push(e.message); }
        }
      } else if (modo === "pdf-img") {
        for (const f of fs) {
          try {
            setProgresso(`Abrindo "${f.name}"…`);
            const imgs = await pdfParaImagens(f, { dpi, aoProgredir: (t) => setProgresso(`${f.name}: ${t}`) });
            if (imgs.length === 1) { baixar(imgs[0].blob, imgs[0].nome); ok.push(imgs[0].nome); }
            else if (!baixarAuto) { feitos.push(...imgs); ok.push(`${imgs.length} imagens de "${f.name}"`); }
            else {
              // Várias páginas: um .zip com as imagens (o navegador bloqueia muitos downloads seguidos).
              setProgresso(`${f.name}: juntando as ${imgs.length} imagens num .zip…`);
              const JSZip = (await import("jszip")).default;
              const zip = new JSZip();
              imgs.forEach((x) => zip.file(x.nome, x.blob));
              const nome = `${nomeBase(f.name)}-imagens.zip`;
              feitos.push(...imgs);
              if (baixarAuto) baixarArquivo(await zip.generateAsync({ type: "blob" }), nome);
              ok.push(`${nome} (${imgs.length} imagens)`);
            }
          } catch (e) { erros.push(e.message); }
        }
      } else if (modo === "word-pdf") {
        for (const [i, f] of fs.entries()) {
          try {
            setProgresso(`Gerando o PDF ${fs.length > 1 ? `${i + 1} de ${fs.length} ` : ""}(“${f.name}”)…`);
            const nome = `${nomeBase(f.name)}.pdf`;
            baixar(await docxParaPdf(f, nomeBase(f.name)), nome);
            ok.push(nome);
          } catch (e) { erros.push(`"${f.name}": ${e.message || e}`); }
        }
      } else if (modo === "juntar") {
        const r = await juntarArquivos(fs, { paginaImg, aoProgredir: setProgresso });
        const nome = `${nomeBase(fs[0].name)}-juntado.pdf`;
        baixar(r.blob, nome);
        ok.push(`${nome} (${r.paginas} páginas, ${tamanho(r.blob.size)})`);
        avisos.push(...r.avisos);
      } else if (modo === "comprimir") {
        const alvo = usarAlvo ? Number(String(alvoMB).replace(",", ".")) : null;
        if (usarAlvo && !(alvo > 0)) throw new Error("Informe o tamanho desejado em MB (por exemplo, 3).");
        for (const f of fs) {
          try {
            setProgresso(`${f.name}: comprimindo…`);
            const r = await comprimirPdf(f, { nivel, alvoMB: alvo, paginasComoImagem: comoImagem, aoProgredir: setProgresso });
            const nome = `${nomeBase(f.name)}-comprimido.pdf`;
            baixar(r.blob, nome);
            ok.push(`${nome} (${tamanho(r.antes)} → ${tamanho(r.depois)}${r.depois < r.antes ? `, ${Math.round((1 - r.depois / r.antes) * 100)}% menor` : ""})`);
            avisos.push(...r.avisos);
          } catch (e) { erros.push(e.message || String(e)); }
        }
      } else if (modo === "separar") {
        const r = await separarPdf(fs[0], {
          modo: sepModo, intervalos, separados, cada: Number(cada), maxMB: Number(String(maxMB).replace(",", ".")), aoProgredir: setProgresso,
        });
        ok.push(await baixarVarios(r.arquivos, `${nomeBase(fs[0].name)}-partes.zip`));
        avisos.push(...r.avisos);
      } else if (modo === "girar") {
        if (!giros.some((g) => g % 360)) throw new Error("Nenhuma página foi girada. Clique nas páginas (ou em \"girar todas\") antes de salvar.");
        setProgresso("Gravando o PDF…");
        const r = await girarPaginas(fs[0], giros);
        const nome = `${nomeBase(fs[0].name)}-girado.pdf`;
        baixar(r.blob, nome);
        ok.push(nome);
        avisos.push(...r.avisos);
      } else if (modo === "organizar") {
        const nova = ordem.filter((i) => !excluidas[i]);
        if (nova.every((v, k) => v === k) && nova.length === ordem.length) throw new Error("Nada mudou: arraste páginas para mudar a ordem ou exclua alguma antes de salvar.");
        setProgresso("Gravando o PDF…");
        const r = await organizarPdf(fs[0], nova);
        const nome = `${nomeBase(fs[0].name)}-organizado.pdf`;
        baixar(r.blob, nome);
        ok.push(`${nome} (${nova.length} página${nova.length > 1 ? "s" : ""})`);
        avisos.push(...r.avisos);
      } else if (modo === "carimbo") {
        if (!carimbo) throw new Error("Escolha a imagem da assinatura ou do carimbo.");
        const total = previa?.total || (await contarPaginas(fs[0])) || 1;
        const paginas = paginasEscolhidas(qualPag, intervaloCar, total);
        setProgresso("Aplicando…");
        const r = await carimbarPdf(fs[0], carimbo, { paginas, pos: posCar });
        const nome = `${nomeBase(fs[0].name)}-assinado.pdf`;
        baixar(r.blob, nome);
        ok.push(`${nome} (em ${paginas.length} página${paginas.length > 1 ? "s" : ""})`);
        avisos.push(...r.avisos);
      } else if (modo === "senha") {
        if (senha !== senha2) throw new Error("As duas senhas não são iguais.");
        for (const f of fs) {
          try {
            setProgresso(`${f.name}: protegendo…`);
            const r = await protegerPdf(f, { senha, imprimir, copiar });
            const nome = `${nomeBase(f.name)}-protegido.pdf`;
            baixar(r.blob, nome);
            ok.push(nome);
            avisos.push(...r.avisos);
          } catch (e) { erros.push(e.message || String(e)); }
        }
        if (ok.length) avisos.push("Guarde a senha: sem ela não é possível abrir o PDF, e o app não tem como recuperá-la.");
      } else if (modo === "numerar") {
        for (const f of fs) {
          try {
            setProgresso(`${f.name}: numerando…`);
            const r = await numerarPaginas(f, { formato, posicao, inicio: Number(inicio) || 1, pularPrimeira, tamanho: tamNum, aoProgredir: setProgresso });
            const nome = `${nomeBase(f.name)}-numerado.pdf`;
            baixar(r.blob, nome);
            ok.push(nome);
            avisos.push(...r.avisos);
          } catch (e) { erros.push(e.message || String(e)); }
        }
      } else if (modo === "pdf-word") {
        for (const f of fs) {
          try {
            const { blob, avisos: av } = await pdfParaWord(f, { modo: modoWord, aoProgredir: (t) => setProgresso(`${f.name}: ${t}`) });
            const nome = `${nomeBase(f.name)}.docx`;
            baixar(blob, nome);
            ok.push(nome);
            avisos.push(...av.map((a) => `${f.name}: ${a}`));
          } catch (e) { erros.push(`"${f.name}": ${e.message || e}`); }
        }
      }
    } catch (e) {
      erros.push(e.message || String(e));
    } finally {
      setConvertendo(false);
      setProgresso("");
      setResultado({ ok, erros, avisos });
      setGerados(feitos);
      if (feitos.length) setEtapas((e) => [...e, m.grupo ? m.titulo : `${m.de} → ${m.para}`]);
      if (ok.length && !erros.length && m.varios) setArquivos([]);
    }
  }

  return (
    <div style={{ fontFamily: "sans-serif" }}>
      {[["Converter", MODOS.filter((x) => !x.grupo)], ["Ferramentas de PDF", MODOS.filter((x) => x.grupo === "pdf")]].map(([rotulo, lista]) => (<div key={rotulo}>
      <label style={sLabel}>{rotulo}</label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8, marginBottom: 16 }}>
        {lista.map((x) => (
          <button key={x.id} onClick={() => trocarModo(x.id)} disabled={convertendo}
            style={{ padding: "12px 8px", borderRadius: 12, cursor: convertendo ? "default" : "pointer", textAlign: "center",
              border: modo === x.id ? `2px solid ${GOLD}` : "1px solid rgba(0,0,0,0.12)", background: modo === x.id ? "rgba(154,110,30,0.12)" : "rgba(255,255,255,0.6)" }}>
            <div style={{ fontSize: 22 }}>{x.icone}</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: modo === x.id ? GOLD : "#2a2a2a", marginTop: 4 }}>{x.grupo ? x.titulo : `${x.de} → ${x.para}`}</div>
          </button>
        ))}
      </div>
      </div>))}

      <p style={{ fontSize: 13, color: "#555", margin: "0 0 12px", lineHeight: 1.5 }}>{m.desc}</p>

      <div
        onClick={() => entrada.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); adicionar(e.dataTransfer.files); }}
        style={{ border: `2px dashed ${arrastando ? GOLD : "rgba(90,122,90,0.45)"}`, borderRadius: 12, padding: "26px 12px", textAlign: "center", cursor: "pointer",
          background: arrastando ? "rgba(154,110,30,0.08)" : "rgba(0,0,0,0.03)", color: "#555", fontSize: 14 }}>
        <div style={{ fontSize: 26, marginBottom: 6 }}>📂</div>
        Arraste {m.de === "JPG" ? "as imagens" : modo === "juntar" ? "os PDFs e imagens" : `o${m.varios ? "s" : ""} arquivo${m.varios ? "s" : ""} ${m.de}`} aqui ou <span style={{ color: GOLD, textDecoration: "underline" }}>clique para escolher</span>
        <input ref={entrada} type="file" accept={m.aceita} multiple={m.varios} style={{ display: "none" }}
          onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
      </div>

      {arquivos.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <label style={{ ...sLabel, marginBottom: 6 }}>{arquivos.length} arquivo{arquivos.length > 1 ? "s" : ""}{(modo === "img-pdf" && umPdf) || modo === "juntar" ? (arquivos.length > 1 ? " · nessa ordem" : "") : ""}{totalPags ? ` · ${totalPags} página${totalPags > 1 ? "s" : ""}` : ""}</label>
            <button onClick={() => setArquivos([])} disabled={convertendo} style={{ ...sMini, border: "none", textDecoration: "underline", color: GOLD }}>limpar</button>
          </div>
          {arquivos.map((a, i) => (
            <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", background: "rgba(255,255,255,0.7)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8, marginBottom: 5, fontSize: 13 }}>
              <span style={{ color: "#888", width: 20 }}>{i + 1}.</span>
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={a.f.name}>{a.f.name}</span>
              <span style={{ color: "#888", fontSize: 12 }}>{tamanho(a.f.size)}</span>
              {(modo === "img-pdf" || modo === "juntar") && arquivos.length > 1 && <>
                <button onClick={() => mover(i, -1)} disabled={convertendo || i === 0} style={sMini} title="Subir">↑</button>
                <button onClick={() => mover(i, 1)} disabled={convertendo || i === arquivos.length - 1} style={sMini} title="Descer">↓</button>
              </>}
              <button onClick={() => setArquivos((x) => x.filter((y) => y.id !== a.id))} disabled={convertendo} style={sMini} title="Tirar da lista">✕</button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 22px", marginTop: 14 }}>
        {(modo === "img-pdf" || modo === "juntar") && <>
          {modo === "img-pdf" && <label style={sOpcao}><input type="checkbox" checked={umPdf} onChange={(e) => setUmPdf(e.target.checked)} /> Juntar tudo num só PDF</label>}
          <label style={sOpcao}>{modo === "juntar" ? "Imagens em página:" : "Página:"}
            <select value={paginaImg} onChange={(e) => setPaginaImg(e.target.value)} style={{ padding: "3px 6px", borderRadius: 6 }}>
              <option value="a4">A4 com margem</option>
              <option value="imagem">Do tamanho da imagem</option>
            </select>
          </label>
        </>}
        {modo === "pdf-img" && (
          <label style={sOpcao}>Qualidade:
            <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))} style={{ padding: "3px 6px", borderRadius: 6 }}>
              <option value={100}>Leve (100 dpi)</option>
              <option value={200}>Normal (200 dpi)</option>
              <option value={300}>Alta (300 dpi)</option>
            </select>
          </label>
        )}
        {modo === "comprimir" && <>
          <label style={sOpcao}>Compressão:
            <select value={nivel} disabled={usarAlvo} onChange={(e) => setNivel(e.target.value)} style={sCampo}>
              {NIVEIS.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}
            </select>
          </label>
          <label style={sOpcao}><input type="checkbox" checked={usarAlvo} onChange={(e) => setUsarAlvo(e.target.checked)} /> Chegar a até
            <input type="text" inputMode="decimal" value={alvoMB} disabled={!usarAlvo} onChange={(e) => setAlvoMB(e.target.value)} style={{ ...sCampo, width: 46 }} /> MB</label>
          <label style={sOpcao}><input type="checkbox" checked={comoImagem} onChange={(e) => setComoImagem(e.target.checked)} /> Se precisar, transformar as páginas em imagem</label>
        </>}
        {modo === "separar" && <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
          <label style={sOpcao}><input type="radio" checked={sepModo === "intervalos"} onChange={() => setSepModo("intervalos")} /> Extrair as páginas
            <input type="text" value={intervalos} placeholder="ex.: 1-3, 5, 8-" onFocus={() => setSepModo("intervalos")} onChange={(e) => setIntervalos(e.target.value)} style={{ ...sCampo, width: 150 }} /></label>
          {sepModo === "intervalos" && <label style={{ ...sOpcao, marginLeft: 22 }}><input type="checkbox" checked={separados} onChange={(e) => setSeparados(e.target.checked)} /> Cada intervalo num arquivo separado</label>}
          <label style={sOpcao}><input type="radio" checked={sepModo === "cada"} onChange={() => setSepModo("cada")} /> Dividir a cada
            <input type="number" min={1} value={cada} onFocus={() => setSepModo("cada")} onChange={(e) => setCada(e.target.value)} style={{ ...sCampo, width: 56 }} /> página(s)</label>
          <label style={sOpcao}><input type="radio" checked={sepModo === "tamanho"} onChange={() => setSepModo("tamanho")} /> Dividir em partes de até
            <input type="text" inputMode="decimal" value={maxMB} onFocus={() => setSepModo("tamanho")} onChange={(e) => setMaxMB(e.target.value)} style={{ ...sCampo, width: 46 }} /> MB</label>
        </div>}
        {modo === "numerar" && <>
          <label style={sOpcao}>Formato:
            <select value={formato} onChange={(e) => setFormato(e.target.value)} style={sCampo}>
              {Object.entries(FORMATOS).map(([id, f]) => <option key={id} value={id}>{f.nome}</option>)}
            </select>
          </label>
          <label style={sOpcao}>Posição:
            <select value={posicao} onChange={(e) => setPosicao(e.target.value)} style={sCampo}>
              {Object.entries(POSICOES).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
            </select>
          </label>
          <label style={sOpcao}>Tamanho:
            <select value={tamNum} onChange={(e) => setTamNum(Number(e.target.value))} style={sCampo}>
              {[8, 9, 10, 11, 12, 14].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label style={sOpcao}>Começar em
            <input type="number" min={1} value={inicio} onChange={(e) => setInicio(e.target.value)} style={{ ...sCampo, width: 60 }} /></label>
          <label style={sOpcao}><input type="checkbox" checked={pularPrimeira} onChange={(e) => setPularPrimeira(e.target.checked)} /> Não numerar a 1ª página (capa)</label>
        </>}
        {modo === "senha" && <>
          <label style={sOpcao}>Senha:
            <input type={verSenha ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" style={{ ...sCampo, width: 140 }} /></label>
          <label style={sOpcao}>Repita:
            <input type={verSenha ? "text" : "password"} value={senha2} onChange={(e) => setSenha2(e.target.value)} autoComplete="new-password" style={{ ...sCampo, width: 140, borderColor: senha2 && senha2 !== senha ? "#c0392b" : undefined }} /></label>
          <label style={sOpcao}><input type="checkbox" checked={verSenha} onChange={(e) => setVerSenha(e.target.checked)} /> Mostrar</label>
          <label style={sOpcao}><input type="checkbox" checked={imprimir} onChange={(e) => setImprimir(e.target.checked)} /> Permitir imprimir</label>
          <label style={sOpcao}><input type="checkbox" checked={copiar} onChange={(e) => setCopiar(e.target.checked)} /> Permitir copiar o texto</label>
        </>}
        {modo === "pdf-word" && (
          <label style={sOpcao}>Resultado:
            <select value={modoWord} onChange={(e) => setModoWord(e.target.value)} style={{ padding: "3px 6px", borderRadius: 6 }}>
              <option value="original">Igual ao original (páginas como imagem)</option>
              <option value="texto">Texto editável</option>
            </select>
          </label>
        )}
      </div>

      {modo === "organizar" && unico && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8, fontSize: 13, color: "#333" }}>
            {ordem.length - Object.keys(excluidas).length} de {ordem.length} páginas · arraste para mudar a ordem
            {(Object.keys(excluidas).length > 0 || ordem.some((v, k) => v !== k)) && <button style={{ ...sMini, border: "none", textDecoration: "underline", color: GOLD }} onClick={() => { setOrdem((o) => [...o].sort((a, b) => a - b)); setExcluidas({}); }}>desfazer</button>}
            {minis.length < ordem.length && <span style={{ color: "#888" }}>carregando páginas… {minis.length}/{ordem.length}</span>}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(124px, 1fr))", gap: 8, maxHeight: 520, overflowY: "auto", padding: 2 }}>
            {ordem.map((orig, pos) => {
              const mi = minis[orig];
              const fora = !!excluidas[orig];
              return (
                <div key={orig} draggable onDragStart={() => setArrastada(pos)} onDragEnd={() => setArrastada(null)}
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (arrastada !== null) moverPagina(arrastada, pos); setArrastada(null); }}
                  style={{ textAlign: "center", background: fora ? "rgba(138,58,26,0.08)" : "rgba(255,255,255,0.7)", border: `1px solid ${arrastada === pos ? GOLD : fora ? "rgba(138,58,26,0.35)" : "rgba(0,0,0,0.08)"}`, borderRadius: 8, padding: 6, cursor: "grab", opacity: arrastada === pos ? 0.5 : 1 }}>
                  <div style={{ height: 122, display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
                    {mi ? <img src={mi.url} alt={`Página ${orig + 1}`} draggable={false} style={{ maxWidth: 112, maxHeight: 112, boxShadow: "0 1px 4px rgba(0,0,0,0.25)", opacity: fora ? 0.3 : 1 }} /> : <span style={{ color: "#aaa", fontSize: 12 }}>…</span>}
                    {fora && <span style={{ position: "absolute", color: "#8a3a1a", fontWeight: 700, fontSize: 13 }}>EXCLUÍDA</span>}
                  </div>
                  <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 3, fontSize: 12, color: "#555" }}>
                    <button style={sMini} disabled={pos === 0} onClick={() => moverPagina(pos, pos - 1)} title="Mover para antes">←</button>
                    <span title={`Página ${orig + 1} do original`}>{pos + 1}</span>
                    <button style={sMini} disabled={pos === ordem.length - 1} onClick={() => moverPagina(pos, pos + 1)} title="Mover para depois">→</button>
                    <button style={{ ...sMini, color: fora ? "#2f5a2f" : "#8a3a1a" }} onClick={() => setExcluidas((x) => { const n = { ...x }; if (n[orig]) delete n[orig]; else n[orig] = true; return n; })} title={fora ? "Manter a página" : "Excluir a página"}>{fora ? "↩" : "🗑"}</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {modo === "carimbo" && unico && (
        <div style={{ marginTop: 14, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
          <div style={{ flex: "1 1 220px", display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
            <div>
              <button style={{ ...sMini, padding: "6px 12px", fontSize: 13, background: "#fff" }} onClick={() => entradaCarimbo.current?.click()}>
                {carimbo ? "Trocar imagem" : "📎 Escolher a imagem da assinatura/carimbo"}
              </button>
              <input ref={entradaCarimbo} type="file" accept="image/*" style={{ display: "none" }}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setCarimbo((c) => ({ ...(c || {}), arquivo: f })); }} />
            </div>
            <label style={sOpcao}><input type="checkbox" checked={tirarFundo} onChange={(e) => setTirarFundo(e.target.checked)} /> Tirar o fundo branco (assinatura no papel)</label>
            <label style={sOpcao}>Tamanho:
              <input type="range" min={0.06} max={0.7} step={0.01} value={posCar.largura} onChange={(e) => setPosCar((p) => ({ ...p, largura: Number(e.target.value), x: Math.min(p.x, 1 - Number(e.target.value)) }))} style={{ flex: 1 }} /></label>
            <label style={sOpcao}>Aplicar em:
              <select value={qualPag} onChange={(e) => setQualPag(e.target.value)} style={sCampo}>
                <option value="ultima">Última página</option>
                <option value="primeira">Primeira página</option>
                <option value="todas">Todas as páginas</option>
                <option value="intervalo">Páginas escolhidas</option>
              </select>
            </label>
            {qualPag === "intervalo" && <label style={sOpcao}>Páginas:
              <input type="text" value={intervaloCar} placeholder="ex.: 1, 3-5" onChange={(e) => setIntervaloCar(e.target.value)} style={{ ...sCampo, width: 120 }} /></label>}
            {(qualPag === "intervalo" || qualPag === "todas") && previa && <label style={sOpcao}>Ver a página
              <input type="number" min={1} max={previa.total} value={pagPrevia} onChange={(e) => setPagPrevia(Math.max(1, Number(e.target.value) || 1))} style={{ ...sCampo, width: 56 }} /> de {previa.total}</label>}
            <p style={{ color: "#777", fontSize: 12, margin: 0, lineHeight: 1.5 }}>Arraste a imagem sobre a página. A mesma posição vale para todas as páginas escolhidas.</p>
          </div>
          <div style={{ flex: "0 0 auto" }}>
            {previa ? (
              <div data-testid="caixa-carimbo"
                style={{ position: "relative", width: previa.largura, aspectRatio: `${previa.largura} / ${previa.altura}`, boxShadow: "0 1px 6px rgba(0,0,0,0.3)", touchAction: "none", userSelect: "none", maxWidth: "100%" }}
                onPointerMove={moverCarimbo} onPointerUp={() => { arrasto.current = null; }} onPointerLeave={() => { arrasto.current = null; }}>
                <img src={previa.url} alt="Página" draggable={false} style={{ width: "100%", height: "100%", display: "block" }} />
                {carimbo?.url && (
                  <img src={carimbo.url} alt="Assinatura" draggable={false}
                    onPointerDown={(e) => { e.preventDefault(); e.currentTarget.parentElement.setPointerCapture?.(e.pointerId); arrasto.current = { caixa: e.currentTarget.parentElement, cx: e.clientX, cy: e.clientY, x0: posCar.x, y0: posCar.y }; }}
                    style={{ position: "absolute", left: `${posCar.x * 100}%`, top: `${posCar.y * 100}%`, width: `${posCar.largura * 100}%`, cursor: "move", outline: `1px dashed ${GOLD}` }} />
                )}
              </div>
            ) : <div style={{ width: 300, height: 420, display: "flex", alignItems: "center", justifyContent: "center", color: "#888", fontSize: 13, background: "rgba(0,0,0,0.04)", borderRadius: 6 }}>carregando a página…</div>}
          </div>
        </div>
      )}

      {modo === "girar" && unico && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8, fontSize: 13, color: "#333" }}>
            Girar todas:
            <button style={sMini} onClick={() => setGiros((g) => g.map((x) => x - 90))} title="Girar todas para a esquerda">↺ esquerda</button>
            <button style={sMini} onClick={() => setGiros((g) => g.map((x) => x + 90))} title="Girar todas para a direita">↻ direita</button>
            <button style={sMini} onClick={() => setGiros((g) => g.map((x) => x + 180))}>⟲ 180°</button>
            {giros.some((g) => g % 360) && <button style={{ ...sMini, border: "none", textDecoration: "underline", color: GOLD }} onClick={() => setGiros((g) => g.map(() => 0))}>desfazer</button>}
            {minis.length < giros.length && <span style={{ color: "#888" }}>carregando páginas… {minis.length}/{giros.length}</span>}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(124px, 1fr))", gap: 8, maxHeight: 460, overflowY: "auto", padding: 2 }}>
            {minis.map((mi, i) => {
              const g = giros[i] || 0;
              return (
                <div key={i} style={{ textAlign: "center", background: g % 360 ? "rgba(154,110,30,0.10)" : "rgba(255,255,255,0.7)", border: `1px solid ${g % 360 ? GOLD : "rgba(0,0,0,0.08)"}`, borderRadius: 8, padding: 6 }}>
                  <div onClick={() => setGiros((x) => x.map((v, j) => (j === i ? v + 90 : v)))} title="Clique para girar para a direita"
                    style={{ height: 122, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                    <img src={mi.url} alt={`Página ${i + 1}`} style={{ maxWidth: 112, maxHeight: 112, boxShadow: "0 1px 4px rgba(0,0,0,0.25)", transform: `rotate(${g}deg)`, transition: "transform .2s" }} />
                  </div>
                  <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 4, fontSize: 12, color: "#555" }}>
                    <button style={sMini} onClick={() => setGiros((x) => x.map((v, j) => (j === i ? v - 90 : v)))} title="Girar para a esquerda">↺</button>
                    pág. {i + 1}
                    <button style={sMini} onClick={() => setGiros((x) => x.map((v, j) => (j === i ? v + 90 : v)))} title="Girar para a direita">↻</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <label style={{ ...sOpcao, marginTop: 14, fontSize: 12, color: "#555" }}>
        <input type="checkbox" checked={baixarAuto} onChange={(e) => mudarBaixarAuto(e.target.checked)} />
        Baixar o resultado automaticamente {baixarAuto ? "" : "(desmarcado: você baixa só no final, depois de todas as modificações)"}
      </label>
      {etapas.length > 0 && arquivos.length > 0 && !resultado && (
        <p style={{ fontSize: 12, color: "#777", margin: "8px 0 0" }}>Continuando com o resultado de: {etapas.join(" → ")}</p>
      )}

      <button onClick={converter} disabled={!arquivos.length || convertendo} style={sBtn(!arquivos.length || convertendo)}>
        {convertendo ? "⏳ Processando…" : m.grupo ? m.botao : `Converter para ${m.para}`}
      </button>
      {progresso && <p style={{ fontSize: 13, color: "#555", margin: "10px 0 0", textAlign: "center" }}>{progresso}</p>}

      {resultado && (resultado.ok.length > 0 || resultado.erros.length > 0) && (
        <div style={{ marginTop: 14, fontSize: 13, lineHeight: 1.55 }}>
          {resultado.ok.length > 0 && (
            <div style={{ background: "rgba(74,122,74,0.12)", border: "1px solid rgba(74,122,74,0.3)", borderRadius: 8, padding: "10px 12px", color: "#2f5a2f", marginBottom: 8 }}>
              ✅ {baixarAuto ? `Baixado${resultado.ok.length > 1 ? "s" : ""}` : "Pronto"}: {resultado.ok.join(", ")}
              {gerados.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                  {gerados.length > 1 && <button style={sMini} onClick={() => baixarVariosArquivos(gerados, `${nomeBase(gerados[0].nome)}-arquivos.zip`)}>⬇ Baixar tudo (.zip)</button>}
                  {gerados.slice(0, 12).map((g, i) => (
                    <button key={i} style={sMini} onClick={() => baixarArquivo(g.blob, g.nome)} title="Baixar este arquivo">⬇ {g.nome}</button>
                  ))}
                  {gerados.length > 12 && <span style={{ fontSize: 12 }}>e mais {gerados.length - 12}…</span>}
                </div>
              )}
            </div>
          )}
          {gerados.length > 0 && (() => {
            const fs = gerados.map(comoArquivo);
            const destinos = MODOS.filter((x) => fs.some((f) => confere(x.id, f)));
            if (!destinos.length) return null;
            return (
              <div style={{ background: "rgba(154,110,30,0.08)", border: `1px solid rgba(154,110,30,0.35)`, borderRadius: 8, padding: "10px 12px", marginBottom: 8, color: "#4a3a1a" }}>
                <div style={{ marginBottom: 6 }}>
                  <b>Fazer outra modificação {fs.length > 1 ? "nesses arquivos" : "neste arquivo"}:</b>
                  {etapas.length > 0 && <span style={{ color: "#777", fontSize: 12 }}> · já feito: {etapas.join(" → ")}</span>}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {destinos.map((x) => (
                    <button key={x.id} onClick={() => continuarCom(x.id)} style={{ ...sMini, background: "#fff", padding: "4px 10px", fontSize: 13 }}>
                      {x.icone} {x.grupo ? x.titulo : `${x.de} → ${x.para}`}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
          {resultado.avisos.map((a, i) => (
            <div key={i} style={{ background: "#fdf3dc", border: "1px solid #e4cf9c", borderRadius: 8, padding: "8px 12px", color: "#5a4210", marginBottom: 6 }}>⚠️ {a}</div>
          ))}
          {resultado.erros.map((e, i) => (
            <div key={i} style={{ background: "rgba(138,58,26,0.08)", border: "1px solid rgba(138,58,26,0.25)", borderRadius: 8, padding: "8px 12px", color: "#8a3a1a", marginBottom: 6 }}>❌ {e}</div>
          ))}
        </div>
      )}

      <p style={{ color: "#777", fontSize: 12, lineHeight: 1.5, margin: "18px 0 0" }}>
        {modo === "word-pdf"
          ? "O PDF é montado a partir do Word e pode ter pequenas diferenças de fonte e quebra de página. Para documentos com número de página no rodapé, abra o arquivo na aba 📝 Texto e use Exportar PDF."
          : modo === "pdf-word"
            ? (modoWord === "original"
              ? "Cada página do PDF entra no Word exatamente como é, com timbre, carimbos, assinaturas e imagens. O texto não fica editável. A conversão é feita no seu navegador."
              : "O Word sai com o texto, negrito, itálico, alinhamento, tabelas, imagens e campos preenchidos do PDF, para editar; páginas escaneadas entram como imagem. A diagramação pode mudar um pouco: confira antes de usar.")
            : modo === "senha"
              ? "O PDF é protegido com criptografia AES-256: só abre com a senha. Guarde a senha — o app não a guarda e não tem como recuperá-la. Feito no seu navegador."
            : modo === "carimbo"
              ? "A imagem é colocada sobre a página, como um carimbo. Não é assinatura digital (ICP-Brasil/gov.br): para isso, assine o PDF final no assinador do certificado. Feito no seu navegador."
            : modo === "comprimir"
              ? "Reduz as fotos e digitalizações dentro do PDF; texto, timbre e carimbos continuam iguais. \"Transformar as páginas em imagem\" só é usado se o tamanho pedido não for alcançado de outro jeito. Feito no seu navegador."
              : m.grupo
                ? "Feito no seu navegador: os arquivos não são enviados ao servidor. O PDF original não é alterado; o resultado é baixado como um arquivo novo."
                : "A conversão é feita no seu navegador: os arquivos não são enviados ao servidor."}
      </p>
    </div>
  );
}
