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
  // "a, b e c"
  const listaE = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : String(xs[0]));
  // Posição num ranking: "maior" no 1º lugar, "4º maior" (gasto) ou "4ª maior" (taxa) nos outros
  const maiorM = (n) => (n === 1 ? 'maior' : `${n}º maior`);
  const maiorF = (n) => (n === 1 ? 'maior' : `${n}ª maior`);
  // Estados: gasto por habitante (com ou sem aposentadorias) e taxa de mortes violentas
  const gastoPorHabitante = (u, i, med) => {
    const g = u.gasto, t = g.total[i];
    if (t == null) return null;
    if (med === 'total') return t / u.populacao[i];
    return g.inativos[i] == null ? null : (t - g.inativos[i]) / u.populacao[i];
  };
  const taxaMvi = (u, i) => (u.valores.mvi[i] == null ? null : u.valores.mvi[i] / u.populacao[i] * 1e5);
  const UF_FORA_GASTO = 'DF'; // a União paga a maior parte das polícias do DF (Fundo Constitucional)

  let AREAS, ESTADO, GASTO, IND, MAPA, INICIO;

  // Ação policial: o que cada número conta (detalhes em metodologia.html)
  const DESCRICOES_ACOES = {
    apf: 'Adultos presos em flagrante. Conta pessoas: um registro com três presos conta três. Série desde 2006.',
    cmp: 'Adultos presos por ordem da Justiça (mandado de prisão). Conta pessoas. Série desde 2006.',
    aaapai: 'Adolescentes apreendidos em flagrante por ato infracional. Conta adolescentes. Série desde 2006.',
    cmba: 'Adolescentes apreendidos por ordem da Justiça (mandado de busca e apreensão). Conta adolescentes. Série desde 2006.',
    apreensao_drogas: 'Registros de ocorrência com apreensão de drogas, por tráfico, por posse para uso ou sem autor identificado. Conta registros, não a quantidade de droga.',
    trafico_drogas: 'Registros com algum título de tráfico de drogas. Um mesmo registro pode ter tráfico e posse. Série desde 2006.',
    posse_drogas: 'Registros com algum título de posse ou porte de drogas para uso. Série desde 2006.',
    armas_fogo: 'Armas de fogo apreendidas: pistolas, revólveres, fuzis, espingardas, armas caseiras e outras. Não inclui simulacros nem armas brancas. Série desde 2007.',
    fuzis: 'Fuzis apreendidos. Fazem parte das armas de fogo. Série desde 2007.',
    recuperacao_veiculos: 'Veículos recuperados pela polícia. Não são necessariamente veículos roubados ou furtados no mesmo mês ou na mesma área. Conta registros.',
    policiais_mortos: 'Policiais militares e civis mortos durante o serviço, do arquivo de policiais mortos do ISP. Conta vítimas.',
  };

  // O que cada indicador conta, em linguagem simples (detalhes em metodologia.html)
  const DESCRICOES = {
    letalidade_violenta: 'Mortes violentas intencionais: homicídios dolosos e feminicídios, latrocínios, lesões corporais seguidas de morte e mortes causadas por policiais e outros agentes do Estado. Conta vítimas.',
    hom_doloso: 'Assassinatos intencionais, incluindo feminicídios. Desde outubro de 2024 o ISP publica o feminicídio à parte; aqui os dois são somados para a série continuar comparável. Conta vítimas.',
    hom_por_interv_policial: 'Pessoas mortas por policiais ou outros agentes do Estado em serviço. Conta vítimas.',
    latrocinio: 'Roubo seguido da morte da vítima. Conta vítimas.',
    total_roubos: 'Todos os roubos, isto é, subtrações com violência ou ameaça: na rua, de veículo, de carga, a comércio, a residência e outros. Conta casos.',
    roubo_rua: 'Roubos a pedestres, de celular e dentro de ônibus e outros coletivos. Conta casos.',
    roubo_veiculo: 'Roubos de carros, motos e outros veículos. Conta casos.',
    roubo_carga: 'Roubos de mercadorias transportadas, inclusive de caminhões com a carga. Conta casos.',
    total_furtos: 'Todos os furtos, isto é, subtrações sem violência: de veículo, de celular, a pedestres, em coletivos e outros. Boa parte não é registrada. Conta casos.',
    estupro: 'Estupros registrados, contra vítimas de qualquer idade. É um crime com muita subnotificação. Conta vítimas.',
    pol_militares_mortos_serv: 'Policiais militares mortos durante o serviço. Conta vítimas.',
    tentat_hom: 'Tentativas de assassinato em que a vítima sobreviveu. Conta vítimas.',
    lesao_corp_dolosa: 'Agressões intencionais que causam ferimento, inclusive as de violência doméstica. Conta vítimas.',
    ameaca: 'Ameaças de causar mal grave, por palavra, gesto ou escrito. Depende muito de a vítima registrar. Conta vítimas.',
    roubo_transeunte: 'Roubos a pessoas na rua, sem contar os de celular, que o ISP separa. Conta casos.',
    roubo_celular: 'Roubos em que o celular foi levado. Conta casos.',
    roubo_em_coletivo: 'Roubos dentro de ônibus, vans e outros veículos de transporte coletivo. Conta casos.',
    roubo_comercio: 'Roubos a lojas, bares, farmácias e outros estabelecimentos comerciais. Conta casos.',
    roubo_residencia: 'Roubos dentro de casas e apartamentos. Conta casos.',
    furto_transeunte: 'Furtos a pessoas na rua, sem violência, sem contar os de celular. Conta casos.',
    furto_celular: 'Furtos de celular, sem violência ou ameaça. Conta casos.',
    furto_veiculos: 'Furtos de carros, motos e outros veículos, sem violência. Conta casos.',
    estelionato: 'Golpes para obter vantagem enganando a vítima, como fraudes por telefone, internet e Pix. Conta casos.',
    extorsao: 'Constranger alguém, com violência ou ameaça, a entregar dinheiro ou bens. Inclui a cobrança de "taxas" por grupos armados quando registrada. Conta casos.',
    hom_culposo: 'Mortes no trânsito sem intenção de matar: atropelamentos, colisões e outros acidentes registrados na polícia. Conta vítimas.',
    lesao_corp_culposa: 'Feridos no trânsito sem intenção de ferir: atropelamentos, colisões e outros acidentes. Conta vítimas.',
    pessoas_desaparecidas: 'Registros de desaparecimento de pessoas. Não é crime em si; muitas pessoas são encontradas depois. Conta vítimas.',
  };

  // ---------- utilidades ----------
  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const f of filhos) if (f != null) e.append(f);
    return e;
  }

  // Menus de indicador agrupados por tipo. Com soAnuais, ficam de fora os indicadores que
  // começam depois de 2014 e por isso não têm a série anual completa.
  function preencherIndicadores(select, padrao, soAnuais) {
    const grupos = Object.entries(AREAS.grupos).map(([nome, ks]) => {
      const g = el('optgroup', { label: nome });
      for (const k of ks) if (!soAnuais || !INICIO[k]) g.append(new Option(IND[k], k, k === padrao, k === padrao));
      return g;
    }).filter((g) => g.children.length);
    select.replaceChildren(...grupos);
  }

  function ligarDescricao(select, alvo) {
    const f = () => { alvo.textContent = DESCRICOES[select.value] || ''; };
    select.addEventListener('change', f);
    f();
  }

  // Leitores de tela ouvem o valor que o teclado escolheu num gráfico
  let anuncioPendente;
  function anunciar(texto) {
    clearTimeout(anuncioPendente);
    anuncioPendente = setTimeout(() => { $('#anuncio').textContent = texto; }, 150);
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

  // Eixo vertical como grade: sem a linha do eixo, com linhas finas e contínuas (a cor vem do CSS)
  const gradeY = (g) => g.select('.domain').remove();

  function larguraTextos(svg, textos, classe = 'rotulo') {
    const t = svg.append('text').attr('class', classe);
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
     series: [{nome, cor, pontos: [{x, y, rotulo}], rotuloFinal?}], x: Date (tempo) ou número (ano).
     Com rotuloFinal, o nome da série vai escrito na ponta da linha (quando há espaço), para a
     identidade não depender só da cor. O gráfico recebe foco pelo teclado: as setas percorrem
     os valores, e um leitor de tela ouve cada um. */
  function graficoLinhas(no, series, opc) {
    const W = Math.max(280, no.clientWidth);
    const H = opc.altura || 360;
    const mt = 14, mb = 30;
    no.replaceChildren();
    const todos = series.flatMap((s) => s.pontos.filter((p) => p.y != null));
    if (!todos.length) { no.append(el('p', { class: 'sub', text: 'Sem dados para esta escolha.' })); return; }
    const svg = d3.select(no).append('svg').attr('width', W).attr('height', H)
      .attr('role', 'img').attr('tabindex', 0)
      .attr('aria-label', `${opc.descricao}. Use as setas para percorrer os valores.`);
    const curto = (t) => (t.length > 24 ? `${t.slice(0, 23)}…` : t);
    const nomeadas = W >= 520 ? series.filter((s) => s.rotuloFinal) : [];
    const mr = nomeadas.length
      ? Math.min(W * 0.32, larguraTextos(svg, nomeadas.map((s) => curto(s.rotuloFinal)), 'rotulo-serie') + 28)
      : 14;
    const y = d3.scaleLinear().domain([0, d3.max(todos, (p) => p.y) || 1]).nice().range([H - mb, mt]);
    const ty = y.ticks(5);
    // Se o formato pedido repete rótulos (taxas pequenas com f0: 0, 1, 1, 2), usa as casas decimais do passo
    let fmtY = opc.fmtY;
    if (new Set(ty.map(fmtY)).size < ty.length) {
      const casas = d3.precisionFixed(ty[1] - ty[0]);
      fmtY = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
    }
    const ml = Math.ceil(larguraTextos(svg, ty.map(fmtY))) + 12;
    const tempo = opc.tipoX === 'tempo';
    const x = (tempo ? d3.scaleUtc() : d3.scaleLinear())
      .domain(d3.extent(todos, (p) => p.x)).range([ml, W - mr]);

    svg.append('g').attr('transform', `translate(${ml},0)`)
      .call(d3.axisLeft(y).tickValues(ty).tickSize(-(W - ml - mr)).tickFormat(fmtY))
      .call(gradeY);
    let eixoX;
    if (tempo) {
      const anos = (x.domain()[1] - x.domain()[0]) / (365.25 * 864e5);
      const passo = Math.max(1, Math.ceil(anos / Math.max(2, Math.floor((W - ml - mr) / 60))));
      eixoX = d3.axisBottom(x).ticks(d3.utcYear.every(passo)).tickFormat(d3.utcFormat('%Y'));
      if (anos < 2) eixoX = d3.axisBottom(x).ticks(Math.min(8, Math.floor((W - ml - mr) / 70))).tickFormat((d) => nomeMes(d3.utcFormat('%Y-%m')(d)));
    } else {
      const [a0, a1] = x.domain();
      const passo = Math.max(1, Math.ceil((a1 - a0 + 1) / Math.max(2, Math.floor((W - ml - mr) / 48))));
      // Com x fracionário (semestres), as marcas ficam nos anos inteiros dentro do domínio
      eixoX = d3.axisBottom(x).tickValues(d3.range(Math.ceil(a0), Math.floor(a1) + 1, passo)).tickFormat(String);
    }
    svg.append('g').attr('transform', `translate(0,${H - mb})`).call(eixoX.tickSizeOuter(0));

    const linha = d3.line().defined((p) => p.y != null).x((p) => x(p.x)).y((p) => y(p.y));
    for (const s of series) {
      svg.append('path').datum(s.pontos).attr('fill', 'none').style('stroke', s.cor)
        .attr('stroke-width', s.espessura || 2).attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round').attr('d', linha);
      if (s.marcadores) {
        svg.append('g').selectAll('circle').data(s.pontos.filter((p) => p.y != null)).join('circle')
          .attr('cx', (p) => x(p.x)).attr('cy', (p) => y(p.y)).attr('r', 3.5).style('fill', s.cor)
          .style('stroke', 'var(--painel)').attr('stroke-width', 1.5);
      }
    }

    // Nomes na ponta das linhas, afastados para não se sobreporem
    const fins = nomeadas.map((s) => {
      const p = [...s.pontos].reverse().find((q) => q.y != null);
      return p && { s, x: x(p.x), y0: y(p.y), y: y(p.y) };
    }).filter(Boolean).sort((a, b) => a.y - b.y);
    for (let i = 1; i < fins.length; i++) fins[i].y = Math.max(fins[i].y, fins[i - 1].y + 14);
    for (let i = fins.length - 1; i >= 0; i--) {
      const teto = i === fins.length - 1 ? H - mb - 4 : fins[i + 1].y - 14;
      fins[i].y = Math.min(fins[i].y, teto);
    }
    for (const f of fins) {
      svg.append('circle').attr('cx', f.x).attr('cy', f.y0).attr('r', 4).style('fill', f.s.cor)
        .style('stroke', 'var(--painel)').attr('stroke-width', 1.5);
      // Uma marca da cor da série junto ao nome, que fica na cor do texto
      svg.append('rect').attr('x', f.x + 8).attr('y', f.y - 1.5).attr('width', 10).attr('height', 3).attr('rx', 1.5).style('fill', f.s.cor);
      svg.append('text').attr('class', 'rotulo-serie').attr('x', f.x + 22).attr('y', f.y).attr('dy', '0.35em')
        .text(curto(f.s.rotuloFinal));
    }

    // Interação: ponteiro ou setas escolhem o x mais próximo
    const xs = Array.from(new Set(todos.map((p) => +p.x))).sort((a, b) => a - b);
    const foco = svg.append('g').style('display', 'none');
    foco.append('line').attr('y1', mt).attr('y2', H - mb).style('stroke', 'var(--eixo)');
    const pontosFoco = foco.selectAll('circle').data(series).join('circle').attr('r', 4.5)
      .style('fill', (s) => s.cor).style('stroke', 'var(--painel)').attr('stroke-width', 1.5);
    const mostrar = (xv, cx, cy) => {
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
      mostrarDica({ clientX: cx, clientY: cy }, titulo, itens);
      anunciar(`${titulo}. ${itens.map((i) => i.texto).join('. ')}`);
    };
    const esconder = () => { foco.style('display', 'none'); esconderDica(); };
    svg.append('rect').attr('x', ml).attr('y', mt).attr('width', W - ml - mr).attr('height', H - mt - mb)
      .attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px] = d3.pointer(ev);
        const alvo = +x.invert(px);
        mostrar(xs[d3.minIndex(xs, (v) => Math.abs(v - alvo))], ev.clientX, ev.clientY);
      })
      .on('pointerleave', esconder);
    let indice = null;
    svg.on('keydown', (ev) => {
      const passos = { ArrowRight: 1, ArrowLeft: -1, PageUp: 12, PageDown: -12 };
      if (ev.key in passos) indice = indice == null ? xs.length - 1 : Math.max(0, Math.min(xs.length - 1, indice + passos[ev.key]));
      else if (ev.key === 'Home') indice = 0;
      else if (ev.key === 'End') indice = xs.length - 1;
      else if (ev.key === 'Escape') { esconder(); return; }
      else return;
      ev.preventDefault();
      const r = svg.node().getBoundingClientRect();
      mostrar(xs[indice], r.left + x(xs[indice]), r.top + mt + 10);
    }).on('blur', () => { indice = null; esconder(); });
  }

  // ---------- cálculos ----------
  const estadoArea = () => AREAS.areas[0];
  const anoDe = (m) => +m.slice(0, 4);

  function somaUltimos(serie, n, desloc) {
    const fim = serie.length - desloc;
    return fim - n < 0 ? null : somaCompleta(serie.slice(fim - n, fim));
  }

  // ---------- visão geral ----------
  const AVISOS = {
    estupro: 'Até 2008 o ISP somava o atentado violento ao pudor ao estupro; em 2009 a lei passou a tratar os dois como estupro. A comparação com os anos anteriores a 2009 não é direta.',
  };

  // Soma móvel de 12 meses: cada mês com os 11 anteriores (nula se faltar algum mês)
  const somaCompleta = (vs) => (vs.some((v) => v == null) ? null : d3.sum(vs));
  const soma12 = (s) => s.map((_, i) => (i >= 11 ? somaCompleta(s.slice(i - 11, i + 1)) : null));
  // Índice do primeiro mês com dado
  const primeiroComDado = (s) => Math.max(0, s.findIndex((v) => v != null));

  function minigrafico(valores) {
    const W = 200, H = 34;
    const v = valores.filter((d) => d != null);
    const x = d3.scaleLinear().domain([0, v.length - 1]).range([2, W - 4]);
    const y = d3.scaleLinear().domain([0, d3.max(v)]).range([H - 2, 2]);
    const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('preserveAspectRatio', 'none').attr('aria-hidden', 'true');
    svg.append('path').datum(v).attr('fill', 'none').style('stroke', 'var(--destaque)').attr('stroke-width', 2)
      .attr('vector-effect', 'non-scaling-stroke').attr('d', d3.line().x((_, i) => x(i)).y((d) => y(d)));
    return svg.node();
  }

  function visaoGeral() {
    const meses = ESTADO.meses;
    const ultimo = meses[meses.length - 1];
    $('#ultimo-mes').textContent = nomeMesLongo(ultimo);
    const inicio = meses[meses.length - 12];
    const anosMini = 7;
    const iMini = meses.length - anosMini * 12;

    const cartoes = [
      ['letalidade_violenta', 'Letalidade violenta'],
      ['hom_por_interv_policial', 'Mortes por intervenção de agente do Estado'],
      ['total_roubos', 'Roubos'],
      ['total_furtos', 'Furtos'],
      ['estupro', 'Estupros'],
      ['estelionato', 'Estelionatos (golpes)'],
    ];
    const box = $('#cartoes');
    box.replaceChildren();
    for (const [k, titulo] of cartoes) {
      const s = ESTADO.serie[k];
      const a = somaUltimos(s, 12, 0), b = somaUltimos(s, 12, 12);
      const v = (a / b - 1) * 100;
      const cai = v < 0, sobe = v > 0;
      const mov = soma12(s).slice(iMini);
      box.append(el('div', { class: 'cartao' },
        el('h3', { text: titulo }),
        el('p', { class: 'numero', text: f0(a) }),
        el('p', { class: 'variacao' },
          el('span', { class: cai ? 'bom' : sobe ? 'ruim' : '' },
            el('span', { class: 'seta', 'aria-hidden': 'true', text: cai ? '▼ ' : sobe ? '▲ ' : '' }),
            document.createTextNode(cai || sobe ? `${cai ? 'queda' : 'alta'} de ${f1(Math.abs(v))}%` : 'sem variação')),
          document.createTextNode(` sobre os 12 meses anteriores (${f0(b)})`)),
        minigrafico(mov),
        el('p', { class: 'tendencia', text: `Soma de 12 meses: ${f0(mov[0])} em ${nomeMes(meses[iMini])}, ${f0(a)} agora` })));
    }

    const lv = ESTADO.serie.letalidade_violenta;
    const a = somaUltimos(lv, 12, 0), b = somaUltimos(lv, 12, 12);
    const v = (a / b - 1) * 100;
    $('#lede').replaceChildren(
      document.createTextNode(`Entre ${nomeMesLongo(inicio)} e ${nomeMesLongo(ultimo)}, o estado registrou `),
      el('b', { text: f0(a) }),
      document.createTextNode(' mortes violentas intencionais (homicídios, latrocínios, mortes por policiais e outras), '),
      el('b', { text: `${f1(Math.abs(v))}%` }),
      document.createTextNode(v < 0 ? ' a menos que nos 12 meses anteriores.' : ' a mais que nos 12 meses anteriores.'));

    const sel = $('#vg-indicador');
    preencherIndicadores(sel, 'letalidade_violenta');
    ligarDescricao(sel, $('#vg-desc'));
    const no = $('#vg-grafico');
    const desenhar = () => {
      const k = sel.value;
      const i0 = primeiroComDado(ESTADO.serie[k]);
      const meses = ESTADO.meses.slice(i0);
      const serie = ESTADO.serie[k].slice(i0);
      const pts = meses.map((m, i) => ({ x: parseMes(m), y: serie[i], rotulo: nomeMes(m), mes: m }));
      const mov = soma12(serie);
      const media = pts.map((p, i) => ({ ...p, y: mov[i] == null ? null : mov[i] / 12 }));
      graficoLinhas(no, [
        { nome: 'No mês', cor: 'var(--apagado)', espessura: 1, pontos: pts },
        { nome: 'Média de 12 meses', cor: 'var(--destaque)', espessura: 2.5, pontos: media },
      ], {
        tipoX: 'tempo', fmtY: f0, fmtDica: (p) => (Number.isInteger(p.y) ? f0(p.y) : f1(p.y)),
        descricao: `${IND[k]} por mês no estado do Rio de Janeiro, de ${nomeMes(meses[0])} a ${nomeMes(ultimo)}`,
      });

      // O que o gráfico mostra, em uma frase
      const atual = mov[mov.length - 1];
      const validos = mov.map((d, i) => [d, i]).filter(([d]) => d != null);
      const leitura = $('#vg-leitura');
      leitura.replaceChildren(document.createTextNode(`${IND[k]}: `), el('b', { text: f0(atual) }),
        document.createTextNode(' registros nos últimos 12 meses'));
      // Pico e piso só fazem sentido com alguns anos de série
      if (validos.length < 36) leitura.append(document.createTextNode('.'));
      else {
        const [pico, iPico] = validos.reduce((m, c) => (c[0] > m[0] ? c : m));
        const [piso] = validos.reduce((m, c) => (c[0] < m[0] ? c : m));
        if (atual >= pico) leitura.append(document.createTextNode(', o maior nível da série.'));
        else {
          leitura.append(document.createTextNode(', '), el('b', { text: `${f0((1 - atual / pico) * 100)}%` }),
            document.createTextNode(` abaixo do pico (${f0(pico)} nos 12 meses até ${nomeMes(meses[iPico])})`));
          leitura.append(document.createTextNode(atual <= piso ? ` e o menor nível desde ${anoDe(meses[0])}.` : '.'));
        }
      }
      const aviso = $('#vg-aviso');
      const avisoTexto = AVISOS[k] || (INICIO[k] ? `O ISP só publica este indicador à parte desde ${nomeMesLongo(INICIO[k])}.` : '');
      aviso.textContent = avisoTexto;
      aviso.hidden = !avisoTexto;

      // Tabela: totais dos anos completos
      const porAno = d3.rollups(meses.map((m, i) => [anoDe(m), serie[i]]), (g) => ({ n: g.length, soma: d3.sum(g, (d) => d[1]) }), (d) => d[0])
        .filter(([, r]) => r.n === 12);
      $('#vg-tabela').replaceChildren(
        el('thead', null, el('tr', null, el('th', { text: 'Ano' }), el('th', { text: `${IND[k]} (registros)` }), el('th', { text: 'Variação sobre o ano anterior' }))),
        el('tbody', null, ...porAno.map(([ano, r], i) => {
          const ant = i ? porAno[i - 1][1].soma : null;
          const d = ant ? (r.soma / ant - 1) * 100 : null;
          return el('tr', null, el('td', { text: String(ano) }), el('td', { text: f0(r.soma) }),
            el('td', { text: d == null ? '—' : `${d > 0 ? '+' : d < 0 ? '−' : ''}${f1(Math.abs(d))}%` }));
        }).reverse()));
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
          linhas.push({ area: a.nome, periodo: m, rotulo: nomeMes(m), x: parseMes(m), registros: n, populacao: pop, taxa: n == null ? null : n / pop * 1e5 });
        }
      }
    } else {
      const porAno = d3.group(d3.range(i0, i1 + 1), (i) => anoDe(meses[i]));
      // Ano completo: os 12 meses no período e o indicador já existente em todos eles
      const ind = estado.ind;
      const completos = [...porAno].filter(([, idx]) => idx.length === 12
        && areas.every((a) => idx.every((i) => a.serie[ind][i] != null))).map(([ano]) => ano);
      // Anos de antes de o indicador existir já são explicados no aviso do início
      const desde = INICIO[ind] ? anoDe(INICIO[ind]) : 0;
      anosIncompletos = [...porAno.keys()].filter((ano) => !completos.includes(ano) && ano > desde);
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
    if (INICIO[estado.ind]) msgs.push(`O ISP só publica este indicador à parte desde ${nomeMesLongo(INICIO[estado.ind])}; antes disso ele não aparece no gráfico.`);
    if (anosIncompletos.length) msgs.push(`${listaE(anosIncompletos)} ${anosIncompletos.length > 1 ? 'ficam' : 'fica'} de fora porque o período não cobre o ano inteiro. Para ver ${anosIncompletos.length > 1 ? 'esses anos' : 'esse ano'}, agrupe por mês.`);
    const pequenas = estado.areas.map((n) => AREAS.areas.find((a) => a.nome === n)).filter((a) => a.populacao[anoDe(AREAS.meses[AREAS.meses.length - 1])] < 50000);
    if (pequenas.length && estado.medida === 'taxa') msgs.push(`${pequenas.map((a) => a.nome).join(', ')} ${pequenas.length > 1 ? 'têm' : 'tem'} menos de 50 mil habitantes: poucos casos mudam muito a taxa.`);
    aviso.textContent = msgs.join(' ');
    aviso.hidden = !msgs.length;

    const medida = estado.medida;
    const fmt = medida === 'taxa' ? (estado.agrupar === 'mes' ? f2 : f1) : f0;
    $('#cs-desc').textContent = DESCRICOES[estado.ind] || '';
    const series = estado.areas.map((nome, i) => ({
      nome, cor: cor(i), marcadores: estado.agrupar === 'ano', rotuloFinal: nome,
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
      ...estado.areas.map((n) => { const l = linhas.find((q) => q.area === n && q.periodo === p); return el('td', { text: l && l[medida] != null ? fmt(l[medida]) : '—' }); })));
    tab.replaceChildren(el('thead', null, cab), el('tbody', null, ...corpo));
    atualizarConsulta.linhas = linhas;
  }

  function consulta() {
    const meses = AREAS.meses;
    estado.de = meses[0];
    estado.ate = meses[meses.length - 1];
    estado.areas = [estadoArea().nome, 'Rio de Janeiro (capital)'];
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
        linhas.map((l) => [l.area, l.periodo, IND[estado.ind], l.registros ?? '', l.populacao, csvNum(l.taxa, 3)]));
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

  // ---------- mapa e ranking ----------
  // Leva uma área para a consulta (com o indicador do ranking) e rola até ela
  function abrirNaConsulta(nome, ind) {
    estado.ind = ind;
    estado.medida = 'taxa';
    if (!estado.areas.includes(nome)) {
      if (estado.areas.length >= MAX_AREAS) estado.areas.splice(1, 1);
      estado.areas.push(nome);
    }
    atualizarConsulta();
    $('#consulta').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function ranking() {
    const sel = $('#rk-indicador');
    preencherIndicadores(sel, 'letalidade_violenta');
    ligarDescricao(sel, $('#rk-desc'));
    const meses = AREAS.meses;
    const anoFinal = anoDe(meses[meses.length - 1]);
    const periodo = `${nomeMes(meses[meses.length - 12])} a ${nomeMes(meses[meses.length - 1])}`;
    const ordem = { col: 'taxa', desc: true };

    const linhasRanking = () => {
      const k = sel.value;
      return AREAS.areas.slice(1).map((a) => {
        const n = somaUltimos(a.serie[k], 12, 0), ant = somaUltimos(a.serie[k], 12, 12);
        const pop = a.populacao[anoFinal];
        return { nome: a.nome, regiao: a.regiao, codigos: a.codigos, populacao: pop, registros: n, anterior: ant, taxa: n / pop * 1e5, variacao: ant ? (n / ant - 1) * 100 : null };
      });
    };

    const noMapa = $('#rk-mapa');
    const desenharMapa = (todas, filtradas, k) => {
      const W = Math.max(280, noMapa.clientWidth);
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
      const corDe = (r) => (r && dentro.has(r.nome) ? `var(--seq-${classes === 5 ? escala(r.taxa) : 4})` : 'var(--sem-dado)');
      noMapa.replaceChildren();
      const svg = d3.select(noMapa).append('svg').attr('viewBox', `0 0 ${W} ${H}`)
        .attr('role', 'img').attr('aria-label', `Mapa das áreas do estado pela taxa de ${IND[k]} por 100 mil habitantes, ${periodo}. Os mesmos números estão no ranking e na tabela.`);
      const caminhos = svg.append('g').selectAll('path').data(MAPA.features).join('path')
        .attr('d', caminho)
        .style('fill', (f) => corDe(porCodigo.get(f.properties.codigo)))
        .on('pointermove', (ev, f) => {
          const r = porCodigo.get(f.properties.codigo);
          caminhos.classed('ativo', (g) => porCodigo.get(g.properties.codigo) === r);
          mostrarDica(ev, r.nome, [
            { texto: `${f1(r.taxa)} por 100 mil hab.` },
            { texto: `${f0(r.registros)} registros em 12 meses` },
            { texto: `${f0(r.populacao)} habitantes` },
            ...(dentro.has(r.nome) ? [] : [{ texto: 'Fora dos filtros escolhidos' }]),
            { texto: 'Clique para ver na consulta' },
          ]);
        })
        .on('pointerleave', () => { caminhos.classed('ativo', false); esconderDica(); })
        .on('click', (ev, f) => { esconderDica(); abrirNaConsulta(porCodigo.get(f.properties.codigo).nome, k); });

      const leg = $('#rk-legenda');
      const amostra = (cor) => { const s = el('span', { class: 'amostra' }); s.style.background = cor; return s; };
      const itens = [];
      if (classes === 5) {
        const q = escala.quantiles();
        const lim = [d3.min(filtradas, (r) => r.taxa), ...q, d3.max(filtradas, (r) => r.taxa)];
        for (let i = 0; i < 5; i++) itens.push(el('li', null, amostra(`var(--seq-${i + 1})`), document.createTextNode(`${f1(lim[i])} a ${f1(lim[i + 1])}`)));
      } else if (filtradas.length) {
        itens.push(el('li', null, amostra('var(--seq-4)'), document.createTextNode('Áreas nos filtros')));
      }
      if (filtradas.length < todas.length) itens.push(el('li', null, amostra('var(--sem-dado)'), document.createTextNode('Fora dos filtros')));
      leg.replaceChildren(el('li', { text: 'Por 100 mil hab.:' }), ...itens);
    };

    const desenhar = () => {
      const k = sel.value;
      const min = +$('#rk-pop').value;
      const reg = $('#rk-regiao').value;
      const todas = linhasRanking();
      const filtradas = todas.filter((r) => r.populacao >= min && (!reg || r.regiao === reg));
      const top = [...filtradas].sort((a, b) => b.taxa - a.taxa).slice(0, 15);
      const max = d3.max(top, (r) => r.taxa) || 1;
      $('#rk-titulo-barras').textContent = top.length > 1 ? `As ${top.length} maiores taxas` : 'Taxa';
      const box = $('#rk-barras');
      box.replaceChildren();
      if (!top.length) box.append(el('p', { class: 'sub', text: 'Nenhuma área com esses filtros.' }));
      for (const r of top) {
        const barra = el('div', { class: 'barra' });
        barra.style.width = `calc((100% - 7.5rem) * ${r.taxa / max})`;
        const nome = el('button', { type: 'button', class: 'link-area', text: r.nome, title: 'Ver na consulta' });
        nome.addEventListener('click', () => abrirNaConsulta(r.nome, k));
        box.append(
          el('div', { class: 'nome' }, nome, el('small', { text: `${r.regiao} · ${f0(r.populacao)} hab.` })),
          el('div', { class: 'trilho' }, barra, el('span', { class: 'valor' }, el('b', { text: f1(r.taxa) }), document.createTextNode(` (${f0(r.registros)})`))));
      }
      box.setAttribute('aria-label', `${IND[k]}: áreas com as maiores taxas por 100 mil habitantes, ${periodo}`);
      desenharMapa(todas, filtradas, k);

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
    aoRedimensionar(noMapa, desenhar);
    desenhar();
  }

  // ---------- outros estados ----------
  const DESCRICOES_UF = {
    mvi: 'Homicídio doloso, feminicídio, latrocínio, lesão corporal seguida de morte e morte por intervenção de agente do Estado: o mesmo conjunto que o Anuário do Fórum Brasileiro de Segurança Pública chama de mortes violentas intencionais. É o que mais se parece com a letalidade violenta do ISP. Conta vítimas.',
    homicidio: 'Homicídio doloso e feminicídio somados. Conta vítimas.',
    morte_intervencao: 'Mortes causadas por policiais e outros agentes do Estado, informadas pela secretaria estadual. Conta vítimas.',
    latrocinio: 'Roubo seguido da morte da vítima. Conta vítimas.',
    tentativa_homicidio: 'Tentativas de assassinato em que a vítima sobreviveu. Conta vítimas.',
    estupro: 'Estupro e estupro de vulnerável (vítima menor de 14 anos ou sem condição de resistir). É um crime com muita subnotificação. Conta vítimas.',
    roubo_veiculo: 'Roubos de carros, motos e outros veículos. Conta ocorrências.',
    furto_veiculo: 'Furtos de carros, motos e outros veículos. Conta ocorrências.',
    roubo_carga: 'Roubos de carga. Conta ocorrências.',
    mortes_esclarecer: 'Mortes registradas sem indício de crime e sem causa definida. Muitas mortes a esclarecer podem esconder homicídios e tornam a comparação menos confiável. Conta vítimas.',
    transito: 'Mortes no trânsito e em decorrência dele, exceto homicídio doloso, informadas pela secretaria estadual. Conta vítimas.',
    desaparecidos: 'Registros de desaparecimento de pessoas. Conta vítimas.',
    armas: 'Armas de fogo apreendidas pelas polícias estaduais. Conta armas.',
    mvi_mulheres: 'Mulheres vítimas de mortes violentas intencionais (homicídio, feminicídio, latrocínio, lesão corporal seguida de morte e morte por intervenção de agente do Estado). A taxa é por 100 mil mulheres. Inclui as vítimas de feminicídio e também as mulheres mortas em outras circunstâncias.',
    fuzis: 'Fuzis entre as armas de fogo apreendidas pelas polícias estaduais. Conta armas.',
    mandados: 'Mandados de prisão cumpridos pelas polícias estaduais. Mede o trabalho da polícia, não a quantidade de crime. Conta mandados.',
  };

  function estados(E) {
    const IUF = E.indicadores;
    const anos = E.anos;
    const todos = [...E.ufs, E.brasil];
    const sel = $('#es-indicador');
    sel.replaceChildren(...Object.entries(IUF).map(([k, v]) => new Option(v.nome, k, k === 'mvi', k === 'mvi')));
    const selAno = $('#es-ano');
    selAno.replaceChildren(...[...anos].reverse().map((a, i) => new Option(String(a), String(a), i === 0, i === 0)));
    // A taxa é por 100 mil habitantes, ou por 100 mil mulheres no indicador de mulheres
    const base = (u, k, i) => (IUF[k].base === 'mulheres' ? u.mulheres[i] : u.populacao[i]);
    const porQuem = (k) => (IUF[k].base === 'mulheres' ? 'mulheres' : 'habitantes');
    const taxa = (u, k, i) => (u.valores[k][i] == null ? null : u.valores[k][i] / base(u, k, i) * 1e5);
    const uf = (s) => E.ufs.find((u) => u.sigla === s);

    // Estado em destaque (começa sem nenhum: '') e linhas de comparação do gráfico de evolução
    let foco = '';
    let escolhidos = ['SP', 'MG', 'RJ'];
    // Link compartilhável: #estados?uf=SP&ind=mvi&ano=2025&com=RJ|MG
    let veioDoLink = false;
    if (location.hash.startsWith('#estados?')) {
      const q = new URLSearchParams(location.hash.slice('#estados?'.length));
      if (uf(q.get('uf'))) foco = q.get('uf');
      if (IUF[q.get('ind')]) sel.value = q.get('ind');
      if (anos.includes(+q.get('ano'))) selAno.value = q.get('ano');
      const com = (q.get('com') || '').split('|').filter((s) => uf(s) && s !== foco);
      if (com.length || q.has('com')) escolhidos = com.slice(0, 3);
      veioDoLink = true;
    }
    const selUf = $('#es-uf');
    selUf.replaceChildren(new Option('Nenhum', '', !foco, !foco), ...E.ufs.map((u) => new Option(u.nome, u.sigla, u.sigla === foco, u.sigla === foco)));
    const endereco = () => {
      const q = new URLSearchParams({ uf: foco, ind: sel.value, ano: selAno.value, com: escolhidos.join('|') });
      return `${location.origin}${location.pathname}#estados?${q.toString()}`;
    };
    let mexeu = false, passivo = false;
    // O endereço só muda quando o visitante mexe nesta seção (não quando outra seção troca o estado)
    const guardar = () => { if (mexeu && !passivo) history.replaceState(null, '', endereco().replace(location.origin, '')); };

    const desenharRanking = () => {
      const k = sel.value;
      const i = anos.indexOf(+selAno.value);
      $('#es-desc').textContent = DESCRICOES_UF[k] || '';
      const linhas = E.ufs.map((u) => ({ u, n: u.valores[k][i], t: taxa(u, k, i) }));
      const com = linhas.filter((l) => l.t != null).sort((a, b) => b.t - a.t);
      // Taxas iguais (em geral zero) dividem a mesma posição
      com.forEach((l, j) => { l.pos = j > 0 && l.t === com[j - 1].t ? com[j - 1].pos : j + 1; });
      const sem = linhas.filter((l) => l.t == null);
      const br = { u: E.brasil, n: E.brasil.valores[k][i], t: taxa(E.brasil, k, i) };
      // O Brasil não entra na lista: é uma linha tracejada de referência que corta as barras
      const lista = [...com];
      const max = d3.max(lista, (l) => l.t) || 1;
      const fmt = max < 10 ? f2 : f1;
      const box = $('#es-barras');
      box.replaceChildren();
      const posBr = br.t == null ? null : `calc((100% - 5.5rem) * ${br.t / max})`;
      if (posBr) {
        const rotulo = el('span', { class: 'ref-rotulo', text: `Brasil: ${fmt(br.t)}` });
        rotulo.style.left = posBr;
        // Perto do fim da escala, o rótulo fica à esquerda da linha para não sair do quadro
        if (br.t / max > 0.6) rotulo.classList.add('a-esquerda');
        const dicaBr = (ev) => mostrarDica(ev, 'Brasil', [
          { texto: `${fmt(br.t)} por 100 mil ${porQuem(k)}` },
          { texto: `${f0(br.n)} ${IUF[k].unidade} em ${anos[i]}` },
          { texto: 'Soma dos 27 estados' },
        ]);
        rotulo.addEventListener('pointermove', dicaBr); rotulo.addEventListener('pointerleave', esconderDica);
        box.append(el('div', { class: 'nome' }), el('div', { class: 'trilho ref-topo' }, rotulo));
      }
      for (const l of [...lista, ...sem]) {
        const classe = l.u.sigla === foco ? 'destaque' : '';
        const nome = el('div', { class: `nome ${classe}`, title: l.u.nome },
          el('span', { class: 'pos', text: l.pos ? String(l.pos) : '' }), document.createTextNode(l.u.nome));
        const trilho = el('div', { class: `trilho ${classe}` });
        if (l.t == null) trilho.append(el('span', { class: 'valor', text: 'não informado' }));
        else {
          const barra = el('div', { class: 'barra' });
          barra.style.width = `calc((100% - 5.5rem) * ${l.t / max})`;
          trilho.append(barra, el('span', { class: 'valor' }, el('b', { text: fmt(l.t) })));
          if (posBr) { const ref = el('span', { class: 'ref-linha' }); ref.style.left = posBr; trilho.append(ref); }
        }
        const dica = (ev) => mostrarDica(ev, l.u.nome, l.t == null ? [{ texto: 'O estado não informou ao Sinesp os 12 meses' }] : [
          { texto: `${fmt(l.t)} por 100 mil ${porQuem(k)}` },
          { texto: `${f0(l.n)} ${IUF[k].unidade} em ${anos[i]}` },
          { texto: `${f0(base(l.u, k, i))} ${porQuem(k)}` },
          ...(l.pos ? [{ texto: `${maiorF(l.pos)} taxa entre os ${com.length} estados` }] : []),
        ]);
        for (const c of [nome, trilho]) { c.addEventListener('pointermove', dica); c.addEventListener('pointerleave', esconderDica); }
        box.append(nome, trilho);
      }
      box.setAttribute('aria-label', `${IUF[k].nome} por 100 mil ${porQuem(k)} em ${anos[i]}, do maior para o menor` +
        (br.t == null ? '' : `. A linha tracejada marca a taxa do Brasil, ${fmt(br.t)}`));

      // Leitura (sem artigo antes do nome: "o Rio", "a Bahia", "São Paulo")
      const d = com.find((l) => l.u.sigla === foco);
      const leitura = $('#es-leitura');
      if (!foco) {
        // Sem estado em destaque: o Brasil, o maior e o menor
        leitura.replaceChildren(document.createTextNode(`${IUF[k].nome} em ${anos[i]}, Brasil: `));
        if (br.t != null) leitura.append(el('b', { text: `${fmt(br.t)} por 100 mil ${porQuem(k)}` }), document.createTextNode(` (${f0(br.n)} ${IUF[k].unidade}). `));
        else leitura.append(document.createTextNode('sem o total do país, porque nem todos os estados informaram esse dado. '));
        if (com.length) {
          const ult = com[com.length - 1];
          leitura.append(document.createTextNode('Maior taxa: '), el('b', { text: `${com[0].u.nome} (${fmt(com[0].t)})` }),
            document.createTextNode(`; menor: ${ult.u.nome} (${fmt(ult.t)}).`));
        }
        const b0 = taxa(E.brasil, k, 0);
        if (i > 0 && b0 != null && br.t != null) leitura.append(document.createTextNode(` Em ${anos[0]}, a taxa do Brasil era ${fmt(b0)}.`));
      } else if (!d) leitura.textContent = `${uf(foco).nome} não informou ao Sinesp os 12 meses de ${IUF[k].nome.toLowerCase()} em ${anos[i]}.`;
      else {
        leitura.replaceChildren(document.createTextNode(`${IUF[k].nome} em ${anos[i]}, ${d.u.nome}: `), el('b', { text: `${fmt(d.t)} por 100 mil ${porQuem(k)}` }),
          document.createTextNode(` (${f0(d.n)} ${IUF[k].unidade}), a `), el('b', { text: `${maiorF(d.pos)} taxa` }),
          document.createTextNode(` entre os ${com.length} estados`));
        const empate = com.filter((l) => l.t === d.t).length - 1;
        leitura.append(document.createTextNode(empate ? `, empatado com ${empate === 1 ? 'outro estado' : `outros ${empate}`}.` : '.'));
        if (br.t != null) leitura.append(document.createTextNode(` No Brasil, a taxa foi ${fmt(br.t)}.`));
        const r0 = taxa(uf(foco), k, 0);
        if (i > 0 && r0 != null) {
          const pos0 = E.ufs.map((u) => taxa(u, k, 0)).filter((v) => v != null && v > r0).length + 1;
          leitura.append(document.createTextNode(` Em ${anos[0]}, a taxa era ${fmt(r0)}, a ${maiorF(pos0)}.`));
        }
      }

      // Estados que não informaram as mortes por intervenção no ano: o total deles fica abaixo do real
      const semInt = Object.entries(E.sem_intervencao || {}).filter(([, as]) => as.includes(anos[i])).map(([s]) => uf(s).nome);
      if ((k === 'mvi' || k === 'mvi_mulheres') && semInt.length) {
        leitura.append(document.createTextNode(` ${listaE(semInt)} não ${semInt.length > 1 ? 'informaram' : 'informou'} ao Sinesp as mortes por intervenção de agentes do Estado em ${anos[i]}: ${semInt.length > 1 ? 'as taxas deles ficam' : 'a taxa fica'} abaixo da real, e a do Brasil também.`));
      }

      // Tabela
      const cols = ['Posição', 'Estado', 'Região', IUF[k].base === 'mulheres' ? 'Mulheres' : 'População', `Registros em ${anos[i]}`, `Por 100 mil ${porQuem(k)}`, i > 0 ? `Variação da taxa sobre ${anos[i - 1]}` : 'Variação'];
      $('#es-tabela').replaceChildren(el('thead', null, el('tr', null, ...cols.map((c) => el('th', { text: c })))),
        el('tbody', null, ...[...lista, ...sem, ...(br.t == null ? [] : [br])].map((l) => {
          const ant = i > 0 ? taxa(l.u, k, i - 1) : null;
          const v = ant && l.t != null ? (l.t / ant - 1) * 100 : null;
          return el('tr', { class: l.u.sigla === foco ? 'destaque' : l.u === E.brasil ? 'referencia' : '' }, el('td', { text: l.pos ? String(l.pos) : '—' }),
            el('td', { text: l.u === E.brasil ? 'Brasil (referência)' : l.u.nome }), el('td', { text: l.u === E.brasil ? '—' : l.u.regiao }),
            el('td', { text: f0(base(l.u, k, i)) }), el('td', { text: l.n == null ? '—' : f0(l.n) }), el('td', { text: l.t == null ? '—' : fmt(l.t) }),
            el('td', { text: v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${f1(Math.abs(v))}%` }));
        })));
      desenharEvolucao();
      guardar();
    };

    // Evolução: o estado em destaque e o Brasil sempre, mais até três estados
    const selAdd = $('#es-add');
    const opcoesAdd = () => {
      selAdd.replaceChildren(...E.ufs.filter((u) => u.sigla !== foco && !escolhidos.includes(u.sigla))
        .map((u) => new Option(u.nome, u.sigla)));
      $('#es-rotulo-add').textContent = foco ? `Comparar ${uf(foco).nome} e o Brasil com` : 'Comparar o Brasil com';
    };
    const noEv = $('#es-grafico');
    function desenharEvolucao() {
      $('#es-titulo-ev').textContent = `Evolução da taxa por 100 mil ${porQuem(sel.value)}`;
      const k = sel.value;
      // Cores pelo papel: o destaque na 1ª, o Brasil na 2ª e os comparados nas seguintes
      const linhas = [...(foco ? [uf(foco)] : []), E.brasil, ...escolhidos.map(uf)];
      const corDe = (u) => cor(u === E.brasil ? 1 : u.sigla === foco ? 0 : 2 + escolhidos.indexOf(u.sigla));
      $('#es-fichas').replaceChildren(...linhas.map((u) => {
        const c = el('span', { class: 'cor' });
        c.style.background = corDe(u);
        const li = el('li', null, c, el('span', { text: u.nome }));
        if (escolhidos.includes(u.sigla)) {
          const b = el('button', { type: 'button', 'aria-label': `Tirar ${u.nome}`, title: 'Tirar' }, '×');
          b.addEventListener('click', () => { escolhidos.splice(escolhidos.indexOf(u.sigla), 1); mexeu = true; opcoesAdd(); desenharEvolucao(); guardar(); });
          li.append(b);
        }
        return li;
      }));
      const fmt = d3.max(linhas, (u) => d3.max(anos.map((_, i) => taxa(u, k, i)))) < 10 ? f2 : f1;
      graficoLinhas(noEv, linhas.map((u) => ({
        nome: u.nome, cor: corDe(u), marcadores: true, rotuloFinal: u.nome,
        pontos: anos.map((a, i) => ({ x: a, y: taxa(u, k, i), rotulo: String(a) })),
      })), {
        tipoX: 'ano', altura: 320, fmtY: fmt, fmtDica: (p) => `${fmt(p.y)} por 100 mil`,
        descricao: `${IUF[k].nome} por 100 mil ${porQuem(k)}, ${anos[0]} a ${anos[anos.length - 1]}, em ${linhas.map((u) => u.nome).join(', ')}`,
      });
    }
    $('#es-adicionar').addEventListener('click', () => {
      if (!selAdd.value) return;
      if (escolhidos.length >= 3) escolhidos.shift();
      escolhidos.push(selAdd.value);
      mexeu = true;
      opcoesAdd();
      desenharEvolucao();
      guardar();
    });
    opcoesAdd();

    // Trocar o destaque: o anterior vira uma das linhas de comparação (não some do gráfico)
    const trocarFoco = (novo) => {
      if (novo === foco) return;
      const antes = foco;
      foco = novo;
      selUf.value = foco;
      escolhidos = [antes, ...escolhidos.filter((s) => s !== foco && s !== antes)].filter(Boolean).slice(0, 3);
      opcoesAdd();
      desenharRanking();
    };
    const aplicar = (s) => { passivo = true; try { trocarFoco(s); } finally { passivo = false; } };
    estadoEscolhido.ouvir(aplicar);
    selUf.addEventListener('change', () => {
      mexeu = true;
      trocarFoco(selUf.value);
      anunciar(foco ? `${uf(foco).nome} em destaque` : 'Nenhum estado em destaque');
      estadoEscolhido.mudar(foco, aplicar);
    });
    sel.addEventListener('change', () => { mexeu = true; desenharRanking(); });
    selAno.addEventListener('change', () => { mexeu = true; desenharRanking(); });
    $('#es-copiar').addEventListener('click', async () => {
      const ok = $('#es-copiado');
      try { await navigator.clipboard.writeText(endereco()); ok.textContent = 'Link copiado.'; }
      catch { ok.textContent = endereco(); }
      setTimeout(() => { ok.textContent = ''; }, 4000);
    });
    $('#es-baixar').addEventListener('click', () => {
      const linhas = [];
      for (const u of todos) for (const [k, ind] of Object.entries(IUF)) anos.forEach((a, i) => {
        linhas.push([u.sigla, u.nome, a, ind.nome, u.valores[k][i] ?? '', porQuem(k), base(u, k, i), csvNum(taxa(u, k, i), 2)]);
      });
      baixarCSV('estados_sinesp.csv', ['uf', 'estado', 'ano', 'indicador', 'registros', 'taxa_por_100_mil_de', 'populacao_base', 'taxa_por_100_mil'], linhas);
    });
    aoRedimensionar(noEv, desenharEvolucao);
    desenharRanking();
    if (veioDoLink) setTimeout(() => $('#estados').scrollIntoView(), 50);
  }

  // ---------- ação policial ----------
  function cartaoNeutro(titulo, unidade, s, meses) {
    const a = somaUltimos(s, 12, 0), b = somaUltimos(s, 12, 12);
    const v = (a / b - 1) * 100;
    const cai = v < 0, sobe = v > 0;
    const i0 = meses.length - 7 * 12;
    const mov = soma12(s).slice(i0);
    return el('div', { class: 'cartao' },
      el('h3', { text: titulo }),
      el('p', { class: 'numero' }, document.createTextNode(f0(a)), el('span', { class: 'unidade', text: unidade })),
      el('p', { class: 'variacao' },
        el('span', { class: 'neutro' },
          el('span', { class: 'seta', 'aria-hidden': 'true', text: cai ? '▼ ' : sobe ? '▲ ' : '' }),
          document.createTextNode(cai || sobe ? `${cai ? 'queda' : 'alta'} de ${f1(Math.abs(v))}%` : 'sem variação')),
        document.createTextNode(` sobre os 12 meses anteriores (${f0(b)})`)),
      minigrafico(mov),
      el('p', { class: 'tendencia', text: `Soma de 12 meses: ${f0(mov[0])} em ${nomeMes(meses[i0])}, ${f0(a)} agora` }));
  }

  function acaoPolicial(AC) {
    const INDA = AC.indicadores;
    const cartoes = ['apf', 'cmp', 'aaapai', 'apreensao_drogas', 'armas_fogo', 'recuperacao_veiculos'];
    $('#ap-cartoes').replaceChildren(...cartoes.map((k) => cartaoNeutro(INDA[k].nome, INDA[k].unidade, AC.estado[k], AC.meses_estado)));

    const sel = $('#ap-indicador');
    sel.replaceChildren(...Object.entries(INDA).map(([k, v]) => new Option(v.nome, k, k === 'apf', k === 'apf')));
    const selArea = $('#ap-area');
    selArea.replaceChildren(...AREAS.areas.map((a, i) => new Option(a.nome, a.nome, i === 0, i === 0)));
    const no = $('#ap-grafico');

    // Série escolhida, sem os meses de antes de o dado existir
    const dados = () => {
      const k = sel.value, area = selArea.value;
      const doEstado = area === estadoArea().nome;
      const meses = doEstado ? AC.meses_estado : AC.meses_areas;
      const serie = doEstado ? AC.estado[k] : AC.areas[area][k];
      const i0 = Math.max(0, meses.indexOf(INDA[k].inicio));
      return { k, area, doEstado, meses: meses.slice(i0), serie: serie.slice(i0) };
    };

    const desenhar = () => {
      const { k, area, doEstado, meses, serie } = dados();
      const un = INDA[k].unidade;
      $('#ap-desc').textContent = DESCRICOES_ACOES[k] || '';
      const pts = meses.map((m, i) => ({ x: parseMes(m), y: serie[i], rotulo: nomeMes(m) }));
      const mov = soma12(serie);
      const media = pts.map((p, i) => ({ ...p, y: mov[i] == null ? null : mov[i] / 12 }));
      graficoLinhas(no, [
        { nome: 'No mês', cor: 'var(--apagado)', espessura: 1, pontos: pts },
        { nome: 'Média de 12 meses', cor: 'var(--destaque)', espessura: 2.5, pontos: media },
      ], {
        tipoX: 'tempo', fmtY: f0, fmtDica: (p) => `${Number.isInteger(p.y) ? f0(p.y) : f1(p.y)} ${un}`,
        descricao: `${INDA[k].nome} por mês em ${area}, de ${nomeMes(meses[0])} a ${nomeMes(meses[meses.length - 1])}`,
      });

      const a = somaUltimos(serie, 12, 0), b = somaUltimos(serie, 12, 12);
      const v = b ? (a / b - 1) * 100 : null;
      const periodo = `${nomeMes(meses[meses.length - 12])} a ${nomeMes(meses[meses.length - 1])}`;
      const leitura = $('#ap-leitura');
      leitura.replaceChildren(document.createTextNode(`${area}, ${periodo}: `), el('b', { text: `${f0(a)} ${un}` }));
      if (v == null) leitura.append(document.createTextNode('.'));
      else if (Math.abs(v) < 0.05) leitura.append(document.createTextNode(', o mesmo que nos 12 meses anteriores.'));
      else leitura.append(document.createTextNode(', '), el('b', { text: `${f1(Math.abs(v))}% ${v < 0 ? 'a menos' : 'a mais'}` }),
        document.createTextNode(` que nos 12 meses anteriores (${f0(b)}).`));
      if (k === 'recuperacao_veiculos' && doEstado) {
        const sub = somaUltimos(AC.veiculos_subtraidos, 12, 0);
        leitura.append(document.createTextNode(` No mesmo período foram registrados ${f0(sub)} roubos e furtos de veículo.`));
      }
      const aviso = $('#ap-aviso');
      aviso.textContent = a < 50 ? 'Com poucos casos, a diferença de um ano para outro pode ser obra do acaso.' : '';
      aviso.hidden = !aviso.textContent;

      const porAno = d3.rollups(meses.map((m, i) => [anoDe(m), serie[i]]), (g) => ({ n: g.length, soma: d3.sum(g, (d) => d[1]) }), (d) => d[0])
        .filter(([, r]) => r.n === 12);
      $('#ap-tabela').replaceChildren(
        el('thead', null, el('tr', null, el('th', { text: 'Ano' }), el('th', { text: `${INDA[k].nome} (${un})` }), el('th', { text: 'Variação sobre o ano anterior' }))),
        el('tbody', null, ...porAno.map(([ano, r], i) => {
          const ant = i ? porAno[i - 1][1].soma : null;
          const d = ant ? (r.soma / ant - 1) * 100 : null;
          return el('tr', null, el('td', { text: String(ano) }), el('td', { text: f0(r.soma) }),
            el('td', { text: d == null ? '—' : `${d > 0 ? '+' : d < 0 ? '−' : ''}${f1(Math.abs(d))}%` }));
        }).reverse()));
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

    // Taxa de elucidação por semestre
    const el_ = AC.elucidacao;
    const sems = el_.semestres;
    const rot = (s) => `${s.semestre}º sem. ${s.ano}`;
    const ult = sems[sems.length - 1];
    const prazo = el_.tempo;
    $('#el-tempo').textContent = prazo;
    $('#el-leitura').replaceChildren(
      document.createTextNode(`Das mortes por letalidade violenta registradas no ${rot(ult).replace('sem.', 'semestre de')}, `),
      el('b', { text: `${f1(ult.letalidade_violenta)}%` }),
      document.createTextNode(` estavam elucidadas ${prazo} depois. Nos homicídios dolosos, `),
      el('b', { text: `${f1(ult.homicidio)}%` }),
      document.createTextNode('; nas mortes por intervenção de agente do Estado, '),
      el('b', { text: `${f1(ult.morte_interv_agente_estado)}%` }),
      document.createTextNode('.'));
    const series = [
      ['letalidade_violenta', 'Letalidade violenta'],
      ['homicidio', 'Homicídio doloso'],
      ['morte_interv_agente_estado', 'Morte por intervenção do Estado', 'Intervenção do Estado'],
    ].map(([c, nome, curto], i) => ({
      nome, cor: cor(i), marcadores: true, rotuloFinal: curto || nome,
      pontos: sems.map((s) => ({ x: s.ano + (s.semestre - 1) / 2, y: s[c], rotulo: rot(s) })),
    }));
    const noEl = $('#el-grafico');
    const desenharEl = () => graficoLinhas(noEl, series, {
      tipoX: 'ano', altura: 300, fmtY: (v) => `${f0(v)}%`, fmtDica: (p) => `${f1(p.y)}%`,
      descricao: `Taxa de elucidação por semestre, de ${rot(sems[0])} a ${rot(ult)}`,
    });
    aoRedimensionar(noEl, desenharEl);
    desenharEl();
    // Legenda com o nome de cada linha (em telas estreitas os nomes não cabem na ponta)
    $('#el-legenda').replaceChildren(...series.map((s) => {
      const a = el('span', { class: 'amostra-linha' });
      a.style.background = s.cor;
      return el('li', null, a, document.createTextNode(s.nome));
    }));
    const pc = (v) => (v == null ? '—' : `${f1(v)}%`);
    $('#el-tabela').replaceChildren(
      el('thead', null, el('tr', null, ...['Semestre do registro', 'Letalidade violenta', 'Homicídio doloso', 'Morte por intervenção do Estado', 'Policiais mortos em serviço'].map((t) => el('th', { text: t })))),
      el('tbody', null, ...[...sems].reverse().map((s) => el('tr', null, el('td', { text: rot(s) }),
        ...['letalidade_violenta', 'homicidio', 'morte_interv_agente_estado', 'pol_mortos_em_serv'].map((c) => el('td', { text: pc(s[c]) }))))));
  }

  // ---------- gasto ----------
  // ---------- destaques do topo: o RJ entre os estados ----------
  function destaques(E) {
    const i = E.anos.length - 1, ano = E.anos[i];
    const rj = E.ufs.find((u) => u.sigla === 'RJ');
    const itens = [];
    const posicao = (vals, v) => vals.filter((x) => x > v).length + 1;
    // Os links levam à comparação da página principal, já com o RJ em destaque
    const item = (numero, texto, link, alvo) => el('li', { class: 'destaque-item' },
      el('p', { class: 'destaque-num', text: numero }), el('p', { text: texto }), el('a', { href: alvo, text: link }));

    // Mortes violentas: posição do RJ e taxa do Brasil
    const t = rj && taxaMvi(rj, i);
    if (t != null) {
      const taxas = E.ufs.map((u) => taxaMvi(u, i)).filter((x) => x != null);
      const br = E.brasil.valores.mvi[i] / E.brasil.populacao[i] * 1e5;
      itens.push(item(`${f1(t)} por 100 mil`,
        `Mortes violentas no RJ em ${ano}: a ${maiorF(posicao(taxas, t))} taxa entre os ${taxas.length} estados. No Brasil, ${f1(br)}.`,
        'Comparar os estados', `index.html#estados?uf=RJ&ind=mvi&ano=${ano}`));
    }
    // Fuzis apreendidos: parte do total do país
    const fz = rj && rj.valores.fuzis ? rj.valores.fuzis[i] : null, fzBr = E.brasil.valores.fuzis ? E.brasil.valores.fuzis[i] : null;
    if (fz != null && fzBr) {
      itens.push(item(`${f0(fz)} fuzis`,
        `apreendidos no RJ em ${ano}, ${f0(fz / fzBr * 100)}% dos fuzis apreendidos no país, com ${f0(rj.populacao[i] / E.brasil.populacao[i] * 100)}% da população.`,
        'Ver fuzis por estado', `index.html#estados?uf=RJ&ind=fuzis&ano=${ano}`));
    }
    // Gasto por habitante, sem aposentadorias, no último ano com gasto
    const iG = E.anos.map((a, j) => j).reverse().find((j) => rj && gastoPorHabitante(rj, j, 'sem') != null);
    if (iG != null) {
      const g = gastoPorHabitante(rj, iG, 'sem');
      const gastos = E.ufs.filter((u) => u.sigla !== UF_FORA_GASTO).map((u) => gastoPorHabitante(u, iG, 'sem')).filter((x) => x != null);
      itens.push(item(`R$ ${f0(g)} por habitante`,
        `foi o gasto do governo do RJ com segurança em ${E.anos[iG]}, sem aposentadorias: o ${maiorM(posicao(gastos, g))} entre os ${gastos.length} estados com dados comparáveis.`,
        'Ver gasto e resultado', 'index.html#gasto'));
    }
    const ul = $('#destaques');
    ul.replaceChildren(...itens);
    ul.hidden = !itens.length;
    $('#destaques-nota').hidden = !itens.length;
  }

  // ---------- gasto dos estados ----------
  function gastoEstados(E) {
    const anos = E.anos;
    const [aBase, mBase] = E.mes_base_ipca.match(/(\d{4})(\d{2})/).slice(1);
    const base = `${MESES_LONGOS[+mBase - 1]} de ${aBase}`;
    const FORA = UF_FORA_GASTO;
    const comGasto = anos.filter((a, i) => E.ufs.some((u) => u.gasto.total[i] != null));
    const selAno = $('#ge-ano');
    selAno.replaceChildren(...[...comGasto].reverse().map((a, i) => new Option(String(a), String(a), i === 0, i === 0)));
    const selMed = $('#ge-medida');
    // Estado em destaque no gráfico (começa sem nenhum)
    const selUf = $('#ge-uf');
    selUf.replaceChildren(new Option('Nenhum', '', true, true), ...E.ufs.map((u) => new Option(u.nome, u.sigla)));
    let foco = '';
    const no = $('#ge-grafico');

    const desenhar = () => {
      const i = anos.indexOf(+selAno.value), med = selMed.value;
      const pts = E.ufs.filter((u) => u.sigla !== FORA)
        .map((u) => ({ u, g: gastoPorHabitante(u, i, med), t: taxaMvi(u, i) }))
        .filter((p) => p.g != null && p.t != null);
      const semDado = E.ufs.filter((u) => u.sigla !== FORA && !pts.some((p) => p.u === u)).map((u) => u.nome);
      const posG = (p) => pts.filter((q) => q.g > p.g).length + 1;
      const posT = (p) => pts.filter((q) => q.t > p.t).length + 1;

      // Leitura
      const d = pts.find((p) => p.u.sigla === foco);
      const oQue = med === 'sem' ? 'sem contar aposentadorias e pensões' : 'contando tudo o que entra na função segurança pública';
      const leitura = $('#ge-leitura');
      const maisG = pts.reduce((a, b) => (b.g > a.g ? b : a)), menosG = pts.reduce((a, b) => (b.g < a.g ? b : a));
      const extremos = `Maior gasto: ${maisG.u.nome} (R$ ${f0(maisG.g)}); menor: ${menosG.u.nome} (R$ ${f0(menosG.g)}).`;
      if (!foco) {
        leitura.replaceChildren(document.createTextNode(`Gasto com segurança por habitante em ${anos[i]}, ${oQue}, nos ${pts.length} estados do gráfico. `),
          el('b', { text: extremos }), document.createTextNode(' Escolha um estado para ver a posição dele.'));
      } else if (foco === FORA) {
        leitura.textContent = 'O Distrito Federal fica fora do gráfico: a maior parte das suas polícias e dos bombeiros é paga pela União, e esse gasto não aparece nas contas do DF.';
      } else if (!d) {
        leitura.textContent = `${nomeUf(E, foco)}: sem o gasto ${med === 'sem' ? 'separado das aposentadorias ' : ''}em ${anos[i]}. ${extremos}`;
      } else {
        leitura.replaceChildren(
          document.createTextNode(`Em ${anos[i]}, ${d.u.nome}: `), el('b', { text: `R$ ${f0(d.g)} por habitante` }),
          document.createTextNode(` com segurança, ${oQue}, o ${maiorM(posG(d))} gasto entre os ${pts.length} estados do gráfico. Taxa de mortes violentas: `),
          el('b', { text: `${f1(d.t)} por 100 mil` }), document.createTextNode(`, a ${maiorF(posT(d))} entre eles. ${extremos}`));
      }
      $('#ge-fora').textContent = `Fora do gráfico: Distrito Federal (pago em grande parte pela União)` +
        (semDado.length ? `; ${listaE(semDado)} (${med === 'sem' ? 'a matriz contábil do ano está incompleta e não dá para separar as aposentadorias' : 'sem dado no ano'}).` : '.');

      // Gráfico de dispersão
      const W = Math.max(280, no.clientWidth), estreito = W < 520;
      const H = estreito ? 360 : 420, mt = 14, mr = 16, mb = 46;
      no.replaceChildren();
      const svg = d3.select(no).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
        .attr('aria-label', `Gasto com segurança por habitante e taxa de mortes violentas por 100 mil habitantes nos estados em ${anos[i]}`);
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
      svg.append('text').attr('class', 'titulo-eixo').attr('x', ml + 4).attr('y', mt + 4).attr('dy', '0.7em')
        .text('Mortes violentas por 100 mil hab.');
      const eh = (p) => p.u.sigla === foco;
      const ordem = [...pts].sort((a, b) => eh(a) - eh(b));
      const g = svg.append('g').selectAll('g').data(ordem).join('g')
        .attr('transform', (p) => `translate(${x(p.g)},${y(p.t)})`);
      g.append('circle').attr('r', (p) => (eh(p) ? 7 : 5))
        .style('fill', (p) => (eh(p) ? 'var(--destaque)' : 'var(--apagado)'))
        .style('opacity', (p) => (eh(p) ? 1 : 0.7));
      // Rótulos: à direita do ponto, ou à esquerda se bater em outro; se não couber, só na dica.
      // O estado em destaque é posto primeiro e sempre aparece.
      const caixas = [], larg = 22, alt = 12;
      const bate = (bx, by) => caixas.some((c) => bx < c.x + c.w && bx + larg > c.x && by < c.y + alt && by + alt > c.y)
        || pts.some((q) => { const qx = x(q.g), qy = y(q.t); return qx > bx - 4 && qx < bx + larg + 4 && qy > by - 4 && qy < by + alt + 4; });
      const lado = new Map();
      for (const p of [...ordem].reverse()) {
        const px = x(p.g), py = y(p.t) - alt / 2;
        for (const [dx, ancora] of [[8, 'start'], [-8, 'end']]) {
          const bx = ancora === 'start' ? px + dx : px + dx - larg;
          if (eh(p) || (!bate(bx, py) && bx > ml && bx + larg < W - mr + 4)) {
            caixas.push({ x: bx, y: py, w: larg });
            lado.set(p, [dx, ancora]);
            break;
          }
        }
      }
      g.filter((p) => lado.has(p)).append('text').attr('class', 'rotulo').attr('dy', '0.35em')
        .attr('x', (p) => lado.get(p)[0]).attr('text-anchor', (p) => lado.get(p)[1])
        .style('font-weight', (p) => (eh(p) ? 700 : null))
        .style('fill', (p) => (eh(p) ? 'var(--destaque)' : null))
        .text((p) => p.u.sigla);
      g.append('circle').attr('r', 14).attr('fill', 'transparent')
        .on('pointermove', (ev, p) => {
          const gt = p.u.gasto;
          const itens = [
            { texto: `Gasto por habitante: R$ ${f0(p.g)}` },
            { texto: `Gasto total: R$ ${f2(gt.total[i] / 1e9)} bi` },
          ];
          if (gt.inativos[i]) itens.push({ texto: `Aposentadorias e pensões: R$ ${f2(gt.inativos[i] / 1e9)} bi (${f0(gt.inativos[i] / gt.total[i] * 100)}%)` });
          itens.push({ texto: `Mortes violentas: ${f1(p.t)} por 100 mil (${f0(p.u.valores.mvi[i])})` });
          mostrarDica(ev, p.u.nome, itens);
        })
        .on('pointerleave', esconderDica);

      // Tabela: todos os estados, do maior gasto por habitante para o menor
      const linhas = E.ufs.map((u) => ({ u, g: gastoPorHabitante(u, i, med), t: taxaMvi(u, i) }))
        .sort((a, b) => (b.g ?? -1) - (a.g ?? -1));
      $('#ge-tabela').replaceChildren(
        el('caption', { text: `${anos[i]}, em reais de ${base}` }),
        el('thead', null, el('tr', null, ...['Estado', 'Gasto total (R$ bi)', 'Aposentadorias e pensões (R$ bi)', `Por habitante (${med === 'sem' ? 'sem aposentadorias' : 'total'})`, 'Mortes violentas por 100 mil'].map((s) => el('th', { text: s })))),
        el('tbody', null, ...linhas.map((l) => {
          const gt = l.u.gasto, tot = gt.total[i], ina = gt.inativos[i];
          return el('tr', { class: l.u.sigla === foco ? 'destaque' : '' },
            el('td', { text: l.u.sigla === FORA ? `${l.u.nome} (fora do gráfico)` : l.u.nome }),
            el('td', { text: tot == null ? '—' : f2(tot / 1e9) }),
            el('td', { text: tot == null ? '—' : ina == null ? 'não separável' : ina === 0 ? 'nenhuma' : `${f2(ina / 1e9)} (${f0(ina / tot * 100)}%)` }),
            el('td', { text: l.g == null ? '—' : `R$ ${f0(l.g)}` }),
            el('td', { text: l.t == null ? '—' : f1(l.t) }));
        })));
    };
    selAno.addEventListener('change', desenhar);
    selMed.addEventListener('change', desenhar);
    const aplicar = (uf) => { foco = uf; selUf.value = uf; desenhar(); };
    estadoEscolhido.ouvir(aplicar);
    selUf.addEventListener('change', () => { foco = selUf.value; desenhar(); estadoEscolhido.mudar(foco, aplicar); });
    aoRedimensionar(no, desenhar);
    desenhar();

    $('#ge-baixar').addEventListener('click', () => {
      const linhas = [];
      for (const u of E.ufs) anos.forEach((a, i) => {
        const t = u.gasto.total[i], ina = u.gasto.inativos[i];
        if (t == null) return;
        linhas.push([a, u.sigla, u.nome, u.populacao[i], Math.round(t), ina == null ? '' : Math.round(ina),
          ina == null ? '' : csvNum((t - ina) / u.populacao[i], 2), csvNum(t / u.populacao[i], 2),
          u.valores.mvi[i] ?? '', u.valores.mvi[i] == null ? '' : csvNum(taxaMvi(u, i), 2)]);
      });
      baixarCSV('gasto_seguranca_estados.csv', ['ano', 'sigla', 'estado', 'populacao', `gasto_total_reais_${E.mes_base_ipca}`,
        `aposentadorias_pensoes_reais_${E.mes_base_ipca}`, 'gasto_por_habitante_sem_aposentadorias', 'gasto_por_habitante_total',
        'mortes_violentas', 'mortes_violentas_por_100_mil'], linhas);
    });
  }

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
    preencherIndicadores(sel, 'letalidade_violenta', true);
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
      const x = d3.scaleBand().domain(anos.map((r) => r.ano)).range([ml, W - mr]).padding(0.45);
      const curto = x.step() < 40;
      const rot = (a) => (curto ? "'" + String(a).slice(2) : String(a));
      svg.append('text').attr('class', 'titulo-eixo').attr('x', 0).attr('y', mt - 12).text(`Gasto por habitante (R$ de ${base})`);
      svg.append('text').attr('class', 'titulo-eixo').attr('x', 0).attr('y', mt + h1 + gap - 12).text(`${IND[k]} por 100 mil hab.`);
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
    const nominal = (ano) => anos.find((r) => r.ano === ano).gasto_nominal / 1e9;
    const p = $('#gs-salto');
    const lei = el('a', { href: 'https://www3.alerj.rj.gov.br/lotus_notes/default.asp?id=3&url=L2NvbnRsZWkubnNmL2M4YWEwOTAwMDI1ZmVlZjYwMzI1NjRlYzAwNjBkZmZmL2NjZmUxYTcwZGU2MzQxMTgwMzI1ODdjOTAwNzA1OGJjP09wZW5Eb2N1bWVudA==', text: 'Lei estadual 9.537/2021' });
    p.replaceChildren(
      document.createTextNode(`De 2021 para 2022, a despesa liquidada com segurança subiu R$ ${f1(nominal(2022) - nominal(2021))} bilhões em valores da época. Na tabela abaixo, que separa o gasto por tipo e inclui os pagamentos entre órgãos do próprio estado, o aumento é de R$ ${f1(total)} bilhões. A folha dos militares (PM e Bombeiros) respondeu por ${f0(mil.var_2022_bi / total * 100)}% dele e cresceu ${f0(mil.var_2022_pct)}% em um ano. O motivo é a `),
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

  // Tabelas com rolagem horizontal: quem usa o teclado precisa poder focá-las para rolar
  for (const caixa of document.querySelectorAll('.rolagem')) {
    caixa.tabIndex = 0;
    caixa.setAttribute('role', 'region');
    // O nome junta a seção e o resumo da tabela, para cada região ter um nome só seu
    const secao = caixa.closest('section')?.querySelector('h2')?.textContent.trim();
    const titulo = (caixa.closest('details')?.querySelector('summary') || caixa.closest('.painel')?.querySelector('h3'))?.textContent.trim();
    caixa.setAttribute('aria-label', [secao, titulo || 'tabela'].filter(Boolean).join(': '));
  }

  // ========== Página do Brasil ==========
  // Estados: nome com sigla, para listas
  const nomeUf = (E, s) => (s === 'BR' ? 'Brasil' : E.ufs.find((u) => u.sigla === s).nome);

  // Estado escolhido na página do Brasil: escolher um estado numa seção leva as outras para ele.
  // '' quer dizer o Brasil todo. Cada seção ouve as mudanças das outras, sem avisar de volta.
  const estadoEscolhido = (() => {
    const ouvintes = [];
    return {
      ouvir: (fn) => ouvintes.push(fn),
      mudar: (uf, origem) => {
        for (const fn of ouvintes) {
          if (fn === origem) continue;
          try { fn(uf); } catch (erro) { console.error(erro); }
        }
      },
    };
  })();

  // Busca de qualquer município do país, sem diferença de acento ou maiúscula:
  // "sao goncalo" acha São Gonçalo (RJ) e São Gonçalo do Amarante (CE e RN)
  const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  let indiceMun = null;
  const carregarIndice = () => indiceMun || (indiceMun = fetch('dados/municipios/indice.json').then((r) => {
    if (!r.ok) throw new Error(`municipios/indice.json: ${r.status}`);
    return r.json();
  }).then((l) => l.map(([nome, uf, cod, pop]) => ({ nome, uf, cod, pop, chave: semAcento(nome) }))));
  const procurarMun = (lista, texto, n = 8, comUf = true) => {
    let q = semAcento(texto).replace(/\s+/g, ' ');
    if (!q) return [];
    // "campinas sp" ou "campinas (sp)": filtra pelo estado
    let uf = null;
    const m = q.match(/^(.*?)[\s,(-]+([a-z]{2})\)?$/);
    if (comUf && m && SIGLAS_UF.has(m[2].toUpperCase())) { q = m[1].trim(); uf = m[2].toUpperCase(); }
    const ok = (x) => !uf || x.uf === uf;
    const comeca = lista.filter((x) => ok(x) && x.chave.startsWith(q));
    const contem = lista.filter((x) => ok(x) && !x.chave.startsWith(q) && x.chave.includes(q));
    const porPop = (a, b) => b.pop - a.pop;
    const achados = [...comeca.sort(porPop), ...contem.sort(porPop)].slice(0, n);
    // As duas últimas letras podem ser o começo de uma palavra ("sao jose do rio pr"): sem resultado, busca o texto todo
    return achados.length || !uf ? achados : procurarMun(lista, texto, n, false);
  };
  const SIGLAS_UF = new Set('AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' '));
  let idBusca = 0;
  // Liga um campo de texto à busca: lista de sugestões com setas, Enter e Esc (padrão combobox da WAI-ARIA)
  function buscaMunicipio(input, aoEscolher) {
    const id = `sugestoes-${++idBusca}`;
    const lista = el('ul', { class: 'sugestoes', id, role: 'listbox', 'aria-label': 'Municípios encontrados' });
    lista.hidden = true;
    input.after(lista);
    input.parentElement.classList.add('com-sugestoes');
    Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': id, autocomplete: 'off', spellcheck: 'false' })
      .forEach(([k, v]) => input.setAttribute(k, v));
    let achados = [], ativo = -1;
    const fechar = () => { lista.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); ativo = -1; };
    const marcar = (i) => {
      ativo = i;
      [...lista.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
      if (i >= 0) { input.setAttribute('aria-activedescendant', `${id}-${i}`); lista.children[i].scrollIntoView({ block: 'nearest' }); }
      else input.removeAttribute('aria-activedescendant');
    };
    const escolher = (x) => { input.value = `${x.nome} (${x.uf})`; fechar(); aoEscolher(x); };
    const mostrar = async () => {
      const texto = input.value;
      const todos = await carregarIndice().catch(() => null);
      if (input.value !== texto) return; // o texto mudou enquanto o índice carregava
      if (!todos) { lista.replaceChildren(el('li', { class: 'vazio', text: 'Não foi possível carregar a lista de municípios.' })); lista.hidden = false; return; }
      achados = procurarMun(todos, texto);
      if (!semAcento(texto)) { fechar(); return; }
      lista.replaceChildren(...(achados.length ? achados.map((x, i) => {
        const li = el('li', { id: `${id}-${i}`, role: 'option', 'aria-selected': 'false' },
          el('span', { text: `${x.nome} (${x.uf})` }), el('small', { text: x.pop ? `${f0(x.pop)} hab.` : '' }));
        li.addEventListener('pointerdown', (ev) => { ev.preventDefault(); escolher(x); });
        return li;
      }) : [el('li', { class: 'vazio', text: 'Nenhum município com esse nome.' })]));
      lista.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      marcar(achados.length ? 0 : -1);
    };
    input.addEventListener('focus', () => { carregarIndice().catch(() => {}); });
    input.addEventListener('input', mostrar);
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        if (lista.hidden) { mostrar(); ev.preventDefault(); return; }
        const n = achados.length;
        if (n) marcar((ativo + (ev.key === 'ArrowDown' ? 1 : -1) + n) % n);
        ev.preventDefault();
      } else if (ev.key === 'Enter') {
        if (!lista.hidden && achados[ativo]) { escolher(achados[ativo]); ev.preventDefault(); }
      } else if (ev.key === 'Escape') {
        if (!lista.hidden) { fechar(); ev.preventDefault(); }
      }
    });
    input.addEventListener('blur', () => setTimeout(fechar, 100));
  }

  // Cartão com a soma dos últimos 12 meses e a variação sobre os 12 anteriores.
  // neutro: atividade policial, sem cor de bom ou ruim
  function cartao12(titulo, s, meses, opc = {}) {
    const a = somaUltimos(s, 12, 0), b = somaUltimos(s, 12, 12);
    const v = a != null && b ? (a / b - 1) * 100 : null;
    const cai = v != null && v < 0, sobe = v != null && v > 0;
    const i0 = Math.max(0, meses.length - 7 * 12);
    const mov = soma12(s).slice(i0);
    const iMov = mov.findIndex((x) => x != null);
    const classe = opc.neutro ? 'neutro' : cai ? 'bom' : sobe ? 'ruim' : '';
    return el('div', { class: 'cartao' },
      el('h3', { text: titulo }),
      el('p', { class: 'numero' }, document.createTextNode(a == null ? '—' : f0(a)), ...(opc.unidade ? [el('span', { class: 'unidade', text: opc.unidade })] : [])),
      el('p', { class: 'variacao' },
        el('span', { class: classe },
          el('span', { class: 'seta', 'aria-hidden': 'true', text: cai ? '▼ ' : sobe ? '▲ ' : '' }),
          document.createTextNode(v == null ? 'sem comparação' : cai || sobe ? `${cai ? 'queda' : 'alta'} de ${f1(Math.abs(v))}%` : 'sem variação')),
        document.createTextNode(b == null ? '' : ` sobre os 12 meses anteriores (${f0(b)})`)),
      minigrafico(mov.slice(Math.max(0, iMov))),
      el('p', { class: 'tendencia', text: iMov < 0 ? '' : `Soma de 12 meses: ${f0(mov[iMov])} em ${nomeMes(meses[i0 + iMov])}, ${a == null ? '—' : f0(a)} agora` }));
  }

  // Último mês em que a série tem dado, e a série cortada até ele
  const ateUltimo = (meses, s) => {
    let fim = s.length;
    while (fim > 0 && s[fim - 1] == null) fim -= 1;
    return { meses: meses.slice(0, fim), s: s.slice(0, fim) };
  };

  function panorama(E, M) {
    const IUF = E.indicadores;
    const selLugar = $('#pn-lugar');
    selLugar.replaceChildren(new Option('Brasil', 'BR', true, true), ...E.ufs.map((u) => new Option(u.nome, u.sigla)));
    const sel = $('#pn-indicador');
    const ordem = ['mvi', 'homicidio', 'mvi_mulheres', 'morte_intervencao', 'latrocinio', 'tentativa_homicidio', 'estupro',
      'roubo_veiculo', 'furto_veiculo', 'roubo_carga', 'mortes_esclarecer', 'transito', 'desaparecidos', 'armas', 'fuzis', 'mandados'];
    sel.replaceChildren(...ordem.filter((k) => IUF[k]).map((k) => new Option(IUF[k].nome, k, k === 'mvi', k === 'mvi')));
    const descrever = () => { $('#pn-desc').textContent = DESCRICOES_UF[sel.value] || ''; };
    const serie = (lugar, k) => (lugar === 'BR' ? M.brasil[k] : M.ufs[lugar][k]);

    // Abertura: Brasil, últimos 12 meses completos
    const { meses: mBr, s: mviBr } = ateUltimo(M.meses, M.brasil.mvi);
    const ultimo = mBr[mBr.length - 1];
    $('#ultimo-mes').textContent = nomeMesLongo(ultimo);
    const a = somaUltimos(mviBr, 12, 0), b = somaUltimos(mviBr, 12, 12);
    const v = (a / b - 1) * 100;
    const pop = E.brasil.populacao[E.brasil.populacao.length - 1];
    $('#lede').replaceChildren(
      document.createTextNode(`Entre ${nomeMesLongo(mBr[mBr.length - 12])} e ${nomeMesLongo(ultimo)}, o Brasil registrou `),
      el('b', { text: f0(a) }),
      document.createTextNode(' mortes violentas intencionais (homicídios, feminicídios, latrocínios, mortes causadas por policiais e outras), '),
      el('b', { text: `${f1(Math.abs(v))}%` }),
      document.createTextNode(`${v < 0 ? ' a menos' : ' a mais'} que nos 12 meses anteriores: cerca de ${f1(a / pop * 1e5)} por 100 mil habitantes.`));

    const CARTOES = [
      ['mvi', 'Mortes violentas intencionais'], ['morte_intervencao', 'Mortes causadas por policiais e outros agentes do Estado'],
      ['latrocinio', 'Latrocínios'], ['estupro', 'Estupros'], ['roubo_veiculo', 'Roubos de veículo'], ['furto_veiculo', 'Furtos de veículo'],
    ];
    const NEUTROS = [['armas', 'Armas de fogo apreendidas', 'armas'], ['mandados', 'Mandados de prisão cumpridos', 'mandados']];
    const no = $('#pn-grafico');
    const desenhar = () => {
      const lugar = selLugar.value, k = sel.value;
      const nome = nomeUf(E, lugar);
      // Cartões: cada um até o último mês com dado
      $('#pn-cartoes').replaceChildren(...CARTOES.filter(([c]) => IUF[c]).map(([c, t]) => {
        const r = ateUltimo(M.meses, serie(lugar, c));
        return cartao12(t, r.s, r.meses);
      }), ...NEUTROS.filter(([c]) => IUF[c]).map(([c, t, u]) => {
        const r = ateUltimo(M.meses, serie(lugar, c));
        return cartao12(t, r.s, r.meses, { neutro: true, unidade: u });
      }));
      const { meses, s } = ateUltimo(M.meses, serie(lugar, k));
      $('#pn-titulo').textContent = `${IUF[k].nome} por mês: ${nome}`;
      if (!meses.length) {
        // Indicador que o lugar não informou em nenhum mês (ou, no Brasil, que algum estado nunca informou)
        no.replaceChildren(el('p', { class: 'sub', text: 'Sem dados para esta escolha.' }));
        $('#pn-leitura').textContent = lugar === 'BR'
          ? `O Brasil não tem o total de ${IUF[k].nome.toLowerCase()}: nem todos os estados informam esse dado ao Sinesp.`
          : `${nome} não informa ${IUF[k].nome.toLowerCase()} ao Sinesp.`;
        $('#pn-baixar').onclick = null;
        return;
      }
      const pts = meses.map((m, i) => ({ x: parseMes(m), y: s[i], rotulo: nomeMes(m), mes: m }));
      const mov = soma12(s);
      const media = pts.map((p, i) => ({ ...p, y: mov[i] == null ? null : mov[i] / 12 }));
      graficoLinhas(no, [
        { nome: 'No mês', cor: 'var(--apagado)', espessura: 1, pontos: pts },
        { nome: 'Média de 12 meses', cor: 'var(--destaque)', espessura: 2.5, pontos: media },
      ], {
        tipoX: 'tempo', fmtY: f0, fmtDica: (p) => (Number.isInteger(p.y) ? f0(p.y) : f1(p.y)),
        descricao: `${IUF[k].nome} por mês, ${nome}, de ${nomeMes(meses[0])} a ${nomeMes(meses[meses.length - 1])}`,
      });
      const atual = somaUltimos(s, 12, 0), antes = somaUltimos(s, 12, 12);
      const leitura = $('#pn-leitura');
      if (atual == null) leitura.textContent = `${nome} não informou todos os meses recentes de ${IUF[k].nome.toLowerCase()}.`;
      else {
        leitura.replaceChildren(document.createTextNode(`${nome}, ${IUF[k].nome.toLowerCase()}: `), el('b', { text: f0(atual) }),
          document.createTextNode(` ${IUF[k].unidade} nos 12 meses até ${nomeMes(meses[meses.length - 1])}`));
        if (antes) {
          const d = (atual / antes - 1) * 100;
          leitura.append(document.createTextNode(`, ${f1(Math.abs(d))}% ${d < 0 ? 'a menos' : 'a mais'} que nos 12 meses anteriores.`));
        } else leitura.append(document.createTextNode('.'));
      }
      $('#pn-baixar').onclick = () => baixarCSV(`${k}_${lugar}_mensal.csv`, ['mes', IUF[k].nome],
        meses.map((m, i) => [m, s[i] ?? '']));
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

  // Destaques do topo da página do Brasil
  function destaquesBrasil(E) {
    const i = E.anos.length - 1, ano = E.anos[i];
    const taxa = (u, k) => (u.valores[k][i] == null ? null : u.valores[k][i] / u.populacao[i] * 1e5);
    const com = E.ufs.filter((u) => taxa(u, 'mvi') != null).sort((p, q) => taxa(q, 'mvi') - taxa(p, 'mvi'));
    const br = taxa(E.brasil, 'mvi');
    const itens = [];
    const link = (texto, href) => el('a', { href, text: texto });
    if (com.length) {
      const [maior, menor] = [com[0], com[com.length - 1]];
      itens.push(el('li', { class: 'destaque-item' }, el('p', { class: 'destaque-num', text: `${f1(br)} por 100 mil` }),
        el('p', { text: `Mortes violentas no Brasil em ${ano}. Maior taxa: ${maior.nome} (${f1(taxa(maior, 'mvi'))}); menor: ${menor.nome} (${f1(taxa(menor, 'mvi'))}).` }),
        link('Comparar os estados', `#estados`)));
    }
    const mi = E.brasil.valores.morte_intervencao[i], mv = E.brasil.valores.mvi[i];
    if (mi != null && mv) {
      itens.push(el('li', { class: 'destaque-item' }, el('p', { class: 'destaque-num', text: `${f0(mi)} mortes` }),
        el('p', { text: `causadas por policiais e outros agentes do Estado em ${ano}: ${f0(mi / mv * 100)}% das mortes violentas do país.` }),
        link('Ver por estado', '#estados?ind=morte_intervencao')));
    }
    const mu = E.brasil.valores.mvi_mulheres[i];
    if (mu != null) {
      itens.push(el('li', { class: 'destaque-item' }, el('p', { class: 'destaque-num', text: `${f0(mu)} mulheres` }),
        el('p', { text: `vítimas de mortes violentas em ${ano}, ${f1(mu / E.brasil.mulheres[i] * 1e5)} por 100 mil mulheres.` }),
        link('Ver por estado', '#estados?ind=mvi_mulheres')));
    }
    // Links para um indicador da comparação: trocam o menu em vez de recarregar a página
    for (const a of itens.map((li) => li.querySelector('a'))) {
      a.addEventListener('click', (ev) => {
        const q = new URLSearchParams(a.getAttribute('href').split('?')[1] || '');
        ev.preventDefault();
        const s = $('#es-indicador');
        if (q.get('ind') && s.value !== q.get('ind')) { s.value = q.get('ind'); s.dispatchEvent(new Event('change')); }
        $('#estados').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
    }
    const ul = $('#destaques');
    ul.replaceChildren(...itens);
    ul.hidden = !itens.length;
  }

  // ---------- municípios ----------
  const DESCRICOES_MUN = {
    mortes_violentas: 'Homicídio doloso, feminicídio, latrocínio e lesão corporal seguida de morte. Sem as mortes causadas por policiais e outros agentes do Estado, que o Sinesp só publica por estado. Conta vítimas.',
    homicidio: 'Homicídio doloso e feminicídio somados. Conta vítimas.',
    latrocinio: 'Roubo seguido da morte da vítima. Conta vítimas.',
    tentativa_homicidio: 'Tentativas de assassinato em que a vítima sobreviveu. Conta vítimas.',
    transito: 'Mortes no trânsito e em decorrência dele, exceto homicídio doloso. Conta vítimas.',
    mortes_esclarecer: 'Mortes registradas sem indício de crime e sem causa definida. Muitas delas podem esconder homicídios. Conta vítimas.',
    mandados: 'Mandados de prisão cumpridos pelas polícias estaduais. Mede o trabalho da polícia, não a quantidade de crime. Conta mandados.',
  };

  function municipios(E) {
    const cache = {};
    const carregar = (arq) => cache[arq] || (cache[arq] = fetch(`dados/municipios/${arq}.json`).then((r) => {
      if (!r.ok) throw new Error(`municipios/${arq}.json: ${r.status}`);
      return r.json();
    }));
    const selUf = $('#mu-uf'), sel = $('#mu-indicador'), selAno = $('#mu-ano'), selMin = $('#mu-minimo');
    selUf.replaceChildren(new Option('Todo o Brasil (100 mil habitantes ou mais)', 'BR'), ...E.ufs.map((u) => new Option(u.nome, u.sigla)));
    const estado = { uf: 'BR', ind: 'mortes_violentas', ano: null, min: 20000, mun: null };
    // Link compartilhável: #municipios?uf=SP&ind=homicidio&ano=2025&min=20000&mun=3550308
    let veioDoLink = false;
    if (location.hash.startsWith('#municipios?')) {
      const q = new URLSearchParams(location.hash.slice('#municipios?'.length));
      if (q.get('uf') === 'BR' || E.ufs.some((u) => u.sigla === q.get('uf'))) estado.uf = q.get('uf');
      if (DESCRICOES_MUN[q.get('ind')]) estado.ind = q.get('ind');
      if (q.get('ano')) estado.ano = +q.get('ano');
      if (['0', '20000', '100000'].includes(q.get('min'))) estado.min = +q.get('min');
      if (q.get('mun')) estado.mun = q.get('mun');
      veioDoLink = true;
    }
    selUf.value = estado.uf;
    selMin.value = String(estado.min);
    const endereco = () => {
      const q = new URLSearchParams({ uf: estado.uf, ind: estado.ind, ano: String(estado.ano), min: String(estado.min), ...(estado.mun ? { mun: estado.mun } : {}) });
      return `${location.origin}${location.pathname}#municipios?${q.toString()}`;
    };
    let mexeu = veioDoLink;
    const guardar = () => { if (mexeu) history.replaceState(null, '', endereco()); };
    $('#mu-copiar').addEventListener('click', () => {
      navigator.clipboard.writeText(endereco()).then(() => { $('#mu-copiado').textContent = 'Link copiado.'; },
        () => { $('#mu-copiado').textContent = endereco(); });
      setTimeout(() => { $('#mu-copiado').textContent = ''; }, 4000);
    });

    let D = null; // dados do estado escolhido (ou dos municípios grandes)
    const taxa = (m, k, i) => (m.valores[k][i] == null || !m.populacao[i] ? null : m.valores[k][i] / m.populacao[i] * 1e5);
    // Taxa do Brasil para o indicador municipal, a partir da comparação entre estados
    const brasilTaxa = (k, ano) => {
      const i = E.anos.indexOf(ano);
      if (i < 0) return null;
      const v = E.brasil.valores;
      // Mortes violentas sem as por intervenção: soma dos estados. Onde a morte por intervenção não foi
      // informada, as mortes violentas do estado já vêm sem ela (somam zero), e entram inteiras.
      const n = k === 'mortes_violentas'
        ? (E.ufs.some((u) => u.valores.mvi[i] == null) ? null : d3.sum(E.ufs, (u) => u.valores.mvi[i] - (u.valores.morte_intervencao[i] ?? 0)))
        : (v[k] ? v[k][i] : null);
      return n == null ? null : n / E.brasil.populacao[i] * 1e5;
    };

    const desenhar = () => {
      const k = estado.ind, IM = D.indicadores, anos = D.anos;
      const i = anos.indexOf(estado.ano);
      const fmt = (v) => (v < 10 ? f2(v) : f1(v));
      const lugar = estado.uf === 'BR' ? 'do Brasil' : `do estado (${nomeUf(E, estado.uf)})`;
      // No Brasil todo, só os municípios grandes vêm no arquivo
      const minimo = Math.max(estado.min, D.minimo || 0);
      const lista = D.municipios.map((m) => ({ m, n: m.valores[k][i], t: taxa(m, k, i), pop: m.populacao[i] }))
        .filter((l) => l.pop != null && l.pop >= minimo);
      const com = lista.filter((l) => l.t != null).sort((p, q) => q.t - p.t || q.n - p.n);
      com.forEach((l, j) => { l.pos = com.filter((o) => o.t > l.t).length + 1; });
      const ref = estado.uf === 'BR' ? brasilTaxa(k, estado.ano)
        : (D.estado.valores[k][i] == null ? null : D.estado.valores[k][i] / D.estado.populacao[i] * 1e5);
      const nomeRef = estado.uf === 'BR' ? 'Brasil' : nomeUf(E, estado.uf);
      const filtro = minimo ? ` com ${minimo >= 1000 ? `${f0(minimo / 1000)} mil` : f0(minimo)} habitantes ou mais` : '';

      // Leitura
      const leitura = $('#mu-leitura');
      if (com.length && !com[0].t) leitura.textContent = `${IM[k].nome} em ${estado.ano}, ${nomeUf(E, estado.uf)}: nenhum dos ${f0(com.length)} municípios${filtro} registrou caso.`;
      else if (!com.length) leitura.textContent = `${nomeUf(E, estado.uf)} não tem ${IM[k].nome.toLowerCase()} por município em ${estado.ano}: o estado não informou esse dado completo ao Sinesp ou deixou muitos casos sem município.`;
      else {
        const zero = com.filter((l) => l.n === 0).length;
        leitura.replaceChildren(document.createTextNode(`${IM[k].nome} em ${estado.ano}, ${nomeUf(E, estado.uf)}: entre os ${f0(com.length)} municípios${filtro}, a maior taxa foi a de `),
          el('b', { text: `${com[0].m.nome}${estado.uf === 'BR' ? ` (${com[0].m.uf})` : ''}` }), document.createTextNode(', com '),
          el('b', { text: `${fmt(com[0].t)} por 100 mil habitantes` }), document.createTextNode(` (${f0(com[0].n)} ${IM[k].unidade}).`),
          document.createTextNode(ref == null ? '' : ` A taxa ${estado.uf === 'BR' ? 'do Brasil' : 'do estado'} foi ${fmt(ref)}.`),
          document.createTextNode(zero ? ` ${f0(zero)} ${zero > 1 ? 'municípios não registraram nenhum caso' : 'município não registrou nenhum caso'}.` : ''));
      }

      // Barras: as 20 maiores taxas (sem os municípios com zero, que a leitura já conta)
      const N = 20;
      const top = com.filter((l) => l.t > 0).slice(0, N);
      const titulo = $('#mu-titulo-barras');
      titulo.textContent = top.length > 1 ? `As ${top.length} maiores taxas por 100 mil habitantes` : '';
      titulo.hidden = top.length <= 1;
      const box = $('#mu-barras');
      box.replaceChildren();
      const max = d3.max([...top.map((l) => l.t), ref || 0]) || 1;
      const posRef = ref == null ? null : `calc((100% - 5.5rem) * ${ref / max})`;
      if (posRef && top.length) {
        const rotulo = el('span', { class: 'ref-rotulo', text: `${nomeRef}: ${fmt(ref)}` });
        rotulo.style.left = posRef;
        if (ref / max > 0.6) rotulo.classList.add('a-esquerda');
        box.append(el('div', { class: 'nome' }), el('div', { class: 'trilho ref-topo' }, rotulo));
      }
      for (const l of top) {
        const nome = el('div', { class: 'nome', title: estado.uf === 'BR' ? `${l.m.nome} (${l.m.uf})` : l.m.nome },
          el('span', { class: 'pos', text: `${l.pos}º` }), el('span', { class: 'nome-texto', text: l.m.nome }),
          ...(estado.uf === 'BR' ? [el('span', { class: 'nome-uf', text: `(${l.m.uf})` })] : []));
        const barra = el('div', { class: 'barra' });
        barra.style.width = `calc((100% - 5.5rem) * ${l.t / max})`;
        const trilho = el('div', { class: 'trilho' }, barra, el('span', { class: 'valor' }, el('b', { text: fmt(l.t) })));
        if (posRef) { const r = el('span', { class: 'ref-linha' }); r.style.left = posRef; trilho.append(r); }
        const dica = (ev) => mostrarDica(ev, `${l.m.nome}${l.m.uf ? ` (${l.m.uf})` : ''}`, [
          { texto: `${fmt(l.t)} por 100 mil habitantes` }, { texto: `${f0(l.n)} ${IM[k].unidade} em ${estado.ano}` },
          { texto: `${f0(l.pop)} habitantes` }]);
        for (const c of [nome, trilho]) { c.addEventListener('pointermove', dica); c.addEventListener('pointerleave', esconderDica); }
        box.append(nome, trilho);
      }
      box.setAttribute('role', 'list');
      box.setAttribute('aria-label', `${IM[k].nome} por 100 mil habitantes em ${estado.ano}, os ${top.length} municípios ${lugar}${filtro} com as maiores taxas` +
        (ref == null ? '' : `. A linha tracejada marca a taxa ${estado.uf === 'BR' ? 'do Brasil' : 'do estado'}, ${fmt(ref)}`));
      for (const c of box.children) c.setAttribute('role', 'listitem');

      const aviso = $('#mu-aviso');
      const pequenos = top.filter((l) => l.pop < 20000).length;
      aviso.textContent = pequenos ? `${pequenos} dos municípios acima ${pequenos > 1 ? 'têm' : 'tem'} menos de 20 mil habitantes: poucos casos mudam muito a taxa.` : '';
      aviso.hidden = !pequenos;

      // Tabela com todos
      $('#mu-resumo-tabela').textContent = `Ver os ${f0(lista.length)} municípios em tabela`;
      const cols = ['Posição', 'Município', ...(estado.uf === 'BR' ? ['UF'] : []), 'População', `${IM[k].nome} em ${estado.ano}`, 'Por 100 mil habitantes'];
      const linhas = [...com, ...lista.filter((l) => l.t == null)];
      $('#mu-tabela').replaceChildren(
        el('caption', { class: 'so-leitor', text: `${IM[k].nome} nos municípios ${lugar}${filtro}, ${estado.ano}` }),
        el('thead', null, el('tr', null, ...cols.map((c) => el('th', { text: c })))),
        el('tbody', null, ...linhas.map((l) => el('tr', null, el('td', { text: l.pos ? String(l.pos) : '—' }), el('td', { text: l.m.nome }),
          ...(estado.uf === 'BR' ? [el('td', { text: l.m.uf })] : []), el('td', { text: f0(l.pop) }),
          el('td', { text: l.n == null ? '—' : f0(l.n) }), el('td', { text: l.t == null ? '—' : fmt(l.t) })))));
      $('#mu-baixar').onclick = () => baixarCSV(`municipios_${estado.uf}_${k}.csv`,
        ['codigo_ibge', 'municipio', 'uf', 'ano', 'populacao', IM[k].nome, 'por_100_mil'],
        D.municipios.flatMap((m) => anos.map((a, j) => [m.cod, m.nome, m.uf || estado.uf, a, m.populacao[j] ?? '', m.valores[k][j] ?? '', csvNum(taxa(m, k, j), 2)])));
      ficha();
    };

    // Um município ao longo dos anos, ao lado do estado e do Brasil
    const noG = $('#mu-grafico');
    const ficha = () => {
      const k = estado.ind, IM = D.indicadores, anos = D.anos;
      const m = D.municipios.find((x) => x.cod === estado.mun) || null;
      const texto = $('#mu-ficha');
      if (!m) {
        texto.textContent = 'Escolha um município para ver a evolução da taxa ao lado do estado e do Brasil.';
        noG.replaceChildren(); $('#mu-legenda').replaceChildren();
        busca.value = '';
        return;
      }
      $('#mu-busca').value = `${m.nome} (${m.uf || estado.uf})`;
      const ufM = m.uf || estado.uf;
      const series = [{ nome: `${m.nome} (${ufM})`, cor: 'var(--destaque)', espessura: 2.5, marcadores: true,
        pontos: anos.map((a, j) => ({ x: a, y: taxa(m, k, j), rotulo: String(a) })) }];
      const desenharFicha = (dUf) => {
        if (dUf) series.push({ nome: ufM === 'DF' ? 'Distrito Federal (todo)' : `${nomeUf(E, ufM)} (estado)`, cor: 'var(--serie-3)', espessura: 2,
          pontos: anos.map((a, j) => ({ x: a, y: dUf.estado.valores[k][j] == null ? null : dUf.estado.valores[k][j] / dUf.estado.populacao[j] * 1e5, rotulo: String(a) })) });
        series.push({ nome: 'Brasil', cor: 'var(--serie-2)', espessura: 2, pontos: anos.map((a) => ({ x: a, y: brasilTaxa(k, a), rotulo: String(a) })) });
        const fmt = (v) => (v < 10 ? f2(v) : f1(v));
        graficoLinhas(noG, series, { tipoX: 'ano', altura: 300, fmtY: f0, fmtDica: (p) => fmt(p.y),
          descricao: `${IM[k].nome} por 100 mil habitantes em ${m.nome}, ${nomeUf(E, ufM)} e no Brasil, de ${anos[0]} a ${anos[anos.length - 1]}` });
        $('#mu-legenda').replaceChildren(...series.map((s) => {
          const a = el('span', { class: 'amostra-linha' });
          a.style.background = s.cor;
          return el('li', null, a, document.createTextNode(s.nome));
        }));
        const j = anos.indexOf(estado.ano), t = taxa(m, k, j);
        texto.replaceChildren(document.createTextNode(`${m.nome} (${ufM}), ${f0(m.populacao[j])} habitantes em ${estado.ano}: `),
          ...(t == null ? [document.createTextNode(`sem dado de ${IM[k].nome.toLowerCase()} neste ano.`)]
            : [el('b', { text: `${f0(m.valores[k][j])} ${IM[k].unidade}` }), document.createTextNode(', '), el('b', { text: `${fmt(t)} por 100 mil habitantes` }), document.createTextNode('.')]));
      };
      // No Brasil, a linha do estado vem do arquivo do estado do município
      if (estado.uf === 'BR') carregar(ufM).then(desenharFicha, () => desenharFicha(null));
      else desenharFicha(D);
    };
    aoRedimensionar(noG, () => { if (D && estado.mun) ficha(); });

    const busca = $('#mu-busca');

    const abrir = () => carregar(estado.uf === 'BR' ? 'grandes' : estado.uf).then((dados) => {
      D = dados;
      sel.replaceChildren(...Object.entries(D.indicadores).map(([k, v]) => new Option(v.nome, k, k === estado.ind, k === estado.ind)));
      $('#mu-desc').textContent = DESCRICOES_MUN[estado.ind] || '';
      selAno.replaceChildren(...[...D.anos].reverse().map((a) => new Option(String(a), String(a))));
      if (!D.anos.includes(estado.ano)) estado.ano = D.anos[D.anos.length - 1];
      selAno.value = String(estado.ano);
      if (estado.mun && !D.municipios.some((m) => m.cod === estado.mun)) estado.mun = null;
      // Sem escolha, a ficha começa no município mais populoso (em geral, a capital)
      if (!estado.mun) estado.mun = D.municipios.reduce((a, b) => ((b.populacao.at(-1) || 0) > (a.populacao.at(-1) || 0) ? b : a)).cod;
      desenhar();
    }).catch((erro) => { $('#mu-leitura').textContent = 'Não foi possível carregar os municípios.'; console.error(erro); });

    // No Brasil todo, o filtro de população não se aplica (já são só os de 100 mil ou mais)
    const filtroAtivo = () => { selMin.closest('label').hidden = estado.uf === 'BR'; };
    const trocarUf = (uf, mun = null) => {
      estado.uf = uf;
      selUf.value = uf;
      estado.mun = mun;
      filtroAtivo();
      return abrir();
    };
    // Outra seção trocou o estado: segue, sem mudar o endereço da página
    const aplicar = (uf) => { if ((uf || 'BR') !== estado.uf) trocarUf(uf || 'BR'); };
    estadoEscolhido.ouvir(aplicar);
    selUf.addEventListener('change', () => {
      mexeu = true;
      trocarUf(selUf.value).then(guardar);
      estadoEscolhido.mudar(estado.uf === 'BR' ? '' : estado.uf, aplicar);
    });
    filtroAtivo();
    sel.addEventListener('change', () => { estado.ind = sel.value; $('#mu-desc').textContent = DESCRICOES_MUN[estado.ind] || ''; mexeu = true; desenhar(); guardar(); });
    selAno.addEventListener('change', () => { estado.ano = +selAno.value; mexeu = true; desenhar(); guardar(); });
    selMin.addEventListener('change', () => { estado.min = +selMin.value; mexeu = true; desenhar(); guardar(); });

    // Ir a um município de qualquer estado: abre o estado dele (ou fica no Brasil, se ele estiver na lista dos grandes)
    const irPara = (x, ficarNoBrasil) => {
      mexeu = true;
      if (ficarNoBrasil && estado.uf === 'BR' && D && D.municipios.some((m) => m.cod === x.cod)) {
        estado.mun = x.cod;
        ficha();
        guardar();
        return Promise.resolve();
      }
      const p = trocarUf(x.uf, x.cod).then(guardar);
      estadoEscolhido.mudar(x.uf, aplicar);
      return p;
    };
    buscaMunicipio(busca, (x) => irPara(x, true));
    // Busca do topo da página: leva ao gráfico do município
    const buscaTopo = $('#busca-cidade');
    if (buscaTopo) {
      buscaMunicipio(buscaTopo, (x) => irPara(x, false).then(() => {
        const alvo = $('#mu-ficha-painel');
        alvo.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
        $('#mu-ficha').focus({ preventScroll: true });
      }));
    }
    abrir().then(() => { if (veioDoLink) setTimeout(() => $('#municipios').scrollIntoView(), 50); });
  }


  // ---------- início ----------
  const pegar = (u) => fetch(u).then((r) => {
    if (!r.ok) throw new Error(`${u}: ${r.status}`);
    return r.json();
  });
  // Cada parte roda separada: um erro numa delas não apaga as outras
  const rodar = (partes, ...args) => {
    for (const [nome, parte] of partes) {
      try { parte(...args); } catch (erro) { console.error(`Erro ao montar ${nome}:`, erro); }
    }
  };

  if (document.body.dataset.pagina === 'rj') iniciarRJ();
  else iniciarBrasil();

  function iniciarBrasil() {
    Promise.all([pegar('dados/estados.json'), pegar('dados/estados_mensal.json')]).then(([E, M]) => {
      rodar([['panorama', (e) => panorama(e, M)], ['estados', estados], ['destaques', destaquesBrasil],
        ['municípios', municipios], ['gasto dos estados', gastoEstados]], E);
      const ultimoGasto = E.anos.filter((a, i) => E.ufs.some((u) => u.gasto.total[i] != null)).pop();
      $('#atualizado').textContent = `Dados de crimes até ${nomeMesLongo(M.meses[M.meses.length - 1])}. Gasto até ${ultimoGasto}.`;
    }).catch((erro) => {
      $('#lede').textContent = 'Não foi possível carregar os dados. Tente recarregar a página.';
      console.error(erro);
    });
  }

  function iniciarRJ() {
    Promise.all(['dados/areas.json', 'dados/estado_mensal.json', 'dados/gasto.json', 'dados/mapa.json'].map(pegar))
      .then(([areas, estadoMensal, gastoDados, mapa]) => {
        AREAS = areas; ESTADO = estadoMensal; GASTO = gastoDados; IND = areas.indicadores; MAPA = mapa; INICIO = areas.inicio || {};
        const revisar = ESTADO.meses_sem_errata || [];
        if (revisar.length) {
          // "outubro e novembro de 2026" quando os meses são do mesmo ano
          const mesmoAno = new Set(revisar.map((m) => m.slice(0, 4))).size === 1;
          const nomes = revisar.map((m, i) => (mesmoAno && i < revisar.length - 1 ? MESES_LONGOS[+m.slice(5) - 1] : nomeMesLongo(m)));
          $('#revisao').textContent = `Os números de ${listaE(nomes)} ainda podem ser revistos pelo ISP.`;
        }
        rodar([['visão geral', visaoGeral], ['consulta', consulta], ['ranking', ranking], ['gasto', gasto]]);
        const m = ESTADO.meses[ESTADO.meses.length - 1];
        $('#atualizado').textContent = `Dados de crimes até ${nomeMesLongo(m)}. Gasto até ${GASTO.anos[GASTO.anos.length - 1].ano}.`;
        // O RJ entre os estados (destaques do topo) vem à parte
        pegar('dados/estados.json').then((E) => rodar([['destaques', destaques]], E)).catch((erro) => console.error(erro));
        // A ação policial vem num arquivo à parte, carregado depois, para não atrasar o resto
        pegar('dados/acoes.json').then(acaoPolicial)
          .catch((erro) => { $('#ap-cartoes').replaceChildren(el('p', { class: 'sub', text: 'Não foi possível carregar a ação policial.' })); console.error(erro); });
      }).catch((erro) => {
        $('#lede').textContent = 'Não foi possível carregar os dados. Tente recarregar a página.';
        console.error(erro);
      });
  }
})();
