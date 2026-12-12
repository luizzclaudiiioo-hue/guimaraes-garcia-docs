// Ícones da faixa de opções do editor de Texto, desenhados no estilo dos do Word:
// traço cinza-escuro e um detalhe na cor do escritório. Uso: <Icone n="salvar" tam={28} />.
const C = "#9a6e1e"; // detalhe dourado
const T = "#4a4a4a"; // traço

const linhas = (ys, x1 = 3, x2 = 17, cor = T) => ys.map((y, i) => <path key={i} d={`M${Array.isArray(x1) ? x1[i] : x1} ${y}H${Array.isArray(x2) ? x2[i] : x2}`} stroke={cor} />);
const folha = (extra) => (<><path d="M5 2.5h7l3.5 3.5v11.5h-10.5z" fill="#fff" stroke={T} /><path d="M12 2.5V6h3.5" stroke={T} />{extra}</>);

const DESENHOS = {
  efeitosTexto: (<><text x="10" y="15.5" fontSize="15" textAnchor="middle" fontFamily="Segoe UI, system-ui, sans-serif" fontWeight="700" fill="#fff" stroke={C} strokeWidth="1.1" paintOrder="stroke">A</text></>),
  realce: (<><text x="1" y="13" fontSize="8.5" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>ab</text><path d="M11 13.5l1-3.5 5-5 2 2-5 5z" fill="#fff" stroke={T} strokeLinejoin="round" /><path d="M11 13.5l1.2-.3" stroke={T} /></>),
  sombreamento: (<><path d="M4 9l5-5 6 6-5 5z" fill="#fff" stroke={T} strokeLinejoin="round" /><path d="M5 4.5l3 3" stroke={T} /><path d="M17 12c0 1.2-.7 2-1.5 2s-1.5-.8-1.5-2 1.5-3 1.5-3 1.5 1.8 1.5 3z" fill={C} /></>),
  classificar: (<><text x="1.5" y="8" fontSize="7" fontFamily="Segoe UI, system-ui, sans-serif" fontWeight="700" fill={T}>A</text><text x="1.5" y="17" fontSize="7" fontFamily="Segoe UI, system-ui, sans-serif" fontWeight="700" fill={T}>Z</text><path d="M14 3v13M11 13l3 3 3-3" fill="none" stroke={C} strokeWidth="1.5" strokeLinejoin="round" /></>),
  mostrarTudo: (<text x="10" y="16" fontSize="16" textAnchor="middle" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>¶</text>),
  numeroPagina: folha(<text x="10.2" y="15.5" fontSize="7" fontWeight="700" textAnchor="middle" fill={C} fontFamily="Segoe UI, system-ui, sans-serif">#</text>),
  modelo: (<><path d="M4 2.5h7l3.5 3.5v11.5H4z" fill="#fff" stroke={T} /><path d="M11 2.5V6h3.5" stroke={T} /><rect x="6" y="8" width="6.5" height="2.2" rx=".5" fill="#f6e7c4" stroke={C} strokeWidth=".8" /><rect x="6" y="12" width="4.5" height="2.2" rx=".5" fill="#f6e7c4" stroke={C} strokeWidth=".8" /></>),
  salvarModelo: (<><path d="M3.5 2.5h7l3 3v8h-10z" fill="#fff" stroke={T} /><rect x="5.5" y="7.5" width="5" height="2" rx=".4" fill="#f6e7c4" stroke={C} strokeWidth=".8" /><rect x="10" y="10.5" width="8" height="7" rx="1" fill="#fff" stroke={T} /><rect x="12" y="14" width="4" height="3.5" fill={C} /></>),
  campo: (<><rect x="2" y="6" width="16" height="8" rx="1.5" fill="#f6e7c4" stroke={C} /><text x="10" y="12.6" fontSize="7" textAnchor="middle" fill={T} fontFamily="Segoe UI, system-ui, sans-serif">«a»</text></>),
  preencher: (<><rect x="2" y="3.5" width="10" height="4" rx="1" fill="#f6e7c4" stroke={C} /><rect x="2" y="10" width="10" height="4" rx="1" fill="#f6e7c4" stroke={C} /><path d="M12 17l1-3 4.5-4.5 2 2L15 16z" fill={T} stroke={T} strokeLinejoin="round" /></>),
  trechos: (<><path d="M3 4.5c2.5-1 4.5-1 7 .5v12c-2.5-1.5-4.5-1.5-7-.5z" fill="#fff" stroke={T} strokeLinejoin="round" /><path d="M17 4.5c-2.5-1-4.5-1-7 .5v12c2.5-1.5 4.5-1.5 7-.5z" fill="#f6e7c4" stroke={T} strokeLinejoin="round" /><text x="13.5" y="12.5" fontSize="7" textAnchor="middle" fill={C} fontFamily="Segoe UI, system-ui, sans-serif" fontWeight="700">“</text></>),
  salvarTrecho: (<><path d="M3 4.5c2.5-1 4.5-1 7 .5v12c-2.5-1.5-4.5-1.5-7-.5z" fill="#fff" stroke={T} strokeLinejoin="round" /><path d="M14.5 5v11M9 10.5h11" stroke={C} strokeWidth="1.8" /></>),
  novo: folha(<path d="M10.5 9v6M7.5 12h6" stroke={C} strokeWidth="1.6" />),
  abrir: (<><path d="M2.5 5.5h5l1.5 1.5h7.5v9h-14z" fill="#f6e7c4" stroke={T} /><path d="M2.5 16l2.5-6.5h13l-2.5 6.5" fill="#fbf2dc" stroke={T} /></>),
  salvar: (<><rect x="3" y="3" width="14" height="14" rx="1.5" fill="#fff" stroke={T} /><rect x="6" y="3" width="8" height="5" fill="none" stroke={T} /><rect x="5.5" y="11" width="9" height="6" fill={C} opacity=".85" /></>),
  salvarComo: (<><rect x="2.5" y="3" width="12" height="12" rx="1.5" fill="#fff" stroke={T} /><rect x="5" y="3" width="7" height="4" fill="none" stroke={T} /><path d="M11 17l1-3 5-5 2 2-5 5z" fill={C} stroke={C} strokeLinejoin="round" /></>),
  pdf: folha(<text x="10.2" y="15" fontSize="5.2" fontWeight="700" textAnchor="middle" fill="#b3261e" fontFamily="Segoe UI, system-ui, sans-serif">PDF</text>),
  imprimir: (<><rect x="5.5" y="2.5" width="9" height="5" fill="#fff" stroke={T} /><rect x="2.5" y="7.5" width="15" height="7" rx="1.5" fill="#efe9dc" stroke={T} /><rect x="5.5" y="12" width="9" height="5.5" fill="#fff" stroke={T} /><circle cx="15" cy="10" r=".9" fill={C} /></>),
  excluir: (<><path d="M4 5.5h12M8 5.5V3.5h4v2" stroke={T} /><path d="M5.5 5.5l1 12h7l1-12" fill="#fff" stroke={T} /><path d="M8.5 8.5v6M11.5 8.5v6" stroke={C} /></>),
  colar: (<><rect x="3.5" y="4" width="11" height="13.5" rx="1" fill="#f6e7c4" stroke={T} /><rect x="6.5" y="2.5" width="5" height="3" rx=".8" fill="#fff" stroke={T} /><rect x="9" y="8.5" width="8" height="9" fill="#fff" stroke={T} />{linhas([11, 13.5, 16], 10.5, 15.5, C)}</>),
  pincel: (<><path d="M4 3h9v4H4z" fill={C} stroke={T} /><path d="M13 5h2.5v4H9v2.5" fill="none" stroke={T} /><rect x="8" y="11.5" width="2" height="6" rx=".8" fill={T} /></>),
  recortar: (<><circle cx="6" cy="14.5" r="2.5" fill="none" stroke={T} /><circle cx="14" cy="14.5" r="2.5" fill="none" stroke={T} /><path d="M7.5 12.5L14 3M12.5 12.5L6 3" stroke={T} /></>),
  copiar: (<><rect x="3" y="3" width="9.5" height="11" rx="1" fill="#fff" stroke={T} /><rect x="7.5" y="6.5" width="9.5" height="11" rx="1" fill="#fff" stroke={C} /></>),
  localizar: (<><circle cx="8.5" cy="8.5" r="5" fill="#fff" stroke={T} strokeWidth="1.6" /><path d="M12.2 12.2l5 5" stroke={C} strokeWidth="2.2" strokeLinecap="round" /></>),
  substituir: (<><path d="M3 7h12l-3-3M17 13H5l3 3" fill="none" stroke={T} strokeLinecap="round" strokeLinejoin="round" /><path d="M15 7l-3 3" stroke={C} /></>),
  limpar: (<><text x="6.5" y="13" fontSize="11" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>A</text><path d="M10 17l4-5 3.5 2.5-3 3.5z" fill="#f2b8c6" stroke={T} /></>),
  maiorFonte: (<><text x="2" y="16" fontSize="13" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>A</text><path d="M13 8l2.5-3.5L18 8" fill="none" stroke={C} strokeWidth="1.5" /></>),
  menorFonte: (<><text x="2.5" y="16" fontSize="11" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>A</text><path d="M13 5l2.5 3.5L18 5" fill="none" stroke={C} strokeWidth="1.5" /></>),
  caixa: (<text x="1.5" y="15" fontSize="12" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>Aa</text>),
  marcadores: (<>{[5, 10, 15].map((y) => <circle key={y} cx="4" cy={y} r="1.4" fill={C} />)}{linhas([5, 10, 15], 7.5, 17.5)}</>),
  numeracao: (<><text x="1.5" y="7" fontSize="5" fill={C} fontFamily="Segoe UI, system-ui, sans-serif">1</text><text x="1.5" y="12" fontSize="5" fill={C} fontFamily="Segoe UI, system-ui, sans-serif">2</text><text x="1.5" y="17" fontSize="5" fill={C} fontFamily="Segoe UI, system-ui, sans-serif">3</text>{linhas([5, 10, 15], 7.5, 17.5)}</>),
  multinivel: (<><text x="1" y="7" fontSize="5" fill={C} fontFamily="Segoe UI, system-ui, sans-serif">1</text><text x="5" y="12" fontSize="5" fill={C} fontFamily="Segoe UI, system-ui, sans-serif">a</text><text x="9" y="17" fontSize="5" fill={C} fontFamily="Segoe UI, system-ui, sans-serif">i</text>{linhas([5, 10, 15], [5, 9, 12], 18)}</>),
  menosRecuo: (<>{linhas([4, 16], 3, 17)}{linhas([8, 12], 9, 17)}<path d="M6.5 7.5L3.5 10l3 2.5z" fill={C} /></>),
  maisRecuo: (<>{linhas([4, 16], 3, 17)}{linhas([8, 12], 9, 17)}<path d="M3.5 7.5l3 2.5-3 2.5z" fill={C} /></>),
  primeiraLinha: (<>{linhas([4], 9, 17, C)}{linhas([8, 12, 16], 3, 17)}<path d="M3 2.5v3.5M3 4.2h4" stroke={C} /></>),
  esquerda: linhas([4, 8, 12, 16], 3, [17, 12, 17, 10]),
  centro: linhas([4, 8, 12, 16], [3, 6, 3, 7], [17, 14, 17, 13]),
  direita: linhas([4, 8, 12, 16], [3, 8, 3, 10], 17),
  justificar: linhas([4, 8, 12, 16], 3, 17),
  entrelinhas: (<>{linhas([5, 10, 15], 9, 18)}<path d="M4 3v14M2 5l2-2 2 2M2 15l2 2 2-2" fill="none" stroke={C} /></>),
  bordas: (<><rect x="3" y="3" width="14" height="14" fill="none" stroke={T} strokeDasharray="1.5 1.5" /><path d="M3 17h14" stroke={C} strokeWidth="2" /></>),
  marcas: (<text x="4" y="16" fontSize="15" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>¶</text>),
  estilos: (<><rect x="2.5" y="4" width="15" height="12" rx="1.5" fill="#fff" stroke={T} /><text x="4.5" y="13" fontSize="7" fontFamily="Segoe UI, system-ui, sans-serif" fill={C}>Aa</text><path d="M12.5 8h3M12.5 10.5h3M12.5 13h3" stroke={T} /></>),
  tabela: (<><rect x="2.5" y="3.5" width="15" height="13" fill="#fff" stroke={T} /><rect x="2.5" y="3.5" width="15" height="3.5" fill={C} opacity=".8" /><path d="M2.5 10.5h15M2.5 13.5h15M7.5 7v9.5M12.5 7v9.5" stroke={T} /></>),
  imagem: (<><rect x="2.5" y="3.5" width="15" height="13" rx="1" fill="#fff" stroke={T} /><circle cx="7" cy="8" r="1.6" fill={C} /><path d="M3 15.5l4.5-4.5 3 3 2.5-2.5 4.5 4" fill="none" stroke={T} /></>),
  link: (<><path d="M8.5 11.5l3-3" stroke={C} strokeWidth="1.6" /><path d="M7 9l-2.2 2.2a2.6 2.6 0 0 0 3.7 3.7L10.8 12.6M13 11l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7L9.2 7.4" fill="none" stroke={T} strokeWidth="1.5" /></>),
  comentario: (<><path d="M3 4h14v9H9l-4 3.5V13H3z" fill="#fdf5e1" stroke={T} strokeLinejoin="round" />{linhas([7, 10], 6, 14, C)}</>),
  cabecalho: (<><rect x="4" y="2.5" width="12" height="15" fill="#fff" stroke={T} /><rect x="4" y="2.5" width="12" height="4" fill={C} opacity=".8" />{linhas([10, 12.5, 15], 6, 14)}</>),
  rodape: (<><rect x="4" y="2.5" width="12" height="15" fill="#fff" stroke={T} /><rect x="4" y="13.5" width="12" height="4" fill={C} opacity=".8" />{linhas([5.5, 8, 10.5], 6, 14)}</>),
  data: (<><rect x="3" y="4" width="14" height="13" rx="1" fill="#fff" stroke={T} /><rect x="3" y="4" width="14" height="3.5" fill={C} opacity=".85" /><path d="M6.5 2.5v3M13.5 2.5v3" stroke={T} /><text x="10" y="15.5" fontSize="6.5" textAnchor="middle" fill={T} fontFamily="Segoe UI, system-ui, sans-serif">12</text></>),
  quebra: (<><path d="M5 2.5h10v6H5zM5 11.5h10v6H5z" fill="#fff" stroke={T} /><path d="M2 10h16" stroke={C} strokeDasharray="2 1.5" /></>),
  margens: (<><rect x="4" y="2.5" width="12" height="15" fill="#fff" stroke={T} /><rect x="6.5" y="5" width="7" height="10" fill="none" stroke={C} strokeDasharray="1.5 1" /></>),
  orientacao: (<><rect x="7" y="2.5" width="9" height="12" fill="#fff" stroke={T} /><rect x="2.5" y="9.5" width="12" height="8" fill="#fff" stroke={C} /></>),
  tamanho: (<><rect x="5" y="2.5" width="10" height="15" fill="#fff" stroke={T} /><path d="M3 4v12M2 5l1-1.5L4 5M2 15l1 1.5L4 15" fill="none" stroke={C} /></>),
  colunas: (<><rect x="3" y="2.5" width="14" height="15" fill="#fff" stroke={T} />{linhas([6, 8.5, 11, 13.5], 5, 9.3, C)}{linhas([6, 8.5, 11, 13.5], 10.7, 15, C)}</>),
  numerosLinha: (<>{[5, 10, 15].map((y, i) => <text key={y} x="1.5" y={y + 2} fontSize="5" fill={C} fontFamily="Segoe UI, system-ui, sans-serif">{i + 1}</text>)}{linhas([5, 10, 15], 7, 18)}</>),
  hifenizacao: (<>{linhas([5, 10, 15], 3, [13, 17, 9])}<path d="M14.5 5h3" stroke={C} strokeWidth="1.8" /></>),
  sumario: (<>{linhas([4], 3, 17, C)}{linhas([8, 11.5, 15], [3, 5, 5], [12, 12, 12])}{[8, 11.5, 15].map((y) => <text key={y} x="14" y={y + 1.8} fontSize="5" fill={T} fontFamily="Segoe UI, system-ui, sans-serif">{Math.round(y / 4)}</text>)}</>),
  nota: (<><text x="3" y="13" fontSize="11" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>ab</text><text x="14" y="8" fontSize="6.5" fill={C} fontFamily="Segoe UI, system-ui, sans-serif" fontWeight="700">1</text>{linhas([16.5], 3, 11)}</>),
  atualizar: (<><path d="M16 9a6 6 0 1 1-1.8-4.3" fill="none" stroke={T} strokeWidth="1.5" /><path d="M15.5 2.5v3.5H12" fill="none" stroke={C} strokeWidth="1.5" /></>),
  aceitar: (<><rect x="3" y="3" width="14" height="14" rx="2" fill="#fff" stroke={T} /><path d="M6 10.5l2.8 2.8L14.5 7" fill="none" stroke="#2e7d32" strokeWidth="2" /></>),
  rejeitar: (<><rect x="3" y="3" width="14" height="14" rx="2" fill="#fff" stroke={T} /><path d="M6.5 6.5l7 7M13.5 6.5l-7 7" stroke="#c62828" strokeWidth="2" /></>),
  controlar: (<>{folha()}<path d="M7.5 15.5l.8-2.6 5.5-5.5 1.8 1.8-5.5 5.5z" fill={C} stroke={C} strokeLinejoin="round" /></>),
  revisarIA: (<><text x="2" y="11" fontSize="8" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>abc</text><path d="M4 15l3 2.5 7-6" fill="none" stroke={C} strokeWidth="1.8" /></>),
  autor: (<><circle cx="10" cy="7" r="3.5" fill="#fff" stroke={T} /><path d="M3.5 17.5a6.5 6.5 0 0 1 13 0" fill="#f6e7c4" stroke={T} /></>),
  contar: (<><rect x="3" y="11" width="3" height="6" fill={C} /><rect x="8.5" y="7" width="3" height="10" fill={T} /><rect x="14" y="3.5" width="3" height="13.5" fill={C} /></>),
  mais: (<path d="M10 4v12M4 10h12" stroke={T} strokeWidth="1.8" />),
  menos: (<path d="M4 10h12" stroke={T} strokeWidth="1.8" />),
  zoom: (<><circle cx="8.5" cy="8.5" r="5" fill="#fff" stroke={T} strokeWidth="1.6" /><path d="M12.2 12.2l5 5" stroke={C} strokeWidth="2.2" strokeLinecap="round" /><text x="8.5" y="10.6" fontSize="5.5" textAnchor="middle" fill={T} fontFamily="Segoe UI, system-ui, sans-serif">1:1</text></>),
  largura: (<><rect x="4" y="3" width="12" height="14" fill="#fff" stroke={T} /><path d="M1.5 10h17M3.5 8l-2 2 2 2M16.5 8l2 2-2 2" fill="none" stroke={C} /></>),
  layoutImpressao: (<><rect x="4" y="1.5" width="12" height="8" fill="#fff" stroke={T} /><rect x="4" y="10.5" width="12" height="8" fill="#fff" stroke={T} />{linhas([4, 6.5, 13, 15.5], 6, 14, C)}</>),
  rascunho: (<><rect x="4" y="1.5" width="12" height="17" fill="#fff" stroke={T} />{linhas([4.5, 7, 9.5, 14, 16.5], 6, 14)}<path d="M4 11.7h12" stroke={C} strokeDasharray="1.5 1" /></>),
  marcaDagua: (<><rect x="4" y="2.5" width="12" height="15" fill="#fff" stroke={T} /><text x="10" y="11.5" fontSize="4" textAnchor="middle" fill={C} transform="rotate(-40 10 10)" fontFamily="Segoe UI, system-ui, sans-serif" fontWeight="700">RASCUNHO</text></>),
  bordasPagina: (<><rect x="4" y="2.5" width="12" height="15" fill="#fff" stroke={T} /><rect x="5.8" y="4.3" width="8.4" height="11.4" fill="none" stroke={C} strokeWidth="1.6" /></>),
  corPagina: (<><rect x="4" y="2.5" width="12" height="15" fill="#fbf2dc" stroke={T} /><path d="M8 13l4-6 2.5 2.5-4 4z" fill="#fff" stroke={C} /></>),
  configurar: (<><circle cx="10" cy="10" r="2.6" fill="none" stroke={C} strokeWidth="1.5" /><path d="M10 2.5v2.3M10 15.2v2.3M2.5 10h2.3M15.2 10h2.3M4.7 4.7l1.6 1.6M13.7 13.7l1.6 1.6M4.7 15.3l1.6-1.6M13.7 6.3l1.6-1.6" stroke={T} strokeWidth="1.6" /></>),
  opcoes: (<><circle cx="10" cy="10" r="2.6" fill="none" stroke={C} strokeWidth="1.5" /><path d="M10 2.5v2.3M10 15.2v2.3M2.5 10h2.3M15.2 10h2.3M4.7 4.7l1.6 1.6M13.7 13.7l1.6 1.6M4.7 15.3l1.6-1.6M13.7 6.3l1.6-1.6" stroke={T} strokeWidth="1.6" /></>),
  fonte: (<><text x="2" y="15" fontSize="13" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>A</text><path d="M12 16h6" stroke={C} strokeWidth="2" /><text x="11.5" y="13" fontSize="8" fontFamily="Segoe UI, system-ui, sans-serif" fill={C}>a</text></>),
  simbolo: (<text x="5" y="15.5" fontSize="14" fontFamily="Segoe UI, system-ui, sans-serif" fill={T}>§</text>),
  paragrafo: (<>{linhas([4, 7, 10], 3, 17)}{linhas([13, 16], 6, 17, C)}</>),
  espacamento: (<>{linhas([3.5, 16.5], 3, 17, C)}{linhas([8, 12], 3, 17)}</>),
};

export function Icone({ n, tam = 16 }) {
  const d = DESENHOS[n];
  if (!d) return null;
  return (
    <svg width={tam} height={tam} viewBox="0 0 20 20" fill="none" strokeWidth="1.2" aria-hidden="true" style={{ display: "block", flex: "none" }}>
      {d}
    </svg>
  );
}

export const temIcone = (n) => !!DESENHOS[n];
