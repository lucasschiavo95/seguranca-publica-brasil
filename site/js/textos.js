/* O que cada indicador conta, em linguagem simples (os detalhes estão em metodologia.html). */

// Página do RJ: ação policial (ISP)
export const DESCRICOES_ACOES = {
  apf: 'Adultos presos em flagrante. Conta pessoas: um registro com três presos conta três. Série desde 2006.',
  cmp: 'Adultos presos por ordem da Justiça (mandado de prisão). Conta pessoas. Série desde 2006.',
  aaapai: 'Adolescentes apreendidos em flagrante por ato infracional. Conta adolescentes. Série desde 2006.',
  cmba: 'Adolescentes apreendidos por ordem da Justiça (mandado de busca e apreensão). Conta adolescentes. Série desde 2006.',
  apreensao_drogas: 'Registros de ocorrência com apreensão de drogas, por tráfico, por posse para uso ou sem autor identificado. Conta registros, não a quantidade de droga.',
  trafico_drogas: 'Registros com algum título de tráfico de drogas. Um mesmo registro pode ter tráfico e posse. Série desde 2006.',
  posse_drogas: 'Registros com algum título de posse ou porte de drogas para uso. Série desde 2006.',
  armas_fogo: 'Armas de fogo apreendidas: pistolas, revólveres, fuzis, espingardas, armas caseiras e outras. Não inclui simulacros nem armas brancas. Série desde 2007.',
  fuzis: 'Fuzis apreendidos. Fazem parte das armas de fogo. Série desde 2007.',
  recuperacao_veiculos: 'Veículos recuperados pela polícia. Não são necessariamente veículos roubados ou furtados no mesmo mês ou na mesma área. Conta registros.',
  policiais_mortos: 'Policiais militares e civis mortos durante o serviço, do arquivo de policiais mortos do ISP. Conta vítimas.',
};
// Página do RJ: indicadores de crime do ISP
export const DESCRICOES = {
  letalidade_violenta: 'Mortes violentas intencionais: homicídios dolosos e feminicídios, latrocínios, lesões corporais seguidas de morte e mortes causadas por policiais e outros agentes do Estado. Conta vítimas.',
  hom_doloso: 'Assassinatos intencionais, incluindo feminicídios. Desde outubro de 2024 o ISP publica o feminicídio à parte; aqui os dois são somados para a série continuar comparável. Conta vítimas.',
  hom_por_interv_policial: 'Pessoas mortas por policiais ou outros agentes do Estado em serviço. Conta vítimas.',
  latrocinio: 'Roubo seguido da morte da vítima. Conta vítimas.',
  total_roubos: 'Todos os roubos, isto é, subtrações com violência ou ameaça: na rua, de veículo, de carga, a comércio, a residência e outros. Conta casos.',
  roubo_rua: 'Roubos a pedestres, de celular e dentro de ônibus e outros coletivos. Conta casos.',
  roubo_veiculo: 'Roubos de carros, motos e outros veículos. Conta casos.',
  roubo_carga: 'Roubos de mercadorias transportadas, inclusive de caminhões com a carga. Conta casos.',
  total_furtos: 'Todos os furtos, isto é, subtrações sem violência: de veículo, de celular, a pedestres, em coletivos e outros. Boa parte não é registrada. Conta casos.',
  estupro: 'Estupros registrados, contra vítimas de qualquer idade. É um crime com muita subnotificação. Conta vítimas.',
  pol_militares_mortos_serv: 'Policiais militares mortos durante o serviço. Conta vítimas.',
  tentat_hom: 'Tentativas de assassinato em que a vítima sobreviveu. Conta vítimas.',
  lesao_corp_dolosa: 'Agressões intencionais que causam ferimento, inclusive as de violência doméstica. Conta vítimas.',
  ameaca: 'Ameaças de causar mal grave, por palavra, gesto ou escrito. Depende muito de a vítima registrar. Conta vítimas.',
  roubo_transeunte: 'Roubos a pessoas na rua, sem contar os de celular, que o ISP separa. Conta casos.',
  roubo_celular: 'Roubos em que o celular foi levado. Conta casos.',
  roubo_em_coletivo: 'Roubos dentro de ônibus, vans e outros veículos de transporte coletivo. Conta casos.',
  roubo_comercio: 'Roubos a lojas, bares, farmácias e outros estabelecimentos comerciais. Conta casos.',
  roubo_residencia: 'Roubos dentro de casas e apartamentos. Conta casos.',
  furto_transeunte: 'Furtos a pessoas na rua, sem violência, sem contar os de celular. Conta casos.',
  furto_celular: 'Furtos de celular, sem violência ou ameaça. Conta casos.',
  furto_veiculos: 'Furtos de carros, motos e outros veículos, sem violência. Conta casos.',
  estelionato: 'Golpes para obter vantagem enganando a vítima, como fraudes por telefone, internet e Pix. Conta casos.',
  extorsao: 'Constranger alguém, com violência ou ameaça, a entregar dinheiro ou bens. Inclui a cobrança de "taxas" por grupos armados quando registrada. Conta casos.',
  hom_culposo: 'Mortes no trânsito sem intenção de matar: atropelamentos, colisões e outros acidentes registrados na polícia. Conta vítimas.',
  lesao_corp_culposa: 'Feridos no trânsito sem intenção de ferir: atropelamentos, colisões e outros acidentes. Conta vítimas.',
  pessoas_desaparecidas: 'Registros de desaparecimento de pessoas. Não é crime em si; muitas pessoas são encontradas depois. Conta vítimas.',
};
// Página do RJ: avisos sobre mudanças na série de um indicador
export const AVISOS = {
  estupro: 'Até 2008 o ISP somava o atentado violento ao pudor ao estupro; em 2009 a lei passou a tratar os dois como estupro. A comparação com os anos anteriores a 2009 não é direta.',
};
// Página do Brasil: indicadores do Sinesp por estado
export const DESCRICOES_UF = {
  mvi: 'Homicídio doloso, feminicídio, latrocínio, lesão corporal seguida de morte e morte por intervenção de agente do Estado: o mesmo conjunto que o Anuário do Fórum Brasileiro de Segurança Pública chama de mortes violentas intencionais. É o que mais se parece com a letalidade violenta do ISP. Conta vítimas.',
  homicidio: 'Homicídio doloso e feminicídio somados. Conta vítimas.',
  morte_intervencao: 'Mortes causadas por policiais e outros agentes do Estado, informadas pela secretaria estadual. Conta vítimas.',
  latrocinio: 'Roubo seguido da morte da vítima. Conta vítimas.',
  tentativa_homicidio: 'Tentativas de assassinato em que a vítima sobreviveu. Conta vítimas.',
  estupro: 'Estupro e estupro de vulnerável (vítima menor de 14 anos ou sem condição de resistir). É um crime com muita subnotificação. Conta vítimas.',
  roubo_veiculo: 'Roubos de carros, motos e outros veículos. Conta ocorrências.',
  furto_veiculo: 'Furtos de carros, motos e outros veículos. Conta ocorrências.',
  roubo_carga: 'Roubos de carga. Conta ocorrências.',
  mortes_esclarecer: 'Mortes registradas sem indício de crime e sem causa definida. Muitas mortes a esclarecer podem esconder homicídios e tornam a comparação menos confiável. Conta vítimas.',
  transito: 'Mortes no trânsito e em decorrência dele, exceto homicídio doloso, informadas pela secretaria estadual. Conta vítimas.',
  desaparecidos: 'Registros de desaparecimento de pessoas. Conta vítimas.',
  armas: 'Armas de fogo apreendidas pelas polícias estaduais. Conta armas.',
  mvi_mulheres: 'Mulheres vítimas de mortes violentas intencionais (homicídio, feminicídio, latrocínio, lesão corporal seguida de morte e morte por intervenção de agente do Estado). A taxa é por 100 mil mulheres. Inclui as vítimas de feminicídio e também as mulheres mortas em outras circunstâncias.',
  fuzis: 'Fuzis entre as armas de fogo apreendidas pelas polícias estaduais. Conta armas.',
  mandados: 'Mandados de prisão cumpridos pelas polícias estaduais. Mede o trabalho da polícia, não a quantidade de crime. Conta mandados.',
};
// Página do Brasil: indicadores do Sinesp por município (os iguais aos dos estados vêm de lá)
export const DESCRICOES_MUN = {
  mortes_violentas: 'Homicídio doloso, feminicídio, latrocínio e lesão corporal seguida de morte. Sem as mortes causadas por policiais e outros agentes do Estado, que o Sinesp só publica por estado. Conta vítimas.',
  homicidio: DESCRICOES_UF.homicidio,
  latrocinio: DESCRICOES_UF.latrocinio,
  tentativa_homicidio: DESCRICOES_UF.tentativa_homicidio,
  transito: 'Mortes no trânsito e em decorrência dele, exceto homicídio doloso. Conta vítimas.',
  mortes_esclarecer: 'Mortes registradas sem indício de crime e sem causa definida. Muitas delas podem esconder homicídios. Conta vítimas.',
  mandados: DESCRICOES_UF.mandados,
};
