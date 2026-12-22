/* Estado escolhido na página do Brasil: escolher um estado numa seção leva as outras para ele.
   '' quer dizer o Brasil todo. Cada seção ouve as mudanças das outras, sem avisar de volta. */
import { intervaloMeses } from '../util.js';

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
// Opções de estado de um <select>, com uma primeira opção à parte (Brasil, nenhum...)
export const opcoesUf = (E, primeira) => [...(primeira ? [primeira] : []), ...E.ufs.map((u) => [u.sigla, u.nome])];
