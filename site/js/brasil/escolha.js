/* Estado escolhido na página do Brasil: escolher um estado numa seção leva as outras para ele.
   '' quer dizer o Brasil todo. Cada seção ouve as mudanças das outras, sem avisar de volta. */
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
// Opções de estado de um <select>, com uma primeira opção à parte (Brasil, nenhum...)
export const opcoesUf = (E, primeira) => [...(primeira ? [primeira] : []), ...E.ufs.map((u) => [u.sigla, u.nome])];
