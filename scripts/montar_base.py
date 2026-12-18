"""Monta a série anual de gasto com segurança pública e indicadores de crime
do estado do Rio de Janeiro.

Fontes (baixadas em dados/brutos/ por scripts/baixar.sh):
- SICONFI/Tesouro: DCA Anexo I-E, função 06 (Segurança Pública), despesa liquidada.
- ISP-RJ: BaseDPEvolucaoMensalCisp.csv, ocorrências mensais por delegacia.
- IBGE/SIDRA: estimativas da população por município (tabela 6579) e IPCA (tabela 1737).

Saída: dados/serie_anual.json e dados/serie_anual.csv
"""

import csv
import io
import json
import unicodedata
from collections import defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados" / "brutos"
PRIMEIRO_ANO = 2014

# Código IBGE do estado -> sigla
SIGLAS = {"11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO", "21": "MA",
          "22": "PI", "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA",
          "31": "MG", "32": "ES", "33": "RJ", "35": "SP", "41": "PR", "42": "SC", "43": "RS", "50": "MS",
          "51": "MT", "52": "GO", "53": "DF"}


def sem_acento(texto: str) -> str:
    """Texto sem acentos, em minúsculas: para casar nomes de municípios entre fontes."""
    return unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower().strip()

# Indicadores do ISP-RJ usados no painel: coluna -> nome para exibir
INDICADORES = {
    # Mortes violentas
    "letalidade_violenta": "Letalidade violenta",
    "hom_doloso": "Homicídio doloso (inclui feminicídio)",
    "hom_por_interv_policial": "Morte por intervenção de agente do Estado",
    "latrocinio": "Latrocínio",
    # Violência contra a pessoa
    "tentat_hom": "Tentativa de homicídio (inclui tentativa de feminicídio)",
    "lesao_corp_dolosa": "Lesão corporal dolosa",
    "estupro": "Estupro",
    "ameaca": "Ameaça",
    # Roubos
    "total_roubos": "Roubos (total)",
    "roubo_rua": "Roubos de rua",
    "roubo_transeunte": "Roubo a pedestre",
    "roubo_celular": "Roubo de celular",
    "roubo_em_coletivo": "Roubo em ônibus e outros coletivos",
    "roubo_veiculo": "Roubo de veículo",
    "roubo_carga": "Roubo de carga",
    "roubo_comercio": "Roubo a estabelecimento comercial",
    "roubo_residencia": "Roubo a residência",
    # Furtos e golpes
    "total_furtos": "Furtos (total)",
    "furto_transeunte": "Furto a pedestre",
    "furto_celular": "Furto de celular",
    "furto_veiculos": "Furto de veículo",
    "estelionato": "Estelionato (golpes)",
    "extorsao": "Extorsão",
    # Trânsito e outros registros
    "hom_culposo": "Homicídio culposo no trânsito",
    "lesao_corp_culposa": "Lesão corporal culposa no trânsito",
    "pessoas_desaparecidas": "Pessoas desaparecidas",
    "pol_militares_mortos_serv": "Policiais militares mortos em serviço",
}

# Grupos dos menus do site, na ordem de INDICADORES
GRUPOS = {
    "Mortes violentas": ["letalidade_violenta", "hom_doloso", "hom_por_interv_policial", "latrocinio"],
    "Violência contra a pessoa": ["tentat_hom", "lesao_corp_dolosa", "estupro", "ameaca"],
    "Roubos": ["total_roubos", "roubo_rua", "roubo_transeunte", "roubo_celular", "roubo_em_coletivo", "roubo_veiculo",
               "roubo_carga", "roubo_comercio", "roubo_residencia"],
    "Furtos e golpes": ["total_furtos", "furto_transeunte", "furto_celular", "furto_veiculos", "estelionato", "extorsao"],
    "Trânsito e outros registros": ["hom_culposo", "lesao_corp_culposa", "pessoas_desaparecidas",
                                    "pol_militares_mortos_serv"],
}
assert [k for g in GRUPOS.values() for k in g] == list(INDICADORES), "GRUPOS e INDICADORES não batem"

# Colunas do ISP que só existem a partir de um mês (antes delas o dado não existe; não é zero).
# O feminicídio e a tentativa de feminicídio ganharam coluna própria com a Lei 14.994/2024; o
# site não os mostra à parte, e sim somados ao homicídio e à tentativa de homicídio (ver valor()).
COLUNA_PROPRIA_DESDE = {"feminicidio": "2024-10", "tentativa_feminicidio": "2024-10"}
# Indicadores do site que só existem a partir de um mês (hoje, nenhum)
INICIO = {c: m for c, m in COLUNA_PROPRIA_DESDE.items() if c in INDICADORES}


def existe(coluna: str, mes: str) -> bool:
    """Se o indicador já existia no mês (AAAA-MM)."""
    return mes >= COLUNA_PROPRIA_DESDE.get(coluna, "")


def numero(texto: str) -> float:
    texto = (texto or "").strip()
    if texto in ("", "NA"):
        return 0.0
    return float(texto.replace(".", "").replace(",", "."))


def valor(linha: dict, coluna: str) -> float:
    """Valor de um indicador numa linha do ISP.

    Desde outubro de 2024 o feminicídio é crime autônomo (Lei 14.994/2024) e o ISP deixou de
    contá-lo em hom_doloso, passando a publicá-lo na coluna feminicidio. Antes disso a coluna
    vem zerada e os feminicídios estão dentro de hom_doloso. Somar as duas mantém a série de
    homicídio comparável ao longo do tempo. A letalidade violenta do ISP já inclui o feminicídio.
    O mesmo vale para a tentativa: desde outubro de 2024 a tentativa de feminicídio sai da
    tentativa de homicídio e vai para a coluna tentativa_feminicidio.
    """
    v = numero(linha[coluna])
    if coluna == "hom_doloso":
        v += numero(linha.get("feminicidio"))
    elif coluna == "tentat_hom":
        v += numero(linha.get("tentativa_feminicidio"))
    return v


def estimativas_municipais(anos, arquivo: str = "pop_estimativas.json") -> dict[str, dict[int, int]]:
    """População de cada município (código IBGE) em cada ano.

    Usa as estimativas anuais do IBGE (SIDRA 6579). Os anos sem estimativa (2022 e 2023,
    quando o IBGE publicou o Censo) são interpolados em linha reta entre os vizinhos que têm;
    depois da última estimativa repete-se a última; antes da primeira (município criado depois),
    fica None. O Censo 2022 não entra porque contou menos
    gente que as estimativas de antes e de depois, o que criaria um salto falso nas taxas.
    """
    por_codigo: dict[str, dict[int, int]] = defaultdict(dict)
    for p in json.loads((BRUTOS / arquivo).read_text())[1:]:
        if p["V"].isdigit():
            por_codigo[p["D1C"]][int(p["D3C"])] = int(p["V"])
    saida = {}
    for cod, serie in por_codigo.items():
        conhecidos = sorted(serie)
        valores = {}
        for ano in anos:
            if ano in serie:
                valores[ano] = serie[ano]
                continue
            antes = max((a for a in conhecidos if a < ano), default=None)
            depois = min((a for a in conhecidos if a > ano), default=None)
            if antes is None:
                # Município criado depois do ano: fica sem população (sem taxa)
                valores[ano] = None
            elif depois is None:
                valores[ano] = serie[antes]
            else:
                f = (ano - antes) / (depois - antes)
                valores[ano] = round(serie[antes] + f * (serie[depois] - serie[antes]))
        saida[cod] = valores
    return saida


def nomes_ibge() -> dict[str, str]:
    """Nome oficial de cada município do RJ, pelo código IBGE."""
    return {p["D1C"]: p["D1N"].removesuffix(" - RJ")
            for p in json.loads((BRUTOS / "pop_estimativas.json").read_text())[1:]}


def gasto_por_ano() -> dict[int, float]:
    """Despesa liquidada na função 06 em cada ano com DCA publicada.

    A DCA de um ano sai no ano seguinte (o prazo é 30 de abril); até lá a API devolve uma
    lista vazia, e o ano fica de fora.
    """
    gasto = {}
    for arquivo in sorted(BRUTOS.glob("dca_*.json")):
        ano = int(arquivo.stem.removeprefix("dca_"))
        itens = json.loads(arquivo.read_text()).get("items", [])
        valores = [
            i["valor"]
            for i in itens
            if i["conta"] == "06 - Segurança Pública" and i["coluna"] == "Despesas Liquidadas"
        ]
        assert len(valores) <= 1, f"mais de uma linha de segurança pública na DCA de {ano}"
        if ano >= PRIMEIRO_ANO and valores:
            gasto[ano] = valores[0]
    return gasto


def crimes_por_ano() -> tuple[dict[int, dict[str, float]], dict[int, int]]:
    texto = (BRUTOS / "BaseDPEvolucaoMensalCisp.csv").read_text(encoding="latin1")
    soma: dict[int, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    meses: dict[int, set[int]] = defaultdict(set)
    for linha in csv.DictReader(io.StringIO(texto), delimiter=";"):
        ano = int(linha["ano"])
        meses[ano].add(int(linha["mes"]))
        for coluna in INDICADORES:
            soma[ano][coluna] += valor(linha, coluna)
    return soma, {ano: len(m) for ano, m in meses.items()}


def sidra(nome: str) -> list[dict]:
    """Lê a resposta da API do SIDRA (a primeira linha é o cabeçalho)."""
    linhas = json.loads((BRUTOS / nome).read_text())
    return linhas[1:]


def populacao_por_ano(anos: list[int]) -> dict[int, int]:
    """População do estado: soma das estimativas municipais, a mesma base das taxas do site."""
    municipios = estimativas_municipais(anos).values()
    return {ano: sum(m[ano] for m in municipios) for ano in anos}


def ipca_numero_indice() -> tuple[dict[str, float], str]:
    """Número-índice do IPCA por mês (AAAAMM) e o último mês disponível."""
    indice = {l["D3C"]: float(l["V"]) for l in sidra("ipca_indice.json") if l["V"] not in ("...", "-")}
    return indice, max(indice)


def fatores_ipca(anos) -> tuple[dict[int, float], str]:
    """Fator que leva valores de cada ano a reais do último mês do IPCA: o índice desse mês
    dividido pela média do índice nos 12 meses do ano. Anos sem os 12 meses ficam de fora."""
    indice, mes_base = ipca_numero_indice()
    fator = {}
    for a in anos:
        meses = [f"{a}{m:02d}" for m in range(1, 13)]
        if all(m in indice for m in meses):
            fator[a] = indice[mes_base] / (sum(indice[m] for m in meses) / 12)
    return fator, mes_base


def main() -> None:
    gasto = gasto_por_ano()
    crimes, meses = crimes_por_ano()
    fatores, mes_base = fatores_ipca(gasto)
    # Anos com gasto publicado, os 12 meses de crimes e os 12 meses de IPCA
    anos = [a for a in sorted(gasto) if meses.get(a) == 12 and a in fatores]
    assert anos == list(range(PRIMEIRO_ANO, anos[-1] + 1)), f"falta algum ano na série: {anos}"
    populacao = populacao_por_ano(anos)

    linhas = []
    for ano in anos:
        fator = fatores[ano]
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
            # Ano com algum mês anterior ao início do indicador fica vazio
            completo = existe(coluna, f"{ano}-01")
            linha[coluna] = int(crimes[ano][coluna]) if completo else None
            linha[f"{coluna}_taxa"] = round(crimes[ano][coluna] / pop * 100_000, 2) if completo else None
        linhas.append(linha)

    saida = {
        "mes_base_ipca": mes_base,
        "indicadores": INDICADORES,
        "inicio": INICIO,
        "anos": linhas,
        "fontes": {
            "gasto": "SICONFI/Tesouro Nacional, DCA Anexo I-E, função 06, despesa liquidada, Governo do Estado do RJ",
            "crimes": "ISP-RJ, BaseDPEvolucaoMensalCisp.csv (soma das delegacias)",
            "populacao": "IBGE, estimativas da população por município (SIDRA 6579), somadas; 2022 e 2023 interpolados",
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
