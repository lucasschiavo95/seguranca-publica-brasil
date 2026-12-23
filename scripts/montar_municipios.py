"""Monta os dados por município de todo o país, a partir do Sinesp e do IBGE.

O Sinesp VDE traz alguns eventos por município (homicídio, feminicídio, latrocínio, lesão
corporal seguida de morte, tentativa de homicídio, mortes no trânsito, mortes a esclarecer e
mandados de prisão cumpridos). Os outros, como estupro, roubos e mortes por intervenção de
agentes do Estado, vêm só com o total do estado e não entram aqui.

Entradas:
- dados/sinesp_mun.json e dados/sinesp_uf.json (scripts/somar_sinesp.py)
- dados/brutos/pop_municipios_br.json: estimativas do IBGE por município (SIDRA 6579)

Saídas, em site/dados/municipios/:
- <UF>.json: todos os municípios do estado, por ano e indicador, com a população
- grandes.json: os municípios com 100 mil habitantes ou mais, de todo o país

Regras:
- Os anos são os da comparação entre estados (os 27 informaram todos os meses de homicídio).
- Um ano só entra se o estado informou os 12 meses dos eventos do indicador.
- Se mais de 5% do total do estado num ano está como "município não informado" (e são mais de
  5 casos), os municípios daquele estado ficam sem o dado do indicador naquele ano: a parte sem
  município é grande demais para as taxas serem confiáveis. Fica nulo, não zero. Com até 5
  casos sem município, o dado fica: nenhum município pode estar subestimado em mais do que isso.
- Em tentativas de homicídio, trânsito, mortes a esclarecer e mandados, um estado com zero no ano
  inteiro não informou: os municípios ficam sem o dado.

    cd scripts && python3 montar_municipios.py
"""

import json
import re
from pathlib import Path

from montar_base import BRUTOS, estimativas_municipais, sem_acento
from montar_estados import anos_completos, lacunas, meses_da_serie

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "site" / "dados" / "municipios"
NAO_INFORMADO = "NÃO INFORMADO"
NOMES = RAIZ / "dados" / "nomes_municipios.json"
LIMITE_NAO_INFORMADO = 0.05
TOLERANCIA_NAO_INFORMADO = 5  # casos sem município aceitos mesmo acima de 5% (indicadores raros)
MINIMO_GRANDES = 100_000
# Estado inteiro com zero no ano: não informou (como em montar_estados.ZERO_E_FALTA)
ZERO_E_FALTA = {"tentativa_homicidio", "transito", "mortes_esclarecer", "mandados"}

MORTES = ["Homicídio doloso", "Feminicídio", "Roubo seguido de morte (latrocínio)", "Lesão corporal seguida de morte"]
# Indicador: (nome, unidade, eventos do Sinesp somados)
INDICADORES = {
    "mortes_violentas": ("Mortes violentas (sem as causadas por policiais)", "vítimas", MORTES),
    "homicidio": ("Homicídio doloso", "vítimas", ["Homicídio doloso", "Feminicídio"]),
    "latrocinio": ("Latrocínio", "vítimas", ["Roubo seguido de morte (latrocínio)"]),
    "tentativa_homicidio": ("Tentativa de homicídio", "vítimas",
                            ["Tentativa de homicídio", "Tentativa de feminicídio"]),
    "transito": ("Mortes no trânsito", "vítimas", ["Morte no trânsito ou em decorrência dele (exceto homicídio doloso)"]),
    "mortes_esclarecer": ("Mortes a esclarecer", "vítimas", ["Mortes a esclarecer (sem indício de crime)"]),
    "mandados": ("Mandados de prisão cumpridos", "mandados", ["Mandado de prisão cumprido"]),
}
# Nomes que o Sinesp escreve diferente do IBGE: (UF, nome no Sinesp) -> nome no IBGE
GRAFIAS = {
    ("MG", "BARÃO DE MONTE ALTO"): "Barão do Monte Alto",
    ("MT", "SANTO ANTÔNIO DO LEVERGER"): "Santo Antônio de Leverger",
    ("RN", "ARÊS"): "Arez",
    ("RN", "AÇU"): "Assú",
    ("RR", "SÃO LUIZ"): "São Luiz do Anauá",
    ("SE", "GRACHO CARDOSO"): "Graccho Cardoso",
}


def chave(nome: str) -> str:
    return re.sub(r"[^a-z0-9]", "", sem_acento(nome))


def municipios_ibge() -> dict[tuple[str, str], tuple[str, str]]:
    """(UF, chave do nome) -> (código IBGE, nome oficial de hoje).

    Quando um município muda de nome, o Sinesp pode levar anos para trocar o dele. Por isso os
    nomes que o IBGE já usou ficam guardados, com o código, em dados/nomes_municipios.json.
    """
    hoje = {}
    for p in json.loads((BRUTOS / "pop_municipios_br.json").read_text())[1:]:
        nome, uf = p["D1N"].rsplit(" - ", 1)
        hoje[(uf, chave(nome))] = (p["D1C"], nome)
    nome_de = {cod: nome for cod, nome in hoje.values()}
    guardados = json.loads(NOMES.read_text()) if NOMES.exists() else {}
    for (uf, k), (cod, _) in hoje.items():
        guardados.setdefault(uf, {})[k] = cod
    NOMES.write_text(json.dumps(guardados, ensure_ascii=False, indent=0, sort_keys=True) + "\n")
    antigos = {(uf, k): (cod, nome_de[cod]) for uf, ks in guardados.items() for k, cod in ks.items() if cod in nome_de}
    return antigos | hoje


def main() -> None:
    mun = json.loads((RAIZ / "dados" / "sinesp_mun.json").read_text())
    est = json.loads((RAIZ / "dados" / "sinesp_uf.json").read_text())["serie"]
    ibge = municipios_ibge()

    # Anos completos: o estado informou os 12 meses de todos os eventos do indicador
    def completo(uf: str, k: str, ano: int) -> bool:
        return not com_falta(uf, k, ano) and all(
            all(v is not None for v in est[uf].get(ev, {}).get(str(ano), [None])) for ev in INDICADORES[k][2])

    # Os mesmos anos da comparação entre estados: os 27 informaram todos os meses de homicídio
    anos = [a for a in anos_completos(est) if a in mun["anos"]]
    pop = estimativas_municipais(anos, "pop_municipios_br.json")
    # Anos em que o estado tem meses não informados ou incompletos: os municípios também ficam em branco
    meses = meses_da_serie(est, anos[0])
    zerados, incompletos = lacunas(est, meses)

    def com_falta(uf: str, k: str, ano: int) -> bool:
        return any(m.startswith(str(ano)) for m in [*zerados.get(uf, {}).get(k, {}), *incompletos.get(uf, {})])
    soma = lambda evs, d, i: sum((d.get(ev) or [None] * len(mun["anos"]))[i] or 0 for ev in evs)

    SAIDA.mkdir(parents=True, exist_ok=True)
    grandes, sem_par, nulos, indice = [], [], 0, []
    for uf, municipios in sorted(mun["serie"].items()):
        lista, nao_inf = [], None
        total_uf = {k: [0] * len(anos) for k in INDICADORES}
        for nome_sinesp, dados in municipios.items():
            nome_ibge = GRAFIAS.get((uf, nome_sinesp), nome_sinesp)
            par = ibge.get((uf, chave(nome_ibge)))
            if nome_sinesp == NAO_INFORMADO:
                par = None
            elif par is None:
                sem_par.append(f"{uf} {nome_sinesp}")
                continue
            valores = {}
            for k, (_, _, evs) in INDICADORES.items():
                vs = []
                for j, a in enumerate(anos):
                    i = mun["anos"].index(a)
                    v = soma(evs, dados, i)
                    total_uf[k][j] += v
                    vs.append(v)
                valores[k] = vs
            if par:
                cod, nome = par
                # Se o Sinesp trocou o nome no meio da série, as duas partes são do mesmo município
                repetido = next((m for m in lista if m["cod"] == cod), None)
                if repetido:
                    for k, vs in valores.items():
                        repetido["valores"][k] = [x + y for x, y in zip(repetido["valores"][k], vs)]
                    continue
                lista.append({"nome": nome, "cod": cod, "populacao": [pop[cod][a] for a in anos], "valores": valores})
            else:
                nao_inf = valores

        # Anos sem os 12 meses, ou com muito "não informado", ficam nulos em todos os municípios
        for k in INDICADORES:
            for j, a in enumerate(anos):
                sem_mun = nao_inf[k][j] if nao_inf else 0
                parte = sem_mun / total_uf[k][j] if total_uf[k][j] else 0
                if (not completo(uf, k, a) or (parte > LIMITE_NAO_INFORMADO and sem_mun > TOLERANCIA_NAO_INFORMADO)
                        or (k in ZERO_E_FALTA and total_uf[k][j] == 0)):
                    nulos += 1
                    for m in lista:
                        m["valores"][k][j] = None
        # Município do IBGE que não aparece no Sinesp (criado há pouco): entra sem dado
        ja = {m["cod"] for m in lista}
        for (uf_i, _), (cod, nome) in ibge.items():
            if uf_i == uf and cod not in ja:
                ja.add(cod)
                lista.append({"nome": nome, "cod": cod, "populacao": [pop[cod][a] for a in anos],
                              "valores": {k: [None] * len(anos) for k in INDICADORES}})
        lista.sort(key=lambda m: sem_acento(m["nome"]))
        pop_uf = [sum(m["populacao"][j] or 0 for m in lista) for j in range(len(anos))]
        estado = {"populacao": pop_uf,
                  "valores": {k: [total_uf[k][j] if completo(uf, k, a) and not (k in ZERO_E_FALTA and total_uf[k][j] == 0)
                                  else None for j, a in enumerate(anos)]
                              for k in INDICADORES}}
        saida = {"uf": uf, "anos": anos, "indicadores": {k: {"nome": n, "unidade": u}
                                                          for k, (n, u, _) in INDICADORES.items()},
                 "estado": estado, "municipios": lista}
        (SAIDA / f"{uf}.json").write_text(json.dumps(saida, ensure_ascii=False, separators=(",", ":")))
        grandes += [{"uf": uf, **m} for m in lista if m["populacao"][-1] >= MINIMO_GRANDES]
        indice += [[m["nome"], uf, m["cod"], m["populacao"][-1] or 0] for m in lista]

    assert not sem_par, f"municípios do Sinesp sem par no IBGE: {sem_par}"
    # Índice para a busca de qualquer município do país: [nome, UF, código do IBGE, população]
    indice.sort(key=lambda m: (sem_acento(m[0]), m[1]))
    (SAIDA / "indice.json").write_text(json.dumps(indice, ensure_ascii=False, separators=(",", ":")))
    grandes.sort(key=lambda m: (sem_acento(m["nome"]), m["uf"]))
    (SAIDA / "grandes.json").write_text(json.dumps(
        {"anos": anos, "minimo": MINIMO_GRANDES, "indicadores": {k: {"nome": n, "unidade": u}
                                                                for k, (n, u, _) in INDICADORES.items()},
         "municipios": grandes}, ensure_ascii=False, separators=(",", ":")))
    tamanho = sum(f.stat().st_size for f in SAIDA.glob("*.json")) // 1024
    print(f"municipios/: {sum(len(json.loads(f.read_text())['municipios']) for f in SAIDA.glob('??.json'))} municípios, "
          f"{len(grandes)} com {MINIMO_GRANDES:,} habitantes".replace(",", ".") + f" ou mais, anos {anos[0]} a {anos[-1]}, "
          f"{nulos} estado-ano-indicador sem dado, {tamanho} KB")


if __name__ == "__main__":
    main()
