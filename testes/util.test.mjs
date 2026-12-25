/* Testes dos cálculos e formatos do site (site/js/util.js), fora do navegador.
   Para rodar: cd testes && node --test util.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

globalThis.d3 = createRequire(import.meta.url)('../site/vendor/d3.min.js');
const u = await import('../site/js/util.js');

test('formatos em português', () => {
  assert.equal(u.f0(1234567.4), '1.234.567');
  assert.equal(u.f1(3.25), '3,3');
  assert.equal(u.f2(0.5), '0,50');
  assert.equal(u.fTaxa(9.876), '9,88');
  assert.equal(u.fTaxa(12.34), '12,3');
  assert.equal(u.fVar(3.21), '+3,2%');
  assert.equal(u.fVar(-1.5), '−1,5%');
  assert.equal(u.fVar(0), '0,0%');
  assert.equal(u.fVar(null), '—');
});

test('meses', () => {
  assert.equal(u.nomeMes('2025-03'), 'mar. 2025');
  assert.equal(u.nomeMesLongo('2025-12'), 'dezembro de 2025');
  assert.equal(u.mesBase('202510'), 'outubro de 2025');
  assert.equal(u.parseMes('2025-03').toISOString(), '2025-03-01T00:00:00.000Z');
  assert.equal(u.anoDe('2019-07'), 2019);
});

test('textos de ranking e listas', () => {
  assert.equal(u.listaE(['a']), 'a');
  assert.equal(u.listaE(['a', 'b', 'c']), 'a, b e c');
  assert.equal(u.maiorF(1), 'maior');
  assert.equal(u.maiorF(4), '4ª maior');
  assert.equal(u.maiorM(2), '2º maior');
  // Empates dividem a posição
  assert.equal(u.posicao([10, 8, 8, 5], 8), 2);
  assert.equal(u.posicao([10, 8, 8, 5], 5), 4);
  assert.equal(u.porCemMil(50, 1e6), 5);
  assert.equal(u.porCemMil(null, 1e6), null);
  assert.equal(u.porCemMil(3, 0), null);
});

test('somas de 12 meses: um mês sem dado anula a soma', () => {
  const s = Array.from({ length: 24 }, (_, i) => i + 1); // 1..24
  assert.equal(u.somaUltimos(s, 12, 0), d3.sum(s.slice(12)));
  assert.equal(u.somaUltimos(s, 12, 12), d3.sum(s.slice(0, 12)));
  assert.equal(u.somaUltimos(s, 12, 13), null);
  const v = u.variacao12(s);
  assert.equal(v.atual, 222);
  assert.equal(v.antes, 78);
  assert.ok(Math.abs(v.v - (222 / 78 - 1) * 100) < 1e-9);
  const m = u.soma12(s);
  assert.equal(m[10], null);
  assert.equal(m[11], 78);
  const buraco = [...s]; buraco[20] = null;
  assert.equal(u.somaUltimos(buraco, 12, 0), null);
  assert.equal(u.variacao12(buraco).v, null);
  // Sem os 12 meses anteriores não há comparação
  assert.equal(u.variacao12(Array(12).fill(1)).v, null);
  assert.equal(u.variacao12([...Array(12).fill(0), ...Array(12).fill(5)]).v, null);
});

test('séries: primeiro e último mês com dado, totais anuais', () => {
  assert.equal(u.primeiroComDado([null, null, 3, 4]), 2);
  assert.equal(u.primeiroComDado([null, null]), 0);
  const meses = ['2024-11', '2024-12', '2025-01'];
  assert.deepEqual(u.ateUltimo(meses, [1, 2, null]), { meses: ['2024-11', '2024-12'], s: [1, 2] });
  const ms = Array.from({ length: 30 }, (_, i) => `${2023 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`);
  // Só os anos com os 12 meses: 2023 e 2024 (2025 tem 6)
  assert.deepEqual(u.totaisAnuais(ms, Array(30).fill(2)), [[2023, 24], [2024, 24]]);
});

test('gasto por habitante e taxa de mortes violentas', () => {
  const uf = { populacao: [1000, 2000], gasto: { total: [5000, null], inativos: [1000, null] }, valores: { mvi: [3, null] } };
  assert.equal(u.gastoPorHabitante(uf, 0, 'total'), 5);
  assert.equal(u.gastoPorHabitante(uf, 0, 'sem'), 4);
  assert.equal(u.gastoPorHabitante(uf, 1, 'total'), null);
  assert.equal(u.taxaMvi(uf, 0), 300);
  assert.equal(u.taxaMvi(uf, 1), null);
  const semInativos = { populacao: [10], gasto: { total: [100], inativos: [null] } };
  assert.equal(u.gastoPorHabitante(semInativos, 0, 'sem'), null);
  // Com prisões: soma a função 14, sem as aposentadorias dela; sem a separação, fica em branco
  const g = { total: [5000], inativos: [1000], cidadania: [700], inativos_cidadania: [200], custodia_outras: [100] };
  assert.equal(u.gastoPorHabitante({ populacao: [1000], gasto: g }, 0, 'prisoes'), 4.6);
  assert.equal(u.gastoPorHabitante({ populacao: [1000], gasto: { ...g, inativos_cidadania: [null] } }, 0, 'prisoes'), null);
});

test('busca de municípios: sem acento, com sigla e pelos mais populosos', () => {
  const lista = [
    ['São Gonçalo', 'RJ', 900000], ['São Gonçalo do Amarante', 'RN', 100000], ['São Gonçalo do Amarante', 'CE', 50000],
    ['Campinas', 'SP', 1100000], ['Campina Grande', 'PB', 400000], ['Lagoa de São Gonçalo', 'XX', 1000],
    ['São José do Rio Preto', 'SP', 480000], ['São José do Rio Pardo', 'SP', 55000],
  ].map(([nome, uf, pop]) => ({ nome, uf, pop, chave: u.chaveMun(nome) }));
  const nomes = (r) => r.map((x) => `${x.nome}/${x.uf}`);
  assert.deepEqual(nomes(u.procurarMun(lista, 'sao goncalo')).slice(0, 3), ['São Gonçalo/RJ', 'São Gonçalo do Amarante/RN', 'São Gonçalo do Amarante/CE']);
  // Começa com o texto antes de contém o texto
  assert.equal(nomes(u.procurarMun(lista, 'sao goncalo')).at(-1), 'Lagoa de São Gonçalo/XX');
  assert.deepEqual(nomes(u.procurarMun(lista, 'São Gonçalo RN')), ['São Gonçalo do Amarante/RN']);
  assert.deepEqual(nomes(u.procurarMun(lista, 'campina (pb)')), ['Campina Grande/PB']);
  assert.deepEqual(nomes(u.procurarMun(lista, '  CAMPINAS  ')), ['Campinas/SP']);
  // "pr" no fim é o começo de "Preto", não o Paraná
  assert.deepEqual(nomes(u.procurarMun(lista, 'sao jose do rio pr')), ['São José do Rio Preto/SP']);
  // O nome exato vem antes, mesmo com menos habitantes
  const curtos = [['Boracéia', 4838], ['Borá', 900]].map(([nome, pop]) => ({ nome, uf: 'SP', pop, chave: u.chaveMun(nome) }));
  assert.deepEqual(nomes(u.procurarMun(curtos, 'bora')), ['Borá/SP', 'Boracéia/SP']);
  assert.deepEqual(u.procurarMun(lista, ''), []);
  assert.deepEqual(u.procurarMun(lista, 'xyzw'), []);
  assert.equal(u.procurarMun(lista, 'sao', 2).length, 2);
});

test('nome no meio da frase e variação que arredonda para zero', () => {
  assert.equal(u.minuscula('Morte por intervenção de agente do Estado'), 'morte por intervenção de agente do Estado');
  assert.ok(u.semVariacao(0) && u.semVariacao(-0.04));
  assert.ok(!u.semVariacao(0.1) && !u.semVariacao(null));
});

test('intervalo de meses seguidos', () => {
  assert.equal(u.intervaloMeses(['2025-08', '2025-09', '2025-12']), 'agosto a dezembro de 2025');
  assert.equal(u.intervaloMeses(['2025-08', '2026-02']), 'agosto de 2025 a fevereiro de 2026');
  assert.equal(u.intervaloMeses(['2024-07']), 'julho de 2024');
});

test('parte das mortes violentas causada por agentes do Estado', () => {
  assert.equal(u.parteAgentes(25, 100), 25);
  assert.equal(u.parteAgentes(0, 100), 0);
  assert.equal(u.parteAgentes(null, 100), null);
  assert.equal(u.parteAgentes(5, null), null);
  assert.equal(u.parteAgentes(5, 0), null);
});

test('a d3 do site traz todas as funções que o site usa, e só elas', () => {
  const pasta = new URL('../site/js/', import.meta.url);
  const usadas = new Set(readdirSync(pasta, { recursive: true }).filter((f) => f.endsWith('.js'))
    .flatMap((f) => [...readFileSync(new URL(f, pasta), 'utf8').matchAll(/\bd3\.([a-zA-Z]+)/g)].map((m) => m[1])));
  assert.deepEqual(Object.keys(d3).sort(), [...usadas].sort(), 'ajuste scripts/d3/entrada.js e rode npm run montar em scripts/d3');
});

test('o que mudou na taxa de um município', () => {
  const m = (n0, n1, p0 = 1e6, p1 = 1e6) => u.mudanca([2018, n0, p0], [2025, n1, p1]);
  assert.equal(m(318, 185).texto, 'caiu 42% entre 2018 e 2025');
  assert.equal(m(100, 200).texto, 'subiu 100% entre 2018 e 2025');
  assert.equal(m(1, 17).texto, 'mais que triplicou entre 2018 e 2025', 'de poucos casos, a porcentagem seria enorme');
  assert.equal(m(200, 200, 1e6, 2e6).texto, 'caiu 50% entre 2018 e 2025', 'usa a taxa, não o total');
  assert.equal(m(100, 103).texto, 'quase não mudou entre 2018 e 2025');
  assert.equal(m(100, 112).texto, 'mudou pouco entre 2018 e 2025');
  assert.deepEqual(m(3, 5), { poucos: true });
  assert.deepEqual(m(0, 1), { poucos: true });
  assert.equal(m(0, 0).texto, 'foi zero em 2018 e em 2025');
  assert.equal(m(0, 8).texto, 'saiu de zero e subiu entre 2018 e 2025');
  assert.equal(m(8, 0).texto, 'caiu a zero entre 2018 e 2025');
});

test('zero que deve ser falta de registro', () => {
  assert.ok(u.zeroSuspeito([177, 136, 174, 0, 150], 3));
  assert.ok(u.zeroSuspeito([0, 136, null, 174], 0));
  assert.ok(!u.zeroSuspeito([177, 136, 174, 0, 150], 0));
  assert.ok(!u.zeroSuspeito([3, 0, 2, 5], 1), 'com poucos casos, zero é normal');
  assert.ok(!u.zeroSuspeito([0, 0, 122, 0], 0), 'um ano fora da curva não torna os zeros suspeitos');
  assert.ok(!u.zeroSuspeito([null, 5, 4], 0));
});

test('contagem no singular e no plural', () => {
  assert.equal(u.contar(1, 'vítimas'), '1 vítima');
  assert.equal(u.contar(0, 'vítimas'), '0 vítimas');
  assert.equal(u.contar(1277, 'vítimas'), '1.277 vítimas');
});

test('número muito acima dos outros anos', () => {
  assert.ok(u.picoSuspeito([4, 10, 11, 2, 4, 106, 2, 2], 5));
  assert.ok(!u.picoSuspeito([4, 10, 11, 2, 4, 106, 2, 2], 1));
  assert.ok(!u.picoSuspeito([1, 0, 0, 15, 0, 1], 3), 'poucos casos oscilam mesmo');
  assert.ok(!u.picoSuspeito([20, 40, 60, 90], 3), 'crescimento não é pico');
  assert.ok(!u.picoSuspeito([null, null, 3, 50], 3), 'com poucos anos, não dá para saber');
});

test('busca como as pessoas digitam, em todos os municípios', () => {
  const lista = JSON.parse(readFileSync(new URL('../site/dados/municipios/indice.json', import.meta.url)))
    .map(([nome, uf, cod, pop]) => ({ nome, uf, cod, pop, chave: u.chaveMun(nome) }));
  const primeiro = (t) => { const [x] = u.procurarMun(lista, t); return x && `${x.nome}/${x.uf}`; };
  for (const [texto, esperado] of [
    ['bh', 'Belo Horizonte/MG'], ['sp', 'São Paulo/SP'], ['RJ', 'Rio de Janeiro/RJ'], ['df', 'Brasília/DF'], ['minas gerais', 'Belo Horizonte/MG'], ['bahia', 'Salvador/BA'],
    ['sao paulo', 'São Paulo/SP'], ['floripa', 'Florianópolis/SC'], ['Açu', 'Assú/RN'], ['governador edison lobão', 'Ribeirãozinho do Maranhão/MA'], ['governador ed', 'Ribeirãozinho do Maranhão/MA'],
    ['embu guacu', 'Embu-Guaçu/SP'], ['dias davila', "Dias d'Ávila/BA"], ['sto andre', 'Santo André/SP'], ['sta maria rs', 'Santa Maria/RS'],
    ['curutiba', 'Curitiba/PR'], ['florianopoles', 'Florianópolis/SC'], ['campinas', 'Campinas/SP'], ['campinas-sp', 'Campinas/SP'], ['ma', 'São Luís/MA'],
  ]) assert.equal(primeiro(texto), esperado, texto);
  assert.ok(u.procurarMun(lista, 'poa').some((x) => x.nome === 'Porto Alegre'));
  assert.deepEqual(u.procurarMun(lista, 'xyzxyz'), []);
  // Todo município é achado pelo próprio nome com a sigla, em primeiro lugar
  const errados = lista.filter((x) => u.procurarMun(lista, `${x.nome} (${x.uf})`)[0] !== x).map((x) => x.nome);
  assert.deepEqual(errados, []);
});

test('endereços sem .html levam a páginas que existem, na Vercel e na Netlify', () => {
  const ler = (arq) => readFileSync(new URL(`../${arq}`, import.meta.url), 'utf8');
  const vercel = JSON.parse(ler('vercel.json')).redirects.map((r) => [r.source, r.destination]);
  const netlify = [...ler('netlify.toml').matchAll(/from = "(.+)"\n\s*to = "(.+)"/g)].map((m) => [m[1], m[2]]);
  for (const de of ['/rj', '/rj/', '/RJ', '/metodologia', '/metodologia/']) assert.ok(vercel.some(([x]) => x === de), de);
  assert.deepEqual(netlify, vercel);
  for (const [, destino] of vercel) assert.ok(ler(`site${destino}`).includes('</html>'));
});
