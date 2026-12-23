/* Consulta (até cinco áreas do RJ lado a lado) e o mapa com o ranking das áreas. */
import { f0, f1, f2, cor, anoDe, nomeMes, nomeMesLongo, parseMes, listaE, somaUltimos, anosInteiros, porCemMil, fVar, semAcento } from '../util.js';
import {
  $, el, opcoes, mostrarDica, esconderDica, aoRedimensionar, baixarCSV, csvNum, graficoLinhas, tabela, marcarVolta, rolarAte, verMais,
  lerLink, montarLink, guardarLink, ligarCopiar,
} from '../componentes.js';
import { DESCRICOES } from '../textos.js';
import { preencherIndicadores, ligarDescricao } from './indicadores.js';

const MAX_AREAS = 5;

// A consulta e o ranking dividem o estado: clicar numa área do ranking a leva para a consulta
export function consultaERanking(D) {
  const consulta = montarConsulta(D);
  ranking(D, consulta.abrir);
}

function montarConsulta(D) {
  const A = D.areas, meses = A.meses, IND = D.ind, INICIO = D.inicio;
  const areaDe = (nome) => A.areas.find((a) => a.nome === nome);
  const estado = { ind: 'letalidade_violenta', areas: [A.areas[0].nome, 'Rio de Janeiro (capital)'], medida: 'taxa', agrupar: 'ano', de: meses[0], ate: meses[meses.length - 1] };

  // Link compartilhável: #consulta?ind=...&areas=A|B&medida=taxa&agrupar=ano&de=2010-01&ate=2020-06
  const q = lerLink('consulta');
  if (q) {
    if (IND[q.get('ind')]) estado.ind = q.get('ind');
    const nomes = (q.get('areas') || '').split('|').filter(areaDe);
    if (nomes.length) estado.areas = nomes.slice(0, MAX_AREAS);
    if (['taxa', 'registros'].includes(q.get('medida'))) estado.medida = q.get('medida');
    if (['ano', 'mes'].includes(q.get('agrupar'))) estado.agrupar = q.get('agrupar');
    if (meses.includes(q.get('de'))) estado.de = q.get('de');
    if (meses.includes(q.get('ate'))) estado.ate = q.get('ate');
  }
  const link = () => montarLink('consulta', { ind: estado.ind, areas: estado.areas.join('|'), medida: estado.medida, agrupar: estado.agrupar, de: estado.de, ate: estado.ate });
  // O endereço só muda depois que o visitante mexe na consulta (ou se ela veio de um link)
  let guardarEndereco = Boolean(q);
  let linhasAtuais = [];

  // Uma linha por área e período
  const dados = () => {
    const i0 = meses.indexOf(estado.de), i1 = meses.indexOf(estado.ate);
    const areas = estado.areas.map(areaDe);
    const ind = estado.ind;
    const linhas = [];
    let anosIncompletos = [];
    if (estado.agrupar === 'mes') {
      for (const a of areas) {
        for (let i = i0; i <= i1; i++) {
          const m = meses[i], pop = a.populacao[anoDe(m)], n = a.serie[ind][i];
          linhas.push({ area: a.nome, periodo: m, rotulo: nomeMes(m), x: parseMes(m), registros: n, populacao: pop, taxa: porCemMil(n, pop) });
        }
      }
    } else {
      const porAno = d3.group(d3.range(i0, i1 + 1), (i) => anoDe(meses[i]));
      // Ano completo: os 12 meses no período e o indicador já existente em todos eles
      const completos = [...porAno].filter(([, idx]) => idx.length === 12
        && areas.every((a) => idx.every((i) => a.serie[ind][i] != null))).map(([ano]) => ano);
      // Anos de antes de o indicador existir já são explicados no aviso do início
      const desde = INICIO[ind] ? anoDe(INICIO[ind]) : 0;
      anosIncompletos = [...porAno.keys()].filter((ano) => !completos.includes(ano) && ano > desde);
      for (const a of areas) {
        for (const ano of completos) {
          const n = d3.sum(porAno.get(ano), (i) => a.serie[ind][i]), pop = a.populacao[ano];
          linhas.push({ area: a.nome, periodo: String(ano), rotulo: String(ano), x: ano, registros: n, populacao: pop, taxa: porCemMil(n, pop) });
        }
      }
    }
    return { linhas, anosIncompletos };
  };

  const desenharFichas = () => {
    $('#cs-fichas').replaceChildren(...estado.areas.map((nome, i) => {
      const c = el('span', { class: 'cor' });
      c.style.background = cor(i);
      const b = el('button', {
        type: 'button', 'aria-label': `Tirar ${nome}`, title: 'Tirar',
        onclick: () => { estado.areas = estado.areas.filter((n) => n !== nome); atualizar(); },
      }, '×');
      return el('li', null, c, el('span', { text: nome }), b);
    }));
  };

  // guardar: false quando só a largura da tela mudou
  const atualizar = (guardar = true) => {
    if (!estado.areas.length) estado.areas = [A.areas[0].nome];
    if (estado.de > estado.ate) [estado.de, estado.ate] = [estado.ate, estado.de];
    $('#cs-indicador').value = estado.ind;
    $('#cs-de').value = estado.de;
    $('#cs-ate').value = estado.ate;
    document.querySelectorAll('input[name="cs-medida"]').forEach((r) => { r.checked = r.value === estado.medida; });
    document.querySelectorAll('input[name="cs-agrupar"]').forEach((r) => { r.checked = r.value === estado.agrupar; });
    desenharFichas();
    if (guardar && guardarEndereco) guardarLink(link());
    guardarEndereco = true;

    const { linhas, anosIncompletos } = dados();
    linhasAtuais = linhas;
    const msgs = [];
    if (INICIO[estado.ind]) msgs.push(`O ISP só publica este indicador à parte desde ${nomeMesLongo(INICIO[estado.ind])}; antes disso ele não aparece no gráfico.`);
    if (anosIncompletos.length) {
      const varios = anosIncompletos.length > 1;
      msgs.push(`${listaE(anosIncompletos)} ${varios ? 'ficam' : 'fica'} de fora porque o período não cobre o ano inteiro. Para ver ${varios ? 'esses anos' : 'esse ano'}, agrupe por mês.`);
    }
    const pequenas = estado.areas.map(areaDe).filter((a) => a.populacao[anoDe(meses[meses.length - 1])] < 50000);
    if (pequenas.length && estado.medida === 'taxa') msgs.push(`${pequenas.map((a) => a.nome).join(', ')} ${pequenas.length > 1 ? 'têm' : 'tem'} menos de 50 mil habitantes: poucos casos mudam muito a taxa.`);
    const aviso = $('#cs-aviso');
    aviso.textContent = msgs.join(' ');
    aviso.hidden = !msgs.length;

    const medida = estado.medida, porMes = estado.agrupar === 'mes';
    const fmt = medida === 'taxa' ? (porMes ? f2 : f1) : f0;
    $('#cs-fonte').textContent = `Fonte: ISP-RJ e população do IBGE. Cobertura: ${nomeMes(INICIO[estado.ind] > meses[0] ? INICIO[estado.ind] : meses[0])} a ${nomeMes(meses[meses.length - 1])}.`;
    $('#cs-desc').textContent = DESCRICOES[estado.ind] || '';
    const series = estado.areas.map((nome, i) => ({
      nome, cor: cor(i), marcadores: !porMes, rotuloFinal: nome,
      pontos: linhas.filter((l) => l.area === nome).map((l) => ({ x: l.x, y: l[medida], rotulo: l.rotulo })),
    }));
    const unidade = medida === 'taxa' ? `por 100 mil hab. no ${porMes ? 'mês' : 'ano'}` : `registros no ${porMes ? 'mês' : 'ano'}`;
    graficoLinhas($('#cs-grafico'), series, {
      tipoX: porMes ? 'tempo' : 'ano', fmtY: fmt, fmtDica: (p) => `${fmt(p.y)} ${unidade}`,
      descricao: `${IND[estado.ind]}, ${unidade}, em ${estado.areas.join(', ')}`,
    });

    // Tabela: períodos nas linhas, áreas nas colunas
    const periodos = Array.from(new Set(linhas.map((l) => l.periodo)));
    tabela($('#cs-tabela'), [porMes ? 'Mês' : 'Ano', ...estado.areas.map((n) => `${n} (${unidade})`)],
      periodos.map((p) => [porMes ? nomeMes(p) : p, ...estado.areas.map((n) => {
        const l = linhas.find((o) => o.area === n && o.periodo === p);
        return l && l[medida] != null ? fmt(l[medida]) : '—';
      })]));
  };

  preencherIndicadores(D, $('#cs-indicador'), estado.ind);
  const opcoesMes = meses.map((m) => new Option(nomeMes(m), m));
  $('#cs-de').replaceChildren(...opcoesMes.map((o) => o.cloneNode(true)));
  $('#cs-ate').replaceChildren(...opcoesMes);
  $('#cs-lista-areas').replaceChildren(...A.areas.map((a) => new Option(a.nome)));

  const ao = (alvo, evento, fn) => alvo.addEventListener(evento, (e) => { fn(e); atualizar(); });
  ao($('#cs-indicador'), 'change', (e) => { estado.ind = e.target.value; });
  ao($('#cs-de'), 'change', (e) => { estado.de = e.target.value; });
  ao($('#cs-ate'), 'change', (e) => { estado.ate = e.target.value; });
  document.querySelectorAll('input[name="cs-medida"]').forEach((r) => ao(r, 'change', () => { estado.medida = r.value; }));
  document.querySelectorAll('input[name="cs-agrupar"]').forEach((r) => ao(r, 'change', () => { estado.agrupar = r.value; }));

  // Acrescentar uma área pelo nome dela ou de um município que faz parte dela
  const busca = $('#cs-busca');
  const erro = $('#cs-erro');
  const avisar = (texto) => { erro.textContent = texto; busca.setAttribute('aria-invalid', String(Boolean(texto))); };
  const adicionar = () => {
    // Sem diferença de acento ou maiúscula: "niteroi" acha Niterói
    const alvo = semAcento(busca.value.trim());
    if (!alvo) return;
    const igual = (t) => semAcento(t) === alvo;
    const area = A.areas.find((a) => igual(a.nome))
      || A.areas.find((a) => a.municipios.some(igual))
      || A.areas.find((a) => semAcento(a.nome).includes(alvo) || a.municipios.some((m) => semAcento(m).includes(alvo)));
    if (!area) { avisar(`Nenhuma área do RJ com o nome "${busca.value.trim()}". Escolha um município da lista.`); return; }
    if (estado.areas.includes(area.nome)) { avisar(`${area.nome} já está na consulta.`); busca.value = ''; return; }
    let saiu = '';
    if (estado.areas.length >= MAX_AREAS) saiu = estado.areas.shift();
    estado.areas.push(area.nome);
    avisar('');
    if (saiu) erro.textContent = `Até ${MAX_AREAS} áreas por vez: ${saiu} saiu para entrar ${area.nome}.`;
    busca.value = '';
    atualizar();
  };
  $('#cs-adicionar').addEventListener('click', adicionar);
  busca.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } });
  busca.addEventListener('input', () => avisar(''));

  $('#cs-baixar').addEventListener('click', () => {
    baixarCSV(`consulta_${estado.ind}.csv`,
      ['area', 'periodo', 'indicador', 'registros', 'populacao', 'taxa_por_100_mil'],
      linhasAtuais.map((l) => [l.area, l.periodo, IND[estado.ind], l.registros ?? '', l.populacao, csvNum(l.taxa, 3)]));
  });
  ligarCopiar($('#cs-copiar'), $('#cs-copiado'), link);

  atualizar();
  aoRedimensionar($('#cs-grafico'), () => atualizar(false));

  return {
    // Leva uma área para a consulta (com o indicador do ranking) e rola até ela
    abrir(nome, ind) {
      marcarVolta();
      estado.ind = ind;
      estado.medida = 'taxa';
      if (!estado.areas.includes(nome)) {
        if (estado.areas.length >= MAX_AREAS) estado.areas.splice(1, 1);
        estado.areas.push(nome);
      }
      atualizar();
      rolarAte($('#consulta'));
    },
  };
}

// Mapa e ranking das áreas nos últimos 12 meses ou num ano inteiro
function ranking(D, abrirNaConsulta) {
  const A = D.areas, meses = A.meses, IND = D.ind, MAPA = D.mapa;
  const sel = $('#rk-indicador');
  preencherIndicadores(D, sel, 'letalidade_violenta');
  ligarDescricao(sel, $('#rk-desc'));
  const selPeriodo = $('#rk-periodo');
  opcoes(selPeriodo, [['', 'Últimos 12 meses'], ...anosInteiros(meses).map((a) => [a, a])], '');
  // Último mês dos 12 e o nome do período
  let fim = 0, periodo = '';
  const lerPeriodo = () => {
    fim = selPeriodo.value ? meses.indexOf(`${selPeriodo.value}-12`) : meses.length - 1;
    periodo = `${nomeMes(meses[fim - 11])} a ${nomeMes(meses[fim])}`;
  };
  const ordem = { col: 'taxa', desc: true };
  let ordenadas = [];

  const linhasRanking = () => {
    const k = sel.value;
    return A.areas.slice(1).map((a) => {
      const desloc = meses.length - 1 - fim;
      const n = somaUltimos(a.serie[k], 12, desloc), ant = somaUltimos(a.serie[k], 12, desloc + 12);
      const pop = a.populacao[anoDe(meses[fim])];
      return { nome: a.nome, regiao: a.regiao, codigos: a.codigos, populacao: pop, registros: n, anterior: ant, taxa: n / pop * 1e5, variacao: ant ? (n / ant - 1) * 100 : null };
    });
  };

  const noMapa = $('#rk-mapa');
  const desenharMapa = (todas, filtradas, k) => {
    const W = Math.max(200, noMapa.clientWidth);
    // Coordenadas já projetadas no plano por montar_site.py (y cresce para o norte)
    const proj = d3.geoIdentity().reflectY(true).fitWidth(W, MAPA);
    const caminho = d3.geoPath(proj);
    const H = Math.ceil(caminho.bounds(MAPA)[1][1]) + 2;
    const porCodigo = new Map();
    for (const r of todas) for (const c of r.codigos) porCodigo.set(c, r);
    const dentro = new Set(filtradas.map((r) => r.nome));
    // Cinco classes com o mesmo número de áreas em cada uma (quintis das áreas no filtro)
    const classes = filtradas.length >= 5 ? 5 : 1;
    const escala = d3.scaleQuantile().domain(filtradas.map((r) => r.taxa)).range(d3.range(1, classes + 1));
    // Fora dos filtros: listras, para não confundir com a cor da faixa mais baixa (no tema escuro, as duas são escuras)
    const corDe = (r) => (r && dentro.has(r.nome) ? `var(--seq-${classes === 5 ? escala(r.taxa) : 4})` : 'url(#fora-filtros)');
    noMapa.replaceChildren();
    const svg = d3.select(noMapa).append('svg').attr('viewBox', `0 0 ${W} ${H}`)
      .attr('role', 'img').attr('aria-label', `Mapa das áreas do estado pela taxa de ${IND[k]} por 100 mil habitantes, ${periodo}. Os mesmos números estão no ranking e na tabela.`);
    const listras = svg.append('defs').append('pattern').attr('id', 'fora-filtros').attr('patternUnits', 'userSpaceOnUse')
      .attr('width', 5).attr('height', 5).attr('patternTransform', 'rotate(45)');
    listras.append('rect').attr('width', 5).attr('height', 5).style('fill', 'var(--sem-dado)');
    listras.append('line').attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 5).style('stroke', 'var(--painel)').attr('stroke-width', 2);
    let areaDaDica = null, soMostrar = false;
    const caminhos = svg.append('g').selectAll('path').data(MAPA.features).join('path')
      .attr('d', caminho)
      .style('fill', (f) => corDe(porCodigo.get(f.properties.codigo)))
      .on('pointermove pointerdown', (ev, f) => {
        const r = porCodigo.get(f.properties.codigo);
        // No toque, o primeiro mostra os números; o segundo na mesma área abre a consulta
        if (ev.type === 'pointerdown') soMostrar = ev.pointerType === 'touch' && (areaDaDica !== r.nome || $('#dica').hidden);
        areaDaDica = r.nome;
        caminhos.classed('ativo', (g) => porCodigo.get(g.properties.codigo) === r);
        mostrarDica(ev, r.nome, [
          { texto: `${f1(r.taxa)} por 100 mil hab.` },
          { texto: `${f0(r.registros)} registros em ${selPeriodo.value || '12 meses'}` },
          { texto: `${f0(r.populacao)} habitantes` },
          ...(dentro.has(r.nome) ? [] : [{ texto: 'Fora dos filtros escolhidos' }]),
          { texto: ev.pointerType === 'touch' ? 'Toque de novo para ver na consulta' : 'Clique para ver na consulta' },
        ]);
      })
      .on('pointerleave', (ev) => { if (ev.pointerType === 'touch') return; caminhos.classed('ativo', false); esconderDica(); })
      .on('click', (ev, f) => { if (soMostrar) return; esconderDica(); abrirNaConsulta(porCodigo.get(f.properties.codigo).nome, k); });

    const amostra = (c) => { const s = el('span', { class: 'amostra' }); s.style.background = c; return s; };
    const itens = [];
    if (classes === 5) {
      const lim = [d3.min(filtradas, (r) => r.taxa), ...escala.quantiles(), d3.max(filtradas, (r) => r.taxa)];
      for (let i = 0; i < 5; i++) itens.push(el('li', null, amostra(`var(--seq-${i + 1})`), `${f1(lim[i])} a ${f1(lim[i + 1])}`));
    } else if (filtradas.length) {
      itens.push(el('li', null, amostra('var(--seq-4)'), 'Áreas nos filtros'));
    }
    if (filtradas.length < todas.length) itens.push(el('li', null, amostra('repeating-linear-gradient(45deg, var(--sem-dado) 0 2.5px, var(--painel) 2.5px 3.9px)'), 'Fora dos filtros'));
    $('#rk-legenda').replaceChildren(el('li', { text: 'Por 100 mil hab.:' }), ...itens);
  };

  const desenhar = () => {
    lerPeriodo();
    const k = sel.value;
    const min = +$('#rk-pop').value;
    const reg = $('#rk-regiao').value;
    const todas = linhasRanking();
    const filtradas = todas.filter((r) => r.populacao >= min && (!reg || r.regiao === reg));
    const top = [...filtradas].sort((a, b) => b.taxa - a.taxa).slice(0, 15);
    const max = d3.max(top, (r) => r.taxa) || 1;
    $('#rk-titulo-barras').textContent = (top.length > 1 ? 'Maiores taxas' : 'Taxa') + (selPeriodo.value ? ` em ${selPeriodo.value}` : '');
    const box = $('#rk-barras');
    box.replaceChildren();
    if (!top.length) box.append(el('p', { class: 'sub', text: 'Nenhuma área com esses filtros.' }));
    for (const r of top) {
      const barra = el('div', { class: 'barra' });
      barra.style.width = `calc((100% - var(--reserva)) * ${r.taxa / max})`;
      const nome = el('button', { type: 'button', class: 'link-area', text: r.nome, title: 'Ver na consulta', onclick: () => abrirNaConsulta(r.nome, k) });
      box.append(
        el('div', { class: 'nome' }, nome, el('small', { text: `${r.regiao} · ${f0(r.populacao)} hab.` })),
        el('div', { class: 'trilho' }, barra, el('span', { class: 'valor' }, el('b', { text: f1(r.taxa) }), ` (${f0(r.registros)})`)));
    }
    // Só as 8 primeiras; o botão abre as outras
    const extras = top.length > 10 ? [...box.children].slice(-2 * (top.length - 8)) : [];
    verMais(box, extras, `Ver as outras ${extras.length / 2} áreas`);
    box.setAttribute('aria-label', `${IND[k]}: áreas com as maiores taxas por 100 mil habitantes, ${periodo}`);
    desenharMapa(todas, filtradas, k);
    $('#rk-fonte').textContent = `Fonte: ISP-RJ e população do IBGE. Cobertura: ${periodo}, ${filtradas.length} das ${todas.length} áreas nos filtros.`;

    // Tabela completa com ordenação
    const cols = [
      ['nome', 'Área', (r) => r.nome],
      ['regiao', 'Região', (r) => r.regiao],
      ['populacao', 'População', (r) => f0(r.populacao)],
      ['registros', `Registros (${periodo})`, (r) => f0(r.registros)],
      ['taxa', 'Por 100 mil hab.', (r) => f1(r.taxa)],
      ['variacao', 'Variação sobre os 12 meses anteriores', (r) => fVar(r.variacao)],
    ];
    ordenadas = [...filtradas].sort((a, b) => {
      const va = a[ordem.col], vb = b[ordem.col];
      const c = typeof va === 'string' ? va.localeCompare(vb, 'pt-BR') : (va ?? -Infinity) - (vb ?? -Infinity);
      return ordem.desc ? -c : c;
    });
    const cab = el('tr', null, ...cols.map(([id, titulo]) => {
      const b = el('button', {
        type: 'button', text: titulo,
        onclick: () => {
          ordem.desc = ordem.col === id ? !ordem.desc : !['nome', 'regiao'].includes(id);
          ordem.col = id;
          desenhar();
        },
      });
      const th = el('th', null, b);
      if (ordem.col === id) th.setAttribute('aria-sort', ordem.desc ? 'descending' : 'ascending');
      return th;
    }));
    $('#rk-tabela').replaceChildren(el('thead', null, cab),
      el('tbody', null, ...ordenadas.map((r) => el('tr', null, ...cols.map(([, , f]) => el('td', { text: f(r) }))))));
  };

  ['#rk-indicador', '#rk-periodo', '#rk-pop', '#rk-regiao'].forEach((s) => $(s).addEventListener('change', desenhar));
  $('#rk-baixar').addEventListener('click', () => {
    baixarCSV(`ranking_${sel.value}${selPeriodo.value ? `_${selPeriodo.value}` : ''}.csv`,
      ['area', 'regiao', 'populacao', 'indicador', 'periodo', 'registros', 'registros_12_meses_anteriores', 'taxa_por_100_mil', 'variacao_pct'],
      ordenadas.map((r) => [r.nome, r.regiao, r.populacao, IND[sel.value], periodo, r.registros, r.anterior, csvNum(r.taxa, 2), csvNum(r.variacao, 1)]));
  });
  aoRedimensionar(noMapa, desenhar);
  desenhar();
}
