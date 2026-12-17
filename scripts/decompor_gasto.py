"""Decompõe o gasto do RJ com segurança pública (função 06) por tipo de despesa,
a partir da Matriz de Saldos Contábeis (MSC) do SICONFI.

Despesa liquidada = saldo final de dezembro das contas 6.2.2.1.3.03 (liquidada a pagar)
e 6.2.2.1.3.04 (paga). A MSC inclui a despesa intraorçamentária, por isso os totais
ficam um pouco acima dos da DCA usados na série principal.

Entrada: dados/brutos/msc/e_<ano>_<offset>.json (scripts/baixar.sh)
Saída: dados/decomposicao.json
"""

import json
from collections import defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MSC = RAIZ / "dados" / "brutos" / "msc"
ANOS = (2021, 2022, 2023)
LIQUIDADA = {"622130300", "622130400"}

# Grupos na ordem em que aparecem no painel
GRUPOS = [
    "Folha dos militares (PM e Bombeiros)",
    "Folha dos civis (Polícia Civil e outros)",
    "Contribuição patronal e outros encargos",
    "Custeio (serviços, material, aluguel)",
    "Investimento (equipamentos, obras)",
    "Outras despesas",
]


def grupo(natureza: str) -> str:
    cat_grupo, elemento = natureza[:2], natureza[4:6]
    if cat_grupo == "31":
        if elemento in ("12", "17", "15"):
            return GRUPOS[0]
        if elemento in ("11", "16", "04", "14"):
            return GRUPOS[1]
        return GRUPOS[2]
    if cat_grupo == "33":
        return GRUPOS[3]
    if cat_grupo in ("44", "45"):
        return GRUPOS[4]
    return GRUPOS[5]


def main() -> None:
    soma: dict[str, dict[int, float]] = defaultdict(lambda: defaultdict(float))
    for ano in ANOS:
        arquivos = sorted(MSC.glob(f"e_{ano}_*.json"))
        assert arquivos, f"faltam os arquivos da MSC de {ano}"
        for arquivo in arquivos:
            for item in json.loads(arquivo.read_text())["items"]:
                if item["funcao"] == "06" and item["conta_contabil"] in LIQUIDADA:
                    soma[grupo(item["natureza_despesa"] or "")][ano] += item["valor"]

    linhas = []
    for g in GRUPOS:
        v = soma[g]
        if not any(v.values()):
            continue
        linha = {"grupo": g}
        for ano in ANOS:
            linha[f"bi_{ano}"] = round(v[ano] / 1e9, 2)
        linha["var_2022_bi"] = round((v[2022] - v[2021]) / 1e9, 2)
        linha["var_2022_pct"] = round((v[2022] / v[2021] - 1) * 100) if v[2021] else None
        linhas.append(linha)

    painel = {
        "rows": linhas,
        "meta": [
            {"label": "decompor_gasto.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"},
            {"label": "Fonte", "value": "SICONFI/Tesouro Nacional, Matriz de Saldos Contábeis (MSCC), dezembro, saldo final, Governo do Estado do RJ"},
        ],
    }
    (RAIZ / "dados" / "decomposicao.json").write_text(json.dumps(painel, ensure_ascii=False))
    for l in linhas:
        print(l)


if __name__ == "__main__":
    main()
