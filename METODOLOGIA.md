# Como os dados são calculados

O site tem duas páginas. A principal mostra o Brasil, os 27 estados e os 5.571 municípios com
os dados do Sinesp, do Ministério da Justiça, que reúne o que as secretarias de segurança de
todos os estados informam em definições comuns. A página do Rio de Janeiro usa os dados do
ISP-RJ, mais detalhados: por delegacia, mês a mês desde 2003 e com dezenas de tipos de crime.
O gasto vem do que cada governo estadual declara ao Tesouro Nacional, e a população e a
inflação, do IBGE. Este documento diz de onde vem cada dado, como cada número é
calculado e como os dados foram conferidos.

Os scripts que fazem as contas estão em `scripts/`, e `scripts/testar_dados.py` refaz as
conferências descritas no fim deste documento.

## Fontes

| Dado | Fonte | Arquivo |
|---|---|---|
| Crimes registrados, por delegacia e mês, desde 2003 | [ISP-RJ](https://www.ispdados.rj.gov.br/) | `BaseDPEvolucaoMensalCisp.csv` |
| Gasto do estado com segurança pública | [SICONFI/Tesouro Nacional](https://apidatalake.tesouro.gov.br/docs/siconfi/), Declaração de Contas Anuais (DCA), Anexo I-E | `dca_<ano>.json` |
| Gasto por tipo de despesa, 2021 a 2023 | SICONFI, Matriz de Saldos Contábeis (MSC) | `msc/e_<ano>_<n>.json` |
| População por município | IBGE, estimativas da população (SIDRA, tabela 6579) | `pop_estimativas.json` |
| Inflação | IBGE, IPCA número-índice (SIDRA, tabela 1737) | `ipca_indice.json` |
| Armas apreendidas, por delegacia e mês, desde 2007 | ISP-RJ | `ArmasApreendidasEvolucaoCisp.csv` |
| Policiais mortos em serviço, por delegacia e mês, desde 2003 | ISP-RJ | `PoliciaisMortos.csv` |
| Taxa de elucidação da letalidade violenta, por semestre | ISP-RJ | `base_elucidacao.csv` (no site do ISP, `base_elucidacao..csv`) |
| Os 27 estados e os municípios, por mês, desde 2015 | [Sinesp VDE](https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/dados-nacionais-1/base-de-dados-e-notas-metodologicas-dos-gestores-estaduais-sinesp-vde-2022-e-2023), Ministério da Justiça | `sinesp/bancovde-<ano>.xlsx`, somados em `dados/sinesp_uf.json` |
| População dos estados | IBGE, estimativas da população (SIDRA, tabela 6579) | `pop_uf.json` |
| População de todos os municípios do país | IBGE, estimativas da população (SIDRA, tabela 6579) | `pop_municipios_br.json` |
| Gasto dos 27 estados com segurança, desde 2019 | SICONFI, DCA Anexo I-E e MSC de dezembro de cada estado | somados em `dados/gasto_uf.json` por `scripts/gasto_estados.py` |
| Conferência: crimes do estado e por município | ISP-RJ | `conferencia/*.csv` |

`scripts/baixar.sh` baixa todos os arquivos para `dados/brutos/`.

## O que é um registro de crime

O ISP monta suas estatísticas a partir dos registros de ocorrência feitos na Polícia Civil.
Três regras do ISP valem para todos os indicadores:

- **Data:** conta o mês em que o registro foi feito, não o mês do fato. Um homicídio de
  dezembro registrado em janeiro conta em janeiro.
- **Lugar:** conta a delegacia da área onde o fato aconteceu, não a delegacia onde foi
  registrado.
- **Vítimas ou casos:** crimes contra a pessoa (homicídio, estupro) contam vítimas. Crimes
  contra o patrimônio (roubo, furto) contam casos, qualquer que seja o número de vítimas.

O ISP revisa os registros depois de publicados, quando um ferido morre ou uma corregedoria
reclassifica um caso. Os meses mais recentes ainda podem mudar: costumam estar na fase
"consolidado sem errata", e os anteriores, em "consolidado com errata". O site diz, no topo,
quais meses ainda podem ser revistos na versão publicada. Por isso um total do site pode diferir em poucos registros de uma notícia antiga
sobre o mesmo mês.

Registro não é o mesmo que crime. Roubos e furtos têm subnotificação, porque muita gente não
registra, e uma mudança na disposição de registrar muda a série sem que o crime tenha mudado.

## Indicadores

O site tem 27 indicadores, em cinco grupos. Todos vêm do arquivo por delegacia do ISP.

| Indicador no site | Como o ISP conta | Unidade |
|---|---|---|
| **Mortes violentas** | | |
| Mortes violentas intencionais (no ISP, "letalidade violenta") | Homicídio doloso + lesão corporal seguida de morte + latrocínio + morte por intervenção de agente do Estado | vítimas |
| Homicídio doloso | Homicídio doloso, com a coluna à parte criada em outubro de 2024 (veja abaixo) | vítimas |
| Morte por intervenção de agente do Estado | Mortes causadas por policiais e outros agentes do Estado em serviço | vítimas |
| Latrocínio | Roubo seguido de morte | vítimas |
| **Violência contra a pessoa** | | |
| Tentativa de homicídio | Tentativa de homicídio, com a coluna à parte criada em outubro de 2024 (veja abaixo) | vítimas |
| Lesão corporal dolosa | Agressão intencional com ferimento | vítimas |
| Estupro | Estupro | vítimas |
| Ameaça | Ameaça | vítimas |
| **Roubos** | | |
| Roubos (total) | Soma de 13 tipos: a transeunte, de celular, em coletivo, de veículo, de carga, a comércio, a residência, a banco, de caixa eletrônico, com condução para saque, após saque, de bicicleta e outros | casos |
| Roubos de rua | Roubo a transeunte + roubo de celular + roubo em coletivo | casos |
| Roubo a pedestre | Roubo a transeunte (sem os de celular, que o ISP separa) | casos |
| Roubo de celular | Roubo de telefone celular | casos |
| Roubo em ônibus e outros coletivos | Roubo em coletivo | casos |
| Roubo de veículo | Roubo de veículo | casos |
| Roubo de carga | Roubo de carga, de carga de combustível, de veículo com carga e parcial de carga | casos |
| Roubo a estabelecimento comercial | Roubo a estabelecimento comercial | casos |
| Roubo a residência | Roubo a residência | casos |
| **Furtos e golpes** | | |
| Furtos (total) | Soma de 6 tipos: de veículo, a transeunte, em coletivo, de celular, de bicicleta e outros | casos |
| Furto a pedestre | Furto a transeunte (sem os de celular) | casos |
| Furto de celular | Furto de telefone celular | casos |
| Furto de veículo | Furto de veículo | casos |
| Estelionato (golpes) | Estelionato | casos |
| Extorsão | Extorsão | casos |
| **Trânsito e outros registros** | | |
| Homicídio culposo no trânsito | Homicídio culposo de trânsito: atropelamento, colisão e outros | vítimas |
| Lesão corporal culposa no trânsito | Lesão corporal culposa de trânsito | vítimas |
| Pessoas desaparecidas | Registro de pessoa desaparecida (não é crime) | vítimas |
| Policiais militares mortos em serviço | Policiais militares mortos em serviço | vítimas |

Cuidados com indicadores específicos:

- **Homicídio doloso e tentativa de homicídio:** desde outubro de 2024 (Lei federal
  14.994/2024), o ISP publica parte dos homicídios dolosos e das tentativas de homicídio em
  colunas novas, à parte. O site soma as colunas novas às antigas, para a série não cair de
  forma artificial em outubro de 2024: o homicídio doloso conta todas as vítimas, como antes.
  A letalidade violenta do ISP já inclui todas. Somadas, a tentativa de homicídio não tem
  quebra (média de 345 por mês de julho a setembro de 2024 e de 346 de outubro a dezembro).
- **Crimes que dependem de a vítima ir à delegacia,** como estelionato, ameaça e furto, mudam
  também quando fica mais fácil ou mais difícil registrar. Uma alta pode ser mais crime, mais
  registro ou as duas coisas.
- **Estupro antes de 2009:** em 2009 a lei passou a tratar o atentado violento ao pudor como
  estupro. Antes de 2009, o ISP soma os dois na mesma coluna. Isso só afeta a série do estado
  (o gráfico da visão geral), porque a série por área começa em 2014.
- **Roubo e furto de bicicleta** entram nos totais a partir de junho de 2015, quando o ISP
  passou a separá-los. Antes disso estavam em "outros".
- **Latrocínio** conta vítimas na letalidade violenta e casos no total de roubos (dentro de
  "outros roubos").

## Áreas

O ISP organiza os dados por delegacia. A maioria das delegacias atende um município só, mas
algumas atendem dois ou mais. Nesses casos não dá para separar os registros por município, e
os municípios viram uma área só. Se uma delegacia atendeu dois municípios em qualquer mês desde
2014, eles ficam juntos na série inteira, para que a área seja a mesma em todos os anos.

Isso resulta em 82 áreas: 73 municípios sozinhos e 9 grupos.

- Aperibé e Santo Antônio de Pádua
- Areal, Comendador Levy Gasparian e Três Rios
- Carapebus e Quissamã
- Cardoso Moreira e Italva
- Cordeiro e Macuco
- Itaperuna e São José de Ubá
- Miguel Pereira e Paty do Alferes
- Natividade e Varre-Sai
- Porto Real e Quatis

A série por área começa em 2014. Antes disso outras delegacias também eram compartilhadas
(Queimados e Japeri até 2003, Magé e Guapimirim até 2010, por exemplo), e começar antes
obrigaria a juntar mais municípios.

Os nomes seguem a grafia oficial do IBGE. O ISP escreve três de outro jeito: Bom Jesus de
Itabapoana, Paty dos Alferes e Trajano de Morais.

A região de cada área (Capital, Baixada Fluminense, Grande Niterói ou Interior) é a do ISP. Em
julho a novembro de 2026 o ISP marcou Paraty como Capital; o site usa a região que aparece na maior
parte dos meses.

## População

As taxas usam as estimativas anuais da população de cada município feitas pelo IBGE. A
população de uma área é a soma dos seus municípios, e a do estado é a soma dos 92.

- **2014 a 2021 e de 2024 em diante:** estimativa do IBGE para o ano. Quando um ano ainda não
  tem estimativa, o site repete a do último ano publicado.
- **2022 e 2023:** o IBGE não fez estimativas nesses anos, porque publicou o Censo. O site
  interpola em linha reta entre 2021 e 2024: 2022 = 2021 + ⅓ × (2024 − 2021), e 2023 =
  2021 + ⅔ × (2024 − 2021).
- **Por que não o Censo 2022:** o Censo contou 16,1 milhões de pessoas no estado, cerca de
  1,4 milhão a menos que a estimativa de 2021 e 1,2 milhão a menos que a de 2024. Usar o
  Censo criaria uma alta falsa nas taxas de 2022.
- **Revisão de 2018:** as estimativas do IBGE sobem 2,6% de 2017 para 2018, porque o IBGE
  revisou a projeção da população naquele ano. As taxas caem 2,6% nessa passagem por esse
  motivo, não por mudança nos registros.

## Fórmulas

**Taxa por 100 mil habitantes**

    taxa = registros ÷ população × 100.000

- Por ano: os registros dos 12 meses do ano, divididos pela população do ano. Um ano só entra
  na visão por ano quando o período escolhido cobre os 12 meses dele.
- Por mês: os registros do mês, divididos pela população do ano. Uma taxa mensal é cerca de 12
  vezes menor que uma anual.

**Últimos 12 meses ou um ano** (cartões da visão geral e da ação policial, mapa e ranking)

- Registros: a soma dos 12 meses mais recentes da base. O período aparece no site, junto a
  cada número.
- Variação: `(últimos 12 meses ÷ 12 meses anteriores − 1) × 100`. Comparar 12 meses com os 12
  anteriores evita o efeito das estações do ano, que aparece quando se compara um mês com o
  anterior.
- Taxa do ranking: a soma dos últimos 12 meses dividida pela população do ano do mês mais
  recente.
- Com um ano escolhido no menu "Período": a soma de janeiro a dezembro, comparada com a do ano
  anterior, e a população daquele ano. Só aparecem anos com os 12 meses na base.

**Média de 12 meses** (gráfico da visão geral): para cada mês, a média dos registros daquele
mês e dos 11 anteriores. Ela começa no 12º mês da série.

**Gasto com segurança**

- **O que entra:** a despesa liquidada do governo do estado na função 06, Segurança Pública,
  da DCA. A despesa é liquidada quando o serviço foi prestado ou o bem entregue e o pagamento
  foi reconhecido. Entram a folha da Polícia Militar, da Polícia Civil e dos Bombeiros, o
  custeio e os investimentos. Os gastos das prefeituras e da União não entram.
- **Correção pela inflação:** cada ano é trazido a reais do último mês com IPCA publicado
  (o mês aparece no site), pela fórmula abaixo. A média do ano é usada porque o gasto se distribui
  ao longo dos 12 meses.
- **Por habitante:** gasto corrigido ÷ população do estado no ano. A população é a mesma das
  taxas de crime.

    fator do ano = IPCA do mês-base ÷ média do IPCA nos 12 meses do ano
    gasto corrigido = gasto do ano × fator do ano

**Salto de 2022:** a DCA só dá o total. Para ver o que subiu, o site usa a MSC, que traz o
gasto por natureza da despesa. A despesa liquidada é o saldo de dezembro das contas
6.2.2.1.3.03 (liquidada a pagar) e 6.2.2.1.3.04 (paga), na função 06. Os grupos são:

| Grupo no site | Naturezas da despesa |
|---|---|
| Folha dos militares (PM e Bombeiros) | Pessoal (grupo 1), elementos 12, 15 e 17: vencimentos, diárias e outras despesas variáveis de militares |
| Folha dos civis | Pessoal, elementos 04, 11, 14 e 16: contratos temporários, vencimentos, diárias e outras despesas variáveis de civis |
| Contribuição patronal e outros encargos | Demais elementos de pessoal (obrigações patronais, sentenças, exercícios anteriores) |
| Custeio | Outras despesas correntes (grupo 3) |
| Investimento | Investimentos e inversões financeiras (grupos 4 e 5) |

Os totais da MSC ficam cerca de 5% acima dos da DCA, porque a MSC inclui a despesa
intraorçamentária: pagamentos entre órgãos do próprio estado, como a contribuição patronal
ao seu fundo de previdência. Por isso o aumento de 2021 para 2022 é de R$ 3,8 bilhões na DCA e de
R$ 4,1 bilhões na MSC. A participação de cada grupo é calculada sobre o total da MSC.

## Panorama do Brasil

A abertura da página principal e o panorama somam os 27 estados no Sinesp, mês a mês desde
janeiro de 2018. Um mês do Brasil só entra quando os 27 estados informaram o evento; os
cartões comparam a soma dos últimos 12 meses com a dos 12 anteriores ou, com um ano escolhido
no menu "Período", o ano inteiro com o anterior. Os meses mais recentes
ainda podem mudar: os estados revisam os números depois de enviá-los. A taxa da abertura
divide a soma dos últimos 12 meses pela população estimada do último ano completo.

## Comparação com os outros estados

O ISP só cobre o Rio de Janeiro. Para comparar com os outros estados, o site usa o Sinesp VDE,
do Ministério da Justiça, que reúne os números que as secretarias de segurança dos 27 estados
enviam todo mês, em definições comuns. O site usa só o que a secretaria estadual informou
(abrangência "Estadual"), sem os números da Polícia Federal e da Polícia Rodoviária Federal.

Na seção, o visitante pode escolher um estado em destaque (nenhum vem selecionado). A posição
é a do estado entre os que informaram os 12 meses daquele ano, da maior taxa para a menor;
estados com a mesma taxa (em geral zero) dividem a posição.

| Indicador | Eventos do Sinesp somados |
|---|---|
| Mortes violentas intencionais | Homicídio doloso + latrocínio + lesão corporal seguida de morte + morte por intervenção de agente do Estado |
| Mortes violentas (sem as causadas por policiais) | Homicídio doloso + latrocínio + lesão corporal seguida de morte |
| Morte por intervenção de agente do Estado | Morte por intervenção de agente do Estado |
| Homicídio doloso | Homicídio doloso, com os que o Sinesp publica num evento à parte |
| Latrocínio | Roubo seguido de morte |
| Tentativa de homicídio | Tentativa de homicídio, com as que o Sinesp publica num evento à parte |
| Estupro | Estupro + estupro de vulnerável |
| Roubo de veículo, furto de veículo, roubo de carga | O evento de mesmo nome |
| Mortes a esclarecer | Mortes a esclarecer (sem indício de crime) |
| Mortes no trânsito | Morte no trânsito ou em decorrência dele (exceto homicídio doloso) |
| Pessoas desaparecidas | Pessoa desaparecida |
| Armas de fogo apreendidas | Arma de fogo apreendida |
| Fuzis apreendidos | Arma de fogo apreendida, só as do tipo fuzil |
| Mandados de prisão cumpridos | Mandado de prisão cumprido |

- **Três medidas de mortes violentas:** a principal é a de mortes violentas intencionais, com a mesma
  soma do Anuário do Fórum. A segunda deixa de fora as mortes causadas por agentes do Estado: é um
  número complementar, e não o total de mortes violentas intencionais. A terceira conta só as mortes
  causadas por agentes do Estado. A primeira é sempre a soma das outras duas.
- **Parte das mortes violentas:** mortes por intervenção de agentes do Estado ÷ mortes violentas
  intencionais × 100, no mesmo lugar e período. Fica em branco se faltar um dos dois números.
- **Homicídio e tentativa de homicídio:** o Sinesp publica parte dos homicídios e das
  tentativas em eventos à parte, e o site soma todos. Quem somar na planilha só o evento
  "Homicídio doloso", ou só "Tentativa de homicídio", chega a um número menor que o do site. O
  mesmo vale para as mortes violentas intencionais e para os números por município.
- **Mortes violentas intencionais** é o mesmo conjunto que o Anuário do Fórum Brasileiro de
  Segurança Pública usa com esse nome. Na página do RJ, o mesmo nome é dado à letalidade
  violenta do ISP, que soma os mesmos quatro crimes; os totais das duas fontes diferem um pouco,
  como explicado abaixo.
- **Taxa:** `registros do ano ÷ população do estado no ano × 100.000`. A população é a
  estimativa do IBGE para cada estado, com 2022 e 2023 interpolados entre 2021 e 2024, como
  nos municípios. O Brasil é a soma dos 27 estados. No ranking ele não
  ocupa posição: aparece como uma linha tracejada de referência que corta as barras.
- **Fuzis:** o tipo de arma vem na própria linha do Sinesp. No RJ, os fuzis do Sinesp são
  iguais aos do ISP (922 no ISP e 924 no Sinesp em 2025, por revisão de meses).
- **Período:** um ano só entra se os 27 estados tiverem os 12 meses de homicídio, nenhum com
  zero. Um mês sem homicídio num estado inteiro é sinal de que ele não enviou os dados: o
  Espírito Santo não tem 2015, e Goiás e Roraima têm meses zerados até 2017. Por isso a
  comparação começa em 2018 e vai até o último ano completo. Quando falta um mês de outro
  evento, só aquele indicador fica em branco naquele estado e ano (acontece com a tentativa
  de homicídio de Tocantins em 2018), e também no total do Brasil.
- **Zero no ano inteiro:** o Sinesp mostra zero quando o estado não enviou um evento. Em morte
  por intervenção de agente do Estado, tentativa de homicídio, roubo e furto de veículo, mortes
  a esclarecer, mortes no trânsito, pessoas desaparecidas, armas apreendidas e mandados de
  prisão, um estado inteiro com zero no ano é tratado como dado não informado: fica em branco,
  e o total do Brasil daquele ano também. Exemplos: a Bahia não tem mortes por intervenção em
  2018 e 2019, Minas Gerais e Santa Catarina não usam "mortes a esclarecer", e o Ceará não tem
  mandados de 2018 a 2020. Latrocínio, roubo de carga e fuzis ficam com o zero, porque um
  estado pequeno pode passar um ano sem nenhum.
- **Meses que o estado não informou:** às vezes o Sinesp traz zero, ou quase, só em alguns meses.
  Nos mesmos indicadores do item anterior, `scripts/montar_estados.py` procura três casos, e nenhum
  deles é tratado como queda do crime:
  - **meses zerados** em que, pela média dos meses vizinhos, eram esperados pelo menos 10 casos.
    Exemplo: a Paraíba só informou janeiro e fevereiro das armas apreendidas em 2018;
  - **registro parcial de um indicador:** de 3 a 24 meses seguidos com menos de 20% do normal, em
    média, que depois volta a subir. Exemplo: as mortes no trânsito do Amazonas de outubro de 2019 a
    abril de 2021;
  - **registro incompleto do estado inteiro:** 3 meses seguidos ou mais em que crimes diferentes
    ficam juntos abaixo de 65% do normal. O único caso é o de Mato Grosso do Sul, de agosto de 2025
    a fevereiro de 2026, com cerca de metade dos registros. Para 2025, o Sinesp soma 341 homicídios
    no estado, e o Anuário do Fórum, com dados da secretaria, 486.
- **O que o site faz nesses casos:** o ano fica em branco no estado e nos municípios dele, fora das
  posições. No panorama, os meses zerados ou parciais ficam em branco. Os meses de registro
  incompleto do estado inteiro aparecem sombreados, sem a comparação com os 12 meses anteriores.
  Se o estado corrigir os dados no Sinesp, os números voltam sozinhos na atualização seguinte.
- **E no total do Brasil:** ele soma tudo o que está no Sinesp, porque o que falta desses estados é
  pouco (se passar de 2% do total, o ano do Brasil também fica em branco). Quando um estado tem
  registros incompletos, um aviso junto do número diz que o total do país fica um pouco abaixo do real. Se o atraso é nos meses
  mais recentes, o total daquele indicador para no último mês que todos informaram. As mortes
  violentas de um estado param junto com as mortes por intervenção dele; as do Brasil continuam.
- **Estados que não informaram as mortes por intervenção:** na Bahia (2018 e 2019), em Mato Grosso
  (2018) e em Rondônia (2018, 2019 e 2021), as mortes violentas intencionais somam zero mortes
  por intervenção de agentes do Estado, porque elas não foram informadas. Nesses anos o estado
  fica sem o total de mortes violentas e sem posição, porque a taxa sairia mais baixa que a real. O
  homicídio, o latrocínio e as mortes violentas sem as causadas por agentes continuam no site. O total do Brasil soma o que existe, com um aviso.
- **Asterisco nos rankings:** marca o estado cujo número pede cuidado na comparação, por um de dois
  motivos. O primeiro, nas mortes violentas e no homicídio, é ter pelo menos 50 mortes a esclarecer
  para cada 100 mortes violentas, porque parte delas pode ser homicídio. O segundo é o número estar
  a mais de 15% (e de 10 casos) do que o Anuário do Fórum traz para o mesmo estado e ano. A posição
  no ranking não muda. Sem asterisco não quer dizer dado perfeito: o Anuário só permite conferir as
  mortes violentas desde 2018 e os outros indicadores em 2024 e 2025.
- **O RJ no Sinesp e no ISP:** latrocínio, morte por intervenção de agente do Estado, roubo e
  furto de veículo são iguais nas duas fontes em todos os anos. O homicídio doloso do RJ no
  Sinesp fica acima do que o ISP publica, numa diferença muito próxima da soma dos encontros
  de cadáver e de ossada do ISP (em 2025: 3.447 no Sinesp; 2.949 no ISP; 3.446 no ISP somando
  os encontros). Por isso o total de mortes violentas do RJ nesta seção é maior que a
  letalidade violenta do resto do site. O roubo de carga também difere desde 2023.
- **Cuidados:** cada estado registra e classifica as ocorrências do seu jeito, e a qualidade
  dos dados varia. Onde há muitas mortes a esclarecer, homicídios podem estar escondidos nessa
  categoria.
- **Atualização:** cada planilha anual do Sinesp tem cerca de 25 MB. Os anos já somados ficam
  em `dados/sinesp_uf.json`, e a atualização semanal baixa de novo só o ano passado e o
  corrente (`scripts/somar_sinesp.py` e `scripts/montar_estados.py`). Se o download falhar, o
  site continua com o que já estava somado.

## Municípios

O Sinesp traz por município só uma parte dos eventos: homicídio doloso,
latrocínio, lesão corporal seguida de morte, tentativa de homicídio, mortes
no trânsito, mortes a esclarecer e mandados de prisão cumpridos. Estupro, roubos, furtos,
armas apreendidas e mortes por intervenção de agentes do Estado vêm só com o total do estado.
Por isso a seção de municípios tem estes indicadores:

| Indicador | Eventos do Sinesp somados |
|---|---|
| Mortes violentas (sem as causadas por policiais) | Homicídio doloso + latrocínio + lesão corporal seguida de morte |
| Homicídio doloso | Homicídio doloso, com os que o Sinesp publica num evento à parte |
| Latrocínio | Roubo seguido de morte |
| Tentativa de homicídio | Tentativa de homicídio, com as que o Sinesp publica num evento à parte |
| Mortes no trânsito | Morte no trânsito ou em decorrência dele (exceto homicídio doloso) |
| Mortes a esclarecer | Mortes a esclarecer (sem indício de crime) |
| Mandados de prisão cumpridos | Mandado de prisão cumprido |

- **Anos:** os mesmos da comparação entre estados (2018 até o último ano completo). Os
  números são anuais: por município, os meses variam demais.
- **Nomes:** o Sinesp identifica o município pelo nome. O site casa o nome com o código do
  IBGE dentro de cada estado, sem acentos; seis nomes escritos de outro jeito são corrigidos à
  mão (por exemplo, Açu, no Sinesp, é Assú no IBGE). Todos os municípios do Sinesp têm par
  no IBGE.
- **O texto do município:** o cartão compara a taxa do ano escolhido com a do primeiro ano com
  dado. Ele só diz que a taxa subiu ou caiu quando a diferença é maior que a oscilação normal de
  contagens pequenas (dois desvios-padrão, tratando os casos como contagens de Poisson). Se não
  for, diz que mudou pouco ou que os casos são poucos para saber. "Perto" da taxa do Brasil é uma
  diferença de menos de 5%. Mandados e mortes a esclarecer ficam sem essa frase, porque dependem
  mais do registro de cada estado.
- **Zeros suspeitos:** alguns municípios têm zero num ano e muitos casos nos outros. Curitiba, por
  exemplo, aparece com zero tentativa de homicídio em 2023. O site mantém o número da fonte, avisa no cartão que
  deve ser falta de registro e não usa esse ano para dizer se a taxa subiu ou caiu. O aviso aparece
  quando a mediana dos outros anos é de 10 casos ou mais.
- **Picos suspeitos:** o contrário também acontece. São Manuel (SP) aparece com 106 tentativas de
  homicídio em 2023, 102 delas num mês só, e não passou de 11 nos outros anos. Quando um número tem 20 casos ou
  mais e é pelo menos 5 vezes o maior dos outros anos, o site avisa que pode ser um caso excepcional
  ou erro de registro. Só pelos números não dá para saber: em Taguaí (SP), as 37 mortes no
  trânsito de 2020 incluem um acidente de ônibus com dezenas de vítimas.
- **Mudança de nome:** quando um município troca de nome, o site junta a série pelo código do IBGE.
- **Município não informado:** parte dos registros vem sem município. Quando passa de 5% do
  total do estado num ano, e são mais de 5 casos, os municípios daquele estado ficam sem o dado
  do indicador naquele ano, porque as taxas sairiam baixas demais. Com até 5 casos sem
  município, o dado fica (num indicador raro, como o latrocínio num estado pequeno, um caso
  já passa de 5%). Isso acontece, por exemplo, com Roraima de 2015
  a 2018 e com os mandados de prisão do Distrito Federal.
- **Taxa:** registros do ano ÷ população estimada do município no ano × 100 mil. Em
  municípios pequenos, poucos casos mudam muito a taxa; por isso o ranking mostra, por
  padrão, só os municípios com 20 mil habitantes ou mais, e a visão do Brasil todo mostra os
  de 100 mil ou mais.
- **Referências:** a linha do estado é o total do estado no Sinesp, incluindo os casos sem
  município. A do Brasil sai da comparação entre estados; nas mortes violentas por município,
  é a de mortes violentas intencionais menos as mortes por intervenção de agentes do Estado.
- **Municípios novos:** um município criado há pouco (como Boa Esperança do Norte, em Mato
  Grosso) pode ainda não aparecer no Sinesp; ele fica na lista, sem dado.

## Gasto dos estados com segurança

A seção Gasto compara o gasto por habitante dos governos estaduais com a taxa de mortes
violentas intencionais do Sinesp (a mesma da seção Estados), de 2019 até o último ano com DCA.

- **Total:** despesa liquidada na função 06 (Segurança Pública) da DCA, Anexo I-E, de cada
  estado, corrigida pelo IPCA como o gasto do RJ e dividida pela estimativa de população do
  IBGE.
- **Só segurança, sem aposentadorias e pensões:** cada estado decide onde pagar os policiais
  aposentados, os da reserva e os pensionistas. A maioria os paga na função 09 (Previdência
  Social), mas Minas Gerais põe cerca de 40% do seu gasto com segurança nessas despesas, e
  Rondônia, cerca de 18%. O Rio Grande do Norte (2023 e 2024) e Sergipe (2021) também as
  puseram por um tempo. Com elas, Minas gasta por habitante tanto quanto o RJ (em 2025,
  R$ 1.041 e R$ 1.037); sem elas, R$ 637, contra R$ 1.016 do RJ. O site tira da DCA o que a
  Matriz de Saldos Contábeis (MSC) de dezembro registra na função 06 como pessoal (grupo 1) nos elementos 01 (aposentadorias,
  reserva remunerada e reformas), 03 (pensões) e 05 (outros benefícios previdenciários). A
  despesa liquidada é o saldo das contas 6.2.2.1.3.03 e 6.2.2.1.3.04, sem a despesa
  intraorçamentária (modalidade 91), como na DCA.
- **Segurança e prisões, sem aposentadorias (o padrão):** os estados também não lançam os presídios
  no mesmo lugar. Pela MSC de 2025 (subfunção 421, Custódia e Reintegração Social), Paraná, Minas
  Gerais, Rio Grande do Sul, Ceará, Acre, Rio de Janeiro, Sergipe e Piauí os põem na segurança
  pública. São Paulo (R$ 4,4 bilhões) e a maioria dos outros, na função 14, Direitos da Cidadania. O
  Pará os põe na função 03, e Minas Gerais e São Paulo têm uma parte na saúde. Para comparar melhor,
  o site soma ao gasto com segurança a função 14 da DCA, sem as aposentadorias e pensões, e o que a
  MSC registra como custódia em qualquer outra função.
  - **O que sobra de diferença:** a função 14 inclui também unidades para adolescentes infratores
    (R$ 1,1 bilhão em São Paulo), direitos humanos e defesa do consumidor. O site soma a função
    inteira porque muitos estados põem os presídios em "administração geral" (Santa Catarina,
    Pernambuco e Espírito Santo, por exemplo), e aí não dá para separar.
- **Ano novo:** os estados publicam as contas de um ano aos poucos, até 30 de abril do ano seguinte.
  O ano só entra na comparação quando pelo menos 25 dos 27 já publicaram; o site diz quais faltam.
- **MSC incompleta:** em alguns estados e anos a soma da MSC fica a mais de 10% da DCA
  (Ceará de 2019 a 2021, Maranhão e Distrito Federal em 2019, Roraima em 2022, Amapá em 2022 e
  2025). Ali as aposentadorias não são separadas, e o estado só aparece na medida "total declarado".
- **Distrito Federal fora do gráfico:** a União paga a maior parte das polícias Civil e
  Militar e dos bombeiros do DF pelo Fundo Constitucional do Distrito Federal, que é despesa
  federal e não aparece na DCA do DF. O DF fica na tabela, com o aviso.
- **Antigos territórios:** no Amapá, em Roraima e em Rondônia, parte dos policiais é paga
  pela União, como servidores dos antigos territórios. O gasto desses estados fica, por isso,
  abaixo do custo real das suas polícias, e o gráfico os mostra com o círculo vazado.
- **Atualização:** a MSC tem cerca de 30 mil linhas por estado e ano, e a API do SICONFI não
  filtra por conta. `scripts/gasto_estados.py` baixa as páginas numa pasta temporária, soma e
  apaga; o resultado fica em `dados/gasto_uf.json`. A atualização semanal baixa de novo só os
  dois últimos anos, que ainda podem ser corrigidos pelos estados.

## Ação policial

Estes números contam o que a polícia registrou ter feito: prisões, apreensões e veículos
recuperados. Medem trabalho da polícia, e não quantidade de crime. Uma alta nas apreensões de
drogas pode vir de mais operações, e não de mais tráfico. Uma queda nas prisões pode vir de
menos crime ou de menos policiamento. Por isso o site mostra a variação sem cor de bom ou ruim.

Como nos crimes, o mês é o do registro, e o lugar é a delegacia da área do fato. A seção usa as
mesmas áreas da consulta: cada delegacia entra na área pela linha do mesmo mês no arquivo
principal do ISP.

| Indicador | O que conta | Coluna do ISP | Desde |
|---|---|---|---|
| Prisões em flagrante | Adultos presos em flagrante (pessoas, não registros) | `apf` | 2006 |
| Mandados de prisão cumpridos | Adultos presos por ordem da Justiça (pessoas) | `cmp` | 2006 |
| Adolescentes apreendidos em flagrante | Adolescentes apreendidos por ato infracional | `aaapai` | 2006 |
| Mandados de busca e apreensão de adolescentes cumpridos | Adolescentes apreendidos por ordem da Justiça | `cmba` | 2006 |
| Apreensões de drogas | Registros com apreensão de drogas: tráfico, posse para uso e apreensão sem autor | `apreensao_drogas` | 2003 |
| Registros de tráfico de drogas | Registros com algum título de tráfico | `trafico_drogas` | 2006 |
| Registros de posse de drogas para uso | Registros com algum título de posse ou porte para uso | `posse_drogas` | 2006 |
| Armas de fogo apreendidas | Armas de fogo de todos os tipos, sem simulacros nem armas brancas | `arma_fogo_total` | 2007 |
| Fuzis apreendidos | Fuzis, parte das armas de fogo | `arma_fogo_fuzil` | 2007 |
| Veículos recuperados | Registros de recuperação de veículo | `recuperacao_veiculos` | 2003 |
| Policiais mortos em serviço | Policiais militares e civis mortos em serviço (vítimas) | `pol_militares_mortos_serv` + `pol_civis_mortos_serv` | 2003 |

- **Prisões e apreensões de adolescentes:** o ISP refez essas séries em novembro de 2018 para
  que fossem contínuas desde 2006, contando pessoas, e não registros (nota metodológica
  "Prisões e apreensões" do ISP). Antes de 2006 o dado não existe, e o site não o mostra como
  zero.
- **Drogas:** um mesmo registro pode ter tráfico e posse. Por isso a soma dos tipos pode passar
  do total de apreensões. Os números contam registros, não a quantidade de droga.
- **Veículos recuperados:** o dicionário do ISP avisa que não são necessariamente veículos
  roubados ou furtados no mesmo mês nem na mesma área. O site mostra, ao lado, os roubos e
  furtos de veículo do estado no mesmo período, só para dar a escala, sem calcular uma taxa de
  recuperação.
- **Policiais mortos:** vêm do arquivo próprio do ISP. Ele traz 6 mortes em abril, maio e junho
  de 2021 que o arquivo por delegacia não tem. O indicador "Policiais militares mortos em
  serviço" da consulta usa o arquivo por delegacia, como os demais crimes.
- **Taxa de elucidação:** é a parte dos registros de letalidade violenta de um semestre que a
  Polícia Civil classificou como elucidados, apurada 24 meses depois do registro.
  `taxa = registros elucidados ÷ registros do semestre × 100`. O site mostra só os semestres
  calculados pela metodologia em uso, a do último semestre publicado ("Carta do Rio", desde o
  1º semestre de 2018). As taxas anteriores foram apuradas com outros prazos, de 12 meses ou de
  18 a 24 meses, e o ISP avisa que não são comparáveis. A taxa dos policiais mortos em serviço
  fica só na tabela, porque com poucos casos por semestre pula de 0% a 100%.

## Como os dados foram conferidos

`scripts/testar_dados.py` refaz estas conferências a cada atualização, e o resultado da última
fica em [conferencia.txt](conferencia.txt). Os números abaixo são da primeira conferência, em
dezembro de 2026, com dados até novembro de 2026: nenhuma falha. Um "aviso" aponta uma
inconsistência da própria fonte: aparece no resultado, mas não impede a atualização.

1. **Somas do ISP:** em todas as 38.684 linhas do arquivo por delegacia, a letalidade
   violenta é igual à soma das suas partes, e o mesmo vale para os roubos de rua e o total de
   roubos. Aviso: de setembro a dezembro de 2025, o total de furtos de 146 linhas fica abaixo
   da soma dos tipos de furto, cerca de 1% no estado. O site usa o total publicado pelo ISP.
2. **Delegacias contra o arquivo estadual do ISP:** a soma das delegacias é igual, mês a mês
   desde 2003, ao arquivo oficial do estado (`DOMensalEstadoDesde1991.csv`), nos 11
   indicadores. Aviso: em abril de 2026 o total de roubos difere em 1 registro entre os dois
   arquivos.
3. **Áreas:**
   - A soma das 82 áreas é igual ao total do estado em todos os meses.
   - Cada um dos 92 municípios está em uma área só.
   - Comparadas ao arquivo municipal do ISP (`BaseMunicipioMensal.csv`), as áreas têm os
     mesmos números nos últimos 12 meses. A maior diferença é de 1 registro.
4. **População:**
   - A população do estado é igual à soma das estimativas municipais do IBGE em todos os anos
     com estimativa.
   - A parte de gasto usa a mesma população que a consulta.
5. **Taxas:** as taxas anuais de letalidade violenta dos municípios com mais de 100 mil
   habitantes são iguais às que o ISP publica (`BaseMunicipioTaxaAno.csv`, 2020, o último ano
   publicado pelo ISP).
6. **Gasto:** o gasto de cada ano é igual ao da DCA, e a correção pelo IPCA e o valor por
   habitante foram refeitos de forma independente. A MSC fica entre 4,7% e 5,3% acima da DCA
   de 2021 a 2023, como esperado.
7. **Ação policial:**
   - O total do estado de cada indicador é igual à soma das delegacias no arquivo de origem,
     mês a mês.
   - A soma das áreas é igual ao estado desde 2014.
   - O total de armas de fogo é igual à soma dos tipos em todas as linhas.
   - Os semestres da taxa de elucidação são seguidos e as taxas ficam entre 0% e 100%.
   - Aviso: o arquivo próprio de policiais mortos e o arquivo por delegacia diferem em abril
     a junho de 2021.
8. **Outros estados:**
   - Cada indicador de cada estado é igual à soma dos meses dos eventos do Sinesp, e o Brasil é
     a soma dos 27 estados.
   - Nos anos mostrados, todos os estados têm os 12 meses de homicídio, nenhum zerado.
   - Nos indicadores em que zero quer dizer "não informado", nenhum estado fica com zero no ano.
   - O RJ no Sinesp é igual ao ISP em latrocínio, morte por intervenção de agente do Estado,
     roubo e furto de veículo. Uma diferença é só aviso, porque o estado pode demorar a mandar ao
     Sinesp os últimos meses.
   - O homicídio do RJ no Sinesp fica acima do ISP e perto da soma com os encontros de cadáver e
     ossada. No ano mais recente, uma diferença também é só aviso.
   - A população do RJ na comparação é a mesma do resto do site.
   - Os fuzis apreendidos do RJ no Sinesp são iguais aos do ISP, com diferença de até 1%.
9. **Gasto dos estados:**
   - O gasto do RJ na comparação é igual ao da série do RJ, em reais e por habitante.
   - Os 27 estados têm gasto em todos os anos da comparação. No ano mais recente, um estado que
     ainda não publicou as contas é só aviso, e o ano só entra com pelo menos 25 estados.
   - A MSC de cada estado e ano soma até 10% longe da DCA; onde não soma, o caso aparece como
     aviso e as aposentadorias não são separadas.
   - As aposentadorias e pensões ficam entre zero e o total em cada estado e ano.
   - Na função 14, a soma da MSC fica perto da DCA (a diferença é medida contra as duas funções
     juntas); onde não fica, o estado sai da medida com prisões.
10. **Municípios de todo o país:**
   - Há um arquivo por estado, e cada município do IBGE aparece uma vez.
   - Em cada estado, ano e indicador com dado por município, a soma dos municípios fica entre
     95% e 100% do total do estado no Sinesp, ou no máximo 5 casos abaixo dele (o resto são os
     casos sem município).
   - A população somada dos municípios é a do estado.
   - A lista dos municípios de 100 mil habitantes ou mais tem todos e só esses.
   - O índice da busca de municípios tem cada município do IBGE uma vez, com o mesmo nome e o
     mesmo estado dos arquivos por estado.
11. **Outras publicações:** os totais do site são comparados com o Anuário do Fórum, com os registros
   de óbito do Ministério da Saúde e com o Mapa do Ministério da Justiça (veja a seção seguinte).
12. **Comparação com o que foi divulgado:** a conferência principal é contra os arquivos do
   próprio ISP (item 1). Como checagem extra, os números abaixo foram comparados com notícias
   feitas a partir dos dados do ISP; elas são fonte secundária e servem só para mostrar que o
   site chega aos mesmos totais que a imprensa. As diferenças de 1 a 3 registros vêm das
   revisões que o ISP faz depois de divulgar um mês.

| Número | Site | Divulgado | Notícia |
|---|---|---|---|
| Letalidade violenta em 2024 | 3.809 | 3.809 | [LexLegal](https://lexlegal.com.br/?p=53397), com dados do ISP |
| Mortes por intervenção do Estado em 2024 | 703 | 703 | [LexLegal](https://lexlegal.com.br/?p=53397) |
| Mortes por intervenção do Estado em 2025 | 800 | 797 | [LexLegal](https://lexlegal.com.br/?p=53397), divulgado em janeiro de 2026 |
| Letalidade violenta de janeiro a outubro de 2026 | 2.920 (−10,8%) | 2.922 (−10,8%) | [Correio da Manhã](https://www.correiodamanha.com.br/estado-do-rio/2026/11/336049-letalidade-violenta-cai-108-no-estado-do-rio-no-ano.html) |
| Letalidade violenta em outubro de 2026 | 274 (−36,4%) | 274 (−36,4%) | [Correio da Manhã](https://www.correiodamanha.com.br/estado-do-rio/2026/11/336049-letalidade-violenta-cai-108-no-estado-do-rio-no-ano.html) |

## Comparação com outras fontes

O Sinesp é a fonte do site, mas não a única contagem que existe. Duas outras servem de prova.
A seção seguinte compara o site com o Mapa do Ministério da Justiça, que usa a mesma base.

- **Anuário Brasileiro de Segurança Pública 2026**, do Fórum Brasileiro de Segurança Pública. O
  Fórum pede os dados direto às secretarias estaduais
  ([planilha](https://forumseguranca.org.br/wp-content/uploads/2026/07/anuario-2026.xlsx)).
- **Sistema de Informações sobre Mortalidade (SIM)**, do Ministério da Saúde. Vem dos atestados de
  óbito, e não da polícia. Os números são os da tabela 2.2 do
  [Atlas da Violência 2026](https://forumseguranca.org.br/wp-content/uploads/2026/05/atlas-violencia-2026-relatorio-completo.pdf),
  do Ipea e do Fórum.

Mortes violentas no Brasil:

| Ano | Site (Sinesp) | Anuário do Fórum | Diferença | Saúde (SIM) | Diferença |
|---|---|---|---|---|---|
| 2018 | 57.753 | 57.592 | +0,3% | 57.956 | −0,4% |
| 2019 | 48.541 | 47.765 | +1,6% | 45.503 | +6,7% |
| 2020 | 51.604 | 50.448 | +2,3% | 49.868 | +3,5% |
| 2021 | 49.199 | 48.286 | +1,9% | 47.847 | +2,8% |
| 2022 | 48.354 | 47.963 | +0,8% | 46.409 | +4,2% |
| 2023 | 46.835 | 46.441 | +0,8% | 45.747 | +2,4% |
| 2024 | 44.610 | 44.220 | +0,9% | 42.590 | +4,7% |
| 2025 | 41.223 | 40.775 | +1,1% | ainda não publicado | — |

**O que a comparação mostra:**

- **No país, as contagens concordam.** O site fica até 2,3% acima do Anuário e, nos dados da
  saúde, a até 6,7%. A saúde conta por estado onde a vítima morava e classifica parte das mortes
  como "causa indeterminada", por isso não dá para esperar números iguais.
- **Outros indicadores em 2024 e 2025:** latrocínio, mortes por intervenção, roubo e furto de veículo,
  estupro, desaparecidos e armas ficam a até 2% do Anuário no total do país. Roubo de carga
  fica 5% e 8% acima.
- **Nos estados, o homicídio doloso** fica a até 2% do Anuário em 46 de 51 comparações, sem
  contar o RJ (que no Sinesp inclui encontros de cadáver e de ossada) nem os anos em branco.
- **Gasto dos estados (2021 a 2025):** o Anuário (tabela 56) também parte da declaração que os
  estados fazem ao Tesouro. A comparação mostra, então, que o site leu e somou certo, mas não prova
  que cada estado declarou certo.
  - Em 26 estados, a despesa **empenhada** da declaração é igual à do Anuário, nos cinco anos.
  - Em Minas Gerais, o Anuário tira as aposentadorias e pensões do total. O valor que ele tira é
    igual ao que o site separa, com até 1% de diferença de 2021 a 2024. Em 2025 são R$ 8,87 bilhões
    empenhados no Anuário e R$ 8,16 bilhões liquidados no site.
  - O site mostra a despesa **liquidada** (serviço já prestado), que no total do país fica de 4% a 5%
    abaixo da empenhada (dinheiro reservado). A maior distância é a do Rio Grande do Sul em 2024, 17%.
  - A correção pela inflação também difere: o Anuário parte de dezembro de cada ano, e o site, da
    média do ano, porque o gasto acontece ao longo dos 12 meses. Por isso os valores corrigidos e o
    crescimento entre os anos não são iguais nas duas publicações.
- **Tentativa de homicídio não entra na conta:** a tabela do Anuário não soma as tentativas que o
  Sinesp publica à parte.
- **Há diferenças grandes entre as fontes em alguns estados**, e o site mantém o número do Sinesp:
  estupro no Acre, em Alagoas, em Roraima, em Santa Catarina, em Rondônia e no Piauí; furto de veículo
  no Piauí, no Rio Grande do Norte e em Tocantins; desaparecidos em Mato Grosso do Sul em 2024 (391
  no Sinesp e 1.270 no Anuário). Nesses casos, vale consultar também a secretaria do estado.

## Comparação com o Mapa do Ministério da Justiça

O [Mapa da Segurança Pública 2026](https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/download/mapa-de-seguranca-publica-2026.pdf)
é a publicação oficial feita com a mesma base do site, o Sinesp. Por isso ele não é uma prova
independente: mostra que o site leu e somou a base corretamente, mas não que os estados registraram
tudo certo.

Totais do Brasil, na comparação feita em dezembro de 2026:

| Indicador | Site 2024 | Mapa 2024 | Diferença | Site 2025 | Mapa 2025 | Diferença |
|---|---|---|---|---|---|---|
| Mortes violentas intencionais | 44.610 | 44.606 | 0,0% | 41.223 | 41.020 | +0,5% |
| Homicídio doloso | 36.637 | 36.632 | 0,0% | 33.183 | 32.996 | +0,6% |
| Tentativa de homicídio | 40.836 | 40.795 | +0,1% | 38.073 | 38.012 | +0,2% |
| Latrocínio | 967 | 967 | 0,0% | 806 | 797 | +1,1% |
| Morte por intervenção de agente do Estado | 6.236 | 6.237 | 0,0% | 6.589 | 6.583 | +0,1% |
| Mortes no trânsito | 26.219 | 26.200 | +0,1% | 25.074 | 25.030 | +0,2% |
| Furto de veículo | 215.809 | 215.124 | +0,3% | 201.923 | 201.699 | +0,1% |
| Roubo de veículo | 126.255 | 126.681 | −0,3% | 104.543 | 104.409 | +0,1% |
| Roubo de carga | 10.344 | 10.288 | +0,5% | 8.565 | 8.570 | −0,1% |
| Estupro | 89.186 | 88.929 | +0,3% | 83.599 | 83.388 | +0,3% |
| Mandados de prisão cumpridos | 278.192 | 278.192 | 0,0% | 294.560 | 294.568 | 0,0% |
| Pessoas desaparecidas | 81.580 | 81.580 | 0,0% | 85.066 | 85.233 | −0,2% |

- **As diferenças têm explicação provável nas revisões.** O Mapa usou dados extraídos em 25 de fevereiro
  de 2026, e o site usa uma versão mais recente. Os estados podem corrigir os números a qualquer
  momento, e o próprio Mapa avisa isso.
- **Nos estados:** de 625 números comparados, 504 (81%) são iguais e 607 (97%) ficam a até 5%.
- **Diferenças de mais de 15%, e de mais de 10 casos:** são quatro. Mortes no trânsito em Roraima
  em 2025 (70 no site e 93 no Mapa), roubo de veículo em Santa Catarina em 2024 (779 e 1.289), roubo
  de carga no Paraná em 2024 (239 e 184) e estupro no Tocantins em 2025 (1.126 e 863). Em Santa
  Catarina, os 510 roubos a menos aparecem como 510 furtos de veículo a mais.
- **Mato Grosso do Sul em 2025:** o Mapa traz um número parcial (5 latrocínios, contra 22 em 2024). O
  site deixa o estado sem dado, porque faltam registros de agosto a dezembro.
- **Mortes violentas:** o Mapa não publica esse total. Ele foi somado aqui a partir das tabelas de
  cada tipo de morte. Homicídio e estupro também juntam as tabelas que o Mapa separa.

Os números do Anuário, da Saúde e do Mapa estão em `dados/comparacao.json`, e a comparação é
refeita a cada atualização (veja a [última conferência](conferencia.txt)).

## Para rodar

```bash
scripts/baixar.sh
```

```bash
cd scripts && python3 montar_base.py && python3 montar_crimes.py && python3 decompor_gasto.py && python3 montar_site.py && python3 somar_sinesp.py && python3 gasto_estados.py && python3 montar_estados.py && python3 montar_municipios.py && python3 testar_dados.py
```

## Como o site se atualiza

Uma tarefa do GitHub Actions (`.github/workflows/atualizar-dados.yml`) roda toda segunda-feira
e, para o caso de uma fonte falhar, de novo na terça. O horário marcado é 8h17 (Brasília), mas
o GitHub pode atrasar algumas horas. Ela também pode ser disparada à mão, na aba Actions do
repositório. Ela:

1. baixa de novo todos os arquivos das fontes (`scripts/baixar.sh`);
2. refaz a base, as áreas e o gasto, com os anos que estiverem completos;
3. roda todas as conferências de `scripts/testar_dados.py`;
4. confere que o último mês da série não andou para trás;
5. se os dados mudaram e nenhuma conferência falhou, grava um commit no repositório. O site
   publicado (Vercel ou Netlify) se refaz a partir desse commit.

Se uma conferência falhar ou uma fonte estiver fora do ar, nada é publicado e o site continua
com a versão anterior. Há três exceções. Se o ISP-RJ não responder, a página do Rio de Janeiro
usa a última cópia dos arquivos, guardada em `dados/isp/`, e o resto do site se atualiza. Se a
planilha de um ano do Sinesp não baixar, vale o que já estava somado. Se o Tesouro ou o IBGE
recusarem o download, valem as últimas cópias (`dados/copias/`): gasto, população e inflação mudam
pouco e não devem segurar os crimes do mês.

Embaixo de cada gráfico, uma linha diz a fonte, a cobertura do indicador escolhido (o período, ou
quantos estados ou municípios têm o dado) e a data da última conferência publicada. Como o site só
muda quando os dados mudam, essa data pode ser anterior à última segunda-feira.

Um ano de gasto só entra quando o SICONFI publica a DCA daquele ano, e um ano de crimes só entra
na série anual quando os 12 meses estão no arquivo do ISP. Os meses já publicados também mudam
quando o ISP os revisa.

## Limitações

- **Registro não é crime:** os números dependem de a vítima registrar e de a polícia
  classificar o caso. Comparações entre áreas também refletem diferenças na disposição de
  registrar.
- **Cidades pequenas:** poucos casos mudam muito a taxa. O ranking filtra por população, e a
  consulta avisa quando uma área tem menos de 50 mil habitantes.
- **População:** as estimativas do IBGE têm uma quebra em 2018 e não existem para 2022 e 2023.
  As taxas desses anos dependem das escolhas descritas acima.
- **Gasto:** é só o do governo do estado. A divisão do gasto em subfunções (policiamento,
  informação e inteligência etc.) muda de critério entre os anos, por isso o site usa só o
  total.
- **Gasto entre estados:** o site corrige as aposentadorias e as prisões, mas os estados ainda
  diferem no que mais entra na função 14, em quanto da segurança é paga por municípios e pela
  União, e no custo de vida. A comparação mostra onde
  cada estado está, não quanto vale cada real gasto.
- **Gasto e crime juntos não mostram causa:** os dois mudam ao mesmo tempo por muitos
  motivos, como a economia, as decisões judiciais (a ADPF 635, por exemplo), a política de
  segurança e a forma de registrar.
