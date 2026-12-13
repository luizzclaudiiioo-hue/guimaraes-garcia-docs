import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { exigirSessao } from './_auth.js';

const GITHUB_USER = 'luizzclaudiiioo-hue';
const GITHUB_REPO = 'guimaraes-garcia-docs';
const GITHUB_BRANCH = 'main';

const EXTENSO_NUM = {
  1:'uma',2:'duas',3:'três',4:'quatro',5:'cinco',6:'seis',7:'sete',8:'oito',9:'nove',10:'dez',
  11:'onze',12:'doze',13:'treze',14:'quatorze',15:'quinze',16:'dezesseis',17:'dezessete',18:'dezoito',19:'dezenove',20:'vinte'
};

function numExtenso(n) { return EXTENSO_NUM[parseInt(n)] || n; }

export function valorExtenso(valor) {
  if (!valor) return '';
  const num = parseFloat((valor+'').replace(/R\$\s*/,'').replace(/\./g,'').replace(',','.'));
  if (isNaN(num)) return valor;
  const centavos = Math.round((num % 1) * 100);
  const inteiro = Math.floor(num);
  const unidades = ['','um','dois','três','quatro','cinco','seis','sete','oito','nove',
    'dez','onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
  const dezenas = ['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
  const centenas = ['','cem','duzentos','trezentos','quatrocentos','quinhentos',
    'seiscentos','setecentos','oitocentos','novecentos'];
  function menosDeMil(n) {
    if (n === 100) return 'cem';
    const c = Math.floor(n/100), r = n%100;
    if (r===0) return centenas[c];
    if (r<20) return (c>0?centenas[c]+' e ':'')+unidades[r];
    const d=Math.floor(r/10),u=r%10;
    return (c>0?centenas[c]+' e ':'')+dezenas[d]+(u>0?' e '+unidades[u]:'');
  }
  function porExtenso(n) {
    if (n===0) return 'zero';
    if (n<1000) return menosDeMil(n);
    if (n<1000000) {
      const mil=Math.floor(n/1000), r=n%1000;
      const milStr = mil===1?'mil':menosDeMil(mil)+' mil';
      // "mil e duzentos", "mil e cinquenta", mas "mil quatrocentos e noventa e nove"
      return r===0?milStr:milStr+(r<100||r%100===0?' e ':' ')+menosDeMil(r);
    }
    if (n < 1000000000) {
      const mi = Math.floor(n / 1000000), r = n % 1000000;
      const miStr = (mi === 1 ? 'um milhão' : porExtenso(mi) + ' milhões');
      if (r === 0) return miStr + ' de';
      const resto = porExtenso(r);
      // "um milhão e quinhentos mil", mas "um milhão, duzentos e cinquenta mil"
      return miStr + (/ e |, /.test(resto) ? ', ' : ' e ') + resto;
    }
    return String(n);
  }
  const parteInteira = porExtenso(inteiro);
  const moeda = inteiro===1?'real':'reais';
  if (centavos===0) return parteInteira+' '+moeda;
  return parteInteira+' '+moeda+' e '+menosDeMil(centavos)+(centavos===1?' centavo':' centavos');
}

async function fetchTemplate(filename) {
  try {
    return fs.readFileSync(path.join(process.cwd(), 'templates', filename));
  } catch (e) {
    // Arquivo local indisponível: busca no GitHub
  }
  const url = `https://raw.githubusercontent.com/${GITHUB_USER}/${GITHUB_REPO}/${GITHUB_BRANCH}/templates/${filename}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Template not found: ${filename} (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

// Concordância da qualificação com o gênero do cliente.
// "casado(a)" → "casada"/"casado"; sem gênero informado, fica como está (com o "(a)").
const FEMININO = /\b(solteir|casad|divorciad|separad|vi[uú]v|brasileir|amasiad)o\b/gi;
export function flexionar(texto, genero) {
  let t = String(texto || '').trim();
  if (genero === 'feminino') return t.replace(/o\(a\)/g, 'a').replace(FEMININO, '$1a');
  if (genero === 'masculino') return t.replace(/\(a\)/g, '');
  return t;
}
export function nacionalidade(d) {
  const n = String(d?.nacionalidade || '').trim();
  return flexionar(n || 'brasileiro(a)', d?.genero);
}
export function estadoCivil(d, padrao = '') {
  return flexionar(d?.estado_civil || padrao, d?.genero);
}

function isRed(rPrXml) { return /<w:color[^>]*w:val="(FF0000|EE0000)"/.test(rPrXml); }

function removeRedColor(rPrInner) {
  return rPrInner.replace(/<w:color[^/]*\/>/g,'').replace(/<w:color[^>]*>[\s\S]*?<\/w:color>/g,'');
}

function esc(s) { return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

function substituirPorIndice(xml, mapa) {
  let redIdx = 0;
  return xml.replace(/(<w:r)([ >])([\s\S]*?)(<\/w:r>)/g, (match, tag, sep, inner, close) => {
    const rPrMatch = inner.match(/(<w:rPr>)([\s\S]*?)(<\/w:rPr>)/);
    if (rPrMatch && isRed(rPrMatch[0])) {
      const currentIdx = redIdx++;
      const entry = mapa.find(m => m.index === currentIdx);
      const valor = entry !== undefined ? esc(entry.value) : '';
      const newRPr = rPrMatch[1] + removeRedColor(rPrMatch[2]) + rPrMatch[3];
      let newInner = inner.replace(/(<w:rPr>)([\s\S]*?)(<\/w:rPr>)/, newRPr);
      newInner = newInner.replace(/<w:t[^>]*>[\s\S]*?<\/w:t>/, `<w:t xml:space="preserve">${valor}</w:t>`);
      return tag + sep + newInner + close;
    }
    return match;
  });
}

// ---- Tabela de parcelas do contrato ----
// Layout do modelo: 7 colunas (rótulo, valor, data | espaço | rótulo, valor, data).
// A coluna da esquerda é preenchida de cima para baixo, depois a da direita; "Total" fica na última linha à direita.

function numeroBR(v) {
  const n = parseFloat(String(v || '').replace(/R\$\s*/, '').replace(/\./g, '').replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

function moedaBR(n) {
  return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function lerData(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || '').trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return d.getUTCMonth() === +m[2] - 1 ? d : null;
}

// Mesmo dia em meses seguintes; se o mês não tiver o dia (ex.: 31), usa o último dia do mês.
function somarMeses(data, meses) {
  const ano = data.getUTCFullYear(), mes = data.getUTCMonth() + meses, dia = data.getUTCDate();
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes, Math.min(dia, ultimo)));
}

function dataBR(d) {
  if (!d) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function textoCelula(tc, texto) {
  let primeiro = true;
  // Mantém só o primeiro run (com a formatação dele) e troca o texto
  return tc.replace(/<w:r>[\s\S]*?<\/w:r>|<w:r [^>]*>[\s\S]*?<\/w:r>/g, (run) => {
    if (!primeiro) return '';
    primeiro = false;
    return run.replace(/<w:t[^>]*>[\s\S]*?<\/w:t>/, `<w:t xml:space="preserve">${esc(texto)}</w:t>`);
  });
}

function montarLinha(modelo, valores) {
  let i = 0;
  const linha = modelo.replace(/<w:tc>[\s\S]*?<\/w:tc>/g, (tc) => {
    const v = valores[i++];
    return v === null ? tc : textoCelula(tc, v);
  });
  // IDs de parágrafo não podem se repetir nas linhas copiadas
  return linha.replace(/ w14:paraId="[^"]*"| w14:textId="[^"]*"/g, '');
}

function preencherTabelaParcelas(xml, fin) {
  const tabela = /<w:tbl>[\s\S]*?<\/w:tbl>/.exec(xml);
  if (!tabela || !tabela[0].includes('parcela')) return xml;
  const linhas = tabela[0].match(/<w:tr[ >][\s\S]*?<\/w:tr>/g);
  if (!linhas || (linhas[0].match(/<w:tc>/g) || []).length !== 7) return xml;

  const entrada = numeroBR(fin.valorEntrada);
  const parcela = numeroBR(fin.valorParcela);
  const qtd = Math.min(parseInt(fin.numParcelasRestantes) || 0, 120);
  const dataEntrada = lerData(fin.dataEntrada);
  // Sem data da 1ª parcela: um mês depois da entrada, contando sempre do dia da entrada
  // (entrada em 31/01 → 28/02, 31/03, 30/04…).
  const informada = lerData(fin.dataPrimeiraParcela);
  const [base, desloc] = informada ? [informada, 0] : [dataEntrada, 1];

  const itens = [];
  if (entrada > 0) itens.push(['Entrada:', moedaBR(entrada), dataBR(dataEntrada)]);
  for (let i = 0; i < qtd; i++) {
    itens.push([`${i + 1}ª parcela:`, moedaBR(parcela), base ? dataBR(somarMeses(base, i + desloc)) : '']);
  }
  const total = numeroBR(fin.valorTotal) || entrada + parcela * qtd;

  const nLinhas = Math.max(1, Math.ceil((itens.length + 1) / 2));
  const vazio = ['', '', ''];
  const novas = [];
  for (let r = 0; r < nLinhas; r++) {
    const esq = itens[r] || vazio;
    const dir = r === nLinhas - 1 ? ['Total:', moedaBR(total), ''] : itens[nLinhas + r] || vazio;
    novas.push(montarLinha(linhas[0], [...esq, null, ...dir]));
  }

  const inicio = tabela[0].indexOf(linhas[0]);
  const fim = tabela[0].lastIndexOf('</w:tr>') + '</w:tr>'.length;
  const novaTabela = tabela[0].slice(0, inicio) + novas.join('') + tabela[0].slice(fim);
  return xml.replace(tabela[0], () => novaTabela);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!exigirSessao(req, res)) return;

  try {
    const { tipo, dados: d, financeiro: fin } = req.body;
    const agora = new Date();
    const spOffset = -3 * 60;
    const spTime = new Date(agora.getTime() + (spOffset - agora.getTimezoneOffset()) * 60000);
    const meses = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
    const dia = String(spTime.getDate());
    const mes = meses[spTime.getMonth()];
    const ano = String(spTime.getFullYear());

    const filenameMap = {
      procuracao: 'template_procuracao.docx',
      contrato: 'template_contrato.docx',
      declaracao: 'template_declaracao.docx',
      revogacao: 'template_revogacao.docx',
      residencia_propria: 'template_residencia_propria.docx',
      amaisa: 'template_amaisa.docx',
      proprietario: 'template_proprietario.docx',
      habilitacao: 'template_habilitacao.docx',
    };
    const filename = filenameMap[tipo];
    if (!filename) return res.status(400).json({ error: `Tipo desconhecido: ${tipo}` });
    const templateBuf = await fetchTemplate(filename);
    const zip = await JSZip.loadAsync(templateBuf);
    let xml = await zip.file('word/document.xml').async('string');

    if (tipo === 'procuracao') {
      // RED[0]=nome, [1]=nacionalidade, [2]=estado_civil, [3]=profissao,
      // [4]=RG, [5]=orgao, [6]=CPF, [7]=endereco, [8]=email,
      // [9]=dia, [10]=mes, [11]=ano, [12]=nome assinatura
      const nome = d.nome.toUpperCase();
      const orgao = d.orgao_expeditor || ('SSP/' + d.estado);
      const enderecoCompleto = `${d.rua}, ${d.numero}, ${d.bairro}, ${d.cidade} - ${d.estado}, CEP ${d.cep}`;
      const mapa = [
        { index: 0,  value: nome },
        { index: 1,  value: nacionalidade(d) },
        { index: 2,  value: estadoCivil(d, 'solteiro(a)') },
        { index: 3,  value: d.profissao },
        { index: 4,  value: d.rg },
        { index: 5,  value: orgao },
        { index: 6,  value: d.cpf },
        { index: 7,  value: enderecoCompleto },
        { index: 8,  value: d.email },
        { index: 9,  value: dia },
        { index: 10, value: mes },
        { index: 11, value: ano },
        { index: 12, value: nome },
      ];
      xml = substituirPorIndice(xml, mapa);

    } else if (tipo === 'contrato') {
      // RED[0]=nome, [1]=nacionalidade, [2]=estado_civil, [3]=profissao,
      // [4]=RG, [5]=orgao, [6]=CPF, [7]=endereco, [8]=email,
      // [9]=numeroProcesso, [10]=valorTotal, [11]=valorEntrada,
      // [12]=numParcelas, [13]=valorParcela,
      // [14]=dia, [15]=mes, [16]=ano, [17]=nome assinatura
      const nome = d.nome.toUpperCase();
      const orgao = d.orgao_expeditor || ('SSP/' + d.estado);
      const enderecoCompleto = `${d.rua}, ${d.numero}, ${d.bairro}, ${d.cidade} - ${d.estado}, CEP ${d.cep}`;
      const numParc = fin.numParcelasRestantes || '';
      const numParcExtenso = numExtenso(numParc);
      const stripRS = v => (v||'').replace(/^R\$\s*/,'');
      const mapa = [
        { index: 0,  value: nome },
        { index: 1,  value: nacionalidade(d) },
        { index: 2,  value: estadoCivil(d, 'solteiro(a)') },
        { index: 3,  value: d.profissao },
        { index: 4,  value: d.rg },
        { index: 5,  value: orgao },
        { index: 6,  value: d.cpf },
        { index: 7,  value: enderecoCompleto },
        { index: 8,  value: d.email },
        { index: 9,  value: fin.numeroProcesso || '' },
        { index: 10, value: `R$ ${stripRS(fin.valorTotal)} (${valorExtenso(fin.valorTotal)})` },
        { index: 11, value: `R$ ${stripRS(fin.valorEntrada)} (${valorExtenso(fin.valorEntrada)})` },
        { index: 12, value: `${numParc} (${numParcExtenso})` },
        { index: 13, value: `R$ ${stripRS(fin.valorParcela)} (${valorExtenso(fin.valorParcela)})` },
        { index: 14, value: dia + ' ' },
        { index: 15, value: mes },
        { index: 16, value: ano },
        { index: 17, value: nome },
      ];
      xml = substituirPorIndice(xml, mapa);
      xml = preencherTabelaParcelas(xml, fin);

    } else if (tipo === 'declaracao') {
      const nome = d.nome.toUpperCase();
      const enderecoCompleto = `${d.rua}, ${d.numero}, ${d.bairro}, ${d.cidade} - ${d.estado}, CEP ${d.cep}`;
      const mapa = [
        { index: 0,  value: nome },
        { index: 1,  value: nacionalidade(d) },
        { index: 2,  value: estadoCivil(d) },
        { index: 3,  value: d.profissao },
        { index: 4,  value: d.rg },
        { index: 5,  value: d.cpf },
        { index: 6,  value: enderecoCompleto },
        { index: 7,  value: d.email },
        { index: 8,  value: 'São Paulo, ' },
        { index: 9,  value: dia },
        { index: 10, value: ' de ' },
        { index: 11, value: mes + ' ' },
        { index: 12, value: 'de ' + ano.substring(0,3) },
        { index: 13, value: ano.substring(3) },
        { index: 14, value: '.' },
        { index: 15, value: nome },
      ];
      xml = substituirPorIndice(xml, mapa);

    } else if (tipo === 'revogacao') {
      const nome = d.nome.toUpperCase();
      const enderecoCompleto = `${d.rua}, ${d.numero}, ${d.bairro}, ${d.cidade} - ${d.estado}, CEP ${d.cep}`;
      const mapa = [
        { index: 0,  value: nome },
        { index: 1,  value: nacionalidade(d) },
        { index: 2,  value: estadoCivil(d) },
        { index: 3,  value: d.profissao },
        { index: 4,  value: d.rg },
        { index: 5,  value: d.cpf },
        { index: 6,  value: enderecoCompleto },
        { index: 7,  value: d.email },
        { index: 8,  value: fin.numeroProcesso || '' },
        { index: 9,  value: 'São Paulo, ' + dia + ' de ' + mes + ' de ' + ano + '.' },
        { index: 10, value: nome },
      ];
      xml = substituirPorIndice(xml, mapa);

    } else if (tipo === 'residencia_propria') {
      const nome = d.nome.toUpperCase();
      const orgao = d.orgao_expeditor || ('SSP/' + d.estado);
      const enderecoCompleto = `${d.rua}, ${d.numero}, ${d.bairro}, ${d.cidade} - ${d.estado}, CEP ${d.cep}`;
      const mapa = [
        { index: 0,  value: nome },
        { index: 1,  value: nacionalidade(d) },
        { index: 2,  value: estadoCivil(d) },
        { index: 3,  value: d.profissao },
        { index: 4,  value: d.rg },
        { index: 5,  value: orgao },
        { index: 6,  value: d.cpf },
        { index: 7,  value: enderecoCompleto },
        { index: 8,  value: d.email },
        { index: 9,  value: enderecoCompleto },
        { index: 10, value: '.' },
        { index: 11, value: `${d.cidade || 'São Paulo'}, ${dia} de ${mes} de ${ano}.` },
        { index: 12, value: nome },
      ];
      xml = substituirPorIndice(xml, mapa);

    } else if (tipo === 'amaisa') {
      const nomeEsposa = d.nome.toUpperCase();
      const nomePreso = (fin.nomePreso || '').toUpperCase();
      const orgao = d.orgao_expeditor || ('SSP/' + d.estado);
      const enderecoCompleto = `${d.rua}, ${d.numero}, ${d.bairro}, ${d.cidade} - ${d.estado}, CEP ${d.cep}`;
      let anosUniao = '0', mesesUniao = '0';
      if (fin.dataUniao) {
        const partes = fin.dataUniao.split('/');
        if (partes.length === 3) {
          const inicio = new Date(Number(partes[2]), Number(partes[1]) - 1, Number(partes[0]));
          const agora2 = new Date();
          let diffMeses = (agora2.getFullYear() - inicio.getFullYear()) * 12 + (agora2.getMonth() - inicio.getMonth());
          anosUniao = String(Math.floor(diffMeses / 12));
          mesesUniao = String(diffMeses % 12);
        }
      }
      const orgaoPreso = fin.orgaoPreso || 'SSP/SP';
      const orgaoPartes = orgaoPreso.split('/');
      const orgaoParte1 = orgaoPartes[0] || 'SSP';
      const orgaoParte2 = orgaoPartes[1] || 'SP';
      const mapa = [
        { index: 0,  value: nomeEsposa.split(' ')[0] + ' ' },
        { index: 1,  value: nomeEsposa.split(' ').slice(1).join(' ') },
        { index: 2,  value: d.rg },
        { index: 3,  value: orgao },
        { index: 4,  value: d.cpf },
        { index: 5,  value: enderecoCompleto },
        { index: 6,  value: d.email },
        { index: 7,  value: anosUniao },
        { index: 8,  value: ' ' },
        { index: 9,  value: Number(anosUniao) === 1 ? 'ano' : 'anos' },
        { index: 10, value: ' ' },
        { index: 11, value: 'e ' },
        { index: 12, value: mesesUniao },
        { index: 13, value: ' meses' },
        { index: 14, value: nomePreso.split(' ')[0] },
        { index: 15, value: ' ' + nomePreso.split(' ').slice(1).join(' ') },
        { index: 16, value: '' },
        { index: 17, value: fin.rgPreso || '' },
        { index: 18, value: orgaoParte1 },
        { index: 19, value: '/' },
        { index: 20, value: orgaoParte2 },
        { index: 21, value: fin.cpfPreso || '' },
        { index: 22, value: fin.localDetencao ? fin.localDetencao.split(',')[0] || '' : '' },
        { index: 23, value: fin.localDetencao ? (fin.localDetencao.split(',')[1] || '').trim() : '' },
        { index: 24, value: fin.matricula || '' },
        { index: 25, value: 'São Paulo, ' },
        { index: 26, value: dia },
        { index: 27, value: ' de' },
        { index: 28, value: ' ' },
        { index: 29, value: mes },
        { index: 30, value: ' ' },
        { index: 31, value: 'de' },
        { index: 32, value: ' ' },
        { index: 33, value: ano.substring(0,3) },
        { index: 34, value: ano.substring(3) },
        { index: 35, value: '' },
        { index: 36, value: nomeEsposa.split(' ')[0] },
        { index: 37, value: ' ' + nomeEsposa.split(' ').slice(1).join(' ') },
      ];
      xml = substituirPorIndice(xml, mapa);

    } else if (tipo === 'proprietario') {
      const nomeLocador = d.nome.toUpperCase();
      const orgaoLocador = d.orgao_expeditor || ('SSP/' + d.estado);
      const enderecoLocador = `${d.rua}, ${d.numero}, ${d.bairro}, ${d.cidade} - ${d.estado}, CEP ${d.cep}`;
      const enderecoImovel = fin.enderecoImovel || '';
      const nomeLocatario = (fin.nomeLocatario || '').toUpperCase();
      const cpfLocatario = fin.cpfLocatario || '';
      const mapa = [
        { index: 0,  value: nomeLocador.split(' ')[0] + ' ' },
        { index: 1,  value: nomeLocador.split(' ').slice(1).join(' ') },
        { index: 2,  value: nacionalidade(d) },
        { index: 3,  value: d.rg },
        { index: 4,  value: orgaoLocador },
        { index: 5,  value: d.cpf },
        { index: 6,  value: enderecoLocador },
        { index: 7,  value: enderecoImovel },
        { index: 8,  value: '' },
        { index: 9,  value: '' },
        { index: 10, value: nomeLocatario },
        { index: 11, value: cpfLocatario },
        { index: 12, value: 'São Paulo, ' },
        { index: 13, value: dia },
        { index: 14, value: ' de ' },
        { index: 15, value: mes },
        { index: 16, value: ' de' },
        { index: 17, value: ' ' + ano },
        { index: 18, value: '.' },
        { index: 19, value: nomeLocador },
      ];
      xml = substituirPorIndice(xml, mapa);
    }

    if (tipo === 'habilitacao') {
      // RED[0]=juízo, [1]=número do processo, [2]=nome do cliente
      let juizo = (fin.juizo || '').trim().toUpperCase();
      if (juizo && !/[.]$/.test(juizo)) juizo += '.';
      xml = substituirPorIndice(xml, [
        { index: 0, value: juizo },
        { index: 1, value: (fin.numeroProcesso || '').trim() },
        { index: 2, value: d.nome.trim().toUpperCase() },
      ]);
      // "já qualificada" no modelo: no masculino vira "qualificado".
      if (fin.genero === 'masculino') xml = xml.replace(/qualificada/, 'qualificado');
      xml = xml.replace(/<w:color w:val="FF0000"\/>/g, ''); // marca de parágrafo ainda vermelha
    }

    zip.file('word/document.xml', xml);
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const nomesArquivo = {
      procuracao: 'Procuracao_',
      contrato: 'Contrato_',
      declaracao: 'Declaracao_Hipossuficiencia_',
      revogacao: 'Revogacao_Mandato_',
      residencia_propria: 'Declaracao_Residencia_',
      amaisa: 'Declaracao_Amaisa_',
      proprietario: 'Declaracao_Proprietario_',
      habilitacao: 'Peticao_Habilitacao_',
    };
    const nomeArq = (nomesArquivo[tipo] || 'Documento_') + d.nome.replace(/\s+/g,'_') + '.docx';

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', 'attachment; filename="' + nomeArq + '"');
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
