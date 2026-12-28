"""3.0-b (B4): aplicar deltas por código nos arquivos normativos."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from spec2run import aplicar, pacote as pk  # noqa: E402

ARQ = "docs/spec/REQ.md"
CFG = {"pacote": {"aplicacao": {
    "ids_definitivos": {"NREQ": "RF", "NCA": "CA", "NERR": "ERR"},
    "localizadores": [
        {"arquivo": ARQ, "prefixos": ["RF"], "inicio": r"^\*\*{id} — ", "fim": "vazia", "exemplo": "**RF-001 — t**"},
        {"arquivo": ARQ, "prefixos": ["CA", "RN"], "inicio": r"^{id} — ", "fim": "vazia", "exemplo": "CA-001 — t"},
        {"arquivo": ARQ, "prefixos": ["ERR"], "inicio": r"^\| {id} \|", "fim": "linha", "exemplo": "| ERR-001 | ... |"}]}}}

REQ = """# REQ

**RF-001 — Enviar**
Quando pode: sempre.
Sucesso: ok (CA-001).

**RF-002 — Ler**
Quando pode: depois.

CA-001 — Envio ok (RF-001)
Dado um envio
Quando enviar
Então aceita

CA-002 — Leitura ok (RF-002)
Dado uma leitura
Então lê

RN-001 — Regra
1. Uma coisa.

| id | texto |
|---|---|
| ERR-001 | primeiro |
| ERR-002 | segundo |

Fim, cita CA-002 e RF-002.
"""


def ap(deltas, req=REQ):
    novos, rel, mapa = aplicar.aplicar({ARQ: req}, deltas, CFG)
    return novos[ARQ], rel, mapa


def test_modified_com_texto_completo_troca_so_aquele_item():
    novo, rel, _ = ap([("MODIFIED", "CA-001", "CA-001 — Envio ok e conferido (RF-001)\nDado um envio\nQuando enviar\nEntão aceita\nE confere")])
    assert rel[0]["status"] == "APLICADO"
    assert "Envio ok e conferido" in novo and "E confere" in novo
    antes, depois = REQ.split("\n"), novo.split("\n")
    assert [l for l in antes if l not in depois] == ["CA-001 — Envio ok (RF-001)"]      # o resto do arquivo ficou igual
    assert "CA-002 — Leitura ok (RF-002)" in novo and "**RF-002 — Ler**" in novo


def test_added_recebe_o_proximo_id_livre_e_as_referencias_acompanham():
    novo, rel, mapa = ap([
        ("ADDED", "NREQ-001", "**NREQ-001 — Descartar**\nQuando pode: no envio sem QR.\nSucesso: ver NCA-001."),
        ("ADDED", "NCA-001", "NCA-001 — Descarte (NREQ-001)\nDado X\nQuando Y\nEntão Z")])
    assert mapa == {"NREQ-001": "RF-003", "NCA-001": "CA-003"}                     # RF-002 e CA-002 já existem
    assert "**RF-003 — Descartar**" in novo and "Sucesso: ver CA-003." in novo and "CA-003 — Descarte (RF-003)" in novo
    assert "NREQ" not in novo and "NCA" not in novo
    assert novo.index("**RF-003") < novo.index("CA-001 — Envio")                    # RF entra depois do último RF
    assert novo.index("CA-003 — Descarte") > novo.index("CA-002 — Leitura")          # CA entra depois do último CA
    assert all(r["status"] == "APLICADO" for r in rel)


def test_added_em_tabela_entra_como_linha_e_nao_ganha_linha_em_branco():
    novo, rel, mapa = ap([("ADDED", "NERR-001", "| NERR-001 | terceiro |")])
    assert mapa == {"NERR-001": "ERR-003"}
    assert "| ERR-002 | segundo |\n| ERR-003 | terceiro |\n" in novo


def test_removed_apaga_o_item_e_uma_linha_em_branco():
    novo, rel, _ = ap([("REMOVED", "RN-001", "não vale mais")])
    assert rel[0]["status"] == "APLICADO" and "RN-001" not in novo
    assert "Então lê\n\n| id | texto |" in novo


def test_delta_descritivo_nao_e_aplicado_e_diz_por_que():
    novo, rel, _ = ap([("MODIFIED", "RF-001", "acrescentar às causas: o descarte")])
    assert novo == REQ and rel[0]["status"] == "NAO_APLICADO" and "descritivo" in rel[0]["motivo"]


def test_texto_achatado_em_uma_linha_nao_substitui_item_de_varias_linhas():
    novo, rel, _ = ap([("MODIFIED", "CA-001", "CA-001 — Envio ok. Dado um envio. Quando enviar. Então aceita")])
    assert novo == REQ and "achatado" in rel[0]["motivo"]


def test_id_sem_localizador_item_ausente_e_ambiguo_ficam_no_relatorio():
    _, rel, _ = ap([("MODIFIED", "FL-001", "FL-001 — fluxo"), ("MODIFIED", "CA-099", "CA-099 — x\ny"),
                    ("MODIFIED", "CA-001", "CA-001 — x\ny")], REQ + "\nCA-001 — de novo\nlinha\n")
    st = {r["id"]: r for r in rel}
    assert "localizador" in st["FL-001"]["motivo"]
    assert "não encontrado" in st["CA-099"]["motivo"]
    assert "ambíguo" in st["CA-001"]["motivo"]


def test_pacote_aceita_texto_completo_em_varias_linhas_e_o_um_linha_continua_valendo():
    ids = {"requisito": ["REQ", "RF"], "criterio": ["CA"], "erro": ["ERR"], "regra": ["RN"], "prefixo_novo": "N"}
    p = pk.Pacote() if hasattr(pk, "Pacote") else None
    p.blocos = {"normativa": "- MODIFIED CA-001\n  CA-001 — Novo\n  Dado a\n  Então b\n- REMOVED RN-001 não vale mais\n- ADDED NCA-009 NCA-009 — x"}
    erros = []
    d = pk._ler_deltas(p, ids, erros)
    assert erros == []
    assert d[0] == ("MODIFIED", "CA-001", "CA-001 — Novo\nDado a\nEntão b")
    assert d[1][:2] == ("REMOVED", "RN-001") and d[2][:2] == ("ADDED", "NCA-009")


def test_no_req_real_um_item_trocado_muda_so_aquele_bloco():
    raiz = os.path.join(os.path.dirname(__file__), "..", "..")
    cfg = __import__("json").load(open(os.path.join(raiz, ".spec2run", "config.json"), encoding="utf-8"))
    req = open(os.path.join(raiz, "docs", "spec", "REQ.md"), encoding="utf-8").read()
    linhas = req.split("\n")
    a = next(n for n, l in enumerate(linhas) if l.startswith("CA-103 — "))
    f = a
    while linhas[f].strip():
        f += 1
    bloco = linhas[a:f]
    novo_txt = "\n".join(bloco[:-1] + [bloco[-1] + " (revisado)"])
    novos, rel, _ = aplicar.aplicar({"docs/spec/REQ.md": req}, [("MODIFIED", "CA-103", novo_txt)], cfg)
    assert rel[0]["status"] == "APLICADO"
    assert len(novos["docs/spec/REQ.md"].split("\n")) == len(linhas)
    dif = [(x, y) for x, y in zip(linhas, novos["docs/spec/REQ.md"].split("\n")) if x != y]
    assert len(dif) == 1 and dif[0][1].endswith("(revisado)")
