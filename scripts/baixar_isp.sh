#!/usr/bin/env bash
# Baixa os arquivos do ISP-RJ e guarda uma cópia compactada em dados/isp/.
#
# O servidor do ISP às vezes não responde. Quando isso acontece, os arquivos saem da última cópia
# guardada: a página do RJ fica com os dados anteriores e o resto do site se atualiza normalmente.
# É tudo ou nada: se um arquivo falhar, todos vêm da cópia, para não misturar versões.
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
brutos="$raiz/dados/brutos"
copia="$raiz/dados/isp"
endereco="${ISP_ENDERECO:-https://www.ispdados.rj.gov.br/Arquivos}"

# Nome no site do ISP e nome local (o da elucidação tem mesmo dois pontos no site).
# Os de conferencia/ são usados só por testar_dados.py.
arquivos=(
  "BaseDPEvolucaoMensalCisp.csv BaseDPEvolucaoMensalCisp.csv"
  "ArmasApreendidasEvolucaoCisp.csv ArmasApreendidasEvolucaoCisp.csv"
  "PoliciaisMortos.csv PoliciaisMortos.csv"
  "base_elucidacao..csv base_elucidacao.csv"
  "DOMensalEstadoDesde1991.csv conferencia/DOMensalEstadoDesde1991.csv"
  "BaseMunicipioMensal.csv conferencia/BaseMunicipioMensal.csv"
  "BaseMunicipioTaxaAno.csv conferencia/BaseMunicipioTaxaAno.csv"
)

novos="$(mktemp -d)"
trap 'rm -rf "$novos"' EXIT
mkdir -p "$novos/conferencia" "$brutos/conferencia" "$copia/conferencia"

baixar_todos() {
  local par remoto destino
  for par in "${arquivos[@]}"; do
    read -r remoto destino <<< "$par"
    curl -sSf --connect-timeout 20 --retry 2 --retry-delay 20 --retry-all-errors --max-time 300 \
      "$endereco/$remoto" -o "$novos/$destino" || return 1
    # Uma página de erro com resposta 200 não tem o cabeçalho separado por ponto e vírgula
    if ! head -n 1 "$novos/$destino" | grep -aq ";" || head -n 1 "$novos/$destino" | grep -aq "<"; then
      echo "$remoto não veio como planilha" >&2
      return 1
    fi
  done
}

rm -f "$brutos/isp_da_copia"
if baixar_todos; then
  for par in "${arquivos[@]}"; do
    destino="${par#* }"
    # Só regrava a cópia quando o conteúdo mudou, para não criar commit à toa
    if ! gzip -dc "$copia/$destino.gz" 2>/dev/null | cmp -s - "$novos/$destino"; then
      gzip -9nc "$novos/$destino" > "$copia/$destino.gz"
    fi
    cp "$novos/$destino" "$brutos/$destino"
  done
  echo "ISP-RJ: arquivos baixados"
else
  for par in "${arquivos[@]}"; do
    destino="${par#* }"
    gzip -dc "$copia/$destino.gz" > "$brutos/$destino"
  done
  touch "$brutos/isp_da_copia"
  echo "::warning::O ISP-RJ não respondeu: a página do RJ usa a última cópia guardada (dados/isp)."
fi
