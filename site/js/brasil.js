/* Página do Brasil (index.html). Lê dados/estados.json e dados/estados_mensal.json, gerados por
   scripts/montar_estados.py, e os arquivos de dados/municipios/, de scripts/montar_municipios.py. */
import { f0, f1, nomeMesLongo, porCemMil } from './util.js';
import { $, el, pegar, rodar, rolarAte, prepararRolagens } from './componentes.js';
import { panorama } from './brasil/panorama.js';
import { estados } from './brasil/estados.js';
import { municipios } from './brasil/municipios.js';
import { gastoEstados } from './brasil/gasto-estados.js';

// Destaques do topo: três números do último ano, cada um com um link para a comparação
function destaques(E) {
  const i = E.anos.length - 1, ano = E.anos[i];
  const taxa = (u, k) => porCemMil(u.valores[k][i], u.populacao[i]);
  const v = E.brasil.valores;
  const item = (numero, frase, link, href) => el('li', { class: 'destaque-item' },
    el('p', { class: 'destaque-num', text: numero }), el('p', { text: frase }), el('a', { href, text: link }));
  const itens = [];
  const com = E.ufs.filter((u) => taxa(u, 'mvi') != null).sort((p, q) => taxa(q, 'mvi') - taxa(p, 'mvi'));
  if (com.length) {
    const [maior, menor] = [com[0], com[com.length - 1]];
    itens.push(item(`${f1(taxa(E.brasil, 'mvi'))} por 100 mil`,
      `Mortes violentas no Brasil em ${ano}. Maior taxa: ${maior.nome} (${f1(taxa(maior, 'mvi'))}); menor: ${menor.nome} (${f1(taxa(menor, 'mvi'))}).`,
      'Comparar os estados', '#estados'));
  }
  if (v.morte_intervencao[i] != null && v.mvi[i]) {
    itens.push(item(`${f0(v.morte_intervencao[i])} mortes`,
      `causadas por policiais e outros agentes do Estado em ${ano}: ${f0(v.morte_intervencao[i] / v.mvi[i] * 100)}% das mortes violentas do país.`,
      'Ver por estado', '#estados?ind=morte_intervencao'));
  }
  if (v.mvi_mulheres[i] != null) {
    itens.push(item(`${f0(v.mvi_mulheres[i])} mulheres`,
      `vítimas de mortes violentas em ${ano}, ${f1(v.mvi_mulheres[i] / E.brasil.mulheres[i] * 1e5)} por 100 mil mulheres.`,
      'Ver por estado', '#estados?ind=mvi_mulheres'));
  }
  // Os links trocam o indicador da comparação em vez de recarregar a página
  for (const a of itens.map((li) => li.querySelector('a'))) {
    a.addEventListener('click', (ev) => {
      ev.preventDefault();
      const ind = new URLSearchParams(a.getAttribute('href').split('?')[1] || '').get('ind');
      const s = $('#es-indicador');
      if (ind && s.value !== ind) { s.value = ind; s.dispatchEvent(new Event('change')); }
      rolarAte($('#estados'));
    });
  }
  const ul = $('#destaques');
  ul.replaceChildren(...itens);
  ul.hidden = !itens.length;
}

prepararRolagens();
Promise.all([pegar('dados/estados.json'), pegar('dados/estados_mensal.json')]).then(([E, M]) => {
  rodar([['panorama', (e) => panorama(e, M)], ['estados', estados], ['destaques', destaques],
    ['municípios', municipios], ['gasto dos estados', gastoEstados]], E);
  const ultimoGasto = E.anos.filter((a, i) => E.ufs.some((u) => u.gasto.total[i] != null)).pop();
  $('#atualizado').textContent = `Dados de crimes até ${nomeMesLongo(M.meses[M.meses.length - 1])}. Gasto até ${ultimoGasto}.`;
}).catch((erro) => {
  $('#lede').textContent = 'Não foi possível carregar os dados. Tente recarregar a página.';
  console.error(erro);
});
