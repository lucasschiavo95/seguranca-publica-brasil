/* Página do RJ: gasto do governo do estado com segurança, ano a ano, ao lado de um indicador,
   e a explicação do salto de 2022. */
import { f0, f1, f2, mesBase } from '../util.js';
import { $, el, mostrarDica, esconderDica, gradeY, larguraTextos, aoRedimensionar, tabela } from '../componentes.js';
import { preencherIndicadores } from './indicadores.js';

export function gasto(D) {
  const GASTO = D.gasto, IND = D.ind;
  const anos = GASTO.anos;
  const base = mesBase(GASTO.mes_base_ipca);
  const ini = anos[0], fim = anos[anos.length - 1];
  const pico = anos.reduce((a, b) => (b.letalidade_violenta_taxa > a.letalidade_violenta_taxa ? b : a));
  $('#gs-texto').textContent =
    `Em ${fim.ano}, o governo do estado gastou R$ ${f1(fim.gasto_real / 1e9)} bilhões com segurança pública (em reais de ${base}), ` +
    `${f0((fim.gasto_real / ini.gasto_real - 1) * 100)}% a mais que em ${ini.ano}. A taxa de mortes violentas caiu ` +
    `${f0((1 - fim.letalidade_violenta_taxa / pico.letalidade_violenta_taxa) * 100)}% desde o pico, em ${pico.ano}; ` +
    `a queda começou antes do maior aumento do gasto, em 2022.`;

  $('#gs-fonte').textContent = `Fonte: Tesouro Nacional (Siconfi), ISP-RJ e IBGE. Cobertura: ${ini.ano} a ${fim.ano}.`;

  const sel = $('#gs-indicador');
  preencherIndicadores(D, sel, 'letalidade_violenta', true);
  const no = $('#gs-grafico');
  const desenhar = () => {
    const k = sel.value;
    const W = Math.max(200, no.clientWidth);
    const mt = 42, h1 = 150, gap = 50, h2 = 170, mb = 28, mr = 10;
    const H = mt + h1 + gap + h2 + mb;
    no.replaceChildren();
    const svg = d3.select(no).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', `Gasto com segurança por habitante e taxa de ${IND[k]} por 100 mil habitantes, ${ini.ano} a ${fim.ano}`);
    const y1 = d3.scaleLinear().domain([0, d3.max(anos, (r) => r.gasto_real_por_habitante)]).nice().range([mt + h1, mt]);
    const y2 = d3.scaleLinear().domain([0, d3.max(anos, (r) => r[k + '_taxa'])]).nice().range([mt + h1 + gap + h2, mt + h1 + gap]);
    const t1 = y1.ticks(4), t2 = y2.ticks(4);
    const ml = Math.ceil(Math.max(larguraTextos(svg, t1.map((v) => 'R$ ' + f0(v))), larguraTextos(svg, t2.map(f1)))) + 12;
    const x = d3.scaleBand().domain(anos.map((r) => r.ano)).range([ml, W - mr]).padding(0.45);
    const curto = x.step() < 40;
    const rot = (a) => (curto ? "'" + String(a).slice(2) : String(a));
    svg.append('text').attr('class', 'titulo-eixo').attr('x', 0).attr('y', 12).text(`Gasto por habitante (R$ de ${base})`);
    for (const [yy, tt, fmt] of [[y1, t1, (v) => 'R$ ' + f0(v)], [y2, t2, f1]]) {
      svg.append('g').attr('transform', `translate(${ml},0)`)
        .call(d3.axisLeft(yy).tickValues(tt).tickSize(-(W - ml - mr)).tickFormat(fmt))
        .call(gradeY);
    }
    svg.append('g').attr('transform', `translate(0,${mt + h1})`).call(d3.axisBottom(x).tickFormat(rot).tickSizeOuter(0));
    svg.append('g').attr('transform', `translate(0,${mt + h1 + gap + h2})`).call(d3.axisBottom(x).tickFormat(rot).tickSizeOuter(0));
    GASTO.marcos.forEach((m, i) => {
      if (x(m.ano) == null) return;
      const cx = x(m.ano) + x.bandwidth() / 2;
      svg.append('line').attr('x1', cx).attr('x2', cx).attr('y1', mt - 2).attr('y2', mt + h1 + gap + h2)
        .style('stroke', 'var(--eixo)').attr('stroke-dasharray', '3,3');
      svg.append('circle').attr('cx', cx).attr('cy', mt - 9).attr('r', 7.5).style('fill', 'var(--painel)').style('stroke', 'var(--eixo)');
      svg.append('text').attr('class', 'rotulo').attr('x', cx).attr('y', mt - 5).attr('text-anchor', 'middle').text(i + 1);
    });
    // Depois das linhas tracejadas, com contorno da cor do fundo, para elas não cortarem o texto
    svg.append('text').attr('class', 'titulo-eixo').attr('x', 0).attr('y', mt + h1 + gap - 12).text(`${IND[k]} por 100 mil hab.`)
      .style('paint-order', 'stroke').style('stroke', 'var(--painel)').style('stroke-width', '5px');
    svg.append('g').selectAll('rect').data(anos).join('rect')
      .attr('x', (r) => x(r.ano)).attr('width', x.bandwidth())
      .attr('y', (r) => y1(r.gasto_real_por_habitante)).attr('height', (r) => y1(0) - y1(r.gasto_real_por_habitante))
      .attr('rx', 2).style('fill', 'var(--destaque)');
    svg.append('path').datum(anos).attr('fill', 'none').style('stroke', 'var(--destaque-2)').attr('stroke-width', 2.25)
      .attr('d', d3.line().x((r) => x(r.ano) + x.bandwidth() / 2).y((r) => y2(r[k + '_taxa'])));
    svg.append('g').selectAll('circle').data(anos).join('circle')
      .attr('cx', (r) => x(r.ano) + x.bandwidth() / 2).attr('cy', (r) => y2(r[k + '_taxa'])).attr('r', 3)
      .style('fill', 'var(--destaque-2)');
    svg.append('g').selectAll('rect').data(anos).join('rect')
      .attr('x', (r) => x(r.ano) - (x.step() - x.bandwidth()) / 2).attr('width', x.step())
      .attr('y', mt).attr('height', h1 + gap + h2).attr('fill', 'transparent')
      .on('pointermove pointerdown', (ev, r) => mostrarDica(ev, String(r.ano), [
        { cor: 'var(--destaque)', texto: `Gasto por habitante: R$ ${f2(r.gasto_real_por_habitante)}` },
        { cor: 'var(--destaque)', texto: `Gasto total: R$ ${f2(r.gasto_real / 1e9)} bi` },
        { cor: 'var(--destaque-2)', texto: `${IND[k]}: ${f2(r[k + '_taxa'])} por 100 mil (${f0(r[k])})` },
      ]))
      .on('pointerleave', esconderDica);
  };
  sel.addEventListener('change', desenhar);
  aoRedimensionar(no, desenhar);
  desenhar();

  $('#gs-marcos').replaceChildren(...GASTO.marcos.map((m) => el('li', { text: `${m.ano}: ${m.marco}` })));

  const dec = GASTO.decomposicao;
  const total = d3.sum(dec, (r) => r.var_2022_bi);
  const mil = dec.find((r) => r.grupo.startsWith('Folha dos militares'));
  const nominal = (ano) => anos.find((r) => r.ano === ano).gasto_nominal / 1e9;
  const p = $('#gs-salto');
  const lei = el('a', { href: 'https://www3.alerj.rj.gov.br/lotus_notes/default.asp?id=3&url=L2NvbnRsZWkubnNmL2M4YWEwOTAwMDI1ZmVlZjYwMzI1NjRlYzAwNjBkZmZmL2NjZmUxYTcwZGU2MzQxMTgwMzI1ODdjOTAwNzA1OGJjP09wZW5Eb2N1bWVudA==', text: 'Lei estadual 9.537/2021' });
  p.replaceChildren(
    `De 2021 para 2022, a despesa liquidada com segurança subiu R$ ${f1(nominal(2022) - nominal(2021))} bilhões em valores da época. Na tabela abaixo, que separa o gasto por tipo e inclui os pagamentos entre órgãos do próprio estado, o aumento é de R$ ${f1(total)} bilhões. A folha dos militares (PM e Bombeiros) respondeu por ${f0(mil.var_2022_bi / total * 100)}% dele e cresceu ${f0(mil.var_2022_pct)}% em um ano. O motivo é a `,
    lei,
    ', em vigor desde 1º de janeiro de 2022, que criou a Gratificação de Risco da Atividade Militar e fixou novos percentuais para as gratificações dos militares. Em fevereiro de 2022 também começou o reajuste geral de 13,05% dos servidores do estado.');
  tabela($('#gs-decomposicao'), ['Tipo de despesa', '2021 (R$ bi)', '2022 (R$ bi)', '2023 (R$ bi)', 'Aumento 2021→2022'],
    dec.map((r) => [r.grupo, f2(r.bi_2021), f2(r.bi_2022), f2(r.bi_2023),
      `+R$ ${f2(r.var_2022_bi)} bi (${r.var_2022_pct == null ? '—' : '+' + f0(r.var_2022_pct) + '%'})`]));

  tabela($('#gs-tabela'), ['Ano', 'Gasto nominal (R$ bi)', `Gasto em R$ de ${base} (bi)`, 'Por habitante (R$)', 'Mortes violentas intencionais por 100 mil', 'Mortes por intervenção do Estado por 100 mil', 'Roubos por 100 mil'],
    [...anos].reverse().map((r) => [String(r.ano), f2(r.gasto_nominal / 1e9), f2(r.gasto_real / 1e9), f2(r.gasto_real_por_habitante),
      f2(r.letalidade_violenta_taxa), f2(r.hom_por_interv_policial_taxa), f2(r.total_roubos_taxa)]));
}
