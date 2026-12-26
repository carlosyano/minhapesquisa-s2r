"""PR 4 da 3.0-a: plano da feature (conferência offline) e vínculo da story com o plano."""
import os
import subprocess
import sys

import pytest

from spec2run import pacote as pk
from pacotes_exemplo import DESIGN, PLANO_EXEMPLO, SPEC_ELEVADA, pacote

TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


def erros(t, cfg=None):
    return pk.conferir_plano(t, cfg).erros


def tem(l, trecho):
    return any(trecho in e for e in l)


def com(trocas):
    t = PLANO_EXEMPLO
    for a, b in trocas:
        assert a in t, a
        t = t.replace(a, b)
    return t


def test_plano_exemplo_passa_e_resume():
    r = pk.conferir_plano(PLANO_EXEMPLO)
    assert r.ok, r.erros
    assert r.resumo["stories"] == 2 and r.resumo["itens_de_escopo"] == 3 and r.hash.startswith("sha256:")
    assert not r.avisos


def test_cabecalho_e_blocos_obrigatorios():
    assert tem(erros(com([("Teto-usd: 12.50\n", "")])), "falta o campo 'Teto-usd:'")
    assert tem(erros(com([("Teto-usd: 12.50", "Teto-usd: zero")])), "número maior que zero")
    assert tem(erros(com([("Teto-usd: 12.50", "Teto-usd: 0")])), "número maior que zero")
    assert tem(erros(com([("Epico: Calculadora\n", "")])), "falta o campo 'Epico:'")
    assert tem(erros(com([("# BLOCO: fora_de_escopo", "# BLOCO: notas")])), "falta o bloco '# BLOCO: fora_de_escopo'")


def test_item_de_escopo_sem_story_e_story_orfa():
    assert tem(erros(com([("- E-003 [SHOULD] limpar o histórico", "- E-003 [SHOULD] limpar o histórico\n- E-004 [MUST] exportar")])), "E-004 não tem story")
    assert tem(erros(com([("cobre: E-003", "cobre: E-001")])), "E-003 não tem story")
    assert tem(erros(com([("cobre: E-003", "cobre: E-009")])), "cobre E-009, que não existe no escopo")


def test_story_de_outra_feature_e_id_duplicado():
    assert tem(erros(com([("- F2-S2 [FUNCIONAL]", "- F3-S2 [FUNCIONAL]")])), "não pertence à feature 'F2'")
    assert tem(erros(com([("- F2-S2 [FUNCIONAL]", "- F2-S1 [FUNCIONAL]")])), "F2-S1 aparece mais de uma vez")


def test_dependencia_inexistente_para_frente_e_circular():
    assert tem(erros(com([("depende: F2-S1", "depende: F2-S9")])), "depende de F2-S9, que não existe")
    assert tem(erros(com([("depende: nenhuma", "depende: F2-S2")])), "vem DEPOIS na lista")
    assert tem(erros(com([("depende: nenhuma", "depende: F2-S2")])), "dependência circular")
    assert tem(erros(com([("depende: F2-S1", "depende: F2-S2")])), "depende de si mesma")


def test_campos_da_ficha():
    assert tem(erros(com([("  valida: pytest tests/test_limpar.py\n", "")])), "F2-S2: falta o campo 'valida:'")
    assert tem(erros(com([("risco: BAIXO", "risco: ENORME")])), "risco 'ENORME' inválido")
    assert tem(erros(com([("estimativa: 2 arquivos", "estimativa: poucos")])), "estimativa deve ser '<n> arquivos'")
    assert tem(erros(com([("  aceite: o botão", "  segredo: x\n  aceite: o botão")])), "campo 'segredo' desconhecido")
    assert tem(erros(com([("[FUNCIONAL] Limpar", "[GRANDE] Limpar")])), "tipo GRANDE inválido")


def test_limite_de_stories_e_teto_de_arquivos_por_story():
    cfg = {"pacote": {"limites": {"stories_por_feature": 1}}}
    assert tem(erros(PLANO_EXEMPLO, cfg), "o limite por feature é 1")
    assert tem(erros(com([("estimativa: 3 arquivos", "estimativa: 9 arquivos")]), {"limites": {"arquivos_max_por_tarefa": 6}}), "divida a story")


def test_escrita_em_arquivo_protegido_ou_caminho_invalido():
    cfg = {"protegidos": ["docs/spec/**"]}
    assert tem(erros(com([("escreve: src/historico.py\n  valida: pytest tests/test_limpar", "escreve: docs/spec/REQ.md\n  valida: pytest tests/test_limpar")]), cfg), "arquivo protegido")
    assert tem(erros(com([("escreve: src/historico.py, src/tela_soma.py", "escreve: ../fora.py")])), "caminho inválido")


def test_expandir_precisa_de_contrair():
    t = com([("[FUNCIONAL] Limpar o histórico", "[EXPANDIR] Limpar o histórico")])
    assert tem(erros(t), "é EXPANDIR e nenhuma story CONTRAIR depende dela")
    t2 = t.replace("# BLOCO: decisoes", """- F2-S3 [CONTRAIR] Remover o formato antigo
  cobre: E-003
  depende: F2-S2
  escreve: src/historico.py
  valida: pytest tests/test_remocao.py
  estimativa: 1 arquivo
  aceite: o formato antigo some
  risco: MEDIO

# BLOCO: decisoes""")
    assert pk.conferir_plano(t2).ok, pk.conferir_plano(t2).erros


def test_avisos_de_risco_e_de_story_tecnica():
    t = com([("risco: ALTO", "risco: BAIXO"), ("risco: BAIXO\n\n# BLOCO: decisoes", "risco: ALTO\n\n# BLOCO: decisoes")])
    assert any("não é a de maior risco" in a for a in pk.conferir_plano(t).avisos)


def test_escritas_sobrepostas_so_avisam():
    t = com([("depende: F2-S1", "depende: nenhuma")])
    r = pk.conferir_plano(t)
    assert r.ok and any("escrevem em src/historico.py sem dependência declarada" in a for a in r.avisos)


def test_deltas_normativos_do_plano_e_texto_estranho():
    assert tem(erros(PLANO_EXEMPLO.replace("# BLOCO: decisoes", "# BLOCO: normativa\n- trocar tudo\n\n# BLOCO: decisoes")), "normativa fora do formato")
    assert tem(erros(PLANO_EXEMPLO + "\n- ver https://x.com\n"), "link no pacote")


# ----------------------------------------------------------------------------- story no plano
def story(**cab):
    base = {"Tipo": "STORY", "Epico": "Calculadora", "Feature": "F2", "Story": "F2-S1", "Plano-hash": pk.hash_pacote(PLANO_EXEMPLO)}
    base.update(cab)
    return pacote(spec=SPEC_ELEVADA, design=DESIGN.replace("`src/historico.py`", "`src/historico.py`"), cab=base)


def test_story_proxima_do_plano_passa():
    r = pk.conferir_story_no_plano(story(), PLANO_EXEMPLO, {}, [])
    assert r.ok, r.erros
    assert r.resumo["posicao"] == "1 de 2" and r.resumo["risco"] == "ALTO"


def test_story_fora_de_ordem_e_dependencia_nao_mesclada():
    r = pk.conferir_story_no_plano(story(Story="F2-S2"), PLANO_EXEMPLO, {}, [])
    assert tem(r.erros, "F2-S1 vem antes de F2-S2 no plano e ainda não foi mesclada")
    depois = pk.conferir_story_no_plano(story(Story="F2-S2"), PLANO_EXEMPLO, {}, ["F2-S1"])
    assert not tem(depois.erros, "ainda não foi mesclada")


def test_story_que_nao_existe_ou_de_outra_feature_ou_tipo_errado():
    assert tem(pk.conferir_story_no_plano(story(Story="F2-S9"), PLANO_EXEMPLO).erros, "não consta no plano")
    assert tem(pk.conferir_story_no_plano(story(Feature="F3"), PLANO_EXEMPLO).erros, "o pacote diz Feature 'F3'")
    assert tem(pk.conferir_story_no_plano(story(Tipo="STORY_TECNICA"), PLANO_EXEMPLO).erros, "é FUNCIONAL e o pacote é STORY_TECNICA")
    assert tem(pk.conferir_story_no_plano(story(Tipo="TAREFA"), PLANO_EXEMPLO).erros, "STORY ou STORY_TECNICA")


def test_plano_hash_ausente_ou_diferente():
    assert tem(pk.conferir_story_no_plano(story(**{"Plano-hash": None}), PLANO_EXEMPLO).erros, "falta 'Plano-hash:'")
    assert tem(pk.conferir_story_no_plano(story(**{"Plano-hash": "sha256:00"}), PLANO_EXEMPLO).erros, "o plano mudou")


def test_design_fora_do_escopo_de_escrita_da_story():
    plano = PLANO_EXEMPLO.replace("escreve: src/historico.py, src/tela_soma.py", "escreve: src/historico.py")
    r = pk.conferir_story_no_plano(story(**{"Plano-hash": pk.hash_pacote(plano)}), plano, {}, [])
    assert tem(r.erros, "o design prevê src/tela_soma.py, fora do escopo de escrita")


def test_cli_plano_e_story(tmp_path):
    import json
    repo = tmp_path / "r"
    (repo / ".spec2run").mkdir(parents=True)
    cfg = json.load(open(os.path.join(TOOLS, "..", ".spec2run", "config.json"), encoding="utf-8"))
    cfg["pacote"] = {}
    cfg["ids"] = {**cfg["ids"], "fonte_normativa": ""}
    json.dump(cfg, open(repo / ".spec2run" / "config.json", "w", encoding="utf-8"))
    (tmp_path / "plano.md").write_text(PLANO_EXEMPLO, encoding="utf-8")
    (tmp_path / "ruim.md").write_text(PLANO_EXEMPLO.replace("Teto-usd: 12.50\n", ""), encoding="utf-8")
    (tmp_path / "s1.md").write_text(story(), encoding="utf-8")
    def rodar(*a):
        return subprocess.run([sys.executable, "-P", "-m", "spec2run", "plano-conferir", "--repo", str(repo), *a],
                              env={**os.environ, "PYTHONPATH": os.path.abspath(TOOLS)}, capture_output=True, text=True)
    a = rodar("--arquivo", str(tmp_path / "plano.md"))
    assert a.returncode == 0, a.stdout + a.stderr
    assert rodar("--arquivo", str(tmp_path / "ruim.md")).returncode == 1
    b = rodar("--arquivo", str(tmp_path / "plano.md"), "--pacote", str(tmp_path / "s1.md"))
    assert b.returncode == 0, b.stdout
    assert "posicao: 1 de 2" in b.stdout


def test_conferencia_do_plano_devolve_o_hash_do_plano_com_ou_sem_cerca():
    from pacotes_exemplo import PLANO_EXEMPLO
    h = pk.hash_pacote(PLANO_EXEMPLO)
    assert h == pk.hash_pacote("~~~\n" + PLANO_EXEMPLO.strip("\n") + "\n~~~\n")
