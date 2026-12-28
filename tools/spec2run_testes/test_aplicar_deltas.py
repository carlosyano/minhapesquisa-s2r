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
    assert novo == REQ and rel[0]["status"] == "NAO_APLICADO" and "ANTES" in rel[0]["motivo"] and "descrição" in rel[0]["motivo"]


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


# ---- trechos ANTES/DEPOIS, tipos de ID só do config (fluxo, risco) e item que vai até o próximo título
REQ2 = """# REQ

**FL-001 — Fluxo**

Texto do fluxo.

| Ordem | Condição |
|---|---|
| 4 | com QR |

**FL-002 — Outro**
Fim do outro.

2.8 Riscos

#### Risco 1 — Mistura

A v1 não verifica. Mitigação: conferir.

| Campo | Descrição |
|---|---|
| Impacto | grave |

#### Risco 2 — Outro risco

CA-010 — Com tabela
Dado a
Então b

| Exemplo | Resultado |
|---|---|
| 1 | ok |
| 2 | ok |

E, nos exemplos 1 e 2, vale a regra.

CA-011 — Seguinte
Dado c
"""
CFG2 = {"pacote": {"aplicacao": {"ids_definitivos": {"NCA": "CA"}, "localizadores": [
    {"arquivo": ARQ, "prefixos": ["CA"], "inicio": r"^{id} — ", "fim": "ate", "fim_regex": r"^(CA-\d+ — |\d+\.\d+ \S|#{1,6} )", "exemplo": "CA-001 — t"},
    {"arquivo": ARQ, "prefixos": ["FL"], "inicio": r"^\*\*{id} — ", "fim": "ate", "fim_regex": r"^(\*\*FL-\d+ — |\d+\.\d+ \S|#{1,6} )", "exemplo": "**FL-001 — t**"},
    {"arquivo": ARQ, "prefixos": ["RISCO"], "inicio": r"^#### Risco {n} — ", "fim": "ate", "fim_regex": r"^(#{1,6} |\d+\.\d+ \S)", "exemplo": "#### Risco 1 — t"}]}}}


def ap2(deltas, req=REQ2):
    novos, rel, mapa = aplicar.aplicar({ARQ: req}, deltas, CFG2)
    return novos[ARQ], rel


def test_antes_depois_troca_uma_linha_de_tabela_do_fluxo_e_nada_mais():
    novo, rel = ap2([("MODIFIED", "FL-001", "ANTES: | 4 | com QR |\nDEPOIS: | 4 | com QR legível |")])
    assert rel[0]["status"] == "APLICADO" and "| 4 | com QR legível |" in novo
    assert [l for l in REQ2.split("\n") if l not in novo.split("\n")] == ["| 4 | com QR |"]


def test_risco_e_endereçado_pelo_numero_e_o_bloco_vai_ate_o_proximo_titulo():
    novo, rel = ap2([("MODIFIED", "RISCO-1", "ANTES: Mitigação: conferir.\nDEPOIS: Mitigação: conferir; a IA confere a ordem.")])
    assert rel[0]["status"] == "APLICADO" and "a IA confere a ordem" in novo
    _, rel = ap2([("MODIFIED", "RISCO-1", "ANTES: | Campo | Descrição |\nDEPOIS: | Campo | Texto |"), ("MODIFIED", "RISCO-2", "ANTES: x\nDEPOIS: y")])
    assert rel[0]["status"] == "APLICADO" and rel[1]["status"] == "NAO_APLICADO"       # Risco 2 não tem esse trecho


def test_item_com_tabela_e_linha_final_depois_da_tabela_e_um_item_so():
    novo, rel = ap2([("MODIFIED", "CA-010", "ANTES: | 2 | ok |\nDEPOIS: | 2 | recusa |\nANTES: nos exemplos 1 e 2\nDEPOIS: nos exemplos 1 a 3")])
    assert rel[0]["status"] == "APLICADO" and "| 2 | recusa |" in novo and "nos exemplos 1 a 3" in novo
    assert "CA-011 — Seguinte\nDado c" in novo                                         # o item seguinte não foi tocado


def test_antes_que_nao_existe_ou_aparece_duas_vezes_e_recusado_com_o_motivo():
    _, rel = ap2([("MODIFIED", "CA-010", "ANTES: não existe\nDEPOIS: x")])
    assert "não aparece" in rel[0]["motivo"]
    _, rel = ap2([("MODIFIED", "CA-010", "ANTES: | ok |\nDEPOIS: x")])
    assert rel[0]["status"] == "NAO_APLICADO" and "2 vezes" in rel[0]["motivo"]


def test_added_em_tipo_sem_destino_no_config_nao_e_aplicado():
    _, rel = ap2([("ADDED", "NFL-001", "**NFL-001 — novo**\ntexto")])
    assert rel[0]["status"] == "NAO_APLICADO"


# ---- conferência: delta descritivo é recusado no chat, antes do robô
import json  # noqa: E402
from spec2run import core  # noqa: E402
from test_pacote_repositorio import CFG as CFG_REPO, ok, repo  # noqa: E402,F401

APL = {"ids_definitivos": {"NREQ": "REQ", "NCA": "CA", "NERR": "ERR"}, "localizadores": [
    {"arquivo": "docs/spec/REQ.md", "prefixos": ["REQ", "CA", "RN", "ERR"], "inicio": r"^- {id} ", "fim": "linha", "exemplo": "- REQ-001 [TIPO][PRIO][ORIGEM] texto"}]}
CFGA = {**CFG_REPO, "pacote": {**CFG_REPO["pacote"], "aplicacao": APL}}
ITENS_NOVOS = ["NREQ-001", "NREQ-002", "NCA-001", "NCA-002", "NERR-001"]


def conf(repo, normativa):
    from test_pacote_repositorio import cab, design_novo, SPEC_NOVA, pacote
    t = pacote(spec=SPEC_NOVA, design=design_novo(repo), normativa=normativa, cab=cab(repo))
    return pk.conferir(t, repo, CFGA)


def _novos():
    return "\n".join(f"- ADDED {i}\n  - {i} (x) texto do item" for i in ITENS_NOVOS)


def test_conferir_recusa_delta_descritivo_e_diz_o_que_escrever(repo):
    r = conf(repo, "- ADDED NREQ-001 guardar o histórico\n" + "\n".join(f"- ADDED {i} texto do item {i}" for i in ITENS_NOVOS[1:]) +
             "\n- MODIFIED REQ-050 trocar a regra antiga por outra")
    assert any("MODIFIED REQ-050" in e and "ANTES" in e for e in r.erros)
    assert any("ADDED NREQ-001" in e and "item completo" in e for e in r.erros)


def test_conferir_aceita_delta_aplicavel_e_confere_o_antes_no_repositorio(repo):
    boas = _novos() + "\n- MODIFIED REQ-050\n  ANTES: regra antiga\n  DEPOIS: regra nova"
    r = conf(repo, boas)
    assert not [e for e in r.erros if "normativa" in e], r.erros
    r = conf(repo, _novos() + "\n- MODIFIED REQ-050\n  ANTES: regra que nunca existiu\n  DEPOIS: regra nova")
    assert any("REQ-050 não se aplica" in e and "não aparece no item" in e for e in r.erros)


def test_conferir_sem_aplicacao_no_config_continua_aceitando_delta_de_uma_linha(repo):
    t = ok(repo)
    assert pk.conferir(t, repo, CFG_REPO).ok


def test_recorte_traz_o_item_completo_sem_numero_de_linha_e_a_tabela_de_formatos(tmp_path):
    d = tmp_path / "docs" / "spec"
    d.mkdir(parents=True)
    (d / "REQ.md").write_text("Versão: 1.0\n\nCA-010 — Com tabela\nDado a\n\n| E | R |\n|---|---|\n| 1 | ok |\n\nCA-011 — Seguinte\n", encoding="utf-8")
    cfg = {"ids": {"requisito": ["REQ"], "criterio": ["CA"], "erro": ["ERR"], "regra": ["RN"], "prefixo_novo": "N", "fonte_normativa": "docs/spec/REQ.md"},
           "pacote": {"aplicacao": {"ids_definitivos": {"NCA": "CA"}, "localizadores": [
               {"arquivo": "docs/spec/REQ.md", "prefixos": ["CA"], "inicio": r"^{id} — ", "fim": "ate", "fim_regex": r"^CA-\d+ — ", "exemplo": "CA-001 — título"}]}}}
    txt = pk.contexto(str(tmp_path), cfg, ids_extra=["CA-010"])
    assert "## Formato dos itens normativos" in txt and "`NCA`" in txt
    assert "### CA-010: item completo em docs/spec/REQ.md (linhas 3 a 8)" in txt
    assert "CA-010 — Com tabela\nDado a\n\n| E | R |\n|---|---|\n| 1 | ok |" in txt         # texto exato, com a tabela
    assert "CA-011" not in txt.split("### CA-010: item completo")[1].split("```")[1]


def test_conferir_recusa_provisorio_de_tipo_que_o_repositorio_nao_usa(tmp_path):
    from test_pacote_repositorio import cab, design_novo, SPEC_NOVA, pacote, REQ, PLANO
    for rel, txt in (("docs/spec/REQ.md", REQ.replace("REQ-050", "RF-050")), ("docs/architecture/PLANO.md", PLANO), ("src/tela_soma.py", "x = 1\n")):
        f = tmp_path / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(txt, encoding="utf-8")
    cfg = {**CFG_REPO, "ids": {**CFG_REPO["ids"], "requisito": ["REQ", "RF"]}}
    b = pk.base_do_repositorio(str(tmp_path), cfg)
    c = {"Base": "; ".join(f"{i['arquivo']}={i['versao']}" for i in b["itens"]), "Base-hash": b["hash"]}
    t = pacote(spec=SPEC_NOVA, design=design_novo(str(tmp_path)), normativa="\n".join(f"- ADDED {i} texto do item {i}" for i in ITENS_NOVOS), cab=c)
    r = pk.conferir(t, str(tmp_path), cfg)
    assert any("ADDED NREQ-001 viraria REQ-nnn" in e and "NRF" in e for e in r.erros), r.erros


def test_added_entra_depois_do_item_de_maior_numero_e_nao_do_ultimo_do_arquivo():
    req = "CA-005 — Cinco\nDado a\n\nCA-006 — Seis\nDado b\n\nTexto\n\nCA-001 — Um, mais abaixo no arquivo\nDado c\n"
    novo, rel, mapa = ap([("ADDED", "NCA-001", "NCA-001 — Novo\nDado d")], req)
    assert mapa == {"NCA-001": "CA-007"}
    assert novo.index("CA-007 — Novo") == novo.index("CA-006 — Seis\nDado b\n") + len("CA-006 — Seis\nDado b\n\n")
