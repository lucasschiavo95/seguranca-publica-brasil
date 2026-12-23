/* Panorama: o Brasil ou um estado mês a mês, com os cartões dos últimos 12 meses ou de um ano. */
import { f0, f1, intervaloMeses, listaE, nomeMes, nomeMesLongo, minuscula, semVariacao, variacao12, ateUltimo, anosInteiros, somaDoAno, primeiroComDado, parteAgentes } from '../util.js';
import { $, el, opcoes, aoRedimensionar, baixarCSV, cartao12, fraseDoAno, graficoMensal, guardarLink, lerLink, menuPeriodo, montarLink, verMais } from '../componentes.js';
import { DESCRICOES_UF } from '../textos.js';
import { avisoBrasilMeses, avisoSemIntervencao, estadoEscolhido, nomeUf, opcoesUf } from './escolha.js';

const ORDEM = ['mvi', 'mvi_sem_intervencao', 'morte_intervencao', 'homicidio', 'latrocinio', 'tentativa_homicidio', 'estupro',
  'roubo_veiculo', 'furto_veiculo', 'roubo_carga', 'mortes_esclarecer', 'transito', 'desaparecidos', 'armas', 'fuzis', 'mandados'];
const CARTOES = [
  ['mvi', 'Mortes violentas intencionais'], ['morte_intervencao', 'Mortes causadas por policiais e outros agentes do Estado'],
  ['latrocinio', 'Latrocínios'], ['estupro', 'Estupros'], ['roubo_veiculo', 'Roubos de veículo'], ['furto_veiculo', 'Furtos de veículo'],
];
// Atividade policial: sem cor de bom ou ruim
const NEUTROS = [['armas', 'Armas de fogo apreendidas', 'armas'], ['mandados', 'Mandados de prisão cumpridos', 'mandados']];

export function panorama(E, M) {
  const IUF = E.indicadores;
  const selLugar = $('#pn-lugar'), sel = $('#pn-indicador'), selPeriodo = $('#pn-periodo');
  // O endereço guarda as escolhas (#panorama?uf=SP&ind=mvi&ano=2025), para recarregar ou mandar a alguém
  const q = lerLink('panorama') || new URLSearchParams();
  const ufDoLink = M.ufs[q.get('uf')] ? q.get('uf') : '';
  opcoes(selLugar, opcoesUf(E, ['BR', 'Brasil']), ufDoLink || 'BR');
  opcoes(sel, ORDEM.filter((k) => IUF[k]).map((k) => [k, IUF[k].nome]), ORDEM.includes(q.get('ind')) && IUF[q.get('ind')] ? q.get('ind') : 'mvi');
  const guardar = () => guardarLink(montarLink('panorama', { uf: selLugar.value, ind: sel.value, ano: selPeriodo.value }));
  const descrever = () => { $('#pn-desc').textContent = DESCRICOES_UF[sel.value] || ''; };
  // Meses em que o Sinesp tem só parte dos registros do estado; pesam na comparação se estão nos últimos 24
  const incompletos = (lugar) => M.incompletos?.[lugar] || [];
  const semComparar = (lugar, meses) => incompletos(lugar).some((m) => meses.slice(-24).includes(m));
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

  // Estado com registros incompletos nesse período: o aviso fica junto dos números do Brasil
  const falta = avisoBrasilMeses(E, M, mBr.slice(-24));
  $('#nota-brasil').textContent = falta;
  $('#nota-brasil').hidden = !falta;

  const no = $('#pn-grafico');
  // Cartões: o ano escolhido ou, sem escolha, os 12 meses até o último com dado de cada um
  const desenharCartoes = () => {
    const lugar = selLugar.value, ano = selPeriodo.value;
    const mesesAno = ano ? M.meses.slice(0, M.meses.indexOf(`${ano}-12`) + 1) : [];
    const semInt = ano && lugar === 'BR' ? avisoSemIntervencao(E, ano) : '';
    const cartao = ([c, t, unidade]) => {
      const opc = {
        motivo: lugar === 'BR' ? 'nem todos os estados informaram'
          : c === 'mvi' && ano && E.sem_intervencao?.[lugar]?.includes(+ano) ? 'o estado não informou as mortes causadas por policiais'
            : 'o estado não informou todos os meses',
        ...(unidade ? { neutro: true, unidade } : {}),
      };
      if (ano) return cartao12(t, serie(lugar, c), M.meses, { ano, incompleto: semComparar(lugar, mesesAno), marca: c === 'mvi' && semInt, ...opc });
      const r = ateUltimo(M.meses, serie(lugar, c));
      const ate = r.meses.length && r.meses.length < M.meses.length ? r.meses[r.meses.length - 1] : null;
      return cartao12(t, r.s, r.meses, { ate, incompleto: semComparar(lugar, r.meses), ...opc });
    };
    $('#pn-cartoes').replaceChildren(...[...CARTOES, ...NEUTROS].filter(([c]) => IUF[c]).map(cartao));
    const cartoes = $('#pn-cartoes');
    const outros = [...cartoes.children].slice(4);
    verMais(cartoes, outros, `Ver os outros ${outros.length} indicadores`);
    const nota = $('#pn-nota');
    nota.textContent = ano && lugar === 'BR' ? [semInt, avisoBrasilMeses(E, M, mesesAno.slice(-24))].filter(Boolean).join(' ') : '';
    nota.hidden = !nota.textContent;
  };
  const desenharGrafico = () => {
    const lugar = selLugar.value, k = sel.value;
    const nome = nomeUf(E, lugar);
    const ind = IUF[k].nome;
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
      $('#pn-fonte').textContent = '';
      return;
    }
    // Fonte e cobertura: do primeiro ao último mês com dado, os meses que faltam no meio e os incompletos
    const i0 = primeiroComDado(s), faltam = s.slice(i0).filter((x) => x == null).length;
    const parciais = Object.entries(M.incompletos || {}).filter(([u]) => lugar === 'BR' || u === lugar)
      .map(([u, ms]) => `${lugar === 'BR' ? `${nomeUf(E, u)} com ` : ''}registros parciais em ${ms.length} ${ms.length > 1 ? 'meses' : 'mês'}`);
    $('#pn-fonte').textContent = `Fonte: Sinesp, do Ministério da Justiça. Cobertura: ${nomeMes(meses[i0])} a ${nomeMes(meses[meses.length - 1])}${
      [lugar === 'BR' ? 'soma dos 27 estados' : '', faltam ? `${faltam} ${faltam > 1 ? 'meses' : 'mês'} sem dado` : '', ...parciais].filter(Boolean).map((x) => `, ${x}`).join('')}.`;
    graficoMensal(no, meses, s, { incompletos: incompletos(lugar), descricao: `${ind} por mês, ${nome}, de ${nomeMes(meses[0])} a ${nomeMes(meses[meses.length - 1])}` });
    const { atual, antes, v: d } = variacao12(s);
    if (atual == null) leitura.textContent = `${nome} não informou todos os meses recentes de ${minuscula(ind)}. O último mês com dado é ${nomeMesLongo(meses[meses.length - 1])}.`;
    else {
      leitura.replaceChildren(`${nome}, ${minuscula(ind)}: `, el('b', { text: f0(atual) }),
        ` ${IUF[k].unidade} nos 12 meses até ${nomeMes(meses[meses.length - 1])}`,
        semComparar(lugar, meses) ? `. Não dá para comparar com os 12 meses anteriores: de ${intervaloMeses(incompletos(lugar))}, o Sinesp tem só parte dos registros do estado${incompletos(lugar).some((m) => meses.slice(-12).includes(m)) ? ', e o total acima fica abaixo do real' : ''}.`
          : antes == null ? '. Não dá para comparar com os 12 meses anteriores, porque faltam meses.' : !antes ? '.' : semVariacao(d) ? ', o mesmo que nos 12 meses anteriores.'
          : `, ${f1(Math.abs(d))}% ${d < 0 ? 'a menos' : 'a mais'} que nos 12 meses anteriores.`,
        meses.length === M.meses.length ? ''
          : lugar === 'BR' ? ' Os meses seguintes ficam de fora porque nem todos os estados já informaram.'
            : ' Os meses seguintes ainda não foram informados pelo estado.');
    }
    if (lugar === 'BR' && atual != null) leitura.append(` ${avisoBrasilMeses(E, M, meses.slice(-24))}`);
    // Parte no total das mortes violentas, nos mesmos 12 meses
    if (k === 'morte_intervencao' && atual != null) {
      const parte = parteAgentes(atual, variacao12(serie(lugar, 'mvi').slice(0, meses.length)).atual);
      if (parte != null) leitura.append(' As mortes por agentes do Estado são ', el('b', { text: `${f0(parte)}% das mortes violentas intencionais` }), ' do período.');
    }
    fraseDoAno(leitura, selPeriodo.value, somaDoAno(M.meses, serie(lugar, k), selPeriodo.value), IUF[k].unidade);
    const semInt = (k === 'mvi' && E.sem_intervencao?.[lugar]) || [];
    if (semInt.length) leitura.append(` O gráfico fica em branco em ${listaE(semInt.map(String))}, porque o estado não informou as mortes causadas por policiais.`);
    $('#pn-baixar').onclick = () => baixarCSV(`${k}_${lugar}_mensal.csv`, ['mes', ind, 'registro_incompleto'],
      meses.map((m, i) => [m, s[i] ?? '', incompletos(lugar).includes(m) ? 'sim' : 'não']));
  };
  const desenhar = () => { desenharCartoes(); desenharGrafico(); };
  menuPeriodo(selPeriodo, $('#pn-comparacao'), M.meses, anosInteiros(M.meses), () => { desenhar(); guardar(); }, q.get('ano') || '');
  const aplicar = (uf) => { selLugar.value = uf || 'BR'; desenhar(); };
  estadoEscolhido.ouvir(aplicar);
  selLugar.addEventListener('change', () => {
    desenhar();
    estadoEscolhido.mudar(selLugar.value === 'BR' ? '' : selLugar.value, aplicar);
    guardar();
  });
  sel.addEventListener('change', () => { descrever(); desenharGrafico(); guardar(); });
  descrever();
  aoRedimensionar(no, desenharGrafico);
  desenhar();
  if (ufDoLink) setTimeout(() => estadoEscolhido.mudar(ufDoLink, aplicar), 0);
}
