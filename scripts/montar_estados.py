"""Gera site/dados/estados.json: os 27 estados e o Brasil, por ano, com dados do Sinesp VDE.

Rode depois de somar_sinesp.py. A população é a estimativa do IBGE para cada estado (SIDRA
6579), com 2022 e 2023 interpolados entre 2021 e 2024, como na população dos municípios.

Um ano só entra se os 27 estados tiverem os 12 meses de homicídio, nenhum deles com zero. Um
mês sem homicídio num estado inteiro é sinal de que o estado não enviou os dados (aconteceu com
Goiás e Roraima até 2017; o Espírito Santo não tem 2015). Se faltar algum mês de outro evento,
só aquele indicador fica em branco naquele estado e ano (e no total do Brasil).
"""

import json
from pathlib import Path

from gasto_estados import PARTES as PARTES_MSC
from montar_base import SIGLAS, fatores_ipca, sem_acento

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados" / "brutos"
SAIDA = RAIZ / "site" / "dados" / "estados.json"

MVI = ["Homicídio doloso", "Feminicídio", "Roubo seguido de morte (latrocínio)",
       "Lesão corporal seguida de morte", "Morte por intervenção de Agente do Estado"]
# Indicador do site: (nome, unidade, eventos do Sinesp somados)
INDICADORES = {
    "mvi": ("Mortes violentas intencionais", "vítimas", MVI),
    "homicidio": ("Homicídio doloso", "vítimas", ["Homicídio doloso", "Feminicídio"]),
    "morte_intervencao": ("Morte por intervenção de agente do Estado", "vítimas",
                          ["Morte por intervenção de Agente do Estado"]),
    "latrocinio": ("Latrocínio", "vítimas", ["Roubo seguido de morte (latrocínio)"]),
    "tentativa_homicidio": ("Tentativa de homicídio", "vítimas",
                            ["Tentativa de homicídio", "Tentativa de feminicídio"]),
    "estupro": ("Estupro (inclui estupro de vulnerável)", "vítimas", ["Estupro", "Estupro de vulnerável"]),
    "roubo_veiculo": ("Roubo de veículo", "ocorrências", ["Roubo de veículo"]),
    "furto_veiculo": ("Furto de veículo", "ocorrências", ["Furto de veículo"]),
    "roubo_carga": ("Roubo de carga", "ocorrências", ["Roubo de carga"]),
    "mortes_esclarecer": ("Mortes a esclarecer", "vítimas", ["Mortes a esclarecer (sem indício de crime)"]),
    "transito": ("Mortes no trânsito", "vítimas",
                 ["Morte no trânsito ou em decorrência dele (exceto homicídio doloso)"]),
    "desaparecidos": ("Pessoas desaparecidas", "vítimas", ["Pessoa Desaparecida"]),
    "armas": ("Armas de fogo apreendidas", "armas", ["Arma de Fogo Apreendida"]),
    "fuzis": ("Fuzis apreendidos", "fuzis", ["Arma de Fogo Apreendida | fuzil"]),
    "mandados": ("Mandados de prisão cumpridos", "mandados", ["Mandado de prisão cumprido"]),
}
# Indicadores em que um estado inteiro com zero no ano quer dizer que ele não informou (nenhum
# estado passa um ano sem uma morte por intervenção policial, um mandado cumprido ou um veículo
# roubado). Ficam nulos. Latrocínio, roubo de carga e fuzis podem mesmo ser zero num estado pequeno.
ZERO_E_FALTA = {"morte_intervencao", "tentativa_homicidio", "roubo_veiculo", "furto_veiculo",
                "mortes_esclarecer", "transito", "desaparecidos", "armas", "mandados"}

# Nos meses mais recentes, zero nesses indicadores também pode ser atraso do estado. O fim da série
# só com zeros vira "não informado" quando, pela média dos 12 meses anteriores, eram esperados pelo
# menos estes casos (com 10 esperados, a chance de dar zero de verdade é de 1 em 20 mil).
ESPERADOS_NO_ATRASO = 10

REGIOES = {"1": "Norte", "2": "Nordeste", "3": "Sudeste", "4": "Sul", "5": "Centro-Oeste"}


def populacao_uf(anos: list[int]) -> tuple[dict[str, dict[int, int]], dict[str, str]]:
    """População de cada estado por ano, e o nome de cada um."""
    linhas = json.loads((BRUTOS / "pop_uf.json").read_text())[1:]
    est: dict[str, dict[int, int]] = {}
    nomes = {}
    for l in linhas:
        if l["V"].isdigit():
            est.setdefault(SIGLAS[l["D1C"]], {})[int(l["D3C"])] = int(l["V"])
            nomes[SIGLAS[l["D1C"]]] = l["D1N"]
    saida = {}
    for uf, pop in est.items():
        saida[uf] = {}
        for ano in anos:
            if ano in pop:
                saida[uf][ano] = pop[ano]
            elif ano in (2022, 2023) and 2021 in pop and 2024 in pop:
                saida[uf][ano] = round(pop[2021] + (ano - 2021) / 3 * (pop[2024] - pop[2021]))
            else:
                saida[uf][ano] = pop[max(a for a in pop if a < ano)]
    return saida, nomes


def anos_completos(serie: dict) -> list[int]:
    """Anos em que os 27 estados têm os 12 meses de homicídio, todos acima de zero."""
    todos = sorted({int(a) for evs in serie.values() for anos in evs.values() for a in anos})
    bons = [a for a in todos
            if len(serie) == 27 and all(
                all(v is not None and v > 0 for v in serie[uf]["Homicídio doloso"].get(str(a), [None]))
                for uf in serie)]
    # Só a sequência sem buracos que termina no último ano bom
    seguidos = [bons[-1]]
    while seguidos[0] - 1 in bons:
        seguidos.insert(0, seguidos[0] - 1)
    return seguidos


def soma_ano(eventos: dict, nomes: list[str], ano: int) -> int | None:
    """Soma dos eventos no ano; None se faltar algum mês de algum deles."""
    meses = [eventos.get(ev, {}).get(str(ano)) for ev in nomes]
    if any(m is None or None in m for m in meses):
        return None
    return sum(sum(m) for m in meses)


MSC_TOLERANCIA = 0.10


def gasto_uf(anos: list[int]) -> tuple[dict[str, dict], str]:
    """Gasto de cada estado com segurança, em reais do último mês do IPCA: o total da função 06
    (DCA) e, dele, as aposentadorias e pensões (MSC). Ano sem dado ou sem os 12 meses de IPCA
    fica None. Vem de gasto_estados.py."""
    fator, mes_base = fatores_ipca(anos)
    dados = json.loads((RAIZ / "dados" / "gasto_uf.json").read_text())["ufs"]
    saida = {}
    for cod, por_ano in dados.items():
        total, inativos = [], []
        for a in anos:
            g = por_ano.get(str(a))
            ok = g is not None and a in fator
            total.append(round(g["dca"] * fator[a]) if ok else None)
            # A separação só vale se a MSC estiver completa: a soma dela a até 10% da DCA
            completa = ok and abs(sum(g[k] for k in PARTES_MSC) / g["dca"] - 1) <= MSC_TOLERANCIA
            inativos.append(round(g["inativos"] * fator[a]) if completa else None)
        saida[SIGLAS[cod]] = {"total": total, "inativos": inativos}
    return saida, mes_base


def main() -> None:
    base = json.loads((RAIZ / "dados" / "sinesp_uf.json").read_text())
    serie = base["serie"]
    anos = anos_completos(serie)
    pop, nomes = populacao_uf(anos)
    gasto, mes_base = gasto_uf(anos)
    ufs = []
    avisos: dict[str, list[int]] = {}
    for uf in sorted(serie, key=lambda u: sem_acento(nomes[u])):
        valores = {k: [soma_ano(serie[uf], evs, a) for a in anos] for k, (_, _, evs) in INDICADORES.items()}
        for k in ZERO_E_FALTA:
            valores[k] = [None if v == 0 else v for v in valores[k]]
        sem_intervencao = [a for a, v, h in zip(anos, valores["morte_intervencao"], valores["homicidio"])
                           if v is None and h is not None]
        # As mortes violentas desses anos somam zero mortes por intervenção: ficam abaixo do real
        if sem_intervencao:
            avisos[uf] = sem_intervencao
        cod = next(c for c, s in SIGLAS.items() if s == uf)
        ufs.append({"sigla": uf, "nome": nomes[uf], "regiao": REGIOES[cod[0]],
                    "populacao": [pop[uf][a] for a in anos],
                    "valores": valores, "gasto": gasto[uf]})
    brasil = {"sigla": "BR", "nome": "Brasil", "regiao": "Brasil",
              "populacao": [sum(u["populacao"][i] for u in ufs) for i in range(len(anos))],
              "valores": {k: [None if any(u["valores"][k][i] is None for u in ufs) else sum(u["valores"][k][i] for u in ufs)
                              for i in range(len(anos))] for k in INDICADORES}}
    SAIDA.write_text(json.dumps({
        "anos": anos,
        "indicadores": {k: {"nome": v[0], "unidade": v[1]} for k, v in INDICADORES.items()},
        "ufs": ufs, "brasil": brasil, "mes_base_ipca": mes_base,
        # Estados e anos sem as mortes por intervenção informadas (as mortes violentas ficam abaixo do real)
        "sem_intervencao": avisos,
        "fontes": {"crimes": base["fonte"], "populacao": "IBGE, estimativas da população (SIDRA 6579); 2022 e 2023 interpolados",
                   "gasto": json.loads((RAIZ / "dados" / "gasto_uf.json").read_text())["fonte"],
                   "inflacao": "IBGE, IPCA número-índice (SIDRA 1737), média do ano trazida ao último mês"},
    }, ensure_ascii=False, separators=(",", ":")))
    print(f"estados.json: {len(ufs)} estados, {anos[0]} a {anos[-1]}, {SAIDA.stat().st_size // 1024} KB")
    mensal(serie, anos[0])


def meses_em_atraso(serie: list) -> int:
    """Quantos meses do fim da série estão zerados porque o estado ainda não os informou."""
    n = 0
    while n < len(serie) and serie[-1 - n] == 0:
        n += 1
    antes = [v for v in serie[:len(serie) - n] if v is not None][-12:]
    return n if n and len(antes) == 12 and sum(antes) / 12 * n >= ESPERADOS_NO_ATRASO else 0


def mensal(serie: dict, primeiro: int) -> None:
    """Série mensal de cada indicador, por estado e no Brasil, desde janeiro do primeiro ano da
    comparação. Mês sem dado de algum evento fica null; o Brasil só tem o mês em que os 27
    estados informaram."""
    ultimo = max(int(a) for evs in serie.values() for anos in evs.values() for a in anos)
    meses = [f"{a}-{m:02d}" for a in range(primeiro, ultimo + 1) for m in range(1, 13)]

    def valor(uf: str, evs: list[str], mes: str):
        vs = [(serie[uf].get(ev, {}).get(mes[:4]) or [None] * 12)[int(mes[5:]) - 1] for ev in evs]
        return None if None in vs else sum(vs)

    ufs = {uf: {k: [valor(uf, evs, m) for m in meses] for k, (_, _, evs) in INDICADORES.items()} for uf in serie}
    # Ano em que o estado só tem zeros num indicador de ZERO_E_FALTA: os meses ficam nulos
    for d in ufs.values():
        for k in ZERO_E_FALTA:
            for a in {m[:4] for m in meses}:
                idx = [i for i, m in enumerate(meses) if m.startswith(a) and d[k][i] is not None]
                if idx and all(d[k][i] == 0 for i in idx):
                    for i in idx:
                        d[k][i] = None
    brasil = {k: [None if any(ufs[uf][k][i] is None for uf in ufs) else sum(ufs[uf][k][i] for uf in ufs)
                  for i in range(len(meses))] for k in INDICADORES}
    # Corta os meses do fim em que nenhum estado informou nada
    while meses and all(ufs[uf]["homicidio"][-1] is None for uf in ufs):
        meses.pop()
        for d in [brasil, *ufs.values()]:
            for k in d:
                d[k].pop()
    # Meses recentes que o estado ainda não informou: ficam nulos nele e no total do Brasil. As mortes
    # violentas do estado param junto com as mortes por intervenção; as do Brasil não, porque falta
    # só uma parte de um estado
    for uf, d in ufs.items():
        for k in ZERO_E_FALTA:
            n = meses_em_atraso(d[k])
            for i in range(len(meses) - n, len(meses)):
                d[k][i] = brasil[k][i] = None
                if k == "morte_intervencao":
                    d["mvi"][i] = None
            if n:
                print(f"{uf} ainda não informou {INDICADORES[k][0]}: {', '.join(meses[len(meses) - n:])}")
    destino = SAIDA.with_name("estados_mensal.json")
    destino.write_text(json.dumps({"meses": meses, "brasil": brasil, "ufs": ufs}, ensure_ascii=False, separators=(",", ":")))
    completos = [m for i, m in enumerate(meses) if brasil["mvi"][i] is not None]
    print(f"{destino.name}: {meses[0]} a {meses[-1]}, Brasil completo até {completos[-1]}, {destino.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
