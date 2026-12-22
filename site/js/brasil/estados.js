/* Comparação entre os estados: ranking das taxas num ano e a evolução de alguns estados. */
import { f0, f2, f1, cor, listaE, maiorF, posicao, porCemMil, fVar, minuscula, parteAgentes } from '../util.js';
import {
  $, el, opcoes, anunciar, comDica, mostrarDica, aoRedimensionar, baixarCSV, csvNum, graficoLinhas, tabela,
  lerLink, montarLink, guardarLink, ligarCopiar, verMais,
} from '../componentes.js';
import { DESCRICOES_UF } from '../textos.js';
import { avisoAnosEmBranco, avisoBrasil, avisoIncompletos, estadoEscolhido, opcoesUf } from './escolha.js';
import { largura, linhaReferencia, trilho } from './barras.js';

export function estados(E) {
  const IUF = E.indicadores;
  const anos = E.anos;
  const sel = $('#es-indicador'), selAno = $('#es-ano'), selUf = $('#es-uf');
  opcoes(sel, Object.entries(IUF).map(([k, v]) => [k, v.nome]), 'mvi');
  opcoes(selAno, [...anos].reverse().map(String).map((a) => [a, a]), String(anos[anos.length - 1]));
  const taxa = (u, k, i) => porCemMil(u.valores[k][i], u.populacao[i]);
  const uf = (s) => E.ufs.find((u) => u.sigla === s);

  // Estado em destaque ('' = nenhum) e até três estados de comparação no gráfico de evolução.
  // Nenhum vem marcado: só entram os que o visitante adiciona
  let foco = '';
  let escolhidos = [];
  // Link compartilhável: #estados?uf=SP&ind=mvi&ano=2025&com=RJ|MG
  const q = lerLink('estados');
  if (q) {
    if (uf(q.get('uf'))) foco = q.get('uf');
    if (IUF[q.get('ind')]) sel.value = q.get('ind');
    if (anos.includes(+q.get('ano'))) selAno.value = q.get('ano');
    const com = (q.get('com') || '').split('|').filter((s) => uf(s) && s !== foco);
    escolhidos = com.slice(0, 3);
  }
  opcoes(selUf, opcoesUf(E, ['', 'Nenhum']), foco);
  const link = () => montarLink('estados', { uf: foco, ind: sel.value, ano: selAno.value, com: escolhidos.join('|') });
  // O endereço só muda quando o visitante mexe nesta seção (não quando outra seção troca o estado)
  let mexeu = false, passivo = false;
  const guardar = () => { if (mexeu && !passivo) guardarLink(link()); };

  const desenharRanking = () => {
    const k = sel.value, ind = IUF[k];
    const i = anos.indexOf(+selAno.value), ano = anos[i];
    $('#es-desc').textContent = DESCRICOES_UF[k] || '';
    const linhas = E.ufs.map((u) => ({ u, n: u.valores[k][i], t: taxa(u, k, i) }));
    const com = linhas.filter((l) => l.t != null).sort((a, b) => b.t - a.t);
    // Taxas iguais (em geral zero) dividem a mesma posição
    com.forEach((l, j) => { l.pos = j > 0 && l.t === com[j - 1].t ? com[j - 1].pos : j + 1; });
    const sem = linhas.filter((l) => l.t == null);
    const br = { u: E.brasil, n: E.brasil.valores[k][i], t: taxa(E.brasil, k, i) };
    const max = d3.max(com, (l) => l.t) || 1;
    const fmt = max < 10 ? f2 : f1;
    const porCem = (t) => `${fmt(t)} por 100 mil habitantes`;

    // Números a ler com cuidado: longe dos do Anuário, ou com muitas mortes a esclarecer
    const motivos = (u) => {
      const m = [];
      const dif = E.cautela?.[k]?.[u.sigla]?.[ano];
      if (dif != null) m.push(['anuario', `O Anuário do Fórum traz outro número: o do site é ${f0(Math.abs(dif) * 100)}% ${dif > 0 ? 'maior' : 'menor'}`]);
      const esc = u.valores.mortes_esclarecer[i], mvi = u.valores.mvi[i];
      if (['mvi', 'mvi_sem_intervencao', 'homicidio'].includes(k) && esc != null && mvi && esc / mvi >= 0.5) {
        m.push(['esclarecer', `${f0(esc)} mortes a esclarecer no ano, ${f0(esc / mvi * 100)} para cada 100 mortes violentas: parte pode ser homicídio`]);
      }
      return m;
    };
    // Mortes por agentes do Estado: a parte delas no total das mortes violentas do ano
    const parte = (u) => (k === 'morte_intervencao' ? parteAgentes(u.valores[k][i], u.valores.mvi[i]) : null);
    const semMvi = (u) => k === 'mvi' && (E.sem_intervencao?.[u.sigla] || []).includes(ano);

    // Barras. O Brasil não entra na lista: é uma linha tracejada de referência que corta as barras
    const box = $('#es-barras');
    box.replaceChildren();
    const posBr = br.t == null ? null : largura(br.t / max);
    if (posBr) {
      linhaReferencia(box, `Brasil: ${fmt(br.t)}`, br.t, max, {
        titulo: 'Brasil', itens: [{ texto: porCem(br.t) }, { texto: `${f0(br.n)} ${ind.unidade} em ${ano}` }, { texto: 'Soma dos 27 estados' },
          ...(avisoBrasil(E, ano) ? [{ texto: 'Um pouco abaixo do real: há estado com registros incompletos' }] : [])],
      });
    }
    const extras = [];
    for (const l of [...com, ...sem]) {
      const classe = l.u.sigla === foco ? 'destaque' : '';
      const nome = el('div', { class: `nome ${classe}`, title: l.u.nome }, el('span', { class: 'pos', text: l.pos ? String(l.pos) : '' }), l.u.nome);
      const tr = l.t == null
        ? el('div', { class: `trilho ${classe}` }, el('span', { class: 'valor', text: E.incompletos?.[l.u.sigla]?.[ano] ? 'registros incompletos' : semMvi(l.u) ? 'sem as mortes por policiais' : 'não informado' }))
        : trilho(l.t / max, fmt(l.t) + (motivos(l.u).length ? '*' : ''), posBr, classe);
      comDica([nome, tr], (ev) => mostrarDica(ev, l.u.nome, l.t == null ? [{ texto: avisoIncompletos(E, ano, l.u.sigla) || (semMvi(l.u) ? 'O estado não informou ao Sinesp as mortes por intervenção de agentes do Estado' : 'O estado não informou ao Sinesp os 12 meses') }] : [
        { texto: porCem(l.t) },
        { texto: `${f0(l.n)} ${ind.unidade} em ${ano}` },
        ...(parte(l.u) == null ? [] : [{ texto: `${f0(parte(l.u))}% das mortes violentas intencionais` }]),
        { texto: `${f0(l.u.populacao[i])} habitantes` },
        { texto: `${maiorF(l.pos)} taxa entre os ${com.length} estados` },
        ...motivos(l.u).map(([, texto]) => ({ texto: `* ${texto}` })),
      ]));
      box.append(nome, tr);
      // Só os 10 primeiros e o estado em destaque; o botão abre os outros
      if ((!l.pos || l.pos > 10) && l.u.sigla !== foco) extras.push(nome, tr);
    }
    verMais(box, extras, `Ver os outros ${extras.length / 2} estados`);
    box.setAttribute('aria-label', `${ind.nome} por 100 mil habitantes em ${ano}, do maior para o menor` +
      (br.t == null ? '' : `. A linha tracejada marca a taxa do Brasil, ${fmt(br.t)}`));

    // Leitura (sem artigo antes do nome: "o Rio", "a Bahia", "São Paulo")
    const d = com.find((l) => l.u.sigla === foco);
    const leitura = $('#es-leitura');
    if (!foco) {
      // Sem estado em destaque: o Brasil, o maior e o menor
      leitura.replaceChildren(`${ind.nome} em ${ano}, Brasil: `);
      if (br.t != null) leitura.append(el('b', { text: porCem(br.t) }), ` (${f0(br.n)} ${ind.unidade}). `);
      else leitura.append('sem o total do país, porque nem todos os estados informaram esse dado. ');
      if (com.length) {
        const ult = com[com.length - 1];
        leitura.append('Maior taxa: ', el('b', { text: `${com[0].u.nome} (${fmt(com[0].t)})` }), `; menor: ${ult.u.nome} (${fmt(ult.t)}).`);
      }
      const b0 = taxa(E.brasil, k, 0);
      if (i > 0 && b0 != null && br.t != null) leitura.append(` Em ${anos[0]}, a taxa do Brasil era ${fmt(b0)}.`);
    } else if (!d) leitura.textContent = E.incompletos?.[foco]?.[ano] || semMvi(uf(foco)) ? '' : `${uf(foco).nome} não informou ao Sinesp os 12 meses de ${minuscula(ind.nome)} em ${ano}.`;
    else {
      const empate = com.filter((l) => l.t === d.t).length - 1;
      leitura.replaceChildren(`${ind.nome} em ${ano}, ${d.u.nome}: `, el('b', { text: porCem(d.t) }),
        ` (${f0(d.n)} ${ind.unidade}), a `, el('b', { text: `${maiorF(d.pos)} taxa` }), ` entre os ${com.length} estados`,
        empate ? `, empatado com ${empate === 1 ? 'outro estado' : `outros ${empate}`}.` : '.');
      if (br.t != null) leitura.append(` No Brasil, a taxa foi ${fmt(br.t)}.`);
      const r0 = taxa(uf(foco), k, 0);
      if (i > 0 && r0 != null) {
        const pos0 = posicao(E.ufs.map((u) => taxa(u, k, 0)).filter((v) => v != null), r0);
        leitura.append(` Em ${anos[0]}, a taxa era ${fmt(r0)}, a ${maiorF(pos0)}.`);
      }
    }
    const pUf = foco && d ? parte(d.u) : null, pBr = br.n == null ? null : parte(E.brasil);
    if (pUf != null) leitura.append(' As mortes por agentes do Estado são ', el('b', { text: `${f0(pUf)}% das mortes violentas intencionais` }), ` do estado${pBr == null ? '' : `; no Brasil, ${f0(pBr)}%`}.`);
    else if (!foco && pBr != null) leitura.append(' As mortes por agentes do Estado são ', el('b', { text: `${f0(pBr)}% das mortes violentas intencionais` }), ' do país.');
    // Estados que não informaram as mortes por intervenção no ano: sem elas, o total não se compara
    const cuidar = [...com].map((l) => [l.u, motivos(l.u)]).filter(([, m]) => m.length);
    const semInt = Object.entries(E.sem_intervencao || {}).filter(([, as]) => as.includes(ano)).map(([s]) => uf(s).nome);
    if (k === 'mvi' && semInt.length) {
      const varios = semInt.length > 1;
      leitura.append(` ${listaE(semInt)} não ${varios ? 'informaram' : 'informou'} ao Sinesp as mortes por intervenção de agentes do Estado em ${ano}: ${varios ? 'ficam' : 'fica'} fora das posições, e a taxa do Brasil fica um pouco abaixo da real.`);
    }

    leitura.append(` ${avisoIncompletos(E, ano)}${br.t == null ? '' : avisoBrasil(E, ano)}`);

    $('#es-fonte').textContent = `Fonte: Sinesp e população do IBGE. Cobertura em ${ano}: ${com.length} dos ${E.ufs.length} estados com o ano completo.`;

    // Nota dos números com asterisco
    const nota = $('#es-cautela');
    const nomesDe = (tipo) => cuidar.filter(([, m]) => m.some(([t]) => t === tipo)).map(([u]) => u.nome);
    const comEsc = nomesDe('esclarecer'), comDif = nomesDe('anuario');
    nota.hidden = !cuidar.length;
    nota.textContent = '* Compare com cuidado.'
      + (comEsc.length ? ` ${listaE(comEsc)}: muitas mortes a esclarecer (pelo menos 50 para cada 100 mortes violentas), e parte delas pode ser homicídio.` : '')
      + (comDif.length ? ` ${listaE(comDif)}: o número está a mais de 15% do que o Anuário do Fórum traz.` : '');

    // Tabela, com o Brasil no fim
    tabela($('#es-tabela'),
      ['Posição', 'Estado', 'Região', 'População', `Registros em ${ano}`, 'Por 100 mil habitantes', ...(k === 'morte_intervencao' ? ['Parte das mortes violentas'] : []), i > 0 ? `Variação da taxa sobre ${anos[i - 1]}` : 'Variação'],
      [...com, ...sem, ...(br.t == null ? [] : [br])].map((l) => {
        const ant = i > 0 ? taxa(l.u, k, i - 1) : null;
        const ehBr = l.u === E.brasil;
        return {
          classe: l.u.sigla === foco ? 'destaque' : ehBr ? 'referencia' : '',
          celulas: [l.pos ? String(l.pos) : '—', ehBr ? 'Brasil (referência)' : l.u.nome, ehBr ? '—' : l.u.regiao, f0(l.u.populacao[i]),
            l.n == null ? '—' : f0(l.n), l.t == null ? '—' : fmt(l.t) + (!ehBr && motivos(l.u).length ? '*' : ''), ...(k === 'morte_intervencao' ? [parte(l.u) == null ? '—' : `${f0(parte(l.u))}%`] : []), fVar(ant && l.t != null ? (l.t / ant - 1) * 100 : null)],
        };
      }));
    desenharEvolucao();
    guardar();
  };

  // Evolução: o estado em destaque e o Brasil sempre, mais até três estados
  const selAdd = $('#es-add');
  const opcoesAdd = () => {
    opcoes(selAdd, E.ufs.filter((u) => u.sigla !== foco && !escolhidos.includes(u.sigla)).map((u) => [u.sigla, u.nome]));
    $('#es-rotulo-add').textContent = foco ? `Comparar ${uf(foco).nome} e o Brasil com` : 'Comparar o Brasil com';
  };
  const noEv = $('#es-grafico');
  function desenharEvolucao() {
    const k = sel.value;
    $('#es-titulo-ev').textContent = `Evolução da taxa por 100 mil habitantes`;
    // Cores pelo papel: o destaque na 1ª, o Brasil na 2ª e os comparados nas seguintes
    const linhas = [...(foco ? [uf(foco)] : []), E.brasil, ...escolhidos.map(uf)];
    const corDe = (u) => cor(u === E.brasil ? 1 : u.sigla === foco ? 0 : 2 + escolhidos.indexOf(u.sigla));
    $('#es-fichas').replaceChildren(...linhas.map((u) => {
      const c = el('span', { class: 'cor' });
      c.style.background = corDe(u);
      const li = el('li', null, c, el('span', { text: u.nome }));
      if (escolhidos.includes(u.sigla)) {
        li.append(el('button', {
          type: 'button', 'aria-label': `Tirar ${u.nome}`, title: 'Tirar',
          onclick: () => { escolhidos.splice(escolhidos.indexOf(u.sigla), 1); mexeu = true; opcoesAdd(); desenharEvolucao(); guardar(); },
        }, '×'));
      }
      return li;
    }));
    const fmt = d3.max(linhas, (u) => d3.max(anos.map((_, i) => taxa(u, k, i)))) < 10 ? f2 : f1;
    graficoLinhas(noEv, linhas.map((u) => ({
      nome: u.nome, cor: corDe(u), marcadores: true, rotuloFinal: u.nome,
      pontos: anos.map((a, i) => ({ x: a, y: taxa(u, k, i), rotulo: String(a) })),
    })), {
      tipoX: 'ano', altura: 320, fmtY: fmt, fmtDica: (p) => `${fmt(p.y)} por 100 mil`,
      descricao: `${IUF[k].nome} por 100 mil habitantes, ${anos[0]} a ${anos[anos.length - 1]}, em ${linhas.map((u) => u.nome).join(', ')}`,
    });
    const falhas = linhas.filter((u) => u !== E.brasil).map((u) => avisoAnosEmBranco(E, u, k)).filter(Boolean).join(' ');
    $('#es-falhas').hidden = !falhas;
    $('#es-falhas').textContent = falhas;
  }
  $('#es-adicionar').addEventListener('click', () => {
    if (!selAdd.value) return;
    if (escolhidos.length >= 3) escolhidos.shift();
    escolhidos.push(selAdd.value);
    mexeu = true;
    opcoesAdd();
    desenharEvolucao();
    guardar();
  });
  opcoesAdd();

  const trocarFoco = (novo) => {
    if (novo === foco) return;
    foco = novo;
    selUf.value = foco;
    escolhidos = escolhidos.filter((s) => s !== foco);
    opcoesAdd();
    desenharRanking();
  };
  // Outra seção trocou o estado: segue, sem mudar o endereço da página
  const aplicar = (s) => { passivo = true; try { trocarFoco(s); } finally { passivo = false; } };
  estadoEscolhido.ouvir(aplicar);
  selUf.addEventListener('change', () => {
    mexeu = true;
    trocarFoco(selUf.value);
    anunciar(foco ? `${uf(foco).nome} em destaque` : 'Nenhum estado em destaque');
    estadoEscolhido.mudar(foco, aplicar);
  });
  sel.addEventListener('change', () => { mexeu = true; desenharRanking(); });
  selAno.addEventListener('change', () => { mexeu = true; desenharRanking(); });
  ligarCopiar($('#es-copiar'), $('#es-copiado'), link);
  $('#es-baixar').addEventListener('click', () => {
    const linhas = [];
    for (const u of [...E.ufs, E.brasil]) for (const [k, ind] of Object.entries(IUF)) anos.forEach((a, i) => {
      linhas.push([u.sigla, u.nome, a, ind.nome, u.valores[k][i] ?? '', 'habitantes', u.populacao[i], csvNum(taxa(u, k, i), 2)]);
    });
    baixarCSV('estados_sinesp.csv', ['uf', 'estado', 'ano', 'indicador', 'registros', 'taxa_por_100_mil_de', 'populacao_base', 'taxa_por_100_mil'], linhas);
  });
  aoRedimensionar(noEv, desenharEvolucao);
  desenharRanking();
  if (q) {
    // O estado do link vale para as outras seções, que já estão montadas quando isto roda
    if (foco) setTimeout(() => estadoEscolhido.mudar(foco, aplicar), 0);
    setTimeout(() => $('#estados').scrollIntoView(), 50);
  }
}
