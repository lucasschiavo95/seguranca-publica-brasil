#!/usr/bin/env bash
# Baixa os dados brutos usados pelos scripts de montagem e de conferência
set -euo pipefail
scripts="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$scripts/../dados/brutos"
cd "$scripts/../dados/brutos"

# Arquivos do ISP-RJ (com cópia guardada para quando o servidor deles não responde)
"$scripts/baixar_isp.sh"

# baixar ENDEREÇO -o ARQUIVO: tenta de novo quando o servidor recusa ou a conexão cai. Se não der, usa a
# última cópia, guardada em dados/copias/; sem cópia, falha. Esses dados (gasto, população, inflação)
# mudam pouco e não devem segurar os crimes do mês. Depois que um servidor falha, os outros arquivos
# dele saem direto da cópia, para não esperar de novo por cada um.
copias="${COPIAS:-$scripts/../dados/copias}"
fora=" "
baixar() {
  local url="$1" arq="$3" servidor copia="$copias/$3.gz"
  servidor="$(cut -d/ -f3 <<< "$url")"
  if [[ "$fora" != *" $servidor "* || ! -s "$copia" ]]; then
    if curl -sSf --connect-timeout 30 --retry 4 --retry-delay "${ESPERA:-20}" --retry-all-errors --max-time 600 "$url" -o "$arq"; then
      # Só regrava a cópia quando o conteúdo mudou
      if ! gzip -dc "$copia" 2>/dev/null | cmp -s - "$arq"; then
        mkdir -p "$(dirname "$copia")"
        gzip -9nc "$arq" > "$copia"
      fi
      return 0
    fi
  fi
  [ -s "$copia" ] || { echo "$servidor não respondeu, e não há cópia de $arq" >&2; return 1; }
  [[ "$fora" == *" $servidor "* ]] || echo "::warning::$servidor não respondeu: fica a última cópia (dados/copias)."
  gzip -dc "$copia" > "$arq"
  fora="$fora$servidor "
}

# DCA até o ano passado (a do ano corrente ainda não existe; a do ano passado sai até abril)
for ano in $(seq 2014 $(( $(date +%Y) - 1 ))); do
  baixar "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca?an_exercicio=$ano&no_anexo=DCA-Anexo%20I-E&id_ente=33" -o "dca_$ano.json"
done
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

# Estimativas da população de todos os municípios do país (IBGE), para as taxas por município.
# Os anos do Censo (2022) e o seguinte (2023) não têm estimativa e são interpolados.
anos_pop=$(seq -s, 2014 2021),$(seq -s, 2024 $(( $(date +%Y) - 1 )))
baixar "https://apisidra.ibge.gov.br/values/t/6579/n6/all/v/9324/p/$anos_pop" -o pop_municipios_br.json \
  || baixar "https://apisidra.ibge.gov.br/values/t/6579/n6/all/v/9324/p/$(seq -s, 2014 2021),2024,2025" -o pop_municipios_br.json

# População estimada dos 27 estados (IBGE), para a comparação com outros estados
baixar "https://apisidra.ibge.gov.br/values/t/6579/n3/all/v/9324/p/all" -o pop_uf.json

# Sinesp VDE (Ministério da Justiça), para a comparação com outros estados. Só o ano passado e o
# corrente: os anteriores já estão somados em dados/sinesp_uf.json. O servidor do gov.br costuma
# cortar a transferência, por isso o download é retomado (-C -) até a planilha estar inteira.
# Se não der, o ano fica de fora desta vez e o site continua com o que já estava somado.
mkdir -p sinesp
for ano in $(( $(date +%Y) - 1 )) $(date +%Y); do
  arq="sinesp/bancovde-$ano.xlsx"
  rm -f "$arq"
  for tentativa in 1 2 3 4 5 6 7 8; do
    curl -sSL -C - --max-time 300 -A "Mozilla/5.0" -o "$arq" \
      "https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/download/dnsp-base-de-dados/bancovde-$ano.xlsx/@@download/file" || true
    if python3 -c "import sys, zipfile; zipfile.ZipFile(sys.argv[1]).testzip()" "$arq" 2>/dev/null; then break; fi
    sleep 15
  done
  python3 -c "import sys, zipfile; zipfile.ZipFile(sys.argv[1]).testzip()" "$arq" 2>/dev/null \
    || { echo "aviso: Sinesp $ano não baixou inteiro; fica o que já estava somado"; rm -f "$arq"; }
done

# Limites dos municípios (IBGE, via geodata-br, domínio público CC0), para o mapa
baixar "https://raw.githubusercontent.com/tbrugz/geodata-br/master/geojson/geojs-33-mun.json" -o geojs-33-mun.json
