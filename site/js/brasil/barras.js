/* Barras horizontais com uma linha tracejada de referência (a taxa do Brasil ou do estado)
   cortando todas elas, usadas nos rankings de estados e de municípios. */
import { el, comDica, mostrarDica } from '../componentes.js';

// A largura da barra deixa espaço para o valor escrito na ponta (--reserva, no CSS)
export const largura = (fracao) => `calc((100% - var(--reserva)) * ${fracao})`;

// Linha de cima, só com o rótulo da referência; dica: itens da dica do rótulo (opcional)
export function linhaReferencia(box, titulo, valor, max, dica) {
  const rotulo = el('span', { class: 'ref-rotulo', text: titulo });
  rotulo.style.left = largura(valor / max);
  // Perto do fim da escala, o rótulo fica à esquerda da linha para não sair do quadro
  if (valor / max > 0.6) rotulo.classList.add('a-esquerda');
  if (dica) comDica([rotulo], (ev) => mostrarDica(ev, dica.titulo, dica.itens));
  box.append(el('div', { class: 'nome' }), el('div', { class: 'trilho ref-topo' }, rotulo));
}

// Trilho de uma barra, com o valor na ponta e a linha de referência (pos: largura até ela, ou null)
export function trilho(fracao, valorTexto, pos, classe = '') {
  const barra = el('div', { class: 'barra' });
  barra.style.width = largura(fracao);
  const t = el('div', { class: `trilho ${classe}` }, barra, el('span', { class: 'valor' }, el('b', { text: valorTexto })));
  if (pos) { const ref = el('span', { class: 'ref-linha' }); ref.style.left = pos; t.append(ref); }
  return t;
}
