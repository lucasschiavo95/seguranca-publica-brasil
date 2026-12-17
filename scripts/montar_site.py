"""Gera os dados do site (pasta site/dados/) a partir dos arquivos brutos.

- areas.json: registros mensais desde jan/2014 por área (município, ou grupo de municípios
  que dividem delegacia) e para o estado, com a população de cada ano.
- estado_mensal.json: registros mensais do estado desde jan/2003.
- gasto.json: gasto anual com segurança, decomposição do salto de 2022 e marcos.

Rode depois de baixar.sh, montar_base.py e decompor_gasto.py.
"""

import csv
import io
import json
import unicodedata
from collections import defaultdict
from pathlib import Path

from montar_base import INDICADORES, numero

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados" / "brutos"
SAIDA = RAIZ / "site" / "dados"
INICIO_AREAS = 2014

# Nomes que o ISP grafa diferente do IBGE
GRAFIAS_ISP = {"Paty dos Alferes": "Paty do Alferes"}


def sem_acento(texto: str) -> str:
    return unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower().strip()


def ler_isp() -> list[dict]:
    texto = (BRUTOS / "BaseDPEvolucaoMensalCisp.csv").read_text(encoding="latin1")
    return list(csv.DictReader(io.StringIO(texto), delimiter=";"))


def populacao_anual(nomes: set[str], linhas: list[dict], anos: list[int]) -> dict[str, dict[int, int]]:
    """População de cada município (nome como o ISP grafa) em cada ano.

    Usa as estimativas anuais do IBGE (SIDRA 6579). Os anos sem estimativa (2022 e 2023,
    quando o IBGE publicou o Censo) são interpolados entre os vizinhos que têm. O Censo 2022
    não entra porque contou menos gente que as estimativas de antes e de depois, o que
    criaria um salto falso nas taxas.
    """
    sidra = json.loads((BRUTOS / "pop_estimativas.json").read_text())[1:]
    por_codigo: dict[str, dict[int, int]] = defaultdict(dict)
    nome_ibge: dict[str, str] = {}
    for p in sidra:
        if p["V"].isdigit():
            por_codigo[p["D1C"]][int(p["D3C"])] = int(p["V"])
            nome_ibge[sem_acento(p["D1N"].removesuffix(" - RJ"))] = p["D1C"]
    codigo_isp = {l["munic"].strip(): l["mcirc"] for l in linhas if l["mcirc"].startswith("33")}

    saida = {}
    for nome in nomes:
        cod = codigo_isp.get(nome) or nome_ibge.get(sem_acento(GRAFIAS_ISP.get(nome, nome)))
        assert cod, f"sem código IBGE para {nome}"
        serie = por_codigo[cod]
        conhecidos = sorted(serie)
        valores = {}
        for ano in anos:
            if ano in serie:
                valores[ano] = serie[ano]
                continue
            antes = max(a for a in conhecidos if a < ano)
            depois = min((a for a in conhecidos if a > ano), default=None)
            if depois is None:
                valores[ano] = serie[antes]
            else:
                f = (ano - antes) / (depois - antes)
                valores[ano] = round(serie[antes] + f * (serie[depois] - serie[antes]))
        saida[nome] = valores
    return saida


def main() -> None:
    SAIDA.mkdir(parents=True, exist_ok=True)
    linhas = ler_isp()
    chave = lambda l: f"{int(l['ano'])}-{int(l['mes']):02d}"

    # Estado, desde 2003
    estado: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for l in linhas:
        for c in INDICADORES:
            estado[chave(l)][c] += numero(l[c])
    meses_estado = sorted(estado)

    # Áreas: municípios que dividem delegacia desde 2014 viram uma área só
    recorte = [l for l in linhas if int(l["ano"]) >= INICIO_AREAS]
    pai: dict[str, str] = {}

    def raiz(x: str) -> str:
        while pai.setdefault(x, x) != x:
            x = pai[x]
        return x

    for l in recorte:
        nomes = [n.strip() for n in l["munic"].split(";")]
        for n in nomes[1:]:
            pai[raiz(n)] = raiz(nomes[0])
        raiz(nomes[0])
    grupos: dict[str, list[str]] = defaultdict(list)
    for n in pai:
        grupos[raiz(n)].append(n)

    meses = sorted({chave(l) for l in recorte})
    idx = {m: i for i, m in enumerate(meses)}
    anos = sorted({int(m[:4]) for m in meses})
    pop_mun = populacao_anual(set(pai), linhas, anos)

    areas: dict[str, dict] = {}
    for l in recorte:
        membros = sorted(grupos[raiz(l["munic"].split(";")[0].strip())])
        nome = " e ".join([", ".join(membros[:-1]), membros[-1]]) if len(membros) > 1 else membros[0]
        a = areas.setdefault(nome, {"regiao": l["regiao"], "municipios": membros,
                                    "serie": {c: [0] * len(meses) for c in INDICADORES}})
        for c in INDICADORES:
            a["serie"][c][idx[chave(l)]] += int(numero(l[c]))

    lista = []
    for nome, a in sorted(areas.items(), key=lambda kv: sem_acento(kv[0])):
        pop = {ano: sum(pop_mun[m][ano] for m in a["municipios"]) for ano in anos}
        lista.append({"nome": nome, "regiao": a["regiao"], "municipios": a["municipios"],
                      "populacao": pop, "serie": a["serie"]})
    total = {"nome": "Estado do Rio de Janeiro", "regiao": "Estado", "municipios": [],
             "populacao": {ano: sum(x["populacao"][ano] for x in lista) for ano in anos},
             "serie": {c: [sum(x["serie"][c][i] for x in lista) for i in range(len(meses))] for c in INDICADORES}}

    (SAIDA / "areas.json").write_text(json.dumps({
        "meses": meses, "indicadores": INDICADORES, "areas": [total] + lista,
        "fontes": {"crimes": "ISP-RJ, BaseDPEvolucaoMensalCisp.csv",
                   "populacao": "IBGE, estimativas da população (SIDRA 6579); 2022 e 2023 interpolados"},
    }, ensure_ascii=False, separators=(",", ":")))

    (SAIDA / "estado_mensal.json").write_text(json.dumps({
        "meses": meses_estado, "indicadores": INDICADORES,
        "serie": {c: [int(estado[m][c]) for m in meses_estado] for c in INDICADORES},
    }, ensure_ascii=False, separators=(",", ":")))

    serie_anual = json.loads((RAIZ / "dados" / "serie_anual.json").read_text())
    decomposicao = json.loads((RAIZ / "dados" / "decomposicao.json").read_text())["rows"]
    marcos = json.loads((RAIZ / "dados" / "marcos.json").read_text())["rows"]
    (SAIDA / "gasto.json").write_text(json.dumps({
        "anos": serie_anual["anos"], "mes_base_ipca": serie_anual["mes_base_ipca"],
        "fontes": serie_anual["fontes"], "decomposicao": decomposicao, "marcos": marcos,
    }, ensure_ascii=False, separators=(",", ":")))

    print(f"áreas: {len(lista)} + estado, {meses[0]} a {meses[-1]}; estado: {meses_estado[0]} a {meses_estado[-1]}")
    for f in sorted(SAIDA.glob("*.json")):
        print(f.name, f.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
