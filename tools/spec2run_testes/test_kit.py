"""PR 5 da 3.0-a: kit neutro versionado (texto que o PO cola no chat) e a configuração `copiloto`."""
import os
import re
import subprocess
import sys

import pytest

from spec2run import core, pacote as pk
from pacotes_exemplo import pacote

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CFG_N = {"ids": {"prefixo_novo": "N"}}


def exemplo(nome):
    kit = pk.montar_kit(RAIZ)
    m = re.search(rf"~~~{nome}\n(.*?)\n~~~", kit, re.S)
    assert m, f"o kit não tem o exemplo {nome}"
    return m.group(1) + "\n"


def test_kit_gerado_e_igual_ao_arquivo_versionado():
    """KIT.md é o que o PO cola no chat: se alguém mexer numa parte e esquecer de gerar de novo, o teste acusa."""
    gerado = pk.montar_kit(RAIZ)
    with open(os.path.join(RAIZ, ".spec2run", "kit", "KIT.md"), encoding="utf-8", newline="") as f:
        assert f.read() == gerado, "rode: python -P -m spec2run pacote-kit --repo . --saida .spec2run/kit/KIT.md (com PYTHONPATH=tools)"


def test_kit_tem_versao_hash_e_e_deterministico():
    k = pk.montar_kit(RAIZ)
    v = pk.kit_versao(RAIZ)
    assert k.startswith(f"# KIT SPEC2RUN {v}\n") and f"\nKit: {v}\n" in k
    assert re.search(r"\n---\nKit-hash: sha256:[0-9a-f]{64}\n$", k)
    assert k == pk.montar_kit(RAIZ)
    corpo, _, _ = k.rpartition("\n\n---\nKit-hash: ")
    assert pk.hash_pacote(corpo) in k


def test_kit_e_neutro_nao_cita_sistema_nem_ia_especifica():
    k = pk.montar_kit(RAIZ).lower()
    for proibido in ("minhapesquisa", "carlos", "gemini", "deepseek", "anthropic"):
        assert proibido not in k, proibido


def test_kit_proibe_o_que_a_conferencia_recusa():
    k = pk.montar_kit(RAIZ)
    for trecho in ("`/s2r`", "link", "`<<<`", "dado real", "Perguntas abertas", "Versao"):
        assert trecho in k


def test_exemplo_de_pacote_do_kit_passa_na_conferencia_de_forma():
    r = pk.conferir_forma(exemplo("pacote-exemplo"), CFG_N)
    assert r.ok, r.erros
    assert r.resumo["design"] == "sim" and r.resumo["deltas_normativos"] == 5


def test_exemplo_de_plano_do_kit_passa_na_conferencia_do_plano():
    r = pk.conferir_plano(exemplo("plano-exemplo"), CFG_N)
    assert r.ok, r.erros
    assert not r.avisos


def test_exemplo_de_pacote_bate_com_o_exemplo_de_plano():
    plano, pac = exemplo("plano-exemplo"), exemplo("pacote-exemplo")
    plano_ajustado = plano  # mesma feature e épico do pacote
    pac = pac.replace("sha256:copie-do-plano-aprovado", pk.hash_pacote(plano_ajustado))
    r = pk.conferir_story_no_plano(pac, plano_ajustado, CFG_N, [])
    assert r.ok, r.erros


def test_pacote_com_kit_velho_e_recusado_e_sem_kit_no_repo_nao_confere(tmp_path):
    (tmp_path / ".spec2run" / "kit").mkdir(parents=True)
    (tmp_path / ".spec2run" / "kit" / "VERSAO").write_text("kit-7\n", encoding="utf-8")
    t = pacote()
    r = pk.conferir(t, str(tmp_path), {})
    assert any("'Kit:' é 'kit-1' e o kit atual é 'kit-7'" in e for e in r.erros)
    ok = pacote(cab={"Kit": "kit-7"})
    assert not any("Kit:" in e for e in pk.conferir(ok, str(tmp_path), {}).erros)
    sem = tmp_path / "outro"
    sem.mkdir()
    assert not any("Kit:" in e for e in pk.conferir(t, str(sem), {}).erros)


def test_ias_permitidas_so_avisa_e_marca_risco_alto():
    cfg = {"copiloto": {"ias_permitidas": ["Claude", "Gemini"]}}
    ok = pk.conferir_forma(pacote(cab={"IA": "Gemini 2.5 Pro"}), cfg)
    assert ok.ok and "risco_alto_da_definicao" not in ok.resumo
    fora = pk.conferir_forma(pacote(cab={"IA": "OutraIA 1"}), cfg)
    assert fora.ok and fora.resumo["risco_alto_da_definicao"] == "ia_nao_suportada"
    assert any("não está em copiloto.ias_permitidas" in a for a in fora.avisos)
    assert "risco_alto_da_definicao" not in pk.conferir_forma(pacote(cab={"IA": "OutraIA 1"}), {}).resumo


def test_kit_sem_pasta_da_erro_claro(tmp_path):
    with pytest.raises(core.ErroFL, match="kit não encontrado"):
        pk.montar_kit(str(tmp_path))


def test_cli_pacote_kit(tmp_path):
    saida = tmp_path / "kit.md"
    r = subprocess.run([sys.executable, "-P", "-m", "spec2run", "pacote-kit", "--repo", RAIZ, "--saida", str(saida)],
                       env={**os.environ, "PYTHONPATH": os.path.join(RAIZ, "tools")}, capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    assert saida.read_text(encoding="utf-8") == pk.montar_kit(RAIZ)
