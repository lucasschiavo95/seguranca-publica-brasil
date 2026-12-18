#!/usr/bin/env bash
# Baixa os dados brutos usados pelos scripts de montagem e de conferência
set -euo pipefail
mkdir -p "$(dirname "$0")/../dados/brutos"
cd "$(dirname "$0")/../dados/brutos"

# Falha se o servidor responder com erro; tenta de novo quando a conexão cai
baixar() { curl -sSf --retry 4 --retry-delay 20 --retry-all-errors --max-time 600 "$@"; }

# DCA até o ano passado (a do ano corrente ainda não existe; a do ano passado sai até abril)
for ano in $(seq 2014 $(( $(date +%Y) - 1 ))); do
  baixar "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca?an_exercicio=$ano&no_anexo=DCA-Anexo%20I-E&id_ente=33" -o "dca_$ano.json"
done
baixar -O "https://www.ispdados.rj.gov.br/Arquivos/BaseDPEvolucaoMensalCisp.csv"
# Ação policial: armas apreendidas, policiais mortos e taxa de elucidação (o nome do último
# arquivo tem mesmo dois pontos no site do ISP)
baixar -O "https://www.ispdados.rj.gov.br/Arquivos/ArmasApreendidasEvolucaoCisp.csv"
baixar -O "https://www.ispdados.rj.gov.br/Arquivos/PoliciaisMortos.csv"
baixar "https://www.ispdados.rj.gov.br/Arquivos/base_elucidacao..csv" -o base_elucidacao.csv
baixar "https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/2266/p/201401-209912" -o ipca_indice.json

# Matriz de Saldos Contábeis (decomposição do gasto por tipo de despesa)
mkdir -p msc
for ano in 2021 2022 2023; do
  offset=0
  while :; do
    arq="msc/e_${ano}_${offset}.json"
    baixar "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/msc_orcamentaria?id_ente=33&an_referencia=$ano&me_referencia=12&co_tipo_matriz=MSCC&classe_conta=6&id_tv=ending_balance&offset=$offset&limit=5000" -o "$arq"
    grep -q '"hasMore":true' "$arq" || break
    offset=$((offset + 5000))
  done
done

# População estimada por município (IBGE)
baixar "https://apisidra.ibge.gov.br/values/t/6579/n6/in%20n3%2033/v/9324/p/last%202" -o pop_municipios.json

# Estimativas anuais da população por município (IBGE), para as taxas do site
baixar "https://apisidra.ibge.gov.br/values/t/6579/n6/in%20n3%2033/v/9324/p/all" -o pop_estimativas.json

# Arquivos oficiais do ISP usados só para conferir os dados (testar_dados.py)
mkdir -p conferencia
for f in DOMensalEstadoDesde1991.csv BaseMunicipioMensal.csv BaseMunicipioTaxaAno.csv; do
  baixar "https://www.ispdados.rj.gov.br/Arquivos/$f" -o "conferencia/$f"
done

# Limites dos municípios (IBGE, via geodata-br, domínio público CC0), para o mapa
baixar "https://raw.githubusercontent.com/tbrugz/geodata-br/master/geojson/geojs-33-mun.json" -o geojs-33-mun.json
