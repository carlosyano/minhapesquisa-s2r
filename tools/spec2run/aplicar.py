"""3.0-b (B4): aplica por código os deltas ADDED/MODIFIED/REMOVED de um pacote nos arquivos normativos.

Regra de ouro: o código só aplica o que consegue localizar e o que veio como texto inequívoco. O que não alcança (texto
descritivo, item não encontrado, achado em mais de um lugar, trecho que não confere) vira erro na conferência do pacote
(para o PO ver no chat) e linha do relatório, nunca um palpite. Nada aqui escreve no repositório: devolve textos novos e
um relatório; quem grava é o PR normativo.

Duas formas de delta que o código aplica:
- texto completo do item (ADDED, ou MODIFIED que reescreve o item inteiro): continuação indentada do delta, a primeira
  linha é o título do item no formato do arquivo (ex.: `CA-103 — título`);
- MODIFIED por trechos: pares `ANTES:` / `DEPOIS:`. ANTES é copiado do recorte, caractere por caractere, e tem que
  aparecer uma única vez no item. Serve para mudar uma linha de tabela, um item de lista ou uma frase de um item grande.
REMOVED apaga o item; o texto do delta é o motivo.

Dado do piloto (não regra do produto), em `pacote.aplicacao` do config.json:
- `ids_definitivos`: prefixo provisório → prefixo definitivo (ex.: NCA → CA). Sem entrada, o tipo não aceita ADDED;
- `localizadores`: como achar o item de cada tipo de ID. `inicio` é uma regex com `{id}` (ou `{n}`, só o número);
  `fim` é `vazia` (até a linha em branco), `linha` (item de uma linha, como linha de tabela) ou `ate` (até um título que
  casa com `fim_regex` e vem depois de linha em branco). O mesmo prefixo pode ter localizadores em mais de um arquivo.
"""
from __future__ import annotations

import os
import re

from . import core


class ErroAplicar(core.ErroFL):
    pass


def configurado(cfg: dict) -> bool:
    return bool((((cfg or {}).get("pacote") or {}).get("aplicacao") or {}).get("localizadores"))


def _config(cfg: dict) -> dict:
    ap = ((cfg or {}).get("pacote") or {}).get("aplicacao") or {}
    if not ap.get("localizadores"):
        raise ErroAplicar("o config.json não tem `pacote.aplicacao.localizadores`: sem isso o código não sabe onde cada item mora "
                          "nos arquivos normativos")
    return ap


def prefixos_extras(cfg: dict, ids: dict) -> list:
    """Prefixos de ID com localizador que não são os quatro tipos padrão (FL, RISCO, DEC...): o delta também os endereça."""
    padrao = {p for k in ("requisito", "criterio", "erro", "regra") for p in (ids.get(k) or [])}
    ap = ((cfg or {}).get("pacote") or {}).get("aplicacao") or {}
    return sorted({p for l in ap.get("localizadores") or [] for p in l["prefixos"]} - padrao)


def _prefixo(id_: str) -> str:
    return id_.rsplit("-", 1)[0]


def _locs(ap: dict, id_: str) -> list:
    return [l for l in ap["localizadores"] if _prefixo(id_) in l["prefixos"]]


def _re_inicio(loc: dict, id_: str) -> re.Pattern:
    n = id_.rsplit("-", 1)[-1]
    return re.compile(loc["inicio"].replace("{id}", re.escape(id_)).replace("{n}", re.escape(n)))


def _fim(linhas: list, n: int, loc: dict) -> int:
    modo = loc.get("fim", "vazia")
    if modo == "linha":
        return n + 1
    rx = re.compile(loc["fim_regex"]) if modo == "ate" else None
    f = n + 1
    while f < len(linhas):
        if rx is not None:
            if rx.match(linhas[f]) and not linhas[f - 1].strip():      # só um título depois de linha em branco encerra o item
                break
        elif not linhas[f].strip():
            break
        f += 1
    if rx is not None:
        while f > n + 1 and not linhas[f - 1].strip():     # a linha em branco antes do próximo título não é do item
            f -= 1
    return f


def _blocos(linhas: list, loc: dict, id_: str) -> list:
    """(início, fim) de cada lugar onde o item aparece; `fim` exclusivo."""
    rx = _re_inicio(loc, id_)
    return [(n, _fim(linhas, n, loc)) for n, l in enumerate(linhas) if rx.match(l)]


def blocos_do_id(texto: str, id_: str, cfg: dict, arquivo: str | None = None) -> list:
    """Para o recorte: os lugares em que o item mora neste arquivo, com o texto exato (sem alterar uma vírgula)."""
    if not configurado(cfg):
        return []
    ap = _config(cfg)
    linhas = texto.split("\n")
    out = []
    for loc in _locs(ap, id_):
        if arquivo and loc["arquivo"] != arquivo:
            continue
        for a, b in _blocos(linhas, loc, id_):
            out.append((loc["arquivo"], a + 1, b, "\n".join(linhas[a:b])))
    return out


# ----------------------------------------------------------------------------- interpretação do texto do delta
_RE_PAR = re.compile(r"^(ANTES|DEPOIS):[ \t]?(.*)$")


def _pares(txt: str) -> list | None:
    """`ANTES:` / `DEPOIS:` alternados, cada um podendo ter várias linhas. None se o texto não tem essa forma."""
    campos, atual = [], None
    for l in txt.split("\n"):
        m = _RE_PAR.match(l)
        if m:
            atual = [m.group(1), [m.group(2)]]
            campos.append(atual)
        elif atual is not None:
            atual[1].append(l)
        elif l.strip():
            return None
    if not campos or len(campos) % 2 or any(c[0] != ("ANTES" if k % 2 == 0 else "DEPOIS") for k, c in enumerate(campos)):
        return None
    campos = [(t, "\n".join(v).strip("\n")) for t, v in campos]
    return [(campos[k][1], campos[k + 1][1]) for k in range(0, len(campos), 2)]


def interpretar(op: str, id_: str, txt: str, loc: dict, mapa: dict | None = None):
    """('completo', corpo) | ('pares', [(antes, depois)]) | ('motivo', txt) | ('erro', mensagem)."""
    if op == "REMOVED":
        return ("motivo", txt)
    alvo = (mapa or {}).get(id_, id_) if op == "ADDED" else id_
    primeira = txt.split("\n")[0]
    if _re_inicio(loc, alvo).match(primeira) or _re_inicio(loc, id_).match(primeira):
        return ("completo", txt)
    if op == "MODIFIED":
        pares = _pares(txt)
        if pares and all(a.strip() and d.strip() for a, d in pares):
            return ("pares", pares)
    ex = loc.get("exemplo") or "o título do item como está no arquivo"
    if op == "ADDED":
        return ("erro", f"ADDED {id_}: escreva o item completo, começando pelo título no formato do arquivo (ex.: «{ex}»), "
                        "com o texto em linhas indentadas com 2 espaços sob a linha do delta")
    return ("erro", f"MODIFIED {id_}: descrição do que mudar não serve. Use `ANTES:`/`DEPOIS:` (trecho copiado do recorte, caractere por "
                    f"caractere, e o trecho novo) ou o item inteiro como ficaria, começando por «{ex}»")


def validar_forma(op: str, id_: str, txt: str, cfg: dict, ids: dict) -> str | None:
    """Conferência sem repositório: mensagem de erro para o chat, ou None."""
    if not configurado(cfg):
        return None
    ap = _config(cfg)
    defs = ap.get("ids_definitivos") or {}
    if op == "ADDED":
        dest = defs.get(_prefixo(id_))
        if not dest:
            aceitos = ", ".join(sorted(defs)) or "nenhum"
            return (f"ADDED {id_}: o prefixo {_prefixo(id_)} não é de um tipo de item deste repositório (o ID definitivo mantém o tipo do "
                    f"provisório). Prefixos provisórios aceitos: {aceitos}; veja a tabela do recorte")
        locs = _locs(ap, f"{dest}-0")
        if not locs:
            return f"ADDED {id_}: não há localizador para {dest}"
        mapa = {id_: f"{dest}-000"}
    else:
        locs = _locs(ap, id_)
        mapa = {}
        if not locs:
            return f"{op} {id_}: o config não tem localizador para esse tipo de ID"
    res = [interpretar(op, id_, txt, l, mapa) for l in locs]
    if any(r[0] != "erro" for r in res):
        return None
    return res[0][1]


# ----------------------------------------------------------------------------- aplicação
def _mapa_ids(ap: dict, textos: dict, deltas: list) -> dict:
    """Provisório → definitivo: o próximo número livre do prefixo, olhando todo o texto normativo (inclusive menções)."""
    defs = ap.get("ids_definitivos") or {}
    todo = "\n".join(textos.values())
    mapa, usados = {}, {}
    for op, i, _ in sorted((d for d in deltas if d[0] == "ADDED"), key=lambda d: d[1]):
        dest = defs.get(_prefixo(i))
        if not dest:
            continue
        if dest not in usados:
            nums = [int(x) for x in re.findall(rf"\b{re.escape(dest)}-(\d+)", todo)]
            usados[dest] = max(nums) if nums else 0
        usados[dest] += 1
        mapa[i] = f"{dest}-{usados[dest]:03d}"
    return mapa


def _renomear(txt: str, mapa: dict) -> str:
    for a in sorted(mapa, key=len, reverse=True):
        txt = re.sub(rf"(?<![A-Za-z0-9]){re.escape(a)}\b", mapa[a], txt)
    return txt


def _id_da_linha(linha: str, pref: str) -> str:
    return re.search(rf"{re.escape(pref)}-\d+", linha).group(0)


def aplicar(textos: dict, deltas: list, cfg: dict) -> tuple[dict, list, dict]:
    """`textos`: {arquivo: conteúdo}. Devolve (textos novos, relatório, mapa de IDs provisório→definitivo).
    Cada linha do relatório: {op, id, status, motivo, arquivo, linha}; status APLICADO ou NAO_APLICADO."""
    ap = _config(cfg)
    mapa = _mapa_ids(ap, textos, deltas)
    novos = {a: t.split("\n") for a, t in textos.items()}
    rel = []

    def nao(op, i, motivo, arq=None):
        rel.append({"op": op, "id": i, "status": "NAO_APLICADO", "motivo": motivo, "arquivo": arq, "linha": None})

    def ok(op, i, arq, linha, motivo=""):
        rel.append({"op": op, "id": i, "status": "APLICADO", "motivo": motivo, "arquivo": arq, "linha": linha})

    for op, i, txt in deltas:
        alvo = mapa.get(i, i) if op == "ADDED" else i
        locs = _locs(ap, alvo)
        if not locs:
            nao(op, i, "o config não tem localizador para esse tipo de ID (ou, em ADDED, não diz em que tipo de item o provisório se "
                       "transforma): fica para a propagação por IA ou à mão")
            continue
        if op == "ADDED" and len(locs) > 1:
            nao(op, i, "o tipo mora em mais de um arquivo: o código não escolhe onde o item novo entra")
            continue
        a = b = None
        if op != "ADDED":
            achados = []
            for l in locs:
                if l["arquivo"] in novos:
                    achados += [(l, x, y) for x, y in _blocos(novos[l["arquivo"]], l, i)]
            if len(achados) != 1:
                nao(op, i, "item não encontrado nos arquivos normativos" if not achados else
                    f"item aparece em {len(achados)} lugares: ambíguo")
                continue
            loc, a, b = achados[0]
        else:
            loc = locs[0]
        arq = loc["arquivo"]
        if arq not in novos:
            nao(op, i, f"arquivo {arq} não foi lido", arq)
            continue
        linhas = novos[arq]
        tipo, dado = interpretar(op, i, _renomear(txt, mapa), loc, mapa)
        if tipo == "erro":
            nao(op, i, dado.split(": ", 1)[1], arq)
            continue
        if op == "REMOVED":
            if loc.get("fim", "vazia") != "linha" and b < len(linhas) and not linhas[b].strip():
                b += 1
            del linhas[a:b]
            ok(op, i, arq, a + 1)
        elif op == "MODIFIED" and tipo == "completo":
            corpo = dado.split("\n")
            if len(corpo) == 1 and b - a > 1:
                nao(op, i, f"o item atual tem {b - a} linhas e o texto novo tem 1: provável texto achatado; escreva o item completo em linhas", arq)
                continue
            linhas[a:b] = corpo
            ok(op, i, arq, a + 1)
        elif op == "MODIFIED":
            bloco = "\n".join(linhas[a:b])
            erro = None
            for antes, depois in dado:
                n = bloco.count(antes)
                if n != 1:
                    erro = (f"o trecho ANTES «{antes[:60]}…» " + ("não aparece no item (copie do recorte, caractere por caractere)" if n == 0
                                                                  else f"aparece {n} vezes no item: aumente o trecho até ser único"))
                    break
                bloco = bloco.replace(antes, depois, 1)
            if erro:
                nao(op, i, erro, arq)
                continue
            linhas[a:b] = bloco.split("\n")
            ok(op, i, arq, a + 1, f"{len(dado)} trecho(s)")
        else:  # ADDED
            pref = _prefixo(alvo)
            rx_qualquer = re.compile(loc["inicio"].replace("{id}", rf"{re.escape(pref)}-\d+").replace("{n}", r"\d+"))
            ult = [n for n, l in enumerate(linhas) if rx_qualquer.match(l)]
            if not ult:
                nao(op, i, f"não há nenhum item {pref}- no arquivo para servir de ponto de inserção", arq)
                continue
            maior = max(ult, key=lambda n: int(_id_da_linha(linhas[n], pref).rsplit("-", 1)[1]))   # depois do item de MAIOR número, não do último do arquivo
            fim = _blocos(linhas, loc, _id_da_linha(linhas[maior], pref))[-1][1]
            corpo = dado.split("\n")
            linhas[fim:fim] = corpo if loc.get("fim") == "linha" else [""] + corpo
            ok(op, i, arq, fim + 1, f"entrou como {alvo}")
    return {a: "\n".join(l) for a, l in novos.items()}, rel, mapa


def relatorio_md(rel: list, mapa: dict) -> str:
    ap = [r for r in rel if r["status"] == "APLICADO"]
    na = [r for r in rel if r["status"] != "APLICADO"]
    t = [f"# Aplicação dos deltas por código\n\nAplicados: {len(ap)}. Não aplicados: {len(na)}.\n"]
    if mapa:
        t.append("## IDs definitivos dos itens novos\n" + "\n".join(f"- {a} → {b}" for a, b in sorted(mapa.items())) + "\n")
    if na:
        t.append("## Não aplicados (o código não alcança)\n" + "\n".join(f"- {r['op']} {r['id']}: {r['motivo']}" for r in na) + "\n")
    if ap:
        t.append("## Aplicados\n" + "\n".join(f"- {r['op']} {r['id']} em {r['arquivo']} (linha {r['linha']})" +
                                           (f", {r['motivo']}" if r["motivo"] else "") for r in ap) + "\n")
    return "\n".join(t)


def ler_arquivos(repo: str, cfg: dict) -> dict:
    from . import pacote
    ap = _config(cfg)
    textos = {}
    for l in ap["localizadores"]:
        a = l["arquivo"]
        if a not in textos:
            c = pacote._caminho_seguro(repo, a)
            if c is None or not os.path.isfile(c):
                raise ErroAplicar(f"arquivo normativo {a} não existe no repositório")
            textos[a] = open(c, encoding="utf-8").read()
    return textos


def aplicar_do_pacote(texto: str, repo: str, cfg: dict) -> dict:
    """Confere o pacote contra o repositório e aplica os deltas em cópias dos arquivos normativos (nada é gravado)."""
    from . import pacote
    res = pacote.conferir(texto, repo, cfg)
    if not res.ok:
        raise core.ErroFL("o pacote não passou na conferência; corrija antes de aplicar:\n" + res.texto())
    p, _ = pacote.ler_pacote(texto)
    deltas = pacote._ler_deltas(p, core.ids_de(cfg), [], cfg)
    textos = ler_arquivos(repo, cfg)
    novos, rel, mapa = aplicar(textos, deltas, cfg)
    return {"antes": textos, "depois": novos, "relatorio": rel, "mapa": mapa, "hash": res.hash}
