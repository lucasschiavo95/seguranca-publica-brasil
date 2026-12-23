/* Os números que a página mostra, em todas as combinações de escolhas.

   Para cada combinação de lugar, indicador e ano, refaz a conta a partir de site/dados/, sem usar o
   código do site, e confere se o texto da página traz o mesmo resultado:
   - Brasil: ranking dos estados, estado em destaque, panorama, municípios e gasto;
   - RJ: visão geral e ranking das áreas;
   - os arquivos CSV dos estados e da consulta, linha a linha.

   Os valores esperados saem dos dados: quando eles são atualizados, os testes acompanham.
   Para rodar só este arquivo: cd testes && npm run numeros */
const fs = require('fs');
const { ok, semErros, rodar, dados, f0, f1, f2, RUIM } = require('./comum.js');

const soma = (xs) => (xs.some((x) => x == null) ? null : xs.reduce((a, b) => a + b, 0));
const ultimos12 = (s, antes = 0) => (s.length - antes < 12 ? null : soma(s.slice(s.length - antes - 12, s.length - antes)));
const taxa = (n, pop) => (n == null || !pop ? null : n / pop * 1e5);
// O maior de uma lista; no empate, o primeiro
const maior = (xs, valor) => xs.reduce((a, b) => (a == null || valor(b) > valor(a) ? b : a), null);

rodar(async (navegador, base) => {
  const abrir = async (pagina, pronto) => {
    const p = await navegador.newPage({ viewport: { width: 1200, height: 900 }, acceptDownloads: true });
    p.erros = [];
    p.on('pageerror', (e) => p.erros.push(String(e)));
    await p.goto(base + pagina, { waitUntil: 'networkidle' });
    await p.waitForSelector(pronto, { state: 'attached' });
    return p;
  };
  // Passa por todas as combinações dos seletores e devolve, para cada uma, os valores e os textos dos alvos
  const varrer = (p, seletores, alvos) => p.evaluate(({ seletores, alvos }) => {
    const campos = seletores.map((s) => document.querySelector(s)), saida = [];
    const passo = (k) => {
      if (k === campos.length) {
        saida.push({ v: campos.map((c) => c.value), t: alvos.map((a) => document.querySelector(a).textContent) });
        return;
      }
      for (const valor of [...campos[k].options].map((o) => o.value)) {
        campos[k].value = valor;
        campos[k].dispatchEvent(new Event('change', { bubbles: true }));
        passo(k + 1);
      }
    };
    passo(0);
    return saida;
  }, { seletores, alvos });
  // Confere cada combinação: conta(valores, textos) devolve os trechos que o primeiro texto precisa ter
  const conferir = (nome, combinacoes, minimo, conta) => {
    const erros = [];
    for (const { v, t } of combinacoes) {
      const onde = v.join(' / ');
      if (!t[0].trim()) erros.push(`${onde}: texto vazio`);
      for (const x of t) if (RUIM.test(x)) erros.push(`${onde}: "${x.match(RUIM)[0]}" no texto`);
      for (const trecho of conta(v, t)) if (!t[0].includes(trecho)) erros.push(`${onde}: falta "${trecho}" em "${t[0].slice(0, 160)}"`);
    }
    ok(combinacoes.length >= minimo, `${nome}: ${combinacoes.length} combinações testadas`);
    semErros(erros, `${nome}: números iguais aos da conta independente`);
  };

  const E = dados('estados.json'), M = dados('estados_mensal.json');
  const uf = (s) => E.ufs.find((u) => u.sigla === s);
  const nInd = Object.keys(E.indicadores).length;

  const testes = {
    async estados() {
      const p = await abrir('/', '#es-barras .barra');
      // Sem destaque: o total do Brasil, a maior taxa e o número de estados com posição
      conferir('estados, por indicador e ano', await varrer(p, ['#es-indicador', '#es-ano'], ['#es-leitura', '#es-barras', '#es-tabela', '#es-fonte']), nInd * E.anos.length, ([k, ano], t) => {
        const i = E.anos.indexOf(+ano), n = E.brasil.valores[k][i];
        const com = E.ufs.map((u) => ({ nome: u.nome, t: taxa(u.valores[k][i], u.populacao[i]) })).filter((u) => u.t != null);
        const lider = maior(com, (u) => u.t), fmt = lider && lider.t >= 10 ? f1 : f2;
        return [...(n == null ? ['sem o total do país'] : [`${fmt(taxa(n, E.brasil.populacao[i]))} por 100 mil`, `(${f0(n)} `]),
          ...(lider ? [`Maior taxa: ${lider.nome} (${fmt(lider.t)})`] : []),
          ...(t[3].includes(`${com.length} dos 27 estados`) ? [] : [`cobertura de ${com.length} estados`])];
      });
      // Um estado em destaque: o número, a taxa e a posição dele, no último ano
      conferir('estado em destaque', await p.evaluate(() => { const a = document.querySelector('#es-ano'); a.selectedIndex = 0; a.dispatchEvent(new Event('change')); })
        .then(() => varrer(p, ['#es-uf', '#es-indicador'], ['#es-leitura'])), 28 * nInd, ([s, k]) => {
        if (!s) return [];
        const i = E.anos.length - 1, u = uf(s), n = u.valores[k][i];
        if (n == null) return [u.nome];
        const taxas = E.ufs.map((x) => taxa(x.valores[k][i], x.populacao[i])).filter((x) => x != null);
        const t = taxa(n, u.populacao[i]), pos = 1 + taxas.filter((x) => x > t).length, fmt = Math.max(...taxas) >= 10 ? f1 : f2;
        return [u.nome, `${fmt(t)} por 100 mil habitantes (${f0(n)} `, `${pos === 1 ? 'a maior' : `a ${pos}ª maior`} taxa entre os ${taxas.length} estados`];
      });
      semErros(p.erros, 'estados: nenhum erro de JavaScript');
      // O CSV traz todas as linhas dos dados, com os mesmos números
      const [arq] = await Promise.all([p.waitForEvent('download'), p.click('#es-baixar')]);
      const linhas = fs.readFileSync(await arq.path(), 'utf8').replace(/^\ufeff/, '').trim().split(/\r?\n/).map((l) => l.split(';'));
      const cab = linhas.shift(), col = (l, c) => l[cab.indexOf(c)];
      const nomes = Object.fromEntries(Object.entries(E.indicadores).map(([k, x]) => [x.nome, k]));
      semErros(linhas.filter((l) => {
        const u = uf(col(l, 'uf')) || E.brasil, i = E.anos.indexOf(+col(l, 'ano')), n = u.valores[nomes[col(l, 'indicador')]][i];
        const t = taxa(n, u.populacao[i]);
        return l.length !== cab.length || col(l, 'registros') !== String(n ?? '') || col(l, 'populacao_base') !== String(u.populacao[i])
          || col(l, 'taxa_por_100_mil') !== (t == null ? '' : t.toFixed(2).replace('.', ','));
      }).map((l) => l.join(';')), 'CSV dos estados igual aos dados');
      ok(linhas.length === 28 * nInd * E.anos.length, `CSV dos estados completo: ${linhas.length} linhas`);
    },

    async panorama() {
      const p = await abrir('/', '#pn-grafico svg path');
      conferir('panorama, por lugar e indicador', await varrer(p, ['#pn-lugar', '#pn-indicador'], ['#pn-leitura', '#pn-cartoes', '#pn-titulo']), 28 * nInd, ([s, k]) => {
        const lugar = s === 'BR' ? 'Brasil' : uf(s).nome, bruta = s === 'BR' ? M.brasil[k] : M.ufs[s][k];
        let fim = bruta.length;
        while (fim && bruta[fim - 1] == null) fim -= 1;
        if (!fim) return [s === 'BR' ? 'não tem o total' : 'não informa'];
        const serie = bruta.slice(0, fim), meses = M.meses.slice(0, fim), agora = ultimos12(serie), antes = ultimos12(serie, 12);
        if (agora == null) return [lugar, 'não informou todos os meses recentes'];
        const parcial = s !== 'BR' && (M.incompletos?.[s] || []).some((m) => meses.slice(-24).includes(m));
        const v = antes ? (agora / antes - 1) * 100 : null;
        return [lugar, `${f0(agora)} `, ...(parcial ? ['Não dá para comparar'] : v == null ? []
          : Math.abs(v) < 0.05 ? ['o mesmo que'] : [`${f1(Math.abs(v))}% ${v < 0 ? 'a menos' : 'a mais'}`])];
      });
      // Cartões por ano: iguais aos valores anuais da comparação entre os estados, que vêm de outro arquivo
      const chaves = ['mvi', 'morte_intervencao', 'latrocinio', 'estupro', 'roubo_veiculo', 'furto_veiculo', 'armas', 'mandados'];
      let conferidos = 0;
      const indicador = await p.inputValue('#pn-indicador');
      conferir('panorama, cartões por lugar e ano', await varrer(p, ['#pn-lugar', '#pn-periodo'], ['#pn-cartoes', '#pn-comparacao', '#pn-nota', '#pn-leitura']), 28 * (E.anos.length + 1), ([s, ano], t) => {
        if (!ano) return t[1].startsWith('Últimos 12 meses') ? [] : ['frase dos últimos 12 meses'];
        const i = E.anos.indexOf(+ano), lugar = s === 'BR' ? E.brasil : uf(s);
        if (i < 0) return [];
        if (!t[1].startsWith(i ? `Ano de ${ano} comparado com ${ano - 1}.` : `Ano de ${ano}, o primeiro da série.`)) return ['frase do ano'];
        // Sem as mortes por policiais de algum estado, no ano ou no anterior, o Brasil leva um aviso com o nome dele
        const semInt = s === 'BR' ? Object.keys(E.sem_intervencao || {}).filter((u) => E.sem_intervencao[u].some((a) => a === +ano || a === ano - 1)) : [];
        if (semInt.some((u) => !t[2].includes(uf(u).nome))) return ['aviso das mortes por policiais não informadas'];
        if (semInt.length && !t[0].includes(`intencionais${f0(E.brasil.valores.mvi[i])}*`)) return ['asterisco no cartão das mortes violentas'];
        // Cartão sem número diz por quê
        if ((t[0].match(/—/g) || []).length !== (t[0].match(/sem dado: (nem todos os estados|o estado não)/g) || []).length) return ['motivo do cartão sem dado'];
        return chaves.flatMap((k) => {
          const n = lugar.valores[k]?.[i], antes = i ? lugar.valores[k]?.[i - 1] : null;
          if (n == null) return [];
          // Falta um estado num mês: o ano soma o que existe, e o cartão mensal diz que falta (conferido acima)
          if (s === 'BR' && M.meses.some((m, j) => m.startsWith(ano) && M.brasil[k][j] == null)) return [];
          conferidos += 1;
          if (k === indicador && !t[3].includes(`Em ${ano}, foram ${f0(n)} `)) return ['total do ano no texto do gráfico'];
          const v = antes ? (n / antes - 1) * 100 : null;
          return [f0(n), ...(v == null ? [] : [`${Math.abs(v) < 0.05 ? 'sem variação' : `${v < 0 ? 'queda' : 'alta'} de ${f1(Math.abs(v))}%`} sobre ${ano - 1} (${f0(antes)})`])];
        });
      });
      ok(conferidos > 28 * E.anos.length * 6, `panorama: ${conferidos} cartões de ano conferidos`);
      semErros(p.erros, 'panorama: nenhum erro de JavaScript');
    },

    async gasto() {
      const p = await abrir('/', '#ge-grafico svg circle');
      const porHabitante = (u, i, medida) => {
        const g = u.gasto;
        if (g.total[i] == null) return null;
        if (medida === 'total') return g.total[i] / u.populacao[i];
        const partes = [g.total[i], g.inativos[i], ...(medida === 'prisoes' ? [g.cidadania[i], g.inativos_cidadania[i], g.custodia_outras[i]] : [0, 0, 0])];
        if (partes.some((x) => x == null)) return null;
        const [total, inativos, cidadania, inativosCidadania, custodia] = partes;
        return (total - inativos + cidadania - inativosCidadania + custodia) / u.populacao[i];
      };
      const anosComGasto = E.anos.filter((a, i) => E.ufs.some((u) => u.gasto.total[i] != null));
      conferir('gasto, por medida, ano e estado', await varrer(p, ['#ge-medida', '#ge-ano', '#ge-uf'], ['#ge-leitura', '#ge-fora', '#ge-tabela', '#ge-fonte']), 3 * anosComGasto.length * 28, ([medida, ano, s]) => {
        const i = E.anos.indexOf(+ano);
        const noGrafico = E.ufs.filter((u) => u.sigla !== 'DF').map((u) => ({ u, g: porHabitante(u, i, medida) })).filter((x) => x.g != null && x.u.valores.mvi[i] != null);
        const mais = maior(noGrafico, (x) => x.g);
        if (s === 'DF') return ['Distrito Federal fica fora do gráfico'];
        const comuns = mais ? [`Maior gasto: ${mais.u.nome} (R$ ${f0(mais.g)})`] : [];
        if (!s) return [`nos ${noGrafico.length} estados`, ...comuns];
        const g = porHabitante(uf(s), i, medida);
        if (g == null) return [uf(s).nome, 'sem o gasto', ...comuns];
        const t = uf(s).valores.mvi[i];
        return [uf(s).nome, `R$ ${f0(g)} por habitante`, ...(t == null ? ['registros de mortes do ano estão incompletos'] : [`${f1(taxa(t, uf(s).populacao[i]))} por 100 mil`]), ...comuns];
      });
      semErros(p.erros, 'gasto: nenhum erro de JavaScript');
    },

    async municipios() {
      const p = await abrir('/', '#mu-barras .barra');
      const combinacoes = [];
      for (const s of ['BR', ...E.ufs.map((u) => u.sigla)]) {
        await p.selectOption('#mu-uf', s);
        await p.waitForFunction((nome) => !document.querySelector('#municipios.carregando, #municipios.sem-dados') && document.querySelector('#mu-leitura').textContent.includes(nome)
          && !document.querySelector('#mu-leitura').textContent.startsWith('Carregando'), s === 'BR' ? 'Brasil' : uf(s).nome);
        combinacoes.push(...(await varrer(p, ['#mu-indicador'], ['#mu-leitura', '#mu-barras', '#mu-fonte'])).map((c) => ({ ...c, v: [s, ...c.v] })));
      }
      const ano = +(await p.inputValue('#mu-ano'));
      const nMun = Object.keys(dados('municipios/AC.json').indicadores).length;
      conferir(`municípios em ${ano}, por estado e indicador`, combinacoes, 28 * nMun, ([s, k]) => {
        const D = dados(`municipios/${s === 'BR' ? 'grandes' : s}.json`), i = D.anos.indexOf(ano), minimo = Math.max(20000, D.minimo || 0);
        const com = D.municipios.filter((m) => m.populacao[i] >= minimo && m.valores[k][i] != null)
          .map((m) => ({ m, n: m.valores[k][i], t: taxa(m.valores[k][i], m.populacao[i]) })).sort((a, b) => b.t - a.t || b.n - a.n);
        if (!com.length) return [s === 'BR' ? 'Brasil' : uf(s).nome];
        if (!com[0].t) return [`nenhum dos ${f0(com.length)} municípios`];
        return [`entre os ${f0(com.length)} municípios`, com[0].m.nome, `${(com[0].t < 10 ? f2 : f1)(com[0].t)} por 100 mil habitantes (${f0(com[0].n)} `];
      });
      semErros(p.erros, 'municípios: nenhum erro de JavaScript');
    },

    async rj() {
      const S = dados('estado_mensal.json'), A = dados('areas.json');
      const p = await abrir('/rj.html', '#rk-barras .barra');
      conferir('RJ, visão geral por indicador', await varrer(p, ['#vg-indicador'], ['#vg-leitura', '#vg-fonte']), Object.keys(S.indicadores).length, ([k]) => {
        const n = ultimos12(S.serie[k]);
        return [S.indicadores[k], ...(n == null ? [] : [`${f0(n)} registros nos últimos 12 meses`])];
      });
      const ano = A.meses[A.meses.length - 1].slice(0, 4);
      conferir('RJ, ranking por indicador, população e região', await varrer(p, ['#rk-indicador', '#rk-pop', '#rk-regiao'], ['#rk-barras', '#rk-tabela', '#rk-legenda']), 27 * 4 * 5, ([k, minimo, regiao]) => {
        const areas = A.areas.slice(1).filter((a) => a.populacao[ano] >= +minimo && (!regiao || a.regiao === regiao))
          .map((a) => ({ a, n: ultimos12(a.serie[k]), t: taxa(ultimos12(a.serie[k]), a.populacao[ano]) }));
        const lider = maior(areas, (x) => x.t);
        return lider ? [lider.a.nome, `${f1(lider.t)} (${f0(lider.n)})`] : ['Nenhuma área com esses filtros'];
      });
      const doAno = (meses, serie, a) => { const x = serie.filter((_, i) => meses[i].startsWith(String(a))); return x.length === 12 && !x.includes(null) ? soma(x) : null; };
      const inteiros = (meses) => new Set(meses.filter((m) => m.endsWith('-12')).map((m) => m.slice(0, 4))).size;
      await p.selectOption('#rk-pop', '50000');
      await p.selectOption('#rk-regiao', '');
      conferir('RJ, ranking por indicador e ano', await varrer(p, ['#rk-indicador', '#rk-periodo'], ['#rk-barras', '#rk-titulo-barras', '#rk-fonte', '#rk-tabela']), 27 * (inteiros(A.meses) + 1), ([k, a], t) => {
        if (!a) return [];
        const areas = A.areas.slice(1).filter((x) => x.populacao[a] >= 50000).map((x) => ({ x, n: doAno(A.meses, x.serie[k], a), t: taxa(doAno(A.meses, x.serie[k], a), x.populacao[a]) }));
        const lider = maior(areas, (x) => x.t);
        if (!t[1].endsWith(` em ${a}`) || !t[2].includes(`jan. ${a} a dez. ${a}, ${areas.length} das`)) return ['período do ranking'];
        return [lider.x.nome, `${f1(lider.t)} (${f0(lider.n)})`];
      });
      const AC = dados('acoes.json');
      for (const [nome, menu, alvo, meses, series] of [
        ['visão geral', '#vg', '#cartoes', S.meses, ['letalidade_violenta', 'hom_por_interv_policial', 'total_roubos', 'total_furtos', 'estupro', 'estelionato'].map((k) => S.serie[k])],
        ['ação policial', '#ap', '#ap-cartoes', AC.meses_estado, ['apf', 'cmp', 'aaapai', 'apreensao_drogas', 'armas_fogo', 'recuperacao_veiculos'].map((k) => AC.estado[k])],
      ]) {
        conferir(`RJ, cartões da ${nome} por ano`, await varrer(p, [`${menu}-periodo`], [alvo, `${menu}-comparacao`]), 15, ([a]) => (!a ? ['sobre os 12 meses anteriores'] : series.flatMap((s) => {
          const n = doAno(meses, s, a), antes = doAno(meses, s, a - 1);
          return n == null ? [`cartão sem dado em ${a}`] : [f0(n), ...(antes ? [`sobre ${a - 1} (${f0(antes)})`] : [])];
        })));
      }
      // O CSV da consulta: os registros de cada área em cada ano são a soma dos 12 meses
      const [arq] = await Promise.all([p.waitForEvent('download'), p.click('#cs-baixar')]);
      const linhas = fs.readFileSync(await arq.path(), 'utf8').replace(/^\ufeff/, '').trim().split(/\r?\n/).slice(1).map((l) => l.split(';'));
      const k = await p.inputValue('#cs-indicador');
      ok(linhas.length > 0, `CSV da consulta do RJ: ${linhas.length} linhas`);
      semErros(linhas.filter(([nome, periodo, , registros]) => {
        const area = A.areas.find((a) => a.nome === nome);
        return +registros !== soma(A.meses.map((m, i) => (m.startsWith(periodo) ? area.serie[k][i] : 0)));
      }).map((l) => l.join(';')), 'CSV da consulta do RJ igual aos dados');
      semErros(p.erros, 'RJ: nenhum erro de JavaScript');
    },
  };
  await Promise.all(Object.entries(testes).map(([nome, t]) => t().catch((e) => ok(false, `${nome}: o teste parou no meio: ${e.message}`))));
});
