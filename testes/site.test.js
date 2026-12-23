/* Testes do site no navegador (Playwright + axe-core).

   Abre site/ num servidor local e confere, nas duas páginas (Brasil e RJ), no tema claro, no
   escuro e no celular:
   - cada seção monta o seu gráfico, mapa ou tabela;
   - nenhum erro de JavaScript;
   - nenhum "NaN", "undefined" ou "null" no texto da página;
   - nenhuma violação de acessibilidade (WCAG 2 A e AA) apontada pelo axe-core;
   - os controles principais funcionam (lugar do panorama, estado em destaque, indicadores, municípios,
     ficha de um município, medida do gasto, links compartilháveis).

   Para rodar: cd testes && npm install && npx playwright install chromium && npm test
   Termina com erro se algum teste falhar. */
const fs = require('fs');
const path = require('path');
const { SITE, ok, rodar } = require('./comum.js');

const AXE = fs.readFileSync(process.env.AXE_PATH || require.resolve('axe-core/axe.min.js'), 'utf8');

// O que precisa aparecer em cada seção de cada página depois de carregar
const PRONTO = {
  '/': {
    'destaques do Brasil': '#destaques li',
    'cartões do panorama': '#pn-cartoes .cartao',
    'gráfico do panorama': '#pn-grafico svg path',
    'ranking dos estados': '#es-barras .ref-linha',
    'tabela dos estados': '#es-tabela tr.referencia',
    'evolução dos estados': '#es-grafico svg path',
    'ranking dos municípios': '#mu-barras .barra',
    'tabela dos municípios': '#mu-tabela tbody tr',
    'gasto dos estados': '#ge-grafico svg circle',
  },
  '/rj.html': {
    'destaques do RJ': '#destaques li',
    'cartões da visão geral': '#cartoes .cartao',
    'gráfico da visão geral': '#vg-grafico svg path',
    'gráfico da consulta': '#cs-grafico svg path',
    'mapa': '#rk-mapa svg path',
    'cartões da ação policial': '#ap-cartoes .cartao',
    'gráfico da ação policial': '#ap-grafico svg path',
    'gráfico da elucidação': '#el-grafico svg path',
    'gráfico do gasto do RJ': '#gs-grafico svg rect',
    'tabela do salto de 2022': '#gs-decomposicao tr',
  },
};

async function axe(p, nome) {
  await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  await p.addScriptTag({ content: AXE });
  const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'], resultTypes: ['violations'] })).violations
    .map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`));
  ok(v.length === 0, `${nome}: acessibilidade (axe)${v.length ? '\n      ' + v.join('\n      ') : ''}`);
}

async function textoSemFalhas(p, nome) {
  const ruins = await p.evaluate(() => (document.body.innerText.match(/[^\n]{0,40}\b(NaN|undefined|null|Infinity)\b[^\n]{0,40}/g) || []));
  ok(ruins.length === 0, `${nome}: nenhum NaN, undefined ou null no texto${ruins.length ? ': ' + ruins.slice(0, 3).join(' / ') : ''}`);
}

rodar(async (navegador, base) => {
  const modos = [
    ['claro', { viewport: { width: 1280, height: 900 }, colorScheme: 'light' }],
    ['escuro', { viewport: { width: 1280, height: 900 }, colorScheme: 'dark' }],
    ['celular', { viewport: { width: 390, height: 844 }, colorScheme: 'light', isMobile: true, hasTouch: true }],
  ];
  for (const [pagina, partes] of Object.entries(PRONTO)) for (const [modoBase, opcoes] of modos) {
    const modo = `${pagina === '/' ? 'Brasil' : 'RJ'}, ${modoBase}`;
    const p = await navegador.newPage(opcoes);
    const erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    await p.goto(base + pagina);
    for (const [parte, seletor] of Object.entries(partes)) {
      const achou = await p.waitForSelector(seletor, { state: 'attached', timeout: 15000 }).then(() => true, () => false);
      ok(achou, `${modo}: ${parte}`);
    }
    await textoSemFalhas(p, modo);
    if (modoBase === 'celular') {
      // Menu do celular: as seções ficam atrás de um botão
      ok(!(await p.isVisible('.topo nav')) && await p.isVisible('.menu-botao'), `${modo}: o menu começa fechado`);
      await p.click('.menu-botao');
      ok(await p.isVisible('.topo nav a[href="metodologia.html"]') && await p.getAttribute('.menu-botao', 'aria-expanded') === 'true', `${modo}: o botão abre o menu com todas as seções`);
      await p.keyboard.press('Escape');
      ok(!(await p.isVisible('.topo nav')), `${modo}: Esc fecha o menu`);
    }
    if (modoBase === 'celular' && pagina === '/') {
      // No toque, a dica aparece ao tocar na barra e some ao tocar fora
      const barra = p.locator('#es-barras .trilho').nth(2);
      await barra.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await barra.tap();
      ok(!(await p.$eval('#dica', (d) => d.hidden)), `${modo}: tocar numa barra mostra a dica`);
      await p.locator('#es-leitura').tap();
      ok(await p.$eval('#dica', (d) => d.hidden), `${modo}: tocar fora esconde a dica`);
    }
    if (modoBase === 'claro') {
      // "Pular para o conteúdo" leva o foco ao conteúdo principal
      await p.evaluate(() => window.scrollTo(0, 0)); await p.focus('.pular'); await p.keyboard.press('Enter');
      ok(await p.evaluate(() => document.activeElement.id) === 'conteudo', `${modo}: "Pular para o conteúdo" leva o foco ao conteúdo`);
    }

    if (pagina === '/rj.html' && modoBase === 'claro') {
      // Visão geral do RJ: todos os indicadores
      for (const k of await p.$$eval('#vg-indicador option', (os) => os.map((o) => o.value))) {
        await p.selectOption('#vg-indicador', k);
        ok(await p.locator('#vg-grafico svg path').count() > 0, `RJ: indicador da visão geral "${k}"`);
      }
      await textoSemFalhas(p, 'RJ, depois de trocar os indicadores');
      // Consulta: área sem acento, área que não existe e o limite de cinco áreas
      await p.fill('#cs-busca', 'niteroi'); await p.press('#cs-busca', 'Enter');
      ok((await p.textContent('#cs-fichas')).includes('Niterói'), 'RJ: a consulta acha a área sem acento');
      await p.fill('#cs-busca', 'Lugar Nenhum'); await p.press('#cs-busca', 'Enter');
      ok((await p.textContent('#cs-erro')).includes('Nenhuma área') && await p.isVisible('#cs-erro'), 'RJ: a consulta avisa quando não acha a área');
      for (const t of ['macae', 'japeri', 'saquarema']) { await p.fill('#cs-busca', t); await p.press('#cs-busca', 'Enter'); }
      ok((await p.textContent('#cs-erro')).includes('saiu para entrar'), 'RJ: a consulta avisa qual área saiu ao passar de cinco');
    }

    if (pagina === '/' && modoBase === 'claro') {
      // Panorama: indicador que nem todos os estados informam (o Brasil fica sem total)
      await p.selectOption('#pn-indicador', 'mortes_esclarecer');
      ok((await p.textContent('#pn-leitura')).includes('nem todos os estados informam'), 'Brasil: o panorama avisa quando o país não tem o total');
      await p.selectOption('#pn-indicador', 'mvi');
      // Panorama: um estado e todos os indicadores
      await p.selectOption('#pn-lugar', 'BA');
      ok((await p.textContent('#pn-leitura')).startsWith('Bahia'), 'Brasil: o panorama troca para o estado escolhido');
      // O estado escolhido numa seção vale para as outras
      await p.waitForFunction(() => document.querySelector('#mu-leitura').textContent.includes('Bahia'));
      // Os anos em branco das mortes violentas têm explicação nos dois gráficos
      ok((await p.textContent('#pn-leitura')).includes('em branco em 2018 e 2019') && (await p.textContent('#es-falhas')).startsWith('Bahia fica sem dado em 2018 e 2019'),
        'Brasil: os gráficos explicam os anos em branco da Bahia');
      ok(await p.$eval('#es-uf', (x) => x.value) === 'BA' && await p.$eval('#ge-uf', (x) => x.value) === 'BA' && await p.$eval('#mu-uf', (x) => x.value) === 'BA',
        'Brasil: o estado escolhido no panorama vale para estados, municípios e gasto');
      for (const k of await p.$$eval('#pn-indicador option', (os) => os.map((o) => o.value))) {
        await p.selectOption('#pn-indicador', k);
        ok(await p.locator('#pn-grafico svg path').count() > 0, `Brasil: indicador do panorama "${k}"`);
      }
      // Municípios: um estado, todos os indicadores, e a ficha de um município
      await p.selectOption('#mu-uf', 'MG');
      await p.waitForFunction(() => document.querySelector('#mu-leitura').textContent.includes('Minas Gerais'));
      for (const k of await p.$$eval('#mu-indicador option', (os) => os.map((o) => o.value))) {
        await p.selectOption('#mu-indicador', k);
        ok(await p.locator('#mu-tabela tbody tr').count() > 100, `Brasil: municípios de MG, indicador "${k}"`);
      }
      await p.selectOption('#mu-indicador', 'homicidio');
      await p.fill('#mu-busca', '');
      await p.type('#mu-busca', 'belo horizonte');
      await p.waitForSelector('#mu-busca + .sugestoes li[role="option"]');
      await p.press('#mu-busca', 'Enter');
      await p.waitForFunction(() => document.querySelector('#mu-ficha').textContent.startsWith('Belo Horizonte'));
      ok((await p.textContent('#mu-ficha')).startsWith('Belo Horizonte (MG)'), 'Brasil: a ficha do município abre');
      ok((await p.evaluate(() => location.hash)).includes('mun=3106200'), 'Brasil: o link da consulta guarda o município');
      await textoSemFalhas(p, 'Brasil, depois de trocar panorama e municípios');
      // Busca do topo: acha qualquer município, sem acento, e abre o estado dele
      await p.type('#busca-cidade', 'sao goncalo rn');
      await p.waitForSelector('#busca-cidade + .sugestoes li[role="option"]');
      ok((await p.textContent('#busca-cidade + .sugestoes li[role="option"]')).startsWith('São Gonçalo do Amarante (RN)'), 'Brasil: a busca do topo acha o município sem acento e com a sigla');
      await p.press('#busca-cidade', 'Enter');
      await p.waitForFunction(() => document.querySelector('#mu-ficha').textContent.startsWith('São Gonçalo do Amarante (RN)'));
      ok(await p.$eval('#mu-uf', (x) => x.value) === 'RN' && await p.$eval('#pn-lugar', (x) => x.value) === 'RN', 'Brasil: a busca do topo abre o município e leva as seções ao estado dele');
      await p.fill('#busca-cidade', 'xyzw');
      await p.waitForSelector('#busca-cidade + .sugestoes li.vazio');
      ok(true, 'Brasil: a busca avisa quando não acha nada');
      // Sair do campo e voltar logo em seguida não fecha a lista
      await p.evaluate(() => { const c = document.querySelector('#busca-cidade'); c.blur(); c.focus(); });
      await p.waitForTimeout(250);
      ok(await p.isVisible('#busca-cidade + .sugestoes li.vazio'), 'Brasil: a lista da busca continua aberta para quem volta logo ao campo');
      await p.press('#busca-cidade', 'Escape');
      // Estados: trocar o estado em destaque muda a leitura e o link
      // Cartão do município: diz qual é o indicador, situa a taxa e deixa trocar o indicador ali mesmo
      const fichaMun = () => p.textContent('#mu-ficha');
      ok(/homicídio doloso .* em \d{4}, ou .*por 100 mil habitantes.*\. A taxa do estado foi [\d,]+, e a do Brasil, [\d,]+\./.test(await fichaMun()), 'Brasil: o cartão do município diz o indicador e compara com o Brasil');
      ok(/a taxa de homicídio doloso .*(subiu|caiu|mudou|mudar|zero).* entre \d{4} e \d{4}/.test(await fichaMun()) && /(está|ficou) (acima|abaixo|perto) da do Brasil/.test(await fichaMun()), 'Brasil: o cartão do município diz se a taxa subiu ou caiu e se está acima do Brasil');
      await p.selectOption('#mu-ficha-indicador', 'transito');
      ok((await fichaMun()).includes('trânsito') && await p.$eval('#mu-indicador', (s) => s.value) === 'transito', 'Brasil: trocar o indicador no cartão do município vale para a seção');
      await p.selectOption('#mu-indicador', 'mortes_violentas');
      ok(await p.$eval('#mu-ficha-indicador', (s) => s.value) === 'mortes_violentas', 'Brasil: trocar o indicador no alto da seção vale para o cartão');
      // O gráfico de evolução abre sem estados marcados, e só entram os que a pessoa adiciona
      const fichas = () => p.$$eval('#es-fichas li', (xs) => xs.map((x) => x.querySelector('span:not(.cor)').textContent).join());
      const abertura = await p.evaluate(() => document.querySelector('#es-uf').value) || '';
      ok(!(await p.$('#es-fichas button')), 'Brasil: a evolução dos estados abre sem estados de comparação marcados');
      await p.selectOption('#es-add', 'CE');
      await p.click('#es-adicionar');
      ok((await fichas()).endsWith('Brasil,Ceará'), 'Brasil: adicionar um estado põe a linha dele na evolução');
      await p.click('#es-fichas button');
      ok((await fichas()).endsWith('Brasil') && await p.$eval('#es-uf', (s) => s.value) === abertura, 'Brasil: tirar o estado deixa só o Brasil');
      const antes = await p.textContent('#es-leitura');
      await p.selectOption('#es-uf', 'SP');
      ok((await p.textContent('#es-leitura')) !== antes && (await p.textContent('#es-leitura')).includes('São Paulo'), 'Brasil: trocar o estado em destaque atualiza a leitura');
      ok((await p.evaluate(() => location.hash)).includes('uf=SP'), 'Brasil: o link da comparação guarda o estado');
      // Todos os indicadores dos estados desenham sem erro
      // (o ranking tem uma barra para cada estado que informou o ano mais recente)
      const estados = await p.evaluate(() => fetch('dados/estados.json').then((r) => r.json()));
      for (const k of await p.$$eval('#es-indicador option', (os) => os.map((o) => o.value))) {
        await p.selectOption('#es-indicador', k);
        const comDado = estados.ufs.filter((u) => u.valores[k].at(-1) !== null).length;
        ok(comDado > 0 && await p.locator('#es-barras .barra').count() === comDado, `Brasil: indicador dos estados "${k}"`);
      }
      await textoSemFalhas(p, 'Brasil, depois de trocar os indicadores dos estados');
      // Sem estado em destaque, a leitura fala do Brasil
      await p.selectOption('#es-uf', '');
      ok((await p.textContent('#es-leitura')).includes('Brasil:'), 'Brasil: sem estado em destaque, a leitura dos estados fala do Brasil');
      // Os três indicadores de mortes violentas: o total, sem as causadas por agentes do Estado, e só elas
      ok((await p.$$eval('#es-indicador option', (os) => os.slice(0, 3).map((o) => o.value))).join() === 'mvi,mvi_sem_intervencao,morte_intervencao', 'Brasil: os três indicadores de mortes violentas abrem a lista');
      await p.selectOption('#es-indicador', 'morte_intervencao');
      ok(/\d+% das mortes violentas intencionais/.test(await p.textContent('#es-leitura')) && (await p.textContent('#es-tabela')).includes('Parte das mortes violentas'),
        'Brasil: as mortes por agentes do Estado mostram a parte no total');
      await p.selectOption('#es-indicador', 'mvi_sem_intervencao');
      await p.selectOption('#es-ano', '2018');
      ok(!(await p.textContent('#es-barras')).includes('sem as mortes por policiais'), 'Brasil: sem as mortes por policiais na conta, os estados que não as informaram entram no ranking');
      // Ano sem as mortes por intervenção: o estado fica sem posição; números frágeis levam asterisco e nota
      await p.selectOption('#es-indicador', 'mvi');
      await p.selectOption('#es-ano', '2018');
      const barras = await p.textContent('#es-barras');
      ok((barras.match(/sem as mortes por policiais/g) || []).length === 3, 'Brasil: em 2018, três estados ficam fora do ranking de mortes violentas');
      ok(barras.includes('*') && (await p.textContent('#es-cautela')).includes('mortes a esclarecer'), 'Brasil: estados com muitas mortes a esclarecer têm asterisco e nota');
      await p.selectOption('#es-indicador', 'latrocinio');
      ok(await p.$eval('#es-cautela', (e) => e.hidden), 'Brasil: sem asterisco, a nota some');
      // Gasto dos estados: a medida com prisões é a padrão; as outras e o estado em destaque
      ok(await p.$eval('#ge-medida', (e) => e.value) === 'prisoes' && await p.locator('#ge-grafico svg circle.parcial').count() >= 1,
        'Brasil: o gasto abre com as prisões e marca os antigos territórios');
      await p.selectOption('#ge-medida', 'total');
      const anoGasto = estados.anos.indexOf(+await p.$eval('#ge-ano', (s) => s.value));
      const comGasto = estados.ufs.filter((u) => u.sigla !== 'DF' && u.gasto.total[anoGasto] !== null && u.valores.mvi[anoGasto] !== null).length;
      ok(comGasto >= 20 && await p.locator('#ge-grafico svg circle[r="14"]').count() === comGasto, 'Brasil: gasto total tem um ponto para cada estado com gasto e mortes');
      await p.selectOption('#ge-uf', 'BA');
      ok((await p.textContent('#ge-leitura')).includes('Bahia'), 'Brasil: o estado em destaque no gasto muda a leitura');
      ok(!(await p.textContent('#ge-tabela')).includes('0,00 (0%)'), 'Brasil: aposentadorias muito pequenas não aparecem como 0,00');
      // Estado e ano sem dado por município: aviso, sem barras nem título
      await p.selectOption('#mu-uf', 'DF');
      await p.waitForFunction(() => document.querySelector('#mu-ano option'));
      await p.selectOption('#mu-indicador', 'mandados');
      ok((await p.textContent('#mu-leitura')).includes('não tem') && await p.locator('#mu-barras .barra').count() === 0 && await p.$eval('#mu-titulo-barras', (e) => e.hidden),
        'Brasil: estado sem dado por município mostra o aviso no lugar das barras');
      // Os estados vêm em ordem alfabética (Pará antes de Paraíba e de Paraná)
      const ufs = await p.$$eval('#mu-uf option', (os) => os.slice(1).map((o) => o.textContent));
      ok(ufs.join() === [...ufs].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(), 'Brasil: estados em ordem alfabética');
      // Link compartilhado abre a comparação pedida (about:blank antes, para recarregar a página)
      await p.goto('about:blank');
      await p.goto(base + '/#estados?uf=MG&ind=fuzis&ano=2024&com=RJ');
      await p.waitForSelector('#es-barras .ref-linha', { state: 'attached' });
      ok(await p.$eval('#es-uf', (s) => s.value) === 'MG' && await p.$eval('#es-indicador', (s) => s.value) === 'fuzis' && await p.$eval('#es-ano', (s) => s.value) === '2024',
        'Brasil: o link #estados?uf=MG&ind=fuzis&ano=2024 abre essa comparação');
      await p.waitForFunction(() => document.querySelector('#mu-leitura').textContent.includes('Minas Gerais'));
      ok(await p.$eval('#pn-lugar', (s) => s.value) === 'MG' && await p.$eval('#mu-uf', (s) => s.value) === 'MG', 'Brasil: o estado do link vale para as outras seções');
      // Quem ainda não informou os meses recentes não aparece com queda: a série para antes, com aviso
      const atrasada = await p.evaluate(async () => {
        const M = await (await fetch('dados/estados_mensal.json')).json();
        for (const [uf, d] of Object.entries(M.ufs)) for (const [k, s] of Object.entries(d)) if (s.at(-1) == null && s.at(-13) != null && s.at(-14) != null) return [uf, k];
        return null;
      });
      if (atrasada) {
        await p.selectOption('#pn-lugar', atrasada[0]);
        await p.selectOption('#pn-indicador', atrasada[1]);
        ok(/ainda não foram informados|não informou todos os meses recentes/.test(await p.textContent('#pn-leitura')), `Brasil: aviso de meses não informados (${atrasada.join(' ')})`);
      }
      // Estado com registros incompletos no Sinesp: fora das posições no ano, e sem "queda" falsa no panorama
      const falho = await p.evaluate(async () => {
        const [E, M] = await Promise.all(['estados', 'estados_mensal'].map(async (n) => (await fetch(`dados/${n}.json`)).json()));
        const [uf, anos] = Object.entries(E.incompletos)[0] || [];
        return uf ? { uf, ano: Object.keys(anos).at(-1), recente: (M.incompletos[uf] || []).some((m) => M.meses.slice(-24).includes(m)) } : null;
      });
      // Picos e zeros que não combinam com os outros anos do município levam um aviso
      const estranho = await p.evaluate(async () => {
        const u = await import('./js/util.js'), achados = {};
        for (const uf of ['SP', 'PR']) {
          const D = await (await fetch(`dados/municipios/${uf}.json`)).json();
          D.anos.forEach((ano, i) => {
            const lista = D.municipios.filter((m) => m.populacao[i] >= 20000 && m.valores.tentativa_homicidio[i] != null);
            const lider = [...lista].sort((a, b) => b.valores.tentativa_homicidio[i] / b.populacao[i] - a.valores.tentativa_homicidio[i] / a.populacao[i])[0];
            if (lider && u.picoSuspeito(lider.valores.tentativa_homicidio, i)) achados.pico ??= [uf, ano, lider.cod, lider.nome];
            const zero = lista.find((m) => u.zeroSuspeito(m.valores.tentativa_homicidio, i));
            if (zero) achados.zero ??= [uf, ano, zero.cod, zero.nome];
          });
        }
        return achados;
      });
      for (const [tipo, frase] of [['pico', 'muito acima dos outros anos'], ['zero', 'deve ser falta de registro']]) {
        if (!estranho[tipo]) continue;
        const [uf, ano, cod, nome] = estranho[tipo];
        await p.goto('about:blank');
        await p.goto(base + `/#municipios?uf=${uf}&ind=tentativa_homicidio&ano=${ano}&min=20000&mun=${cod}`);
        await p.waitForFunction((n) => document.querySelector('#mu-ficha').textContent.startsWith(n), nome);
        const [cartao, lista] = [await p.textContent('#mu-ficha'), await p.textContent(tipo === 'pico' ? '#mu-aviso' : '#mu-leitura')];
        ok(cartao.includes(frase) && !/subiu|caiu|do Brasil\. Foram/.test(cartao) && lista.includes(frase), `Brasil: ${tipo} estranho de ${nome} (${ano}) leva aviso, sem dizer que subiu ou caiu`);
      }
      if (falho) {
        await p.goto('about:blank');
        await p.goto(base + `/#estados?uf=${falho.uf}&ind=mvi&ano=${falho.ano}`);
        await p.waitForFunction(() => document.querySelector('#mu-leitura').textContent.includes('só parte dos registros'));
        // O número do Brasil leva o aviso de que soma só os registros disponíveis
        ok((await p.textContent('#es-leitura')).includes('total do Brasil fica um pouco abaixo do real'), 'Brasil: o número nacional do ano avisa dos registros incompletos');
        ok(!falho.recente || (await p.isVisible('#nota-brasil') && (await p.textContent('#nota-brasil')).includes('abaixo do real')), 'Brasil: o topo da página avisa dos registros incompletos');
        ok((await p.textContent('#es-leitura')).includes('só parte dos registros') && (await p.textContent('#es-barras')).includes('registros incompletos'),
          `Brasil: ${falho.uf} ${falho.ano} fica fora das posições, com o motivo`);
        const cartoes = await p.$$eval('#pn-cartoes .variacao', (xs) => xs.map((x) => x.textContent));
        if (falho.recente) {
          ok(cartoes.length === 8 && cartoes.every((t) => /registros incompletos|sem dado: o estado não informou/.test(t) && !/queda|alta/.test(t))
            && (await p.textContent('#pn-leitura')).includes('Não dá para comparar') && await p.$('#pn-grafico .faixa'),
          `Brasil: panorama de ${falho.uf} sem queda nem alta, com o trecho incompleto marcado`);
        }
        await p.selectOption('#pn-lugar', 'BR');
        await p.selectOption('#pn-indicador', 'mvi');
        ok((await p.textContent('#mu-leitura')).includes('A taxa do Brasil foi'), 'Brasil: a taxa do país continua mesmo com um estado em branco');
      }
      await p.goto(base + '/');
      await p.waitForSelector('#ge-grafico svg circle', { state: 'attached' });
    }
    const imagem = await p.$eval('meta[property="og:image"]', (m) => m.content);
    ok(imagem.startsWith('https://') && (await p.request.get(base + new URL(imagem).pathname)).ok(), `${modo}: imagem de compartilhamento com endereço completo e arquivo no site`);
    // Página curta: listas cortadas com um botão que abre e fecha, e explicações fechadas
    const lista = await p.$('#es-barras') ? '#es-barras' : '#rk-barras';
    const visiveis = () => p.$$eval(`${lista} .nome`, (ns) => ns.filter((n) => n.getClientRects().length).length);
    const antesDe = await visiveis(), total = await p.locator(`${lista} .nome`).count();
    ok(antesDe < total, `${modo}: a lista mostra ${antesDe} de ${total}`);
    ok(await p.$$eval('.recolhe', (ds) => ds.length > 0 && ds.every((d) => !d.open)), `${modo}: explicações fechadas`);
    const botao = p.locator(`${lista} + .ver-mais`);
    await botao.click();
    ok(await visiveis() === total && await botao.getAttribute('aria-expanded') === 'true', `${modo}: o botão abre a lista toda`);
    await botao.click();
    ok(await visiveis() === antesDe && await botao.getAttribute('aria-expanded') === 'false', `${modo}: o botão fecha a lista de novo`);
    // Impressão: a lista sai inteira, sem o botão, e as barras mantêm a cor
    await p.emulateMedia({ media: 'print' });
    ok(await visiveis() === total && !(await botao.isVisible()), `${modo}: na impressão, a lista sai inteira`);
    ok(await p.$eval(`${lista} .barra`, (e) => getComputedStyle(e).printColorAdjust) === 'exact', `${modo}: na impressão, as barras mantêm a cor`);
    ok(await p.evaluate(() => getComputedStyle(document.documentElement).colorScheme) !== 'dark' && await p.$eval('h1', (e) => getComputedStyle(e).color.match(/\d+/g).slice(0, 3).every((c) => +c < 100)), `${modo}: na impressão, o texto é escuro`);
    await p.emulateMedia({ media: 'screen' });
    // O caminho para a página do RJ não pode ficar só dentro de uma explicação fechada
    if (lista === '#es-barras') ok(await p.locator('#estados > .sub a[href="rj.html"]').isVisible(), `${modo}: link para a página do RJ à vista`);
    ok((await p.textContent('.independente')).includes('sem vínculo com o governo'), `${modo}: o topo avisa que o site não é oficial`);
    await axe(p, modo);
    ok(erros.length === 0, `${modo}: nenhum erro de JavaScript${erros.length ? ': ' + erros.slice(0, 3).join(' / ') : ''}`);
    await p.close();
  }
  // Internet falhando: nunca mostrar os números de um lugar com o nome de outro, e poder tentar de novo
  const f = await navegador.newPage();
  let fora = true;
  await f.route(/municipios\/(BA|indice)\.json/, (r) => (fora ? r.abort() : r.continue()));
  await f.goto(base + '/');
  await f.waitForSelector('#mu-barras .barra');
  await f.type('#busca-cidade', 'salvador');
  await f.waitForSelector('#busca-cidade + .sugestoes li.vazio');
  await f.selectOption('#mu-uf', 'BA');
  await f.waitForSelector('#mu-leitura button');
  const semLista = async () => !(await f.isVisible('#mu-barras')) && !(await f.isVisible('#mu-grafico')) && (await f.textContent('#mu-leitura')).includes('Bahia');
  ok(await semLista(), 'falha ao carregar um estado: avisa e esconde os números do lugar anterior');
  await f.selectOption('#mu-ano', { index: 1 });
  await f.waitForTimeout(200);
  ok(await semLista(), 'falha ao carregar um estado: trocar o ano não mostra os números de outro lugar');
  fora = false;
  await f.click('#mu-leitura button');
  await f.waitForSelector('#mu-barras .barra');
  ok(/Bahia/.test(await f.textContent('#mu-leitura')) && await f.isVisible('#mu-grafico svg') && (await f.textContent('#mu-ficha')).startsWith('Salvador (BA)'), 'falha ao carregar um estado: "Tentar de novo" carrega');
  await f.fill('#busca-cidade', 'salvador');
  await f.waitForSelector('#busca-cidade + .sugestoes li[role="option"]');
  ok(true, 'busca de cidade: volta a funcionar depois de uma falha');
  // Internet lenta: diz que está carregando, em vez de deixar o lugar anterior sem aviso
  await f.route(/municipios\/PA\.json/, async (r) => { await new Promise((z) => setTimeout(z, 1200)); await r.continue(); });
  await f.selectOption('#mu-uf', 'PA');
  await f.waitForSelector('#municipios.carregando');
  ok((await f.textContent('#mu-leitura')).includes('Carregando os municípios (Pará)'), 'internet lenta: avisa que o estado está carregando');
  await f.waitForSelector('#municipios:not(.carregando)');
  ok((await f.textContent('#mu-leitura')).includes('Pará: entre os'), 'internet lenta: o estado aparece quando chega');
  await f.close();
  // A lista do que baixar em paralelo, no <head>, tem todos os módulos que a página importa
  const modulos = (arq, vistos = new Set()) => {
    if (vistos.has(arq)) return vistos;
    vistos.add(arq);
    for (const [, m] of fs.readFileSync(path.join(SITE, arq), 'utf8').matchAll(/from '(\.[^']+)'/g)) modulos(path.posix.join(path.posix.dirname(arq), m), vistos);
    return vistos;
  };
  for (const [pagina, inicio] of [['index.html', 'js/brasil.js'], ['rj.html', 'js/rj.js']]) {
    const lista = [...fs.readFileSync(path.join(SITE, pagina), 'utf8').matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((x) => x[1]);
    ok(lista.sort().join() === [...modulos(inicio)].sort().join(), `${pagina}: a lista de módulos no <head> está completa`);
  }
  // A página não pula enquanto carrega: o espaço da abertura e dos destaques fica guardado.
  // O limite tem folga (sem o espaço guardado passa de 0,5 no celular): os textos mudam com os dados
  for (const pagina of ['/', '/rj.html']) for (const [largura, altura] of [[390, 844], [820, 1100], [1100, 1200], [1366, 768]]) {
    const c = await navegador.newPage({ viewport: { width: largura, height: altura } });
    await c.addInitScript(() => {
      window.pulo = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.pulo += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await c.route(/dados\/estado/, async (r) => { await new Promise((z) => setTimeout(z, 300)); await r.continue(); });
    await c.goto(base + pagina);
    await c.waitForSelector('#destaques li');
    await c.waitForTimeout(400);
    const pulo = await c.evaluate(() => window.pulo);
    ok(pulo < 0.2, `${pagina} em ${largura} px: a página não pula ao carregar (${pulo.toFixed(3)})`);
    await c.close();
  }
  // Embaixo de cada gráfico: a fonte, a cobertura e a data da conferência, para qualquer indicador
  const dataConf = /Gerada em (\S+),/.exec(fs.readFileSync(path.join(SITE, 'conferencia.txt'), 'utf8'))[1];
  const UFS = JSON.parse(fs.readFileSync(path.join(SITE, 'dados/estados.json'), 'utf8'));
  for (const [pagina, ids] of [['/', ['pn', 'es', 'mu', 'ge']], ['/rj.html', ['vg', 'cs', 'rk', 'ap', 'gs']]]) {
    const f = await navegador.newPage({ viewport: { width: 1200, height: 900 } });
    await f.goto(base + pagina);
    await f.waitForFunction((l) => l.every((i) => document.querySelector(`#${i}-fonte`).textContent), ids);
    await f.waitForFunction(() => document.querySelector('.conferido').textContent);
    const linhas = await f.$$eval('.fonte', (l) => l.map((x) => x.textContent));
    ok(linhas.length === ids.length && linhas.every((t) => /^Fonte: .+ Cobertura.+\. Dados conferidos em /.test(t) && t.includes(dataConf)),
      `${pagina}: cada gráfico diz a fonte, a cobertura e a data da conferência`);
    if (pagina === '/') {
      const erradas = [];
      for (const k of Object.keys(UFS.indicadores)) {
        await f.selectOption('#es-indicador', k);
        const n = UFS.ufs.filter((u) => u.valores[k][UFS.anos.length - 1] != null).length;
        if (!(await f.textContent('#es-fonte')).includes(`: ${n} dos 27 estados`)) erradas.push(k);
      }
      ok(!erradas.length, `cobertura dos estados igual à dos dados em todos os indicadores ${erradas.join(', ')}`);
      ok((await f.textContent('#mu-titulo-barras')).includes('sem as mortes causadas por policiais'), 'ranking dos municípios diz que não conta as mortes causadas por policiais');
    }
    await f.close();
  }
  // Link direto para uma seção: abre no lugar certo mesmo se o navegador não segurar a posição da página
  // enquanto os dados chegam, e solta a página assim que o visitante rola
  for (const [link, alvo] of [['/#estados', '#estados'], ['/#gasto', '#gasto'], ['/#projeto', '#projeto'], ['/#estados?uf=SP&ind=mvi', '#estados'],
    ['/#municipios?uf=SP&mun=3550308&ver=ficha', '#mu-ficha-painel'], ['/rj.html#ranking', '#ranking'], ['/rj.html#gasto', '#gasto'], ['/rj.html#consulta?indicador=estupro', '#consulta']]) {
    const l = await navegador.newPage({ viewport: { width: 390, height: 844 } });
    await l.addInitScript(() => new MutationObserver((m, o) => {
      if (!document.head) return;
      document.head.append(Object.assign(document.createElement('style'), { textContent: '* { overflow-anchor: none !important; }' }));
      o.disconnect();
    }).observe(document, { childList: true, subtree: true }));
    await l.goto(base + link, { waitUntil: 'networkidle' });
    await l.waitForTimeout(400);
    const topo = await l.$eval(alvo, (e) => Math.round(e.getBoundingClientRect().top));
    const noFim = await l.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2); // no fim da página não há mais o que rolar
    await l.mouse.wheel(0, -500);
    await l.waitForTimeout(400);
    const depois = await l.evaluate((s) => { document.querySelector('.intro').append(Object.assign(document.createElement('p'), { textContent: 'x' })); return document.querySelector(s).getBoundingClientRect().top; }, alvo);
    ok(topo >= 0 && (topo < 120 || (noFim && topo < 600)) && depois > topo + 300, `${link}: abre na seção (${topo} px do topo) e deixa rolar`);
    await l.close();
  }
  // Rolar pela barra ou pela busca do navegador (sem roda, toque nem tecla) também solta a página
  const barra = await navegador.newPage({ viewport: { width: 1200, height: 800 } });
  await barra.goto(`${base}/#gasto`, { waitUntil: 'networkidle' });
  await barra.waitForTimeout(400);
  await barra.evaluate(() => scrollTo({ top: 300, behavior: 'instant' }));
  await barra.waitForTimeout(200);
  await barra.setViewportSize({ width: 1000, height: 800 });
  await barra.waitForTimeout(500);
  const ficou = await barra.evaluate(() => Math.round(scrollY));
  ok(ficou < 600, `rolar pela barra e mudar a janela não puxa de volta para a seção do link (${ficou})`);
  await barra.close();
  // Quem recarrega ou volta de outra página fica onde estava, mesmo com os dados chegando depois
  for (const pagina of ['/', '/#gasto', '/rj.html', '/rj.html#gasto']) {
    const r = await navegador.newPage({ viewport: { width: 390, height: 844 } });
    const y = () => r.evaluate(() => Math.round(scrollY));
    await r.goto(base + pagina, { waitUntil: 'networkidle' });
    await r.mouse.wheel(0, pagina.includes('#') ? -700 : 2500);
    await r.waitForTimeout(500);
    const antes = await y();
    await r.reload({ waitUntil: 'networkidle' });
    await r.waitForTimeout(400);
    const recarregou = await y();
    await r.goto(`${base}/metodologia.html`);
    await r.goBack({ waitUntil: 'networkidle' });
    await r.waitForTimeout(400);
    const voltou = await y();
    ok(antes > 500 && Math.abs(recarregou - antes) < 60 && Math.abs(voltou - antes) < 60, `${pagina}: recarregar e voltar mantêm o lugar (${antes}, ${recarregou}, ${voltou})`);
    await r.close();
  }
  // No celular, tudo o que se toca tem pelo menos 24 px (o mínimo da WCAG 2.2), menos os links no meio de um texto
  for (const pagina of ['/', '/rj.html', '/metodologia.html']) {
    const d = await navegador.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await d.goto(base + pagina);
    if (pagina !== '/metodologia.html') await d.waitForSelector(pagina === '/' ? '#ge-grafico svg circle' : '#ap-grafico svg path', { state: 'attached' });
    const baixos = await d.evaluate(() => [...document.querySelectorAll('button, select, input, summary, .indice-doc a, .destaque-item a')].filter((e) => e.offsetParent).map((e) => {
      const c = (e.type === 'radio' && e.closest('label') || e).getBoundingClientRect();
      return c.width < 24 || c.height < 24 ? `${e.id || e.textContent.trim().slice(0, 30)} ${Math.round(c.width)}x${Math.round(c.height)}` : '';
    }).filter(Boolean));
    ok(!baixos.length, `${pagina} no celular: botões e campos com tamanho para o dedo${baixos.length ? ': ' + baixos.slice(0, 5).join(', ') : ''}`);
    await d.close();
  }
  // RJ: a visão geral não espera o arquivo das áreas, e uma parte que falha não derruba as outras
  const r = await navegador.newPage();
  let soltar;
  const espera = new Promise((z) => { soltar = z; });
  await r.route(/areas\.json/, async (x) => { await espera; await x.continue(); });
  await r.goto(base + '/rj.html');
  await r.waitForSelector('#vg-grafico svg path', { state: 'attached' });
  ok((await r.textContent('#consulta > .aviso')) === 'Carregando…' && await r.$eval('#cs-indicador', (e) => !!e.closest('[inert]')), 'RJ: a visão geral aparece antes, e a consulta avisa que está carregando');
  soltar();
  await r.waitForSelector('#cs-grafico svg path', { state: 'attached' });
  ok(!(await r.$('#consulta > .aviso')) && !(await r.$('.secao > [inert]')), 'RJ: a consulta fica pronta quando os dados chegam');
  await r.route(/(areas|gasto)\.json/, (x) => x.abort());
  await r.reload();
  await r.waitForSelector('#vg-grafico svg path', { state: 'attached' });
  await r.waitForSelector('#gasto.sem-dados', { state: 'attached' });
  await r.waitForSelector('#ranking.sem-dados', { state: 'attached' });
  ok((await r.textContent('#ranking > .aviso')).includes('Não foi possível') && !(await r.isVisible('#cs-indicador')) && (await r.textContent('#ap-cartoes')).includes('Não foi possível'), 'RJ: a parte que falha avisa e some, e a visão geral continua');
  await r.close();
  // Sem JavaScript: explica, em vez de ficar em "Carregando"
  const sj = await navegador.newContext({ javaScriptEnabled: false });
  for (const pagina of ['/', '/rj.html']) {
    const s = await sj.newPage();
    await s.goto(base + pagina);
    ok(await s.isVisible('noscript p') && !(await s.isVisible('#lede')) && !(await s.isVisible('#busca-cidade')), `${pagina} sem JavaScript: aviso no lugar de "Carregando"`);
  }
  await sj.close();
  const m = await navegador.newPage();
  await m.goto(base + '/metodologia.html');
  ok((await m.locator('h2').count()) >= 10, 'metodologia: página com as seções');
  await axe(m, 'metodologia');
});
