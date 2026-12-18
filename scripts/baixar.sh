#!/usr/bin/env bash
# Baixa os dados brutos usados pelos scripts de montagem e de conferência
set -euo pipefail
cd "$(dirname "$0")/../dados/brutos"
for ano in $(seq 2014 2025); do
  curl -sf "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca?an_exercicio=$ano&no_anexo=DCA-Anexo%20I-E&id_ente=33" -o "dca_$ano.json"
done
curl -sfO "https://www.ispdados.rj.gov.br/Arquivos/BaseDPEvolucaoMensalCisp.csv"
curl -sf "https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/2266/p/201401-209912" -o ipca_indice.json

# Matriz de Saldos Contábeis (decomposição do gasto por tipo de despesa)
mkdir -p msc
for ano in 2021 2022 2023; do
  offset=0
  while :; do
    arq="msc/e_${ano}_${offset}.json"
    curl -sf "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/msc_orcamentaria?id_ente=33&an_referencia=$ano&me_referencia=12&co_tipo_matriz=MSCC&classe_conta=6&id_tv=ending_balance&offset=$offset&limit=5000" -o "$arq"
    grep -q '"hasMore":true' "$arq" || break
    offset=$((offset + 5000))
  done
done

# População estimada por município (IBGE)
curl -sf "https://apisidra.ibge.gov.br/values/t/6579/n6/in%20n3%2033/v/9324/p/last%202" -o pop_municipios.json

# Estimativas anuais da população por município (IBGE), para as taxas do site
curl -sf "https://apisidra.ibge.gov.br/values/t/6579/n6/in%20n3%2033/v/9324/p/all" -o pop_estimativas.json

# Arquivos oficiais do ISP usados só para conferir os dados (testar_dados.py)
mkdir -p conferencia
for f in DOMensalEstadoDesde1991.csv BaseMunicipioMensal.csv BaseMunicipioTaxaAno.csv; do
  curl -sf "https://www.ispdados.rj.gov.br/Arquivos/$f" -o "conferencia/$f"
done

# Limites dos municípios (IBGE, via geodata-br, domínio público CC0), para o mapa
curl -sf "https://raw.githubusercontent.com/tbrugz/geodata-br/master/geojson/geojs-33-mun.json" -o geojs-33-mun.json
