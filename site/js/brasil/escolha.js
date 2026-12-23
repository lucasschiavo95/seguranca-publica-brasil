/* Estado escolhido na página do Brasil: escolher um estado numa seção leva as outras para ele.
   '' quer dizer o Brasil todo. Cada seção ouve as mudanças das outras, sem avisar de volta. */
import { intervaloMeses, listaE } from '../util.js';

const ouvintes = [];
export const estadoEscolhido = {
  ouvir: (fn) => ouvintes.push(fn),
  // origem: o ouvinte da seção que mudou, que não precisa ser avisado
  mudar: (uf, origem) => {
    for (const fn of ouvintes) {
      if (fn === origem) continue;
      try { fn(uf); } catch (erro) { console.error(erro); }
    }
  },
};

// Nome de um estado pela sigla ('BR' é o Brasil)
export const nomeUf = (E, s) => (s === 'BR' ? 'Brasil' : E.ufs.find((u) => u.sigla === s).nome);
// Estados em branco num ano porque o Sinesp tem só parte dos registros deles: a frase que explica
// (só: a sigla de um estado, para falar só dele)
export function avisoIncompletos(E, ano, so = null) {
  return Object.entries(E.incompletos || {}).filter(([uf, anos]) => anos[ano] && (!so || uf === so))
    .map(([uf, anos]) => `${nomeUf(E, uf)} fica sem dado em ${ano}: de ${intervaloMeses(anos[ano])}, o Sinesp tem só parte dos registros do estado.`).join(' ');
}
// O total do Brasil soma só os registros disponíveis: a frase para pôr junto do número nacional do ano
export const avisoBrasil = (E, ano) => (Object.values(E.incompletos || {}).some((anos) => anos[ano])
  ? ' Por isso o total do Brasil fica um pouco abaixo do real.' : '');
// O mesmo para um período de meses (os 24 meses que os totais de 12 meses comparam)
export function avisoBrasilMeses(E, M, meses) {
  return Object.entries(M.incompletos || {}).filter(([, ms]) => ms.some((m) => meses.includes(m)))
    .map(([uf, ms]) => `${nomeUf(E, uf)} enviou só parte dos registros de ${intervaloMeses(ms)}, e o total do Brasil fica um pouco abaixo do real.`).join(' ');
}
// Estados que não informaram as mortes por policiais num ano ou no anterior: elas faltam no total do
// Brasil, e a variação entre os dois anos também muda por isso
export function avisoSemIntervencao(E, ano) {
  const partes = [ano - 1, +ano].filter((a) => E.anos.includes(a)).map((a) => {
    const nomes = Object.entries(E.sem_intervencao || {}).filter(([, anos]) => anos.includes(a)).map(([uf]) => nomeUf(E, uf));
    return nomes.length ? `${listaE(nomes)} em ${a}` : '';
  }).filter(Boolean);
  if (!partes.length) return '';
  return `* Não informaram as mortes causadas por policiais: ${partes.join('; ')}. Elas faltam no total de mortes violentas do Brasil ${partes.length > 1 ? 'nesses anos' : 'nesse ano'}, que fica abaixo do real${+ano > E.anos[0] ? ', e isso afeta a variação' : ''}.`;
}
// Anos em branco de um estado num indicador: a frase que explica por que a linha do gráfico falha
export function avisoAnosEmBranco(E, u, k) {
  const vazios = E.anos.filter((a, i) => u.valores[k][i] == null);
  if (!vazios.length) return '';
  const semInt = k === 'mvi' ? vazios.filter((a) => (E.sem_intervencao?.[u.sigla] || []).includes(a)) : [];
  const parciais = vazios.filter((a) => E.incompletos?.[u.sigla]?.[a]);
  const resto = vazios.filter((a) => !semInt.includes(a) && !parciais.includes(a));
  const anos = (as) => listaE(as.map(String));
  return `${u.nome} fica sem dado ${[
    semInt.length && `em ${anos(semInt)}, porque não informou as mortes causadas por policiais`,
    parciais.length && `em ${anos(parciais)}, porque o Sinesp tem só parte dos registros`,
    resto.length && (resto.length === E.anos.length ? 'em todos os anos, porque não informou esse dado ao Sinesp' : `em ${anos(resto)}, porque não informou todos os meses`),
  ].filter(Boolean).join('; e ')}.`;
}
// Opções de estado de um <select>, com uma primeira opção à parte (Brasil, nenhum...)
export const opcoesUf = (E, primeira) => [...(primeira ? [primeira] : []), ...E.ufs.map((u) => [u.sigla, u.nome])];
