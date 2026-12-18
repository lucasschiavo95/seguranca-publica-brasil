// Menu do topo no celular: um botão abre e fecha a lista de seções.
// Sem JavaScript, a lista aparece inteira, quebrada em linhas.
(() => {
  const topo = document.querySelector('.topo');
  const nav = topo && topo.querySelector('nav');
  if (!nav) return;
  nav.id = nav.id || 'menu-secoes';
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'menu-botao';
  botao.textContent = 'Menu';
  botao.setAttribute('aria-expanded', 'false');
  botao.setAttribute('aria-controls', nav.id);
  nav.before(botao);
  topo.classList.add('com-menu');
  const abrir = (sim) => { topo.classList.toggle('aberto', sim); botao.setAttribute('aria-expanded', String(sim)); };
  botao.addEventListener('click', () => abrir(!topo.classList.contains('aberto')));
  nav.addEventListener('click', (ev) => { if (ev.target.closest('a')) abrir(false); });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && topo.classList.contains('aberto')) { abrir(false); botao.focus(); }
  });
})();
