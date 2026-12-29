"""Proteção 3.3 (29/12/2026), partes puras (a transição de fase está em Spec2Run_light2.1/tests/test_v21_testes_green.py): GREEN que falha só por erro de ESCRITA em teste novo da tarefa volta à IA de testes, sem gastar
tentativa do BUILDER, com limite próprio. Caso real: issue #101 do minhapesquisa-s2r (await fora do parêntese, TS2339 em Promise)."""
import pytest

from spec2run import core
from spec2run.core import ErroFL

PROMISE = "tests/test_soma.py(3,10): error TS2339: Property 'objetos' does not exist on type 'Promise<Contagem>'."
FALTA = "tests/test_soma.py(3,10): error TS2305: Module './x' has no exported member 'descartar'."


def P(nome, codigo, saida=""):
    return {"nome": nome, "codigo_saida": codigo, "saida_final": saida}


def test_origem_so_de_escrita_em_teste_da_tarefa_e_testes():
    arq = ["tests/test_soma.py"]
    assert core.origem_da_falha([P("TESTES", 0), P("TIPOS", 2, PROMISE)], ["TIPOS falhou (código 2)"], arq) == "testes"
    assert core.origem_da_falha([P("TIPOS", 2, PROMISE + "\n" + "tests/test_soma.py:9:1 - error TS18048: 'x' is possibly 'undefined'.")], ["TIPOS falhou (código 2)"], arq) == "testes"


def test_origem_e_codigo_na_duvida():
    arq = ["tests/test_soma.py"]
    assert core.origem_da_falha([P("TIPOS", 2, FALTA)], ["TIPOS falhou (código 2)"], arq) == "codigo"                         # símbolo ausente: do BUILDER
    assert core.origem_da_falha([P("TIPOS", 2, PROMISE.replace("tests/test_soma.py", "tests/outro.py"))], ["TIPOS falhou (código 2)"], arq) == "codigo"   # teste que não é da tarefa
    assert core.origem_da_falha([P("TIPOS", 2, PROMISE.replace("'Promise<Contagem>'", "'Contagem'"))], ["TIPOS falhou (código 2)"], arq) == "codigo"      # TS2339 comum
    assert core.origem_da_falha([P("TIPOS", 2, PROMISE), P("TESTES", 1, "FAIL x")], ["TIPOS falhou (código 2)", "1 teste(s) falhando"], arq) == "codigo"                         # mais de uma falha
    assert core.origem_da_falha([P("TIPOS", 2, "saída sem erro legível")], ["TIPOS falhou (código 2)"], arq) == "codigo"
    assert core.origem_da_falha([P("TESTES", 0)], [], arq) == "codigo"


def test_correcao_de_escrita_so_mexe_em_teste_da_tarefa():
    cfg = {"testes": {"globs": ["tests/**"]}}
    raw = ":100644 100644 aaa bbb M\ttests/test_soma.py\n:100644 100644 aaa bbb M\ttests/test_velho.py\n"
    core.checar_testes_da_tarefa(raw.split("\n")[0] + "\n", ["tests/test_soma.py"], cfg)
    try:
        core.checar_testes_da_tarefa(raw, ["tests/test_soma.py"], cfg)
        assert False, "devia recusar"
    except ErroFL as e:
        assert "tests/test_velho.py" in str(e)
