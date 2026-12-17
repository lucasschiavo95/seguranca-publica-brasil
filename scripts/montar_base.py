"""Monta a série anual de gasto com segurança pública e indicadores de crime
do estado do Rio de Janeiro.

Fontes (baixadas em dados/brutos/ por scripts/baixar.sh):
- SICONFI/Tesouro: DCA Anexo I-E, função 06 (Segurança Pública), despesa liquidada.
- ISP-RJ: BaseDPEvolucaoMensalCisp.csv, ocorrências mensais por delegacia.
- IBGE/SIDRA: projeção da população, revisão 2018 (tabela 7358) e IPCA (tabela 1737).

Saída: dados/serie_anual.json e dados/serie_anual.csv
"""

import csv
import io
import json
from collections import defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados" / "brutos"
ANOS = range(2014, 2026)

# Indicadores do ISP-RJ usados no painel: coluna -> nome para exibir
INDICADORES = {
    "letalidade_violenta": "Letalidade violenta",
    "hom_doloso": "Homicídio doloso",
    "hom_por_interv_policial": "Morte por intervenção de agente do Estado",
    "latrocinio": "Latrocínio",
    "total_roubos": "Roubos (total)",
    "roubo_rua": "Roubos de rua",
    "roubo_veiculo": "Roubo de veículo",
    "roubo_carga": "Roubo de carga",
    "total_furtos": "Furtos (total)",
    "estupro": "Estupro",
    "pol_militares_mortos_serv": "Policiais militares mortos em serviço",
}


def numero(texto: str) -> float:
    texto = (texto or "").strip()
    if texto in ("", "NA"):
        return 0.0
    return float(texto.replace(".", "").replace(",", "."))


def gasto_por_ano() -> dict[int, float]:
    gasto = {}
    for ano in ANOS:
        itens = json.loads((BRUTOS / f"dca_{ano}.json").read_text())["items"]
        (valor,) = [
            i["valor"]
            for i in itens
            if i["conta"] == "06 - Segurança Pública" and i["coluna"] == "Despesas Liquidadas"
        ]
        gasto[ano] = valor
    return gasto


def crimes_por_ano() -> tuple[dict[int, dict[str, float]], dict[int, int]]:
    texto = (BRUTOS / "BaseDPEvolucaoMensalCisp.csv").read_text(encoding="latin1")
    soma: dict[int, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    meses: dict[int, set[int]] = defaultdict(set)
    for linha in csv.DictReader(io.StringIO(texto), delimiter=";"):
        ano = int(linha["ano"])
        meses[ano].add(int(linha["mes"]))
        for coluna in INDICADORES:
            soma[ano][coluna] += numero(linha[coluna])
    return soma, {ano: len(m) for ano, m in meses.items()}


def sidra(nome: str) -> list[dict]:
    """Lê a resposta da API do SIDRA (a primeira linha é o cabeçalho)."""
    linhas = json.loads((BRUTOS / nome).read_text())
    return linhas[1:]


def populacao_por_ano() -> dict[int, int]:
    return {int(l["D6N"]): int(float(l["V"])) for l in sidra("populacao_projetada.json") if l["D6N"].isdigit()}


def ipca_numero_indice() -> tuple[dict[str, float], str]:
    """Número-índice do IPCA por mês (AAAAMM) e o último mês disponível."""
    indice = {l["D3C"]: float(l["V"]) for l in sidra("ipca_indice.json") if l["V"] not in ("...", "-")}
    return indice, max(indice)


def main() -> None:
    gasto = gasto_por_ano()
    crimes, meses = crimes_por_ano()
    populacao = populacao_por_ano()
    indice, mes_base = ipca_numero_indice()

    linhas = []
    for ano in ANOS:
        assert meses[ano] == 12, f"{ano} não tem os 12 meses no ISP-RJ"
        media_ano = sum(indice[f"{ano}{m:02d}"] for m in range(1, 13)) / 12
        fator = indice[mes_base] / media_ano
        pop = populacao[ano]
        linha = {
            "ano": ano,
            "populacao": pop,
            "gasto_nominal": round(gasto[ano], 2),
            "fator_ipca": round(fator, 6),
            "gasto_real": round(gasto[ano] * fator, 2),
            "gasto_real_por_habitante": round(gasto[ano] * fator / pop, 2),
        }
        for coluna in INDICADORES:
            linha[coluna] = int(crimes[ano][coluna])
            linha[f"{coluna}_taxa"] = round(crimes[ano][coluna] / pop * 100_000, 2)
        linhas.append(linha)

    saida = {
        "mes_base_ipca": mes_base,
        "indicadores": INDICADORES,
        "anos": linhas,
        "fontes": {
            "gasto": "SICONFI/Tesouro Nacional, DCA Anexo I-E, função 06, despesa liquidada, Governo do Estado do RJ",
            "crimes": "ISP-RJ, BaseDPEvolucaoMensalCisp.csv (soma das delegacias)",
            "populacao": "IBGE, Projeções da População, revisão 2018 (SIDRA 7358)",
            "inflacao": "IBGE, IPCA número-índice (SIDRA 1737), média do ano trazida ao último mês",
        },
    }
    (RAIZ / "dados" / "serie_anual.json").write_text(json.dumps(saida, ensure_ascii=False, indent=1))
    with open(RAIZ / "dados" / "serie_anual.csv", "w", newline="", encoding="utf-8") as f:
        escritor = csv.DictWriter(f, fieldnames=list(linhas[0]))
        escritor.writeheader()
        escritor.writerows(linhas)
    # Arquivo do painel: as linhas e o código que as gerou, para conferência
    scripts = RAIZ / "scripts"
    painel = {
        "rows": linhas,
        "meta": [
            {"label": "montar_base.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"},
            {"label": "baixar.sh", "value": (scripts / "baixar.sh").read_text(), "type": "code", "lang": "bash"},
            {"label": "Base do IPCA", "value": f"{mes_base[:4]}-{mes_base[4:]}"},
        ]
        + [{"label": f"Fonte: {k}", "value": v} for k, v in saida["fontes"].items()],
    }
    (RAIZ / "dados" / "painel.json").write_text(json.dumps(painel, ensure_ascii=False))
    print(f"{len(linhas)} anos, IPCA base {mes_base}")


if __name__ == "__main__":
    main()
