# Segurança pública no RJ

Painel com os dados de criminalidade do estado do Rio de Janeiro e o gasto do governo
estadual com segurança pública.

**Painel:** https://claude.ai/artifact/ETv7nVkLGEUvb3PPXKwCap

## O que o painel mostra

- **Criminalidade:** os últimos 12 meses comparados com os 12 anteriores, a série mensal
  desde 2003 e o ranking das áreas com as maiores taxas por 100 mil habitantes.
- **Gasto:** o gasto anual do estado com segurança de 2014 a 2025, corrigido pela inflação,
  ao lado dos indicadores de crime, e a explicação do salto de 2022.

## Fontes

| Dado | Fonte |
|---|---|
| Crimes registrados, por delegacia e mês | [ISP-RJ](https://www.ispdados.rj.gov.br/), `BaseDPEvolucaoMensalCisp.csv` |
| Gasto com segurança (função 06) | [SICONFI/Tesouro Nacional](https://apidatalake.tesouro.gov.br/docs/siconfi/), DCA Anexo I-E |
| Gasto por tipo de despesa | SICONFI, Matriz de Saldos Contábeis (MSCC) |
| População do estado, série contínua | IBGE, projeção revisão 2018 (SIDRA 7358) |
| População por município | IBGE, estimativas (SIDRA 6579) |
| Inflação | IBGE, IPCA número-índice (SIDRA 1737) |

## Como rodar

Precisa de Python 3.11 ou mais recente e de `curl`. Não há dependências externas.

```bash
scripts/baixar.sh
```

```bash
cd scripts && python3 montar_base.py && python3 montar_crimes.py && python3 decompor_gasto.py
```

Os arquivos gerados ficam em `dados/`:

| Arquivo | Conteúdo |
|---|---|
| `serie_anual.json` / `.csv` | Gasto e crimes por ano, 2014 a 2025 |
| `painel.json` | A série anual no formato do painel, com o código que a gerou |
| `crimes_mensal.json` | Crimes do estado por mês, desde 2003 |
| `crimes_municipios.json` | Últimos 12 meses e os 12 anteriores, por área |
| `decomposicao.json` | Gasto com segurança por tipo de despesa, 2021 a 2023 |
| `marcos.json` | Acontecimentos que dão contexto ao gráfico (escritos à mão) |

`painel/index.html` é a página do painel.

## Cuidados na leitura

- **Registros, não fatos:** o ISP conta as ocorrências registradas nas delegacias. Crimes
  como roubo e furto têm subnotificação.
- **Áreas:** quando uma delegacia atende mais de um município, esses municípios viram uma
  área só, e a taxa usa a soma das populações.
- **Gasto:** só o governo do estado. O gasto das prefeituras e o da União não entram. A
  divisão em subfunções muda de critério entre os anos, por isso só o total é usado.
- **Correlação não é causa:** gasto e crime aparecerem juntos no tempo não mostra que um
  causou o outro.
- **Salto de 2022:** cerca de 70% do aumento veio da folha da PM e dos Bombeiros, depois da
  [Lei estadual 9.537/2021](https://www3.alerj.rj.gov.br/lotus_notes/default.asp?id=3&url=L2NvbnRsZWkubnNmL2M4YWEwOTAwMDI1ZmVlZjYwMzI1NjRlYzAwNjBkZmZmL2NjZmUxYTcwZGU2MzQxMTgwMzI1ODdjOTAwNzA1OGJjP09wZW5Eb2N1bWVudA==),
  que criou a Gratificação de Risco da Atividade Militar.
