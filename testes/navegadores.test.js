/* O site no Safari (WebKit, o motor do iPhone) e no Firefox: tudo o que aparece escrito no Chrome tem de
   aparecer igual neles, nas três páginas, no celular e no computador. Também confere, em cada um, os links
   diretos, as listas de escolha, a busca da cidade e o menu.

   Não faz parte do "npm test", que só precisa do Chromium. O GitHub roda a cada mudança no site.
   Para rodar: cd testes && npx playwright install webkit firefox && npm run navegadores */
const { webkit, firefox, devices } = require('playwright');
const { ok, semErros, rodar, RUIM } = require('./comum.js');

const { isMobile, defaultBrowserType, ...iphone } = devices['iPhone 13'];
const TELAS = {
  // O Firefox não tem o modo de celular do Playwright: usa a mesma largura
  webkit: { iPhone: { ...iphone, isMobile }, computador: { viewport: { width: 1366, height: 900 } } },
  firefox: { 'tela de celular': { viewport: iphone.viewport }, computador: { viewport: { width: 1366, height: 900 } } },
};

rodar(async (chrome, base) => {
  const abrir = async (navegador, url, tela) => {
    const p = await navegador.newPage(tela);
    p.setDefaultTimeout(15000);
    p.erros = [];
    p.on('pageerror', (e) => p.erros.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error') p.erros.push(m.text()); });
    await p.goto(base + url, { waitUntil: 'networkidle' });
    await p.waitForFunction(() => !document.querySelector('.a-chegar, .carregando'));
    await p.waitForTimeout(300);
    return p;
  };
  // Cada texto que está mesmo à vista (as opções das listas ficam de fora: cada navegador as mostra de um jeito)
  const textos = (p) => p.evaluate(() => {
    const achados = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const e = w.currentNode.parentElement, t = w.currentNode.data.trim().replace(/\s+/g, ' ');
      if (t && !e.closest('select, script, style, noscript') && e.getClientRects().length && getComputedStyle(e).visibility === 'visible') achados.push(t);
    }
    return achados;
  });
  const topo = (p, s) => p.$eval(s, (e) => Math.round(e.getBoundingClientRect().top));
  // Espera a rolagem terminar: a posição fica igual por 200 ms
  const parar = (p) => p.evaluate(() => new Promise((fim) => {
    let y = scrollY, igual = 0;
    const t = setInterval(() => { igual = scrollY === y ? igual + 1 : 0; y = scrollY; if (igual >= 4) { clearInterval(t); fim(); } }, 50);
  }));

  const testar = async (tipo) => {
    const navegador = await tipo.launch(), nome = tipo.name() === 'webkit' ? 'Safari' : 'Firefox';
    try {
      for (const [tela, opcoes] of Object.entries(TELAS[tipo.name()])) {
        for (const pagina of ['/', '/rj.html', '/metodologia.html']) {
          const [p, c] = await Promise.all([abrir(navegador, pagina, opcoes), abrir(chrome, pagina, opcoes)]);
          const [aqui, la] = [await textos(p), await textos(c)];
          semErros([...la.filter((t) => !aqui.includes(t)).map((t) => `só no Chrome: "${t.slice(0, 90)}"`), ...aqui.filter((t) => !la.includes(t)).map((t) => `só no ${nome}: "${t.slice(0, 90)}"`)],
            `${nome}, ${tela}, ${pagina}: os mesmos ${la.length} textos do Chrome`);
          ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, `${nome}, ${tela}, ${pagina}: nada passa da largura da tela`);
          semErros(p.erros, `${nome}, ${tela}, ${pagina}: nenhum erro de JavaScript`);
          await p.close(); await c.close();
        }
        // Letra aumentada: nem as listas com opções compridas podem alargar a página
        const largas = [];
        for (const pagina of ['/', '/rj.html']) {
          const p = await abrir(navegador, pagina, opcoes);
          for (const letra of [20, 24, 32]) for (const width of [320, 390, 1024]) {
            await p.evaluate((l) => { document.documentElement.style.fontSize = `${l}px`; }, letra);
            await p.setViewportSize({ width, height: 900 });
            await p.waitForTimeout(400);
            // Os gráficos se redesenham quando a largura muda, e um computador lento demora mais
            await p.waitForFunction(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth, null, { timeout: 5000 }).catch(() => {});
            const sobra = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            if (sobra > 0) largas.push(`${pagina}, letra de ${letra} px em ${width} px: passa ${sobra} px`);
          }
          await p.close();
        }
        semErros(largas, `${nome}, ${tela}: com a letra aumentada, nada passa da largura da tela`);
        // Links diretos: a seção fica no alto depois de tudo carregar
        const fora = [];
        for (const [link, alvo] of [['/#gasto', '#gasto'], ['/#municipios?uf=SP&mun=3550308&ver=ficha', '#mu-ficha-painel'], ['/#estados?uf=PE&ind=homicidio', '#estados'], ['/rj.html#ranking', '#ranking'], ['/rj.html#acao-policial', '#acao-policial']]) {
          const p = await abrir(navegador, link, opcoes);
          await parar(p);
          const y = await topo(p, alvo);
          if (y < 0 || y > 200) fora.push(`${link}: a seção está em ${y}`);
          await p.close();
        }
        semErros(fora, `${nome}, ${tela}: os links abrem na seção certa`);

        // Todas as opções das listas, a busca da cidade e o menu
        const p = await abrir(navegador, '/', opcoes), ruins = [];
        for (const [lista, texto] of [['#es-indicador', '#es-leitura'], ['#es-uf', '#es-leitura'], ['#mu-indicador', '#mu-leitura'], ['#ge-medida', '#ge-leitura'], ['#pn-indicador', '#pn-leitura']]) {
          for (const valor of await p.$$eval(`${lista} option`, (os) => os.map((o) => o.value))) {
            await p.selectOption(lista, valor);
            const t = await p.textContent(texto);
            if (!t.trim() || RUIM.test(t)) ruins.push(`${lista} ${valor}: "${t.slice(0, 90)}"`);
          }
        }
        semErros(ruins, `${nome}, ${tela}: todas as opções das listas`);
        await p.click('#busca-cidade');
        await p.locator('#busca-cidade').pressSequentially('feira de sant');
        await p.locator('[role=option]:visible').first().click();
        await p.waitForFunction(() => document.querySelector('#mu-ficha').textContent.startsWith('Feira de Santana (BA)'));
        await parar(p);
        const y = await topo(p, '#mu-ficha-painel');
        ok(y >= 0 && y < 200, `${nome}, ${tela}: a busca leva ao gráfico da cidade`);
        if (await p.isVisible('.menu-botao')) await p.click('.menu-botao');
        await p.click('nav a[href="#estados"]');
        await parar(p);
        const [titulo, fundo] = [await topo(p, '#estados h2'), await p.$eval('.topo', (e) => e.getBoundingClientRect().bottom)];
        ok(titulo >= fundo && titulo < fundo + 120, `${nome}, ${tela}: o menu leva ao começo da seção`);
        semErros(p.erros, `${nome}, ${tela}: nenhum erro de JavaScript no uso`);
        await p.close();
      }
    } finally { await navegador.close(); }
  };
  await Promise.all([webkit, firefox].map((t) => testar(t).catch((e) => ok(false, `${t.name()}: o teste parou no meio: ${e.message.slice(0, 400)}`))));
});
