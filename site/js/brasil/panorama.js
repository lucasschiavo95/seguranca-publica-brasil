/* Panorama: o Brasil ou um estado mês a mês, com os cartões dos últimos 12 meses. */
import { f0, f1, nomeMes, nomeMesLongo, minuscula, semVariacao, variacao12, ateUltimo } from '../util.js';
import { $, el, opcoes, aoRedimensionar, baixarCSV, cartao12, graficoMensal } from '../componentes.js';
import { DESCRICOES_UF } from '../textos.js';
import { estadoEscolhido, nomeUf, opcoesUf } from './escolha.js';

const ORDEM = ['mvi', 'homicidio', 'morte_intervencao', 'latrocinio', 'tentativa_homicidio', 'estupro',
  'roubo_veiculo', 'furto_veiculo', 'roubo_carga', 'mortes_esclarecer', 'transito', 'desaparecidos', 'armas', 'fuzis', 'mandados'];
const CARTOES = [
  ['mvi', 'Mortes violentas intencionais'], ['morte_intervencao', 'Mortes causadas por policiais e outros agentes do Estado'],
  ['latrocinio', 'Latrocínios'], ['estupro', 'Estupros'], ['roubo_veiculo', 'Roubos de veículo'], ['furto_veiculo', 'Furtos de veículo'],
];
// Atividade policial: sem cor de bom ou ruim
const NEUTROS = [['armas', 'Armas de fogo apreendidas', 'armas'], ['mandados', 'Mandados de prisão cumpridos', 'mandados']];

export function panorama(E, M) {
  const IUF = E.indicadores;
  const selLugar = $('#pn-lugar'), sel = $('#pn-indicador');
  opcoes(selLugar, opcoesUf(E, ['BR', 'Brasil']), 'BR');
  opcoes(sel, ORDEM.filter((k) => IUF[k]).map((k) => [k, IUF[k].nome]), 'mvi');
  const descrever = () => { $('#pn-desc').textContent = DESCRICOES_UF[sel.value] || ''; };
  const serie = (lugar, k) => (lugar === 'BR' ? M.brasil[k] : M.ufs[lugar][k]);

  // Abertura: Brasil, últimos 12 meses completos
  const { meses: mBr, s: mviBr } = ateUltimo(M.meses, M.brasil.mvi);
  const ultimo = mBr[mBr.length - 1];
  $('#ultimo-mes').textContent = nomeMesLongo(ultimo);
  const { atual: a, v } = variacao12(mviBr);
  const pop = E.brasil.populacao[E.brasil.populacao.length - 1];
  $('#lede').replaceChildren(
    `Entre ${nomeMesLongo(mBr[mBr.length - 12])} e ${nomeMesLongo(ultimo)}, o Brasil registrou `,
    el('b', { text: f0(a) }),
    ' mortes violentas intencionais (homicídios, latrocínios, mortes causadas por policiais e outras), ',
    el('b', { text: `${f1(Math.abs(v))}%` }),
    `${v < 0 ? ' a menos' : ' a mais'} que nos 12 meses anteriores: cerca de ${f1(a / pop * 1e5)} por 100 mil habitantes.`);

  const no = $('#pn-grafico');
  const desenhar = () => {
    const lugar = selLugar.value, k = sel.value;
    const nome = nomeUf(E, lugar);
    const ind = IUF[k].nome;
    // Cartões: cada um até o último mês com dado
    const cartao = ([c, t, unidade]) => {
      const r = ateUltimo(M.meses, serie(lugar, c));
      const ate = r.meses.length && r.meses.length < M.meses.length ? r.meses[r.meses.length - 1] : null;
      return cartao12(t, r.s, r.meses, { ate, ...(unidade ? { neutro: true, unidade } : {}) });
    };
    $('#pn-cartoes').replaceChildren(...[...CARTOES, ...NEUTROS].filter(([c]) => IUF[c]).map(cartao));

    const { meses, s } = ateUltimo(M.meses, serie(lugar, k));
    $('#pn-titulo').textContent = `${ind} por mês: ${nome}`;
    const leitura = $('#pn-leitura');
    if (!meses.length) {
      // Indicador que o lugar não informou em nenhum mês (ou, no Brasil, que algum estado nunca informou)
      no.replaceChildren(el('p', { class: 'sub', text: 'Sem dados para esta escolha.' }));
      leitura.textContent = lugar === 'BR'
        ? `O Brasil não tem o total de ${minuscula(ind)}: nem todos os estados informam esse dado ao Sinesp.`
        : `${nome} não informa ${minuscula(ind)} ao Sinesp.`;
      $('#pn-baixar').onclick = null;
      return;
    }
    graficoMensal(no, meses, s, { descricao: `${ind} por mês, ${nome}, de ${nomeMes(meses[0])} a ${nomeMes(meses[meses.length - 1])}` });
    const { atual, antes, v: d } = variacao12(s);
    if (atual == null) leitura.textContent = `${nome} não informou todos os meses recentes de ${minuscula(ind)}.`;
    else {
      leitura.replaceChildren(`${nome}, ${minuscula(ind)}: `, el('b', { text: f0(atual) }),
        ` ${IUF[k].unidade} nos 12 meses até ${nomeMes(meses[meses.length - 1])}`,
        !antes ? '.' : semVariacao(d) ? ', o mesmo que nos 12 meses anteriores.'
          : `, ${f1(Math.abs(d))}% ${d < 0 ? 'a menos' : 'a mais'} que nos 12 meses anteriores.`,
        meses.length === M.meses.length ? ''
          : lugar === 'BR' ? ' Os meses seguintes ficam de fora porque nem todos os estados já informaram.'
            : ' Os meses seguintes ainda não foram informados pelo estado.');
    }
    $('#pn-baixar').onclick = () => baixarCSV(`${k}_${lugar}_mensal.csv`, ['mes', ind], meses.map((m, i) => [m, s[i] ?? '']));
  };
  const aplicar = (uf) => { selLugar.value = uf || 'BR'; desenhar(); };
  estadoEscolhido.ouvir(aplicar);
  selLugar.addEventListener('change', () => {
    desenhar();
    estadoEscolhido.mudar(selLugar.value === 'BR' ? '' : selLugar.value, aplicar);
  });
  sel.addEventListener('change', () => { descrever(); desenhar(); });
  descrever();
  aoRedimensionar(no, desenhar);
  desenhar();
}
