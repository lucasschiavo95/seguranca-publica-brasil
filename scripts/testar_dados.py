"""Confere os dados do site contra as fontes e contra contas independentes.

Rode depois de montar os dados (montar_base.py, decompor_gasto.py e montar_site.py):

    cd scripts && python3 testar_dados.py

Cada teste imprime OK, AVISO ou FALHOU, com os números que comparou, e o relatório vai para
site/conferencia.txt. O script termina com erro se algum teste falhar. Os arquivos de conferência do ISP (estado e municípios) são
baixados por baixar.sh em dados/brutos/conferencia/.
"""

import csv
import io
import json
import statistics
import sys
from datetime import date
from collections import defaultdict
from pathlib import Path

from montar_base import COLUNA_PROPRIA_DESDE, INDICADORES, INICIO, SIGLAS, existe, nomes_ibge, numero, valor
from montar_site import codigos_ibge, sem_acento
from montar_estados import INDICADORES as INDICADORES_UF, ZERO_E_FALTA, lacunas, meses_da_serie

RAIZ = Path(__file__).resolve().parent.parent
BRUTOS = RAIZ / "dados" / "brutos"
CONF = BRUTOS / "conferencia"
SITE = RAIZ / "site" / "dados"

relatorio: list[str] = []


def mostrar(texto: str = "") -> None:
    """Imprime e guarda a linha para o relatório publicado no site (site/conferencia.txt)."""
    print(texto)
    relatorio.append(texto)


falhas: list[str] = []
avisos: list[str] = []


def teste(nome: str, ok: bool, detalhe: str, aviso: bool = False) -> None:
    """aviso=True marca uma inconsistência conhecida da fonte: é mostrada, mas não reprova."""
    rotulo = "OK     " if ok else ("AVISO  " if aviso else "FALHOU ")
    mostrar(f"{rotulo} {nome}\n        {detalhe}")
    if not ok:
        (avisos if aviso else falhas).append(nome)


def ler_csv(caminho: Path) -> list[dict]:
    return list(csv.DictReader(io.StringIO(caminho.read_text(encoding="latin1")), delimiter=";"))


def chave(l: dict) -> str:
    return f"{int(l['ano'])}-{int(l['mes']):02d}"


cisp = ler_csv(BRUTOS / "BaseDPEvolucaoMensalCisp.csv")
areas = json.loads((SITE / "areas.json").read_text())
estado_mensal = json.loads((SITE / "estado_mensal.json").read_text())
gasto = json.loads((SITE / "gasto.json").read_text())
n = lambda l, c: numero(l[c])

mostrar("\n1. Somas que o próprio ISP define (cada linha do arquivo por delegacia)\n")
regras = {
    # feminicidio só tem valores a partir de out/2024; antes está dentro de hom_doloso
    "letalidade_violenta": ["hom_doloso", "feminicidio", "lesao_corp_morte", "latrocinio", "hom_por_interv_policial"],
    "roubo_rua": ["roubo_transeunte", "roubo_celular", "roubo_em_coletivo"],
    "total_roubos": ["roubo_transeunte", "roubo_celular", "roubo_em_coletivo", "roubo_veiculo", "roubo_carga",
                     "roubo_comercio", "roubo_residencia", "roubo_banco", "roubo_cx_eletronico",
                     "roubo_conducao_saque", "roubo_apos_saque", "roubo_bicicleta", "outros_roubos"],
    "total_furtos": ["furto_veiculos", "furto_transeunte", "furto_coletivo", "furto_celular",
                     "furto_bicicleta", "outros_furtos"],
}
for total, partes in regras.items():
    erradas = [l for l in cisp if abs(n(l, total) - sum(n(l, p) for p in partes)) > 0.5]
    meses_errados = sorted({chave(l) for l in erradas})
    titulo = ("homicídio doloso + lesão corporal seguida de morte + latrocínio + morte por intervenção"
              if total == "letalidade_violenta" else " + ".join(partes) if len(partes) < 6 else "soma das partes")
    teste(f"{total} = {titulo}", not erradas,
          f"{len(erradas)} de {len(cisp)} linhas não fecham"
          + (f", nos meses {', '.join(meses_errados)} (erro do ISP; o site usa o total publicado)" if erradas else ""),
          aviso=total == "total_furtos")
for c, desde in COLUNA_PROPRIA_DESDE.items():
    antes = [l for l in cisp if n(l, c) and not existe(c, chave(l))]
    nome = "tentativa de homicídio" if c.startswith("tentativa") else "homicídio doloso"
    teste(f"coluna nova de {nome} só a partir de {desde} (Lei 14.994/2024)", not antes,
          f"{len(antes)} linhas com valor antes de {desde}")
# Quando a tentativa de feminicídio ganhou coluna própria, a tentativa de homicídio somada a ela
# não deve ter caído de repente (sinal de que o ISP a tirou da tentativa de homicídio)
th = defaultdict(float)
for l in cisp:
    th[chave(l)] += valor(l, "tentat_hom")
antes = sum(th[m] for m in ("2024-07", "2024-08", "2024-09")) / 3
depois = sum(th[m] for m in ("2024-10", "2024-11", "2024-12")) / 3
teste("tentativa de homicídio sem quebra em out/2024", abs(depois / antes - 1) < 0.15,
      f"média de jul. a set. de 2024: {antes:.0f}; de out. a dez.: {depois:.0f}")

mostrar("\n2. Soma das delegacias contra o arquivo estadual oficial do ISP\n")
oficial = {chave(l): l for l in ler_csv(CONF / "DOMensalEstadoDesde1991.csv")}
meses = estado_mensal["meses"]
# O ISP pode publicar um arquivo antes do outro: compara os meses que os dois têm
so_nosso = [m for m in meses if m not in oficial]
teste("o arquivo estadual do ISP tem os mesmos meses", not so_nosso, f"faltam {', '.join(so_nosso)}" if so_nosso else "nenhum mês faltando",
      aviso=so_nosso == meses[-len(so_nosso):] and len(so_nosso) <= 2)
for c in INDICADORES:
    serie_c = estado_mensal["serie"][c]
    nulos_certos = all((v is None) == (not existe(c, m)) for v, m in zip(serie_c, meses))
    difs = [(m, serie_c[i] - valor(oficial[m], c)) for i, m in enumerate(meses)
            if serie_c[i] is not None and m in oficial]
    ruins = [(m, d) for m, d in difs if d] + ([("meses sem dado fora do lugar", 0)] if not nulos_certos else [])
    total_nosso = sum(v for v, m in zip(serie_c, meses) if v is not None and m in oficial)
    total_isp = sum(valor(oficial[m], c) for m in meses if existe(c, m) and m in oficial)
    # Diferença de poucos registros em todo o período é inconsistência entre arquivos do ISP
    pequena = abs(total_nosso - total_isp) <= max(2, total_isp * 1e-5)
    teste(f"{c}, {meses[0]} a {meses[-1]}", not ruins,
          f"{len(ruins)} meses diferentes; total nosso {total_nosso:,.0f}, ISP {total_isp:,.0f}"
          + (f"; ex.: {ruins[:3]}" if ruins else ""), aviso=pequena)

mostrar("\n3. Áreas do site\n")
estado, lista = areas["areas"][0], areas["areas"][1:]
for c in INDICADORES:
    soma = [None if any(a["serie"][c][i] is None for a in lista) else sum(a["serie"][c][i] for a in lista)
            for i in range(len(areas["meses"]))]
    i0 = meses.index(areas["meses"][0])
    ok = soma == estado["serie"][c] == estado_mensal["serie"][c][i0:]
    teste(f"{c}: estado = soma das {len(lista)} áreas = série estadual", ok,
          f"total {sum(v or 0 for v in estado['serie'][c]):,.0f} registros desde {max(areas['meses'][0], INICIO.get(c, ''))}")
municipios = [m for a in lista for m in a["municipios"]]
teste("cada município do estado aparece em uma área só", len(municipios) == len(set(municipios)) == 92,
      f"{len(set(municipios))} municípios em {len(lista)} áreas, {len(municipios) - len(set(municipios))} repetidos")

# Regiões: cada área deve ter a região que aparece na maioria das linhas do ISP
# (o ISP grafa alguns nomes diferente do IBGE; o código IBGE faz a ponte)
nomes_isp = {m.strip() for l in cisp for m in l["munic"].split(";")}
oficial = {n: nomes_ibge()[c] for n, c in codigos_ibge(nomes_isp, cisp).items()}
regiao_isp: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
for l in cisp:
    if int(l["ano"]) >= int(areas["meses"][0][:4]):
        for m in l["munic"].split(";"):
            regiao_isp[oficial[m.strip()]][l["regiao"]] += 1
erradas = [a["nome"] for a in lista
           if a["regiao"] != max(regiao_isp[a["municipios"][0]].items(), key=lambda kv: kv[1])[0]]
teste("região de cada área = a mais frequente no ISP", not erradas, f"diferentes: {erradas or 'nenhuma'}")

mostrar("\n4. Áreas contra o arquivo municipal oficial do ISP (lugar do fato geocodificado)\n")
# O arquivo municipal do ISP distribui as ocorrências pelo município do fato; o site usa a
# delegacia. Para áreas de um município só os números devem ser iguais ou muito próximos.
municipal = ler_csv(CONF / "BaseMunicipioMensal.csv")
area_de = {sem_acento(m): a["nome"] for a in lista for m in a["municipios"]}
# Os 12 últimos meses que os dois arquivos têm (o municipal pode sair depois)
meses_mun = {chave(l) for l in municipal}
i12 = [i for i, m in enumerate(areas["meses"]) if m in meses_mun][-12:]
ult12 = {areas["meses"][i] for i in i12}
soma_mun: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
sem_area = set()
for l in municipal:
    if chave(l) in ult12:
        nome = area_de.get(sem_acento(l["fmun"]))
        if nome is None:
            sem_area.add(l["fmun"])
            continue
        for c in INDICADORES:
            soma_mun[nome][c] += valor(l, c)
teste("todo município do arquivo municipal tem área no site", not sem_area, f"sem área: {sorted(sem_area) or 'nenhum'}")
for c in ["letalidade_violenta", "total_roubos", "total_furtos", "estupro"]:
    difs = []
    for a in lista:
        nosso = sum(a["serie"][c][i] for i in i12)
        isp = soma_mun[a["nome"]][c]
        if isp >= 50:
            difs.append((abs(nosso / isp - 1) * 100, a["nome"], nosso, isp))
    difs.sort(reverse=True)
    mediana = statistics.median(d[0] for d in difs)
    teste(f"{c}, últimos 12 meses: diferença por área (áreas com 50+ registros)", mediana < 5,
          f"mediana {mediana:.1f}%; maiores: " + "; ".join(f"{nm} {nosso:,.0f} x {isp:,.0f}" for _, nm, nosso, isp in difs[:3]))

mostrar("\n5. População\n")
sidra = json.loads((BRUTOS / "pop_estimativas.json").read_text())[1:]
por_ano: dict[int, int] = defaultdict(int)
for p in sidra:
    if p["V"].isdigit():
        por_ano[int(p["D3C"])] += int(p["V"])
for ano, pop in estado["populacao"].items():
    ano = int(ano)
    if ano in por_ano:
        teste(f"população do estado em {ano} = soma das estimativas municipais do IBGE", pop == por_ano[ano],
              f"site {pop:,}, IBGE {por_ano[ano]:,}")
    elif ano > max(por_ano):
        # O IBGE só publica a estimativa do ano em agosto: até lá, vale a última
        teste(f"população do estado em {ano} = última estimativa do IBGE, de {max(por_ano)}", pop == por_ano[max(por_ano)],
              f"site {pop:,}, IBGE {por_ano[max(por_ano)]:,}")
    else:
        antes = max(a for a in por_ano if a < ano)
        depois = min(a for a in por_ano if a > ano)
        teste(f"população do estado em {ano} fica entre {antes} e {depois} (interpolada)",
              min(por_ano[antes], por_ano[depois]) <= pop <= max(por_ano[antes], por_ano[depois]), f"site {pop:,}")
difs = [(r["ano"], r["populacao"], estado["populacao"][str(r["ano"])]) for r in gasto["anos"]]
teste("a parte de gasto usa a mesma população que a consulta", all(a == b for _, a, b in difs),
      "; ".join(f"{ano}: {a:,} x {b:,}" for ano, a, b in difs if a != b) or "iguais em todos os anos")

mostrar("\n6. Taxas\n")
ultimo_ano = int(areas["meses"][-1][:4])
for a in [estado] + [x for x in lista if x["municipios"] in (["Rio de Janeiro"], ["Niterói"], ["Duque de Caxias"])]:
    c = "letalidade_violenta"
    registros = sum(a["serie"][c][-12:])
    taxa = registros / a["populacao"][str(ultimo_ano)] * 1e5
    teste(f"taxa de {c} em {a['nome']}, últimos 12 meses = registros / população × 100 mil", taxa > 0,
          f"{registros:,} / {a['populacao'][str(ultimo_ano)]:,} × 100 mil = {taxa:.2f}")
# Taxas anuais do site contra as publicadas pelo ISP por município (o ISP usa outra população)
taxas_isp = {(sem_acento(l["fmun"]), int(l["ano"])): l for l in ler_csv(CONF / "BaseMunicipioTaxaAno.csv")}
ano_cmp = max(a for _, a in taxas_isp)
i_ano = [i for i, m in enumerate(areas["meses"]) if m.startswith(str(ano_cmp))]
difs = []
for a in lista:
    if len(a["municipios"]) != 1 or a["populacao"][str(ano_cmp)] < 100_000:
        continue
    l = taxas_isp.get((sem_acento(a["municipios"][0]), ano_cmp))
    if not l:
        continue
    nossa = sum(a["serie"]["letalidade_violenta"][i] for i in i_ano) / a["populacao"][str(ano_cmp)] * 1e5
    isp = numero(l["letalidade_violenta"])
    if isp:
        difs.append((abs(nossa / isp - 1) * 100, a["nome"], nossa, isp))
difs.sort(reverse=True)
mediana = statistics.median(d[0] for d in difs)
teste(f"letalidade violenta por 100 mil em {ano_cmp}, municípios com 100 mil+ hab.: site x ISP", mediana < 10,
      f"{len(difs)} municípios; diferença mediana {mediana:.1f}%; maiores: "
      + "; ".join(f"{nm} {s:.1f} x {i:.1f}" for _, nm, s, i in difs[:3]))

mostrar("\n7. Gasto\n")
indice = {l["D3C"]: float(l["V"]) for l in json.loads((BRUTOS / "ipca_indice.json").read_text())[1:]
          if l["V"] not in ("...", "-")}
base = gasto["mes_base_ipca"]
teste("mês-base do IPCA é o último publicado", base == max(indice), f"base {base}, último {max(indice)}")
for r in gasto["anos"]:
    dca = [i["valor"] for i in json.loads((BRUTOS / f"dca_{r['ano']}.json").read_text())["items"]
           if i["conta"] == "06 - Segurança Pública" and i["coluna"] == "Despesas Liquidadas"]
    fator = indice[base] / (sum(indice[f"{r['ano']}{m:02d}"] for m in range(1, 13)) / 12)
    real = dca[0] * fator
    ok = (len(dca) == 1 and abs(r["gasto_nominal"] - dca[0]) < 1 and abs(r["gasto_real"] - real) < 1
          and abs(r["gasto_real_por_habitante"] - real / r["populacao"]) < 0.01)
    teste(f"gasto de {r['ano']}: DCA, correção pelo IPCA e valor por habitante", ok,
          f"nominal R$ {dca[0] / 1e9:.3f} bi × {fator:.4f} = R$ {real / 1e9:.3f} bi; "
          f"R$ {real / r['populacao']:.2f} por habitante")
dec = gasto["decomposicao"]
for ano in (2021, 2022, 2023):
    msc = sum(r[f"bi_{ano}"] for r in dec)
    dca = next(r["gasto_nominal"] for r in gasto["anos"] if r["ano"] == ano) / 1e9
    teste(f"MSC {ano} (por tipo de despesa) fica até 8% acima da DCA (a MSC inclui a despesa intraorçamentária)",
          0 <= msc / dca - 1 < 0.08, f"MSC R$ {msc:.2f} bi, DCA R$ {dca:.2f} bi ({(msc / dca - 1) * 100:+.1f}%)")
mil = next(r for r in dec if r["grupo"].startswith("Folha dos militares"))
total = sum(r["var_2022_bi"] for r in dec)
teste("folha dos militares responde por cerca de 70% do aumento de 2022", 0.6 < mil["var_2022_bi"] / total < 0.8,
      f"R$ {mil['var_2022_bi']:.2f} bi de R$ {total:.2f} bi = {mil['var_2022_bi'] / total * 100:.0f}%")

mostrar("\n8. Situação dos meses mais recentes\n")
fase = defaultdict(set)
for l in cisp:
    fase[chave(l)].add(l["fase"])
recentes = [m for m in meses if fase[m] != {"3"}]
teste("meses ainda sem errata (fase 2) são só os mais recentes", recentes == meses[-len(recentes):] if recentes else True,
      f"fase 2 (consolidado sem errata): {', '.join(recentes) or 'nenhum'}")

mostrar("\n9. Ação policial\n")
acoes = json.loads((SITE / "acoes.json").read_text())
armas = [l for l in ler_csv(BRUTOS / "ArmasApreendidasEvolucaoCisp.csv") if (l["ano"] or "").strip()]
policiais = ler_csv(BRUTOS / "PoliciaisMortos.csv")
fontes = {"cisp": [(chave(l), l) for l in cisp], "armas": [(chave(l), l) for l in armas],
          "policiais": [(f"{int(l['vano'])}-{int(l['mes']):02d}", l) for l in policiais]}
origem = {"apf": ("cisp", ["apf"]), "cmp": ("cisp", ["cmp"]), "aaapai": ("cisp", ["aaapai"]), "cmba": ("cisp", ["cmba"]),
          "apreensao_drogas": ("cisp", ["apreensao_drogas"]), "trafico_drogas": ("cisp", ["trafico_drogas"]),
          "posse_drogas": ("cisp", ["posse_drogas"]), "armas_fogo": ("armas", ["arma_fogo_total"]),
          "fuzis": ("armas", ["arma_fogo_fuzil"]), "recuperacao_veiculos": ("cisp", ["recuperacao_veiculos"]),
          "policiais_mortos": ("policiais", ["pol_militares_mortos_serv", "pol_civis_mortos_serv"])}
teste("os indicadores do site são os conferidos aqui", set(origem) == set(acoes["indicadores"]),
      ", ".join(acoes["indicadores"]))
me = acoes["meses_estado"]
for k, (fonte, cols) in origem.items():
    soma = defaultdict(float)
    for m, l in fontes[fonte]:
        if any(l[c].strip() not in ("", "NA") for c in cols):
            soma[m] += sum(n(l, c) for c in cols)
    site = acoes["estado"][k]
    difs = [m for i, m in enumerate(me) if (site[i] is None) != (m not in soma) or abs((site[i] or 0) - soma.get(m, 0)) > 0.5]
    i_ma = {m: i for i, m in enumerate(acoes["meses_areas"])}
    areas_difs = [m for m in acoes["meses_areas"]
                  if abs(sum(a[k][i_ma[m]] or 0 for a in acoes["areas"].values()) - (site[me.index(m)] or 0)) > 0.5]
    teste(f"{acoes['indicadores'][k]['nome']}: estado = soma das delegacias, e áreas = estado",
          not difs and not areas_difs,
          f"desde {acoes['indicadores'][k]['inicio']}; últimos 12 meses: {sum(x or 0 for x in site[-12:]):.0f}"
          + (f"; meses diferentes: {', '.join((difs + areas_difs)[:5])}" if difs or areas_difs else ""))
partes = [c for c in armas[0] if c.startswith("arma_fogo_") and c != "arma_fogo_total"]
erradas = [l for l in armas if abs(n(l, "arma_fogo_total") - sum(n(l, c) for c in partes)) > 0.5]
teste("armas de fogo: total = soma dos tipos", not erradas, f"{len(erradas)} de {len(armas)} linhas não fecham", aviso=True)
pm_base, pm_arq = defaultdict(float), defaultdict(float)
for l in cisp:
    pm_base[chave(l)] += n(l, "pol_militares_mortos_serv") + n(l, "pol_civis_mortos_serv")
for m, l in fontes["policiais"]:
    pm_arq[m] += n(l, "pol_militares_mortos_serv") + n(l, "pol_civis_mortos_serv")
difs = [f"{m} ({pm_arq[m]:.0f} x {pm_base[m]:.0f})" for m in sorted(set(pm_base) | set(pm_arq)) if pm_base[m] != pm_arq[m]]
teste("policiais mortos: arquivo próprio do ISP = arquivo por delegacia", not difs,
      (f"diferem em {', '.join(difs)} (arquivo próprio x arquivo por delegacia); o site usa o arquivo próprio"
       if difs else "iguais em todos os meses"), aviso=True)
sems = acoes["elucidacao"]["semestres"]
seq = [s["ano"] * 2 + s["semestre"] for s in sems]
valores = [v for s in sems for c, v in s.items() if c not in ("ano", "semestre") and v is not None]
teste("elucidação: semestres seguidos, sem lacuna, e taxas entre 0% e 100%",
      seq == list(range(seq[0], seq[0] + len(seq))) and all(0 <= v <= 100 for v in valores),
      f"metodologia {acoes['elucidacao']['metodologia']}, {sems[0]['semestre']}º sem. {sems[0]['ano']} a "
      f"{sems[-1]['semestre']}º sem. {sems[-1]['ano']}; letalidade violenta no último: {sems[-1]['letalidade_violenta']}%")

mostrar("\n10. Comparação com os outros estados (Sinesp)\n")
est = json.loads((SITE / "estados.json").read_text())
sinesp = json.loads((RAIZ / "dados" / "sinesp_uf.json").read_text())["serie"]
anos_uf = est["anos"]
teste("27 estados, anos seguidos", len(est["ufs"]) == 27 and anos_uf == list(range(anos_uf[0], anos_uf[-1] + 1)),
      f"{len(est['ufs'])} estados, {anos_uf[0]} a {anos_uf[-1]}")
incompletos = [(u, a) for u in sinesp for a in anos_uf
               if not all(v and v > 0 for v in sinesp[u]["Homicídio doloso"].get(str(a), [None]))]
teste("todos os estados têm os 12 meses de homicídio, nenhum zerado, nos anos mostrados", not incompletos,
      f"incompletos: {incompletos or 'nenhum'}")
zerados, incompletos_uf = lacunas(sinesp, meses_da_serie(sinesp, anos_uf[0]))
difs = []
for u in est["ufs"]:
    for k, ind in est["indicadores"].items():
        for i, a in enumerate(anos_uf):
            partes_ano = [sinesp[u["sigla"]].get(ev, {}).get(str(a)) for ev in INDICADORES_UF[k][2]]
            esperado = None if any(m is None or None in m for m in partes_ano) else sum(sum(m) for m in partes_ano)
            if k in ZERO_E_FALTA and esperado == 0:
                esperado = None  # zero no ano inteiro: o estado não informou
            if any(m.startswith(str(a)) for m in [*zerados.get(u["sigla"], {}).get(k, {}), *incompletos_uf.get(u["sigla"], {})]):
                esperado = None  # meses não informados ou incompletos
            if k == "mvi" and a in est["sem_intervencao"].get(u["sigla"], []):
                esperado = None  # faltam as mortes por intervenção
            if u["valores"][k][i] != esperado:
                difs.append((u["sigla"], k, a))
teste("cada indicador de cada estado = soma dos meses dos eventos do Sinesp", not difs, f"diferentes: {difs[:5] or 'nenhum'}")
difs = [(u["sigla"], a) for u in [*est["ufs"], est["brasil"]] for a, t, p, s in zip(
    anos_uf, *(u["valores"][k] for k in ("mvi", "morte_intervencao", "mvi_sem_intervencao"))) if None not in (t, p, s) and t != p + s]
teste("mortes violentas = as causadas por agentes do Estado + as outras, em cada estado e ano", not difs, f"diferentes: {difs[:5] or 'nenhum'}")
# Série mensal: igual ao Sinesp, e o que está em branco é só o que o estado não informou
mensal = json.loads((SITE / "estados_mensal.json").read_text())
mm = mensal["meses"]
difs, atrasos = [], []
for uf, d in mensal["ufs"].items():
    for k, (_, _, evs) in INDICADORES_UF.items():
        bruto = []
        for m in mm:
            vs = [(sinesp[uf].get(ev, {}).get(m[:4]) or [None] * 12)[int(m[5:]) - 1] for ev in evs]
            bruto.append(None if None in vs else sum(vs))
        for m, b, v in zip(mm, bruto, d[k]):
            if v is None and b:  # número escondido: só vale num mês não informado
                if not (k == "mvi" and d["morte_intervencao"][mm.index(m)] is None) and m not in zerados.get(uf, {}).get(k, {}):
                    difs.append(f"{uf} {k} {m}")
            elif v is not None and v != b:
                difs.append(f"{uf} {k} {m}")
        fim = len(mm)
        while fim and d[k][fim - 1] is None and bruto[fim - 1] == 0:
            fim -= 1
        if fim < len(mm) and any(d[k]):
            atrasos.append(f"{uf} {k} desde {mm[fim]}")
teste("série mensal de cada estado = Sinesp, mês a mês", not difs, f"diferentes: {difs[:5] or 'nenhum'}")
paradas = [f"{uf} {k}" for uf, d in mensal["ufs"].items() for k in ZERO_E_FALTA
           if d[k][-1] == 0 and sum(v or 0 for v in d[k][-13:-1]) >= 120]
teste("nenhum mês atrasado aparece como zero", not paradas,
      f"zerados: {paradas}" if paradas else f"meses ainda não informados, em branco: {', '.join(atrasos) or 'nenhum'}")
no_mes = lambda evs, m: sum((sinesp[u].get(ev, {}).get(m[:4]) or [None] * 12)[int(m[5:]) - 1] or 0 for u in sinesp for ev in evs)
difs = [f"{k} {m}" for k, (_, _, evs) in INDICADORES_UF.items() for i, m in enumerate(mm)
        if mensal["brasil"][k][i] not in (None, no_mes(evs, m))]
teste("série mensal do Brasil = soma dos 27 estados no Sinesp", not difs, f"diferentes: {difs[:5] or 'nenhum'}")
sem_int = {u["sigla"]: [a for a, v in zip(anos_uf, u["valores"]["morte_intervencao"]) if v is None] for u in est["ufs"]}
sem_int = {s: [x for x in a if str(x) not in est["incompletos"].get(s, {})] for s, a in sem_int.items()}
sem_int = {s: a for s, a in sem_int.items() if a}
mostradas = [f"{u['sigla']} {a}" for u in est["ufs"] for a in sem_int.get(u["sigla"], []) if u["valores"]["mvi"][anos_uf.index(a)] is not None]
teste("estados sem as mortes por intervenção informadas ficam sem o total de mortes violentas",
      sem_int == est.get("sem_intervencao") and not mostradas, f"{sem_int or 'nenhum'}")
br = est["brasil"]
# O Brasil soma tudo o que está no Sinesp, mesmo dos estados com meses incompletos (falta até 2% do total)
bruto_br = lambda k, a: sum(sum(v or 0 for v in evs.get(ev, {}).get(str(a), [])) for evs in sinesp.values() for ev in INDICADORES_UF[k][2])
ok = all(br["valores"][k][i] in (None, bruto_br(k, a)) for k in est["indicadores"] for i, a in enumerate(anos_uf))
em_branco = [f"{k} {a}" for k in ("mvi", "homicidio", "latrocinio", "estupro") for i, a in enumerate(anos_uf) if br["valores"][k][i] is None]
teste("Brasil = soma dos 27 estados no Sinesp", ok and not em_branco, f"mortes violentas intencionais em {anos_uf[-1]}: {br['valores']['mvi'][-1]:,}")
mostrar("INFO    ficam em branco por registro incompleto no Sinesp: "
        + (", ".join(f"{uf} {a} ({len(ms)} meses)" for uf, d in est["incompletos"].items() for a, ms in d.items()) or "nenhum estado"))
# Conta à parte da do montar_estados: um ano mostrado não pode ter meses seguidos zerados num indicador de
# volume. O limite (15 casos esperados) fica acima do que montar_estados usa (10) para não travar a
# atualização num caso de fronteira: um estado com 3 casos por mês pode passar três meses sem nenhum.
suspeitos = []
for u in est["ufs"]:
    for k in ZERO_E_FALTA:
        for i, a in enumerate(anos_uf):
            anos_ev = sinesp[u["sigla"]].get(INDICADORES_UF[k][2][0], {})
            ms = anos_ev.get(str(a), [])
            perto = [v for b in (a - 1, a, a + 1) for v in anos_ev.get(str(b), []) if v is not None]
            seguidos = max((len(t) for t in "".join("0" if v == 0 else " " for v in ms).split()), default=0)
            if u["valores"][k][i] and seguidos and statistics.median(perto) * seguidos >= 15:
                suspeitos.append(f"{u['sigla']} {k} {a}: {seguidos} meses seguidos zerados")
teste("nenhum ano mostrado tem meses zerados que deveriam ter casos", not suspeitos, f"suspeitos: {suspeitos or 'nenhum'}")
# O RJ no Sinesp contra o ISP, nos indicadores com a mesma definição
rj = next(u for u in est["ufs"] if u["sigla"] == "RJ")
isp_ano: dict[int, dict[str, float]] = defaultdict(lambda: defaultdict(float))
for l in cisp:
    for c in ("latrocinio", "lesao_corp_morte", "hom_por_interv_policial", "roubo_veiculo", "furto_veiculos",
              "hom_doloso", "feminicidio", "encontro_cadaver", "encontro_ossada"):
        isp_ano[int(l["ano"])][c] += n(l, c)
pares = {"latrocinio": ["latrocinio"], "morte_intervencao": ["hom_por_interv_policial"],
         "roubo_veiculo": ["roubo_veiculo"], "furto_veiculo": ["furto_veiculos"]}
for k, cols in pares.items():
    difs = [(a, rj["valores"][k][i], sum(isp_ano[a][c] for c in cols)) for i, a in enumerate(anos_uf)
            if rj["valores"][k][i] != sum(isp_ano[a][c] for c in cols)]
    teste(f"RJ no Sinesp = ISP: {est['indicadores'][k]['nome']}", not difs,
          f"diferentes: {[(a, s, int(i)) for a, s, i in difs]}" if difs else f"iguais de {anos_uf[0]} a {anos_uf[-1]}",
          aviso=True)
# No ano mais recente é só aviso: o RJ pode ter mandado ao Sinesp apenas parte dos últimos meses
for i in (-2, -1):
    a = anos_uf[i]
    hom_s = rj["valores"]["homicidio"][i]
    hom_i = isp_ano[a]["hom_doloso"] + isp_ano[a]["feminicidio"]
    cad = isp_ano[a]["encontro_cadaver"] + isp_ano[a]["encontro_ossada"]
    teste(f"RJ, homicídio em {a}: Sinesp acima do ISP, perto do ISP + encontros de cadáver e ossada",
          hom_s is not None and hom_s >= hom_i and abs(hom_s - hom_i - cad) <= 0.1 * cad,
          f"Sinesp {hom_s or 0:,}; ISP {hom_i:,.0f}; ISP + cadáver e ossada {hom_i + cad:,.0f}", aviso=i == -1)
pop_isp = estado["populacao"]
difs = [(a, rj["populacao"][i], pop_isp.get(str(a))) for i, a in enumerate(anos_uf)
        if pop_isp.get(str(a)) and abs(rj["populacao"][i] / pop_isp[str(a)] - 1) > 0.001]
teste("população do RJ na comparação = a do resto do site (diferença até 0,1%)", not difs,
      f"diferentes: {difs}" if difs else "iguais")

# Fuzis: RJ no Sinesp contra o ISP (o ISP revisa meses depois de enviar ao Sinesp)
fz_isp = {}
acoes = json.loads((SITE / "acoes.json").read_text())
for m_, v in zip(acoes["meses_estado"], acoes["estado"]["fuzis"]):
    if v is not None:
        fz_isp[int(m_[:4])] = fz_isp.get(int(m_[:4]), 0) + v
difs = [(a, rj["valores"]["fuzis"][i], fz_isp.get(a)) for i, a in enumerate(anos_uf)
        if rj["valores"]["fuzis"][i] is not None and abs(rj["valores"]["fuzis"][i] - fz_isp.get(a, 0)) > max(3, 0.01 * fz_isp.get(a, 0))]
teste("RJ, fuzis apreendidos: Sinesp = ISP (diferença até 1% ou 3 fuzis)", not difs,
      f"diferentes: {difs}" if difs else f"iguais ou quase de {anos_uf[0]} a {anos_uf[-1]}", aviso=True)

mostrar("\n11. Gasto dos estados com segurança (SICONFI)\n")
from montar_estados import MINIMO_ESTADOS_GASTO, MSC_TOLERANCIA, PARTES_MSC  # noqa: E402

guf = json.loads((RAIZ / "dados" / "gasto_uf.json").read_text())["ufs"]
teste("gasto de todos os 27 estados", len(guf) == 27, f"{len(guf)} estados")
anos_g = sorted({int(a) for v in guf.values() for a in v})
faltam = [(uf, a) for uf, v in guf.items() for a in anos_g if str(a) not in v]
# No ano mais recente é só aviso: os estados publicam as contas aos poucos, até 30 de abril
antigos = [x for x in faltam if x[1] < anos_g[-1]]
teste(f"todos os estados com gasto de {anos_g[0]} a {anos_g[-2]}", not antigos, f"faltam: {antigos}" if antigos else "completo")
recentes = [SIGLAS[uf] for uf, a in faltam if a == anos_g[-1]]
teste(f"todos os estados com gasto de {anos_g[-1]}", not recentes,
      f"ainda sem as contas do ano: {', '.join(recentes)}" if recentes else "completo", aviso=True)
poucos = [a for i, a in enumerate(anos_uf) if 0 < sum(u["gasto"]["total"][i] is not None for u in est["ufs"]) < MINIMO_ESTADOS_GASTO]
teste(f"o gasto só compara anos com pelo menos {MINIMO_ESTADOS_GASTO} estados", not poucos, f"com menos: {poucos or 'nenhum'}")
# O gasto do RJ na comparação = o da série do RJ (os dois vêm da DCA)
rj_dca = {r["ano"]: r["gasto_nominal"] for r in gasto["anos"]}
difs = [(a, v["dca"], rj_dca[int(a)]) for a, v in guf["33"].items() if int(a) in rj_dca and abs(v["dca"] - rj_dca[int(a)]) > 1]
teste("gasto do RJ na comparação = gasto da série do RJ", not difs, f"diferentes: {difs}" if difs else "iguais")
# A MSC (despesa por tipo) deve somar perto da DCA; onde não soma, as aposentadorias não são separadas
incompletas = []
for cod, v in guf.items():
    for a, g in v.items():
        r = sum(g[k] for k in PARTES_MSC) / g["dca"]
        if abs(r - 1) > MSC_TOLERANCIA:
            incompletas.append(f"{cod} {a} ({r:.0%})")
teste("matriz de saldos soma até 10% longe do total oficial (onde não soma, as aposentadorias não são separadas)",
      not incompletas, f"incompletas: {', '.join(incompletas)}" if incompletas else "todas completas", aviso=True)
# No site: gasto por habitante do RJ = o da série do RJ; inativos em branco onde a MSC está incompleta
rj_e = next(u for u in est["ufs"] if u["sigla"] == "RJ")
porhab = {r["ano"]: r["gasto_real_por_habitante"] for r in gasto["anos"]}
difs = [(a, round(rj_e["gasto"]["total"][i] / rj_e["populacao"][i], 2), porhab[a]) for i, a in enumerate(est["anos"])
        if rj_e["gasto"]["total"][i] is not None and a in porhab
        and abs(rj_e["gasto"]["total"][i] / rj_e["populacao"][i] / porhab[a] - 1) > 0.001]
teste("gasto por habitante do RJ na comparação = o da seção Gasto (diferença até 0,1%)", not difs,
      f"diferentes: {difs}" if difs else "iguais")
erros = []
for u in est["ufs"]:
    for i, a in enumerate(est["anos"]):
        tot, ina = u["gasto"]["total"][i], u["gasto"]["inativos"][i]
        if tot is not None and ina is not None and not 0 <= ina <= tot:
            erros.append((u["sigla"], a))
        cid, ina14 = u["gasto"]["cidadania"][i], u["gasto"]["inativos_cidadania"][i]
        if tot is not None and (cid is None or cid < 0 or ina14 is not None and not -1 <= ina14 <= cid + 1):
            erros.append((u["sigla"], a, "cidadania"))
teste("aposentadorias entre zero e o total em cada estado e ano", not erros, f"fora: {erros}" if erros else "ok")
# Direitos da Cidadania (presídios de muitos estados): a matriz soma perto da DCA, medida contra as duas funções
longe = [f"{cod} {a}" for cod, v in guf.items() for a, g in v.items()
         if abs(g["soma14"] - g["dca14"]) > MSC_TOLERANCIA * (g["dca"] + g["dca14"])]
teste("matriz de Direitos da Cidadania perto do total oficial (onde não está, o estado sai da medida com prisões)",
      not longe, f"longe: {', '.join(longe)}" if longe else "todos perto", aviso=True)

# As marcas de cuidado do site = os números a mais de 15% e de 10 casos do Anuário
marcas = {(k, uf, a) for k, ufs_k in est["cautela"].items() for uf, d in ufs_k.items() for a in d}
esperadas = set()
for uf, inds in json.loads((RAIZ / "dados" / "comparacao.json").read_text())["anuario"].items():
    u = next((x for x in est["ufs"] if x["sigla"] == uf), None)
    for k, por_ano in inds.items():
        for a, fonte in por_ano.items():
            v = u and k in u["valores"] and k != "tentativa_homicidio" and int(a) in est["anos"] and u["valores"][k][est["anos"].index(int(a))]
            if v not in (None, False) and fonte and abs(v / fonte - 1) > 0.15 and abs(v - fonte) > 10:
                esperadas.add((k, uf, a))
teste("estados com número longe do Anuário têm a marca de cuidado", marcas == esperadas and marcas, f"{len(marcas)} marcas")

mostrar("\n12. Municípios de todo o país (Sinesp)\n")
from montar_municipios import INDICADORES as IND_MUN, MINIMO_GRANDES  # noqa: E402

PASTA_MUN = SITE / "municipios"
sinesp_uf = json.loads((RAIZ / "dados" / "sinesp_uf.json").read_text())["serie"]
arquivos_mun = {f.stem: json.loads(f.read_text()) for f in sorted(PASTA_MUN.glob("??.json"))}
teste("um arquivo por estado", len(arquivos_mun) == 27, f"{len(arquivos_mun)} arquivos")
codigos = [m["cod"] for d in arquivos_mun.values() for m in d["municipios"]]
pop_ibge = {p["D1C"] for p in json.loads((BRUTOS / "pop_municipios_br.json").read_text())[1:]}
sem_sinesp = lambda m: all(v is None for vs in m["valores"].values() for v in vs)
fora = sorted(m["nome"] for d in arquivos_mun.values() for m in d["municipios"] if sem_sinesp(m))
teste("cada município do IBGE aparece uma vez (um criado há pouco pode não ter dado no Sinesp)",
      len(codigos) == len(set(codigos)) and set(codigos) == pop_ibge and len(fora) <= 2,
      f"{len(set(codigos))} municípios; {len(codigos) - len(set(codigos))} repetidos; sem dado no Sinesp: {fora or 'nenhum'}")
# A soma dos municípios fica entre 95% e 100% do total do estado no Sinesp (o resto é "município
# não informado"), ou a no máximo 5 casos dele; acima disso, os municípios ficam sem o dado
ruins, nulos = [], 0
for uf, d in arquivos_mun.items():
    for k, (_, _, evs) in IND_MUN.items():
        for j, a in enumerate(d["anos"]):
            vals = [m["valores"][k][j] for m in d["municipios"] if not sem_sinesp(m)]
            if any(v is None for v in vals):
                nulos += 1
                if not all(v is None for v in vals):
                    ruins.append(f"{uf} {k} {a}: parte nula")
                continue
            total = sum(sum(sinesp_uf[uf][ev][str(a)]) for ev in evs if ev in sinesp_uf[uf])
            soma = sum(vals)
            if soma > total or total - soma > max(0.05 * total, 5):
                ruins.append(f"{uf} {k} {a}: {soma} de {total}")
teste("soma dos municípios = 95% a 100% do total do estado (ou até 5 casos a menos)", not ruins,
      f"{len(ruins)} diferenças: {ruins[:5]}" if ruins else f"conferido; {nulos} estado-ano-indicador sem dado por município")
# População: a soma dos municípios é a do estado (mesma tabela do IBGE)
pop_e = {u["sigla"]: u for u in est["ufs"]}
difs = []
for uf, d in arquivos_mun.items():
    for j, a in enumerate(d["anos"]):
        if a in est["anos"]:
            pe = pop_e[uf]["populacao"][est["anos"].index(a)]
            if abs(d["estado"]["populacao"][j] / pe - 1) > 0.001:
                difs.append(f"{uf} {a}")
teste("população somada dos municípios = população do estado (até 0,1%)", not difs, f"diferentes: {difs[:5]}" if difs else "iguais")
grandes = json.loads((PASTA_MUN / "grandes.json").read_text())
esperados = sum(1 for d in arquivos_mun.values() for m in d["municipios"] if m["populacao"][-1] >= MINIMO_GRANDES)
teste(f"municípios com {MINIMO_GRANDES:,} habitantes ou mais".replace(",", "."),
      len(grandes["municipios"]) == esperados and all(m["populacao"][-1] >= MINIMO_GRANDES for m in grandes["municipios"]),
      f"{len(grandes['municipios'])} municípios")
# Índice da busca: cada município uma vez, com o nome e o estado dos arquivos por estado
indice = json.loads((PASTA_MUN / "indice.json").read_text())
nos_arquivos = {(m["cod"], m["nome"], uf) for uf, d in arquivos_mun.items() for m in d["municipios"]}
teste("índice da busca = todos os municípios, cada um uma vez",
      len(indice) == len(nos_arquivos) and {(c, n, u) for n, u, c, _ in indice} == nos_arquivos,
      f"{len(indice)} no índice, {len(nos_arquivos)} nos arquivos")
# Conferência com o ISP: homicídio doloso da capital do RJ no Sinesp e no ISP
rio = next(m for m in arquivos_mun["RJ"]["municipios"] if m["cod"] == "3304557")
mostrar(f"INFO    capital do RJ, homicídio doloso no Sinesp: "
        f"{dict(zip(arquivos_mun['RJ']['anos'], rio['valores']['homicidio']))}")

mostrar("\n13. Comparação com outras fontes\n")
comp = json.loads((RAIZ / "dados" / "comparacao.json").read_text())
val = {u["sigla"]: u["valores"] for u in [*est["ufs"], est["brasil"]]}


def comparar(fonte: dict, k: str, k_fonte: str | None = None):
    """[(uf, ano, site, fonte, diferença)] onde os dois têm número."""
    for uf, d in fonte.items():
        for a, f in (d[k_fonte] if k_fonte else d).items():
            v = val[uf][k][anos_uf.index(int(a))] if int(a) in anos_uf else None
            if v is not None and f:
                yield uf, int(a), v, f, v / f - 1


pct = lambda x: f"{x:+.1%}".replace(".", ",")
for nome, fonte, kf, limite in (("Anuário do Fórum", comp["anuario"], "mvi", 0.05), ("registros de óbito do Ministério da Saúde", comp["saude"], None, 0.10)):
    linhas = list(comparar(fonte, "mvi", kf))
    br_ = [l for l in linhas if l[0] == "BR"]
    teste(f"mortes violentas no Brasil: site perto do {nome}" if kf else f"mortes violentas no Brasil: site perto dos {nome}",
          len(br_) >= 7 and all(abs(l[4]) <= limite for l in br_), "; ".join(f"{a}: {pct(d)}" for _, a, _, _, d in br_))
ufs_ = [l for l in comparar(comp["anuario"], "homicidio", "homicidio") if l[0] not in ("BR", "RJ")]
longe = [f"{u} {a}: {v} x {f}" for u, a, v, f, d in ufs_ if abs(d) > 0.15 and abs(v - f) > 10]
teste("homicídio doloso de cada estado em 2024 e 2025: até 15% do Anuário (menos o RJ, que conta diferente)", not longe,
      f"longe: {longe}" if longe else f"{len(ufs_)} comparações; {sum(abs(d) <= 0.02 for *_, d in ufs_)} com diferença de até 2%")
for k in ("latrocinio", "morte_intervencao", "roubo_veiculo", "furto_veiculo", "roubo_carga", "estupro", "desaparecidos", "armas"):
    ls = list(comparar(comp["anuario"], k, k))
    br_ = [l for l in ls if l[0] == "BR"]
    longe = [f"{u} {a} ({pct(d)})" for u, a, v, f, d in ls if u != "BR" and abs(d) > 0.15 and abs(v - f) > 10]
    teste(f"{est['indicadores'][k]['nome']}: Brasil até 10% do Anuário", all(abs(l[4]) <= 0.10 for l in br_),
          "; ".join(f"{a}: {pct(d)}" for _, a, _, _, d in br_) + f". Estados a mais de 15%: {', '.join(longe) or 'nenhum'}")

# Mapa da Segurança Pública, do Ministério da Justiça: mesma base do site (Sinesp), extraída em 25/02/2026.
# Mostra se o site leu e somou certo; as diferenças são revisões que os estados fizeram depois.
mapa = [(k, *l) for k in comp["mapa"]["BR"] for l in comparar(comp["mapa"], k, k)]
br_ = [l for l in mapa if l[1] == "BR"]
maior = max(br_, key=lambda l: abs(l[5]))
teste("Mapa do Ministério da Justiça: todos os totais do Brasil até 5%", len(br_) >= 18 and abs(maior[5]) <= 0.05,
      f"{len(br_)} totais; maior diferença: {est['indicadores'][maior[0]]['nome']} {maior[2]}, {pct(maior[5])}")
ufs_ = [l for l in mapa if l[1] != "BR"]
iguais, perto = sum(l[3] == l[4] for l in ufs_), sum(abs(l[5]) <= 0.05 for l in ufs_)
longe = [f"{est['indicadores'][k]['nome']} {u} {a} ({v} x {f})" for k, u, a, v, f, d in ufs_ if abs(d) > 0.15 and abs(v - f) > 10]
teste("Mapa do Ministério da Justiça: ao menos 90% dos números por estado até 5%", perto >= 0.9 * len(ufs_),
      f"{len(ufs_)} comparações; {iguais} iguais; {perto} até 5%. A mais de 15%: {', '.join(longe) or 'nenhum'}")

# Gasto: o Anuário usa a despesa empenhada, em reais de dezembro de 2025; aqui ela volta ao valor da época.
# O site usa a liquidada, da mesma declaração (DCA), por isso é menor.
from montar_base import ipca_numero_indice  # noqa: E402
indice = ipca_numero_indice()[0]
gastos = [(SIGLAS[c], a, g, comp["anuario_gasto"][SIGLAS[c]][a] * indice[f"{a}12"] / indice["202512"])
          for c, v in guf.items() for a, g in v.items() if a in comp["anuario_gasto"][SIGLAS[c]]]
longe = [f"{u} {a} ({pct(g['empenhada'] / x - 1)})" for u, a, g, x in gastos if u != "MG" and abs(g["empenhada"] / x - 1) > 0.001]
teste("gasto dos estados com segurança: despesa empenhada na declaração ao Tesouro = Anuário (até 0,1%, menos MG)", not longe,
      f"diferentes: {', '.join(longe)}" if longe else f"{sum(u != 'MG' for u, *_ in gastos)} estados e anos iguais, de 2021 a 2025", aviso=True)
mg = [(a, g["empenhada"] - x, g["inativos"]) for u, a, g, x in gastos if u == "MG"]
teste("gasto de MG: o que o Anuário tira como previdência = aposentadorias separadas pelo site (até 10%)",
      len(mg) == 5 and all(0.98 <= p / i <= 1.10 for _, p, i in mg),
      "; ".join(f"{a}: {p / 1e9:.2f} x {i / 1e9:.2f} bi".replace(".", ",") for a, p, i in mg))
fora = [f"{u} {a} ({pct(g['dca'] / g['empenhada'] - 1)})" for u, a, g, _ in gastos if not -0.20 <= g["dca"] / g["empenhada"] - 1 <= 0.0001]
teste("despesa liquidada (a do site) até 20% abaixo da empenhada, e nunca acima", not fora,
      f"fora: {fora}" if fora else "no país: " + "; ".join(
          f"{a}: {pct(sum(g['dca'] for _, b, g, _ in gastos if b == a) / sum(g['empenhada'] for _, b, g, _ in gastos if b == a) - 1)}"
          for a in sorted({a for _, a, *_ in gastos})))

mostrar(f"\n{len(falhas)} teste(s) falharam" + (": " + "; ".join(falhas) if falhas else "."))
mostrar(f"{len(avisos)} aviso(s) sobre a fonte" + (": " + "; ".join(avisos) if avisos else "."))
cabecalho = [
    "Conferência dos dados do site Segurança pública no Brasil",
    f"Gerada em {date.today():%d/%m/%Y}, com crimes até {meses[-1][5:]}/{meses[-1][:4]} "
    f"e gasto até {gasto['anos'][-1]['ano']}. Refeita por scripts/testar_dados.py a cada atualização.",
    "OK = conferido; AVISO = inconsistência da própria fonte, que não impede a publicação;",
    "FALHOU = erro que impede a publicação. Explicação de cada teste: metodologia.html.",
    "",
]
(SITE.parent / "conferencia.txt").write_text("\n".join(cabecalho + relatorio) + "\n", encoding="utf-8")
sys.exit(1 if falhas else 0)
