/* O site nas mãos de um visitante, no computador e no celular:
   - tarefas inteiras: achar a cidade, comparar estados, copiar um link e abri-lo, baixar o CSV, usar o menu;
   - uso aleatório: dezenas de trocas em ordem sorteada, conferindo a cada passo se o texto combina com
     a escolha (também com a internet lenta, quando as respostas chegam fora de ordem);
   - links alterados à mão, telas estreitas, texto a 200%, teclado, links internos e dados fora do ar.

   O sorteio usa sempre a mesma semente, para um erro se repetir. Outra: SEMENTE=123 npm run uso */
const { chromium, devices } = require('playwright');
const { ok, semErros, rodar, dados, f0, RUIM } = require('./comum.js');

const SEMENTE = +(process.env.SEMENTE || 7);
const APARELHOS = { computador: { viewport: { width: 1366, height: 768 } }, celular: devices['iPhone 13'] };

rodar(async (navegador, base) => {
  const E = dados('estados.json');
  const nomeUf = (s) => E.ufs.find((u) => u.sigla === s).nome;
  const abrir = async (pagina, opcoes = APARELHOS.computador, antes = null) => {
    const c = await navegador.newContext({ ...opcoes, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
    const p = await c.newPage();
    p.setDefaultTimeout(10000);
    p.erros = [];
    p.on('pageerror', (e) => p.erros.push(String(e)));
    if (antes) await antes(p);
    await p.goto(base + pagina, { waitUntil: 'networkidle' });
    return p;
  };
  // Num celular, innerWidth cresce junto com a página larga demais: a medida certa é a clientWidth
  const sobra = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const topo = (p, s) => p.$eval(s, (e) => Math.round(e.getBoundingClientRect().top));
  // Espera a rolagem suave terminar: a posição fica igual por 200 ms
  const parar = (p) => p.evaluate(() => new Promise((fim) => {
    let y = scrollY, igual = 0;
    const t = setInterval(() => { igual = scrollY === y ? igual + 1 : 0; y = scrollY; if (igual >= 4) { clearInterval(t); fim(); } }, 50);
  }));
  const naVista = (y) => y >= 0 && y < 200;
  // A rolagem animada pode demorar a começar num computador lento: espera o alvo chegar, por até 5 segundos
  const chegou = async (p, alvo) => {
    await p.waitForFunction((s) => { const y = document.querySelector(s).getBoundingClientRect().top; return y >= 0 && y < 200; }, alvo, { timeout: 5000 }).catch(() => {});
    await parar(p);
    return naVista(await topo(p, alvo));
  };

  const testes = [];
  const teste = (nome, fn) => testes.push([nome, fn]);

  // No celular não existe "passar o mouse": tocar em cada gráfico mostra os números, sem sair do lugar
  for (const [pagina, graficos] of [['/', ['pn', 'es', 'mu', 'ge']], ['/rj.html', ['vg', 'cs', 'ap', 'el', 'gs']]]) {
    teste(`toque nos gráficos do celular: ${pagina}`, async (nome) => {
      const p = await abrir(pagina, APARELHOS.celular);
      const erros = p.erros;
      const dica = () => p.$eval('#dica', (e) => (e.hidden ? '' : e.innerText));
      for (const g of graficos) {
        // Na dispersão, o alvo é um ponto; nos outros, o meio do gráfico
        const alvo = p.locator(g === 'ge' ? '#ge-grafico svg circle[fill=transparent]' : `#${g}-grafico svg`).first();
        await alvo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await parar(p);
        const y = await p.evaluate(() => scrollY), q = await alvo.boundingBox();
        await p.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2);
        await p.waitForTimeout(150);
        if (!/\d/.test(await dica())) erros.push(`${g}: o toque não mostrou números`);
        if (await p.evaluate(() => scrollY) !== y) erros.push(`${g}: o toque tirou a página do lugar`);
        await p.touchscreen.tap(3, 420);
        await p.waitForTimeout(100);
        if (await dica()) erros.push(`${g}: a dica não some ao tocar fora`);
      }
      semErros(erros, nome);
      await p.context().close();
    });
  }
  for (const [pagina, menus] of [['/', ['pn']], ['/rj.html', ['vg', 'rk', 'ap']]]) {
    teste(`menu de período no celular: ${pagina}`, async (nome) => {
      const p = await abrir(pagina, APARELHOS.celular);
      const erros = p.erros;
      for (const m of menus) {
        const menu = `#${m}-periodo`;
        await p.$eval(menu, (e) => e.scrollIntoView({ block: 'center' }));
        await parar(p);
        const y = await topo(p, menu);
        for (const ano of (await p.$$eval(`${menu} option`, (os) => os.map((o) => o.value))).slice(1)) {
          await p.selectOption(menu, ano);
          if (Math.abs(await topo(p, menu) - y) > 1) erros.push(`${m} ${ano}: o menu saiu do lugar`);
          // O ano aparece logo abaixo do menu e no texto do gráfico ou no título do ranking
          const textos = m === 'rk' ? ['#rk-titulo-barras'] : [`#${m}-comparacao`, `#${m}-leitura`];
          for (const s of textos) if (!(await p.textContent(s)).includes(ano)) erros.push(`${s} não fala de ${ano}`);
        }
      }
      semErros(erros, nome);
      await p.context().close();
    });
  }
  teste('celular deitado: a barra do topo é baixa e o menu aberto cabe na tela', async (nome) => {
    const erros = [];
    for (const pagina of ['/', '/rj.html', '/metodologia.html']) {
      const p = await abrir(pagina, devices['iPhone 13 landscape']);
      const altura = () => p.$eval('.topo', (e) => e.getBoundingClientRect().height / innerHeight);
      if (await altura() > 0.18) erros.push(`${pagina}: a barra ocupa ${Math.round(await altura() * 100)}% da tela`);
      await p.evaluate(() => scrollTo(0, 1500));
      await p.click('.menu-botao');
      if (await altura() > 1) erros.push(`${pagina}: o menu aberto passa da tela`);
      const ultimo = p.locator('.topo nav a').last();
      if (!await ultimo.isVisible()) erros.push(`${pagina}: o último link do menu não aparece`);
      if (await sobra(p) > 0) erros.push(`${pagina}: passa da largura`);
      erros.push(...p.erros);
      await p.context().close();
    }
    semErros(erros, nome);
  });
  teste('mapa do RJ no celular: o primeiro toque mostra os números, o segundo abre a consulta', async (nome) => {
    const p = await abrir('/rj.html', APARELHOS.celular);
    const erros = p.erros;
    const dica = () => p.$eval('#dica', (e) => (e.hidden ? '' : e.innerText));
    const fichas = () => p.$eval('#cs-fichas', (e) => e.innerText);
    await p.$eval('#rk-mapa', (e) => e.scrollIntoView({ block: 'center' }));
    await parar(p);
    // Um ponto que cai mesmo dentro de cada área (o centro da caixa pode cair na vizinha)
    const pontos = await p.$$eval('#rk-mapa svg path', (ps) => ps.map((e) => {
      const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      return r.width > 12 && document.elementFromPoint(x, y) === e ? [x, y] : null;
    }).filter(Boolean));
    const antes = await fichas(), y = await p.evaluate(() => scrollY), vistos = new Set();
    for (const i of [2, 15, 28]) {
      await p.touchscreen.tap(...pontos[i]);
      await p.waitForTimeout(150);
      const d = await dica();
      vistos.add(d.split('\n')[0]);
      if (!/por 100 mil/.test(d) || !/Toque de novo/.test(d)) erros.push(`dica: "${d}"`);
    }
    if (vistos.size !== 3) erros.push(`áreas vistas: ${[...vistos]}`);
    if (await fichas() !== antes || await p.evaluate(() => scrollY) !== y) erros.push('o primeiro toque já saiu do mapa');
    // Depois de tocar fora, o toque seguinte volta a ser o primeiro
    await p.touchscreen.tap(3, 420);
    await p.waitForTimeout(100);
    await p.touchscreen.tap(...pontos[28]);
    await p.waitForTimeout(150);
    if (await fichas() !== antes) erros.push('depois de tocar fora, um toque só já abriu a consulta');
    await p.touchscreen.tap(...pontos[28]);
    await parar(p);
    const area = [...vistos][2];
    if (!(await fichas()).includes(area)) erros.push(`${area} não entrou na consulta`);
    if (!await chegou(p, '#consulta')) erros.push('não rolou até a consulta');
    if (await dica()) erros.push('a dica ficou aberta');
    semErros(erros, nome);
    await p.context().close();
  });

  for (const [aparelho, opcoes] of Object.entries(APARELHOS)) {
    teste(`Brasil, ${aparelho}`, async (nome) => {
      const p = await abrir('/', opcoes);
      // Achar a própria cidade pela busca do topo, sem acento
      await p.click('#busca-cidade');
      await p.locator('#busca-cidade').pressSequentially('feira de sant', { delay: 10 });
      await p.locator('[role=option]:visible').first().click();
      await p.waitForFunction(() => document.querySelector('#mu-ficha').textContent.startsWith('Feira de Santana (BA)'));
      await parar(p);
      ok(await chegou(p, '#mu-ficha-painel'), `${nome}: a busca leva ao gráfico da cidade`);
      // Comparar estados e mandar o link para alguém
      await p.selectOption('#es-uf', 'PE');
      await p.selectOption('#es-indicador', 'homicidio');
      for (const s of ['SP', 'CE']) { await p.selectOption('#es-add', s); await p.click('#es-adicionar'); }
      await p.click('#es-copiar');
      const link = await p.evaluate(() => navigator.clipboard.readText());
      const outra = await p.context().newPage();
      await outra.goto(link, { waitUntil: 'networkidle' });
      await parar(outra);
      ok(await outra.inputValue('#es-uf') === 'PE' && await outra.inputValue('#es-indicador') === 'homicidio'
        && await outra.$$eval('#es-fichas li', (l) => l.map((x) => x.textContent.replace('×', '')).join()) === 'Pernambuco,Brasil,São Paulo,Ceará'
        && await outra.textContent('#es-leitura') === await p.textContent('#es-leitura') && await chegou(outra, '#estados'), `${nome}: o link copiado abre a mesma comparação`);
      await outra.close();
      // Voltar para o Brasil todo
      await p.selectOption('#pn-lugar', 'BR');
      await p.waitForFunction(() => document.querySelector('#mu-uf').value === 'BR' && !document.querySelector('#municipios.carregando'));
      ok(await p.inputValue('#es-uf') === '' && await p.inputValue('#ge-uf') === '', `${nome}: escolher o Brasil volta todas as seções`);
      // Menu: cada item leva ao título da seção, sem ficar atrás do topo fixo
      const errados = [];
      for (const s of ['#panorama', '#estados', '#municipios', '#gasto']) {
        if (await p.isVisible('.menu-botao')) await p.click('.menu-botao');
        await p.click(`nav a[href="${s}"]`);
        await parar(p);
        const [y, fundo] = [await topo(p, `${s} h2`), await p.$eval('.topo', (e) => e.getBoundingClientRect().bottom)];
        if (y < fundo || y > fundo + 120) errados.push(`${s}: título em ${y}, topo até ${fundo}`);
      }
      semErros(errados, `${nome}: o menu leva ao começo de cada seção`);
      // Depois da busca do topo, "voltar" traz ao ponto de onde a pessoa saiu, sem sair do site
      const v = await abrir('/', opcoes);
      await v.fill('#busca-cidade', 'bh');
      await v.waitForSelector('#busca-cidade + .sugestoes li[role="option"]');
      const saiu = await v.evaluate(() => scrollY);
      await v.click('#busca-cidade + .sugestoes li[role="option"]');
      await v.waitForFunction(() => document.querySelector('#mu-ficha').textContent.startsWith('Belo Horizonte (MG)') && scrollY > 1500);
      await parar(v);
      await v.goBack();
      await parar(v);
      ok(new URL(v.url()).pathname === '/' && !v.url().includes('#') && Math.abs(await v.evaluate(() => scrollY) - saiu) < 60, `${nome}: depois da busca, "voltar" leva de volta ao topo do site`);
      await v.context().close();
      // Voltar com a rolagem ainda em curso também traz ao topo
      const m = await abrir('/', opcoes);
      await m.fill('#busca-cidade', 'bh');
      await m.click('#busca-cidade + .sugestoes li[role="option"]');
      await m.waitForFunction(() => scrollY > 300);
      await m.goBack();
      await m.waitForTimeout(1500);
      ok(await m.evaluate(() => scrollY) < 60, `${nome}: "voltar" no meio da rolagem também leva ao topo`);
      await m.context().close();
      // Ir à página do RJ e voltar mantém a escolha
      await p.selectOption('#es-uf', 'BA');
      await p.click('#estados > .sub a[href="rj.html"]');
      await p.waitForSelector('#cartoes .cartao', { state: 'attached' });
      await p.goBack({ waitUntil: 'networkidle' });
      ok(await p.inputValue('#es-uf') === 'BA', `${nome}: voltar da página do RJ mantém o estado escolhido`);
      ok(await sobra(p) <= 0, `${nome}: nada passa da largura da tela`);
      semErros(p.erros, `${nome}: nenhum erro de JavaScript`);
    });

    teste(`RJ, ${aparelho}`, async (nome) => {
      const p = await abrir('/rj.html', opcoes);
      const fichas = (q) => q.$$eval('#cs-fichas li', (l) => l.map((x) => x.textContent.replace('×', '')).join());
      await p.fill('#cs-busca', 'niteroi');
      await p.press('#cs-busca', 'Enter');
      await p.check('input[name=cs-agrupar][value=mes]');
      await p.check('input[name=cs-medida][value=registros]');
      await p.click('#cs-copiar');
      const link = await p.evaluate(() => navigator.clipboard.readText());
      const outra = await p.context().newPage();
      await outra.goto(link, { waitUntil: 'networkidle' });
      ok((await fichas(outra)).endsWith('Niterói') && await fichas(outra) === await fichas(p) && await outra.isChecked('input[name=cs-agrupar][value=mes]')
        && await outra.isChecked('input[name=cs-medida][value=registros]'), `${nome}: o link copiado abre a mesma consulta`);
      await outra.close();
      // Clicar numa área do ranking a leva para a consulta
      const area = p.locator('#rk-barras .link-area').nth(1), qual = await area.textContent();
      await area.click();
      await parar(p);
      ok((await fichas(p)).includes(qual) && await chegou(p, '#consulta h2'), `${nome}: clicar numa área do ranking abre a consulta com ela`);
      await p.click('#destaques a[href="index.html#gasto"]');
      await p.waitForSelector('#ge-grafico svg circle', { state: 'attached' });
      await p.waitForLoadState('networkidle');
      await parar(p);
      ok(await chegou(p, '#gasto'), `${nome}: "Ver gasto e resultado" abre a seção de gasto da página do Brasil`);
      semErros(p.erros, `${nome}: nenhum erro de JavaScript`);
    });
  }

  // ---------- uso aleatório ----------
  const municipios = {};
  const lerMunicipios = (arq) => municipios[arq] || (municipios[arq] = dados(`municipios/${arq}.json`));
  // O que a página mostra combina com o que está escolhido?
  const incoerencias = async (p) => {
    const s = await p.evaluate(() => {
      const v = (q) => document.querySelector(q).value, t = (q) => document.querySelector(q).textContent;
      return { uf: v('#es-uf'), ind: v('#es-indicador'), ano: +v('#es-ano'), estados: t('#es-leitura'), muUf: v('#mu-uf'), muInd: v('#mu-indicador'), muAno: +v('#mu-ano'), muMin: +v('#mu-minimo'),
        municipios: t('#mu-leitura'), ficha: t('#mu-ficha'), busca: v('#mu-busca'), pn: v('#pn-lugar'), panorama: t('#pn-leitura'), corpo: document.querySelector('main').innerText };
    });
    const erros = [], onde = `[${[s.uf, s.ind, s.ano, s.muUf, s.muInd, s.muAno, s.muMin, s.pn].join(' ')}]`;
    const falta = (texto, trecho) => { if (!texto.includes(trecho)) erros.push(`${onde} falta "${trecho}" em "${texto.slice(0, 130)}"`); };
    if (RUIM.test(s.corpo)) erros.push(`${onde} "${s.corpo.match(RUIM)[0]}" no texto`);
    if (await sobra(p) > 0) erros.push(`${onde} a página passa da largura da tela`);
    const n = (s.uf ? E.ufs.find((u) => u.sigla === s.uf) : E.brasil).valores[s.ind][E.anos.indexOf(s.ano)];
    if (s.uf) falta(s.estados, nomeUf(s.uf));
    if (n != null) falta(s.estados, `(${f0(n)} `);
    falta(s.panorama, s.pn === 'BR' ? 'Brasil' : nomeUf(s.pn));
    if (s.muUf !== 'BR') falta(s.municipios, nomeUf(s.muUf));
    const D = lerMunicipios(s.muUf === 'BR' ? 'grandes' : s.muUf), i = D.anos.indexOf(s.muAno), minimo = Math.max(s.muMin, D.minimo || 0);
    const lider = D.municipios.filter((m) => m.populacao[i] >= minimo && m.valores[s.muInd][i] != null)
      .map((m) => ({ nome: m.nome, n: m.valores[s.muInd][i], t: m.valores[s.muInd][i] / m.populacao[i] })).sort((a, b) => b.t - a.t || b.n - a.n)[0];
    if (lider?.t) falta(s.municipios, lider.nome);
    const mun = D.municipios.find((m) => s.busca === `${m.nome} (${m.uf || s.muUf})`);
    if (!mun) erros.push(`${onde} o cartão mostra "${s.busca}", que não é do lugar escolhido`);
    else if (mun.valores[s.muInd][i] != null) falta(s.ficha, `${f0(mun.valores[s.muInd][i])} `);
    return erros;
  };
  const CAMPOS = ['#es-uf', '#es-indicador', '#es-ano', '#mu-uf', '#mu-indicador', '#mu-ano', '#mu-minimo', '#mu-ficha-indicador', '#pn-lugar', '#pn-periodo', '#pn-indicador', '#ge-medida', '#ge-ano', '#ge-uf'];
  const aleatorio = (nome, opcoes, passos, semente, lento) => teste(nome, async () => {
    let x = semente;
    const sorteio = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
    let pendentes = 0;
    const p = await abrir('/', opcoes, (q) => q.route('**/dados/municipios/*.json', async (r) => {
      pendentes += 1;
      if (lento) await new Promise((z) => setTimeout(z, 50 + sorteio() * 500));
      await r.continue().catch(() => {});
      pendentes -= 1;
    }));
    const erros = [];
    for (let k = 0; k < passos && erros.length < 5; k += 1) {
      // Com internet lenta, três trocas seguidas, antes de a primeira resposta chegar
      for (let j = 0; j < (lento ? 3 : 1); j += 1) {
        await p.evaluate(([q, r]) => {
          const c = document.querySelector(q);
          c.selectedIndex = Math.floor(r * c.options.length);
          c.dispatchEvent(new Event('change', { bubbles: true }));
        }, [CAMPOS[Math.floor(sorteio() * CAMPOS.length)], sorteio()]);
      }
      // Quando nada mais está a caminho e o texto para de mudar, ele tem de combinar com as escolhas
      let achados = ['não terminou de carregar'];
      for (let t = 0; t < 40 && achados.length; t += 1) {
        await p.waitForTimeout(50);
        if (!pendentes) achados = await incoerencias(p);
      }
      erros.push(...achados);
    }
    semErros(erros, `${nome}: ${passos} passos, o texto sempre combina com as escolhas (semente ${semente})`);
    semErros(p.erros, `${nome}: nenhum erro de JavaScript`);
  });
  aleatorio('uso aleatório no computador', APARELHOS.computador, 80, SEMENTE);
  aleatorio('uso aleatório no celular', APARELHOS.celular, 60, SEMENTE + 1);
  aleatorio('trocas rápidas com internet lenta', APARELHOS.computador, 25, SEMENTE + 2, true);

  // ---------- links, telas, teclado e falhas ----------
  // Cada seção guarda no endereço o que foi escolhido nela
  teste('recarregar a página', async (nome) => {
    const erros = [];
    for (const escolhas of [{ '#pn-lugar': 'PE', '#pn-periodo': '2023', '#pn-indicador': 'estupro' }, { '#ge-uf': 'MG', '#ge-ano': '2022', '#ge-medida': 'total' },
      { '#es-uf': 'CE', '#es-indicador': 'homicidio', '#es-ano': '2021' }, { '#mu-uf': 'PA', '#mu-indicador': 'homicidio', '#mu-ano': '2020' }]) {
      const p = await abrir('/');
      for (const [q, v] of Object.entries(escolhas)) { await p.selectOption(q, v); await p.waitForTimeout(250); }
      await p.reload({ waitUntil: 'networkidle' });
      await p.waitForTimeout(300);
      const [uf] = Object.values(escolhas);
      for (const [q, v] of Object.entries({ ...escolhas, '#pn-lugar': uf, '#es-uf': uf, '#mu-uf': uf, '#ge-uf': uf })) {
        const tem = await p.inputValue(q);
        if (tem !== v) erros.push(`${JSON.stringify(escolhas)}: ${q} voltou como "${tem}"`);
      }
      erros.push(...await incoerencias(p), ...p.erros);
      await p.context().close();
    }
    semErros(erros, `${nome}: mantém o estado, o indicador e o ano escolhidos em cada seção`);
  });

  teste('links alterados', async (nome) => {
    const erros = [];
    for (const link of ['/#estados?uf=XX&ind=foo&ano=1900&com=ZZ', '/#estados?uf=&ind=', '/#estados?com=SP|SP|RJ|MG|BA|CE', '/#municipios?uf=BA&ind=homicidio&ano=1999&min=5&mun=999',
      '/#municipios?uf=%3Cb%3E', '/#municipios?mun=3550308&uf=RJ', '/#panorama?uf=ZZ&ind=foo&ano=1900', '/#gasto?ano=3000&medida=constructor&uf=ZZ', '/#nada', '/#%E0%A4%A',
      '/rj.html#consulta?indicador=zz&areas=Foo&de=9&ate=1', '/rj.html#consulta?areas=%3Cimg%20src=x%3E', '/rj.html#nada']) {
      const p = await abrir(link);
      const rj = link.startsWith('/rj');
      const montou = await p.waitForSelector(rj ? '#cs-grafico svg path' : '#mu-grafico svg path', { state: 'attached', timeout: 5000 }).then(() => true, () => false);
      if (!montou) erros.push(`${link}: a página não montou`);
      else if (!rj) erros.push(...(await incoerencias(p)).map((e) => `${link}: ${e}`));
      if (await p.$('main b img, main img[src="x"]')) erros.push(`${link}: texto do link virou parte da página`);
      erros.push(...p.erros.map((e) => `${link}: ${e}`));
      await p.context().close();
    }
    semErros(erros, `${nome}: a página abre mesmo assim, com escolhas válidas`);
  });

  // Nomes compridos ("Rio Grande do Norte: 13,3") numa tela estreita, em todos os estados
  teste('rótulo da linha de referência no celular', async (nome) => {
    const erros = [];
    for (const width of [320, 390]) {
      const p = await abrir('/', { ...APARELHOS.celular, viewport: { width, height: 800 } });
      for (const uf of await p.$$eval('#mu-uf option', (l) => l.map((o) => o.value))) {
        await p.selectOption('#mu-uf', uf);
        await p.waitForTimeout(120);
        for (const ind of ['mortes_violentas', 'tentativa_homicidio', 'transito']) {
          await p.selectOption('#mu-indicador', ind);
          await p.waitForTimeout(40);
          const fora = await p.evaluate(() => {
            const r = document.querySelector('#mu-barras .ref-rotulo')?.getBoundingClientRect(), b = document.querySelector('#mu-barras').getBoundingClientRect();
            return r && (r.left < b.left - 3 || r.right > b.right + 3);
          });
          if (fora || await sobra(p) > 0) erros.push(`${uf}, ${ind}, ${width} px`);
        }
      }
      await p.context().close();
    }
    semErros(erros, `${nome}: cabe em todos os estados`);
  });

  teste('gráfico de gasto no computador', async (nome) => {
    const p = await abrir('/');
    const sem = [];
    for (const ano of await p.$$eval('#ge-ano option', (l) => l.map((o) => o.value))) {
      await p.selectOption('#ge-ano', ano);
      await p.waitForTimeout(50);
      const n = await p.evaluate(() => [...document.querySelectorAll('#gasto svg g')].filter((g) => g.querySelector(':scope > circle') && !g.querySelector(':scope > text.rotulo')).length);
      if (n) sem.push(`${ano}: ${n} ponto(s) sem a sigla`);
    }
    await p.context().close();
    semErros(sem, `${nome}: todo estado aparece com a sigla, em todos os anos`);
  });

  teste('telas', async () => {
    for (const pagina of ['/', '/rj.html', '/metodologia.html']) {
      const p = await abrir(pagina, { viewport: { width: 320, height: 640 }, hasTouch: true });
      ok(await sobra(p) <= 0, `${pagina} em 320 px: nada passa da largura da tela`);
      await p.setViewportSize({ width: 844, height: 390 });
      await p.waitForTimeout(400);
      ok(await sobra(p) <= 0, `${pagina} com o celular deitado: nada passa da largura da tela`);
      // Letra aumentada, com a fonte do sistema e com uma larga: a fonte muda de um aparelho para outro
      await p.addStyleTag({ content: 'html { font-size: 200% !important; } .larga * { font-family: "DejaVu Sans", Verdana, sans-serif !important; }' });
      for (const [fonte, larga] of [['fonte do sistema', false], ['fonte larga', true]]) for (const width of [390, 1280]) {
        await p.evaluate((l) => document.documentElement.classList.toggle('larga', l), larga);
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(400);
        const s = await sobra(p);
        ok(s <= 0, `${pagina} com o texto a 200%, ${fonte}, ${width} px: nada passa da largura da tela${s > 0 ? ` (sobram ${s} px)` : ''}`);
      }
    }
  });

  // Quem aumenta a letra na configuração do navegador, ou usa uma tela pequena, continua vendo as barras dos rankings
  for (const letra of [16, 20, 24, 32]) teste(`letra a ${letra / 16 * 100}%`, async (nome) => {
    const outro = await chromium.launch({ args: [`--blink-settings=defaultFontSize=${letra}`] });
    const erros = [];
    try {
      for (const pagina of ['/', '/rj.html', '/metodologia.html']) {
        const p = await outro.newPage();
        await p.goto(base + pagina, { waitUntil: 'networkidle' });
        // Com uma fonte larga: a do sistema muda de um aparelho para outro
        await p.addStyleTag({ content: '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; }' });
        for (const width of [280, 320, 390, 600, 1024, 1280]) {
          await p.setViewportSize({ width, height: 900 });
          await p.waitForTimeout(400);
          const onde = `${pagina} em ${width} px`, s = await sobra(p);
          if (s > 0) erros.push(`${onde}: a página passa ${s} px da largura da tela`);
          erros.push(...(await p.$$eval('.barras', (quadros) => quadros.flatMap((q) => {
            const barra = Math.max(...[...q.querySelectorAll('.barra')].map((b) => b.getBoundingClientRect().width));
            const passa = Math.max(...[...q.querySelectorAll('.valor')].map((v) => v.getBoundingClientRect().right)) - q.getBoundingClientRect().right;
            return [...(barra < 30 ? [`${q.id}: a maior barra tem ${Math.round(barra)} px`] : []), ...(passa > 1 ? [`${q.id}: o valor passa ${Math.round(passa)} px do quadro`] : [])];
          }))).map((e) => `${onde}, ${e}`));
        }
      }
    } finally { await outro.close(); }
    semErros(erros, `${nome}: as barras aparecem e nada passa da tela`);
  });

  teste('teclado', async (nome) => {
    for (const pagina of ['/', '/rj.html']) {
      const p = await abrir(pagina), erros = [];
      let ultimo = '', paradas = 0;
      for (; paradas < 200; paradas += 1) {
        await p.keyboard.press('Tab');
        // Depois do último link, o foco sai da página
        if (await p.evaluate(() => document.activeElement === document.body)) break;
        const e = await p.evaluate(() => {
          const a = document.activeElement, r = a.getBoundingClientRect(), s = getComputedStyle(a);
          return { rodape: !!a.closest('footer'), nome: a.id || a.textContent.trim().slice(0, 30) || a.tagName, foco: a.matches('.pular') || s.outlineStyle !== 'none' || s.boxShadow !== 'none',
            tapado: !a.closest('.topo') && !a.matches('.pular') && r.height > 1 && r.bottom <= document.querySelector('.topo').getBoundingClientRect().bottom };
        });
        ultimo = e;
        if (!e.foco) erros.push(`${e.nome}: sem contorno de foco`);
        if (e.tapado) erros.push(`${e.nome}: atrás do topo fixo`);
      }
      if (!ultimo.rodape) erros.push(`o foco parou em ${ultimo.nome}, antes do rodapé`);
      semErros(erros, `${nome}, ${pagina}: o Tab passa por ${paradas} controles até o rodapé, com o foco sempre à vista`);
    }
  });

  teste('links internos', async (nome) => {
    const p = await abrir('/'), links = new Set(), erros = [];
    for (const pagina of ['/', '/rj.html', '/metodologia.html']) {
      await p.goto(base + pagina, { waitUntil: 'networkidle' });
      for (const h of await p.$$eval('a[href]', (l) => l.map((a) => a.href))) if (h.startsWith(base)) links.add(h);
    }
    const paginas = Map.groupBy([...links], (l) => l.split('#')[0]);
    for (const [url, lista] of paginas) {
      const r = await p.goto(url, { waitUntil: 'networkidle' });
      if (r.status() >= 400) { erros.push(`${url}: ${r.status()}`); continue; }
      for (const l of lista) {
        const id = decodeURIComponent((l.split('#')[1] || '').split('?')[0]);
        if (id && !(await p.evaluate((i) => !!document.getElementById(i), id))) erros.push(`${l}: a seção não existe`);
      }
    }
    semErros(erros, `${nome}: ${links.size} links levam a páginas e seções que existem`);
  });

  teste('dados fora do ar', async (nome) => {
    for (const pagina of ['/', '/rj.html']) {
      const p = await abrir(pagina, APARELHOS.computador, (q) => q.route('**/dados/**', (r) => r.abort()));
      ok((await p.textContent('#lede')).includes('Não foi possível carregar os dados') && !RUIM.test(await p.innerText('main')), `${nome}, ${pagina}: a página avisa`);
    }
  });

  // Três de cada vez: mais que isso disputa o processador e deixa os tempos instáveis
  const fila = [...testes];
  await Promise.all([1, 2, 3].map(async () => {
    while (fila.length) {
      const [nome, fn] = fila.shift();
      await fn(nome).catch((e) => ok(false, `${nome}: o teste parou no meio: ${e.message.slice(0, 400)}`));
    }
  }));
});
