import { useState, useEffect, lazy, Suspense } from "react";
import PreviaDocumento from "./PreviaDocumento.jsx";
import KitPronto from "./KitPronto.jsx";
import Inicio from "./Inicio.jsx";
import { DadosProvider, useDados } from "./dados.jsx";
import logo from "./assets/logo.png";
import { calcularParcela, cronograma, formatarData, formatarMoeda, moedaBR, numeroBR } from "./parcelas.js";

// As abas Publicações, Converter e Texto só são baixadas quando abertas (o app abre mais rápido).
// Se o app foi atualizado com a página aberta, o arquivo antigo da aba some do servidor:
// recarrega a página uma vez para buscar a versão nova.
function carregarAba(importar) {
  return lazy(() => importar().then(
    (m) => { try { sessionStorage.removeItem("aba_recarregada"); } catch { /* ignora */ } return m; },
    (erro) => {
      let jaRecarregou = true;
      try { jaRecarregou = sessionStorage.getItem("aba_recarregada") === "sim"; sessionStorage.setItem("aba_recarregada", "sim"); } catch { /* ignora */ }
      if (!jaRecarregou) { window.location.reload(); return new Promise(() => {}); }
      throw erro;
    },
  ));
}
const Publicacoes = carregarAba(() => import("./Publicacoes.jsx"));
const Conversor = carregarAba(() => import("./Conversor.jsx"));
const EditorTexto = carregarAba(() => import("./EditorTexto.jsx"));
const Reels = carregarAba(() => import("./Reels.jsx"));
const carregandoAba = <div style={{ textAlign: "center", padding: 40, color: "#666" }}>Carregando…</div>;

const EXTRACTION_PROMPT = `Você é um assistente jurídico. Extraia os dados do cliente a partir do texto abaixo, que foi enviado via WhatsApp em resposta a um script de coleta de dados para elaboração de documentos jurídicos.

Retorne APENAS um JSON válido, sem markdown, sem texto adicional, com exatamente estas chaves:
{
  "nome": "",
  "genero": "",
  "nacionalidade": "",
  "estado_civil": "",
  "profissao": "",
  "rg": "",
  "orgao_expeditor": "",
  "cpf": "",
  "rua": "",
  "numero": "",
  "bairro": "",
  "cidade": "",
  "estado": "",
  "cep": "",
  "email": ""
}

Se algum dado não for encontrado, deixe o campo com string vazia.
Para RG e órgão expedidor: separe o número do RG do órgão (ex: "12.345.678-9 SSP/SP" → rg: "12.345.678-9", orgao_expeditor: "SSP/SP").
Para estado civil e profissão: normalize para minúsculas.
Para gênero: "feminino" ou "masculino", só se o texto deixar claro (ex.: "casada", "brasileira", nome claramente feminino ou masculino); na dúvida, string vazia.
Para nacionalidade: em minúsculas e concordando com o gênero (ex.: "brasileira", "portuguesa"); se o texto não disser, string vazia.

Texto do cliente:`;

const DOCUMENTOS = [
  { id: "procuracao", icon: "📋", title: "Procuração", desc: "Instrumento de mandato para representação judicial" },
  { id: "contrato", icon: "⚖️", title: "Contrato de Honorários", desc: "Contrato de prestação de serviços advocatícios" },
  { id: "declaracao", icon: "📝", title: "Declaração de Justiça Gratuita", desc: "Declaração de hipossuficiência econômica" },
  { id: "revogacao", icon: "🚫", title: "Revogação de Mandato", desc: "Revogação de procuração outorgada anteriormente" },
  { id: "residencia_propria", icon: "🏠", title: "Declaração de Residência Própria", desc: "Declaração de residência do proprietário do imóvel" },
  { id: "amaisa", icon: "💑", title: "Declaração de Amásia", desc: "Declaração de união estável" },
  { id: "proprietario", icon: "🔑", title: "Declaração Residencial (Proprietário)", desc: "Declaração do proprietário ao locatário" },
  { id: "habilitacao", icon: "🧾", title: "Pedido de Habilitação", desc: "Petição de habilitação do advogado nos autos" },
];
const NOMES_ARQUIVO = {
  procuracao: "Procuracao_",
  contrato: "Contrato_",
  declaracao: "Declaracao_Hipossuficiencia_",
  revogacao: "Revogacao_Mandato_",
  residencia_propria: "Declaracao_Residencia_",
  amaisa: "Declaracao_Amaisa_",
  proprietario: "Declaracao_Proprietario_",
  habilitacao: "Peticao_Habilitacao_",
};
// Documentos que pedem dados além dos do cliente (tela "Extras").
const ESPECIAIS = ["amaisa", "proprietario", "revogacao"];
// O Kit do cliente usa os documentos feitos a partir dos dados do cliente (a habilitação é à parte).
const DOCS_KIT = DOCUMENTOS.filter((d) => d.id !== "habilitacao");
const KIT_PADRAO = ["procuracao", "contrato", "declaracao"];

function parcelasVazias(n) {
  return Array.from({ length: n }, (_, i) => ({
    label: i === 0 ? "Entrada" : `${i}ª parcela`,
    valor: "",
    data: "",
  }));
}

const GOLD = "#9a6e1e";
const GOLD_L = "#b8891f";

const sLabel = { display: "block", fontSize: 11, color: "#555555", marginBottom: 5, fontFamily: "sans-serif", letterSpacing: 1, textTransform: "uppercase" };
const sInput = (vazio) => ({ width: "100%", background: vazio ? "rgba(180,60,60,0.10)" : "rgba(0,0,0,0.06)", border: vazio ? "1px solid rgba(200,80,80,0.5)" : "1px solid rgba(90,122,90,0.3)", borderRadius: 8, color: "#2a2a2a", fontSize: 14, padding: "9px 12px", fontFamily: "sans-serif", outline: "none", boxSizing: "border-box" });
const sBtn = (dis) => ({ marginTop: 20, width: "100%", padding: "14px 0", background: dis ? "rgba(201,168,76,0.3)" : `linear-gradient(135deg, ${GOLD}, ${GOLD_L})`, border: "none", borderRadius: 10, color: dis ? "#8a7a50" : "#1a2940", fontSize: 15, fontWeight: "bold", cursor: dis ? "not-allowed" : "pointer", fontFamily: "sans-serif", letterSpacing: 1 });

function finInicial() {
  return { numeroProcesso: "", valorTotal: "", valorEntrada: "", valorParcela: "", numParcelasRestantes: "", percentualExito: "10% (dez por cento)",
    dataEntrada: new Date().toLocaleDateString("pt-BR"), dataPrimeiraParcela: "" };
}

function Campo({ label, value, onChange, onBlur, full, placeholder, inputMode, opcional }) {
  return (
    <div style={{ gridColumn: full ? "1 / -1" : "auto" }}>
      <label style={sLabel}>{label}</label>
      <input value={value || ""} placeholder={placeholder || ""} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} onBlur={onBlur ? (e) => onBlur(e.target.value) : undefined} style={sInput(!value && !opcional)} />
    </div>
  );
}

function SecTitle({ children }) {
  return (
    <div style={{ gridColumn: "1 / -1", borderBottom: "1px solid rgba(90,122,90,0.25)", paddingBottom: 6, marginTop: 12, marginBottom: 2 }}>
      <span style={{ fontSize: 11, color: GOLD, letterSpacing: 2, textTransform: "uppercase", fontFamily: "sans-serif" }}>{children}</span>
    </div>
  );
}

const TITULOS = { prazos: "⏱ Prazos", publicacoes: "📰 Publicações", documentos: "📄 Documentos", conversor: "🔄 Conversor de arquivos", reels: "🎬 Reels" };

const MENU = [
  { id: "inicio", icone: "🏠", nome: "Início" },
  { sec: "Processos" },
  { id: "prazos", icone: "⏱", nome: "Prazos" },
  { id: "publicacoes", icone: "📰", nome: "Publicações" },
  { sec: "Ferramentas" },
  { id: "documentos", icone: "📄", nome: "Documentos" },
  { id: "texto", icone: "📝", nome: "Texto" },
  { id: "conversor", icone: "🔄", nome: "Conversor de arquivos" },
  { id: "reels", icone: "🎬", nome: "Reels" },
];
// No celular: quatro botões e "Mais" com o resto.
const BARRA = ["inicio", "prazos", "publicacoes", "documentos"];

const CSS_LAYOUT = `
  body { margin: 0; background: #d4dbd4; }
  .lay-pagina { display: flex; flex-direction: column; min-height: 100vh; }
  .lay { flex: 1; display: grid; grid-template-columns: 224px minmax(0, 1fr);
    /* Fundo do menu pintado na coluna inteira: o menu em si só ocupa a altura dos botões. */
    background: linear-gradient(to right, #eceee9 0 223px, #dcd6c6 223px 224px, #d4dbd4 224px); font-family: Georgia, serif; color: #2a2a2a; }
  .lay-side { position: sticky; top: 0; align-self: start; max-height: 100vh; overflow-y: auto; box-sizing: border-box; background: #eceee9; border-right: 1px solid rgba(154,110,30,0.2); padding: 18px 12px; }
  .lay-item { display: flex; justify-content: space-between; align-items: center; width: 100%; box-sizing: border-box; padding: 9px 12px; margin-bottom: 3px; border: none; border-radius: 20px; background: transparent; color: #9a6e1e; font-size: 14px; font-family: sans-serif; cursor: pointer; text-align: left; }
  .lay-item:hover { background: rgba(154,110,30,0.10); }
  .lay-item.on { background: #9a6e1e; color: #fff; }
  .lay-sec { font-size: 10px; letter-spacing: 1.5px; text-transform: uppercase; color: #888; padding: 14px 12px 4px; font-family: sans-serif; }
  .lay-badge { background: #8a3a1a; color: #fff; border-radius: 9px; font-size: 11px; padding: 1px 7px; }
  .lay-item.on .lay-badge { background: #fff; color: #9a6e1e; }
  .lay-main { padding: 24px 28px; min-width: 0; display: flex; flex-direction: column; }
  /* Frase de rodapé: sempre no fim da página, mesmo quando a tela tem pouco conteúdo. */
  .lay-rodape { margin: auto 0 0; padding-top: 24px; text-align: center; color: #888; font-size: 12px; font-family: sans-serif; }
  /* Faixa do logotipo: ocupa toda a largura da página, acima do menu e do conteúdo. */
  .lay-faixa { background: #eceee9; border-bottom: 2px solid #9a6e1e; padding: 14px 28px; }
  .lay-faixa img { display: block; height: 64px; width: auto; max-width: 100%; object-fit: contain; }
  .lay-titulo { font-family: Georgia, serif; font-weight: normal; color: #5a4410; font-size: 22px; margin: 0 0 14px; }
  .lay-barra { display: none; }
  .ini-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 14px; align-items: start; }
  @supports (-webkit-touch-callout: none) { .pz-in { font-size: 16px !important; } }
  /* Com o editor de texto aberto, o menu fica só com os ícones para sobrar espaço para a folha. */
  @media (min-width: 761px) {
    .lay-compacto { grid-template-columns: 58px minmax(0, 1fr); background: linear-gradient(to right, #eceee9 0 57px, #dcd6c6 57px 58px, #d4dbd4 58px); }
    .lay-compacto .lay-side { padding: 12px 6px; }
    .lay-compacto .lay-nome, .lay-compacto .lay-titulo { display: none; }
    .lay-compacto .lay-sec { font-size: 0; padding: 0; margin: 8px 6px; border-top: 1px solid rgba(154,110,30,0.25); }
    .lay-compacto .lay-item { justify-content: center; padding: 8px 0; font-size: 18px; position: relative; }
    .lay-compacto .lay-badge { position: absolute; top: 0; right: 0; font-size: 9px; padding: 0 4px; }
    .lay-compacto .lay-main { padding: 12px 14px; }
  }
  @media (max-width: 760px) {
    .lay { grid-template-columns: 1fr; background: #d4dbd4; }
    .lay-side { display: none; }
    .lay-main { padding: 0 12px 84px; }
    .lay-faixa { padding: 10px 12px; margin-bottom: 14px; }
    .lay-faixa img { height: auto; width: 100%; }
    .lay-barra { display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; background: #eceee9; border-top: 1px solid rgba(154,110,30,0.3); padding: 6px 4px calc(8px + env(safe-area-inset-bottom)); }
    .lay-barra button { flex: 1; background: none; border: none; color: #9a6e1e; font-size: 11px; font-family: sans-serif; padding: 2px 0; position: relative; cursor: pointer; }
    .lay-barra button span.ic { display: block; font-size: 19px; line-height: 1.3; }
    .lay-barra button.on { font-weight: bold; color: #6a4a10; }
    .lay-barra .lay-badge { position: absolute; top: -2px; left: 54%; font-size: 10px; padding: 0 5px; }
    .lay-mais { position: fixed; right: 8px; bottom: 64px; z-index: 51; background: #fff; border: 1px solid rgba(154,110,30,0.3); border-radius: 12px; padding: 6px; box-shadow: 0 4px 20px rgba(0,0,0,0.15); }
  }
`;

// Menu lateral (computador) e barra de botões embaixo (celular).
function Navegacao({ aba, irPara }) {
  const { comPrazo, lista, lidas } = useDados();
  const [mais, setMais] = useState(false);
  const urgentes = comPrazo.filter(({ pz }) => pz.vencimento && pz.falta >= 0 && pz.falta <= 3).length; // lidas também: ler não cumpre o prazo
  const naoLidas = (lista || []).filter((p) => !lidas[p.id] && !p.cancelada).length;
  const badge = { prazos: urgentes, publicacoes: naoLidas };
  const ativo = (id) => aba === id || (id === "documentos" && aba === "documentos");
  const ir = (id) => { setMais(false); irPara(id); };
  return (
    <>
      <aside className="lay-side">
        {MENU.map((m, i) => m.sec
          ? <div key={i} className="lay-sec">{m.sec}</div>
          : <button key={m.id} className={`lay-item${ativo(m.id) && m.id !== "kit" ? " on" : ""}`} onClick={() => ir(m.id)} title={m.nome}>
              <span>{m.icone}<span className="lay-nome"> {m.nome}</span></span>{badge[m.id] > 0 && <span className="lay-badge">{badge[m.id]}</span>}
            </button>)}
      </aside>
      <nav className="lay-barra">
        {BARRA.map((id) => { const m = MENU.find((x) => x.id === id); return (
          <button key={id} className={ativo(id) ? "on" : ""} onClick={() => ir(id)}>
            <span className="ic">{m.icone}</span>{m.nome}{badge[id] > 0 && <span className="lay-badge">{badge[id]}</span>}
          </button>); })}
        <button className={["kit", "texto", "conversor", "reels"].includes(aba) || mais ? "on" : ""} onClick={() => setMais(!mais)}><span className="ic">☰</span>Mais</button>
      </nav>
      {mais && (
        <div className="lay-mais">
          {MENU.filter((m) => m.id && !BARRA.includes(m.id)).map((m) => (
            <button key={m.id} className="lay-item" onClick={() => ir(m.id)}>{m.icone} {m.nome}</button>
          ))}
        </div>
      )}
    </>
  );
}

export default function App() {
  const [autenticado, setAutenticado] = useState(false);
  const [aba, setAba] = useState("inicio");
  const [conversorModo, setConversorModo] = useState("img-pdf");
  // As telas já abertas continuam montadas (só escondidas): trocar pelo menu não perde o arquivo.
  const [abertas, setAbertas] = useState(["inicio"]);
  const [pedidoConversor, setPedidoConversor] = useState(null); // { id, modo, arquivos? }
  const [recebidoEditor, setRecebidoEditor] = useState(null); // { id, file }
  useEffect(() => { setAbertas((a) => (a.includes(aba) ? a : [...a, aba])); }, [aba]);
  const [senha, setSenha] = useState("");
  const [erroSenha, setErroSenha] = useState(false);
  const [tipo, setTipo] = useState(null);
  const [texto, setTexto] = useState("");
  const [dados, setDados] = useState(null);
  const [fin, setFin] = useState(finInicial);
  const [etapa, setEtapa] = useState("tipo");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [documento, setDocumento] = useState(null);
  // Contrato: o valor da parcela é calculado sozinho até a pessoa digitar outro valor.
  const [parcelaManual, setParcelaManual] = useState(false);
  // Kit do cliente: vários documentos com os mesmos dados.
  const [kit, setKit] = useState(null); // lista de tipos, ou null (um documento só)
  const [kitSel, setKitSel] = useState(KIT_PADRAO);
  const [kitDocs, setKitDocs] = useState([]);
  const [progressoKit, setProgressoKit] = useState("");

  // Sessão vencida no meio do uso: pede a senha numa janela por cima, sem fechar o que está aberto.
  const [expirada, setExpirada] = useState(false);

  // Mantém o acesso ao recarregar a página enquanto a sessão (cookie) for válida
  useEffect(() => {
    fetch("/api/login").then((r) => r.ok && setAutenticado(true)).catch(() => {});
  }, []);

  // Qualquer rota /api (menos o login) que responder 401 abre a janela de senha.
  useEffect(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const res = await original(...args);
      const url = String(args[0]?.url ?? args[0] ?? "");
      if (res.status === 401 && /(^|\/)api\//.test(url) && !/api\/login/.test(url)) setExpirada(true);
      return res;
    };
    return () => { window.fetch = original; };
  }, []);

  async function verificarSenha() {
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senha }),
      });
      if (res.status === 429) throw new Error("Muitas tentativas erradas. Aguarde uma hora e tente de novo.");
      if (!res.ok) throw new Error();
      // Confere se o navegador guardou o acesso (cookie). Sem isso, todas as funções dariam "sessão expirada".
      const conferido = await fetch("/api/login").catch(() => null);
      if (!conferido?.ok) throw new Error("Senha certa, mas o navegador não guardou o acesso. Permita cookies para este site (ou saia da janela anônima) e tente de novo.");
      setAutenticado(true);
      setExpirada(false);
      setErroSenha(false);
      setSenha("");
    } catch (e) {
      setErroSenha(/^(Muitas|Senha certa)/.test(e?.message || "") ? e.message : true);
      setSenha("");
    }
  }

  if (!autenticado) {
    return (
      <>
        <link href="https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400;0,700&family=DM+Sans:wght@400;500&display=swap" rel="stylesheet" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
        <div style={{ minHeight: "100vh", background: "#d4dbd4", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px 16px" }}>
          <div style={{ textAlign: "center", width: "100%" }}>

            {/* Logo */}
            <div style={{ maxWidth: 420, margin: "0 auto 28px" }}>
              <img src={logo} alt="Luiz Claudio Guimarães Rehem de Matos" style={{ width: "100%", maxWidth: 760, display: "block", margin: "0 auto" }} />
            </div>
            <div style={{ width: 48, height: 1, background: "#1a1a1a", margin: "0 auto 32px" }} />

            {/* Campo e botão — max 340px */}
            <div style={{ maxWidth: 340, margin: "0 auto", textAlign: "left" }}>
              <label style={{ display: "block", fontFamily: "'DM Sans', sans-serif", fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: "#9a6e1e", marginBottom: 8 }}>Senha de acesso</label>
              <input
                type="password"
                value={senha}
                onChange={(e) => { setSenha(e.target.value); setErroSenha(false); }}
                onKeyDown={(e) => e.key === "Enter" && verificarSenha()}
                placeholder="Digite sua senha"
                style={{ width: "100%", boxSizing: "border-box", padding: "14px 16px", borderRadius: 8, border: erroSenha ? "1px solid #c0392b" : "1px solid rgba(130,90,20,0.3)", background: "rgba(255,255,255,0.08)", color: "#1a1a1a", fontFamily: "'DM Sans', sans-serif", fontSize: 14, outline: "none", marginBottom: 4 }}
              />
              {erroSenha && <p style={{ color: "#c0392b", fontSize: 12, fontFamily: "'DM Sans', sans-serif", margin: "6px 0 0" }}>{typeof erroSenha === "string" ? erroSenha : "Senha incorreta. Tente novamente."}</p>}
              <button
                onClick={verificarSenha}
                style={{ width: "100%", marginTop: 12, padding: "14px", borderRadius: 8, border: "1px solid rgba(130,90,20,0.4)", background: "rgba(130,90,20,0.15)", color: "#9a6e1e", fontFamily: "'DM Sans', sans-serif", fontSize: 14, fontWeight: 500, cursor: "pointer", letterSpacing: "0.08em" }}
              >
                Entrar
              </button>
            </div>

          </div>
        </div>
      </>
    );
  }

  // Muda um campo do contrato e recalcula a parcela (enquanto não foi digitada à mão).
  function mudarFin(chave, valor) {
    setFin((p) => {
      const n = { ...p, [chave]: valor };
      if (!parcelaManual) n.valorParcela = calcularParcela(n) || p.valorParcela;
      return n;
    });
  }

  async function extrairDados() {
    if (!texto.trim()) return;
    setCarregando(true); setErro("");
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ max_tokens: 1000, messages: [{ role: "user", content: EXTRACTION_PROMPT + "\n\n" + texto }] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
      const parsed = JSON.parse((data.content?.[0]?.text || "{}").replace(/```json|```/g, "").trim());
      setDados(parsed);
      setEtapa("revisao");
    } catch (e) { setErro("Erro ao extrair dados" + (e?.message && !(e instanceof SyntaxError) ? ` (${e.message})` : "") + ". Verifique o texto e tente novamente."); }
    finally { setCarregando(false); }
  }

  async function gerarUm(t) {
    const res = await fetch("/api/gerar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo: t, dados, financeiro: fin }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Erro ao gerar documento");
    }
    return { blob: await res.blob(), nome: `${NOMES_ARQUIVO[t] || "Documento_"}${(dados.nome || "").trim().replace(/\s+/g, "_")}` };
  }

  function etapaAnteriorAoGerar() {
    return precisaExtras ? "extras" : precisaFin ? "financeiro" : "revisao";
  }

  async function gerarDoc() {
    if (kit) return gerarKit();
    setEtapa("gerando");
    try {
      setDocumento(await gerarUm(tipo));
      setEtapa("pronto");
    } catch (e) {
      setErro("Erro ao gerar documento: " + e.message);
      setEtapa(etapaAnteriorAoGerar());
    }
  }

  async function gerarKit() {
    setEtapa("gerando"); setErro("");
    const docs = [];
    try {
      for (const [i, t] of kit.entries()) {
        const info = DOCUMENTOS.find((d) => d.id === t);
        setProgressoKit(`${i + 1} de ${kit.length}: ${info.title}`);
        docs.push({ tipo: t, titulo: info.title, icone: info.icon, ...(await gerarUm(t)) });
      }
      setKitDocs(docs);
      setEtapa("pronto");
    } catch (e) {
      setErro(`Erro ao gerar ${DOCUMENTOS.find((d) => d.id === kit[docs.length])?.title || "documento"}: ${e.message}`);
      setEtapa(etapaAnteriorAoGerar());
    } finally {
      setProgressoKit("");
    }
  }

  // Volta à escolha do documento mantendo os dados do cliente (não precisa colar de novo).
  function mesmoCliente() {
    setTipo(null); setKit(null); setKitDocs([]); setDocumento(null); setErro("");
    setEtapa("tipo");
  }

  function escolherTipo(id) {
    setTipo(id); setKit(null); setErro("");
    // Habilitação só precisa do nome do cliente: vai direto ao formulário.
    if (id === "habilitacao") { setDados((p) => ({ ...(p || {}), nome: p?.nome || "" })); setFin((p) => ({ ...p, genero: p.genero || "feminino", juizo: p.juizo || "" })); setEtapa("extras"); }
    else setEtapa(dados?.nome ? "revisao" : "input");
  }

  function iniciarKit() {
    if (!kitSel.length) return;
    setKit(DOCS_KIT.map((d) => d.id).filter((id) => kitSel.includes(id)));
    setTipo("kit"); setErro("");
    setEtapa(dados?.nome ? "revisao" : "input");
  }

  function resetar() {
    setTipo(null); setTexto(""); setDados(null); setErro(""); setDocumento(null);
    setKit(null); setKitDocs([]);
    setFin(finInicial());
    setParcelaManual(false);
    setEtapa("tipo");
  }

  // Navegação pelo menu lateral (ou pela barra de baixo, no celular).
  function irPara(id) {
    if (id === "kit") { setAba("documentos"); if (etapa === "tipo" || etapa === "kit") setEtapa("kit"); }
    else if (id === "documentos") { setAba("documentos"); if (etapa === "kit") setEtapa("tipo"); }
    else setAba(id);
    window.scrollTo(0, 0);
  }
  function abrirDocumento(id) {
    if (id === "kit" || id === "outros") return irPara(id === "kit" ? "kit" : "documentos");
    setAba("documentos"); escolherTipo(id); window.scrollTo(0, 0);
  }
  function abrirFerramenta(id) {
    if (id === "texto") return irPara("texto");
    setConversorModo(id); setPedidoConversor({ id: Date.now(), modo: id }); setAba("conversor"); window.scrollTo(0, 0);
  }
  // Manda arquivos de uma tela para outra: destino "texto" (editor) ou uma função do conversor.
  function enviarPara(arquivos, destino) {
    if (!arquivos?.length) return;
    if (destino === "texto") { setRecebidoEditor({ id: Date.now(), file: arquivos[0] }); setAba("texto"); }
    else { setConversorModo(destino); setPedidoConversor({ id: Date.now(), modo: destino, arquivos }); setAba("conversor"); }
    window.scrollTo(0, 0);
  }

  const camposCliente = [
    { key: "nome", label: "Nome completo", full: true },
    { key: "nacionalidade", label: "Nacionalidade (vazio = brasileira/o)" },
    { key: "estado_civil", label: "Estado civil" }, { key: "profissao", label: "Profissão" },
    { key: "rg", label: "RG" }, { key: "orgao_expeditor", label: "Órgão expedidor" },
    { key: "cpf", label: "CPF" },
    { key: "rua", label: "Rua", full: true },
    { key: "numero", label: "Número" }, { key: "bairro", label: "Bairro" },
    { key: "cidade", label: "Cidade" }, { key: "estado", label: "Estado (sigla)" }, { key: "cep", label: "CEP" },
    { key: "email", label: "E-mail", full: true },
  ];

  const tem = (t) => (kit ? kit.includes(t) : tipo === t);
  const precisaFin = tem("contrato");
  const precisaExtras = kit ? kit.some((t) => ESPECIAIS.includes(t)) : [...ESPECIAIS, "habilitacao"].includes(tipo);
  const tipoTemFinanceiro = precisaFin;
  const tipoTemDadosEspeciais = precisaExtras;
  const passosKit = ["Documentos", "Texto", "Dados", precisaFin && "Honorários", precisaExtras && "Extras", "Prévia"].filter(Boolean);
  const steps = kit ? passosKit : tipo === "habilitacao" ? ["Documento","Dados","Prévia"] : tipoTemFinanceiro ? ["Documento","Texto","Dados","Honorários","Prévia"] : tipoTemDadosEspeciais ? ["Documento","Texto","Dados","Extras","Prévia"] : ["Documento","Texto","Dados","Prévia"];
  const etapaIdx = kit ? ({ kit: 0, input: 1, revisao: 2, financeiro: 3, extras: precisaFin ? 4 : 3, gerando: passosKit.length - 2, pronto: passosKit.length - 1 }[etapa] ?? 0) : tipo === "habilitacao" ? ({ tipo: 0, extras: 1, gerando: 1, pronto: 2 }[etapa] ?? 0) : { tipo: 0, input: 1, revisao: 2, financeiro: 3, extras: 3, gerando: tipoTemFinanceiro ? 3 : tipoTemDadosEspeciais ? 3 : 2, pronto: tipoTemFinanceiro ? 4 : tipoTemDadosEspeciais ? 4 : 3 }[etapa] ?? 0;

  return (
    <DadosProvider>
    <style>{CSS_LAYOUT}</style>
    <div className="lay-pagina">
    <header className="lay-faixa"><img src={logo} alt="Luiz Claudio Guimarães Rehem de Matos · Advocacia Estratégica" /></header>
    <div className={"lay" + (aba === "texto" ? " lay-compacto" : "")}>
      <Navegacao aba={aba} irPara={irPara} />
      <main className="lay-main">
      <div style={{ maxWidth: aba === "texto" ? 1480 : aba === "inicio" ? 1240 : 760, margin: "0 auto", width: "100%" }}>

        {TITULOS[aba] && <h1 className="lay-titulo">{TITULOS[aba]}</h1>}

        {aba === "inicio" && <Inicio irPara={irPara} abrirDocumento={abrirDocumento} abrirFerramenta={abrirFerramenta} />}

        {abertas.includes("prazos") && (
          <div hidden={aba !== "prazos"} style={{ background: "rgba(255,255,255,0.5)", border: "1px solid rgba(0,0,0,0.1)", borderRadius: 16, padding: "20px 18px", boxShadow: "0 2px 20px rgba(0,0,0,0.08)" }}>
            <Suspense fallback={carregandoAba}><Publicacoes modo="prazos" onIrPara={irPara} /></Suspense>
          </div>
        )}

        {abertas.includes("publicacoes") && (
          <div hidden={aba !== "publicacoes"} style={{ background: "rgba(255,255,255,0.5)", border: "1px solid rgba(0,0,0,0.1)", borderRadius: 16, padding: "24px 20px", backdropFilter: "blur(10px)", boxShadow: "0 2px 20px rgba(0,0,0,0.08)" }}>
            <Suspense fallback={carregandoAba}><Publicacoes modo="publicacoes" onIrPara={irPara} onAbrirCalculadora={() => irPara("prazos")} /></Suspense>
          </div>
        )}

        {abertas.includes("conversor") && (
          <div hidden={aba !== "conversor"} style={{ background: "rgba(255,255,255,0.5)", border: "1px solid rgba(0,0,0,0.1)", borderRadius: 16, padding: "24px 20px", backdropFilter: "blur(10px)", boxShadow: "0 2px 20px rgba(0,0,0,0.08)" }}>
            <Suspense fallback={carregandoAba}><Conversor modoInicial={conversorModo} pedido={pedidoConversor} onAbrirNoEditor={(f) => enviarPara([f], "texto")} /></Suspense>
          </div>
        )}

        {abertas.includes("reels") && (
          <div hidden={aba !== "reels"}>
            <Suspense fallback={carregandoAba}><Reels /></Suspense>
          </div>
        )}

        {abertas.includes("texto") && (
          <div hidden={aba !== "texto"}>
            <Suspense fallback={carregandoAba}><EditorTexto recebido={recebidoEditor} onEnviar={enviarPara} /></Suspense>
          </div>
        )}

        {aba === "documentos" && <>
        {etapa !== "tipo" && (
          <div style={{ display: "flex", justifyContent: "center", gap: 6, marginBottom: 28, flexWrap: "wrap" }}>
            {steps.map((s, i) => (
              <div key={s} style={{ padding: "5px 14px", borderRadius: 20, fontSize: 12, fontFamily: "sans-serif", background: i < etapaIdx ? "#4a7a4a" : i === etapaIdx ? GOLD : "rgba(0,0,0,0.08)", color: i <= etapaIdx ? "#fff" : "#888888", transition: "all 0.3s" }}>
                {i < etapaIdx ? "✓ " : ""}{s}
              </div>
            ))}
          </div>
        )}

        <div style={{ background: "rgba(255,255,255,0.5)", border: "1px solid rgba(0,0,0,0.1)", borderRadius: 16, padding: "24px 20px", backdropFilter: "blur(10px)", boxShadow: "0 2px 20px rgba(0,0,0,0.08)" }}>

          {etapa === "tipo" && (
            <>
              {dados?.nome && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", background: "rgba(74,122,74,0.10)", border: "1px solid rgba(74,122,74,0.3)", borderRadius: 10, padding: "10px 14px", marginBottom: 18, fontFamily: "sans-serif", fontSize: 13, color: "#2f5a2f" }}>
                  <span>👤 Cliente: <b>{dados.nome}</b> — os dados já preenchidos serão usados.</span>
                  <button onClick={resetar} style={{ background: "none", border: "none", padding: 0, color: GOLD, cursor: "pointer", fontSize: 13, textDecoration: "underline" }}>trocar de cliente</button>
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
                {[...DOCUMENTOS, { id: "kit", icon: "🗂️", title: "Pacote de documentos", desc: "Marque os documentos (ex.: procuração, contrato e justiça gratuita) e preencha os dados do cliente uma vez só." }].map((op) => (
                  <button key={op.id} onClick={() => (op.id === "kit" ? setEtapa("kit") : escolherTipo(op.id))}
                    style={{ background: "rgba(255,255,255,0.7)", border: "1px solid rgba(90,122,90,0.25)", borderRadius: 14, padding: "24px 16px", cursor: "pointer", textAlign: "center", color: "#2a2a2a", fontFamily: "Georgia, serif" }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = GOLD}
                    onMouseLeave={e => e.currentTarget.style.borderColor = "rgba(201,168,76,0.25)"}>
                    <div style={{ fontSize: 36, marginBottom: 10 }}>{op.icon}</div>
                    <div style={{ fontSize: 16, fontWeight: "bold", marginBottom: 8, color: GOLD }}>{op.title}</div>
                    <div style={{ fontSize: 12, color: "#555555", fontFamily: "sans-serif", lineHeight: 1.5 }}>{op.desc}</div>
                  </button>
                ))}
              </div>
            </>
          )}

          {etapa === "kit" && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <label style={{ ...sLabel, margin: 0 }}>Quais documentos você quer gerar?</label>
                <button onClick={() => setEtapa("tipo")} style={{ background: "none", border: "none", color: "#666666", cursor: "pointer", fontSize: 13, fontFamily: "sans-serif" }}>← Voltar</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8 }}>
                {DOCS_KIT.map((d) => {
                  const marcado = kitSel.includes(d.id);
                  return (
                    <label key={d.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", borderRadius: 10, cursor: "pointer", fontFamily: "sans-serif", fontSize: 14,
                      border: marcado ? `1px solid ${GOLD}` : "1px solid rgba(0,0,0,0.12)", background: marcado ? "rgba(154,110,30,0.10)" : "rgba(255,255,255,0.6)" }}>
                      <input type="checkbox" checked={marcado} onChange={(e) => setKitSel((k) => (e.target.checked ? [...k, d.id] : k.filter((x) => x !== d.id)))} />
                      <span style={{ fontSize: 20 }}>{d.icon}</span>{d.title}
                    </label>
                  );
                })}
              </div>
              <button onClick={iniciarKit} disabled={!kitSel.length} style={{ ...sBtn(!kitSel.length), marginTop: 20 }}>
                {kitSel.length ? `Próximo: dados do cliente (${kitSel.length} documento${kitSel.length > 1 ? "s" : ""}) →` : "Marque pelo menos um documento"}
              </button>
            </>
          )}
          {etapa === "input" && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <label style={{ ...sLabel, margin: 0 }}>Texto recebido do cliente (WhatsApp)</label>
                <button onClick={() => setEtapa(kit ? "kit" : "tipo")} style={{ background: "none", border: "none", color: "#666666", cursor: "pointer", fontSize: 13, fontFamily: "sans-serif" }}>← Voltar</button>
              </div>
              <textarea value={texto} onChange={(e) => setTexto(e.target.value)}
                placeholder="Cole aqui a mensagem do cliente com os dados pessoais..."
                style={{ width: "100%", minHeight: 200, background: "rgba(0,0,0,0.06)", border: "1px solid rgba(90,122,90,0.3)", borderRadius: 10, color: "#2a2a2a", fontSize: 14, padding: 16, fontFamily: "sans-serif", resize: "vertical", outline: "none", lineHeight: 1.6, boxSizing: "border-box" }} />
              {erro && <p style={{ color: "#e05050", fontSize: 13, marginTop: 8, fontFamily: "sans-serif" }}>{erro}</p>}
              <button onClick={extrairDados} disabled={carregando || !texto.trim()} style={sBtn(carregando || !texto.trim())}>
                {carregando ? "⚙️  Extraindo dados..." : "Extrair Dados →"}
              </button>
            </>
          )}

          {etapa === "revisao" && dados && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <span style={{ ...sLabel, margin: 0 }}>Confirme os dados do cliente</span>
                <button onClick={() => setEtapa("input")} style={{ background: "none", border: "none", color: "#666666", cursor: "pointer", fontSize: 13, fontFamily: "sans-serif" }}>← Voltar</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
                {camposCliente.map(({ key, label, full }) => (
                  <Campo key={key} label={label} full={full} value={dados[key]} onChange={(v) => setDados(p => ({ ...p, [key]: v }))} />
                ))}
              </div>
              {/* Gênero: faz a qualificação concordar ("brasileira, casada" ou "brasileiro, casado"). */}
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", marginTop: 12, fontFamily: "sans-serif", fontSize: 14 }}>
                <span style={{ ...sLabel, margin: 0 }}>Cliente</span>
                {[["feminino", "Mulher"], ["masculino", "Homem"]].map(([v, t]) => (
                  <label key={v} style={{ cursor: "pointer", display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="radio" name="genero-cliente" checked={dados.genero === v} onChange={() => { setDados((p) => ({ ...p, genero: v })); setFin((p) => ({ ...p, genero: v })); }} />{t}
                  </label>
                ))}
                {!dados.genero && <span style={{ color: "#8a5a10", fontSize: 12 }}>Escolha para o documento não sair com "brasileiro(a)".</span>}
              </div>
              {erro && <p style={{ color: "#e05050", fontSize: 13, marginTop: 12, fontFamily: "sans-serif" }}>{erro}</p>}
              <button onClick={() => precisaFin ? setEtapa("financeiro") : precisaExtras ? setEtapa("extras") : gerarDoc()} style={{ ...sBtn(false), marginTop: 24 }}>
                {precisaFin ? "Próximo: Honorários →" : precisaExtras ? "Próximo: Dados Extras →" : kit ? `📦  Gerar os ${kit.length} documentos →` : `${DOCUMENTOS.find((d) => d.id === tipo)?.icon || "📄"}  Gerar ${DOCUMENTOS.find((d) => d.id === tipo)?.title || "Documento"} →`}
              </button>
            </>
          )}

          {etapa === "financeiro" && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <span style={{ ...sLabel, margin: 0 }}>Dados financeiros do contrato</span>
                <button onClick={() => setEtapa("revisao")} style={{ background: "none", border: "none", color: "#666666", cursor: "pointer", fontSize: 13, fontFamily: "sans-serif" }}>← Voltar</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
                <SecTitle>Processo</SecTitle>
                <Campo label="Número do processo" full value={fin.numeroProcesso} onChange={(v) => setFin(p => ({ ...p, numeroProcesso: v }))} placeholder="0000000-00.0000.0.00.0000" />

                <SecTitle>Honorários</SecTitle>
                <Campo label="Valor total (ex: R$ 10.000,00)" inputMode="decimal" value={fin.valorTotal} onChange={(v) => mudarFin("valorTotal", v)} onBlur={(v) => setFin((p) => ({ ...p, valorTotal: formatarMoeda(v) }))} />
                <Campo label="Valor da entrada" inputMode="decimal" value={fin.valorEntrada} onChange={(v) => mudarFin("valorEntrada", v)} onBlur={(v) => setFin((p) => ({ ...p, valorEntrada: formatarMoeda(v) }))} placeholder="R$ 0,00" />
                <Campo label="Nº de parcelas restantes" inputMode="numeric" value={fin.numParcelasRestantes} onChange={(v) => mudarFin("numParcelasRestantes", v.replace(/\D/g, ""))} placeholder="5" />
                <div>
                  <Campo label={parcelaManual ? "Valor de cada parcela" : "Valor de cada parcela (calculado)"} inputMode="decimal" value={fin.valorParcela} onChange={(v) => { setParcelaManual(true); setFin((p) => ({ ...p, valorParcela: v })); }} onBlur={(v) => setFin((p) => ({ ...p, valorParcela: formatarMoeda(v) }))} placeholder="R$ 1.000,00" />
                  {parcelaManual && calcularParcela(fin) && <button onClick={() => { setParcelaManual(false); setFin((p) => ({ ...p, valorParcela: calcularParcela(p) })); }} style={{ background: "none", border: "none", padding: 0, marginTop: 4, color: GOLD, cursor: "pointer", fontSize: 12, fontFamily: "sans-serif", textDecoration: "underline" }}>calcular de novo</button>}
                </div>
                <Campo label="Data da entrada" inputMode="numeric" value={fin.dataEntrada} onChange={(v) => setFin(p => ({ ...p, dataEntrada: v }))} onBlur={(v) => setFin((p) => ({ ...p, dataEntrada: formatarData(v) }))} placeholder="dd/mm/aaaa" />
                <Campo label="Vencimento da 1ª parcela" opcional inputMode="numeric" value={fin.dataPrimeiraParcela} onChange={(v) => setFin(p => ({ ...p, dataPrimeiraParcela: v }))} onBlur={(v) => setFin((p) => ({ ...p, dataPrimeiraParcela: formatarData(v) }))} placeholder={cronograma(fin).primeiraAuto ? `${cronograma(fin).primeiraAuto} (um mês após a entrada)` : "dd/mm/aaaa"} />
                <Campo label="Percentual de êxito" full value={fin.percentualExito} onChange={(v) => setFin(p => ({ ...p, percentualExito: v }))} />


              </div>
              {(() => {
                const c = cronograma(fin);
                if (!c.itens.length) return null;
                const qtd = parseInt(fin.numParcelasRestantes) || 0;
                const entradaQueFecha = c.total && qtd ? Math.round((c.total - numeroBR(fin.valorParcela) * qtd) * 100) / 100 : 0;
                return (
                  <div style={{ marginTop: 18, fontFamily: "sans-serif", fontSize: 13 }}>
                    <label style={sLabel}>Como fica a tabela de pagamento</label>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "4px 20px", background: "rgba(255,255,255,0.6)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8, padding: "10px 12px" }}>
                      {c.itens.map((it) => (
                        <div key={it.rotulo} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <span style={{ color: "#555", whiteSpace: "nowrap" }}>{it.rotulo}</span><span style={{ whiteSpace: "nowrap" }}><b>{moedaBR(it.valor)}</b> {it.data && <span style={{ color: "#777" }}>{it.data}</span>}</span>
                        </div>
                      ))}
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, borderTop: "1px solid rgba(0,0,0,0.1)", paddingTop: 4 }}>
                        <span style={{ color: "#555" }}>Soma</span><b>{moedaBR(c.soma)}</b>
                      </div>
                    </div>
                    {c.total > 0 && Math.abs(c.diferenca) >= 0.01 && (
                      <div style={{ marginTop: 8, background: "#fdf3dc", border: "1px solid #e4cf9c", borderRadius: 8, padding: "8px 12px", color: "#5a4210" }}>
                        ⚠️ A soma ({moedaBR(c.soma)}) não bate com o valor total ({moedaBR(c.total)}): {c.diferenca > 0 ? "faltam" : "sobram"} {moedaBR(Math.abs(c.diferenca))}.
                        {entradaQueFecha > 0 && numeroBR(fin.valorEntrada) > 0 && <> <button onClick={() => setFin((p) => ({ ...p, valorEntrada: moedaBR(entradaQueFecha) }))} style={{ background: "none", border: "none", padding: 0, color: GOLD, cursor: "pointer", fontSize: 13, textDecoration: "underline" }}>Ajustar a entrada para {moedaBR(entradaQueFecha)}</button></>}
                      </div>
                    )}
                  </div>
                );
              })()}
              {erro && <p style={{ color: "#e05050", fontSize: 13, marginTop: 12, fontFamily: "sans-serif" }}>{erro}</p>}
              <button onClick={() => (kit && precisaExtras ? setEtapa("extras") : gerarDoc())} style={{ ...sBtn(false), marginTop: 24 }}>
                {kit ? (precisaExtras ? "Próximo: Dados Extras →" : `📦  Gerar os ${kit.length} documentos →`) : "⚖️  Gerar Contrato →"}
              </button>
            </>
          )}

          {etapa === "extras" && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <span style={{ ...sLabel, margin: 0 }}>{tipo === "habilitacao" ? "Dados da habilitação" : "Dados adicionais"}</span>
                <button onClick={() => setEtapa(tipo === "habilitacao" ? "tipo" : kit && precisaFin ? "financeiro" : "revisao")} style={{ background: "none", border: "none", color: "#666666", cursor: "pointer", fontSize: 13, fontFamily: "sans-serif" }}>← Voltar</button>
              </div>
              {tem("amaisa") && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
                  <SecTitle>Dados da União Estável</SecTitle>
                  <Campo label="Data de início da união" value={fin.dataUniao || ""} onChange={(v) => setFin(p => ({ ...p, dataUniao: v }))} placeholder="dd/mm/aaaa" />
                  <SecTitle>Dados do Preso</SecTitle>
                  <Campo label="Nome completo do preso" full value={fin.nomePreso || ""} onChange={(v) => setFin(p => ({ ...p, nomePreso: v }))} />
                  <Campo label="RG do preso" value={fin.rgPreso || ""} onChange={(v) => setFin(p => ({ ...p, rgPreso: v }))} />
                  <Campo label="Órgão expedidor (ex: SSP/SP)" value={fin.orgaoPreso || ""} onChange={(v) => setFin(p => ({ ...p, orgaoPreso: v }))} placeholder="SSP/SP" />
                  <Campo label="CPF do preso" value={fin.cpfPreso || ""} onChange={(v) => setFin(p => ({ ...p, cpfPreso: v }))} />
                  <Campo label="Local de detenção" full value={fin.localDetencao || ""} onChange={(v) => setFin(p => ({ ...p, localDetencao: v }))} placeholder="CDP de Chácara Belém I, São Paulo" />
                  <Campo label="Matrícula" value={fin.matricula || ""} onChange={(v) => setFin(p => ({ ...p, matricula: v }))} />
                </div>
              )}
              {tem("proprietario") && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
                  <SecTitle>Endereço do Imóvel Alugado</SecTitle>
                  <Campo label="Endereço completo do imóvel" full value={fin.enderecoImovel || ""} onChange={(v) => setFin(p => ({ ...p, enderecoImovel: v }))} placeholder="Rua Exemplo, 123, Bairro, São Paulo – SP, CEP 00000-000" />
                  <SecTitle>Dados do Locatário (Cliente)</SecTitle>
                  <Campo label="Nome do locatário" full value={fin.nomeLocatario || ""} onChange={(v) => setFin(p => ({ ...p, nomeLocatario: v }))} />
                  <Campo label="CPF do locatário" value={fin.cpfLocatario || ""} onChange={(v) => setFin(p => ({ ...p, cpfLocatario: v }))} />
                </div>
              )}
              {tipo === "habilitacao" && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
                  <SecTitle>Cliente</SecTitle>
                  <Campo label="Nome completo do cliente" full value={dados?.nome || ""} onChange={(v) => setDados((p) => ({ ...p, nome: v }))} />
                  <label style={{ ...sLabel, gridColumn: "1 / -1", display: "flex", gap: 16, alignItems: "center" }}>
                    <span>Cliente é:</span>
                    {[["feminino", "Mulher (\"qualificada\")"], ["masculino", "Homem (\"qualificado\")"]].map(([v, t]) => (
                      <label key={v} style={{ display: "flex", gap: 6, alignItems: "center", fontWeight: "normal", cursor: "pointer" }}>
                        <input type="radio" name="genero" checked={(fin.genero || "feminino") === v} onChange={() => setFin((p) => ({ ...p, genero: v }))} />{t}
                      </label>
                    ))}
                  </label>
                  <SecTitle>Processo</SecTitle>
                  <Campo label="Juízo (competência)" full value={fin.juizo || ""} onChange={(v) => setFin((p) => ({ ...p, juizo: v }))} placeholder="AO JUÍZO DA 1ª VARA DO JUIZADO ESPECIAL CÍVEL - JEC CENTRAL - VERGUEIRO DA COMARCA DE SÃO PAULO – SP" />
                  <Campo label="Número do processo" full value={fin.numeroProcesso || ""} onChange={(v) => setFin((p) => ({ ...p, numeroProcesso: v }))} placeholder="0000000-00.0000.0.00.0000" />
                </div>
              )}
              {tem("revogacao") && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12 }}>
                  <SecTitle>Dados da Revogação</SecTitle>
                  <Campo label="Número do processo" full value={fin.numeroProcesso || ""} onChange={(v) => setFin(p => ({ ...p, numeroProcesso: v }))} placeholder="0000000-00.0000.0.00.0000" />
                </div>
              )}
              {erro && <p style={{ color: "#e05050", fontSize: 13, marginTop: 12, fontFamily: "sans-serif" }}>{erro}</p>}
              {(() => {
                const faltando = tipo === "habilitacao" && (!dados?.nome?.trim() || !fin.juizo?.trim() || !fin.numeroProcesso?.trim());
                return <button onClick={gerarDoc} disabled={faltando} title={faltando ? "Preencha nome, juízo e número do processo" : ""} style={{ ...sBtn(faltando), marginTop: 24 }}>{kit ? `📦  Gerar os ${kit.length} documentos` : "📄  Gerar Documento"} →</button>;
              })()}
            </>
          )}

          {etapa === "gerando" && (
            <div style={{ textAlign: "center", padding: "32px 0" }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>⚙️</div>
              <p style={{ color: "#555555", fontFamily: "sans-serif" }}>{kit ? `Gerando os documentos… ${progressoKit}` : "Gerando documento..."}</p>
            </div>
          )}

          {etapa === "pronto" && kit && kitDocs.length > 0 && (
            <KitPronto onEnviar={enviarPara} docs={kitDocs} cliente={dados?.nome || "cliente"} onVoltar={() => setEtapa(etapaAnteriorAoGerar())} onNovo={resetar} onMesmoCliente={mesmoCliente} />
          )}
          {etapa === "pronto" && !kit && documento && (
            <PreviaDocumento
              blob={documento.blob}
              nomeArquivo={documento.nome}
              titulo={tipo === "procuracao" ? "Procuração" : tipo === "contrato" ? "Contrato de Honorários" : tipo === "habilitacao" ? "Pedido de Habilitação" : "Documento"}
              onVoltar={() => setEtapa(etapaAnteriorAoGerar())}
              onNovo={resetar}
              onMesmoCliente={tipo === "habilitacao" && !dados?.cpf ? undefined : mesmoCliente}
              onEnviar={enviarPara}
            />
          )}
        </div>
        </>}

      </div>
      <footer className="lay-rodape">Os documentos ficam neste navegador. Textos enviados à IA (Anthropic) não são usados para treinar modelos.</footer>
      </main>
    </div>
    </div>
    {expirada && (
      <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 1000 }}>
        <div style={{ background: "#f4f6f4", borderRadius: 12, padding: 24, width: "100%", maxWidth: 360, fontFamily: "'DM Sans', sans-serif", boxShadow: "0 8px 30px rgba(0,0,0,0.25)" }}>
          <p style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 600, color: "#1a1a1a" }}>Sua sessão expirou</p>
          <p style={{ margin: "0 0 14px", fontSize: 13, color: "#555" }}>O acesso vale 12 horas. Digite a senha para continuar; o que está aberto não se perde.</p>
          <input type="password" autoFocus value={senha} onChange={(e) => { setSenha(e.target.value); setErroSenha(false); }} onKeyDown={(e) => e.key === "Enter" && verificarSenha()} placeholder="Digite sua senha" style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 8, border: erroSenha ? "1px solid #c0392b" : "1px solid rgba(130,90,20,0.3)", fontSize: 14, outline: "none" }} />
          {erroSenha && <p style={{ color: "#c0392b", fontSize: 12, margin: "6px 0 0" }}>{typeof erroSenha === "string" ? erroSenha : "Senha incorreta. Tente novamente."}</p>}
          <button onClick={verificarSenha} style={{ width: "100%", marginTop: 12, padding: 12, borderRadius: 8, border: "1px solid rgba(130,90,20,0.4)", background: "rgba(130,90,20,0.15)", color: "#9a6e1e", fontSize: 14, fontWeight: 500, cursor: "pointer" }}>Entrar</button>
        </div>
      </div>
    )}
    </DadosProvider>
  );
}
