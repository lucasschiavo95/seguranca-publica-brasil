/* Cálculos e formatos usados pelas duas páginas. Nada aqui mexe na página, por isso dá para
   testar estas funções fora do navegador (testes/util.test.mjs). Usa o d3, carregado antes. */

const loc = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['R$ ', ''] });
export const f0 = loc.format(',.0f');
export const f1 = loc.format(',.1f');
export const f2 = loc.format(',.2f');
// Taxas pequenas com duas casas, as outras com uma
export const fTaxa = (v) => (v < 10 ? f2(v) : f1(v));
// Variação em porcentagem com sinal: "+3,2%", "−1,5%", "0,0%"; vazio vira "—"
export const fVar = (v) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${f1(Math.abs(v))}%`);

export const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
export const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
// Meses vêm como "2025-03"
export const parseMes = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1));
export const nomeMes = (m) => `${MESES[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
export const nomeMesLongo = (m) => `${MESES_LONGOS[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
// Meses seguidos: "agosto a dezembro de 2025" ou "agosto de 2025 a fevereiro de 2026"
export const intervaloMeses = (ms) => {
  const a = ms[0], b = ms[ms.length - 1];
  if (a === b) return nomeMesLongo(a);
  return `${a.slice(0, 4) === b.slice(0, 4) ? MESES_LONGOS[+a.slice(5, 7) - 1] : nomeMesLongo(a)} a ${nomeMesLongo(b)}`;
};
// Nome no meio da frase: só a primeira letra fica minúscula ("agente do Estado" continua igual)
export const minuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);
// Variação que, arredondada, dá 0,0%
export const semVariacao = (v) => v != null && Math.abs(v) < 0.05;
export const anoDe = (m) => +m.slice(0, 4);
// Mês-base do IPCA ("202510") por extenso: "outubro de 2025"
export const mesBase = (aaaamm) => nomeMesLongo(`${aaaamm.slice(0, 4)}-${aaaamm.slice(4, 6)}`);

// Cores das séries de um gráfico, em ordem fixa (definidas no CSS)
const CORES = ['--serie-1', '--serie-2', '--serie-3', '--serie-4', '--serie-5'];
export const cor = (i) => `var(${CORES[i % CORES.length]})`;

// "a, b e c"
export const listaE = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : String(xs[0]));
// Posição num ranking: "maior" no 1º lugar, "4º maior" (gasto) ou "4ª maior" (taxa) nos outros
export const maiorM = (n) => (n === 1 ? 'maior' : `${n}º maior`);
export const maiorF = (n) => (n === 1 ? 'maior' : `${n}ª maior`);
// Posição de v entre vals: 1 + quantos são maiores (empates dividem a posição)
export const posicao = (vals, v) => vals.filter((x) => x > v).length + 1;
export const porCemMil = (n, pop) => (n == null || !pop ? null : n / pop * 1e5);

// ---------- séries mensais ----------
// Soma que só existe se nenhum mês faltar
export const somaCompleta = (vs) => (vs.some((v) => v == null) ? null : d3.sum(vs));
// Soma móvel de 12 meses: cada mês com os 11 anteriores
export const soma12 = (s) => s.map((_, i) => (i >= 11 ? somaCompleta(s.slice(i - 11, i + 1)) : null));
// Soma dos n meses que terminam desloc meses antes do fim
export function somaUltimos(serie, n, desloc) {
  const fim = serie.length - desloc;
  return fim - n < 0 ? null : somaCompleta(serie.slice(fim - n, fim));
}
// Variação, em %, dos últimos 12 meses sobre os 12 anteriores
export function variacao12(s) {
  const atual = somaUltimos(s, 12, 0), antes = somaUltimos(s, 12, 12);
  return { atual, antes, v: atual != null && antes ? (atual / antes - 1) * 100 : null };
}
// Índice do primeiro mês com dado
export const primeiroComDado = (s) => Math.max(0, s.findIndex((v) => v != null));
// A série cortada no último mês com dado
export function ateUltimo(meses, s) {
  let fim = s.length;
  while (fim > 0 && s[fim - 1] == null) fim -= 1;
  return { meses: meses.slice(0, fim), s: s.slice(0, fim) };
}
// Anos com os 12 meses na base, do mais recente para o mais antigo: ['2025', '2024', ...]
export const anosInteiros = (meses) => meses.filter((m) => m.endsWith('-12') && meses.includes(`${m.slice(0, 4)}-01`)).map((m) => m.slice(0, 4)).reverse();
// Soma dos 12 meses de um ano; null se falta algum
export const somaDoAno = (meses, serie, ano) => {
  const fim = meses.indexOf(`${ano}-12`) + 1;
  return fim < 12 ? null : somaCompleta(serie.slice(fim - 12, fim));
};
// O que mudou na taxa de um lugar entre dois anos ([ano, casos, habitantes], antes e depois), em palavras.
// Só diz "subiu" ou "caiu" quando a diferença não cabe na oscilação normal de contagens pequenas (2 desvios)
export function mudanca([a0, n0, p0], [a1, n1, p1]) {
  const periodo = `entre ${a0} e ${a1}`;
  if (!n0 && !n1) return { texto: `foi zero em ${a0} e em ${a1}` };
  const t0 = n0 / p0, t1 = n1 / p1, v = n0 ? (t1 / t0 - 1) * 100 : null;
  if (v != null && Math.abs(v) < 5) return { texto: `quase não mudou ${periodo}` };
  if (Math.abs(t1 - t0) < 2 * Math.sqrt(n0 / p0 ** 2 + n1 / p1 ** 2)) {
    return v != null && Math.abs(v) < 20 ? { texto: `mudou pouco ${periodo}` } : { poucos: true };
  }
  const subiu = t1 > t0;
  return { subiu, texto: v == null ? `saiu de zero e subiu ${periodo}` : v >= 200 ? `mais que triplicou ${periodo}` : n1 ? `${subiu ? 'subiu' : 'caiu'} ${f0(Math.abs(v))}% ${periodo}` : `caiu a zero ${periodo}` };
}
// Um zero no meio de anos com muitos casos costuma ser falta de registro na fonte, não ausência de crime
export function zeroSuspeito(valores, i) {
  if (valores[i] !== 0) return false;
  const outros = valores.filter((v, j) => j !== i && v != null).sort((a, b) => a - b);
  return outros.length > 0 && outros[outros.length >> 1] >= 10;
}
// Um número muito acima de todos os outros anos: um caso excepcional (um acidente com muitas vítimas)
// ou erro de registro na fonte. Não dá para saber qual só pelos números
export function picoSuspeito(valores, i) {
  const outros = valores.filter((v, j) => j !== i && v != null);
  return outros.length >= 3 && valores[i] >= 20 && valores[i] >= 5 * Math.max(1, ...outros);
}
// "1 vítima", "2 vítimas"
export const contar = (n, unidade) => `${f0(n)} ${n === 1 ? unidade.replace(/s$/, '') : unidade}`;
// Totais dos anos que têm os 12 meses: [[ano, soma], ...]
export function totaisAnuais(meses, serie) {
  return d3.rollups(meses.map((m, i) => [anoDe(m), serie[i]]), (g) => ({ n: g.length, soma: d3.sum(g, (d) => d[1]) }), (d) => d[0])
    .filter(([, r]) => r.n === 12).map(([ano, r]) => [ano, r.soma]);
}

// ---------- estados ----------
/* Gasto por habitante. med: 'total', a função segurança pública inteira; 'sem', ela sem aposentadorias
   e pensões; 'prisoes', como 'sem', mais a função 14 (Direitos da Cidadania), em que muitos estados
   pagam os presídios, e a custódia lançada em outras funções: é a medida em que mais se comparam. */
export function gastoPorHabitante(u, i, med) {
  const g = u.gasto, t = g.total[i];
  if (t == null) return null;
  if (med === 'total') return t / u.populacao[i];
  if (g.inativos[i] == null) return null;
  const sem = t - g.inativos[i];
  if (med === 'sem') return sem / u.populacao[i];
  const partes = [g.cidadania?.[i], g.inativos_cidadania?.[i], g.custodia_outras?.[i]];
  return partes.some((v) => v == null) ? null : (sem + partes[0] - partes[1] + partes[2]) / u.populacao[i];
}
// Parte das mortes violentas intencionais causada por agentes do Estado, em % (null se faltar um dos dois)
export const parteAgentes = (agentes, mvi) => (agentes == null || !mvi ? null : agentes / mvi * 100);
export const taxaMvi = (u, i) => porCemMil(u.valores.mvi[i], u.populacao[i]);
// A União paga a maior parte das polícias do DF (Fundo Constitucional): fica fora da comparação de gasto
export const UF_FORA_GASTO = 'DF';
// Antigos territórios: a União paga parte dos policiais, e o gasto do estado fica abaixo do real
export const UF_PARTE_UNIAO = ['AP', 'RO', 'RR'];

// ---------- busca de municípios ----------
export const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const SIGLAS_UF = new Set('AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' '));

// Nome para comparar na busca: sem acento, hífen nem apóstrofo ("Embu-Guaçu", "Dias d'Ávila")
export const chaveMun = (t) => semAcento(t).replace(/['’`.]/g, '').replace(/[-\s]+/g, ' ').trim();
const ESTADOS = {
  acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF', 'espirito santo': 'ES',
  goias: 'GO', maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS', minas: 'MG', 'minas gerais': 'MG', para: 'PA', paraiba: 'PB',
  parana: 'PR', pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS',
  rondonia: 'RO', roraima: 'RR', 'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO',
};
// Apelidos, outra grafia e nome antigo, pelo código do IBGE
const APELIDOS = {
  bh: '3106200', beaga: '3106200', poa: '4314902', sampa: '3550308', floripa: '4205407', acu: '2400208', 'governador edison lobao': '2104552',
};
// Trocas, faltas e sobras de letra entre dois textos
function distancia(a, b) {
  let linha = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const nova = [i];
    for (let j = 1; j <= b.length; j += 1) nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] !== b[j - 1]));
    linha = nova;
  }
  return linha[b.length];
}

/* Procura municípios pelo nome, sem diferença de acento ou maiúscula: primeiro o nome exato ("bora"
   acha Borá antes de Boracéia), os que começam com o texto, depois os que o contêm, os mais populosos antes.
   "campinas sp" ou "campinas (sp)" filtra pelo estado. A sigla ou o nome de um estado traz também as maiores
   cidades dele. Sem nenhum resultado, traz os nomes mais parecidos ("curutiba").
   lista: [{nome, uf, cod, pop, chave: chaveMun(nome)}] */
export function procurarMun(lista, texto, n = 8, comUf = true) {
  let q = semAcento(texto).replace(/\s+/g, ' ');
  if (!chaveMun(q)) return [];
  let uf = null;
  const m = q.match(/^(.*?)[\s,(-]+([a-z]{2})\)?$/);
  if (comUf && m && SIGLAS_UF.has(m[2].toUpperCase())) { q = m[1]; uf = m[2].toUpperCase(); }
  q = chaveMun(q).replace(/^sta /, 'santa ').replace(/^sto /, 'santo ');
  const ok = (x) => !uf || x.uf === uf;
  const maiores = (a, b) => b.pop - a.pop;
  const porPop = (a, b) => (b.chave === q) - (a.chave === q) || maiores(a, b);
  const comeca = lista.filter((x) => ok(x) && x.chave.startsWith(q)).sort(porPop);
  const contem = lista.filter((x) => ok(x) && !x.chave.startsWith(q) && x.chave.includes(q)).sort(porPop);
  // O apelido vale inteiro ou, a partir de 5 letras, enquanto é digitado
  const codApelido = APELIDOS[Object.keys(APELIDOS).find((k) => k === q || (q.length > 4 && k.startsWith(q)))] || null;
  const exato = comeca.filter((x) => x.chave === q), apelido = lista.filter((x) => ok(x) && codApelido === x.cod);
  const sigla = SIGLAS_UF.has(q.toUpperCase()) ? q.toUpperCase() : null, estado = uf ? null : sigla || ESTADOS[q];
  const doEstado = estado ? lista.filter((x) => x.uf === estado).sort(maiores).slice(0, sigla ? n / 2 : n) : [];
  const achados = [...new Set([...exato, ...apelido, ...doEstado, ...comeca, ...contem])].slice(0, n);
  if (achados.length) return achados;
  // As duas últimas letras podem ser o começo de uma palavra ("sao jose do rio pr"): sem resultado, busca o texto todo
  const outra = uf ? procurarMun(lista, texto, n, false) : [];
  if (outra.length || q.length < 5) return outra;
  const limite = q.length < 8 ? 1 : 2;
  return lista.filter((x) => ok(x) && Math.abs(x.chave.length - q.length) <= limite)
    .map((x) => ({ x, d: distancia(q, x.chave) })).filter(({ d }) => d <= limite)
    .sort((a, b) => a.d - b.d || maiores(a.x, b.x)).slice(0, 4).map(({ x }) => x);
}
