"""PR 3 da 3.0-a: recorte de contexto (base, IDs livres, trechos dos IDs citados, arquivos pedidos)."""
import os
import subprocess
import sys

import pytest

from spec2run import pacote as pk

REQ = """# REQ.md — Sistema de teste

Versão: 2.17

- REQ-001 [FUNCIONAL][MUST][USUARIO] primeira regra
- REQ-002 [FUNCIONAL][MUST][USUARIO] segunda regra
- RNF-004 desempenho
- CA-001 (REQ-001) Dado x Quando y Então z
- CA-007 (REQ-002) Dado x Quando y Então z
- ERR-003 (REQ-001) erro
- RN-010 regra de negócio
Outra menção ao REQ-001 mais abaixo.
"""
PLANO = "# PLANO\n\n**Versão do plano:** 3.29\n\n| REQ-002 | linha do plano |\n"
CFG = {
    "ids": {"requisito": ["REQ", "RNF"], "criterio": ["CA"], "erro": ["ERR"], "regra": ["RN"], "prefixo_novo": "N",
            "fonte_normativa": "docs/spec/REQ.md"},
    "pacote": {"normativos": [{"arquivo": "docs/spec/REQ.md"}, {"arquivo": "docs/architecture/PLANO.md"}]},
}


@pytest.fixture()
def repo(tmp_path):
    arquivos = {
        "docs/spec/REQ.md": REQ, "docs/architecture/PLANO.md": PLANO,
        "src/a.py": "x = 1\nSENHA = 'abc123'\nchave = 'sk-abcdef1234567890'\ntexto = '''```'''\n",
        ".env": "TOKEN=segredo\n", "config/id_rsa": "x", "segredos/a.txt": "x", ".spec2run/tarefas/9/pedido.md": "x",
        "src/grande.py": "y = 2\n" * 5000,
    }
    for rel, txt in arquivos.items():
        f = tmp_path / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(txt, encoding="utf-8")
    return str(tmp_path)


def test_recorte_traz_base_ids_livres_e_so_o_que_o_pedido_cita(repo):
    t = pk.contexto(repo, CFG, "Mudar o REQ-002 e o CA-007")
    assert "Base: docs/spec/REQ.md=2.17; docs/architecture/PLANO.md=3.29" in t and "Base-hash: sha256:" in t
    assert "| REQ | 2 | 002 | REQ-003 |" in t and "| CA | 2 | 007 | CA-008 |" in t and "| ERR | 1 | 003 | ERR-004 |" in t
    assert "### REQ-002 em docs/spec/REQ.md (2 linha(s))" in t and "### REQ-002 em docs/architecture/PLANO.md" in t
    assert "REQ-001" not in t.split("## Onde cada ID citado aparece")[1]      # só o que foi citado
    assert "prefixo provisório `N`" in t


def test_id_inexistente_e_dito_com_clareza(repo):
    assert "### REQ-099: **não existe** nos arquivos normativos" in pk.contexto(repo, CFG, "REQ-099")


def test_ids_extra_alem_do_pedido(repo):
    t = pk.contexto(repo, CFG, "", ["RN-010"])
    assert "### RN-010 em docs/spec/REQ.md" in t


def test_arquivos_pedidos_com_exclusao_e_segredo(repo):
    t = pk.contexto(repo, CFG, "", None, ["src/a.py", ".env", "config/id_rsa", "segredos/a.txt", ".spec2run/tarefas/9/pedido.md", "../x", "nao/existe.py"])
    assert "x = 1" in t and "[oculto]" in t
    assert "abc123" not in t and "sk-abcdef" not in t and "segredo" not in t.split("## Avisos do recorte")[0]
    assert t.count("fora do recorte por regra de exclusão") == 4
    assert "../x: caminho inválido" in t and "nao/existe.py: não existe" in t
    assert "````" in t     # o arquivo tem ``` dentro: a cerca fica maior para não fechar sozinha


def test_arquivo_grande_e_cortado_e_disse(repo):
    t = pk.contexto(repo, CFG, "", None, ["src/grande.py"])
    assert "cortado em 12000 caracteres" in t


def test_exclusao_extra_pela_config(repo):
    cfg = {**CFG, "pacote": {**CFG["pacote"], "excluir_contexto": ["src/a.py"]}}
    assert "src/a.py: fora do recorte" in pk.contexto(repo, cfg, "", None, ["src/a.py"])


def test_recorte_acima_do_teto_e_cortado_com_aviso(repo):
    cfg = {**CFG, "pacote": {**CFG["pacote"], "contexto": {"caracteres_max": 300}}}
    assert "RECORTE CORTADO" in pk.contexto(repo, cfg, "REQ-001")


def test_ocultar_nao_mexe_no_resto():
    assert pk.ocultar("a = 1\nAPI_KEY=zzz\nb = 2") == "a = 1\nAPI_KEY=[oculto]\nb = 2"


def test_dividir_em_partes_numeradas():
    texto = "## A\n" + "linha a\n" * 100 + "## B\n" + "linha b\n" * 100
    partes = pk.dividir(texto, 600)
    assert len(partes) > 2 and all(len(p) <= 600 for p in partes)
    assert partes[0].startswith(f"**Parte 1/{len(partes)} do recorte de contexto.")
    assert pk.dividir("curto", 600) == ["curto"]
    assert "".join(p.split("\n\n", 1)[1] for p in partes).count("linha a") == 100


def test_mesma_entrada_mesma_saida(repo):
    assert pk.contexto(repo, CFG, "REQ-001 CA-001") == pk.contexto(repo, CFG, "REQ-001 CA-001")


def test_cli_grava_uma_ou_varias_partes(repo, tmp_path):
    os.makedirs(os.path.join(repo, ".spec2run"), exist_ok=True)
    import json
    cfg = json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", ".spec2run", "config.json"), encoding="utf-8"))
    cfg["ids"] = CFG["ids"]; cfg["pacote"] = {**CFG["pacote"], "contexto": {"comentario_max": 800}}
    json.dump(cfg, open(os.path.join(repo, ".spec2run", "config.json"), "w", encoding="utf-8"))
    tools = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    def rodar(*a):
        return subprocess.run([sys.executable, "-P", "-m", "spec2run", "pacote-contexto", "--repo", repo, *a],
                              env={**os.environ, "PYTHONPATH": tools}, capture_output=True, text=True)
    r = rodar("--pedido", "REQ-001", "--saida", str(tmp_path / "ctx.md"))
    assert r.returncode == 0, r.stdout + r.stderr
    assert (tmp_path / "ctx-1.md").exists() and (tmp_path / "ctx-2.md").exists()
    assert "Parte 1/" in (tmp_path / "ctx-1.md").read_text(encoding="utf-8")
    assert rodar("--pedido", "REQ-001").returncode == 0
