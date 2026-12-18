/* Menus de indicador da página do RJ (indicadores do ISP), agrupados por tipo. */
import { el } from '../componentes.js';
import { DESCRICOES } from '../textos.js';

// D: dados da página (D.areas.grupos, D.ind, D.inicio). Com soAnuais, ficam de fora os indicadores
// que começam depois de 2014 e por isso não têm a série anual completa.
export function preencherIndicadores(D, select, padrao, soAnuais) {
  const grupos = Object.entries(D.areas.grupos).map(([nome, ks]) => {
    const g = el('optgroup', { label: nome });
    for (const k of ks) if (!soAnuais || !D.inicio[k]) g.append(new Option(D.ind[k], k, k === padrao, k === padrao));
    return g;
  }).filter((g) => g.children.length);
  select.replaceChildren(...grupos);
}

// Mostra o que o indicador escolhido conta
export function ligarDescricao(select, alvo) {
  const f = () => { alvo.textContent = DESCRICOES[select.value] || ''; };
  select.addEventListener('change', f);
  f();
}
