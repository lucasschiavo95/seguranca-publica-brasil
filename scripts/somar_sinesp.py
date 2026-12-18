"""Soma as planilhas do Sinesp VDE por estado, evento e mês.

O Sinesp VDE (Validador de Dados Estatísticos, Ministério da Justiça) reúne os números que as
secretarias de segurança dos 27 estados enviam em definições comuns. Cada planilha anual tem
cerca de 25 MB e uma linha por município, evento e mês. Este script guarda só os totais por
estado em dados/sinesp_uf.json e, para os eventos que o Sinesp traz por município, os totais
anuais de cada município em dados/sinesp_mun.json. Os dois ficam no repositório: assim a
atualização semanal baixa só o ano corrente e o anterior (scripts/baixar.sh) e mantém os anos
antigos já somados.

Entram só as linhas de abrangência "Estadual", isto é, o que a secretaria do estado informou.
Ficam de fora as da Polícia Federal e da Polícia Rodoviária Federal, que alguns eventos trazem
à parte.

    cd scripts && python3 somar_sinesp.py
"""

import json
import sys
import zipfile
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import openpyxl

RAIZ = Path(__file__).resolve().parent.parent
PASTA = RAIZ / "dados" / "brutos" / "sinesp"
SAIDA = RAIZ / "dados" / "sinesp_uf.json"
SAIDA_MUN = RAIZ / "dados" / "sinesp_mun.json"
COLUNAS = ("uf", "municipio", "evento", "data_referencia", "total_vitima", "total", "abrangencia", "feminino", "masculino",
           "nao_informado", "arma")
# Eventos guardados (os demais, como vistorias e atendimentos dos bombeiros, ficam de fora)
EVENTOS = {
    "Homicídio doloso", "Feminicídio", "Roubo seguido de morte (latrocínio)", "Lesão corporal seguida de morte",
    "Morte por intervenção de Agente do Estado", "Tentativa de homicídio", "Tentativa de feminicídio", "Estupro",
    "Estupro de vulnerável", "Roubo de veículo", "Furto de veículo", "Roubo de carga",
    "Mortes a esclarecer (sem indício de crime)", "Arma de Fogo Apreendida", "Pessoa Desaparecida",
    "Morte no trânsito ou em decorrência dele (exceto homicídio doloso)", "Mandado de prisão cumprido",
}
# Detalhes guardados como eventos à parte, com o nome do evento seguido de " | ":
# as vítimas por sexo das mortes violentas, e os fuzis entre as armas apreendidas
POR_SEXO = {
    "Homicídio doloso", "Feminicídio", "Roubo seguido de morte (latrocínio)", "Lesão corporal seguida de morte",
    "Morte por intervenção de Agente do Estado",
}
SEXOS = {"feminino": "mulheres", "masculino": "homens", "nao_informado": "sexo não informado"}
# Eventos que o Sinesp traz por município (os outros vêm só com o total do estado)
MUNICIPAIS = {
    "Homicídio doloso", "Feminicídio", "Roubo seguido de morte (latrocínio)", "Lesão corporal seguida de morte",
    "Tentativa de homicídio", "Tentativa de feminicídio", "Mortes a esclarecer (sem indício de crime)",
    "Morte no trânsito ou em decorrência dele (exceto homicídio doloso)", "Mandado de prisão cumprido",
}


def somar(arquivo: Path) -> tuple[int, dict, dict]:
    """Totais de um ano: {uf: {evento: {AAAA-MM: valor}}} e, dos eventos municipais,
    {uf: {município: {evento: total do ano}}}.

    Cada evento é contado numa só coluna: vítimas (total_vitima) para mortes, estupros e
    desaparecimentos, ocorrências ou itens (total) para roubos, furtos e apreensões.
    """
    ano = int(arquivo.stem.removeprefix("bancovde-"))
    ws = openpyxl.load_workbook(arquivo, read_only=True).active
    linhas = ws.iter_rows(values_only=True)
    cab = next(linhas)
    i = {c: cab.index(c) for c in COLUNAS}
    vitimas: dict = defaultdict(lambda: defaultdict(lambda: defaultdict(float)))
    ocorrencias: dict = defaultdict(lambda: defaultdict(lambda: defaultdict(float)))
    mun: dict = defaultdict(lambda: defaultdict(lambda: defaultdict(float)))
    for l in linhas:
        if l[i["abrangencia"]] != "Estadual" or not l[i["uf"]]:
            continue
        data = l[i["data_referencia"]]
        mes = f"{data.year}-{data.month:02d}"
        assert data.year == ano, f"{arquivo.name}: linha de {mes}"
        uf, ev = l[i["uf"]].strip(), l[i["evento"]].strip()
        if ev not in EVENTOS:
            continue
        vitimas[uf][ev][mes] += l[i["total_vitima"]] or 0
        ocorrencias[uf][ev][mes] += l[i["total"]] or 0
        if ev in MUNICIPAIS:
            nome = (l[i["municipio"]] or "").strip()
            assert nome, f"{arquivo.name}: {uf} {ev} {mes} sem município"
            mun[uf][nome][ev] += (l[i["total_vitima"]] or 0) + (l[i["total"]] or 0)
        if ev in POR_SEXO:
            for coluna, nome in SEXOS.items():
                vitimas[uf][f"{ev} | {nome}"][mes] += l[i[coluna]] or 0
        if ev == "Arma de Fogo Apreendida":
            # Soma zero nas outras armas, para o mês sem fuzil ficar 0 e não em branco
            fuzil = (l[i["arma"]] or "").strip() == "Fuzil"
            ocorrencias[uf][f"{ev} | fuzil"][mes] += (l[i["total"]] or 0) if fuzil else 0
    saida: dict = defaultdict(dict)
    eventos = {ev for d in (vitimas, ocorrencias) for uf in d for ev in d[uf]}
    for ev in eventos:
        tem_v = any(v for uf in vitimas for v in vitimas[uf][ev].values())
        tem_o = any(v for uf in ocorrencias for v in ocorrencias[uf][ev].values())
        assert not (tem_v and tem_o), f"{arquivo.name}: {ev} tem vítimas e ocorrências"
        fonte = vitimas if tem_v else ocorrencias
        for uf in vitimas:
            saida[uf][ev] = {m: int(v) for m, v in sorted(fonte[uf][ev].items())}
    municipios = {uf: {n: {ev: int(v) for ev, v in evs.items()} for n, evs in ms.items()} for uf, ms in mun.items()}
    return ano, dict(saida), municipios


def main() -> None:
    # Planilha cortada no download não é um zip válido: fica de fora, e o ano guardado continua
    arquivos = []
    for a in sorted(PASTA.glob("bancovde-*.xlsx")):
        try:
            zipfile.ZipFile(a).testzip()
            arquivos.append(a)
        except zipfile.BadZipFile:
            print(f"aviso: {a.name} está incompleto e foi ignorado")
    if not arquivos and not SAIDA.exists():
        sys.exit(f"nenhuma planilha em {PASTA}")
    # Formato guardado: serie[uf][evento][ano] = os 12 meses (null no mês sem dado)
    base = json.loads(SAIDA.read_text()) if SAIDA.exists() else {"serie": {}}
    # Formato guardado dos municípios: serie[uf][município][evento] = total de cada ano de "anos"
    # (null no ano sem dado). Aqui dentro, {ano: total}, para trocar só os anos baixados de novo.
    base_mun = {"serie": {}}
    if SAIDA_MUN.exists():
        guardado = json.loads(SAIDA_MUN.read_text())
        base_mun["serie"] = {uf: {n: {ev: {str(a): v for a, v in zip(guardado["anos"], vs) if v is not None}
                                      for ev, vs in evs.items()} for n, evs in ms.items()}
                             for uf, ms in guardado["serie"].items()}
    with ProcessPoolExecutor() as ex:
        for ano, dados, municipios in ex.map(somar, arquivos):
            for ms in base_mun["serie"].values():
                for evs in ms.values():
                    for anos in evs.values():
                        anos.pop(str(ano), None)
            for uf, ms in municipios.items():
                for nome, evs in ms.items():
                    for ev, v in evs.items():
                        base_mun["serie"].setdefault(uf, {}).setdefault(nome, {}).setdefault(ev, {})[str(ano)] = v
            # O ano baixado de novo substitui o que estava guardado (o Sinesp revisa os números)
            for evs in base["serie"].values():
                for anos in evs.values():
                    anos.pop(str(ano), None)
            for uf, evs in dados.items():
                for ev, meses in evs.items():
                    doze = [meses.get(f"{ano}-{m:02d}") for m in range(1, 13)]
                    base["serie"].setdefault(uf, {}).setdefault(ev, {})[str(ano)] = doze
            print(f"{ano}: {len(dados)} estados, {len({e for d in dados.values() for e in d})} eventos")
    base["anos"] = sorted({int(a) for evs in base["serie"].values() for anos in evs.values() for a in anos})
    base["fonte"] = ("Ministério da Justiça, Sinesp VDE (bancovde-AAAA.xlsx), somente abrangência Estadual, "
                     "somado por scripts/somar_sinesp.py")
    SAIDA.write_text(json.dumps(base, ensure_ascii=False, separators=(",", ":"), sort_keys=True))
    print(f"{SAIDA.name}: {len(base['serie'])} estados, anos {base['anos'][0]} a {base['anos'][-1]}, "
          f"{SAIDA.stat().st_size // 1024} KB")
    anos_mun = sorted({int(a) for ms in base_mun["serie"].values() for evs in ms.values()
                       for anos in evs.values() for a in anos})
    saida_mun = {
        "anos": anos_mun, "eventos": sorted(MUNICIPAIS), "fonte": base["fonte"],
        "serie": {uf: {n: {ev: [anos.get(str(a)) for a in anos_mun] for ev, anos in evs.items()}
                       for n, evs in ms.items()} for uf, ms in base_mun["serie"].items()},
    }
    SAIDA_MUN.write_text(json.dumps(saida_mun, ensure_ascii=False, separators=(",", ":"), sort_keys=True))
    n = sum(len(ms) for ms in base_mun["serie"].values())
    print(f"{SAIDA_MUN.name}: {n} municípios, {SAIDA_MUN.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
