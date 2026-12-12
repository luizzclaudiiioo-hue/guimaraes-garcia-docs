# Guimarães — Gerador de Documentos

App para geração automática de Procurações e Contratos de Honorários.

## Como publicar na Vercel

1. Faça upload desta pasta para um repositório no GitHub
2. Acesse vercel.com e importe o repositório
3. Em "Environment Variables", adicione:
   - Nome: `ANTHROPIC_API_KEY`
   - Valor: sua chave da Anthropic (sk-ant-...)
   - `VITE_SENHA_1` e `VITE_SENHA_2` (ou `SENHA_1` e `SENHA_2`): senhas de acesso ao app
   - Opcional: `SEGREDO_SESSAO`, texto aleatório usado para assinar a sessão de login
4. Clique em Deploy

As senhas são conferidas apenas no servidor (`api/login.js`). Nunca use
`import.meta.env.VITE_SENHA_*` no código de `src/`: o Vite embutiria a senha no site.

## Como rodar localmente

```bash
npm install
npm run dev
```

Acesse http://localhost:5173

## Conversor de arquivos

A aba **🔄 Converter** faz as conversões do dia a dia:

- **JPG → PDF**: junta fotos e prints (JPG, PNG, WEBP) num PDF, uma imagem por página
  (A4 com margem, ou página do tamanho da imagem); dá para mudar a ordem antes. Fotos de
  celular saem na posição certa.
- **PDF → JPG**: cada página vira uma imagem (100, 200 ou 300 dpi); com várias páginas,
  baixa um `.zip`.
- **Word → PDF**: gera o PDF de arquivos `.docx` no servidor (`api/pdf.js`), o mesmo
  motor do "Baixar PDF" do gerador de documentos, com as imagens do documento (no
  cabeçalho, no texto ou flutuantes). Fotos pesadas são reduzidas a 300 dpi antes do envio,
  para caber no limite de 4,5 MB da Vercel.
- **PDF → Word**: por padrão, cada página entra no `.docx` como imagem, idêntica ao PDF
  (timbre, carimbos, assinaturas). A opção "Texto editável" monta o texto com negrito,
  itálico, tamanhos, alinhamento, recuos, tabelas, imagens e campos de formulário
  preenchidos; páginas escaneadas entram como imagem.

E as ferramentas de PDF:

- **Juntar**: vários PDFs (e fotos/prints) num PDF só, na ordem da lista.
- **Comprimir**: reduz as fotos e digitalizações dentro do PDF (níveis leve, recomendada,
  forte e máxima) sem mexer no texto. Com "Chegar a até X MB", tenta do nível mais leve
  ao mais forte até caber; se nem assim couber e a opção estiver marcada, transforma as
  páginas em imagem. Mostra o tamanho antes e depois.
- **Separar**: extrai páginas por intervalo (`1-3, 5, 8-`), juntas ou um arquivo por
  intervalo; divide a cada N páginas; ou em partes de até X MB (útil para o limite de
  envio dos tribunais). Várias partes são baixadas num `.zip`.
- **Girar**: miniaturas das páginas; clique para girar cada uma, ou gire todas.
- **Numerar**: "Página 1 de 10", "1", "1/10" ou "Fls. 1", na posição escolhida, começando
  em qualquer número e, se quiser, sem numerar a capa. Funciona em páginas deitadas.

**Várias modificações no mesmo documento:** depois de cada etapa aparece "Fazer outra
modificação neste arquivo", que leva o resultado direto para outra função (por exemplo,
Juntar → Numerar → Comprimir), sem escolher o arquivo de novo; o app mostra as etapas já
feitas. Ao trocar de função, os arquivos que servem para ela continuam na lista. Com
"Baixar o resultado automaticamente" desmarcado, nada é baixado nas etapas
intermediárias: o resultado final é baixado no botão ⬇.

PDFs protegidos contra edição entram como imagem (com aviso). Se o PDF tiver assinatura
digital, o app avisa que o arquivo novo não mantém a validade da assinatura.

Nenhuma conversão usa IA. Tudo, menos Word → PDF, acontece no navegador, sem enviar o
arquivo ao servidor. Código: `src/Conversor.jsx`, `src/conversoes.js` e
`src/ferramentasPdf.js`.

## Editor de Texto

Além do gerador de documentos e das publicações, o app tem um editor de texto:

- **📝 Texto** (estilo Word): interface com faixa de opções (Arquivo, Página Inicial,
  Inserir, Layout, Referências, Revisão, Exibir), zoom e fundo escuro em volta da
  página; fonte padrão Arial Narrow 11; página A4, Ofício ou Carta (retrato ou paisagem) com
  margens ajustáveis; cabeçalho, rodapé e número de página ("Página X de Y"),
  com opção de primeira página diferente (timbre só na folha de rosto);
  **Exportar PDF / Imprimir** com as páginas montadas como no Word (cabeçalho e
  rodapé em cada página, 1ª página diferente, "Página X de Y", notas no pé da
  própria página e sumário com os números de página exatos);
  **régua** como a do Word (recuo da 1ª linha, deslocado, esquerdo e direito; clique
  cria tabulação, Tab no texto avança até ela) e **quebras de seção** com páginas em
  paisagem no meio do documento (para quadros e tabelas largas), no .docx e no PDF;
  marcação de onde cada página termina; entrelinhas, espaço depois do parágrafo e
  recuo da primeira linha; negrito, itálico, fontes, cores, títulos, listas
  em vários níveis (Tab / Shift+Tab; formatos 1. 1.1. 1.1.1., 1. a) i), I. A. 1.),
  bordas e sombreamento de parágrafo, pincel de formatação, data por extenso,
  links e localizar e substituir (Ctrl+F / Ctrl+H). Atalhos do Word: Ctrl+B/I/U,
  Ctrl+L/E/R/J (alinhamento), Ctrl+] e Ctrl+[ (tamanho), Ctrl+Enter (quebra de página),
  Tab / Shift+Tab (tabulação, níveis de lista e células de tabela), Ctrl+P (imprimir).
  - **Tabelas**: seletor de tamanho, menu do botão direito (inserir/excluir linhas
    e colunas, mesclar arrastando, dividir, bordas, sombreamento), largura das
    colunas arrastando, Tab entre células.
  - **Imagens**: alças para redimensionar, em linha, centralizada ou com texto ao redor.
  - **Notas de rodapé**, **estilos editáveis** (Normal, Títulos, Citação) e
    **sumário automático**.
  - **Comentários** em balões ao lado da página (responder, resolver, excluir) e
    **controle de alterações** com autor e data (aceitar/rejeitar uma ou todas).
  Abre `.docx` mantendo fontes, espaçamentos, numeração, cabeçalho, rodapé,
  imagens, tabelas, notas, comentários e alterações; salva em Word (`.docx`) e
  imprime ou gera PDF.

**Abrir e salvar no mesmo arquivo:** no Chrome e no Edge (computador), "📂 Abrir"
liga o documento ao arquivo escolhido, e "💾 Salvar" (Ctrl+S) grava
por cima desse mesmo arquivo; "Salvar como…" (Ctrl+Shift+S) cria outro. Na primeira
gravação o navegador pede permissão. Se o arquivo tiver recursos que o app ainda não
mantém (gráficos, caixas de texto, campos de formulário etc.), o app avisa antes
de gravar por cima. Em outros navegadores, "Salvar" baixa um arquivo novo.

O conteúdo também fica guardado automaticamente no navegador de quem usa (não vai
para o servidor). Código: `src/arquivoLocal.js`.

A conversão de/para `.docx` fica em `src/docxConversao.js`; tabelas, estilos e
revisão em `src/textoTabelas.js`, `src/textoEstilos.js` e `src/textoRevisao.js`.
