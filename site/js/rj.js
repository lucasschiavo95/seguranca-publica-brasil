/* Página do RJ (rj.html). Lê dados/areas.json, dados/estado_mensal.json, dados/gasto.json e
   dados/mapa.json, gerados por scripts/montar_site.py; depois, dados/estados.json (o RJ entre os
   estados) e dados/acoes.json (ação policial). */
import {
  f0, f1, nomeMes, nomeMesLongo, MESES_LONGOS, anoDe, listaE, maiorM, maiorF, posicao, variacao12, primeiroComDado, soma12, anosInteiros, somaDoAno,
  gastoPorHabitante, taxaMvi, UF_FORA_GASTO,
} from './util.js';
import { $, el, chegou, mostrarConferencia, pegar, rodar, segurarPosicao, aoRedimensionar, cartao12, fraseDoAno, graficoMensal, menuPeriodo, tabelaAnual, prepararRolagens, prepararRecolhidos, verMais } from './componentes.js';
import { AVISOS } from './textos.js';
import { preencherIndicadores, ligarDescricao } from './rj/indicadores.js';
import { consultaERanking } from './rj/consulta.js';
import { acaoPolicial } from './rj/acao.js';
import { gasto } from './rj/gasto.js';

const CARTOES = [
  ['letalidade_violenta', 'Mortes violentas intencionais'],
  ['hom_por_interv_policial', 'Mortes por intervenção de agente do Estado'],
  ['total_roubos', 'Roubos'],
  ['total_furtos', 'Furtos'],
  ['estupro', 'Estupros'],
  ['estelionato', 'Estelionatos (golpes)'],
];

// Visão geral: o estado nos últimos 12 meses, ou num ano, e um indicador mês a mês
function visaoGeral(D) {
  const ESTADO = D.estado, IND = D.ind, INICIO = D.inicio;
  const meses = ESTADO.meses;
  const ultimo = meses[meses.length - 1];
  $('#ultimo-mes').textContent = nomeMesLongo(ultimo);
  const cartoes = () => {
    $('#cartoes').replaceChildren(...CARTOES.map(([k, titulo]) => cartao12(titulo, ESTADO.serie[k], meses, { ano: $('#vg-periodo').value })));
    verMais($('#cartoes'), [...$('#cartoes').children].slice(4), 'Ver os outros 2 indicadores', true);
  };
  cartoes();

  const { atual: a, v } = variacao12(ESTADO.serie.letalidade_violenta);
  $('#lede').replaceChildren(
    `Entre ${nomeMesLongo(meses[meses.length - 12])} e ${nomeMesLongo(ultimo)}, o estado registrou `,
    el('b', { text: f0(a) }),
    ' mortes violentas intencionais (homicídios, latrocínios, mortes por policiais e outras), ',
    el('b', { text: `${f1(Math.abs(v))}%` }),
    v < 0 ? ' a menos que nos 12 meses anteriores.' : ' a mais que nos 12 meses anteriores.');

  const sel = $('#vg-indicador');
  preencherIndicadores(D, sel, 'letalidade_violenta');
  ligarDescricao(sel, $('#vg-desc'));
  const no = $('#vg-grafico');
  const desenhar = () => {
    const k = sel.value;
    const i0 = primeiroComDado(ESTADO.serie[k]);
    const ms = meses.slice(i0);
    const serie = ESTADO.serie[k].slice(i0);
    graficoMensal(no, ms, serie, { descricao: `${IND[k]} por mês no estado do Rio de Janeiro, de ${nomeMes(ms[0])} a ${nomeMes(ultimo)}` });

    $('#vg-fonte').textContent = `Fonte: ISP-RJ. Cobertura: ${nomeMes(ms[0])} a ${nomeMes(ultimo)}.`;

    // O que o gráfico mostra, em uma frase
    const mov = soma12(serie);
    const atual = mov[mov.length - 1];
    const validos = mov.map((d, i) => [d, i]).filter(([d]) => d != null);
    const leitura = $('#vg-leitura');
    leitura.replaceChildren(`${IND[k]}: `, el('b', { text: f0(atual) }), ' registros nos últimos 12 meses');
    // Pico e piso só fazem sentido com alguns anos de série
    if (validos.length < 36) leitura.append('.');
    else {
      const [pico, iPico] = validos.reduce((m, c) => (c[0] > m[0] ? c : m));
      const [piso] = validos.reduce((m, c) => (c[0] < m[0] ? c : m));
      if (atual >= pico) leitura.append(', o maior nível da série.');
      else {
        leitura.append(', ', el('b', { text: `${f0((1 - atual / pico) * 100)}%` }),
          ` abaixo do pico (${f0(pico)} nos 12 meses até ${nomeMes(ms[iPico])})`,
          atual <= piso ? ` e o menor nível desde ${anoDe(ms[0])}.` : '.');
      }
    }
    fraseDoAno(leitura, $('#vg-periodo').value, somaDoAno(meses, ESTADO.serie[k], $('#vg-periodo').value), 'registros');
    const aviso = $('#vg-aviso');
    aviso.textContent = AVISOS[k] || (INICIO[k] ? `O ISP só publica este indicador à parte desde ${nomeMesLongo(INICIO[k])}.` : '');
    aviso.hidden = !aviso.textContent;
    tabelaAnual($('#vg-tabela'), ms, serie, `${IND[k]} (registros)`);
  };
  menuPeriodo($('#vg-periodo'), $('#vg-comparacao'), meses, anosInteiros(meses), () => { cartoes(); desenhar(); });
  sel.addEventListener('change', desenhar);
  aoRedimensionar(no, desenhar);
  desenhar();
}

// Destaques do topo: o RJ entre os estados (dados do Sinesp, da página do Brasil)
function destaques(E) {
  const i = E.anos.length - 1, ano = E.anos[i];
  const rj = E.ufs.find((u) => u.sigla === 'RJ');
  const itens = [];
  // Os links levam à comparação da página do Brasil, já com o RJ em destaque
  const item = (numero, frase, link, href) => el('li', { class: 'destaque-item' },
    el('p', { class: 'destaque-num', text: numero }), el('p', { text: frase }), el('a', { href, text: link }));

  // Mortes violentas: posição do RJ e taxa do Brasil
  const t = rj && taxaMvi(rj, i);
  if (t != null) {
    const taxas = E.ufs.map((u) => taxaMvi(u, i)).filter((x) => x != null);
    itens.push(item(`${f1(t)} por 100 mil`,
      `Mortes violentas no RJ em ${ano}: a ${maiorF(posicao(taxas, t))} taxa entre os ${taxas.length} estados. No Brasil, ${f1(taxaMvi(E.brasil, i))}.`,
      'Comparar os estados', `index.html#estados?uf=RJ&ind=mvi&ano=${ano}`));
  }
  // Fuzis apreendidos: parte do total do país
  const fz = rj?.valores.fuzis?.[i] ?? null, fzBr = E.brasil.valores.fuzis?.[i];
  if (fz != null && fzBr) {
    itens.push(item(`${f0(fz)} fuzis`,
      `apreendidos no RJ em ${ano}, ${f0(fz / fzBr * 100)}% dos fuzis apreendidos no país, com ${f0(rj.populacao[i] / E.brasil.populacao[i] * 100)}% da população.`,
      'Ver fuzis por estado', `index.html#estados?uf=RJ&ind=fuzis&ano=${ano}`));
  }
  // Gasto por habitante com segurança e prisões, sem aposentadorias, no último ano com gasto
  const iG = E.anos.map((a, j) => j).reverse().find((j) => rj && gastoPorHabitante(rj, j, 'prisoes') != null);
  if (iG != null) {
    const g = gastoPorHabitante(rj, iG, 'prisoes');
    const gastos = E.ufs.filter((u) => u.sigla !== UF_FORA_GASTO).map((u) => gastoPorHabitante(u, iG, 'prisoes')).filter((x) => x != null);
    itens.push(item(`R$ ${f0(g)} por habitante`,
      `foi o gasto do governo do RJ com segurança e prisões em ${E.anos[iG]}, sem aposentadorias: o ${maiorM(posicao(gastos, g))} entre os ${gastos.length} estados com dados comparáveis.`,
      'Ver gasto e resultado', 'index.html#gasto'));
  }
  const ul = $('#destaques');
  ul.replaceChildren(...itens);
  ul.hidden = !itens.length;
  $('#destaques-nota').hidden = !itens.length;
}

prepararRecolhidos();
prepararRolagens();
mostrarConferencia();
segurarPosicao();

// A visão geral aparece assim que o arquivo do estado chega. O das áreas é bem maior: as seções que
// dependem dele avisam que estão carregando.
const base = pegar('dados/estado_mensal.json').then((estado) => {
  const D = { estado, ind: estado.indicadores, grupos: estado.grupos, inicio: estado.inicio || {} };
  const revisar = estado.meses_sem_errata || [];
  if (revisar.length) {
    // "outubro e novembro de 2026" quando os meses são do mesmo ano
    const mesmoAno = new Set(revisar.map((m) => m.slice(0, 4))).size === 1;
    const nomes = revisar.map((m, i) => (mesmoAno && i < revisar.length - 1 ? MESES_LONGOS[+m.slice(5) - 1] : nomeMesLongo(m)));
    $('#revisao').textContent = `Os números de ${listaE(nomes)} ainda podem ser revistos pelo ISP.`;
  }
  rodar([['visão geral', visaoGeral]], D);
  $('#atualizado').textContent = `Dados de crimes até ${nomeMesLongo(estado.meses[estado.meses.length - 1])}.`;
  return D;
});
base.finally(() => chegou('#ultimo-mes', '#lede', '#cartoes')).catch((erro) => {
  $('#lede').textContent = 'Não foi possível carregar os dados. Tente recarregar a página.';
  console.error(erro);
});

// Monta uma parte da página quando os arquivos dela chegam; até lá, e se falhar, avisa nas seções.
// Enquanto carrega, os campos ficam apagados e sem uso (inert)
function quandoChegar(secoes, arquivos, montar) {
  const avisos = secoes.map((s) => {
    const aviso = el('p', { class: 'aviso', text: 'Carregando…' });
    $(`${s} > .sub`).after(aviso);
    return aviso;
  });
  const campos = secoes.flatMap((s) => [...$(s).children].filter((x) => !x.matches('h2, .sub, .aviso')));
  campos.forEach((x) => { x.inert = true; });
  return Promise.all([base, ...arquivos]).then(([D, ...dados]) => {
    avisos.forEach((a) => a.remove());
    campos.forEach((x) => { x.inert = false; });
    montar(D, ...dados);
  }).catch((erro) => {
    secoes.forEach((s, i) => {
      $(s).classList.add('sem-dados');
      avisos[i].textContent = 'Não foi possível carregar esta parte. Tente recarregar a página.';
    });
    console.error(erro);
  });
}
const depois = { priority: 'low' };
pegar('dados/estados.json').then((E) => rodar([['destaques', destaques]], E))
  .finally(() => chegou('#destaques', '#destaques-nota')).catch((erro) => console.error(erro));
quandoChegar(['#gasto'], [pegar('dados/gasto.json')], (D, dados) => {
  rodar([['gasto', gasto]], { ...D, gasto: dados });
  $('#atualizado').append(` Gasto até ${dados.anos[dados.anos.length - 1].ano}.`);
});
const areas = pegar('dados/areas.json', depois);
quandoChegar(['#consulta', '#ranking'], [areas, pegar('dados/mapa.json', depois)], (D, dados, mapa) => {
  rodar([['consulta e ranking', consultaERanking]], { ...D, areas: dados, mapa });
});
// A ação policial é a última a ser pedida, para não atrasar o resto
Promise.all([base, areas]).then(async ([D, dados]) => acaoPolicial({ ...D, areas: dados }, await pegar('dados/acoes.json')))
  .catch((erro) => { $('#ap-cartoes').replaceChildren(el('p', { class: 'sub', text: 'Não foi possível carregar a ação policial.' })); console.error(erro); });
