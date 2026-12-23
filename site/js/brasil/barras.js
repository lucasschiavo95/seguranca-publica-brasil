/* Barras horizontais com uma linha tracejada de referência (a taxa do Brasil ou do estado)
   cortando todas elas, usadas nos rankings de estados e de municípios. */
import { aoRedimensionar, el, comDica, mostrarDica } from '../componentes.js';

// A largura da barra deixa espaço para o valor escrito na ponta (--reserva, no CSS)
export const largura = (fracao) => `calc((100% - var(--reserva)) * ${fracao})`;

// Linha de cima, só com o rótulo da referência; dica: itens da dica do rótulo (opcional)
export function linhaReferencia(box, titulo, valor, max, dica) {
  const rotulo = el('span', { class: 'ref-rotulo', text: titulo });
  if (dica) comDica([rotulo], (ev) => mostrarDica(ev, dica.titulo, dica.itens));
  const topo = el('div', { class: 'trilho ref-topo' }, rotulo);
  box.append(el('div', { class: 'nome' }), topo);
  // O rótulo fica à direita da linha ou, perto do fim da escala, à esquerda. Se não couber de um lado
  // ("Rio Grande do Norte: 13,3" num celular), vai para o outro; se em nenhum, fica por cima da linha.
  // À esquerda, ele pode ocupar também a coluna dos nomes, vazia nesta linha
  const fracao = valor / max, x = largura(fracao);
  const por = (lado) => {
    rotulo.classList.toggle('a-esquerda', lado === 'esquerda');
    rotulo.classList.toggle('solto', lado === 'solto');
    rotulo.style.left = lado === 'esquerda' ? 'auto' : x;
    rotulo.style.right = lado === 'esquerda' ? `calc(100% - ${x})` : 'auto';
  };
  const lados = fracao > 0.6 ? ['esquerda', 'direita'] : ['direita', 'esquerda'];
  const acomodar = () => {
    if (!topo.clientWidth) return; // escondido: espera aparecer
    por('direita');
    rotulo.style.whiteSpace = 'nowrap';
    const vazio = topo.getBoundingClientRect().left - box.getBoundingClientRect().left;
    const linha = rotulo.offsetLeft, total = topo.clientWidth, preciso = rotulo.offsetWidth;
    const cabe = { direita: total - linha, esquerda: linha + vazio };
    const lado = lados.find((l) => cabe[l] >= preciso) || 'solto';
    por(lado);
    if (lado !== 'solto') return;
    if (preciso > total + vazio) { // letra muito aumentada numa tela estreita: duas linhas
      rotulo.style.left = 0;
      rotulo.style.whiteSpace = 'normal';
      requestAnimationFrame(() => { topo.style.minHeight = `${rotulo.offsetHeight + 2}px`; });
    } else rotulo.style.left = `${Math.max(-vazio, Math.min(linha - preciso / 2, total - preciso))}px`;
  };
  por(lados[0]);
  acomodar();
  aoRedimensionar(topo, acomodar);
}

// Trilho de uma barra, com o valor na ponta e a linha de referência (pos: largura até ela, ou null)
export function trilho(fracao, valorTexto, pos, classe = '') {
  const barra = el('div', { class: 'barra' });
  barra.style.width = largura(fracao);
  const t = el('div', { class: `trilho ${classe}` }, barra, el('span', { class: 'valor' }, el('b', { text: valorTexto })));
  if (pos) { const ref = el('span', { class: 'ref-linha' }); ref.style.left = pos; t.append(ref); }
  return t;
}
