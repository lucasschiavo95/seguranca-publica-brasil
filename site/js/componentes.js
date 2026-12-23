/* Peças de página usadas pelas duas páginas: elementos, dica, gráficos, cartões, tabelas, CSV e links. */
import { f0, f1, nomeMes, parseMes, semVariacao, soma12, variacao12, fVar, totaisAnuais } from './util.js';

export const $ = (sel) => document.querySelector(sel);
export const texto = (t) => document.createTextNode(t);

// el('p', {class: 'x', text: 'oi', onclick: fn}, filho1, filho2)
export function el(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const f of filhos) if (f != null) e.append(typeof f === 'string' ? texto(f) : f);
  return e;
}

// Nomes longos encurtados só dentro das listas de escolha, para caberem no celular
// (o nome completo continua nos títulos, nas leituras e nas descrições)
const NOMES_CURTOS = {
  'Morte por intervenção de agente do Estado': 'Mortes por agentes do Estado',
  'Estupro (inclui estupro de vulnerável)': 'Estupro e estupro de vulnerável',
  'Mortes violentas (sem as causadas por policiais)': 'Mortes violentas (exceto por policiais)',
  'Mandados de busca e apreensão de adolescentes cumpridos': 'Busca e apreensão de adolescentes',
  'Policiais mortos em serviço (militares e civis)': 'Policiais mortos (militares e civis)',
  'Todo o Brasil (100 mil habitantes ou mais)': 'Grandes cidades',
};
// Opções de um <select>: [[valor, rótulo], ...], com uma escolhida
export function opcao(t, v, escolhido = false) {
  const o = new Option(NOMES_CURTOS[t] ?? t, v, escolhido, escolhido);
  if (NOMES_CURTOS[t]) o.title = t;
  return o;
}
export function opcoes(select, pares, escolhido) {
  select.replaceChildren(...pares.map(([v, t]) => opcao(t, v, v === escolhido)));
}

// Rola até um elemento, sem animação para quem pediu menos movimento
export function rolarAte(no, opc = {}) {
  no.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', ...opc });
}

// Os dados que chegam empurram a página, e nem todo navegador segura a posição sozinho. Até o visitante
// mexer na página, mantém no lugar a seção de um link direto (#gasto, #estados?uf=SP…) ou, para quem
// recarrega ou volta de outra página, o ponto em que ele estava
export function segurarPosicao() {
  const chave = () => `posicao:${location.pathname}${location.hash}`;
  const lembrar = (fn) => { try { return fn(sessionStorage); } catch { return null; } }; // o navegador pode bloquear
  let ir = null, posto = null; // posto: onde a página foi deixada, e a altura dela então
  const mirarSecao = () => {
    const [id, params] = location.hash.slice(1).split('?');
    const alvo = new URLSearchParams(params).get('ver') === 'ficha' ? $('#mu-ficha-painel') : document.getElementById(id);
    ir = alvo && (() => alvo.scrollIntoView({ behavior: 'instant' }));
    posto = null;
  };
  const segurar = () => {
    if (!ir) return;
    ir();
    posto = { y: scrollY, altura: document.body.scrollHeight };
  };
  const soltar = () => { ir = null; history.scrollRestoration = 'auto'; };
  const volta = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type);
  const antes = volta ? lembrar((s) => s.getItem(chave())) : null;
  if (antes == null) mirarSecao();
  else {
    history.scrollRestoration = 'manual';
    ir = () => scrollTo({ top: +antes, behavior: 'instant' });
  }
  segurar();
  for (const t of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'click', 'change']) addEventListener(t, soltar, { capture: true, passive: true });
  // Barra de rolagem, busca do navegador e leitor de tela rolam sem os eventos acima. Se a altura da página
  // não mudou, quem rolou foi o visitante, e não os dados chegando
  addEventListener('scroll', () => {
    if (ir && posto && Math.abs(scrollY - posto.y) > 2 && document.body.scrollHeight === posto.altura) soltar();
  }, { passive: true });
  // Menu usado antes de tudo carregar
  addEventListener('hashchange', () => { if (performance.now() < 30000) mirarSecao(); });
  addEventListener('pagehide', () => { lembrar((s) => s.setItem(chave(), Math.round(scrollY))); soltar(); });
  new ResizeObserver(segurar).observe(document.body);
}

// Leitores de tela ouvem o valor que o teclado escolheu num gráfico
let anuncioPendente;
export function anunciar(t) {
  clearTimeout(anuncioPendente);
  anuncioPendente = setTimeout(() => { $('#anuncio').textContent = t; }, 150);
}

// Dica que segue o ponteiro: título e linhas, cada uma com uma cor opcional
let rolagemDaDica = 0;
export function mostrarDica(ev, titulo, itens) {
  const dica = $('#dica');
  dica.replaceChildren(el('strong', { text: titulo }));
  for (const it of itens) {
    const linha = el('div', { class: 'item' });
    if (it.cor) { const c = el('span', { class: 'cor' }); c.style.background = it.cor; linha.append(c); }
    linha.append(texto(it.texto));
    dica.append(linha);
  }
  dica.hidden = false;
  rolagemDaDica = window.scrollY;
  const w = dica.offsetWidth, h = dica.offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > window.innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > window.innerHeight - 8) y = ev.clientY - h - 14;
  dica.style.left = Math.max(8, x) + 'px';
  dica.style.top = Math.max(8, y) + 'px';
}
// No toque, o navegador manda "pointerleave" logo depois de soltar o dedo: a dica só some
// num toque fora do gráfico ou ao rolar a página
export const esconderDica = (ev) => { if (ev?.pointerType !== 'touch') $('#dica').hidden = true; };
const fecharDica = () => { $('#dica').hidden = true; };
document.addEventListener('pointerdown', (ev) => {
  if (ev.pointerType === 'touch' && !ev.target.closest('svg, .barras, .com-dica')) fecharDica();
});
// Rolar a página tira a dica do lugar: ela some quando a rolagem passa de 40 px
window.addEventListener('scroll', () => { if (Math.abs(window.scrollY - rolagemDaDica) > 40) fecharDica(); }, { passive: true });
// Liga a dica a um ou mais elementos (no mouse, ao passar por cima; no toque, ao tocar)
export function comDica(nos, fn) {
  for (const n of nos) {
    n.addEventListener('pointermove', fn); n.addEventListener('pointerdown', fn);
    n.addEventListener('pointerleave', esconderDica);
  }
}

// Eixo vertical como grade: sem a linha do eixo, com linhas finas e contínuas (a cor vem do CSS)
export const gradeY = (g) => g.select('.domain').remove();

export function larguraTextos(svg, textos, classe = 'rotulo') {
  const t = svg.append('text').attr('class', classe);
  let w = 0;
  for (const s of textos) { t.text(s); w = Math.max(w, t.node().getComputedTextLength()); }
  t.remove();
  return w;
}

// Redesenha quando a largura do contêiner muda
export function aoRedimensionar(no, fn) {
  let largura = 0;
  new ResizeObserver(() => {
    if (Math.abs(no.clientWidth - largura) > 4) { largura = no.clientWidth; fn(); }
  }).observe(no);
}

// ---------- CSV ----------
export function baixarCSV(nome, cabecalho, linhas) {
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const conteudo = '\ufeff' + [cabecalho, ...linhas].map((l) => l.map(esc).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/csv;charset=utf-8' }));
  const a = el('a', { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Números no CSV com vírgula decimal, como o Excel em português espera
export const csvNum = (v, casas) => (v == null || Number.isNaN(v) ? '' : v.toFixed(casas).replace('.', ','));

// ---------- links compartilháveis ----------
// Parâmetros de um link como #estados?uf=SP&ind=mvi (null se o endereço não for dessa seção)
export function lerLink(secao) {
  const prefixo = `#${secao}?`;
  return location.hash.startsWith(prefixo) ? new URLSearchParams(location.hash.slice(prefixo.length)) : null;
}
export const montarLink = (secao, params) => `${location.origin}${location.pathname}#${secao}?${new URLSearchParams(params).toString()}`;
// Troca o endereço da página sem criar um item no histórico
export const guardarLink = (url) => history.replaceState(null, '', url.replace(location.origin, ''));
// Antes de saltar para outra parte da página: o botão "voltar" do navegador traz de volta ao ponto de
// onde a pessoa saiu, em vez de tirá-la do site. Devolve uma função que diz se ela ainda não voltou
let voltas = 0;
export function marcarVolta() {
  const antes = voltas;
  history.replaceState({ y: scrollY }, '');
  history.pushState(null, '', location.href);
  return () => voltas === antes;
}
addEventListener('popstate', (ev) => {
  voltas += 1;
  if (ev.state?.y == null) return;
  // Sem isto, a rolagem animada que ainda estivesse em curso continuaria descendo. O Chrome ainda aplica
  // um resto dela depois deste evento, por isso a posição é reposta também nos quadros seguintes
  let quadros = 3;
  const repor = () => {
    scrollTo({ top: ev.state.y, behavior: 'instant' });
    if (quadros-- > 0) requestAnimationFrame(repor);
  };
  repor();
});
// Botão "Copiar link": copia, ou mostra o link para copiar à mão se o navegador não deixar
export function ligarCopiar(botao, saida, link) {
  botao.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link()); saida.textContent = 'Link copiado.'; }
    catch { saida.textContent = link(); }
    setTimeout(() => { saida.textContent = ''; }, 4000);
  });
}

/* Gráfico de linhas.
   series: [{nome, cor, pontos: [{x, y, rotulo}], rotuloFinal?}], x: Date (tempo) ou número (ano).
   Com rotuloFinal, o nome da série vai escrito na ponta da linha (quando há espaço), para a
   identidade não depender só da cor. O gráfico recebe foco pelo teclado: as setas percorrem
   os valores, e um leitor de tela ouve cada um. */
export function graficoLinhas(no, series, opc) {
  const W = Math.max(200, no.clientWidth);
  const H = alturaGrafico(opc.altura || 360);
  const mt = 14, mb = 30;
  no.replaceChildren();
  const todos = series.flatMap((s) => s.pontos.filter((p) => p.y != null));
  if (!todos.length) { no.append(el('p', { class: 'sub', text: 'Sem dados para esta escolha.' })); return; }
  const svg = d3.select(no).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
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

  // Trecho a ler com cuidado (opc.faixa: {de, ate, texto}), sombreado atrás das linhas
  if (opc.faixa) {
    const x1 = x(opc.faixa.de), x2 = x(opc.faixa.ate);
    svg.append('rect').attr('class', 'faixa').attr('x', x1).attr('y', mt).attr('width', Math.max(3, x2 - x1)).attr('height', H - mt - mb);
    svg.append('text').attr('class', 'rotulo').attr('x', x2).attr('y', H - mb - 8).attr('text-anchor', 'end').text(opc.faixa.texto);
  }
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
    svg.append('rect').attr('x', W - mr + 8).attr('y', f.y - 1.5).attr('width', 10).attr('height', 3).attr('rx', 1.5).style('fill', f.s.cor);
    svg.append('text').attr('class', 'rotulo-serie').attr('x', W - mr + 22).attr('y', f.y).attr('dy', '0.35em')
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
  const esconder = (ev) => { if (ev?.pointerType === 'touch') return; foco.style('display', 'none'); fecharDica(); };
  svg.append('rect').attr('x', ml).attr('y', mt).attr('width', W - ml - mr).attr('height', H - mt - mb)
    .attr('fill', 'transparent')
    .on('pointermove pointerdown', (ev) => {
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

// Série mensal: o valor de cada mês, fino, e a média dos últimos 12 meses, grossa
// incompletos: meses seguidos em que a fonte só tem parte dos registros (ficam sombreados)
export function graficoMensal(no, meses, serie, { descricao, unidade = '', incompletos = [] }) {
  const pts = meses.map((m, i) => ({ x: parseMes(m), y: serie[i], rotulo: nomeMes(m) }));
  const mov = soma12(serie);
  const media = pts.map((p, i) => ({ ...p, y: mov[i] == null ? null : mov[i] / 12 }));
  graficoLinhas(no, [
    { nome: 'No mês', cor: 'var(--apagado)', espessura: 1, pontos: pts },
    { nome: 'Média de 12 meses', cor: 'var(--destaque)', espessura: 2.5, pontos: media },
  ], {
    faixa: incompletos.length ? { de: parseMes(incompletos[0]), ate: parseMes(incompletos[incompletos.length - 1]), texto: 'registros incompletos' } : null,
    tipoX: 'tempo', fmtY: f0, fmtDica: (p) => `${Number.isInteger(p.y) ? f0(p.y) : f1(p.y)}${unidade ? ` ${unidade}` : ''}`, descricao,
  });
}

// Legenda das linhas de um gráfico (em telas estreitas os nomes não cabem na ponta)
export function legendaLinhas(ul, series) {
  ul.replaceChildren(...series.map((s) => {
    const a = el('span', { class: 'amostra-linha' });
    a.style.background = s.cor;
    return el('li', null, a, s.nome);
  }));
}

// Minigráfico de um cartão (só a forma da linha, sem eixos)
export function minigrafico(valores) {
  const W = 200, H = 34;
  const v = valores.filter((d) => d != null);
  const x = d3.scaleLinear().domain([0, v.length - 1]).range([2, W - 4]);
  const y = d3.scaleLinear().domain([0, d3.max(v)]).range([H - 2, 2]);
  const svg = d3.create('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('preserveAspectRatio', 'none').attr('aria-hidden', 'true');
  svg.append('path').datum(v).attr('fill', 'none').style('stroke', 'var(--destaque)').attr('stroke-width', 2)
    .attr('vector-effect', 'non-scaling-stroke').attr('d', d3.line().x((_, i) => x(i)).y((d) => y(d)));
  return svg.node();
}

// Menu "Período": os últimos 12 meses ou um ano inteiro. A frase ao lado diz o que está sendo comparado.
// inicial: o ano que veio num link; um ano que não existe vale como os últimos 12 meses
export function menuPeriodo(select, frase, meses, anos, desenhar, inicial = '') {
  opcoes(select, [['', 'Últimos 12 meses'], ...anos.map((a) => [a, a])], anos.map(String).includes(inicial) ? inicial : '');
  const comparar = () => {
    const a = select.value;
    frase.textContent = !a ? 'Últimos 12 meses comparados com os 12 anteriores.'
      : meses.includes(`${a - 1}-01`) ? `Ano de ${a} comparado com ${a - 1}.` : `Ano de ${a}, o primeiro da série.`;
  };
  comparar();
  select.addEventListener('change', () => {
    comparar();
    anunciar(frase.textContent);
    desenhar();
  });
}

// Com um ano escolhido no menu, o texto do gráfico diz também o total desse ano
export function fraseDoAno(leitura, ano, total, unidade) {
  if (ano && total != null) leitura.append(` Em ${ano}, foram `, el('b', { text: f0(total) }), ` ${unidade}.`);
}

/* Cartão com a soma dos últimos 12 meses, a variação sobre os 12 anteriores e um minigráfico
   da soma móvel nos últimos 7 anos. neutro: atividade policial, sem cor de bom ou ruim.
   ate: último mês com dado, quando a série para antes das outras.
   incompleto: há meses com registros incompletos nos 24 meses, e a variação seria falsa.
   ano: em vez dos últimos 12 meses, o ano inteiro e a variação sobre o ano anterior.
   motivo: por que falta o número, quando falta.
   marca: asterisco no número, explicado numa nota junto dos cartões; a variação fica sem cor. */
export function cartao12(titulo, s, meses, opc = {}) {
  if (opc.ano) {
    const fim = meses.indexOf(`${opc.ano}-12`) + 1;
    s = s.slice(0, fim);
    meses = meses.slice(0, fim);
  }
  const r = variacao12(s), a = r.atual;
  const [b, v] = opc.incompleto ? [null, null] : [r.antes, r.v];
  const igual = semVariacao(v);
  const cai = v != null && !igual && v < 0, sobe = v != null && !igual && v > 0;
  const i0 = Math.max(0, meses.length - 7 * 12);
  const mov = soma12(s).slice(i0);
  const iMov = mov.findIndex((x) => x != null);
  // Sem número, ou no primeiro ano da série, não há caminho para mostrar
  const semCaminho = a == null || iMov === mov.length - 1;
  const falta = a == null ? `sem dado${opc.motivo ? `: ${opc.motivo}` : ''}`
    : opc.incompleto ? 'sem comparação: registros incompletos'
      : opc.ano && meses.length > 12 && b == null ? `sem comparação: ${opc.ano - 1} não tem dado` : 'sem comparação';
  const classe = v == null ? '' : opc.neutro || opc.marca ? 'neutro' : cai ? 'bom' : sobe ? 'ruim' : '';
  return el('div', { class: 'cartao' },
    el('h3', { text: titulo }),
    el('p', { class: 'numero' }, a == null ? '—' : f0(a) + (opc.marca ? '*' : ''), opc.unidade ? ' ' : null, opc.unidade ? el('span', { class: 'unidade', text: opc.unidade }) : null),
    el('p', { class: 'variacao' },
      el('span', { class: classe },
        el('span', { class: 'seta', 'aria-hidden': 'true', text: cai ? '▼ ' : sobe ? '▲ ' : '' }),
        v == null ? falta : cai || sobe ? `${cai ? 'queda' : 'alta'} de ${f1(Math.abs(v))}%` : 'sem variação'),
      a == null || b == null ? '' : ` sobre ${opc.ano ? opc.ano - 1 : 'os 12 meses anteriores'} (${f0(b)})`),
    semCaminho ? null : minigrafico(mov.slice(iMov)),
    el('p', { class: 'tendencia', text: semCaminho ? '' : `Soma de 12 meses: ${f0(mov[iMov])} em ${nomeMes(meses[i0 + iMov])}, ${f0(a)} ${opc.ano ? `em ${nomeMes(`${opc.ano}-12`)}` : opc.ate ? `até ${nomeMes(opc.ate)}` : 'agora'}` }));
}

/* ---------- página curta ----------
   Listas longas mostram só o começo, com um botão para ver o resto, e as explicações compridas
   ficam em <details class="recolhe">. No celular (até 560px, o mesmo corte do CSS), os gráficos
   também são mais baixos. */
const CELULAR = matchMedia('(max-width: 560px)');
// Altura de um gráfico: um quinto menor no celular
export const alturaGrafico = (h) => (CELULAR.matches ? Math.round(h * 0.8) : h);

// Esconde os itens extras de uma lista; chamar de novo quando a lista é refeita
// soCelular: em telas maiores, a lista aparece inteira e sem botão
export function verMais(no, extras, textoMais, soCelular = false) {
  no.classList.toggle('so-celular', soCelular);
  for (const n of extras) n.classList.add('extra');
  let b = no.nextElementSibling;
  if (!b?.classList.contains('ver-mais')) {
    b = el('button', { type: 'button', class: 'ver-mais', 'aria-controls': no.id });
    b.addEventListener('click', () => {
      const cortado = no.classList.toggle('cortado');
      rotular();
      // Ao fechar, a lista encolhe para cima: volta ao começo dela
      if (cortado) rolarAte(no, { block: 'nearest' });
    });
    no.classList.add('cortado');
    no.after(b);
  }
  const rotular = () => {
    const cortado = no.classList.contains('cortado');
    b.textContent = cortado ? b.dataset.mais : 'Mostrar menos';
    b.setAttribute('aria-expanded', String(!cortado));
  };
  b.dataset.mais = textoMais;
  b.hidden = !extras.length;
  rotular();
}

// As explicações fechadas aparecem na impressão
export function prepararRecolhidos() {
  addEventListener('beforeprint', () => { for (const d of document.querySelectorAll('.recolhe')) d.open = true; });
}

// Tabela simples: cabeçalho e linhas de textos
export function tabela(t, cabecalho, linhas, legenda) {
  t.replaceChildren(...(legenda ? [legenda] : []),
    el('thead', null, el('tr', null, ...cabecalho.map((c) => el('th', { text: c })))),
    el('tbody', null, ...linhas.map((l) => el('tr', l.classe ? { class: l.classe } : null, ...(l.celulas || l).map((c) => el('td', { text: c }))))));
}

// Tabela dos anos completos de uma série mensal, do mais recente ao mais antigo
export function tabelaAnual(t, meses, serie, titulo) {
  const anos = totaisAnuais(meses, serie);
  tabela(t, ['Ano', titulo, 'Variação sobre o ano anterior'], anos.map(([ano, soma], i) => {
    const ant = i ? anos[i - 1][1] : null;
    return [String(ano), f0(soma), fVar(ant ? (soma / ant - 1) * 100 : null)];
  }).reverse());
}

// Tabelas com rolagem horizontal: quem usa o teclado precisa poder focá-las para rolar
export function prepararRolagens() {
  for (const caixa of document.querySelectorAll('.rolagem')) {
    caixa.tabIndex = 0;
    caixa.setAttribute('role', 'region');
    // O nome junta a seção e o resumo da tabela, para cada região ter um nome só seu
    const secao = caixa.closest('section')?.querySelector('h2')?.textContent.trim();
    const titulo = (caixa.closest('details')?.querySelector('summary') || caixa.closest('.painel')?.querySelector('h3'))?.textContent.trim();
    caixa.setAttribute('aria-label', [secao, titulo || 'tabela'].filter(Boolean).join(': '));
  }
}

// ---------- carregar e montar ----------
export const pegar = (u, opcoes) => fetch(u, opcoes).then((r) => {
  if (!r.ok) throw new Error(`${u}: ${r.status}`);
  return r.json();
});
// Solta o espaço guardado para o que ainda não tinha chegado (classe a-chegar, no estilo.css)
export const chegou = (...seletores) => seletores.forEach((s) => $(s)?.classList.remove('a-chegar'));
// Data da última conferência dos dados (cabeçalho do relatório), embaixo de cada gráfico. Sem ela, a linha fica só com a fonte
export const mostrarConferencia = () => fetch('conferencia.txt').then((r) => (r.ok ? r.text() : '')).then((t) => {
  const data = /Gerada em (\d{2}\/\d{2}\/\d{4})/.exec(t)?.[1];
  if (data) document.querySelectorAll('.conferido').forEach((s) => { s.textContent = `Dados conferidos em ${data}.`; });
}).catch(() => {});
// Cada parte roda separada: um erro numa delas não apaga as outras
export function rodar(partes, ...args) {
  for (const [nome, parte] of partes) {
    try { parte(...args); } catch (erro) { console.error(`Erro ao montar ${nome}:`, erro); }
  }
}
