"""Gera os dados do site (pasta site/dados/) a partir dos arquivos brutos.

- areas.json: registros mensais desde jan/2014 por área (município, ou grupo de municípios
  que dividem delegacia) e para o estado, com a população de cada ano.
- estado_mensal.json: registros mensais do estado desde jan/2003.
- gasto.json: gasto anual com segurança, decomposição do salto de 2022 e marcos.
- mapa.json: limites simplificados dos municípios, com o código IBGE, para o mapa.
- acoes.json: ação policial (prisões, apreensões, armas, veículos recuperados, policiais mortos)
  por mês, para o estado e as áreas, e a taxa de elucidação da letalidade violenta.

Rode depois de baixar.sh, montar_base.py e decompor_gasto.py.
"""

import csv
import io
import json
import math
from collections import defaultdict
from pathlib import Path

import gerar_metodologia
from montar_base import GRUPOS, INDICADORES, INICIO, estimativas_municipais, existe, nomes_ibge, sem_acento, valor

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados" / "brutos"
SAIDA = RAIZ / "site" / "dados"
INICIO_AREAS = 2014

# Nomes que o ISP grafa diferente do IBGE
GRAFIAS_ISP = {"Paty dos Alferes": "Paty do Alferes"}

# Ação policial: o que a polícia registra ter feito. Mede trabalho da polícia, não quantidade
# de crime. Valor: (nome, unidade contada, arquivo do ISP, colunas somadas)
ACOES = {
    "apf": ("Prisões em flagrante", "pessoas", "cisp", ["apf"]),
    "cmp": ("Mandados de prisão cumpridos", "pessoas", "cisp", ["cmp"]),
    "aaapai": ("Adolescentes apreendidos em flagrante", "adolescentes", "cisp", ["aaapai"]),
    "cmba": ("Mandados de busca e apreensão de adolescentes cumpridos", "adolescentes", "cisp", ["cmba"]),
    "apreensao_drogas": ("Apreensões de drogas", "registros", "cisp", ["apreensao_drogas"]),
    "trafico_drogas": ("Registros de tráfico de drogas", "registros", "cisp", ["trafico_drogas"]),
    "posse_drogas": ("Registros de posse de drogas para uso", "registros", "cisp", ["posse_drogas"]),
    "armas_fogo": ("Armas de fogo apreendidas", "armas", "armas", ["arma_fogo_total"]),
    "fuzis": ("Fuzis apreendidos", "armas", "armas", ["arma_fogo_fuzil"]),
    "recuperacao_veiculos": ("Veículos recuperados", "registros", "cisp", ["recuperacao_veiculos"]),
    "policiais_mortos": ("Policiais mortos em serviço (militares e civis)", "vítimas", "policiais",
                         ["pol_militares_mortos_serv", "pol_civis_mortos_serv"]),
}


def ler_isp(nome: str = "BaseDPEvolucaoMensalCisp.csv") -> list[dict]:
    texto = (BRUTOS / nome).read_text(encoding="latin1")
    return list(csv.DictReader(io.StringIO(texto), delimiter=";"))


def inteiro(texto: str | None) -> int | None:
    """Número de uma célula do ISP; None quando vazia ou NA (o dado ainda não existia)."""
    texto = (texto or "").strip()
    return None if texto in ("", "NA") else int(float(texto.replace(",", ".")))


def fontes_acoes() -> dict[str, list[tuple[str, str, dict]]]:
    """Linhas de cada arquivo da ação policial como (delegacia, AAAA-MM, linha)."""
    saida = {}
    for fonte, arquivo, col_ano in (("cisp", "BaseDPEvolucaoMensalCisp.csv", "ano"),
                                    ("armas", "ArmasApreendidasEvolucaoCisp.csv", "ano"),
                                    ("policiais", "PoliciaisMortos.csv", "vano")):
        linhas = ler_isp(arquivo)
        col_cisp = "cisp" if "cisp" in linhas[0] else "CISP"
        # O arquivo de armas termina com uma linha sem delegacia nem mês
        saida[fonte] = [(l[col_cisp].strip(), f"{int(l[col_ano])}-{int(l['mes']):02d}", l)
                        for l in linhas if (l[col_ano] or "").strip()]
    return saida


# Nome de área que precisa de um complemento para não ser confundido com outra coisa
ROTULOS = {"Rio de Janeiro": "Rio de Janeiro (capital)"}


def acao_policial(area_da_linha: dict[tuple[str, str], str], meses_estado: list[str],
                  meses_areas: list[str], nomes_areas: list[str]) -> dict:
    """Séries mensais da ação policial, para o estado (desde 2003) e as áreas (desde 2014).

    Cada delegacia é posta na área pela linha do mesmo mês no arquivo principal do ISP, o mesmo
    critério das áreas da consulta. Um mês sem dado na fonte fica nulo, não zero.
    """
    fontes = fontes_acoes()
    i_estado = {m: i for i, m in enumerate(meses_estado)}
    i_area = {m: i for i, m in enumerate(meses_areas)}
    estado = {k: [None] * len(meses_estado) for k in ACOES}
    areas = {n: {k: [None] * len(meses_areas) for k in ACOES} for n in nomes_areas}
    for k, (_, _, fonte, colunas) in ACOES.items():
        for cisp, mes, l in fontes[fonte]:
            valores = [inteiro(l[c]) for c in colunas]
            if all(v is None for v in valores) or mes not in i_estado:
                continue
            v = sum(x or 0 for x in valores)
            i = i_estado[mes]
            estado[k][i] = (estado[k][i] or 0) + v
            if mes in i_area:
                area = area_da_linha.get((cisp, mes))
                assert area, f"{fonte}: delegacia {cisp} em {mes} sem área"
                serie = areas[area][k]
                serie[i_area[mes]] = (serie[i_area[mes]] or 0) + v
    inicio = {k: meses_estado[next(i for i, v in enumerate(s) if v is not None)] for k, s in estado.items()}
    # Numa área, um mês sem linha na fonte depois do início do indicador é zero
    for serie_area in areas.values():
        for k, s in serie_area.items():
            serie_area[k] = [0 if v is None and m >= inicio[k] else v for v, m in zip(s, meses_areas)]

    # Roubos e furtos de veículo, para dar a escala dos veículos recuperados
    subtraidos = [0] * len(meses_estado)
    for _, mes, l in fontes["cisp"]:
        subtraidos[i_estado[mes]] += sum(inteiro(l[c]) or 0 for c in ("roubo_veiculo", "furto_veiculos"))

    # Taxa de elucidação da letalidade violenta: só a metodologia em uso (a do último semestre),
    # porque o ISP avisa que as anteriores não são comparáveis
    eluc = [l for l in csv.DictReader(io.StringIO((BRUTOS / "base_elucidacao.csv").read_text(encoding="latin1")),
                                      delimiter=";") if (l["ano"] or "").strip()]
    atual = eluc[-1]["metodologia"]
    pct = lambda t: float(t.replace(",", ".")) if (t or "").strip() else None
    semestres = [{"ano": int(l["ano"]), "semestre": int(l["semestre"]),
                  **{c: pct(l[c]) for c in ("letalidade_violenta", "homicidio", "morte_interv_agente_estado",
                                             "pol_mortos_em_serv")}}
                 for l in eluc if l["metodologia"] == atual]

    return {
        "meses_estado": meses_estado, "meses_areas": meses_areas,
        "indicadores": {k: {"nome": v[0], "unidade": v[1], "inicio": inicio[k]} for k, v in ACOES.items()},
        "estado": estado, "areas": areas, "veiculos_subtraidos": subtraidos,
        "elucidacao": {"metodologia": atual, "tempo": eluc[-1]["tempo_apos_registro"], "semestres": semestres},
        "fontes": {"cisp": "ISP-RJ, BaseDPEvolucaoMensalCisp.csv", "armas": "ISP-RJ, ArmasApreendidasEvolucaoCisp.csv",
                   "policiais": "ISP-RJ, PoliciaisMortos.csv", "elucidacao": "ISP-RJ, base_elucidacao..csv"},
    }


def codigos_ibge(nomes: set[str], linhas: list[dict]) -> dict[str, str]:
    """Código IBGE de cada município, pelo nome como o ISP grafa."""
    nome_ibge = {sem_acento(n): c for c, n in nomes_ibge().items()}
    codigo_isp = {l["munic"].strip(): l["mcirc"] for l in linhas if l["mcirc"].startswith("33")}
    saida = {}
    for nome in nomes:
        cod = codigo_isp.get(nome) or nome_ibge.get(sem_acento(GRAFIAS_ISP.get(nome, nome)))
        assert cod, f"sem código IBGE para {nome}"
        saida[nome] = cod
    return saida


def main() -> None:
    SAIDA.mkdir(parents=True, exist_ok=True)
    linhas = ler_isp()
    chave = lambda l: f"{int(l['ano'])}-{int(l['mes']):02d}"

    # Meses em que o ISP ainda não publicou errata (podem ser revistos)
    fase: dict[str, set[str]] = defaultdict(set)
    for l in linhas:
        fase[chave(l)].add(l["fase"])
    sem_errata = sorted(m for m, f in fase.items() if f != {"3"})

    # Estado, desde 2003
    estado: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for l in linhas:
        for c in INDICADORES:
            estado[chave(l)][c] += valor(l, c)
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
    codigo = codigos_ibge(set(pai), linhas)
    pop_cod = estimativas_municipais(anos)
    oficial = nomes_ibge()
    pop_mun = {n: pop_cod[c] for n, c in codigo.items()}
    # Região: a que aparece na maioria das linhas do município (o ISP tem erros pontuais)
    contagem: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for l in recorte:
        for n in l["munic"].split(";"):
            contagem[n.strip()][l["regiao"]] += 1
    regiao = {n: max(c.items(), key=lambda kv: kv[1])[0] for n, c in contagem.items()}

    areas: dict[str, dict] = {}
    area_da_linha: dict[tuple[str, str], str] = {}
    for l in recorte:
        grupo = grupos[raiz(l["munic"].split(";")[0].strip())]
        # Nomes oficiais do IBGE (o ISP grafa alguns de outro jeito)
        membros = sorted((oficial[codigo[m]] for m in grupo), key=sem_acento)
        nome = " e ".join([", ".join(membros[:-1]), membros[-1]]) if len(membros) > 1 else membros[0]
        # A capital tem o mesmo nome do estado: o rótulo evita confundir as duas na consulta
        nome = ROTULOS.get(nome, nome)
        a = areas.setdefault(nome, {"regiao": regiao[sorted(grupo)[0]], "municipios": membros, "isp": sorted(grupo),
                                    "codigos": sorted(codigo[m] for m in grupo),
                                    "serie": {c: [0] * len(meses) for c in INDICADORES}})
        for c in INDICADORES:
            a["serie"][c][idx[chave(l)]] += int(valor(l, c))
        area_da_linha[(l["cisp"].strip(), chave(l))] = nome

    # Antes do início de um indicador, o mês fica nulo (o dado não existia)
    for a in areas.values():
        for c in INICIO:
            a["serie"][c] = [v if existe(c, m) else None for v, m in zip(a["serie"][c], meses)]
    soma = lambda vs: None if any(v is None for v in vs) else sum(vs)

    lista = []
    for nome, a in sorted(areas.items(), key=lambda kv: sem_acento(kv[0])):
        pop = {ano: sum(pop_mun[m][ano] for m in a["isp"]) for ano in anos}
        lista.append({"nome": nome, "regiao": a["regiao"], "municipios": a["municipios"], "codigos": a["codigos"],
                      "populacao": pop, "serie": a["serie"]})
    total = {"nome": "Estado do Rio de Janeiro", "regiao": "Estado", "municipios": [], "codigos": [],
             "populacao": {ano: sum(x["populacao"][ano] for x in lista) for ano in anos},
             "serie": {c: [soma([x["serie"][c][i] for x in lista]) for i in range(len(meses))] for c in INDICADORES}}

    (SAIDA / "areas.json").write_text(json.dumps({
        "meses": meses, "indicadores": INDICADORES, "grupos": GRUPOS, "inicio": INICIO, "areas": [total] + lista,
        "fontes": {"crimes": "ISP-RJ, BaseDPEvolucaoMensalCisp.csv",
                   "populacao": "IBGE, estimativas da população (SIDRA 6579); 2022 e 2023 interpolados"},
    }, ensure_ascii=False, separators=(",", ":")))

    (SAIDA / "estado_mensal.json").write_text(json.dumps({
        "meses": meses_estado, "indicadores": INDICADORES, "grupos": GRUPOS, "inicio": INICIO,
        "meses_sem_errata": sem_errata,
        "serie": {c: [int(estado[m][c]) if existe(c, m) else None for m in meses_estado] for c in INDICADORES},
    }, ensure_ascii=False, separators=(",", ":")))

    serie_anual = json.loads((RAIZ / "dados" / "serie_anual.json").read_text())
    decomposicao = json.loads((RAIZ / "dados" / "decomposicao.json").read_text())["rows"]
    marcos = json.loads((RAIZ / "dados" / "marcos.json").read_text())["rows"]
    (SAIDA / "gasto.json").write_text(json.dumps({
        "anos": serie_anual["anos"], "mes_base_ipca": serie_anual["mes_base_ipca"],
        "fontes": serie_anual["fontes"], "decomposicao": decomposicao, "marcos": marcos,
    }, ensure_ascii=False, separators=(",", ":")))

    (SAIDA / "acoes.json").write_text(json.dumps(
        acao_policial(area_da_linha, meses_estado, meses, [x["nome"] for x in lista]),
        ensure_ascii=False, separators=(",", ":")))

    mapa()
    gerar_metodologia.gerar()
    print(f"áreas: {len(lista)} + estado, {meses[0]} a {meses[-1]}; estado: {meses_estado[0]} a {meses_estado[-1]}")
    for f in sorted(SAIDA.glob("*.json")):
        print(f.name, f.stat().st_size // 1024, "KB")


def mapa() -> None:
    """Simplifica os limites dos municípios para o mapa do site.

    As coordenadas já saem projetadas num plano: a longitude é multiplicada pelo cosseno da
    latitude média do estado (22,5° S), o que dá ao mapa as proporções certas, e o site desenha
    com d3.geoIdentity. Assim o sentido dos anéis não importa. Arredonda para cerca de 100 m e
    tira pontos repetidos.
    """
    geo = json.loads((BRUTOS / "geojs-33-mun.json").read_text(encoding="utf-8-sig"))
    escala_x = math.cos(math.radians(22.5))

    def anel(pontos: list) -> list:
        saida = []
        for x, y in pontos:
            p = [round(x * escala_x, 3), round(y, 3)]
            if not saida or p != saida[-1]:
                saida.append(p)
        if saida and saida[0] != saida[-1]:
            saida.append(saida[0])
        return saida

    feicoes = []
    for f in geo["features"]:
        g = f["geometry"]
        poligonos = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        # No arquivo de origem, as ilhas (Ilha Grande, Paquetá...) vêm como anéis internos do
        # polígono, como se fossem buracos. Cada anel vira um polígono próprio. Anéis com menos
        # de 4 pontos depois do arredondamento somem.
        coords = [[a] for p in poligonos for r in p if len(a := anel(r)) >= 4]
        feicoes.append({"type": "Feature", "properties": {"codigo": f["properties"]["id"]},
                        "geometry": {"type": "MultiPolygon", "coordinates": coords}})
    (SAIDA / "mapa.json").write_text(json.dumps({"type": "FeatureCollection", "features": feicoes},
                                                separators=(",", ":")))


if __name__ == "__main__":
    main()
