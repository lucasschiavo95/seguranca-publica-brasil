"""Gera site/metodologia.html a partir de METODOLOGIA.md.

Converte só o pedaço de Markdown que o documento usa: títulos, parágrafos, listas (com um
nível de sublista), tabelas, blocos de código, negrito, código e links. Assim o texto fica
num lugar só e não é preciso instalar nada.
"""

import html
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


def inline(texto: str) -> str:
    t = html.escape(texto, quote=False)
    t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
    t = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", lambda m: f'<a href="{html.escape(m[2])}">{m[1]}</a>', t)
    return t


def ancora(texto: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def lista(linhas: list[str]) -> str:
    """Lista com itens que começam em '- ' ou 'N. ', continuação recuada e sublistas '- ' recuadas."""
    ordenada = bool(re.match(r"\d+\. ", linhas[0]))
    itens: list[dict] = []
    for l in linhas:
        if re.match(r"(- |\d+\. )", l):
            itens.append({"texto": re.sub(r"^(- |\d+\. )", "", l), "sub": []})
        elif re.match(r"\s+- ", l):
            itens[-1]["sub"].append(l.strip()[2:])
        elif itens[-1]["sub"]:
            itens[-1]["sub"][-1] += " " + l.strip()
        else:
            itens[-1]["texto"] += " " + l.strip()
    tag = "ol" if ordenada else "ul"
    partes = []
    for it in itens:
        sub = "".join(f"<li>{inline(s)}</li>" for s in it["sub"])
        partes.append(f"<li>{inline(it['texto'])}{f'<ul>{sub}</ul>' if sub else ''}</li>")
    return f"<{tag}>{''.join(partes)}</{tag}>"


def tabela(linhas: list[str]) -> str:
    celulas = lambda l: [c.strip() for c in l.strip().strip("|").split("|")]
    cab, corpo = celulas(linhas[0]), [celulas(l) for l in linhas[2:]]
    th = "".join(f"<th>{inline(c)}</th>" for c in cab)
    trs = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in corpo)
    return f'<div class="rolagem"><table><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>'


def converter(md: str) -> tuple[str, str, list[tuple[str, str]]]:
    linhas = md.splitlines()
    saida, secoes, titulo = [], [], ""
    i = 0
    while i < len(linhas):
        l = linhas[i]
        if not l.strip():
            i += 1
            continue
        if l.startswith("```"):
            j = i + 1
            while not linhas[j].startswith("```"):
                j += 1
            saida.append(f"<pre tabindex=\"0\"><code>{html.escape(chr(10).join(linhas[i + 1:j]))}</code></pre>")
            i = j + 1
            continue
        bloco = []
        while i < len(linhas) and linhas[i].strip() and not linhas[i].startswith("```"):
            bloco.append(linhas[i])
            i += 1
        primeira = bloco[0]
        if primeira.startswith("# "):
            titulo = primeira[2:]
            saida.append(f"<h1>{inline(titulo)}</h1>")
        elif primeira.startswith("## "):
            nome = primeira[3:]
            secoes.append((ancora(nome), nome))
            saida.append(f'<h2 id="{ancora(nome)}">{inline(nome)}</h2>')
        elif primeira.startswith("|"):
            saida.append(tabela(bloco))
        elif primeira.startswith("    "):
            saida.append(f"<pre tabindex=\"0\"><code>{html.escape(chr(10).join(b[4:] for b in bloco))}</code></pre>")
        elif re.match(r"(- |\d+\. )", primeira):
            saida.append(lista(bloco))
        else:
            saida.append(f"<p>{inline(' '.join(b.strip() for b in bloco))}</p>")
    return titulo, "\n".join(saida), secoes


def gerar() -> None:
    titulo, corpo, secoes = converter((RAIZ / "METODOLOGIA.md").read_text())
    indice = "".join(f'<li><a href="#{a}">{html.escape(n)}</a></li>' for a, n in secoes)
    pagina = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Metodologia: {html.escape(titulo.lower())} · Segurança pública no Brasil</title>
  <meta name="description" content="Como são calculados os números do dashboard de segurança pública do Brasil e do RJ: fontes, indicadores, municípios, população, fórmulas e a conferência dos dados.">
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23245c86'/%3E%3Cpath d='M7 23V15M13 23V9M19 23V12M25 23V6' stroke='white' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E">
  <link rel="canonical" href="https://segurancapublicabr.vercel.app/metodologia.html">
  <meta property="og:title" content="Metodologia: como os dados são calculados">
  <meta property="og:description" content="De onde vêm os números de segurança pública do site, como cada um é calculado e como foram conferidos com outras fontes.">
  <meta property="og:type" content="article">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:site_name" content="Segurança pública no Brasil">
  <meta property="og:url" content="https://segurancapublicabr.vercel.app/metodologia.html">
  <meta property="og:image" content="https://segurancapublicabr.vercel.app/compartilhar.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="apple-touch-icon" href="icone-180.png">
  <link rel="stylesheet" href="estilo.css">
</head>
<body>
  <a class="pular" href="#conteudo">Pular para o conteúdo</a>
  <header class="topo">
    <div class="topo-dentro">
      <a class="marca" href="./">Segurança pública no Brasil</a>
      <nav aria-label="Seções">
        <a href="./">Brasil</a>
        <a href="./#municipios">Municípios</a>
        <a href="metodologia.html" aria-current="page">Metodologia</a>
      </nav>
    </div>
  </header>
  <main id="conteudo" class="doc" tabindex="-1">
{corpo}
  </main>
  <footer class="rodape">
    <p>Este texto é gerado a partir de <code>METODOLOGIA.md</code>, no <a href="https://github.com/lucasschiavo95/seguranca-publica-brasil">repositório do projeto</a>. Encontrou um erro? <a href="https://github.com/lucasschiavo95/seguranca-publica-brasil/issues/new/choose">Abra um aviso no GitHub</a>. <a href="./">Voltar ao dashboard</a>.</p>
  </footer>
  <script src="js/menu.js"></script>
</body>
</html>
"""
    pagina = pagina.replace("</h1>", f'</h1>\n<ul class="indice-doc" aria-label="Seções">{indice}</ul>', 1)
    (RAIZ / "site" / "metodologia.html").write_text(pagina)


if __name__ == "__main__":
    gerar()
