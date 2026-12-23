#!/usr/bin/env bash
# Instala os navegadores dos testes na máquina do GitHub: instalar_navegadores.sh chromium [webkit firefox]
# O download às vezes trava. Cada tentativa tem um limite de tempo e, antes da seguinte, o apt que ficou
# rodando por trás é encerrado: ele segura a trava do sistema, e as outras tentativas falhariam na hora.
set -uo pipefail
for i in 1 2 3; do
  timeout --kill-after=10 300 npx playwright install --with-deps "$@" && exit 0
  echo "tentativa $i não terminou"
  sudo pkill -x apt-get; sudo pkill -x dpkg
  sleep 10
  sudo dpkg --configure -a
done
exit 1
