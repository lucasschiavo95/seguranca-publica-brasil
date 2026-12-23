# Segurança pública no Brasil

**Acesse: <https://segurancapublicabr.vercel.app/>**

Dashboard gratuito e de código aberto com os dados da violência no Brasil, em cada estado e
em cada município, e o gasto dos governos estaduais com segurança. O Rio de Janeiro tem uma
página própria, com os dados mais detalhados do ISP-RJ. O objetivo é
dar transparência a esses dados: tudo o que o site mostra vem de fontes oficiais abertas, e
cada número pode ser refeito com os scripts deste repositório.

**Encontrou um erro ou tem uma sugestão?** Abra uma
[issue](../../issues/new/choose): há um modelo para erros nos dados, que pede onde está o
número e qual a fonte oficial. Correções e melhorias também são bem-vindas por pull request;
antes de propor, rode `scripts/testar_dados.py` (veja [Como rodar](#como-rodar)).

O site fica em `site/`: HTML, CSS e JavaScript puros, com os dados em `site/dados/`. Não há
etapa de build. O JavaScript fica em `site/js/`, em módulos:

- `util.js`: cálculos e formatos, sem mexer na página (testados em `testes/util.test.mjs`);
- `componentes.js`: gráficos, cartões, tabelas, dica, CSV e links compartilháveis;
- `busca.js`: busca de qualquer município; `textos.js`: o que cada indicador conta;
- `brasil.js` e `brasil/`: a página principal, uma seção por arquivo;
- `rj.js` e `rj/`: a página do RJ; `menu.js`: o menu do topo no celular.

## O que o site mostra

Página principal (`site/index.html`), com dados do Sinesp (Ministério da Justiça):

- **Busca da sua cidade:** no topo da página, acha qualquer um dos 5.571 municípios pelo nome,
  sem precisar de acento, e leva ao gráfico dele.
- **Panorama:** os últimos 12 meses comparados com os 12 anteriores, no Brasil ou em qualquer
  estado, e a série mensal de cada indicador desde 2018. O estado escolhido numa seção vale
  para as outras.
- **Estados:** o ranking dos 27 estados por taxa e a evolução de cada um ao lado do Brasil.
- **Municípios:** os 5.571 municípios, com mortes violentas, homicídios, latrocínios,
  tentativas de homicídio, mortes no trânsito, mortes a esclarecer e mandados de prisão: as
  maiores taxas do estado ou do país, a tabela completa, a evolução de um município ao lado
  do estado e do Brasil, CSV e link para compartilhar.
- **Gasto:** o gasto por habitante dos estados ao lado da taxa de mortes violentas.

Página do Rio de Janeiro (`site/rj.html`), com dados do ISP-RJ:

- **Visão geral:** os últimos 12 meses comparados com os 12 anteriores e a série mensal do
  estado desde 2003.
- **Consulta:** qualquer um dos 27 indicadores (mortes violentas, violência contra a pessoa,
  roubos, furtos e golpes, trânsito) para até cinco áreas lado a lado, por ano ou por mês, em
  taxa por 100 mil habitantes ou em registros, no período escolhido. A consulta fica no
  endereço da página, para compartilhar, e pode ser baixada em CSV.
- **Mapa e ranking:** as áreas com as maiores taxas nos últimos 12 meses, num mapa e em
  barras, com filtros de população e região, tabela ordenável e CSV. Clicar numa área leva
  à consulta.
- **Ação policial:** prisões, mandados cumpridos, apreensões de drogas e de armas, veículos
  recuperados e policiais mortos em serviço, para o estado ou qualquer área, e a taxa de
  elucidação da letalidade violenta. A seção avisa que esses números medem trabalho da
  polícia, não quantidade de crime.
- **Gasto:** o gasto do estado com segurança desde 2014 e a explicação do salto de 2022.
- **Metodologia:** `site/metodologia.html`, gerada a partir de [METODOLOGIA.md](METODOLOGIA.md),
  explica como cada número é calculado e como os dados foram conferidos.

## Publicar na Vercel ou na Netlify

As duas leem a configuração do repositório (`vercel.json` ou `netlify.toml`), que publica a
pasta `site/` sem build. Cada push no `main` publica de novo.

- **Vercel:** em vercel.com, *Add New → Project*, importe este repositório e clique em *Deploy*.
- **Netlify:** em app.netlify.com, *Add new site → Import an existing project*, escolha este
  repositório e clique em *Deploy*.

O site está em <https://segurancapublicabr.vercel.app/>. Quem publicar uma cópia em outro endereço
deve trocar esse endereço nas tags `canonical`, `og:url` e `og:image` de `site/index.html` e
`site/rj.html` e em `scripts/gerar_metodologia.py`: o WhatsApp e o Facebook só mostram a imagem
com o endereço completo.

Para testar no computador:

```bash
python3 -m http.server -d site 8000
```

## Atualização automática

O workflow `.github/workflows/atualizar-dados.yml` roda toda segunda-feira às 8h17 (Brasília),
repete na terça para o caso de uma fonte falhar (o GitHub pode atrasar algumas horas)
e pode ser disparado à mão em *Actions → Atualizar dados → Run workflow*. Ele baixa as fontes,
refaz os dados, roda `testar_dados.py` e, se os dados mudaram e nenhum teste falhou, grava um
commit no `main`. A Vercel ou a Netlify publicam esse commit. Se algo falhar, nada é publicado
e o GitHub avisa por e-mail. Se só o ISP-RJ não responder, a página do RJ usa a última cópia
dos arquivos (`dados/isp/`, feita por `scripts/baixar_isp.sh`) e o resto se atualiza. O Tesouro e o IBGE
também têm uma última cópia, em `dados/copias/`. O
resultado da última conferência fica em `site/conferencia.txt`.

## Fontes

| Dado | Fonte |
|---|---|
| Crimes registrados, por delegacia e mês | [ISP-RJ](https://www.ispdados.rj.gov.br/), `BaseDPEvolucaoMensalCisp.csv` |
| Gasto com segurança (função 06) | [SICONFI/Tesouro Nacional](https://apidatalake.tesouro.gov.br/docs/siconfi/), DCA Anexo I-E |
| Gasto por tipo de despesa | SICONFI, Matriz de Saldos Contábeis (MSC) |
| População por município e do estado | IBGE, estimativas (SIDRA 6579) |
| Inflação | IBGE, IPCA número-índice (SIDRA 1737) |
| Limites dos municípios, para o mapa | IBGE, via [geodata-br](https://github.com/tbrugz/geodata-br) (domínio público, CC0) |
| Armas apreendidas, policiais mortos e taxa de elucidação | ISP-RJ, `ArmasApreendidasEvolucaoCisp.csv`, `PoliciaisMortos.csv` e `base_elucidacao..csv` |
| Os 27 estados | [Sinesp VDE](https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/dados-nacionais-1/base-de-dados-e-notas-metodologicas-dos-gestores-estaduais-sinesp-vde-2022-e-2023), Ministério da Justiça; população dos estados do IBGE (SIDRA 6579) |
| Gasto dos 27 estados com segurança | SICONFI, DCA Anexo I-E e MSC de dezembro de cada estado |
| Conferência | ISP-RJ, arquivos oficiais do estado e dos municípios; Anuário Brasileiro de Segurança Pública e Atlas da Violência (registros de óbito do Ministério da Saúde), do Fórum Brasileiro de Segurança Pública; Mapa da Segurança Pública, do Ministério da Justiça |

## Como rodar

Precisa de Python 3.11 ou mais recente, de `curl` e, para ler as planilhas do Sinesp, do
pacote `openpyxl` (`python3 -m pip install openpyxl`). O site em si não tem dependências.

```bash
scripts/baixar.sh
```

```bash
cd scripts && python3 montar_base.py && python3 montar_crimes.py && python3 decompor_gasto.py && python3 montar_site.py && python3 somar_sinesp.py && python3 gasto_estados.py && python3 montar_estados.py && python3 montar_municipios.py && python3 testar_dados.py
```

`testar_dados.py` confere os dados do site contra os arquivos oficiais do ISP, as estimativas
do IBGE e a DCA, compara os totais com os do Anuário do Fórum, do Ministério da Saúde e do Mapa
do Ministério da Justiça, e termina com erro se algum teste falhar. O que cada teste confere está em
[METODOLOGIA.md](METODOLOGIA.md#como-os-dados-foram-conferidos).

Os testes do site ficam em `testes/` e precisam do Node 22:

```bash
cd testes && npm ci && npx playwright install chromium && npm test
```

| Arquivo | O que confere | Só ele |
|---|---|---|
| `util.test.mjs` | Os cálculos: somas de 12 meses, taxas, variações, busca de municípios | `npm run calculos` |
| `numeros.test.js` | Os números que a página mostra em cada combinação de lugar, indicador e ano, contra uma conta feita à parte, e os arquivos CSV | `npm run numeros` |
| `uso.test.js` | Tarefas de um visitante no computador e no celular, uso aleatório, internet lenta, links alterados, telas estreitas, letra aumentada e teclado | `npm run uso` |
| `site.test.js` | Cada seção no tema claro, no escuro e no celular: monta, sem erro de JavaScript e sem problema de acessibilidade (axe-core); posição da página ao abrir links, recarregar e voltar | `npm run site` |
| `navegadores.test.js` | O site no Safari (WebKit, o motor do iPhone) e no Firefox: mostra os mesmos textos do Chrome, e os links, as listas, a busca e o menu funcionam. Não faz parte do `npm test`: precisa de `npx playwright install webkit firefox` | `npm run navegadores` |

O uso aleatório sorteia sempre a mesma sequência. Para outra: `SEMENTE=123 npm run uso`.

O GitHub roda esses testes a cada mudança no `main` (`.github/workflows/testar-site.yml`) e
antes de publicar cada atualização semanal dos dados.

`montar_site.py` gera os dados do RJ em `site/dados/` e a página `site/metodologia.html`; `montar_estados.py` gera `site/dados/estados.json` e `estados_mensal.json`, e `montar_municipios.py` gera um arquivo por estado em `site/dados/municipios/`. Os demais arquivos gerados ficam em `dados/`:

| Arquivo | Conteúdo |
|---|---|
| `serie_anual.json` / `.csv` | Gasto e crimes por ano, desde 2014 (anos completos) |
| `crimes_mensal.json` | Crimes do estado por mês, desde 2003 |
| `crimes_municipios.json` | Últimos 12 meses e os 12 anteriores, por área |
| `decomposicao.json` | Gasto com segurança por tipo de despesa, 2021 a 2023 |
| `sinesp_uf.json` | Ocorrências do Sinesp por estado e mês, desde 2015 |
| `sinesp_mun.json` | Ocorrências do Sinesp por município e ano (os crimes que o Sinesp traz por município) |
| `gasto_uf.json` | Gasto de cada estado com segurança, da DCA |
| `marcos.json` | Acontecimentos que dão contexto ao gráfico (escritos à mão) |
| `comparacao.json` | Números do Anuário do Fórum, do Ministério da Saúde e do Mapa do Ministério da Justiça, para a conferência (copiados à mão) |
| `isp/` | Última cópia dos arquivos do ISP-RJ, para quando o servidor deles não responde |
| `copias/` | O mesmo para os arquivos do Tesouro e do IBGE |

`site/compartilhar.png` (página do Brasil) e `site/compartilhar-rj.png` (página do RJ) são as
imagens que aparecem quando o link é compartilhado. Elas não mudam
com a atualização semanal; para refazê-las com o último ano completo, rode
`node scripts/imagem_compartilhamento.js` (precisa do Playwright com o Chromium).

## Licença

- **Código** (scripts, site): licença MIT, no arquivo [LICENSE](LICENSE).
- **Dados montados pelo projeto** (`dados/` e `site/dados/`): podem ser usados, copiados e
  republicados livremente, inclusive para fins comerciais, citando o projeto e as fontes
  originais (licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.pt-br)).
- **Dados de origem:** são dados públicos do ISP-RJ, do Ministério da Justiça (Sinesp), do
  Tesouro Nacional (SICONFI) e do IBGE, sujeitos às condições de cada fonte.
- **d3.js** (`site/vendor/`): licença ISC, no arquivo `site/vendor/d3.LICENSE`. O arquivo traz só as funções que o site usa, listadas em `scripts/d3/entrada.js`, e tem um terço do tamanho da biblioteca inteira. Para usar outra função: acrescente-a à lista e rode `npm ci && npm run montar` em `scripts/d3`.

## Cuidados na leitura

- **Registros, não fatos:** o ISP conta as ocorrências registradas nas delegacias. Crimes
  como roubo e furto têm subnotificação.
- **Áreas:** quando uma delegacia atende mais de um município, esses municípios viram uma
  área só, e a taxa usa a soma das populações. No site, a série por área começa em 2014.
- **População:** estimativas anuais do IBGE, no site e na parte de gasto; 2022 e 2023 são
  interpolados entre 2021 e 2024, porque o Censo 2022 contou menos gente que as estimativas de
  antes e de depois.
- **Homicídio doloso:** desde outubro de 2024 o ISP publica parte dos homicídios numa coluna à
  parte. O site soma as duas para a série de homicídio contar todas as vítimas, como antes.
- **Gasto:** só o governo do estado. O gasto das prefeituras e o da União não entram. A
  divisão em subfunções muda de critério entre os anos, por isso só o total é usado.
- **Correlação não é causa:** gasto e crime aparecerem juntos no tempo não mostra que um
  causou o outro.
- **Salto de 2022:** cerca de 70% do aumento veio da folha da PM e dos Bombeiros, depois da
  [Lei estadual 9.537/2021](https://www3.alerj.rj.gov.br/lotus_notes/default.asp?id=3&url=L2NvbnRsZWkubnNmL2M4YWEwOTAwMDI1ZmVlZjYwMzI1NjRlYzAwNjBkZmZmL2NjZmUxYTcwZGU2MzQxMTgwMzI1ODdjOTAwNzA1OGJjP09wZW5Eb2N1bWVudA==),
  que criou a Gratificação de Risco da Atividade Militar.
