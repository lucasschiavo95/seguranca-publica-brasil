/* Segurança pública no RJ: dashboard estático.
   Lê dados/areas.json, dados/estado_mensal.json e dados/gasto.json, gerados por scripts/montar_site.py. */
(function () {
  'use strict';

  const loc = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['R$ ', ''] });
  const f0 = loc.format(',.0f');
  const f1 = loc.format(',.1f');
  const f2 = loc.format(',.2f');
  const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const CORES = ['--serie-1', '--serie-2', '--serie-3', '--serie-4', '--serie-5'];
  const MAX_AREAS = 5;
  const parseMes = d3.utcParse('%Y-%m');
  const nomeMes = (m) => { const [a, mm] = m.split('-'); return `${MESES[+mm - 1]} ${a}`; };
  const nomeMesLongo = (m) => { const [a, mm] = m.split('-'); return `${MESES_LONGOS[+mm - 1]} de ${a}`; };
  const cor = (i) => `var(${CORES[i % CORES.length]})`;
  const $ = (sel) => document.querySelector(sel);

  let AREAS, ESTADO, GASTO, IND;

  // ---------- utilidades ----------
  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else e.setAttribute(k, v);
    }
    for (const f of filhos) if (f != null) e.append(f);
    return e;
  }

  function preencherIndicadores(select, padrao) {
    select.replaceChildren(...Object.entries(IND).map(([k, v]) => new Option(v, k, k === padrao, k === padrao)));
  }

  const dica = $('#dica');
  function mostrarDica(ev, titulo, itens) {
    dica.replaceChildren(el('strong', { text: titulo }));
    for (const it of itens) {
      const linha = el('div', { class: 'item' });
      if (it.cor) { const c = el('span', { class: 'cor' }); c.style.background = it.cor; linha.append(c); }
      linha.append(document.createTextNode(it.texto));
      dica.append(linha);
    }
    dica.hidden = false;
    const w = dica.offsetWidth, h = dica.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + w > window.innerWidth - 8) x = ev.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = ev.clientY - h - 14;
    dica.style.left = Math.max(8, x) + 'px';
    dica.style.top = Math.max(8, y) + 'px';
  }
  const esconderDica = () => { dica.hidden = true; };

  function larguraTextos(svg, textos) {
    const t = svg.append('text').attr('class', 'rotulo');
    let w = 0;
    for (const s of textos) { t.text(s); w = Math.max(w, t.node().getComputedTextLength()); }
    t.remove();
    return w;
  }

  function baixarCSV(nome, cabecalho, linhas) {
    const esc = (v) => {
      const s = v == null ? '' : String(v);
      return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const texto = '\ufeff' + [cabecalho, ...linhas].map((l) => l.map(esc).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
    const a = el('a', { href: url, download: nome });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  // Números no CSV com vírgula decimal, como o Excel em português espera
  const csvNum = (v, casas) => (v == null || Number.isNaN(v) ? '' : v.toFixed(casas).replace('.', ','));

  // Redesenha quando a largura do contêiner muda
  function aoRedimensionar(no, fn) {
    let largura = 0;
    new ResizeObserver(() => {
      if (Math.abs(no.clientWidth - largura) > 4) { largura = no.clientWidth; fn(); }
    }).observe(no);
  }

  /* Gráfico de linhas.
     series: [{nome, cor, pontos: [{x, y, rotulo}]}], x: Date (tempo) ou número (ano). */
  function graficoLinhas(no, series, opc) {
    const W = Math.max(280, no.clientWidth);
    const H = opc.altura || 360;
    const mt = 14, mb = 30, mr = 14;
    no.replaceChildren();
    const todos = series.flatMap((s) => s.pontos.filter((p) => p.y != null));
    if (!todos.length) { no.append(el('p', { class: 'sub', text: 'Sem dados para esta escolha.' })); return; }
    const svg = d3.select(no).append('svg').attr('width', W).attr('height', H)
      .attr('role', 'img').attr('aria-label', opc.descricao);
    const y = d3.scaleLinear().domain([0, d3.max(todos, (p) => p.y) || 1]).nice().range([H - mb, mt]);
    const ty = y.ticks(5);
    const ml = Math.ceil(larguraTextos(svg, ty.map(opc.fmtY))) + 12;
    const tempo = opc.tipoX === 'tempo';
    const x = (tempo ? d3.scaleUtc() : d3.scaleLinear())
      .domain(d3.extent(todos, (p) => p.x)).range([ml, W - mr]);

    svg.append('g').attr('transform', `translate(${ml},0)`)
      .call(d3.axisLeft(y).tickValues(ty).tickSize(-(W - ml - mr)).tickFormat(opc.fmtY))
      .call((g) => { g.select('.domain').remove(); g.selectAll('.tick line').attr('stroke-dasharray', '2,3'); });
    let eixoX;
    if (tempo) {
      const anos = (x.domain()[1] - x.domain()[0]) / (365.25 * 864e5);
      const passo = Math.max(1, Math.ceil(anos / Math.max(2, Math.floor((W - ml) / 60))));
      eixoX = d3.axisBottom(x).ticks(d3.utcYear.every(passo)).tickFormat(d3.utcFormat('%Y'));
      if (anos < 2) eixoX = d3.axisBottom(x).ticks(Math.min(8, Math.floor((W - ml) / 70))).tickFormat((d) => nomeMes(d3.utcFormat('%Y-%m')(d)));
    } else {
      const [a0, a1] = x.domain();
      const passo = Math.max(1, Math.ceil((a1 - a0 + 1) / Math.max(2, Math.floor((W - ml) / 48))));
      eixoX = d3.axisBottom(x).tickValues(d3.range(a0, a1 + 1, passo)).tickFormat(String);
    }
    svg.append('g').attr('transform', `translate(0,${H - mb})`).call(eixoX.tickSizeOuter(0));

    const linha = d3.line().defined((p) => p.y != null).x((p) => x(p.x)).y((p) => y(p.y));
    for (const s of series) {
      svg.append('path').datum(s.pontos).attr('fill', 'none').style('stroke', s.cor)
        .attr('stroke-width', s.espessura || 2.25).attr('stroke-linejoin', 'round').attr('d', linha);
      if (s.marcadores) {
        svg.append('g').selectAll('circle').data(s.pontos.filter((p) => p.y != null)).join('circle')
          .attr('cx', (p) => x(p.x)).attr('cy', (p) => y(p.y)).attr('r', 3).style('fill', s.cor);
      }
    }

    // Interação: a posição do ponteiro escolhe o x mais próximo
    const xs = Array.from(new Set(todos.map((p) => +p.x))).sort((a, b) => a - b);
    const foco = svg.append('g').style('display', 'none');
    foco.append('line').attr('y1', mt).attr('y2', H - mb).style('stroke', 'var(--eixo)');
    const pontosFoco = foco.selectAll('circle').data(series).join('circle').attr('r', 4).style('fill', (s) => s.cor);
    svg.append('rect').attr('x', ml).attr('y', mt).attr('width', W - ml - mr).attr('height', H - mt - mb)
      .attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px] = d3.pointer(ev);
        const alvo = +x.invert(px);
        const xv = xs[d3.minIndex(xs, (v) => Math.abs(v - alvo))];
        foco.style('display', null);
        foco.select('line').attr('x1', x(xv)).attr('x2', x(xv));
        const itens = [];
        let titulo = '';
        pontosFoco.each(function (s) {
          const p = s.pontos.find((q) => +q.x === xv);
          if (!p || p.y == null) { d3.select(this).attr('display', 'none'); return; }
          d3.select(this).attr('display', null).attr('cx', x(xv)).attr('cy', y(p.y));
          titulo = p.rotulo;
          if (!s.semDica) itens.push({ cor: s.cor, texto: `${s.nome}: ${opc.fmtDica(p)}` });
        });
        mostrarDica(ev, titulo, itens);
      })
      .on('pointerleave', () => { foco.style('display', 'none'); esconderDica(); });
  }

  // ---------- cálculos ----------
  const estadoArea = () => AREAS.areas[0];
  const anoDe = (m) => +m.slice(0, 4);

  function somaUltimos(serie, n, desloc) {
    const fim = serie.length - desloc;
    return d3.sum(serie.slice(fim - n, fim));
  }

  // ---------- visão geral ----------
  function visaoGeral() {
    const meses = ESTADO.meses;
    const ultimo = meses[meses.length - 1];
    $('#ultimo-mes').textContent = nomeMesLongo(ultimo);
    const inicio = meses[meses.length - 12];

    const cartoes = [
      ['letalidade_violenta', 'Letalidade violenta', 'mortes'],
      ['hom_por_interv_policial', 'Mortes por intervenção de agente do Estado', ''],
      ['total_roubos', 'Roubos', ''],
      ['total_furtos', 'Furtos', ''],
      ['estupro', 'Estupros', ''],
    ];
    const box = $('#cartoes');
    box.replaceChildren();
    for (const [k, titulo] of cartoes) {
      const s = ESTADO.serie[k];
      const a = somaUltimos(s, 12, 0), b = somaUltimos(s, 12, 12);
      const v = (a / b - 1) * 100;
      const sinal = v > 0 ? '+' : v < 0 ? '−' : '';
      box.append(el('div', { class: 'cartao' },
        el('h3', { text: titulo }),
        el('p', { class: 'numero', text: f0(a) }),
        el('p', { class: 'variacao' },
          el('span', { class: v < 0 ? 'bom' : v > 0 ? 'ruim' : '', text: `${sinal}${f1(Math.abs(v))}%` }),
          document.createTextNode(` sobre os 12 meses anteriores (${f0(b)})`))));
    }

    const lv = ESTADO.serie.letalidade_violenta;
    const a = somaUltimos(lv, 12, 0), b = somaUltimos(lv, 12, 12);
    const v = (a / b - 1) * 100;
    const lede = $('#lede');
    lede.replaceChildren(
      document.createTextNode(`Entre ${nomeMesLongo(inicio)} e ${nomeMesLongo(ultimo)}, o estado registrou `),
      el('b', { text: f0(a) }),
      document.createTextNode(' mortes por letalidade violenta, '),
      el('b', { text: f1(Math.abs(v)) + '%' }),
      document.createTextNode(v < 0 ? ' a menos que nos 12 meses anteriores.' : ' a mais que nos 12 meses anteriores.'));

    const sel = $('#vg-indicador');
    preencherIndicadores(sel, 'letalidade_violenta');
    const no = $('#vg-grafico');
    const desenhar = () => {
      const k = sel.value;
      const pts = meses.map((m, i) => ({ x: parseMes(m), y: ESTADO.serie[k][i], rotulo: nomeMes(m), mes: m }));
      const media = pts.map((p, i) => ({ ...p, y: i >= 11 ? d3.mean(pts.slice(i - 11, i + 1), (q) => q.y) : null }));
      graficoLinhas(no, [
        { nome: 'No mês', cor: 'var(--apagado)', espessura: 1, pontos: pts },
        { nome: 'Média de 12 meses', cor: 'var(--destaque)', espessura: 2.75, pontos: media },
      ], {
        tipoX: 'tempo', fmtY: f0, fmtDica: (p) => (Number.isInteger(p.y) ? f0(p.y) : f1(p.y)),
        descricao: `${IND[k]} por mês no estado do Rio de Janeiro, de ${nomeMes(meses[0])} a ${nomeMes(ultimo)}`,
      });
    };
    sel.addEventListener('change', desenhar);
    aoRedimensionar(no, desenhar);
    desenhar();
  }

  // ---------- consulta ----------
  const estado = { ind: 'letalidade_violenta', areas: [], medida: 'taxa', agrupar: 'ano', de: null, ate: null };

  function lerEndereco() {
    if (!location.hash.startsWith('#consulta?')) return false;
    const p = new URLSearchParams(location.hash.slice('#consulta?'.length));
    if (IND[p.get('ind')]) estado.ind = p.get('ind');
    const nomes = (p.get('areas') || '').split('|').filter((n) => AREAS.areas.some((a) => a.nome === n));
    if (nomes.length) estado.areas = nomes.slice(0, MAX_AREAS);
    if (['taxa', 'registros'].includes(p.get('medida'))) estado.medida = p.get('medida');
    if (['ano', 'mes'].includes(p.get('agrupar'))) estado.agrupar = p.get('agrupar');
    if (AREAS.meses.includes(p.get('de'))) estado.de = p.get('de');
    if (AREAS.meses.includes(p.get('ate'))) estado.ate = p.get('ate');
    return true;
  }

  function enderecoConsulta() {
    const p = new URLSearchParams({ ind: estado.ind, areas: estado.areas.join('|'), medida: estado.medida, agrupar: estado.agrupar, de: estado.de, ate: estado.ate });
    return `${location.origin}${location.pathname}#consulta?${p.toString()}`;
  }

  // Dados da consulta: uma linha por área e período
  function dadosConsulta() {
    const meses = AREAS.meses;
    const i0 = meses.indexOf(estado.de), i1 = meses.indexOf(estado.ate);
    const areas = estado.areas.map((n) => AREAS.areas.find((a) => a.nome === n));
    const linhas = [];
    let anosIncompletos = [];
    if (estado.agrupar === 'mes') {
      for (const a of areas) {
        for (let i = i0; i <= i1; i++) {
          const m = meses[i];
          const pop = a.populacao[anoDe(m)];
          const n = a.serie[estado.ind][i];
          linhas.push({ area: a.nome, periodo: m, rotulo: nomeMes(m), x: parseMes(m), registros: n, populacao: pop, taxa: n / pop * 1e5 });
        }
      }
    } else {
      const porAno = d3.group(d3.range(i0, i1 + 1), (i) => anoDe(meses[i]));
      const completos = [...porAno].filter(([, idx]) => idx.length === 12).map(([ano]) => ano);
      anosIncompletos = [...porAno.keys()].filter((ano) => !completos.includes(ano));
      for (const a of areas) {
        for (const ano of completos) {
          const n = d3.sum(porAno.get(ano), (i) => a.serie[estado.ind][i]);
          const pop = a.populacao[ano];
          linhas.push({ area: a.nome, periodo: String(ano), rotulo: String(ano), x: ano, registros: n, populacao: pop, taxa: n / pop * 1e5 });
        }
      }
    }
    return { linhas, anosIncompletos };
  }

  function desenharFichas() {
    const ul = $('#cs-fichas');
    ul.replaceChildren(...estado.areas.map((nome, i) => {
      const c = el('span', { class: 'cor' });
      c.style.background = cor(i);
      const b = el('button', { type: 'button', 'aria-label': `Tirar ${nome}`, title: 'Tirar' }, '×');
      b.addEventListener('click', () => { estado.areas = estado.areas.filter((n) => n !== nome); atualizarConsulta(); });
      return el('li', null, c, el('span', { text: nome }), b);
    }));
  }

  function atualizarConsulta() {
    if (!estado.areas.length) estado.areas = [estadoArea().nome];
    if (estado.de > estado.ate) [estado.de, estado.ate] = [estado.ate, estado.de];
    $('#cs-indicador').value = estado.ind;
    $('#cs-de').value = estado.de;
    $('#cs-ate').value = estado.ate;
    document.querySelectorAll('input[name="cs-medida"]').forEach((r) => { r.checked = r.value === estado.medida; });
    document.querySelectorAll('input[name="cs-agrupar"]').forEach((r) => { r.checked = r.value === estado.agrupar; });
    desenharFichas();
    if (atualizarConsulta.mexeu) history.replaceState(null, '', enderecoConsulta().replace(location.origin, ''));
    atualizarConsulta.mexeu = true;

    const { linhas, anosIncompletos } = dadosConsulta();
    const aviso = $('#cs-aviso');
    const msgs = [];
    if (anosIncompletos.length) msgs.push(`${anosIncompletos.join(' e ')} ${anosIncompletos.length > 1 ? 'ficam' : 'fica'} de fora porque o período não cobre o ano inteiro. Para ver ${anosIncompletos.length > 1 ? 'esses anos' : 'esse ano'}, agrupe por mês.`);
    const pequenas = estado.areas.map((n) => AREAS.areas.find((a) => a.nome === n)).filter((a) => a.populacao[anoDe(AREAS.meses[AREAS.meses.length - 1])] < 50000);
    if (pequenas.length && estado.medida === 'taxa') msgs.push(`${pequenas.map((a) => a.nome).join(', ')} ${pequenas.length > 1 ? 'têm' : 'tem'} menos de 50 mil habitantes: poucos casos mudam muito a taxa.`);
    aviso.textContent = msgs.join(' ');
    aviso.hidden = !msgs.length;

    const medida = estado.medida;
    const fmt = medida === 'taxa' ? (estado.agrupar === 'mes' ? f2 : f1) : f0;
    const series = estado.areas.map((nome, i) => ({
      nome, cor: cor(i), marcadores: estado.agrupar === 'ano',
      pontos: linhas.filter((l) => l.area === nome).map((l) => ({ x: l.x, y: l[medida], rotulo: l.rotulo })),
    }));
    const unidade = medida === 'taxa' ? (estado.agrupar === 'mes' ? 'por 100 mil hab. no mês' : 'por 100 mil hab. no ano') : (estado.agrupar === 'mes' ? 'registros no mês' : 'registros no ano');
    graficoLinhas($('#cs-grafico'), series, {
      tipoX: estado.agrupar === 'mes' ? 'tempo' : 'ano', fmtY: fmt, fmtDica: (p) => `${fmt(p.y)} ${unidade}`,
      descricao: `${IND[estado.ind]}, ${unidade}, em ${estado.areas.join(', ')}`,
    });

    // Tabela: períodos nas linhas, áreas nas colunas
    const tab = $('#cs-tabela');
    const periodos = Array.from(new Set(linhas.map((l) => l.periodo)));
    const cab = el('tr', null, el('th', { text: estado.agrupar === 'mes' ? 'Mês' : 'Ano' }),
      ...estado.areas.map((n) => el('th', { text: `${n} (${unidade})` })));
    const corpo = periodos.map((p) => el('tr', null,
      el('td', { text: estado.agrupar === 'mes' ? nomeMes(p) : p }),
      ...estado.areas.map((n) => { const l = linhas.find((q) => q.area === n && q.periodo === p); return el('td', { text: l ? fmt(l[medida]) : '—' }); })));
    tab.replaceChildren(el('thead', null, cab), el('tbody', null, ...corpo));
    atualizarConsulta.linhas = linhas;
  }

  function consulta() {
    const meses = AREAS.meses;
    estado.de = meses[0];
    estado.ate = meses[meses.length - 1];
    estado.areas = [estadoArea().nome, 'Rio de Janeiro'];
    const veioDoLink = lerEndereco();

    preencherIndicadores($('#cs-indicador'), estado.ind);
    const opcoesMes = meses.map((m) => [m, nomeMes(m)]);
    $('#cs-de').replaceChildren(...opcoesMes.map(([v, t]) => new Option(t, v)));
    $('#cs-ate').replaceChildren(...opcoesMes.map(([v, t]) => new Option(t, v)));
    $('#cs-lista-areas').replaceChildren(...AREAS.areas.map((a) => new Option(a.nome)));

    $('#cs-indicador').addEventListener('change', (e) => { estado.ind = e.target.value; atualizarConsulta(); });
    $('#cs-de').addEventListener('change', (e) => { estado.de = e.target.value; atualizarConsulta(); });
    $('#cs-ate').addEventListener('change', (e) => { estado.ate = e.target.value; atualizarConsulta(); });
    document.querySelectorAll('input[name="cs-medida"]').forEach((r) => r.addEventListener('change', () => { estado.medida = r.value; atualizarConsulta(); }));
    document.querySelectorAll('input[name="cs-agrupar"]').forEach((r) => r.addEventListener('change', () => { estado.agrupar = r.value; atualizarConsulta(); }));

    const busca = $('#cs-busca');
    const adicionar = () => {
      const alvo = busca.value.trim().toLowerCase();
      if (!alvo) return;
      const area = AREAS.areas.find((a) => a.nome.toLowerCase() === alvo)
        || AREAS.areas.find((a) => a.municipios.some((m) => m.toLowerCase() === alvo))
        || AREAS.areas.find((a) => a.nome.toLowerCase().includes(alvo));
      if (!area) { busca.setCustomValidity('Área não encontrada'); busca.reportValidity(); return; }
      busca.setCustomValidity('');
      if (!estado.areas.includes(area.nome)) {
        if (estado.areas.length >= MAX_AREAS) estado.areas.shift();
        estado.areas.push(area.nome);
      }
      busca.value = '';
      atualizarConsulta();
    };
    $('#cs-adicionar').addEventListener('click', adicionar);
    busca.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } });
    busca.addEventListener('input', () => busca.setCustomValidity(''));

    $('#cs-baixar').addEventListener('click', () => {
      const linhas = atualizarConsulta.linhas || [];
      baixarCSV(`consulta_${estado.ind}.csv`,
        ['area', 'periodo', 'indicador', 'registros', 'populacao', 'taxa_por_100_mil'],
        linhas.map((l) => [l.area, l.periodo, IND[estado.ind], l.registros, l.populacao, csvNum(l.taxa, 3)]));
    });
    $('#cs-copiar').addEventListener('click', async () => {
      const ok = $('#cs-copiado');
      try { await navigator.clipboard.writeText(enderecoConsulta()); ok.textContent = 'Link copiado.'; }
      catch { ok.textContent = enderecoConsulta(); }
      setTimeout(() => { ok.textContent = ''; }, 4000);
    });

    atualizarConsulta.mexeu = veioDoLink;
    atualizarConsulta();
    aoRedimensionar($('#cs-grafico'), () => { const m = atualizarConsulta.mexeu; atualizarConsulta.mexeu = false; atualizarConsulta(); atualizarConsulta.mexeu = m; });
    if (veioDoLink) setTimeout(() => $('#consulta').scrollIntoView(), 50);
  }

  // ---------- ranking ----------
  function ranking() {
    const sel = $('#rk-indicador');
    preencherIndicadores(sel, 'letalidade_violenta');
    const meses = AREAS.meses;
    const anoFinal = anoDe(meses[meses.length - 1]);
    const periodo = `${nomeMes(meses[meses.length - 12])} a ${nomeMes(meses[meses.length - 1])}`;
    const ordem = { col: 'taxa', desc: true };

    const linhasRanking = () => {
      const k = sel.value;
      return AREAS.areas.slice(1).map((a) => {
        const n = somaUltimos(a.serie[k], 12, 0), ant = somaUltimos(a.serie[k], 12, 12);
        const pop = a.populacao[anoFinal];
        return { nome: a.nome, regiao: a.regiao, populacao: pop, registros: n, anterior: ant, taxa: n / pop * 1e5, variacao: ant ? (n / ant - 1) * 100 : null };
      });
    };

    const desenhar = () => {
      const k = sel.value;
      const min = +$('#rk-pop').value;
      const reg = $('#rk-regiao').value;
      const todas = linhasRanking();
      const filtradas = todas.filter((r) => r.populacao >= min && (!reg || r.regiao === reg));
      const top = [...filtradas].sort((a, b) => b.taxa - a.taxa).slice(0, 15);
      const max = d3.max(top, (r) => r.taxa) || 1;
      const box = $('#rk-barras');
      box.replaceChildren();
      if (!top.length) box.append(el('p', { class: 'sub', text: 'Nenhuma área com esses filtros.' }));
      for (const r of top) {
        const barra = el('div', { class: 'barra' });
        barra.style.width = `calc((100% - 10rem) * ${r.taxa / max})`;
        box.append(
          el('div', { class: 'nome' }, document.createTextNode(r.nome), el('small', { text: `${r.regiao} · ${f0(r.populacao)} hab.` })),
          el('div', { class: 'trilho' }, barra, el('span', { class: 'valor' }, el('b', { text: f1(r.taxa) }), document.createTextNode(` (${f0(r.registros)})`))));
      }
      box.setAttribute('aria-label', `${IND[k]}: áreas com as maiores taxas por 100 mil habitantes, ${periodo}`);

      // Tabela completa com ordenação
      const cols = [
        ['nome', 'Área', (r) => r.nome],
        ['regiao', 'Região', (r) => r.regiao],
        ['populacao', 'População', (r) => f0(r.populacao)],
        ['registros', `Registros (${periodo})`, (r) => f0(r.registros)],
        ['taxa', 'Por 100 mil hab.', (r) => f1(r.taxa)],
        ['variacao', 'Variação sobre os 12 meses anteriores', (r) => (r.variacao == null ? '—' : `${r.variacao > 0 ? '+' : r.variacao < 0 ? '−' : ''}${f1(Math.abs(r.variacao))}%`)],
      ];
      const ordenadas = [...filtradas].sort((a, b) => {
        const va = a[ordem.col], vb = b[ordem.col];
        const c = typeof va === 'string' ? va.localeCompare(vb, 'pt-BR') : (va ?? -Infinity) - (vb ?? -Infinity);
        return ordem.desc ? -c : c;
      });
      const tab = $('#rk-tabela');
      const cab = el('tr', null, ...cols.map(([id, titulo]) => {
        const b = el('button', { type: 'button', text: titulo });
        b.addEventListener('click', () => {
          ordem.desc = ordem.col === id ? !ordem.desc : !['nome', 'regiao'].includes(id);
          ordem.col = id;
          desenhar();
        });
        const th = el('th', null, b);
        if (ordem.col === id) th.setAttribute('aria-sort', ordem.desc ? 'descending' : 'ascending');
        return th;
      }));
      tab.replaceChildren(el('thead', null, cab),
        el('tbody', null, ...ordenadas.map((r) => el('tr', null, ...cols.map(([, , f]) => el('td', { text: f(r) }))))));
      desenhar.linhas = ordenadas;
    };

    ['#rk-indicador', '#rk-pop', '#rk-regiao'].forEach((s) => $(s).addEventListener('change', desenhar));
    $('#rk-baixar').addEventListener('click', () => {
      baixarCSV(`ranking_${sel.value}.csv`,
        ['area', 'regiao', 'populacao', 'indicador', 'periodo', 'registros', 'registros_12_meses_anteriores', 'taxa_por_100_mil', 'variacao_pct'],
        (desenhar.linhas || []).map((r) => [r.nome, r.regiao, r.populacao, IND[sel.value], periodo, r.registros, r.anterior, csvNum(r.taxa, 2), csvNum(r.variacao, 1)]));
    });
    desenhar();
  }

  // ---------- gasto ----------
  function gasto() {
    const anos = GASTO.anos;
    const [aBase, mBase] = GASTO.mes_base_ipca.match(/(\d{4})(\d{2})/).slice(1);
    const base = `${MESES_LONGOS[+mBase - 1]} de ${aBase}`;
    const ini = anos[0], fim = anos[anos.length - 1];
    const pico = anos.reduce((a, b) => (b.letalidade_violenta_taxa > a.letalidade_violenta_taxa ? b : a));
    $('#gs-texto').textContent =
      `Em ${fim.ano}, o governo do estado gastou R$ ${f1(fim.gasto_real / 1e9)} bilhões com segurança pública (em reais de ${base}), ` +
      `${f0((fim.gasto_real / ini.gasto_real - 1) * 100)}% a mais que em ${ini.ano}. A letalidade violenta caiu ` +
      `${f0((1 - fim.letalidade_violenta_taxa / pico.letalidade_violenta_taxa) * 100)}% desde o pico, em ${pico.ano}; ` +
      `a queda começou antes do maior aumento do gasto, em 2022.`;

    const sel = $('#gs-indicador');
    preencherIndicadores(sel, 'letalidade_violenta');
    const no = $('#gs-grafico');
    const desenhar = () => {
      const k = sel.value;
      const W = Math.max(280, no.clientWidth);
      const mt = 26, h1 = 150, gap = 50, h2 = 170, mb = 28, mr = 10;
      const H = mt + h1 + gap + h2 + mb;
      no.replaceChildren();
      const svg = d3.select(no).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
        .attr('aria-label', `Gasto com segurança por habitante e taxa de ${IND[k]} por 100 mil habitantes, ${ini.ano} a ${fim.ano}`);
      const y1 = d3.scaleLinear().domain([0, d3.max(anos, (r) => r.gasto_real_por_habitante)]).nice().range([mt + h1, mt]);
      const y2 = d3.scaleLinear().domain([0, d3.max(anos, (r) => r[k + '_taxa'])]).nice().range([mt + h1 + gap + h2, mt + h1 + gap]);
      const t1 = y1.ticks(4), t2 = y2.ticks(4);
      const ml = Math.ceil(Math.max(larguraTextos(svg, t1.map((v) => 'R$ ' + f0(v))), larguraTextos(svg, t2.map(f1)))) + 12;
      const x = d3.scaleBand().domain(anos.map((r) => r.ano)).range([ml, W - mr]).padding(0.28);
      const curto = x.step() < 40;
      const rot = (a) => (curto ? "'" + String(a).slice(2) : String(a));
      svg.append('text').attr('class', 'titulo-eixo').attr('x', 0).attr('y', mt - 12).text(`Gasto por habitante (R$ de ${base})`);
      svg.append('text').attr('class', 'titulo-eixo').attr('x', 0).attr('y', mt + h1 + gap - 12).text(`${IND[k]} por 100 mil hab.`);
      for (const [yy, tt, fmt] of [[y1, t1, (v) => 'R$ ' + f0(v)], [y2, t2, f1]]) {
        svg.append('g').attr('transform', `translate(${ml},0)`)
          .call(d3.axisLeft(yy).tickValues(tt).tickSize(-(W - ml - mr)).tickFormat(fmt))
          .call((g) => { g.select('.domain').remove(); g.selectAll('.tick line').attr('stroke-dasharray', '2,3'); });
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
      svg.append('g').selectAll('rect').data(anos).join('rect')
        .attr('x', (r) => x(r.ano)).attr('width', x.bandwidth())
        .attr('y', (r) => y1(r.gasto_real_por_habitante)).attr('height', (r) => y1(0) - y1(r.gasto_real_por_habitante))
        .style('fill', 'var(--destaque)');
      svg.append('path').datum(anos).attr('fill', 'none').style('stroke', 'var(--destaque-2)').attr('stroke-width', 2.25)
        .attr('d', d3.line().x((r) => x(r.ano) + x.bandwidth() / 2).y((r) => y2(r[k + '_taxa'])));
      svg.append('g').selectAll('circle').data(anos).join('circle')
        .attr('cx', (r) => x(r.ano) + x.bandwidth() / 2).attr('cy', (r) => y2(r[k + '_taxa'])).attr('r', 3)
        .style('fill', 'var(--destaque-2)');
      svg.append('g').selectAll('rect').data(anos).join('rect')
        .attr('x', (r) => x(r.ano) - (x.step() - x.bandwidth()) / 2).attr('width', x.step())
        .attr('y', mt).attr('height', h1 + gap + h2).attr('fill', 'transparent')
        .on('pointermove', (ev, r) => mostrarDica(ev, String(r.ano), [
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
    const p = $('#gs-salto');
    const lei = el('a', { href: 'https://www3.alerj.rj.gov.br/lotus_notes/default.asp?id=3&url=L2NvbnRsZWkubnNmL2M4YWEwOTAwMDI1ZmVlZjYwMzI1NjRlYzAwNjBkZmZmL2NjZmUxYTcwZGU2MzQxMTgwMzI1ODdjOTAwNzA1OGJjP09wZW5Eb2N1bWVudA==', text: 'Lei estadual 9.537/2021' });
    p.replaceChildren(
      document.createTextNode(`De 2021 para 2022, o gasto com segurança subiu R$ ${f1(total)} bilhões em valores da época. A folha dos militares (PM e Bombeiros) respondeu por ${f0(mil.var_2022_bi / total * 100)}% desse aumento e cresceu ${f0(mil.var_2022_pct)}% em um ano. O motivo é a `),
      lei,
      document.createTextNode(', em vigor desde 1º de janeiro de 2022, que criou a Gratificação de Risco da Atividade Militar e fixou novos percentuais para as gratificações dos militares. Em fevereiro de 2022 também começou o reajuste geral de 13,05% dos servidores do estado.'));
    $('#gs-decomposicao').replaceChildren(
      el('thead', null, el('tr', null, ...['Tipo de despesa', '2021 (R$ bi)', '2022 (R$ bi)', '2023 (R$ bi)', 'Aumento 2021→2022'].map((t) => el('th', { text: t })))),
      el('tbody', null, ...dec.map((r) => el('tr', null,
        el('td', { text: r.grupo }), el('td', { text: f2(r.bi_2021) }), el('td', { text: f2(r.bi_2022) }), el('td', { text: f2(r.bi_2023) }),
        el('td', { text: `+R$ ${f2(r.var_2022_bi)} bi (${r.var_2022_pct == null ? '—' : '+' + f0(r.var_2022_pct) + '%'})` })))));

    $('#gs-tabela').replaceChildren(
      el('thead', null, el('tr', null, ...['Ano', 'Gasto nominal (R$ bi)', `Gasto em R$ de ${base} (bi)`, 'Por habitante (R$)', 'Letalidade violenta por 100 mil', 'Mortes por intervenção do Estado por 100 mil', 'Roubos por 100 mil'].map((t) => el('th', { text: t })))),
      el('tbody', null, ...[...anos].reverse().map((r) => el('tr', null,
        el('td', { text: String(r.ano) }), el('td', { text: f2(r.gasto_nominal / 1e9) }), el('td', { text: f2(r.gasto_real / 1e9) }),
        el('td', { text: f2(r.gasto_real_por_habitante) }), el('td', { text: f2(r.letalidade_violenta_taxa) }),
        el('td', { text: f2(r.hom_por_interv_policial_taxa) }), el('td', { text: f2(r.total_roubos_taxa) })))));
  }

  // ---------- início ----------
  Promise.all(['dados/areas.json', 'dados/estado_mensal.json', 'dados/gasto.json'].map((u) => fetch(u).then((r) => {
    if (!r.ok) throw new Error(`${u}: ${r.status}`);
    return r.json();
  }))).then(([areas, estadoMensal, gastoDados]) => {
    AREAS = areas; ESTADO = estadoMensal; GASTO = gastoDados; IND = areas.indicadores;
    visaoGeral();
    consulta();
    ranking();
    gasto();
    const m = ESTADO.meses[ESTADO.meses.length - 1];
    $('#atualizado').textContent = `Dados de crimes até ${nomeMesLongo(m)}. Gasto até ${GASTO.anos[GASTO.anos.length - 1].ano}.`;
  }).catch((erro) => {
    $('#lede').textContent = 'Não foi possível carregar os dados. Tente recarregar a página.';
    console.error(erro);
  });
})();
