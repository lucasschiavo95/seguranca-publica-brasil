/* Ação policial no RJ: prisões, apreensões e a taxa de elucidação das mortes (ISP). */
import { f0, f1, cor, nomeMes, variacao12, somaUltimos, anosInteiros, somaDoAno } from '../util.js';
import { $, el, opcao, aoRedimensionar, baixarCSV, cartao12, fraseDoAno, graficoLinhas, graficoMensal, legendaLinhas, menuPeriodo, tabela, tabelaAnual, verMais } from '../componentes.js';
import { DESCRICOES_ACOES } from '../textos.js';

const CARTOES = ['apf', 'cmp', 'aaapai', 'apreensao_drogas', 'armas_fogo', 'recuperacao_veiculos'];

// D: dados da página (D.areas); AC: dados/acoes.json
export function acaoPolicial(D, AC) {
  const INDA = AC.indicadores;
  const cartoes = () => {
    $('#ap-cartoes').replaceChildren(...CARTOES.map((k) => cartao12(INDA[k].nome, AC.estado[k], AC.meses_estado, { neutro: true, unidade: INDA[k].unidade, ano: $('#ap-periodo').value })));
    verMais($('#ap-cartoes'), [...$('#ap-cartoes').children].slice(4), 'Ver os outros 2 indicadores', true);
  };
  // Só os anos em que todos os cartões têm dado
  const anos = anosInteiros(AC.meses_estado).filter((a) => CARTOES.every((k) => `${a}-01` >= INDA[k].inicio));
  menuPeriodo($('#ap-periodo'), $('#ap-comparacao'), AC.meses_estado, anos, () => { cartoes(); desenhar(); });
  cartoes();

  const sel = $('#ap-indicador'), selArea = $('#ap-area');
  sel.replaceChildren(...Object.entries(INDA).map(([k, v]) => opcao(v.nome, k, k === 'apf')));
  selArea.replaceChildren(...D.areas.areas.map((a, i) => new Option(a.nome, a.nome, i === 0, i === 0)));
  const no = $('#ap-grafico');

  // Série escolhida, sem os meses de antes de o dado existir
  const dados = () => {
    const k = sel.value, area = selArea.value;
    const doEstado = area === D.areas.areas[0].nome;
    const meses = doEstado ? AC.meses_estado : AC.meses_areas;
    const serie = doEstado ? AC.estado[k] : AC.areas[area][k];
    const i0 = Math.max(0, meses.indexOf(INDA[k].inicio));
    return { k, area, doEstado, meses: meses.slice(i0), serie: serie.slice(i0) };
  };

  const desenhar = () => {
    const { k, area, doEstado, meses, serie } = dados();
    const un = INDA[k].unidade;
    $('#ap-desc').textContent = DESCRICOES_ACOES[k] || '';
    graficoMensal(no, meses, serie, { unidade: un, descricao: `${INDA[k].nome} por mês em ${area}, de ${nomeMes(meses[0])} a ${nomeMes(meses[meses.length - 1])}` });

    $('#ap-fonte').textContent = `Fonte: ISP-RJ. Cobertura: ${nomeMes(meses[0])} a ${nomeMes(meses[meses.length - 1])}.`;

    const { atual: a, antes: b, v } = variacao12(serie);
    const periodo = `${nomeMes(meses[meses.length - 12])} a ${nomeMes(meses[meses.length - 1])}`;
    const leitura = $('#ap-leitura');
    leitura.replaceChildren(`${area}, ${periodo}: `, el('b', { text: `${f0(a)} ${un}` }));
    if (v == null) leitura.append('.');
    else if (Math.abs(v) < 0.05) leitura.append(', o mesmo que nos 12 meses anteriores.');
    else leitura.append(', ', el('b', { text: `${f1(Math.abs(v))}% ${v < 0 ? 'a menos' : 'a mais'}` }), ` que nos 12 meses anteriores (${f0(b)}).`);
    if (k === 'recuperacao_veiculos' && doEstado) {
      leitura.append(` No mesmo período foram registrados ${f0(somaUltimos(AC.veiculos_subtraidos, 12, 0))} roubos e furtos de veículo.`);
    }
    fraseDoAno(leitura, $('#ap-periodo').value, somaDoAno(meses, serie, $('#ap-periodo').value), un);
    const aviso = $('#ap-aviso');
    aviso.textContent = a < 50 ? 'Com poucos casos, a diferença de um ano para outro pode ser obra do acaso.' : '';
    aviso.hidden = !aviso.textContent;
    tabelaAnual($('#ap-tabela'), meses, serie, `${INDA[k].nome} (${un})`);
  };
  sel.addEventListener('change', desenhar);
  selArea.addEventListener('change', desenhar);
  $('#ap-baixar').addEventListener('click', () => {
    const { k, area, meses, serie } = dados();
    baixarCSV(`acao_policial_${k}.csv`, ['area', 'mes', 'indicador', 'unidade', 'valor'],
      meses.map((m, i) => [area, m, INDA[k].nome, INDA[k].unidade, serie[i]]));
  });
  aoRedimensionar(no, desenhar);
  desenhar();
  elucidacao(AC.elucidacao);
}

// Taxa de elucidação das mortes, por semestre do registro
function elucidacao(E) {
  const sems = E.semestres;
  const rot = (s) => `${s.semestre}º sem. ${s.ano}`;
  const ult = sems[sems.length - 1];
  $('#el-tempo').textContent = E.tempo;
  $('#el-leitura').replaceChildren(
    `Das mortes violentas intencionais registradas no ${rot(ult).replace('sem.', 'semestre de')}, `,
    el('b', { text: `${f1(ult.letalidade_violenta)}%` }),
    ` estavam elucidadas ${E.tempo} depois. Nos homicídios dolosos, `,
    el('b', { text: `${f1(ult.homicidio)}%` }),
    '; nas mortes por intervenção de agente do Estado, ',
    el('b', { text: `${f1(ult.morte_interv_agente_estado)}%` }),
    '.');
  const series = [
    ['letalidade_violenta', 'Mortes violentas intencionais'],
    ['homicidio', 'Homicídio doloso'],
    ['morte_interv_agente_estado', 'Morte por intervenção do Estado', 'Intervenção do Estado'],
  ].map(([c, nome, curto], i) => ({
    nome, cor: cor(i), marcadores: true, rotuloFinal: curto || nome,
    pontos: sems.map((s) => ({ x: s.ano + (s.semestre - 1) / 2, y: s[c], rotulo: rot(s) })),
  }));
  const no = $('#el-grafico');
  const desenhar = () => graficoLinhas(no, series, {
    tipoX: 'ano', altura: 300, fmtY: (v) => `${f0(v)}%`, fmtDica: (p) => `${f1(p.y)}%`,
    descricao: `Taxa de elucidação por semestre, de ${rot(sems[0])} a ${rot(ult)}`,
  });
  aoRedimensionar(no, desenhar);
  desenhar();
  legendaLinhas($('#el-legenda'), series);
  const pc = (v) => (v == null ? '—' : `${f1(v)}%`);
  tabela($('#el-tabela'), ['Semestre do registro', 'Mortes violentas intencionais', 'Homicídio doloso', 'Morte por intervenção do Estado', 'Policiais mortos em serviço'],
    [...sems].reverse().map((s) => [rot(s), ...['letalidade_violenta', 'homicidio', 'morte_interv_agente_estado', 'pol_mortos_em_serv'].map((c) => pc(s[c]))]));
}
