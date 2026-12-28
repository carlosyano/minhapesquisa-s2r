"""3.0-b (B4): aplica por código os deltas ADDED/MODIFIED/REMOVED de um pacote nos arquivos normativos.

Regra de ouro: o código só aplica o que consegue localizar e o que veio como TEXTO COMPLETO do item. O que não alcança
(texto descritivo, ID sem localizador, item achado em mais de um lugar) vira uma linha do relatório, nunca um palpite.
Nada aqui escreve no repositório: devolve textos novos e um relatório; quem grava é o PR normativo.

O que é dado do piloto (e não regra do produto) fica em `pacote.aplicacao` do config.json:
- `ids_definitivos`: prefixo provisório → prefixo definitivo (ex.: NCA → CA);
- `localizadores`: como achar o item de cada tipo de ID em cada arquivo (`inicio` é uma regex com `{id}`;
  `fim` é `vazia` = vai até a linha em branco, ou `linha` = o item é uma linha só, como a linha de tabela).
"""
from __future__ import annotations

import os
import re

from . import core, pacote


class ErroAplicar(core.ErroFL):
    pass


def _config(cfg: dict) -> dict:
    ap = ((cfg or {}).get("pacote") or {}).get("aplicacao") or {}
    if not ap.get("localizadores"):
        raise ErroAplicar("o config.json não tem `pacote.aplicacao.localizadores`: sem isso o código não sabe onde cada item mora "
                          "nos arquivos normativos")
    return ap


def _loc_do_id(ap: dict, id_: str) -> dict | None:
    pref = id_.split("-")[0]
    for l in ap["localizadores"]:
        if pref in l["prefixos"]:
            return l
    return None


def _re_inicio(loc: dict, id_: str) -> re.Pattern:
    return re.compile(loc["inicio"].replace("{id}", re.escape(id_)))


def _blocos(linhas: list, loc: dict, id_: str) -> list:
    """(início, fim) de cada lugar onde o item aparece; `fim` exclusivo."""
    rx = _re_inicio(loc, id_)
    out = []
    for n, l in enumerate(linhas):
        if rx.match(l):
            if loc.get("fim") == "linha":
                out.append((n, n + 1))
            else:
                f = n + 1
                while f < len(linhas) and linhas[f].strip():
                    f += 1
                out.append((n, f))
    return out


def _mapa_ids(ap: dict, textos: dict, deltas: list) -> dict:
    """Provisório → definitivo: o próximo número livre do prefixo, olhando todo o texto normativo (inclusive menções)."""
    defs = ap.get("ids_definitivos") or {}
    todo = "\n".join(textos.values())
    mapa, usados = {}, {}
    for op, i, _ in sorted((d for d in deltas if d[0] == "ADDED"), key=lambda d: d[1]):
        pp, num = i.rsplit("-", 1)
        dest = defs.get(pp)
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
        txt = re.sub(rf"\b{re.escape(a)}\b", mapa[a], txt)
    return txt


def aplicar(textos: dict, deltas: list, cfg: dict) -> tuple[dict, list, dict]:
    """`textos`: {arquivo: conteúdo}. Devolve (textos novos, relatório, mapa de IDs provisório→definitivo).
    Cada linha do relatório: {op, id, status, motivo, arquivo, linha}; status APLICADO ou NAO_APLICADO."""
    ap = _config(cfg)
    mapa = _mapa_ids(ap, textos, deltas)
    novos = {a: t.split("\n") for a, t in textos.items()}
    rel = []

    def nao(op, i, motivo, arq=None):
        rel.append({"op": op, "id": i, "status": "NAO_APLICADO", "motivo": motivo, "arquivo": arq, "linha": None})

    for op, i, txt in deltas:
        loc = _loc_do_id(ap, mapa.get(i, i) if op == "ADDED" else i)
        if loc is None:
            nao(op, i, "o config não tem localizador para esse tipo de ID (por exemplo fluxo FL ou Risco): fica para a propagação por IA ou à mão")
            continue
        arq = loc["arquivo"]
        if arq not in novos:
            nao(op, i, f"arquivo {arq} não foi lido", arq)
            continue
        linhas = novos[arq]
        if op == "REMOVED":
            bl = _blocos(linhas, loc, i)
            if len(bl) != 1:
                nao(op, i, "item não encontrado" if not bl else f"item aparece em {len(bl)} lugares: ambíguo", arq)
                continue
            a, b = bl[0]
            if loc.get("fim") != "linha" and b < len(linhas) and not linhas[b].strip():
                b += 1
            del linhas[a:b]
            rel.append({"op": op, "id": i, "status": "APLICADO", "motivo": "", "arquivo": arq, "linha": a + 1})
            continue
        novo_id = mapa.get(i, i) if op == "ADDED" else i
        corpo = _renomear(txt, mapa).split("\n")
        if not _re_inicio(loc, novo_id).match(corpo[0]):
            nao(op, i, f"o texto do delta não é o item completo (deveria começar como «{loc['exemplo']}»): é descritivo; "
                       "o código não adivinha o que mudar" if loc.get("exemplo") else
                       "o texto do delta não é o item completo no formato do arquivo: é descritivo; o código não adivinha o que mudar", arq)
            continue
        if op == "MODIFIED":
            bl = _blocos(linhas, loc, i)
            if len(bl) != 1:
                nao(op, i, "item não encontrado" if not bl else f"item aparece em {len(bl)} lugares: ambíguo", arq)
                continue
            a, b = bl[0]
            if len(corpo) == 1 and b - a > 1:
                nao(op, i, f"o item atual tem {b - a} linhas e o texto novo tem 1: provável texto achatado; escreva o item completo em linhas", arq)
                continue
            linhas[a:b] = corpo
            rel.append({"op": op, "id": i, "status": "APLICADO", "motivo": "", "arquivo": arq, "linha": a + 1})
            continue
        # ADDED: depois do último item do mesmo tipo, que é o de maior número no arquivo
        pref = novo_id.split("-")[0]
        rx_qualquer = re.compile(loc["inicio"].replace("{id}", rf"{re.escape(pref)}-\d+"))
        ult = [n for n, l in enumerate(linhas) if rx_qualquer.match(l)]
        if not ult:
            nao(op, i, f"não há nenhum item {pref}- no arquivo para servir de ponto de inserção", arq)
            continue
        b = _blocos(linhas, loc, _id_da_linha(linhas[ult[-1]], pref))[-1][1]
        ins = corpo if loc.get("fim") == "linha" else [""] + corpo
        linhas[b:b] = ins
        rel.append({"op": op, "id": i, "status": "APLICADO", "motivo": f"entrou como {novo_id}", "arquivo": arq, "linha": b + 1})
    return {a: "\n".join(l) for a, l in novos.items()}, rel, mapa


def _id_da_linha(linha: str, pref: str) -> str:
    return re.search(rf"{re.escape(pref)}-\d+", linha).group(0)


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


def aplicar_do_pacote(texto: str, repo: str, cfg: dict) -> dict:
    """Confere o pacote contra o repositório e aplica os deltas em cópias dos arquivos normativos (nada é gravado)."""
    res = pacote.conferir(texto, repo, cfg)
    if not res.ok:
        raise core.ErroFL("o pacote não passou na conferência; corrija antes de aplicar:\n" + res.texto())
    p, _ = pacote.ler_pacote(texto)
    deltas = pacote._ler_deltas(p, core.ids_de(cfg), [])
    ap = _config(cfg)
    textos = {}
    for l in ap["localizadores"]:
        a = l["arquivo"]
        if a not in textos:
            c = pacote._caminho_seguro(repo, a)
            if c is None or not os.path.isfile(c):
                raise ErroAplicar(f"arquivo normativo {a} não existe no repositório")
            textos[a] = open(c, encoding="utf-8").read()
    novos, rel, mapa = aplicar(textos, deltas, cfg)
    return {"antes": textos, "depois": novos, "relatorio": rel, "mapa": mapa, "hash": res.hash}
