/* Busca de qualquer município do país (padrão combobox da WAI-ARIA): lista de sugestões com
   setas, Enter e Esc, sem diferença de acento ou maiúscula. */
import { chaveMun, f0, procurarMun, semAcento } from './util.js';
import { el } from './componentes.js';

// Lista de todos os municípios, carregada na primeira vez que alguém usa uma busca
let indice = null;
export const carregarIndice = () => indice || (indice = fetch('dados/municipios/indice.json').then((r) => {
  if (!r.ok) throw new Error(`municipios/indice.json: ${r.status}`);
  return r.json();
}).then((l) => l.map(([nome, uf, cod, pop]) => ({ nome, uf, cod, pop, chave: chaveMun(nome) })))
  .catch((erro) => { indice = null; throw erro; })); // sem guardar a falha: a próxima letra tenta de novo

let idBusca = 0;
// Liga um campo de texto à busca; aoEscolher recebe {nome, uf, cod, pop}
export function buscaMunicipio(input, aoEscolher) {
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
  const abrirLista = (itens) => { lista.replaceChildren(...itens); lista.hidden = false; input.setAttribute('aria-expanded', 'true'); };
  const mostrar = async () => {
    const digitado = input.value;
    const todos = await carregarIndice().catch(() => null);
    if (input.value !== digitado) return; // o texto mudou enquanto o índice carregava
    if (!todos) { abrirLista([el('li', { class: 'vazio', text: 'Não foi possível carregar a lista de municípios.' })]); return; }
    if (!semAcento(digitado)) { achados = []; fechar(); return; }
    achados = procurarMun(todos, digitado);
    abrirLista(achados.length ? achados.map((x, i) => el('li', {
      id: `${id}-${i}`, role: 'option', 'aria-selected': 'false',
      onpointerdown: (ev) => { ev.preventDefault(); escolher(x); },
    }, el('span', { text: `${x.nome} (${x.uf})` }), el('small', { text: x.pop ? `${f0(x.pop)} hab.` : '' })))
      : [el('li', { class: 'vazio', text: 'Nenhum município com esse nome.' })]);
    marcar(achados.length ? 0 : -1);
  };
  input.addEventListener('focus', () => { carregarIndice().catch(() => {}); });
  input.addEventListener('input', mostrar);
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (lista.hidden) { mostrar(); return; }
      const n = achados.length;
      if (n) marcar((ativo + (ev.key === 'ArrowDown' ? 1 : -1) + n) % n);
    } else if (ev.key === 'Enter') {
      if (!lista.hidden && achados[ativo]) { escolher(achados[ativo]); ev.preventDefault(); }
    } else if (ev.key === 'Escape') {
      if (!lista.hidden) { fechar(); ev.preventDefault(); }
    }
  });
  // Quem sai do campo e volta logo em seguida continua com a lista aberta
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) fechar(); }, 100));
}
