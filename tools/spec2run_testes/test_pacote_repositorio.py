"""PR 2 da 3.0-a: conferência do pacote contra o repositório (base, IDs, deltas, arquivos do design)."""
import json
import os
import re

import pytest

from spec2run import core, pacote as pk
from pacotes_exemplo import DESIGN, SPEC_ELEVADA, SPEC_MINIMA, pacote

REQ = """# REQ.md — Sistema de teste

Versão: 2.17
Responsável: alguém

- REQ-050 [FUNCIONAL][MUST][USUARIO] regra antiga
- CA-050 (REQ-050) Dado x Quando y Então z
- RN-009 regra de negócio antiga
- ERR-050 (REQ-050) erro antigo
"""
PLANO = """# PLANO

**Versão do plano:** 3.29
"""
CFG = {
    "ids": {"requisito": ["REQ"], "criterio": ["CA"], "erro": ["ERR"], "regra": ["RN"], "prefixo_novo": "N",
            "fonte_normativa": "docs/spec/REQ.md"},
    "pacote": {"normativos": [{"arquivo": "docs/spec/REQ.md"}, {"arquivo": "docs/architecture/PLANO.md"}]},
    "protegidos": ["docs/spec/**", "docs/architecture/**"],
    "limites": {"arquivos_max_por_tarefa": 6},
}


@pytest.fixture()
def repo(tmp_path):
    for rel, txt in (("docs/spec/REQ.md", REQ), ("docs/architecture/PLANO.md", PLANO), ("src/tela_soma.py", "x = 1\n")):
        f = tmp_path / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(txt, encoding="utf-8")
    return str(tmp_path)


def cab(repo, **k):
    b = pk.base_do_repositorio(repo, CFG)
    c = {"Base": "; ".join(f"{i['arquivo']}={i['versao']}" for i in b["itens"]), "Base-hash": b["hash"]}
    c.update(k)
    return c


def erros(t, repo):
    return pk.conferir(t, repo, CFG).erros


def tem(l, trecho):
    return any(trecho in e for e in l)


def design_novo(repo):
    return DESIGN.replace("- `src/historico.py`", "- `src/historico.py` (novo)").replace("(REQ-002)", "(NREQ-002)")


def _nova(txt):
    for a in ("REQ", "CA", "ERR"):
        txt = re.sub(rf"\b{a}-(\d+)", rf"N{a}-\1", txt)
    return txt


SPEC_NOVA = _nova(SPEC_ELEVADA)
NORM = "\n".join(f"- ADDED {i} texto do item {i}" for i in ("NREQ-001", "NREQ-002", "NCA-001", "NCA-002", "NERR-001"))


def ok(repo, **k):
    """Pacote completo e correto sobre o repositório de teste: itens novos declarados como ADDED, design com arquivos."""
    args = dict(spec=SPEC_NOVA, design=design_novo(repo), normativa=NORM, cab=cab(repo))
    args.update(k)
    return pacote(**args)


def test_pacote_correto_passa_com_base_certa(repo):
    r = pk.conferir(ok(repo), repo, CFG)
    assert r.ok, r.erros
    assert r.resumo["base"] == "docs/spec/REQ.md 2.17; docs/architecture/PLANO.md 3.29"
    assert r.resumo["escopo_de_escrita"] == 2


def test_versao_extraida_dos_dois_formatos(repo):
    b = pk.base_do_repositorio(repo, CFG)
    assert [i["versao"] for i in b["itens"]] == ["2.17", "3.29"]
    assert pk.linha_base(b).startswith("Base: docs/spec/REQ.md=2.17; docs/architecture/PLANO.md=3.29\nBase-hash: sha256:")


def test_base_ausente_velha_e_hash_alterado(repo):
    t = ok(repo, cab={})
    assert tem(erros(t, repo), "falta 'Base:'. Copie do repositório: Base: docs/spec/REQ.md=2.17")
    sem_hash = ok(repo, cab={"Base": cab(repo)["Base"]})
    assert tem(erros(sem_hash, repo), "falta 'Base-hash:'")
    velha = ok(repo, cab=cab(repo, Base="docs/spec/REQ.md=2.16; docs/architecture/PLANO.md=3.29"))
    assert tem(erros(velha, repo), "base velha: o pacote foi escrito sobre docs/spec/REQ.md 2.16 e o repositório está em 2.17")
    bom = ok(repo)
    with open(os.path.join(repo, "docs/spec/REQ.md"), "a", encoding="utf-8") as f:
        f.write("- RN-010 nova regra sem mudar a versão\n")
    assert tem(erros(bom, repo), "a versão é a mesma, o hash não")


def test_base_nao_cita_um_dos_arquivos(repo):
    t = ok(repo, cab=cab(repo, Base="docs/spec/REQ.md=2.17"))
    assert tem(erros(t, repo), "'Base:' não cita docs/architecture/PLANO.md")


def test_id_que_nao_existe_na_fonte_e_recusado(repo):
    # REQ-001 não existe no REQ de teste e não tem o prefixo de item novo
    t = ok(repo, spec=SPEC_ELEVADA, normativa=None)
    assert tem(erros(t, repo), "REQ-001 não existe em docs/spec/REQ.md")


def test_id_existente_so_com_citacao_na_normativa_ou_nas_decisoes(repo):
    spec = SPEC_MINIMA.replace("REQ-001", "REQ-050").replace("CA-001", "CA-050").replace("CA-002", "CA-051").replace("ERR-001", "ERR-050")
    sem = erros(pacote(spec=spec, cab=cab(repo)), repo)
    assert tem(sem, "REQ-050 já existe") 
    com = erros(pacote(spec=spec, cab=cab(repo), decisoes="- D-001 REQ-050, CA-050, ERR-050 e CA-051 mudam. Alternativas: nenhuma. Por quê: pedido do PO."), repo)
    assert not tem(com, "já existe")


def test_deltas_contra_a_fonte(repo):
    assert tem(erros(ok(repo, normativa=NORM + "\n- MODIFIED RN-777 texto novo"), repo), "MODIFIED RN-777, mas RN-777 não existe")
    assert tem(erros(ok(repo, normativa=NORM + "\n- REMOVED RN-777 motivo da retirada"), repo), "REMOVED RN-777, mas RN-777 não existe")
    assert not tem(erros(ok(repo, normativa=NORM + "\n- MODIFIED RN-009 texto novo da regra"), repo), "RN-009")
    assert tem(erros(ok(repo, normativa=NORM + "\n- ADDED NRN-009 regra nova"), repo), "ADDED NRN-009") is False
    assert tem(erros(ok(repo, normativa=NORM + "\n- ADDED RN-009 regra nova"), repo), "deve usar o prefixo")


def test_arquivos_do_design(repo):
    d = design_novo(repo).replace(" (novo)", "")  # src/historico.py sem "(novo)" e inexistente
    assert tem(erros(ok(repo, design=d), repo), "src/historico.py não existe no repositório")
    d2 = design_novo(repo).replace("- `src/tela_soma.py`", "- `src/tela_soma.py` (novo)")
    assert tem(erros(ok(repo, design=d2), repo), "marcado '(novo)' mas já existe")
    d3 = design_novo(repo).replace("- `src/tela_soma.py`", "- `../fora.py` (novo)")
    assert tem(erros(ok(repo, design=d3), repo), "caminho inválido")
    d4 = design_novo(repo).replace("- `src/tela_soma.py`", "- `docs/spec/REQ.md`")
    assert tem(erros(ok(repo, design=d4), repo), "arquivo protegido")


def test_mais_arquivos_que_o_teto_manda_dividir_a_story(repo):
    extra = "".join(f"- `src/novo{i}.py` (novo)\n" for i in range(7))
    d = design_novo(repo).replace("- `src/tela_soma.py`\n", "- `src/tela_soma.py`\n" + extra)
    assert tem(erros(ok(repo, design=d), repo), "divida a story no chat antes de abrir a issue")


def test_repositorio_sem_arquivo_normativo_avisa_e_nao_confere_base(tmp_path):
    r = pk.conferir(pacote(), str(tmp_path), {})
    assert r.ok, r.erros
    assert any("não declara arquivo normativo" in a for a in r.avisos)


def test_arquivo_normativo_configurado_e_inexistente_para_com_erro(tmp_path):
    with pytest.raises(core.ErroFL, match="não existe no repositório"):
        pk.conferir(pacote(), str(tmp_path), CFG)


def test_cli_completo_e_so_forma(repo, tmp_path):
    import subprocess, sys
    (tmp_path / "x").mkdir()
    os.makedirs(os.path.join(repo, ".spec2run"), exist_ok=True)
    cfg = json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", ".spec2run", "config.json"), encoding="utf-8"))
    cfg["ids"] = CFG["ids"]; cfg["pacote"] = CFG["pacote"]; cfg["protegidos"] = CFG["protegidos"]
    json.dump(cfg, open(os.path.join(repo, ".spec2run", "config.json"), "w", encoding="utf-8"))
    arq = tmp_path / "p.md"
    arq.write_text(ok(repo, cab={}), encoding="utf-8")   # sem Base
    tools = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    def rodar(*extra):
        return subprocess.run([sys.executable, "-P", "-m", "spec2run", "pacote-conferir", "--repo", repo, "--arquivo", str(arq), *extra],
                              env={**os.environ, "PYTHONPATH": tools}, capture_output=True, text=True)
    assert rodar().returncode == 1
    a = rodar("--so-forma")
    assert a.returncode == 0, a.stdout + a.stderr


def test_added_provisorio_nao_colide_com_mencao_historica_no_repositorio(repo):
    """O REQ real cita IDs provisórios de tarefas antigas ("tarefa #47: NCA-009"). ID provisório é por story: não é colisão."""
    f = os.path.join(repo, "docs", "spec", "REQ.md")
    with open(f, "a", encoding="utf-8") as h:
        h.write("\nCA-081 — Confirmar cria (RF-018; tarefa #47: NCA-001)\nE reusar a chave devolve ERR-019 (tarefa #47: NERR-001)\n")
    assert not tem(erros(ok(repo), repo), "já existe")
    # ID DEFINITIVO que já existe continua sendo colisão
    assert tem(erros(ok(repo, normativa=NORM + "\n- ADDED CA-050 repetido"), repo), "deve usar o prefixo")


# ---- 3.0-b: iniciar a tarefa a partir do pacote pronto (sem chamada de IA para SPEC e DESIGN)
def _repo_do_robo(repo):
    """Repositório de teste com o config real (que o `iniciar` valida inteiro), com IDs e normativos do repositório de teste."""
    os.makedirs(os.path.join(repo, ".spec2run", "kit"), exist_ok=True)
    cfg = json.load(open(os.path.join(os.path.dirname(__file__), "..", "..", ".spec2run", "config.json"), encoding="utf-8"))
    def preencher(o):
        if isinstance(o, dict):
            return {k: preencher(v) for k, v in o.items()}
        if isinstance(o, list):
            return [preencher(v) for v in o]
        return ("cmd {arquivos}" if "{arquivos}" in o else "x") if isinstance(o, str) and o.startswith("<VALIDAR") else o
    cfg = preencher(cfg)
    cfg["ids"] = CFG["ids"]; cfg["pacote"] = CFG["pacote"]; cfg["protegidos"] = CFG["protegidos"]
    json.dump(cfg, open(os.path.join(repo, ".spec2run", "config.json"), "w", encoding="utf-8"))
    return cfg


def _iniciar(repo, corpo, tarefa="901"):
    import subprocess, sys
    arq = os.path.join(repo, "corpo.txt")
    open(arq, "w", encoding="utf-8").write(corpo)
    tools = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    humano = json.load(open(os.path.join(repo, ".spec2run", "config.json")))["humanos"][0]
    env = {**os.environ, "PYTHONPATH": tools}
    a = subprocess.run([sys.executable, "-P", "-m", "spec2run", "iniciar", "--repo", repo, "--tarefa", tarefa, "--pedido-arquivo", arq,
                        "--autor", humano, "--rotulador", humano], env=env, capture_output=True, text=True)
    est = subprocess.run([sys.executable, "-P", "-m", "spec2run", "estado", "--repo", repo, "--tarefa", tarefa], env=env, capture_output=True, text=True)
    return a, (json.loads(est.stdout) if est.returncode == 0 else None)


def _eventos(repo, tarefa="901"):
    return [json.loads(l) for l in open(os.path.join(repo, ".spec2run", "tarefas", tarefa, "registro.jsonl"), encoding="utf-8")]


def test_issue_com_pacote_pula_spec_e_design_e_para_no_l1(repo):
    _repo_do_robo(repo)
    texto = ok(repo)
    corpo = "## Título da issue\n\n~~~\n" + texto.strip("\n") + "\n~~~\n"      # o robô escreve o título antes do corpo; o kit manda a cerca
    a, est = _iniciar(repo, corpo)
    assert a.returncode == 0, a.stdout + a.stderr
    assert est["tipo"] == "HUMANO" and est["gate"] == "L1" and est["fase"] == "DESIGN"
    ev = _eventos(repo)
    assert [e["evento"] for e in ev] == ["TAREFA_CRIADA", "ENTREGA_ACEITA", "ENTREGA_ACEITA", "ENTREGA_ACEITA"]
    assert [(e["dados"]["papel"], e["dados"]["alvo"]) for e in ev[1:]] == [("SPECIFIER", "spec"), ("REVIEWER", "spec"), ("ARCHITECT", "design")]
    assert all(e["dados"]["fornecedor"] == "pacote" for e in ev[1:])               # nenhuma chamada de IA, nenhum CUSTO
    assert ev[0]["dados"]["pacote_hash"] == pk.hash_pacote(texto)                  # mesmo hash que o PO viu no chat, com ou sem cerca
    t = os.path.join(repo, ".spec2run", "tarefas", "901")
    for f in ("spec.md", "design.md", "pedido.md", "revisao-spec.md", "pacote.md"):
        assert os.path.isfile(os.path.join(t, f)), f
    assert "ADDED NREQ-001" in open(os.path.join(t, "pedido.md"), encoding="utf-8").read()   # a normativa vai no pedido


def test_issue_com_pacote_que_nao_passa_nao_inicia_nada(repo):
    _repo_do_robo(repo)
    ruim = ok(repo, normativa="- ADDED NREQ-001 só um")
    a, est = _iniciar(repo, "## T\n\n" + ruim)
    assert a.returncode != 0
    assert "não passou na conferência do robô" in a.stdout + a.stderr and "é item novo na SPEC" in a.stdout + a.stderr
    assert not os.path.exists(os.path.join(repo, ".spec2run", "tarefas", "901"))


def test_issue_com_pacote_de_base_velha_e_recusada(repo):
    _repo_do_robo(repo)
    texto = ok(repo)
    with open(os.path.join(repo, "docs", "spec", "REQ.md"), "a", encoding="utf-8") as h:
        h.write("\n- REQ-051 [FUNCIONAL][MUST][USUARIO] outro requisito\n")      # o REQ mudou depois do recorte (mesma versão, outro hash)
    a, _ = _iniciar(repo, "## T\n\n" + texto)
    assert a.returncode != 0 and "gere o recorte de novo" in a.stdout + a.stderr


def test_issue_com_pacote_de_tipo_que_nao_inicia_tarefa_e_recusada(repo):
    _repo_do_robo(repo)
    a, _ = _iniciar(repo, "## T\n\n" + ok(repo, cab={**cab(repo), "Tipo": "EPICO"}))
    assert a.returncode != 0
    assert not os.path.exists(os.path.join(repo, ".spec2run", "tarefas", "901"))


def test_issue_sem_pacote_segue_o_caminho_de_antes(repo):
    _repo_do_robo(repo)
    a, est = _iniciar(repo, "## Pedido comum\n\nFazer uma coisa.\n")
    assert a.returncode == 0, a.stdout + a.stderr
    assert est["tipo"] == "AGENTE" and est["papel"] == "SPECIFIER" and est["fase"] == "NOVA"
    assert [e["evento"] for e in _eventos(repo)] == ["TAREFA_CRIADA"]


# ---- proteção 1 (item 2.1): critérios e testes ligados ao que o pacote altera
MATRIZ = """
| RF-013 | RN-009 | ENT-011 | FL-001 | US-001 | CA-050, CA-051, CA-052 | — | x | CMP | IMP-002 |
| RF-020 | RN-099 | ENT-011 | FL-001 | US-001 | CA-060 | — | x | CMP | IMP-002 |
"""


def _repo_com_matriz(repo):
    f = os.path.join(repo, "docs/spec/REQ.md")
    open(f, "a", encoding="utf-8").write(MATRIZ)
    os.makedirs(os.path.join(repo, "tests/integracao"), exist_ok=True)
    open(os.path.join(repo, "tests/integracao/a.test.ts"), "w", encoding="utf-8").write("it('CA-052 antigo', () => {})\n")
    open(os.path.join(repo, "tests/integracao/b.test.ts"), "w", encoding="utf-8").write("it('CA-0520 outro', () => {})\n")


def _cfg_testes():
    c = dict(CFG)
    c["testes"] = {"globs": ["tests/**"]}
    return c


def _avisos(repo, normativa):
    r = pk.conferir(ok(repo, normativa=normativa, cab=cab(repo)), repo, _cfg_testes())
    return [a for a in r.avisos if "ligado a critérios" in a]


def test_alterar_rn_lista_cas_ligados_e_testes(repo):
    _repo_com_matriz(repo)
    av = _avisos(repo, NORM + "\n- MODIFIED RN-009 texto novo da regra")
    assert len(av) == 1
    assert "CA-050" in av[0] and "CA-051" in av[0] and "CA-052" in av[0]
    assert "CA-052 (tests/integracao/a.test.ts)" in av[0]      # palavra inteira: CA-0520 não conta
    assert "b.test.ts" not in av[0] and "CA-060" not in av[0]  # outra linha da matriz fica de fora
    assert "Sem teste que cite: CA-050, CA-051" in av[0]


def test_ca_que_o_pacote_cita_nao_entra_na_lista(repo):
    _repo_com_matriz(repo)
    spec = SPEC_NOVA.replace("## Critérios de aceite", "## Critérios de aceite\n- NCA-009 (NREQ-001) Dado CA-052 Quando x Então y", 1)
    r = pk.conferir(ok(repo, spec=spec, normativa=NORM + "\n- MODIFIED RN-009 texto novo da regra", cab=cab(repo)), repo, _cfg_testes())
    av = [a for a in r.avisos if "ligado a critérios" in a]
    assert av and "CA-052" not in av[0].split("Testes que mencionam")[0]


def test_sem_modified_ou_removed_nao_avisa(repo):
    _repo_com_matriz(repo)
    assert _avisos(repo, NORM) == []


def test_aviso_nao_bloqueia(repo):
    _repo_com_matriz(repo)
    r = pk.conferir(ok(repo, normativa=NORM + "\n- MODIFIED RN-009 texto novo da regra", cab=cab(repo)), repo, _cfg_testes())
    assert r.ok, r.erros
