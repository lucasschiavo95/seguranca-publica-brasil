"""Monta as séries de criminalidade do estado do RJ a partir do ISP-RJ.

Entradas (dados/brutos/, ver scripts/baixar.sh):
- BaseDPEvolucaoMensalCisp.csv: ocorrências mensais por delegacia (CISP), com o município.
- pop_municipios.json: população estimada pelo IBGE por município (SIDRA 6579).

Saídas:
- dados/crimes_mensal.json: total do estado por mês, desde 2003.
- dados/crimes_municipios.json: últimos 12 meses e os 12 anteriores, por município
  (ou grupo de municípios que dividem delegacia), com taxa por 100 mil habitantes.
"""

import csv
import io
import json
import unicodedata
from collections import defaultdict
from pathlib import Path

from montar_base import INDICADORES, existe, valor

# Nomes que o ISP grafa diferente do IBGE
GRAFIAS_ISP = {"Paty dos Alferes": "Paty do Alferes"}

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados" / "brutos"


def ler_isp() -> list[dict]:
    texto = (BRUTOS / "BaseDPEvolucaoMensalCisp.csv").read_text(encoding="latin1")
    return list(csv.DictReader(io.StringIO(texto), delimiter=";"))


def sem_acento(texto: str) -> str:
    return unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower().strip()


def chave_mes(ano: int, mes: int) -> str:
    return f"{ano}-{mes:02d}"


def meses_para_tras(ultimo: str, n: int) -> list[str]:
    ano, mes = map(int, ultimo.split("-"))
    saida = []
    for _ in range(n):
        saida.append(chave_mes(ano, mes))
        mes -= 1
        if mes == 0:
            ano, mes = ano - 1, 12
    return saida


def main() -> None:
    linhas = ler_isp()

    # Total do estado por mês
    mensal: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for l in linhas:
        m = chave_mes(int(l["ano"]), int(l["mes"]))
        for c in INDICADORES:
            mensal[m][c] += valor(l, c)
    meses = sorted(mensal)
    ultimo = meses[-1]
    serie = [{"mes": m, **{c: int(mensal[m][c]) if existe(c, m) else None for c in INDICADORES}} for m in meses]

    # Por município: últimos 12 meses e os 12 anteriores
    atuais = set(meses_para_tras(ultimo, 12))
    anteriores = set(meses_para_tras(ultimo, 24)) - atuais
    sidra = json.loads((BRUTOS / "pop_municipios.json").read_text())[1:]
    ano_pop = max(int(p["D3C"]) for p in sidra)
    pop_codigo = {p["D1C"]: int(p["V"]) for p in sidra if int(p["D3C"]) == ano_pop}
    # Nome do município como o ISP grafa -> código IBGE, das linhas de um município só
    codigo_nome = {l["munic"].strip(): l["mcirc"] for l in linhas if l["mcirc"].startswith("33")}
    # Municípios que só aparecem em delegacias compartilhadas: pelo nome, sem acento nem caixa
    pop_nome = {sem_acento(p["D1N"].removesuffix(" - RJ")): int(p["V"]) for p in sidra if int(p["D3C"]) == ano_pop}
    populacao = defaultdict(int, {nome: pop_codigo[cod] for nome, cod in codigo_nome.items()})
    for l in linhas:
        for n in l["munic"].split(";"):
            n = n.strip()
            chave = sem_acento(GRAFIAS_ISP.get(n, n))
            if n not in populacao and chave in pop_nome:
                populacao[n] = pop_nome[chave]

    # Algumas delegacias atendem mais de um município ("Queimados;Japeri"). Os municípios
    # que dividem delegacia no período viram uma só área, para que a taxa use a população certa.
    pai: dict[str, str] = {}

    def raiz(x: str) -> str:
        while pai.setdefault(x, x) != x:
            x = pai[x]
        return x

    recorte = [l for l in linhas if chave_mes(int(l["ano"]), int(l["mes"])) in atuais | anteriores]
    for l in recorte:
        nomes = [n.strip() for n in l["munic"].split(";")]
        for n in nomes[1:]:
            pai[raiz(n)] = raiz(nomes[0])
        raiz(nomes[0])
    grupos: dict[str, list[str]] = defaultdict(list)
    for n in pai:
        grupos[raiz(n)].append(n)
    faltando = [n for n in pai if not populacao.get(n)]
    assert not faltando, f"municípios sem população do IBGE: {faltando}"

    areas: dict[str, dict] = {}
    for l in recorte:
        m = chave_mes(int(l["ano"]), int(l["mes"]))
        nomes = sorted(grupos[raiz(l["munic"].split(";")[0].strip())])
        nome = " e ".join([", ".join(nomes[:-1]), nomes[-1]]) if len(nomes) > 1 else nomes[0]
        reg = areas.setdefault(nome, {"regiao": l["regiao"], "municipios": nomes,
                                      "soma": defaultdict(float), "soma_ant": defaultdict(float)})
        alvo = reg["soma"] if m in atuais else reg["soma_ant"]
        for c in INDICADORES:
            alvo[c] += valor(l, c)

    municipios = []
    for nome, reg in sorted(areas.items()):
        pop = sum(populacao[n] for n in reg["municipios"])
        linha = {"area": nome, "regiao": reg["regiao"], "n_municipios": len(reg["municipios"]), "populacao": pop}
        for c in INDICADORES:
            linha[f"{c}_12m"] = int(reg["soma"][c])
            linha[f"{c}_12m_ant"] = int(reg["soma_ant"][c])
            linha[f"{c}_taxa"] = round(reg["soma"][c] / pop * 100_000, 2)
        municipios.append(linha)

    codigo = {"label": "montar_crimes.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"}
    periodo = f"{min(atuais)} a {ultimo}"
    (RAIZ / "dados" / "crimes_mensal.json").write_text(json.dumps({
        "rows": serie,
        "meta": [codigo, {"label": "Fonte", "value": "ISP-RJ, BaseDPEvolucaoMensalCisp.csv (soma das delegacias)"},
                 {"label": "Último mês", "value": ultimo}],
    }, ensure_ascii=False))
    (RAIZ / "dados" / "crimes_municipios.json").write_text(json.dumps({
        "rows": municipios,
        "meta": [codigo, {"label": "Fonte", "value": "ISP-RJ (ocorrências) e IBGE, SIDRA 6579 (população)"},
                 {"label": "Últimos 12 meses", "value": periodo},
                 {"label": "População", "value": f"Estimativa do IBGE para {ano_pop}"}],
    }, ensure_ascii=False))
    print(f"{len(serie)} meses até {ultimo}; {len(municipios)} áreas; 12 meses = {periodo}; população {ano_pop}")


if __name__ == "__main__":
    main()
