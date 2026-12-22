"""Gera site/dados/estados.json: os 27 estados e o Brasil, por ano, com dados do Sinesp VDE.

Rode depois de somar_sinesp.py. A população é a estimativa do IBGE para cada estado (SIDRA
6579), com 2022 e 2023 interpolados entre 2021 e 2024, como na população dos municípios.

Um ano só entra se os 27 estados tiverem os 12 meses de homicídio, nenhum deles com zero. Um
mês sem homicídio num estado inteiro é sinal de que o estado não enviou os dados (aconteceu com
Goiás e Roraima até 2017; o Espírito Santo não tem 2015). Se faltar algum mês de outro evento,
só aquele indicador fica em branco naquele estado e ano (e no total do Brasil).

O Sinesp também mostra como zero o mês que um estado deixou de informar, e às vezes traz só parte
dos registros de um estado. lacunas() acha os dois casos: ver a explicação lá.
"""

import json
from pathlib import Path
from statistics import mean, median

from gasto_estados import PARTES as PARTES_MSC
from montar_base import SIGLAS, fatores_ipca, sem_acento

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados" / "brutos"
SAIDA = RAIZ / "site" / "dados" / "estados.json"

INTERVENCAO = "Morte por intervenção de Agente do Estado"
MVI = ["Homicídio doloso", "Feminicídio", "Roubo seguido de morte (latrocínio)",
       "Lesão corporal seguida de morte", INTERVENCAO]
# Indicador do site: (nome, unidade, eventos do Sinesp somados)
INDICADORES = {
    "mvi": ("Mortes violentas intencionais", "vítimas", MVI),
    # Soma os outros eventos, em vez de subtrair do total: vale também para o estado que não
    # informou as mortes por intervenção
    "mvi_sem_intervencao": ("Mortes violentas (sem as causadas por agentes do Estado)", "vítimas",
                            [ev for ev in MVI if ev != INTERVENCAO]),
    "morte_intervencao": ("Morte por intervenção de agente do Estado", "vítimas", [INTERVENCAO]),
    "homicidio": ("Homicídio doloso", "vítimas", ["Homicídio doloso", "Feminicídio"]),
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

# Zeros seguidos nesses indicadores também podem ser meses que o estado não informou. Viram "não
# informado" quando, pela média dos meses vizinhos, eram esperados neles pelo menos estes casos (com
# 10 esperados, a chance de dar zero de verdade é de 1 em 20 mil).
ESPERADOS_NA_FALTA = 10

# Registro parcial de um indicador: por 3 meses seguidos ou mais ele fica, em média, abaixo de 20% do
# normal (o menor nível entre antes e depois), volta a subir, e faltam pelo menos 30 casos. Uma queda
# de mais de 2 anos é outro jeito de classificar, e não falha de envio.
LIMITE_PARCIAL, FALTA_PARCIAL, MESES_PARCIAL = 0.20, 30, 24

# Registro incompleto do estado inteiro: por 3 meses seguidos ou mais, a mediana destes indicadores
# fica abaixo de 65% do normal (a mediana dos 37 meses em volta). Crimes diferentes não caem quase
# pela metade juntos por meses; na pandemia, nenhum estado passou de 2 meses assim.
INDICADORES_VOLUME = ["homicidio", "tentativa_homicidio", "estupro", "roubo_veiculo", "furto_veiculo",
                      "transito", "armas", "mandados", "desaparecidos"]
LIMITE_INCOMPLETO, MESES_INCOMPLETO = 0.65, 3
# O total do Brasil continua valendo se o que falta de um estado é uma parte pequena dele
FALTA_ACEITA_NO_BRASIL = 0.02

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


def seguidos(marcas: list[bool]) -> list[tuple[int, int]]:
    """Trechos (início, fim exclusivo) de True seguidos."""
    trechos, i = [], 0
    while i < len(marcas):
        j = i
        while j < len(marcas) and marcas[j]:
            j += 1
        if j > i:
            trechos.append((i, j))
        i = j + 1
    return trechos


def valores_mensais(eventos: dict, nomes: list[str], meses: list[str]) -> list:
    """Soma dos eventos em cada mês; None no mês em que falta algum."""
    saida = []
    for m in meses:
        vs = [(eventos.get(ev, {}).get(m[:4]) or [None] * 12)[int(m[5:]) - 1] for ev in nomes]
        saida.append(None if None in vs else sum(vs))
    return saida


def trechos_parciais(s: list) -> list[tuple[int, int, float]]:
    """Trechos em que a série cai para uma pequena parte do normal e depois volta: (início, fim, normal)."""
    achados, i = [], 0
    while i < len(s):
        fim = None
        for j in range(min(len(s) - 1, i + MESES_PARCIAL), i + 2, -1):
            lados = [[v for v in s[max(0, i - 12):i] if v is not None], [v for v in s[j:j + 12] if v is not None]]
            if None in s[i:j] or min(map(len, lados)) < 3:
                continue
            normal = min(map(mean, lados))
            if (all(v < 0.5 * normal for v in s[i:j]) and mean(s[i:j]) < LIMITE_PARCIAL * normal
                    and sum(normal - v for v in s[i:j]) >= FALTA_PARCIAL):
                fim = j
                achados.append((i, j, normal))
                break
        i = fim or i + 1
    return achados


def lacunas(serie: dict, meses: list[str]) -> tuple[dict, dict]:
    """O que o Sinesp traz incompleto. Devolve:
    - zerados[uf][indicador] = {mês: casos que faltam}: meses que o estado não informou, ou de que
      informou só uma pequena parte;
    - incompletos[uf] = {mês: parte do normal}: meses em que o estado inteiro tem registros a menos."""
    zerados: dict[str, dict] = {}
    incompletos: dict[str, dict] = {}
    for uf, eventos in serie.items():
        for k in sorted(ZERO_E_FALTA):
            # O evento principal: a tentativa de homicídio tem uma coluna à parte que segue sendo informada
            s = valores_mensais(eventos, INDICADORES[k][2][:1], meses)
            for i, j in seguidos([v == 0 for v in s]):
                lados = [[v for v in s[max(0, i - 12):i] if v is not None], [v for v in s[j:j + 12] if v is not None]]
                medias = [mean(l) for l in lados if len(l) >= 6]
                if medias and min(medias) * (j - i) >= ESPERADOS_NA_FALTA:
                    zerados.setdefault(uf, {}).setdefault(k, {}).update({m: min(medias) for m in meses[i:j]})
            for i, j, normal in trechos_parciais(s):
                for m, v in zip(meses[i:j], s[i:j]):
                    zerados.setdefault(uf, {}).setdefault(k, {}).setdefault(m, normal - v)
        razoes = []
        volumes = [valores_mensais(eventos, INDICADORES[k][2], meses) for k in INDICADORES_VOLUME]
        for i in range(len(meses)):
            r = []
            for s in volumes:
                perto = [v for v in s[max(0, i - 18):i + 19] if v is not None]
                if s[i] is not None and len(perto) >= 18 and median(perto) >= 8:
                    r.append(s[i] / median(perto))
            razoes.append(median(r) if len(r) >= 5 else None)
        for i, j in seguidos([r is not None and r < LIMITE_INCOMPLETO for r in razoes]):
            if j - i >= MESES_INCOMPLETO:
                incompletos.setdefault(uf, {}).update({m: round(r, 2) for m, r in zip(meses[i:j], razoes[i:j])})
    return zerados, incompletos


def meses_da_serie(serie: dict, primeiro: int) -> list[str]:
    """Os meses desde janeiro do primeiro ano até o último em que algum estado informou homicídio."""
    ultimo = max(int(a) for evs in serie.values() for anos in evs.values() for a in anos)
    meses = [f"{a}-{m:02d}" for a in range(primeiro, ultimo + 1) for m in range(1, 13)]
    while meses and all((evs["Homicídio doloso"].get(meses[-1][:4]) or [None] * 12)[int(meses[-1][5:]) - 1] is None
                        for evs in serie.values()):
        meses.pop()
    return meses


MSC_TOLERANCIA = 0.10
LIMITE_CAUTELA = 0.15
# Os estados publicam as contas do ano aos poucos, até 30 de abril do ano seguinte: o ano só entra
# na comparação do gasto quando pelo menos estes já publicaram
MINIMO_ESTADOS_GASTO = 25


def gasto_uf(anos: list[int]) -> tuple[dict[str, dict], str]:
    """Gasto de cada estado com segurança, em reais do último mês do IPCA: o total da função 06
    (DCA) e, dele, as aposentadorias e pensões (MSC); e o mesmo para a função 14 (cidadania), em
    que muitos estados pagam os presídios, e a custódia lançada em outras funções. Ano sem dado, sem os 12 meses de IPCA
    ou com poucos estados fica None. Vem de gasto_estados.py."""
    fator, mes_base = fatores_ipca(anos)
    dados = json.loads((RAIZ / "dados" / "gasto_uf.json").read_text())["ufs"]
    publicados = {a for a in anos if sum(str(a) in v for v in dados.values()) >= MINIMO_ESTADOS_GASTO}
    saida = {}
    for cod, por_ano in dados.items():
        total, inativos, cidadania, inativos14, custodia = [], [], [], [], []
        for a in anos:
            g = por_ano.get(str(a))
            ok = g is not None and a in fator and a in publicados
            total.append(round(g["dca"] * fator[a]) if ok else None)
            # A separação só vale se a MSC estiver completa: a soma dela a até 10% da DCA
            completa = ok and abs(sum(g[k] for k in PARTES_MSC) / g["dca"] - 1) <= MSC_TOLERANCIA
            inativos.append(round(g["inativos"] * fator[a]) if completa else None)
            cidadania.append(round(g["dca14"] * fator[a]) if ok else None)
            # Na função 14, que é pequena, a sobra é medida contra o gasto das duas funções
            completa14 = ok and abs(g["soma14"] - g["dca14"]) <= MSC_TOLERANCIA * (g["dca"] + g["dca14"])
            inativos14.append(round(g["inativos14"] * fator[a]) if completa14 else None)
            custodia.append(round(g["custodia_outras"] * fator[a]) if completa else None)
        saida[SIGLAS[cod]] = {"total": total, "inativos": inativos, "cidadania": cidadania, "inativos_cidadania": inativos14, "custodia_outras": custodia}
    return saida, mes_base


def cautelas(ufs: list[dict], anos: list[int]) -> dict:
    """Números de um estado longe dos do Anuário do Fórum: {indicador: {uf: {ano: diferença}}}.
    Longe: mais de 15% e de 10 casos. A tentativa de homicídio fica de fora, porque o Anuário
    não soma as tentativas que o Sinesp publica à parte."""
    anuario = json.loads((RAIZ / "dados" / "comparacao.json").read_text())["anuario"]
    saida: dict = {}
    for u in ufs:
        for k, por_ano in anuario.get(u["sigla"], {}).items():
            if k == "tentativa_homicidio" or k not in u["valores"]:
                continue
            for a, fonte in por_ano.items():
                v = u["valores"][k][anos.index(int(a))] if int(a) in anos else None
                if v is not None and fonte and abs(v / fonte - 1) > LIMITE_CAUTELA and abs(v - fonte) > 10:
                    saida.setdefault(k, {}).setdefault(u["sigla"], {})[a] = round(v / fonte - 1, 3)
    return saida


def total_brasil(valores: list, faltam: float) -> int | None:
    """Soma dos estados; None se um estado não informou o ano, ou se faltam casos demais."""
    if None in valores:
        return None
    total = sum(valores)
    return total if faltam <= FALTA_ACEITA_NO_BRASIL * total else None


def main() -> None:
    base = json.loads((RAIZ / "dados" / "sinesp_uf.json").read_text())
    serie = base["serie"]
    anos = anos_completos(serie)
    pop, nomes = populacao_uf(anos)
    gasto, mes_base = gasto_uf(anos)
    meses = meses_da_serie(serie, anos[0])
    zerados, incompletos = lacunas(serie, meses)
    faltam = {k: [0.0] * len(anos) for k in INDICADORES}  # casos que faltam no país, estimados
    ufs = []
    brutos: list[dict] = []
    avisos: dict[str, list[int]] = {}
    for uf in sorted(serie, key=lambda u: sem_acento(nomes[u])):
        valores = {k: [soma_ano(serie[uf], evs, a) for a in anos] for k, (_, _, evs) in INDICADORES.items()}
        for k in ZERO_E_FALTA:
            valores[k] = [None if v == 0 else v for v in valores[k]]
        brutos.append({k: list(v) for k, v in valores.items()})
        # Ano com meses não informados ou incompletos: fica em branco no estado
        for j, a in enumerate(anos):
            for k in INDICADORES:
                if valores[k][j] is None:
                    continue
                buracos = {m: e for m, e in zerados.get(uf, {}).get(k, {}).items() if m.startswith(str(a))}
                parciais = {m: r for m, r in incompletos.get(uf, {}).items() if m.startswith(str(a))}
                if buracos or parciais:
                    normal = valores[k][j] / (12 - sum(1 - r for r in parciais.values()))
                    faltam[k][j] += sum(buracos.values()) + normal * sum(1 - r for r in parciais.values())
                    valores[k][j] = None
        sem_intervencao = [a for a, v, h in zip(anos, valores["morte_intervencao"], valores["homicidio"])
                           if v is None and h is not None]
        # As mortes violentas desses anos somam zero mortes por intervenção: não dá para comparar
        if sem_intervencao:
            avisos[uf] = sem_intervencao
            valores["mvi"] = [None if a in sem_intervencao else v for a, v in zip(anos, valores["mvi"])]
        cod = next(c for c, s in SIGLAS.items() if s == uf)
        ufs.append({"sigla": uf, "nome": nomes[uf], "regiao": REGIOES[cod[0]],
                    "populacao": [pop[uf][a] for a in anos],
                    "valores": valores, "gasto": gasto[uf]})
    brasil = {"sigla": "BR", "nome": "Brasil", "regiao": "Brasil",
              "populacao": [sum(u["populacao"][i] for u in ufs) for i in range(len(anos))],
              # Soma tudo o que os estados informaram, se o que falta é pouco
              "valores": {k: [total_brasil([b[k][i] for b in brutos], faltam[k][i]) for i in range(len(anos))]
                          for k in INDICADORES}}
    por_ano = {uf: {str(a): [m for m in ms if m.startswith(str(a))] for a in anos if any(m.startswith(str(a)) for m in ms)}
               for uf, ms in incompletos.items()}
    SAIDA.write_text(json.dumps({
        "anos": anos,
        "indicadores": {k: {"nome": v[0], "unidade": v[1]} for k, v in INDICADORES.items()},
        "ufs": ufs, "brasil": brasil, "mes_base_ipca": mes_base,
        # Estados e anos sem as mortes por intervenção informadas (as mortes violentas ficam em branco)
        "sem_intervencao": avisos,
        # Estados e anos em branco porque o Sinesp tem só parte dos registros, com os meses
        "incompletos": {uf: v for uf, v in por_ano.items() if v},
        # Números longe dos do Anuário do Fórum, para ler com cuidado
        "cautela": cautelas(ufs, anos),
        "fontes": {"crimes": base["fonte"], "populacao": "IBGE, estimativas da população (SIDRA 6579); 2022 e 2023 interpolados",
                   "gasto": json.loads((RAIZ / "dados" / "gasto_uf.json").read_text())["fonte"],
                   "inflacao": "IBGE, IPCA número-índice (SIDRA 1737), média do ano trazida ao último mês"},
    }, ensure_ascii=False, separators=(",", ":")))
    print(f"estados.json: {len(ufs)} estados, {anos[0]} a {anos[-1]}, {SAIDA.stat().st_size // 1024} KB")
    for uf, ks in zerados.items():
        for k, ms in ks.items():
            trechos = seguidos([m in ms for m in meses])
            print(f"{uf} não informou, ou só em parte, {INDICADORES[k][0]}: {', '.join(meses[i] if j - i == 1 else f'{meses[i]} a {meses[j - 1]}' for i, j in trechos)}")
    for uf, ms in incompletos.items():
        print(f"{uf} com registros incompletos: {', '.join(f'{m} ({r:.0%} do normal)' for m, r in ms.items())}")
    mensal(serie, meses, zerados, incompletos)


def mensal(serie: dict, meses: list[str], zerados: dict, incompletos: dict) -> None:
    """Série mensal de cada indicador, por estado e no Brasil. Mês que o estado não informou fica null. O Brasil soma o que os estados informaram,
    menos no fim da série: ali o mês só entra quando nenhum estado está atrasado."""
    ufs = {uf: {k: valores_mensais(serie[uf], evs, meses) for k, (_, _, evs) in INDICADORES.items()} for uf in serie}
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
    # Sem as mortes por intervenção no ano inteiro, as mortes violentas do estado não se comparam
    for d in ufs.values():
        for a in {m[:4] for m in meses}:
            idx = [i for i, m in enumerate(meses) if m.startswith(a)]
            if len(idx) == 12 and all(d["morte_intervencao"][i] is None for i in idx):
                for i in idx:
                    d["mvi"][i] = None
    # Meses não informados: nulos no estado. No fim da série, as mortes violentas do estado param junto
    # com as mortes por intervenção; as do Brasil não, porque falta só uma parte de um estado
    for uf, ks in zerados.items():
        for k, ms in ks.items():
            for i, m in enumerate(meses):
                if m not in ms:
                    continue
                ufs[uf][k][i] = None
                if all(x in ms for x in meses[i:]):  # atraso no fim da série
                    brasil[k][i] = None
                    if k == "morte_intervencao":
                        ufs[uf]["mvi"][i] = None
    destino = SAIDA.with_name("estados_mensal.json")
    destino.write_text(json.dumps({
        "meses": meses, "brasil": brasil, "ufs": ufs,
        # Meses em que o Sinesp tem só parte dos registros do estado: o site não compara com eles
        "incompletos": {uf: list(ms) for uf, ms in incompletos.items()},
    }, ensure_ascii=False, separators=(",", ":")))
    completos = [m for i, m in enumerate(meses) if brasil["mvi"][i] is not None]
    print(f"{destino.name}: {meses[0]} a {meses[-1]}, Brasil completo até {completos[-1]}, {destino.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
