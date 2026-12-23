/* Gasto dos estados com segurança por habitante contra a taxa de mortes violentas (dispersão). */
import { f0, f1, f2, listaE, maiorM, maiorF, mesBase, gastoPorHabitante, taxaMvi, UF_FORA_GASTO as FORA, UF_PARTE_UNIAO } from '../util.js';
import { $, el, opcoes, mostrarDica, esconderDica, gradeY, larguraTextos, aoRedimensionar, baixarCSV, csvNum, guardarLink, lerLink, montarLink, tabela } from '../componentes.js';
import { estadoEscolhido, nomeUf, opcoesUf } from './escolha.js';

// Cada medida: como a frase a descreve e o título da coluna
const OQUE = {
  prisoes: 'com as prisões e sem as aposentadorias e pensões',
  sem: 'sem contar prisões pagas em outra conta nem aposentadorias e pensões',
  total: 'contando tudo o que o estado declara na função segurança pública',
};
const MINIMO = 5e6; // aposentadorias abaixo disso apareceriam como R$ 0,00 bi
const COLUNA = { prisoes: 'com prisões, sem aposentadorias', sem: 'só segurança, sem aposentadorias', total: 'total declarado' };

export function gastoEstados(E) {
  const anos = E.anos;
  const base = mesBase(E.mes_base_ipca);
  const comGasto = anos.filter((a, i) => E.ufs.some((u) => u.gasto.total[i] != null));
  const selAno = $('#ge-ano'), selMed = $('#ge-medida'), selUf = $('#ge-uf');
  // O endereço guarda as escolhas: #gasto?uf=SP&medida=prisoes&ano=2025
  const q = lerLink('gasto') || new URLSearchParams();
  const guardar = () => guardarLink(montarLink('gasto', { uf: foco, medida: selMed.value, ano: selAno.value }));
  opcoes(selAno, [...comGasto].reverse().map(String).map((a) => [a, a]), String(comGasto.includes(+q.get('ano')) ? +q.get('ano') : comGasto[comGasto.length - 1]));
  if (Object.keys(OQUE).includes(q.get('medida'))) selMed.value = q.get('medida');
  // Estado em destaque no gráfico (começa sem nenhum)
  let foco = E.ufs.some((u) => u.sigla === q.get('uf')) ? q.get('uf') : '';
  opcoes(selUf, opcoesUf(E, ['', 'Nenhum']), foco);
  const no = $('#ge-grafico');

  const desenhar = () => {
    const i = anos.indexOf(+selAno.value), ano = anos[i], med = selMed.value;
    const pts = E.ufs.filter((u) => u.sigla !== FORA)
      .map((u) => ({ u, g: gastoPorHabitante(u, i, med), t: taxaMvi(u, i) }))
      .filter((p) => p.g != null && p.t != null);
    // Sem as contas do ano, ou com as contas mas sem a separação das aposentadorias
    const semContas = E.ufs.filter((u) => u.sigla !== FORA && u.gasto.total[i] == null).map((u) => u.nome);
    const semSeparar = E.ufs.filter((u) => u.sigla !== FORA && u.gasto.total[i] != null && gastoPorHabitante(u, i, med) == null).map((u) => u.nome);
    const semMortes = E.ufs.filter((u) => u.sigla !== FORA && taxaMvi(u, i) == null).map((u) => u.nome);
    const posG = (p) => pts.filter((q) => q.g > p.g).length + 1;
    const posT = (p) => pts.filter((q) => q.t > p.t).length + 1;

    // Leitura
    const d = pts.find((p) => p.u.sigla === foco);
    const oQue = OQUE[med];
    const leitura = $('#ge-leitura');
    let extremos = '';
    if (pts.length) {
      const maisG = pts.reduce((a, b) => (b.g > a.g ? b : a)), menosG = pts.reduce((a, b) => (b.g < a.g ? b : a));
      extremos = `Maior gasto: ${maisG.u.nome} (R$ ${f0(maisG.g)}); menor: ${menosG.u.nome} (R$ ${f0(menosG.g)}).`;
    }
    if (!foco) {
      leitura.replaceChildren(`Gasto com segurança por habitante em ${ano}, ${oQue}, nos ${pts.length} estados do gráfico. `,
        el('b', { text: extremos }), ' Escolha um estado para ver a posição dele.');
    } else if (foco === FORA) {
      leitura.textContent = 'O Distrito Federal fica fora do gráfico: a maior parte das suas polícias e dos bombeiros é paga pela União, e esse gasto não aparece nas contas do DF.';
    } else if (!d) {
      const u = E.ufs.find((x) => x.sigla === foco), g = gastoPorHabitante(u, i, med);
      leitura.textContent = g == null ? `${nomeUf(E, foco)}: sem o gasto ${u.gasto.total[i] != null ? 'separado das aposentadorias ' : ''}em ${ano}. ${extremos}`
        : `Em ${ano}, ${nomeUf(E, foco)}: R$ ${f0(g)} por habitante com segurança, ${oQue}. Fica fora do gráfico porque os registros de mortes do ano estão incompletos. ${extremos}`;
    } else {
      leitura.replaceChildren(`Em ${ano}, ${d.u.nome}: `, el('b', { text: `R$ ${f0(d.g)} por habitante` }),
        ` com segurança, ${oQue}, o ${maiorM(posG(d))} gasto entre os ${pts.length} estados do gráfico. Taxa de mortes violentas: `,
        el('b', { text: `${f1(d.t)} por 100 mil` }), `, a ${maiorF(posT(d))} entre eles. ${extremos}`,
        UF_PARTE_UNIAO.includes(foco) ? ` A União paga parte dos policiais de ${d.u.nome}, e esse gasto não aparece aqui.` : '');
    }
    $('#ge-fora').textContent = 'Fora do gráfico: Distrito Federal (pago em grande parte pela União)' +
      (semSeparar.length ? `; ${listaE(semSeparar)} (a matriz contábil do ano está incompleta e não dá para separar as aposentadorias)` : '') +
      (semContas.length ? `; ${listaE(semContas)} (ainda sem as contas do ano no Tesouro)` : '') +
      (semMortes.length ? `; ${listaE(semMortes)} (registros de mortes incompletos no ano).` : '.');

    $('#ge-fonte').textContent = `Fonte: Tesouro Nacional (Siconfi), Sinesp e IBGE. Cobertura em ${ano}: ${pts.length} dos ${E.ufs.length} estados.`;

    dispersao(pts, i, ano);

    // Tabela: todos os estados, do maior gasto por habitante para o menor
    const linhas = E.ufs.map((u) => ({ u, g: gastoPorHabitante(u, i, med), t: taxaMvi(u, i) }))
      .sort((a, b) => (b.g ?? -1) - (a.g ?? -1));
    tabela($('#ge-tabela'),
      ['Estado', 'Segurança pública (R$ bi)', 'Aposentadorias e pensões nela (R$ bi)', 'Prisões e cidadania, em outras contas (R$ bi)', `Por habitante (${COLUNA[med]})`, 'Mortes violentas por 100 mil'],
      linhas.map((l) => {
        const gt = l.u.gasto, tot = gt.total[i], ina = gt.inativos[i];
        return {
          classe: l.u.sigla === foco ? 'destaque' : '',
          celulas: [l.u.sigla === FORA ? `${l.u.nome} (fora do gráfico)` : l.u.nome,
            tot == null ? '—' : f2(tot / 1e9),
            tot == null ? '—' : ina == null ? 'não separável' : ina < MINIMO ? (ina > 0 ? 'quase nada' : 'nenhuma') : `${f2(ina / 1e9)} (${f0(ina / tot * 100)}%)`,
            gt.cidadania[i] == null || gt.custodia_outras[i] == null ? '—' : f2((gt.cidadania[i] + gt.custodia_outras[i]) / 1e9),
            l.g == null ? '—' : `R$ ${f0(l.g)}`,
            l.t == null ? '—' : f1(l.t)],
        };
      }),
      el('caption', { text: `${ano}, em reais de ${base}` }));
  };

  // Gráfico de dispersão: gasto por habitante (x) e taxa de mortes violentas (y)
  const dispersao = (pts, i, ano) => {
    const W = Math.max(200, no.clientWidth), estreito = W < 520;
    const H = estreito ? 360 : 420, mt = 14, mr = 16, mb = 46;
    no.replaceChildren();
    if (!pts.length) { no.append(el('p', { class: 'sub', text: 'Sem dados para esta escolha.' })); return; }
    const svg = d3.select(no).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', `Gasto com segurança por habitante e taxa de mortes violentas por 100 mil habitantes nos estados em ${ano}`);
    const y = d3.scaleLinear().domain([0, d3.max(pts, (p) => p.t)]).nice().range([H - mb, mt]);
    const ty = y.ticks(5);
    const ml = Math.ceil(larguraTextos(svg, ty.map(f0))) + 14;
    const x = d3.scaleLinear().domain([0, d3.max(pts, (p) => p.g)]).nice().range([ml, W - mr]);
    svg.append('g').attr('transform', `translate(${ml},0)`)
      .call(d3.axisLeft(y).tickValues(ty).tickSize(-(W - ml - mr)).tickFormat(f0))
      .call(gradeY);
    svg.append('g').attr('transform', `translate(0,${H - mb})`)
      .call(d3.axisBottom(x).ticks(estreito ? 4 : 6).tickFormat((v) => 'R$ ' + f0(v)).tickSizeOuter(0));
    svg.append('text').attr('class', 'titulo-eixo').attr('x', W - mr).attr('y', H - 8).attr('text-anchor', 'end')
      .text(`Gasto por habitante (R$ de ${base})`);
    const tituloY = svg.append('text').attr('class', 'titulo-eixo').attr('x', ml + 4).attr('y', mt + 4).attr('dy', '0.7em')
      .text('Mortes violentas por 100 mil hab.');
    const eh = (p) => p.u.sigla === foco;
    const ordem = [...pts].sort((a, b) => eh(a) - eh(b));
    const g = svg.append('g').selectAll('g').data(ordem).join('g')
      .attr('transform', (p) => `translate(${x(p.g)},${y(p.t)})`);
    g.append('circle').attr('r', (p) => (eh(p) ? 7 : 5))
      .style('fill', (p) => (eh(p) ? 'var(--destaque)' : 'var(--apagado)'))
      .style('opacity', (p) => (eh(p) ? 1 : 0.7));
    // Antigos territórios: círculo vazado, porque a União paga parte dos policiais
    g.filter((p) => UF_PARTE_UNIAO.includes(p.u.sigla)).select('circle').attr('class', 'parcial')
      .style('stroke', (p) => (eh(p) ? 'var(--destaque)' : 'var(--texto-2)')).style('fill', 'var(--painel)').attr('stroke-width', 2).style('opacity', 1);
    // Rótulos: à direita do ponto; se bater em outro rótulo ou ponto, à esquerda, acima, abaixo ou na diagonal;
    // se não couber em nenhum lado, só na dica. O estado em destaque é posto primeiro e sempre aparece.
    const caixas = [], larg = 22, alt = 12;
    // O título do eixo também ocupa lugar
    caixas.push({ x: ml + 4, y: mt + 2, w: tituloY.node().getComputedTextLength() + 4 });
    const bate = (bx, by) => caixas.some((c) => bx < c.x + c.w && bx + larg > c.x && by < c.y + alt && by + alt > c.y)
      || pts.some((q) => { const qx = x(q.g), qy = y(q.t); return qx > bx - 4 && qx < bx + larg + 4 && qy > by - 4 && qy < by + alt + 4; });
    const lado = new Map();
    for (const p of [...ordem].reverse()) {
      const px = x(p.g), py = y(p.t) - alt / 2;
      // [x do texto, y do texto, âncora, canto esquerdo da caixa, topo da caixa]
      const lados = [[8, 0, 'start', px + 8, py], [-8, 0, 'end', px - 8 - larg, py],
        [0, -(alt + 2), 'middle', px - larg / 2, py - alt - 2], [0, alt + 2, 'middle', px - larg / 2, py + alt + 2],
        ...[8, -8].flatMap((dy) => [[7, dy, 'start', px + 7, py + dy], [-7, dy, 'end', px - 7 - larg, py + dy]])];
      for (const [dx, dy, ancora, bx, by] of lados) {
        if (eh(p) || (!bate(bx, by) && bx > ml && bx + larg < W - mr + 4 && by > mt && by + alt < H - mb)) {
          caixas.push({ x: bx, y: by, w: larg });
          lado.set(p, [dx, dy, ancora]);
          break;
        }
      }
    }
    g.filter((p) => lado.has(p)).append('text').attr('class', 'rotulo').attr('dy', '0.35em')
      .attr('x', (p) => lado.get(p)[0]).attr('y', (p) => lado.get(p)[1]).attr('text-anchor', (p) => lado.get(p)[2])
      .style('font-weight', (p) => (eh(p) ? 700 : null))
      .style('fill', (p) => (eh(p) ? 'var(--destaque)' : null))
      .text((p) => p.u.sigla);
    g.append('circle').attr('r', 14).attr('fill', 'transparent')
      .on('pointermove pointerdown', (ev, p) => {
        const gt = p.u.gasto;
        const itens = [
          { texto: `Gasto por habitante: R$ ${f0(p.g)}` },
          { texto: `Segurança pública: R$ ${f2(gt.total[i] / 1e9)} bi` },
        ];
        if (selMed.value === 'prisoes') itens.push({ texto: `Prisões e cidadania, em outras contas: R$ ${f2((gt.cidadania[i] + gt.custodia_outras[i]) / 1e9)} bi` });
        if (gt.inativos[i] >= MINIMO) itens.push({ texto: `Aposentadorias e pensões${selMed.value === 'total' ? '' : ', fora da conta'}: R$ ${f2(gt.inativos[i] / 1e9)} bi` });
        itens.push({ texto: `Mortes violentas: ${f1(p.t)} por 100 mil (${f0(p.u.valores.mvi[i])})` });
        if (UF_PARTE_UNIAO.includes(p.u.sigla)) itens.push({ texto: 'A União paga parte dos policiais' });
        mostrarDica(ev, p.u.nome, itens);
      })
      .on('pointerleave', esconderDica);
  };

  for (const s of [selAno, selMed]) s.addEventListener('change', () => { desenhar(); guardar(); });
  const aplicar = (uf) => { foco = uf; selUf.value = uf; desenhar(); };
  estadoEscolhido.ouvir(aplicar);
  selUf.addEventListener('change', () => { foco = selUf.value; desenhar(); estadoEscolhido.mudar(foco, aplicar); guardar(); });
  aoRedimensionar(no, desenhar);
  desenhar();
  if (foco) setTimeout(() => estadoEscolhido.mudar(foco, aplicar), 0);

  $('#ge-baixar').addEventListener('click', () => {
    const linhas = [];
    for (const u of E.ufs) anos.forEach((a, i) => {
      const t = u.gasto.total[i], ina = u.gasto.inativos[i];
      if (t == null) return;
      linhas.push([a, u.sigla, u.nome, u.populacao[i], Math.round(t), ina == null ? '' : Math.round(ina),
        u.gasto.cidadania[i] ?? '', u.gasto.inativos_cidadania[i] ?? '', u.gasto.custodia_outras[i] ?? '',
        ...['prisoes', 'sem', 'total'].map((m) => { const g = gastoPorHabitante(u, i, m); return g == null ? '' : csvNum(g, 2); }),
        u.valores.mvi[i] ?? '', u.valores.mvi[i] == null ? '' : csvNum(taxaMvi(u, i), 2)]);
    });
    baixarCSV('gasto_seguranca_estados.csv', ['ano', 'sigla', 'estado', 'populacao', `seguranca_publica_reais_${E.mes_base_ipca}`,
      `aposentadorias_pensoes_reais_${E.mes_base_ipca}`, `direitos_da_cidadania_reais_${E.mes_base_ipca}`,
      `aposentadorias_na_cidadania_reais_${E.mes_base_ipca}`, `custodia_em_outras_funcoes_reais_${E.mes_base_ipca}`,
      'por_habitante_seguranca_e_prisoes_sem_aposentadorias',
      'por_habitante_so_seguranca_sem_aposentadorias', 'por_habitante_total_declarado',
      'mortes_violentas', 'mortes_violentas_por_100_mil'], linhas);
  });
}
