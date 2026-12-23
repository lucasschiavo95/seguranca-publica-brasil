/* Municípios: ranking das taxas num estado (ou nos maiores do país) e a ficha de um município. */
import { contar, f0, fTaxa, minuscula, listaE, mudanca, picoSuspeito, porCemMil, zeroSuspeito } from '../util.js';
import {
  $, el, opcoes, comDica, mostrarDica, aoRedimensionar, baixarCSV, csvNum, graficoLinhas, legendaLinhas, tabela, marcarVolta, rolarAte, verMais,
  lerLink, montarLink, guardarLink, ligarCopiar,
} from '../componentes.js';
import { buscaMunicipio } from '../busca.js';
import { DESCRICOES_MUN } from '../textos.js';
import { avisoBrasil, avisoIncompletos, estadoEscolhido, nomeUf, opcoesUf } from './escolha.js';
import { largura, linhaReferencia, trilho } from './barras.js';

const N_BARRAS = 20;
const avisoPico = (k) => `muito acima dos outros anos. Pode ser um caso excepcional${k === 'transito' ? ', como um acidente com muitas vítimas,' : ''} ou erro de registro no Sinesp.`;
// Indicadores que dependem mais do registro do que do crime: o cartão não diz se subiram ou caíram
const SEM_TENDENCIA = ['mandados', 'mortes_esclarecer'];

// Arquivos de dados por estado (e o dos municípios grandes), cada um baixado uma vez
const cache = {};
const carregar = (arq) => cache[arq] || (cache[arq] = fetch(`dados/municipios/${arq}.json`).then((r) => {
  if (!r.ok) throw new Error(`municipios/${arq}.json: ${r.status}`);
  return r.json();
}).catch((erro) => { delete cache[arq]; throw erro; })); // sem guardar a falha, para poder tentar de novo
const taxa = (m, k, i) => porCemMil(m.valores[k][i], m.populacao[i]);
const taxaEstado = (d, k, i) => porCemMil(d.estado.valores[k][i], d.estado.populacao[i]);

export function municipios(E) {
  const selUf = $('#mu-uf'), sel = $('#mu-indicador'), selFicha = $('#mu-ficha-indicador'), selAno = $('#mu-ano'), selMin = $('#mu-minimo');
  const busca = $('#mu-busca'), noG = $('#mu-grafico'), textoFicha = $('#mu-ficha');
  opcoes(selUf, opcoesUf(E, ['BR', 'Todo o Brasil (100 mil habitantes ou mais)']));
  const estado = { uf: 'BR', ind: 'mortes_violentas', ano: null, min: 20000, mun: null };
  // Link compartilhável: #municipios?uf=SP&ind=homicidio&ano=2025&min=20000&mun=3550308
  // Com ver=ficha, a página abre no cartão do município em vez do começo da seção
  const q = lerLink('municipios');
  if (q) {
    if (q.get('uf') === 'BR' || E.ufs.some((u) => u.sigla === q.get('uf'))) estado.uf = q.get('uf');
    if (DESCRICOES_MUN[q.get('ind')]) estado.ind = q.get('ind');
    if (q.get('ano')) estado.ano = +q.get('ano');
    if (['0', '20000', '100000'].includes(q.get('min'))) estado.min = +q.get('min');
    if (q.get('mun')) estado.mun = q.get('mun');
  }
  selUf.value = estado.uf;
  selMin.value = String(estado.min);
  const link = () => montarLink('municipios', { uf: estado.uf, ind: estado.ind, ano: String(estado.ano), min: String(estado.min), ...(estado.mun ? { mun: estado.mun } : {}) });
  let mexeu = Boolean(q);
  const guardar = () => { if (mexeu) guardarLink(link()); };
  ligarCopiar($('#mu-copiar'), $('#mu-copiado'), link);
  ligarCopiar($('#mu-ficha-copiar'), $('#mu-ficha-copiado'), () => `${link()}&ver=ficha`);

  // Dados do estado escolhido (ou dos municípios grandes); null enquanto carregam ou se falharem, para
  // nunca mostrar os números de um lugar com o nome de outro
  let D = null;
  // Taxa do Brasil para o indicador municipal, a partir da comparação entre estados
  const brasilTaxa = (k, ano) => {
    const i = E.anos.indexOf(ano);
    if (i < 0) return null;
    const n = E.brasil.valores[k === 'mortes_violentas' ? 'mvi_sem_intervencao' : k]?.[i] ?? null;
    return porCemMil(n, E.brasil.populacao[i]);
  };

  const desenhar = () => {
    $('#municipios').classList.remove('sem-dados', 'carregando');
    const k = estado.ind, IM = D.indicadores, ind = IM[k], anos = D.anos;
    const i = anos.indexOf(estado.ano);
    const noBrasil = estado.uf === 'BR';
    const nomeLugar = nomeUf(E, estado.uf);
    const lugar = noBrasil ? 'do Brasil' : `do estado (${nomeLugar})`;
    // No Brasil todo, só os municípios grandes vêm no arquivo
    const minimo = Math.max(estado.min, D.minimo || 0);
    const lista = D.municipios.map((m) => ({ m, n: m.valores[k][i], t: taxa(m, k, i), pop: m.populacao[i] }))
      .filter((l) => l.pop != null && l.pop >= minimo);
    const com = lista.filter((l) => l.t != null).sort((p, o) => o.t - p.t || o.n - p.n);
    com.forEach((l) => { l.pos = com.filter((o) => o.t > l.t).length + 1; });
    const ref = noBrasil ? brasilTaxa(k, estado.ano) : taxaEstado(D, k, i);
    const deQuem = noBrasil ? 'do Brasil' : 'do estado';
    const filtro = minimo ? ` com ${minimo >= 1000 ? `${f0(minimo / 1000)} mil` : f0(minimo)} habitantes ou mais` : '';
    const comUf = (m) => `${m.nome}${m.uf ? ` (${m.uf})` : ''}`;

    // "A, B, C e mais 4": os nomes de alguns municípios
    const nomes = (ls) => listaE([...ls.slice(0, ls.length > 4 ? 3 : 4).map((l) => (noBrasil ? comUf(l.m) : l.m.nome)), ...(ls.length > 4 ? [`mais ${f0(ls.length - 3)}`] : [])]);

    // Leitura
    const leitura = $('#mu-leitura');
    if (com.length && !com[0].t) leitura.textContent = `${ind.nome} em ${estado.ano}, ${nomeLugar}: nenhum dos ${f0(com.length)} municípios${filtro} registrou caso.`;
    else if (!com.length) leitura.textContent = avisoIncompletos(E, estado.ano, estado.uf) || `${nomeLugar} não tem ${minuscula(ind.nome)} por município em ${estado.ano}: o estado não informou esse dado completo ao Sinesp ou deixou muitos casos sem município.`;
    else {
      const zeros = com.filter((l) => l.n === 0), semRegistro = zeros.filter((l) => zeroSuspeito(l.m.valores[k], i)), zero = zeros.length - semRegistro.length;
      leitura.replaceChildren(`${ind.nome} em ${estado.ano}, ${nomeLugar}: entre os ${f0(com.length)} municípios${filtro}, a maior taxa foi a de `,
        el('b', { text: noBrasil ? comUf(com[0].m) : com[0].m.nome }), ', com ',
        el('b', { text: `${fTaxa(com[0].t)} por 100 mil habitantes` }), ` (${f0(com[0].n)} ${ind.unidade}).`,
        ref == null ? '' : ` A taxa ${deQuem} foi ${fTaxa(ref)}.`,
        zero ? ` ${f0(zero)} ${zero > 1 ? 'municípios não registraram nenhum caso' : 'município não registrou nenhum caso'}.` : '',
        semRegistro.length ? ` ${nomes(semRegistro)} ${semRegistro.length > 1 ? 'aparecem' : 'aparece'} com zero, mas deve ser falta de registro no Sinesp.` : '');
    }

    if (noBrasil) leitura.append(` ${avisoIncompletos(E, estado.ano)}${ref == null ? '' : avisoBrasil(E, estado.ano)}`);

    // Barras: as maiores taxas (sem os municípios com zero, que a leitura já conta)
    const top = com.filter((l) => l.t > 0).slice(0, N_BARRAS);
    const titulo = $('#mu-titulo-barras');
    titulo.textContent = top.length > 1 ? `Maiores taxas por 100 mil habitantes${k === 'mortes_violentas' ? ', sem as mortes causadas por policiais' : ''}` : '';
    titulo.hidden = top.length <= 1;
    const box = $('#mu-barras');
    box.replaceChildren();
    const max = d3.max([...top.map((l) => l.t), ref || 0]) || 1;
    const posRef = ref == null ? null : largura(ref / max);
    if (posRef && top.length) linhaReferencia(box, `${noBrasil ? 'Brasil' : nomeLugar}: ${fTaxa(ref)}`, ref, max);
    for (const l of top) {
      const nome = el('div', { class: 'nome', title: noBrasil ? comUf(l.m) : l.m.nome },
        el('span', { class: 'pos', text: `${l.pos}º` }), ' ', el('span', { class: 'nome-texto', text: l.m.nome }),
        noBrasil ? ' ' : null, noBrasil ? el('span', { class: 'nome-uf', text: `(${l.m.uf})` }) : null);
      const tr = trilho(l.t / max, fTaxa(l.t), posRef);
      comDica([nome, tr], (ev) => mostrarDica(ev, comUf(l.m), [
        { texto: `${fTaxa(l.t)} por 100 mil habitantes` }, { texto: `${f0(l.n)} ${ind.unidade} em ${estado.ano}` },
        { texto: `${f0(l.pop)} habitantes` }]));
      box.append(nome, tr);
    }
    // Só os 10 primeiros; o botão abre os outros
    const extras = top.length > 12 ? [...box.children].slice(-2 * (top.length - 10)) : [];
    verMais(box, extras, `Ver os outros ${extras.length / 2} municípios`);
    box.setAttribute('role', 'list');
    box.setAttribute('aria-label', `${ind.nome} por 100 mil habitantes em ${estado.ano}, os ${top.length} municípios ${lugar}${filtro} com as maiores taxas` +
      (ref == null ? '' : `. A linha tracejada marca a taxa ${deQuem}, ${fTaxa(ref)}`));
    for (const c of box.children) c.setAttribute('role', 'listitem');

    const aviso = $('#mu-aviso');
    const pequenos = top.filter((l) => l.pop < 20000).length;
    const picos = top.filter((l) => picoSuspeito(l.m.valores[k], i));
    aviso.textContent = [picos.length ? `${nomes(picos)}: ${picos.length > 1 ? 'números' : 'número'} ${avisoPico(k)}` : '', pequenos ? `${pequenos} dos municípios acima ${pequenos > 1 ? 'têm' : 'tem'} menos de 20 mil habitantes: poucos casos mudam muito a taxa.` : ''].filter(Boolean).join(' ');
    aviso.hidden = !aviso.textContent;

    $('#mu-fonte').textContent = `Fonte: Sinesp e população do IBGE. Cobertura em ${estado.ano}: ${f0(com.length)} dos ${f0(lista.length)} municípios${filtro}.`;

    // Tabela com todos
    $('#mu-resumo-tabela').textContent = `Ver os ${f0(lista.length)} municípios em tabela`;
    tabela($('#mu-tabela'),
      ['Posição', 'Município', ...(noBrasil ? ['UF'] : []), 'População', `${ind.nome} em ${estado.ano}`, 'Por 100 mil habitantes'],
      [...com, ...lista.filter((l) => l.t == null)].map((l) => [l.pos ? String(l.pos) : '—', l.m.nome, ...(noBrasil ? [l.m.uf] : []),
        f0(l.pop), l.n == null ? '—' : f0(l.n), l.t == null ? '—' : fTaxa(l.t)]),
      el('caption', { class: 'so-leitor', text: `${ind.nome} nos municípios ${lugar}${filtro}, ${estado.ano}` }));
    $('#mu-baixar').onclick = () => baixarCSV(`municipios_${estado.uf}_${k}.csv`,
      ['codigo_ibge', 'municipio', 'uf', 'ano', 'populacao', ind.nome, 'por_100_mil'],
      D.municipios.flatMap((m) => anos.map((a, j) => [m.cod, m.nome, m.uf || estado.uf, a, m.populacao[j] ?? '', m.valores[k][j] ?? '', csvNum(taxa(m, k, j), 2)])));
    ficha();
  };

  // Um município ao longo dos anos, ao lado do estado e do Brasil
  const ficha = () => {
    const k = estado.ind, ind = D.indicadores[k], anos = D.anos;
    const m = D.municipios.find((x) => x.cod === estado.mun) || null;
    if (!m) {
      textoFicha.textContent = 'Escolha um município para ver a evolução da taxa ao lado do estado e do Brasil.';
      noG.replaceChildren(); $('#mu-legenda').replaceChildren();
      busca.value = '';
      return;
    }
    const ufM = m.uf || estado.uf;
    busca.value = `${m.nome} (${ufM})`;
    const ponto = (y, a) => ({ x: a, y, rotulo: String(a) });
    const desenharFicha = (dUf) => {
      const series = [
        { nome: `${m.nome} (${ufM})`, cor: 'var(--destaque)', espessura: 2.5, marcadores: true, pontos: anos.map((a, j) => ponto(taxa(m, k, j), a)) },
        ...(dUf ? [{ nome: ufM === 'DF' ? 'Distrito Federal (todo)' : `${nomeUf(E, ufM)} (estado)`, cor: 'var(--serie-3)', espessura: 2, pontos: anos.map((a, j) => ponto(taxaEstado(dUf, k, j), a)) }] : []),
        { nome: 'Brasil', cor: 'var(--serie-2)', espessura: 2, pontos: anos.map((a) => ponto(brasilTaxa(k, a), a)) },
      ];
      graficoLinhas(noG, series, { tipoX: 'ano', altura: 300, fmtY: f0, fmtDica: (p) => fTaxa(p.y),
        descricao: `${ind.nome} por 100 mil habitantes em ${m.nome}, ${nomeUf(E, ufM)} e no Brasil, de ${anos[0]} a ${anos[anos.length - 1]}` });
      legendaLinhas($('#mu-legenda'), series);
      const j = anos.indexOf(estado.ano), t = taxa(m, k, j);
      const pop = m.populacao[j], quem = `${m.nome} (${ufM})`;
      if (t == null) {
        textoFicha.textContent = `${quem}${pop == null ? '' : `, ${f0(pop)} habitantes`}. ${ind.nome} em ${estado.ano}: sem dado. ${avisoIncompletos(E, estado.ano, ufM)}`;
        return;
      }
      // Primeiro a resposta (subiu ou caiu, acima ou abaixo do Brasil), depois os números
      const tE = dUf && ufM !== 'DF' ? taxaEstado(dUf, k, dUf.anos.indexOf(estado.ano)) : null, tB = brasilTaxa(k, estado.ano);
      const vs = m.valores[k], n = vs[j], pico = picoSuspeito(vs, j), falha = zeroSuspeito(vs, j);
      const foraDaCurva = pico || falha;
      const j0 = anos.findIndex((a, i) => i < j && taxa(m, k, i) != null && !zeroSuspeito(vs, i) && !picoSuspeito(vs, i)), t0 = j0 < 0 ? null : taxa(m, k, j0);
      const mudou = t0 == null || foraDaCurva || SEM_TENDENCIA.includes(k) ? null : mudanca([anos[j0], vs[j0], m.populacao[j0]], [estado.ano, n, pop]);
      const perto = tB != null && Math.abs(t / tB - 1) < 0.05;
      const brasil = tB == null || foraDaCurva ? '' : `${j === anos.length - 1 ? 'está' : 'ficou'} ${perto ? 'perto' : t > tB ? 'acima' : 'abaixo'} da do Brasil`;
      // "caiu, mas está acima"; "caiu e está abaixo"
      const resposta = [mudou?.texto, brasil].filter(Boolean).join(mudou?.subiu != null && !perto && mudou.subiu !== t > tB ? ', mas ' : ' e ');
      textoFicha.replaceChildren(`${quem}: `, ...(resposta ? [`a taxa de ${minuscula(ind.nome)} `, el('b', { text: resposta }), '. '] : [`${ind.nome}. `]),
        mudou?.poucos ? `Os casos são poucos para dizer se ela subiu ou caiu entre ${anos[j0]} e ${estado.ano}. ` : '',
        n === 1 ? 'Foi ' : 'Foram ', el('b', { text: contar(n, ind.unidade) }), ` em ${estado.ano}, ou `, el('b', { text: `${fTaxa(t)} por 100 mil habitantes` }),
        t0 == null ? '.' : ` (${fTaxa(t0)} em ${anos[j0]}).`,
        falha ? ' Esse zero deve ser falta de registro no Sinesp: nos outros anos, houve bem mais casos.' : '', pico ? ` É um número ${avisoPico(k)}` : '');
      if (tE != null && tB != null) textoFicha.append(` A taxa do estado foi ${fTaxa(tE)}, e a do Brasil, ${fTaxa(tB)}.`);
      else if (tE != null || tB != null) textoFicha.append(` A taxa do ${tB == null ? 'estado' : 'Brasil'} foi ${fTaxa(tB ?? tE)}.`);
      textoFicha.append(` População: ${f0(pop)}.`);
      if (pop < 20000) textoFicha.append(' Em município pequeno, um ou dois casos já mudam muito a taxa.');
    };
    // No Brasil, a linha do estado vem do arquivo do estado do município
    if (estado.uf === 'BR') carregar(ufM).then(desenharFicha, () => desenharFicha(null));
    else desenharFicha(D);
  };
  aoRedimensionar(noG, () => { if (D && estado.mun) ficha(); });

  // Internet lenta: avisa que o novo lugar está carregando e apaga um pouco o que ainda é do anterior
  const avisarEspera = (uf) => setTimeout(() => {
    if (D || uf !== estado.uf) return;
    $('#municipios').classList.add('carregando');
    $('#mu-leitura').textContent = `Carregando os municípios (${nomeUf(E, uf)})…`;
  }, 250);
  const abrir = (uf = estado.uf, espera = avisarEspera(uf)) => carregar(uf === 'BR' ? 'grandes' : uf).finally(() => clearTimeout(espera)).then((dados) => {
    if (uf !== estado.uf) return; // o visitante já trocou de estado enquanto este carregava
    D = dados;
    for (const s of [sel, selFicha]) opcoes(s, Object.entries(D.indicadores).map(([k, v]) => [k, v.nome]), estado.ind);
    $('#mu-desc').textContent = DESCRICOES_MUN[estado.ind] || '';
    if (!D.anos.includes(estado.ano)) estado.ano = D.anos[D.anos.length - 1];
    opcoes(selAno, [...D.anos].reverse().map(String).map((a) => [a, a]), String(estado.ano));
    if (estado.mun && !D.municipios.some((m) => m.cod === estado.mun)) estado.mun = null;
    // Sem escolha, a ficha começa no município mais populoso (em geral, a capital)
    const ultima = (m) => m.populacao[m.populacao.length - 1] || 0;
    if (!estado.mun) estado.mun = D.municipios.reduce((a, b) => (ultima(b) > ultima(a) ? b : a)).cod;
    desenhar();
  }).catch((erro) => {
    console.error(erro);
    if (uf !== estado.uf) return;
    // Esconde a lista e o gráfico do lugar anterior e oferece outra tentativa
    D = null;
    $('#municipios').classList.remove('carregando');
    $('#municipios').classList.add('sem-dados');
    $('#mu-leitura').replaceChildren(`Não foi possível carregar os municípios ${uf === 'BR' ? 'do Brasil' : `deste estado (${nomeUf(E, uf)})`}. Confira a internet. `,
      el('button', { type: 'button', text: 'Tentar de novo', onclick: () => abrir().then(() => { guardar(); if (D) selUf.focus({ preventScroll: true }); }) }));
    busca.value = '';
    textoFicha.textContent = 'Sem os dados do estado, não dá para mostrar o município.';
  });

  // No Brasil todo, o filtro de população não se aplica (já são só os de 100 mil ou mais)
  const filtroAtivo = () => { selMin.closest('label').hidden = estado.uf === 'BR'; };
  const trocarUf = (uf, mun = null) => {
    estado.uf = uf;
    selUf.value = uf;
    estado.mun = mun;
    D = null;
    filtroAtivo();
    return abrir();
  };
  // Outra seção trocou o estado: segue, sem mudar o endereço da página
  const aplicar = (uf) => { if ((uf || 'BR') !== estado.uf) trocarUf(uf || 'BR'); };
  estadoEscolhido.ouvir(aplicar);
  selUf.addEventListener('change', () => {
    mexeu = true;
    trocarUf(selUf.value).then(guardar);
    estadoEscolhido.mudar(estado.uf === 'BR' ? '' : estado.uf, aplicar);
  });
  filtroAtivo();
  // Mudanças nesta seção: redesenha e guarda no endereço
  const mudou = (fn) => () => { fn(); mexeu = true; if (D) { desenhar(); guardar(); } else abrir().then(guardar); };
  // O indicador vale para a seção toda; pode ser trocado no alto ou no cartão do município
  for (const s of [sel, selFicha]) {
    s.addEventListener('change', mudou(() => {
      estado.ind = sel.value = selFicha.value = s.value;
      $('#mu-desc').textContent = DESCRICOES_MUN[estado.ind] || '';
    }));
  }
  selAno.addEventListener('change', mudou(() => { estado.ano = +selAno.value; }));
  selMin.addEventListener('change', mudou(() => { estado.min = +selMin.value; }));

  // Ir a um município de qualquer estado: abre o estado dele (ou fica no Brasil, se ele estiver na lista dos grandes)
  const irPara = (x, ficarNoBrasil) => {
    mexeu = true;
    if (ficarNoBrasil && estado.uf === 'BR' && D && D.municipios.some((m) => m.cod === x.cod)) {
      estado.mun = x.cod;
      ficha();
      guardar();
      return Promise.resolve();
    }
    const p = trocarUf(x.uf, x.cod).then(guardar);
    estadoEscolhido.mudar(x.uf, aplicar);
    return p;
  };
  buscaMunicipio(busca, (x) => irPara(x, true));
  // Busca do topo da página: leva ao gráfico do município
  const buscaTopo = $('#busca-cidade');
  if (buscaTopo) {
    buscaMunicipio(buscaTopo, (x) => {
      const continua = marcarVolta();
      irPara(x, false).then(() => {
        if (!continua()) return; // já voltou, antes de os dados chegarem
        rolarAte($('#mu-ficha-painel'), { block: 'start' });
        textoFicha.focus({ preventScroll: true });
      });
    });
  }
  if (q && estado.uf !== 'BR') setTimeout(() => estadoEscolhido.mudar(estado.uf, aplicar), 0);
  abrir();
}
