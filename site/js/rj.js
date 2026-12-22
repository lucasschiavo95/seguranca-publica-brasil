/* Página do RJ (rj.html). Lê dados/areas.json, dados/estado_mensal.json, dados/gasto.json e
   dados/mapa.json, gerados por scripts/montar_site.py; depois, dados/estados.json (o RJ entre os
   estados) e dados/acoes.json (ação policial). */
import {
  f0, f1, nomeMes, nomeMesLongo, MESES_LONGOS, anoDe, listaE, maiorM, maiorF, posicao, variacao12, primeiroComDado, soma12,
  gastoPorHabitante, taxaMvi, UF_FORA_GASTO,
} from './util.js';
import { $, el, pegar, rodar, aoRedimensionar, cartao12, graficoMensal, tabelaAnual, prepararRolagens, prepararRecolhidos, verMais } from './componentes.js';
import { AVISOS } from './textos.js';
import { preencherIndicadores, ligarDescricao } from './rj/indicadores.js';
import { consultaERanking } from './rj/consulta.js';
import { acaoPolicial } from './rj/acao.js';
import { gasto } from './rj/gasto.js';

const CARTOES = [
  ['letalidade_violenta', 'Letalidade violenta'],
  ['hom_por_interv_policial', 'Mortes por intervenção de agente do Estado'],
  ['total_roubos', 'Roubos'],
  ['total_furtos', 'Furtos'],
  ['estupro', 'Estupros'],
  ['estelionato', 'Estelionatos (golpes)'],
];

// Visão geral: o estado nos últimos 12 meses e um indicador mês a mês
function visaoGeral(D) {
  const ESTADO = D.estado, IND = D.ind, INICIO = D.inicio;
  const meses = ESTADO.meses;
  const ultimo = meses[meses.length - 1];
  $('#ultimo-mes').textContent = nomeMesLongo(ultimo);
  $('#cartoes').replaceChildren(...CARTOES.map(([k, titulo]) => cartao12(titulo, ESTADO.serie[k], meses)));
  verMais($('#cartoes'), [...$('#cartoes').children].slice(4), 'Ver os outros 2 indicadores', true);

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
    const aviso = $('#vg-aviso');
    aviso.textContent = AVISOS[k] || (INICIO[k] ? `O ISP só publica este indicador à parte desde ${nomeMesLongo(INICIO[k])}.` : '');
    aviso.hidden = !aviso.textContent;
    tabelaAnual($('#vg-tabela'), ms, serie, `${IND[k]} (registros)`);
  };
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
Promise.all(['dados/areas.json', 'dados/estado_mensal.json', 'dados/gasto.json', 'dados/mapa.json'].map(pegar))
  .then(([areas, estado, gastoDados, mapa]) => {
    const D = { areas, estado, gasto: gastoDados, mapa, ind: areas.indicadores, inicio: areas.inicio || {} };
    const revisar = estado.meses_sem_errata || [];
    if (revisar.length) {
      // "outubro e novembro de 2026" quando os meses são do mesmo ano
      const mesmoAno = new Set(revisar.map((m) => m.slice(0, 4))).size === 1;
      const nomes = revisar.map((m, i) => (mesmoAno && i < revisar.length - 1 ? MESES_LONGOS[+m.slice(5) - 1] : nomeMesLongo(m)));
      $('#revisao').textContent = `Os números de ${listaE(nomes)} ainda podem ser revistos pelo ISP.`;
    }
    rodar([['visão geral', visaoGeral], ['consulta e ranking', consultaERanking], ['gasto', gasto]], D);
    $('#atualizado').textContent = `Dados de crimes até ${nomeMesLongo(estado.meses[estado.meses.length - 1])}. Gasto até ${gastoDados.anos[gastoDados.anos.length - 1].ano}.`;
    // O RJ entre os estados (destaques do topo) vem à parte
    pegar('dados/estados.json').then((E) => rodar([['destaques', destaques]], E)).catch((erro) => console.error(erro));
    // A ação policial vem num arquivo à parte, carregado depois, para não atrasar o resto
    pegar('dados/acoes.json').then((AC) => acaoPolicial(D, AC))
      .catch((erro) => { $('#ap-cartoes').replaceChildren(el('p', { class: 'sub', text: 'Não foi possível carregar a ação policial.' })); console.error(erro); });
  }).catch((erro) => {
    $('#lede').textContent = 'Não foi possível carregar os dados. Tente recarregar a página.';
    console.error(erro);
  });
