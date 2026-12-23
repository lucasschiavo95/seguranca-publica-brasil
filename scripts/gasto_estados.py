"""Gasto dos 27 governos estaduais com segurança pública (função 06), com as aposentadorias e
pensões de policiais separadas do resto.

Cada estado contabiliza de um jeito os policiais aposentados e os pensionistas: uns os pagam
na função 06 (Segurança Pública), outros na 09 (Previdência Social). O total da função 06,
por isso, não é comparável entre os estados. A Matriz de Saldos Contábeis (MSC) do SICONFI
traz a despesa por natureza, e com ela o script separa:

- inativos: pessoal (grupo 1), elementos 01 (aposentadorias, reserva remunerada e reformas),
  03 (pensões) e 05 (outros benefícios previdenciários);
- ativos: o resto do pessoal;
- custeio: outras despesas correntes (grupo 3);
- investimento: investimentos, inversões financeiras e amortização (grupos 4, 5 e 6).

Os presídios também mudam de lugar: uns estados os pagam na função 06, outros na 14 (Direitos da
Cidadania). Por isso o script guarda também a função 14: o total da DCA (dca14), a soma da MSC
(soma14) e, dela, as aposentadorias e pensões (inativos14). E o que os estados lançam como
custódia (subfunção 421) em qualquer outra função, como o Pará na 03, também sem as
aposentadorias (custodia_outras).

Despesa liquidada = saldo final de dezembro das contas 6.2.2.1.3.03 (liquidada a pagar) e
6.2.2.1.3.04 (paga). A despesa intraorçamentária (modalidade 91, pagamentos entre órgãos do
próprio estado) fica de fora, como na DCA. O total oficial da DCA (Anexo I-E) é guardado ao
lado, e também a despesa empenhada, que só serve para a comparação com o Anuário do Fórum. Em alguns estados e anos a MSC está incompleta (a soma dela fica longe da DCA); ali as
aposentadorias não são separadas (veja montar_estados.py).

A MSC tem cerca de 30 mil linhas por estado e ano e a API não filtra por conta: o script
baixa as páginas numa pasta temporária, soma e apaga. Só os anos que faltam em
dados/gasto_uf.json e os dois últimos são baixados de novo; --todos refaz tudo.

Saída: dados/gasto_uf.json
"""

import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

from montar_base import SIGLAS

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "dados" / "gasto_uf.json"
API = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt"
PRIMEIRO_ANO = 2019  # a MSC dos estados começa em 2019
UFS = list(SIGLAS)
LIQUIDADA = {"622130300", "622130400"}
CUSTODIA = "421"  # subfunção Custódia e Reintegração Social
PARTES = ("ativos", "inativos", "custeio", "investimento", "outros")


def baixar(url: str, destino: Path) -> dict:
    subprocess.run(["curl", "-sSf", "--retry", "5", "--retry-delay", "15", "--retry-all-errors",
                    "--max-time", "600", url, "-o", str(destino)], check=True)
    return json.loads(destino.read_text())


def parte(natureza: str) -> str:
    cat_grupo, elemento = natureza[:2], natureza[4:6]
    if cat_grupo == "31":
        return "inativos" if elemento in ("01", "03", "05") else "ativos"
    if cat_grupo == "33":
        return "custeio"
    if cat_grupo in ("44", "45", "46"):
        return "investimento"
    return "outros"


def somar(uf: str, ano: int) -> dict | None:
    """Gasto de um estado num ano, ou None se a DCA ou a MSC de dezembro não saíram."""
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        dca = baixar(f"{API}/dca?an_exercicio={ano}&no_anexo=DCA-Anexo%20I-E&id_ente={uf}", tmp / "dca.json")
        total, empenhada, dca14 = ([i["valor"] for i in dca["items"] if i["conta"] == conta and i["coluna"] == coluna]
                                   for conta, coluna in (("06 - Segurança Pública", "Despesas Liquidadas"),
                                                         ("06 - Segurança Pública", "Despesas Empenhadas"),
                                                         ("14 - Direitos da Cidadania", "Despesas Liquidadas")))
        assert len(total) <= 1, f"{uf} {ano}: mais de uma linha de segurança pública na DCA"
        if not total:
            return None
        soma = dict.fromkeys(PARTES, 0.0) | {"intra": 0.0, "soma14": 0.0, "inativos14": 0.0, "custodia_outras": 0.0}
        offset, linhas = 0, 0
        while True:
            pagina = baixar(f"{API}/msc_orcamentaria?id_ente={uf}&an_referencia={ano}&me_referencia=12"
                            f"&co_tipo_matriz=MSCC&classe_conta=6&id_tv=ending_balance&offset={offset}&limit=5000",
                            tmp / f"msc_{offset}.json")
            for i in pagina["items"]:
                linhas += 1
                if i["conta_contabil"] not in LIQUIDADA or (i["funcao"] not in ("06", "14") and i["subfuncao"] != CUSTODIA):
                    continue
                valor = i["valor"] if i["natureza_conta"] == "C" else -i["valor"]
                natureza = i["natureza_despesa"] or ""
                if i["funcao"] != "06":
                    if natureza[2:4] == "91":
                        continue
                    if i["funcao"] != "14":
                        soma["custodia_outras"] += valor if parte(natureza) != "inativos" else 0
                    else:
                        soma["soma14"] += valor
                        soma["inativos14"] += valor if parte(natureza) == "inativos" else 0
                    continue
                soma["intra" if natureza[2:4] == "91" else parte(natureza)] += valor
            if not pagina.get("hasMore"):
                break
            offset += 5000
        if not linhas:
            return None
    return {"dca": round(total[0], 2), "empenhada": round(sum(empenhada), 2), "dca14": round(sum(dca14), 2)} | {k: round(v, 2) for k, v in soma.items()}


def main() -> None:
    todos = "--todos" in sys.argv
    ultimo = date.today().year - 1
    anos = range(PRIMEIRO_ANO, ultimo + 1)
    dados = {} if todos or not SAIDA.exists() else json.loads(SAIDA.read_text())["ufs"]
    pedidos = [(uf, ano) for uf in UFS for ano in anos
               if todos or str(ano) not in dados.get(uf, {}) or ano >= ultimo - 1]
    print(f"{len(pedidos)} estados e anos para baixar")

    def tarefa(pedido):
        try:
            return pedido, somar(*pedido)
        except Exception as erro:  # noqa: BLE001 - um estado fora do ar não derruba os outros
            print(f"  {pedido[0]} {pedido[1]}: {erro}")
            return pedido, "erro"

    with ThreadPoolExecutor(8) as ex:
        for (uf, ano), r in ex.map(tarefa, pedidos):
            if r == "erro":
                continue  # fica o valor que já havia, se havia
            # Resposta vazia: o estado ainda não publicou o ano (ou o servidor falhou, e fica o que já havia)
            if r is not None:
                dados.setdefault(uf, {})[str(ano)] = r

    dados = {uf: dict(sorted(dados[uf].items())) for uf in UFS if uf in dados}
    SAIDA.write_text(json.dumps({
        "fonte": "SICONFI/Tesouro Nacional: DCA Anexo I-E e Matriz de Saldos Contábeis (MSCC) de dezembro, "
                 "funções 06 e 14, despesa liquidada, governos estaduais",
        "ufs": dados,
    }, ensure_ascii=False, indent=1))
    n = sum(len(v) for v in dados.values())
    print(f"{n} estados e anos em {SAIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
