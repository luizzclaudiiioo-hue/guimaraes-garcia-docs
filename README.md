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

## Testes

```bash
npm test
```

Confere a contagem de prazos (`src/prazos.js`: feriados móveis, Carnaval, recesso e
suspensão de 20/12 a 20/01, feriados locais, prazo em dobro, leitura do prazo no texto) e
as contas do contrato de honorários (`src/parcelas.js`: valores, parcelas, datas e soma).
Os testes ficam em `tests/` e usam só o Node, sem instalar nada a mais. Rode antes de
mudar essas regras.

## Desempenho

O logo fica em `src/assets/logo.png` (não embutido no código). As abas Publicações,
Converter e Texto são baixadas só quando abertas; se o app for atualizado com a página
aberta, a aba recarrega a página uma vez para pegar a versão nova.

## Gerador de documentos

- **Kit do cliente**: escolhe vários documentos (procuração, contrato, justiça gratuita,
  declarações…), cola os dados do cliente uma vez e gera todos. Cada um pode ser visto e
  baixado em Word ou PDF; ou tudo de uma vez em Word (.zip), PDFs separados (.zip) ou um
  PDF único.
- **Outro documento para este cliente**: depois de gerar, volta à escolha do documento
  com os dados já preenchidos (sem colar o WhatsApp de novo).
- **Contrato de honorários**: o valor da parcela é calculado a partir do total, da
  entrada e do número de parcelas (pode ser digitado à mão). A tela mostra a tabela de
  pagamento com as datas e avisa se a soma não fecha com o total, com opção de ajustar a
  entrada. Sem data da 1ª parcela, ela vence um mês após a entrada, sempre no mesmo dia
  (entrada em 31/01 → 28/02, 31/03, 30/04…). Código: `src/parcelas.js`.

## Organização do app

Menu lateral no computador (barra de botões embaixo no celular, com "Mais" para Kit, Texto e
PDF): **Início**, **Prazos**, **Publicações**, **Kit do cliente**, **Documentos**, **Texto** e
**Conversor de arquivos**. A página inicial (`src/Inicio.jsx`) tem a calculadora de prazo numa faixa
e três colunas: próximos prazos, publicações novas e atalhos de documentos e ferramentas. A busca
no DJEN é sempre manual (botão em Publicações); o resultado vale para todas as telas até
fechar o navegador. As publicações buscadas, as lidas e as escolhas de prazo ficam em
`src/dados.jsx`, compartilhadas entre as telas.

## Publicações e prazos

A aba **📰 Publicações** busca as intimações do DJEN pela OAB e mostra o prazo de cada
uma, em dias úteis: publicação no 1º dia útil após a disponibilização, início no dia útil
seguinte (Lei 11.419/2006, art. 4º), sem fins de semana, feriados nacionais, Carnaval,
Sexta-feira Santa, Corpus Christi e com os prazos suspensos de 20/12 a 20/01 (CPC, art.
220). O número de dias é lido no texto ("prazo de 15 (quinze) dias"); sem isso, vale o
padrão (5 dias, CPC, art. 218, § 3º), que pode ser trocado. Cada publicação aceita outro
prazo e "em dobro". Feriados locais e suspensões do tribunal são cadastrados na própria
aba. A lista pode ser ordenada por vencimento e destaca os prazos vencidos ou que vencem
em até 3 dias úteis. É uma estimativa: confira antes. Código: `src/prazos.js`.

No topo da aba fica o quadro **⏱ Calcular prazo**, que calcula um prazo avulso sem buscar no
DJEN (data de disponibilização, número de dias, em dobro, dias úteis ou corridos) e diz o
que não foi contado (feriados, suspensões). Cada publicação tem "Abrir na calculadora".
Em dias corridos, o prazo começa no 1º dia com expediente após a publicação e, se terminar
em dia sem expediente, passa para o próximo. Código: `src/CalculadoraPrazo.jsx`.

**Prazos por peça.** A calculadora e cada publicação têm a lista **Peça**, com os prazos
principais já salvos e o artigo de lei: CPC e Juizado Especial Cível em dias úteis
(contestação, réplica, embargos de declaração, apelação, agravos, REsp/RE, embargos à
execução, impugnação ao cumprimento…) e CPP e Juizado Especial Criminal em dias corridos
(resposta à acusação, memoriais, apelação e razões, RESE e razões, embargos, agravo em
execução, REsp/RE e agravo regimental penais…). Em dias corridos, o prazo para de 20/12 a
20/01 (CPP, art. 798-A), salvo se marcado "réu preso / urgente". Para incluir ou mudar uma
peça, edite `src/pecas.js` e rode `npm test`.

**Prazos em todos os aparelhos.** O prazo escolhido em cada publicação, o prazo padrão e os
feriados locais ficam guardados no servidor (`api/prazos.js`), para valer no computador e no
celular. Para ligar: na Vercel, abra o projeto → **Storage** → **Create Database** →
**Upstash for Redis** (plano gratuito) → conecte ao projeto. A Vercel cria sozinha as
variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN` (também valem `UPSTASH_REDIS_REST_URL` e
`UPSTASH_REDIS_REST_TOKEN`). Depois, publique de novo. Sem isso, a aba avisa e guarda só
no navegador, como antes.

A consulta pede 50 itens por página (acima disso o DJEN pode devolver a lista vazia) e
traz até 1.000 publicações por busca; se o DJEN tiver mais, a aba avisa e mostra "X de Y".
Publicações repetidas são removidas, as canceladas pelo tribunal aparecem como
CANCELADA e sem prazo, e o DJEN só aceita consultas a partir do Brasil (por isso a
região `gru1` em `vercel.json`). Código: `api/publicacoes.js`.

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

- **Organizar**: miniaturas das páginas para arrastar (ou mover com as setas) e excluir.
- **Senha**: protege o PDF com senha (AES-256), com opção de bloquear impressão e cópia.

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

**Aparência e configurações como as do Word:**
- **Páginas separadas** (Exibir › Layout de Impressão): cada folha aparece separada, com o
  cabeçalho, o rodapé e o número de página em todas; a página quebra sempre entre linhas,
  sem linha órfã ou viúva, e o título não fica sozinho no fim da folha. Exibir › Rascunho
  volta à folha contínua. Nada é inserido no texto: é só um CSS calculado em
  `src/textoPaginas.js`, então o desfazer, o .docx e o PDF não mudam.
- **Setinha ↘ nos grupos** Fonte, Parágrafo e Configurar Página, que abre a caixa completa
  (`src/textoDialogos.jsx`): recuos esquerdo/direito/especial, espaço antes/depois,
  entrelinhas exatas ou "pelo menos", manter com o próximo, manter linhas juntas e quebrar
  página antes; fonte com estilo, sublinhado duplo/pontilhado, tachado duplo, versalete,
  maiúsculas e espaçamento entre caracteres; margens, papel, primeira página diferente e
  alinhamento vertical. "Definir como Padrão" vale para o documento e para os próximos.
- **Aba Layout** com caixinhas de número (recuo e espaçamento do parágrafo onde está o
  cursor), **Colunas** (no PDF e no Word), **Números de linha** (na tela e no Word) e
  **Hifenização**.
- **Aba Design**: estilos e fonte do documento, espaçamento, **marca d'água**, **cor da
  página** e **bordas da página** (na tela, no PDF e no Word).
- **Arquivo › Opções**: nome do usuário, zoom, fonte/margens dos documentos novos, correção
  automática (aspas curvas, travessão, reticências, maiúscula no início da frase), ortografia
  e exibição. Ficam só no navegador de quem usa.
- Ícones desenhados (`src/textoIcones.jsx`) no lugar dos emojis; fontes do Word com
  substitutas de mesmas medidas quando o computador não as tem (Calibri → Carlito etc.).
- Com o editor aberto, o menu lateral do app fica só com os ícones; no celular a faixa
  começa recolhida, com uma linha dos botões mais usados e "Mais opções".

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

### Modelos de peças e banco de trechos

- **Arquivo › Novo de Modelo** cria um documento a partir de um modelo e pergunta uma vez cada campo «…» (cliente, CPF, processo, vara…), preenchendo todas as ocorrências no texto, no cabeçalho e no rodapé. Campo deixado em branco continua «assim» e a barra de status mostra quantos faltam.
- **Arquivo › Salvar como Modelo** guarda o documento aberto (texto, cabeçalho, rodapé, página e estilos) como modelo.
- **Inserir › Campo** põe um campo «…» no texto; **Inserir › Preencher Campos** preenche os campos do documento aberto.
- **Inserir › Trechos** abre o banco de jurisprudência, artigos de lei e teses, com busca e categorias. O trecho entra no cursor como citação recuada (estilo Citação) com a fonte no fim, ou como parágrafo normal. **Inserir › Salvar Trecho** guarda o trecho selecionado.
- Modelos e trechos ficam só no navegador (localStorage), nunca no servidor. Exportar e Importar (.json) levam tudo para outro computador. Vêm de exemplo três modelos (procuração, juntada, substabelecimento) e alguns artigos de lei; jurisprudência cada escritório cadastra a sua.

## Reels

Aba **Reels** (menu Mais): imagens no modelo do escritório (logo com o nome, número da
imagem, chamada, título, texto com destaques e faixa com nome e OAB), em 1080 × 1920
(Reels/Stories), 1080 × 1350 (feed) ou 1080 × 1080. Três jeitos de começar:

- **Tema**: a IA escreve as imagens, a legenda e as hashtags, e lista o que conferir
  antes de publicar (leis, prazos, valores citados).
- **Roteiro pronto**: a IA só divide o roteiro colado em imagens, sem acrescentar conteúdo.
- **Manual**: sem IA.

O texto fica editável (`**palavra**` destaca em verde e negrito), com prévia ao lado, e pode
voltar à IA com um pedido de correção. As imagens só são geradas ao aprovar, no próprio
navegador (`src/reelsDesenho.js`), e baixadas em PNG ou .zip. A IA é chamada por
`api/reels.js`; a tela mostra o custo de cada pedido. Nome do logo, rodapé e formato ficam
guardados no navegador (Aparência das imagens).
