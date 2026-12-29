"""CLI do Spec2Run Light. Uso: python -P -m spec2run <comando> --repo <dir> --tarefa <n> ...

Sempre com -P: sem ele o Python procura módulos primeiro na pasta atual, que é a branch da
tarefa, onde um agente poderia ter deixado um json.py ou um spec2run/ falso.

Cada comando é um passo pequeno e determinístico chamado pelo workflow. O papel e o alvo
nunca vêm de fora: são sempre recalculados a partir do registro da tarefa, para que um
disparo manual ou um evento repetido não consiga pular etapa.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timedelta, timezone

from . import aplicar, core, pacote, previa_local, riscos
from .core import ErroFL

RAIZ_TAREFAS = ".spec2run/tarefas"


def _git(repo: str, *args: str) -> str:
    return subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True, text=True).stdout


def _tarefa(args) -> tuple[str, str]:
    # A tarefa é o número da issue. Só dígitos: o valor vira caminho de pasta e nome de branch.
    if not re.fullmatch(r"\d{1,9}", str(args.tarefa)):
        raise ErroFL(f"tarefa inválida: {args.tarefa!r} (use o número da issue)")
    rel = f"{RAIZ_TAREFAS}/{args.tarefa}"
    return rel, os.path.join(args.repo, rel)


def _saida_github(d: dict) -> None:
    destino = os.environ.get("GITHUB_OUTPUT")
    linhas = [f"{k}={v}" for k, v in d.items() if isinstance(v, (str, int)) and "\n" not in str(v)]
    if destino:
        with open(destino, "a", encoding="utf-8") as f:
            f.write("\n".join(linhas) + "\n")
    else:
        print("\n".join(linhas))


def cmd_checar_config(args):
    cfg = core.carregar_config(args.repo)
    for a in core.avisos_config(cfg):
        print(a)
    print("config.json válido")


def cmd_verificar_ordem_ci(args):
    """Na instalação: a ordem dos passos do GREEN tem de ser a do CI do repositório (DL-60).
    Procura o comando de cada passo no arquivo do CI e confere se a sequência é a mesma."""
    cfg = core.carregar_config(args.repo)
    if core.fluxo(cfg) != "1.4":
        print("verificação da ordem do CI só vale no fluxo 1.4")
        return
    ci = cfg.get("ci_do_repositorio")
    if not ci:
        raise ErroFL("sem ci_do_repositorio no config.json: não há CI para comparar")
    caminho = os.path.join(args.repo, ".github", "workflows", ci)
    if not os.path.isfile(caminho):
        raise ErroFL(f"o CI {ci} não existe em .github/workflows")
    texto = re.sub(r"\s+", " ", core.ler(caminho))
    achados, ausentes = [], []
    for nome in core.ordem_green(cfg, "ELEVADO"):
        cmd = ((cfg["comandos"].get(nome) or {}).get("cmd") or "").strip()
        if not cmd:
            continue
        pos = texto.find(re.sub(r"\s+", " ", cmd))
        (achados if pos >= 0 else ausentes).append((pos, nome))
    erros = []
    ordem_ci = [n for _, n in sorted(achados)]
    ordem_cfg = [n for _, n in achados]
    if ordem_ci != ordem_cfg:
        erros.append(f"ordem diferente: o CI roda {' > '.join(ordem_ci)}; o GREEN roda {' > '.join(ordem_cfg)}. "
                     "Ajuste green_ordem no config.json (a main) ou o CI, para serem iguais")
    for _, n in ausentes:
        print(f"AVISO: o comando de {n} não aparece literalmente no CI; confira à mão se a posição dele é a mesma")
    if erros:
        raise ErroFL("\n".join(erros))
    print(f"ordem do GREEN confere com o CI ({ci}): " + " > ".join(ordem_cfg))


def _iniciar_do_pacote(args, cfg: dict, d: str, texto: str) -> None:
    """3.0: a issue traz um pacote conferido no chat. O robô confere de novo e, se passa, grava SPEC e DESIGN do pacote e
    registra as entregas do SPECIFIER, do REVIEWER (spec) e do ARCHITECT como aceitas, sem chamar IA nenhuma. O PO continua
    decidindo no L1. A revisão por IA da definição só liga por sinal de risco (decisão do PO de 24/12); aqui o carimbo é do código."""
    try:
        imp = pacote.preparar_importacao(texto, args.repo, cfg)
    except ErroFL:
        shutil.rmtree(d, ignore_errors=True)       # nada iniciado: a issue pode ser corrigida e marcada de novo
        raise
    r = imp["resultado"]
    pedido = imp["pedido"]
    if len(pedido) > core.MAX_PEDIDO:
        shutil.rmtree(d, ignore_errors=True)
        raise ErroFL(f"normativa, decisões e fora de escopo do pacote somam {len(pedido)} caracteres e o limite do pedido é {core.MAX_PEDIDO}: "
                     "divida a tarefa no chat")
    for nome, conteudo in (("pedido.md", f"# Pedido (issue #{args.tarefa})\n\n{pedido}"), ("spec.md", imp["spec"]),
                           ("pacote.md", pacote.normalizar(texto)),
                           ("revisao-spec.md", "VEREDITO: APROVADO\n\nA revisão por IA não rodou: a SPEC veio de um pacote conferido por código "
                            f"({r.hash}).\n")):
        with open(os.path.join(d, nome), "w", encoding="utf-8") as f:
            f.write(conteudo)
    if imp["design"]:
        with open(os.path.join(d, "design.md"), "w", encoding="utf-8") as f:
            f.write(imp["design"] if imp["design"].endswith("\n") else imp["design"] + "\n")
    reg = core.Registro(d)
    reg.anexar("TAREFA_CRIADA", {"issue": int(args.tarefa), "versao": core.VERSAO, "config_sha256": core.sha256(core.canonico(cfg)),
                                  "pacote_hash": r.hash, "pacote_kit": imp["pacote"].campos.get("kit")})
    entregas = [("SPECIFIER", "spec"), ("REVIEWER", "spec")] + ([("ARCHITECT", "design")] if imp["design"] else [])
    for papel, alvo in entregas:
        dados = core.checar_entrega(args.repo, d, papel, alvo, cfg)
        dados.update({"papel": papel, "alvo": alvo, "arquivos_alterados": [], "fornecedor": "pacote", "modelo": r.hash,
                      "tentativa": 1, "origem": "pacote"})
        reg.anexar("ENTREGA_ACEITA", dados)
    print(f"tarefa {args.tarefa} criada em {_tarefa(args)[0]} a partir do pacote {r.hash} (sem chamada de IA para SPEC e DESIGN)")


def cmd_iniciar(args):
    cfg = core.carregar_config(args.repo)
    rel, d = _tarefa(args)
    # O corpo da issue vira prompt dos agentes. Só vale pedido escrito E marcado por alguém de
    # 'humanos': num repositório público qualquer pessoa abre issue.
    for quem, papel in ((args.autor, "autor da issue"), (args.rotulador, "quem marcou a issue")):
        if quem not in cfg["humanos"]:
            raise ErroFL(f"{papel} (@{quem}) não está em 'humanos' do config.json: a tarefa não foi iniciada")
    if core.Registro(d).eventos():
        print(f"tarefa {args.tarefa} já iniciada"); return
    os.makedirs(d, exist_ok=True)
    pedido = core.ler(args.pedido_arquivo)
    texto_pacote = pacote.extrair_do_pedido(pedido)
    if texto_pacote is not None:
        _iniciar_do_pacote(args, cfg, d, texto_pacote)
        return
    with open(os.path.join(d, "pedido.md"), "w", encoding="utf-8") as f:
        texto = pedido.strip()
        if len(texto) > core.MAX_PEDIDO:
            texto = texto[:core.MAX_PEDIDO] + "\n\n[pedido cortado: divida a tarefa]"
        f.write(f"# Pedido (issue #{args.tarefa})\n\n{texto}\n")
    core.Registro(d).anexar("TAREFA_CRIADA", {"issue": int(args.tarefa), "versao": core.VERSAO,
                                               "config_sha256": core.sha256(core.canonico(cfg))})
    print(f"tarefa {args.tarefa} criada em {rel}")


def _proxima(args) -> tuple[dict, dict, core.Estado]:
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    if not core.Registro(d).eventos():
        raise ErroFL(f"tarefa {args.tarefa} não iniciada: marque a issue com o rótulo spec2run")
    st = core.estado(d, cfg)
    nx = st.proxima()
    if nx["tipo"] == "AGENTE":
        nx.update(core.rota(cfg, nx["papel"]))
    return nx, cfg, st


def proximos_comandos(nx: dict, st: core.Estado) -> str:
    """Comandos prontos para copiar e colar em cada ponto de decisão (DL-60: o PO nunca usa terminal)."""
    g = nx.get("gate")
    if g == "L1":
        if st.fatia and not st.seguir_assim:
            return "/s2r dividir\n\nOu, para seguir com a tarefa inteira:\n/s2r seguir-assim"
        if st.exige_chg:
            return "/s2r aceitar-itens\n\nSe não quer esses itens:\n/s2r rejeitar spec <o que mudar>"
        return "/s2r aprovar\n\nSe não concordar:\n/s2r rejeitar spec <o que mudar>"
    if g == "NORMATIVA":
        return "/s2r aprovar normativa\n\nSe não concordar:\n/s2r rejeitar normativa <o que corrigir>"
    if g == "NORMATIVA_ESPERA":
        return ""
    if g == "TESTES":
        return "/s2r aprovar testes"
    if g == "L4":
        return "/s2r aprovar codigo\n\nSe não concordar:\n/s2r rejeitar codigo <motivo>"
    if g == "BLOQUEIO":
        return "/s2r retomar\n\nOu, para encerrar a tarefa:\n/s2r cancelar"
    if g == "ACEITE":
        ids = [c["id"] for c in st.cas] or ["CA-001"]
        return ("\n".join(f"/s2r aceite {i} atende" for i in ids) +
                "\n\nSe algum não atender, troque a linha por uma destas:\n"
                "/s2r aceite <CA> nao-atende defeito <o que você viu>\n/s2r aceite <CA> nao-atende requisito <o que você esperava>")
    if g == "RISCOS":
        pend = [i for i in st.riscos_itens if i["chave"] not in st.aceitos]
        leves = [i["id"] for i in pend if i["nivel"] == "C"]
        linhas = []
        if leves:
            linhas.append(f"/s2r aceitar {leves[0]} a {leves[-1]}      (aceita os riscos leves juntos: {', '.join(leves)})"
                          if len(leves) > 1 else f"/s2r aceitar {leves[0]}")
        linhas += [f"/s2r aceitar {i['id']} <por que você aceita este risco>" for i in pend if i["nivel"] in ("A", "B")]
        linhas += ["", "Se não quiser aceitar um risco (a IA tenta mitigar):", "/s2r nao-aceitar <R-xx> <motivo>"]
        return "\n".join(linhas)
    if g == "RISCO_A":
        return "/s2r rejeitar codigo <o que corrigir>\n\nOu, para encerrar a tarefa:\n/s2r cancelar"
    if g == "MITIGACAO":
        return "/s2r seguir\n\nOu, para encerrar a tarefa:\n/s2r cancelar"
    if g == "TETO":
        esc = (st.teto or {}).get("escopo")
        if (st.teto or {}).get("credito"):
            return ("/s2r retomar   (depois de recarregar o crédito no site do fornecedor)\n"
                    "/s2r aguardar   (se o fornecedor só libera no próximo ciclo)\n\n(escolha uma das duas)")
        if esc == "tarefa_chamadas":
            return "/s2r limite <novo total de chamadas, por exemplo 40>\n\nOu, para encerrar a tarefa:\n/s2r cancelar"
        return "/s2r limite <novo limite em US$, por exemplo 5>\n/s2r aguardar\n\n(escolha uma das duas)"
    if g == "ESGOTAMENTO":
        repetido = (st.esgotamento or {}).get("causa") in ("mesmo_erro", "leituras_completas")
        return ("" if repetido else "/s2r retomar   (só se algo mudou)\n") + "/s2r dividir\n/s2r cancelar\n\n(escolha uma das opções acima)"
    if g == "ESCOPO":
        return "/s2r cancelar"
    return ""


def passo_atual(nx: dict, st: core.Estado) -> str:
    """DL-91: uma frase dizendo o que a tarefa espera agora, para toda recusa de comando dizer o próximo passo."""
    t = nx.get("tipo")
    if st.bloqueio and t != "FIM":
        return f"A tarefa está bloqueada ({st.bloqueio[:300]}). Comente /s2r retomar depois de corrigir, ou /s2r cancelar."
    if t == "HUMANO":
        cola = proximos_comandos(nx, st)
        return (f"Aguardando você ({nx.get('gate')}): {nx.get('pedido', '')[:600]}"
                + (f"\n\nComente:\n```\n{cola}\n```" if cola else ""))
    if t == "FIM":
        if nx.get("gate") == "MERGE":
            return ("Nada a decidir por você. Aguardando os checks do GitHub e o merge automático do pedido de mesclagem (PR). "
                    "Se o PR mostrar \"Workflows awaiting approval\", clique uma vez em \"Approve and run workflows\" no fim da página do PR.")
        return "A tarefa terminou; não há comando a dar."
    if t == "AGENTE":
        return f"O robô está trabalhando (próxima etapa: {nx.get('papel')}, {nx.get('alvo')}). Nada a fazer agora; ele avisa aqui quando precisar de você."
    return f"O robô está trabalhando (próxima etapa: {nx.get('etapa')}). Nada a fazer agora; ele avisa aqui quando precisar de você."


def mensagem(nx: dict, st: core.Estado, aviso: str = "") -> str:
    """Texto do comentário na issue: o que aconteceu e o que a pessoa precisa fazer."""
    if nx["tipo"] == "HUMANO":
        txt = f"**Spec2Run Light, sua vez ({nx['gate']}):** {nx['pedido']}"
        if aviso:
            txt += "\n\n" + aviso
        cola = proximos_comandos(nx, st)
        if cola:
            txt += ("\n\nTudo se faz pelo navegador, comentando nesta issue. Copie, ajuste o que estiver entre < > e cole "
                    f"como comentário:\n```\n{cola}\n```")
        if st.feedback:
            txt += f"\n\nÚltimo retorno:\n```\n{st.feedback[:3000]}\n```"
        return txt
    if nx["tipo"] == "FIM":
        return f"**Spec2Run Light:** {nx['motivo']}."
    if nx["tipo"] == "AGENTE":
        return f"Spec2Run Light: próxima etapa {nx['papel']} ({nx['alvo']}), tentativa {nx['tentativa']}."
    if nx["tipo"] in ("LOCAL", "PREVIA"):
        return f"Spec2Run Light: próxima etapa {nx['etapa']} ({nx['descricao']})."
    return f"Spec2Run Light: próxima etapa de máquina {nx['etapa']} ({nx['descricao']})."


def _repo_slug(repo: str) -> str:
    s = os.environ.get("GITHUB_REPOSITORY", "")
    if not s:
        m = re.search(r"github\.com[:/]([^/\s]+/[^/\s]+?)(?:\.git)?\s*$", _git(repo, "remote", "get-url", "origin").strip())
        s = m.group(1) if m else ""
    return s


def _previa_local(repo: str, st, tarefa: str) -> str:
    """DL-72/73: bloco de PowerShell da prévia local, ou a recusa em português se a composição não passar na conferência."""
    if st.previa_modo != "docker_local" or not st.previa_commit:
        return ""
    try:
        compose = _git(repo, "show", f"{st.previa_commit}:{previa_local.ARQUIVO_COMPOSE}")
    except subprocess.CalledProcessError:
        return (f"A prévia local não pode ser montada: o arquivo {previa_local.ARQUIVO_COMPOSE} não existe neste commit. "
                "Comente /s2r diagnostico e leve o texto ao assistente.")
    motivos = previa_local.recusas_compose(compose)
    if motivos:
        return ("**A prévia local foi RECUSADA e nenhum comando foi gerado**, porque o arquivo da prévia pede acesso ao seu computador:\n"
                + "\n".join(f"- {m}" for m in motivos[:10])
                + "\n\nNão rode a prévia assim. Comente /s2r diagnostico e leve o texto ao assistente, ou /s2r cancelar.")
    try:
        bloco = previa_local.bloco_powershell(tarefa, _repo_slug(repo), st.previa_commit, previa_local.porta_local(compose))
    except ValueError as e:
        return f"A prévia local não pode ser montada: {e}. Comente /s2r diagnostico e leve o texto ao assistente."
    return ("Para ver a prévia: abra o Docker Desktop, abra o PowerShell, cole o bloco abaixo e aperte Enter. "
            "Ele baixa o código exato desta tarefa, sobe a prévia, abre o endereço no navegador e, quando você apertar Enter de novo, "
            "desliga tudo e apaga a pasta temporária.\n\n```powershell\n" + bloco + "\n```")


def _aviso_propagacao(repo: str, tarefa_dir: str, cfg: dict) -> str:
    """DL-93: no primeiro pedido de aprovação da tarefa (SPEC e DESIGN), lembra a propagação pendente de tarefas anteriores."""
    tarefa = os.path.basename(os.path.abspath(tarefa_dir))
    spec = os.path.join(tarefa_dir, "spec.md")
    return core.texto_propagacao(core.propagacoes_pendentes(repo, cfg, tarefa), core.ler(spec) if os.path.isfile(spec) else "")


def cmd_estado(args):
    nx, cfg_, st = _proxima(args)
    _, d = _tarefa(args)
    nx["fase"] = st.fase
    if nx.get("tipo") == "AGENTE":
        nx["espera_s"] = core.espera_fornecedor(st)   # DL-100: depois de instabilidade do fornecedor, espera antes de chamar
    if args.formato == "github":
        _saida_github({k: v for k, v in nx.items() if k != "feedback"})
        if args.mensagem_arquivo:
            extra = ""
            if nx.get("gate") == "L4":
                extra = core.texto_l4(d, st)
            elif nx.get("gate") == "ACEITE":
                extra = "\n\n" + riscos.texto_roteiro(st.cas, st.previa_url, st.previa_instrucao, st.previa_modo,
                                                       _previa_local(args.repo, st, args.tarefa))
            elif nx.get("gate") in ("RISCOS", "RISCO_A", "MITIGACAO"):
                extra = riscos.mensagem_riscos(d, st)
            with open(args.mensagem_arquivo, "w", encoding="utf-8") as f:
                f.write(core.para_o_po(mensagem(nx, st, _aviso_propagacao(args.repo, d, cfg_) if nx.get("gate") == "L1" else "") + extra))
    else:
        print(json.dumps(nx, ensure_ascii=False, indent=2))


def cmd_prompt(args):
    nx, cfg, _ = _proxima(args)
    if nx["tipo"] != "AGENTE":
        raise ErroFL(f"nenhum agente a acionar agora ({nx['tipo']})")
    _, d = _tarefa(args)
    diff = core.ler(args.diff_arquivo) if args.diff_arquivo else None
    plano = json.loads(core.ler(args.plano_arquivo)) if args.plano_arquivo else None
    if args.parte and not plano:
        raise ErroFL("--parte exige --plano-arquivo")
    sys.stdout.write(core.montar_prompt(args.repo, d, nx["papel"], nx["alvo"], cfg, diff, plano, args.parte))


def _reviewer_codigo(args) -> tuple[dict, dict, core.Estado]:
    nx, cfg, st = _proxima(args)
    if not (nx["tipo"] == "AGENTE" and nx["papel"] == "REVIEWER" and nx["alvo"] == "codigo"):
        raise ErroFL(f"a revisão do código não é a próxima etapa ({nx.get('papel') or nx['tipo']})")
    return nx, cfg, st


def cmd_plano_revisao(args):
    """Antes da revisão do código: mede o diff real e decide se cabe numa chamada ou precisa de partes (DL-61).
    Escreve plano.json, diff-<n>.txt de cada parte e n_partes (1 = fluxo de sempre) na pasta de saída."""
    _, cfg, st = _reviewer_codigo(args)
    plano = core.plano_revisao(_diff_tarefa(args.repo, args.base), cfg, st.cobertura_revisao, st.leituras_completas)
    os.makedirs(args.saida_dir, exist_ok=True)
    n = 1
    usar_partes = bool(plano and (len(plano["partes"]) > 1 or plano.get("modo") == "incremental"))
    if plano and plano.get("parar"):
        # DL-85: leituras completas esgotadas. Não chama o REVIEWER; o aceitar-entrega registra o esgotamento.
        with open(os.path.join(args.saida_dir, "parar"), "w", encoding="utf-8") as f:
            f.write(plano["parar"]["motivo"])
        print(f"revisão parada antes de gastar: {plano['parar']['motivo']}")
        usar_partes = False
    if usar_partes:
        n = len(plano["partes"])
        for i, texto in enumerate(plano.pop("textos"), 1):
            with open(os.path.join(args.saida_dir, f"diff-{i}.txt"), "w", encoding="utf-8") as f:
                f.write(texto)
        with open(os.path.join(args.saida_dir, "plano.json"), "w", encoding="utf-8") as f:
            json.dump(plano, f, ensure_ascii=False, indent=1)
        with open(os.path.join(args.saida_dir, "usar_partes"), "w", encoding="utf-8") as f:
            f.write("1")
    with open(os.path.join(args.saida_dir, "n_partes"), "w", encoding="utf-8") as f:
        f.write(str(n))
    modo = f", leitura {plano['modo']}" + (f" ({len(plano['cobertos'])} arquivo(s) já aprovados não reenviados)" if plano.get("cobertos") else "") if plano else ""
    print(f"partes={n}" + (f" ({plano['total_caracteres']} caracteres, limite {plano['limite']} por parte{modo})" if plano else ""))


def _usd_das_saidas(pasta: str | None) -> list[tuple[int, str]]:
    """[(n, texto)] das saídas da CLI de cada parte (arquivos saida-parte-<n>.json), em ordem."""
    if not pasta or not os.path.isdir(pasta):
        return []
    out = []
    for nome in os.listdir(pasta):
        m = re.fullmatch(r"saida-parte-(\d{1,2})\.json", nome)
        if m:
            out.append((int(m.group(1)), core.ler(os.path.join(pasta, nome))))
    return sorted(out)


def _orcamento_esgotado(cfg: dict, st: core.Estado, d: str, n_partes: int, saidas: list[tuple[int, str]]) -> dict | None:
    """Se o teto da tarefa impede a revisão em partes, devolve o TETO_ATINGIDO a registrar; senão None.
    Chamadas: a revisão precisa das n partes ou de nenhuma (parte lida sem as outras não aprova nada).
    Dólares: soma o custo já registrado e o das partes desta rodada."""
    livres = core.chamadas_livres(cfg, st, d)
    mx = st.chamadas_max or (cfg.get("limites") or {}).get("chamadas_por_tarefa")
    if livres is not None and not saidas and n_partes > livres:
        return {"escopo": "tarefa_chamadas", "chamadas": int(mx) - livres, "limite": int(mx),
                "motivo": f"a revisão em {n_partes} partes precisa de {n_partes} chamadas e restam {livres} das {mx} desta tarefa"}
    lim_t = st.limite_tarefa_usd or (cfg.get("orcamento") or {}).get("limite_por_tarefa_usd")
    gasto = core.gasto_da_tarefa(d) + sum(core.custo_da_saida(t) or 0 for _, t in saidas)
    if lim_t and gasto >= lim_t:
        return {"escopo": "tarefa_usd", "gasto": round(gasto, 4), "limite": lim_t,
                "motivo": f"gasto de US$ {gasto:.2f} nesta tarefa, limite de US$ {lim_t:.2f}"}
    return None


def cmd_parte_liberada(args):
    """Antes de cada chamada da revisão em partes: o teto da tarefa ainda permite? Sai com 4 se não (o workflow para)."""
    nx, cfg, st = _reviewer_codigo(args)
    _, d = _tarefa(args)
    plano = json.loads(core.ler(args.plano_arquivo))
    saidas = _usd_das_saidas(args.saidas_dir)
    t = _orcamento_esgotado(cfg, st, d, len(plano["partes"]), saidas if args.parte > 1 else [])
    if t:
        print(f"revisão em partes parada antes da parte {args.parte}: {t['motivo']}")
        sys.exit(4)
    print(f"parte {args.parte} liberada")


def cmd_parte_guardar(args):
    _, d = _tarefa(args)
    guardados = core.guardar_parte(d, args.parte)
    print(f"parte {args.parte}: guardado {', '.join(guardados) or 'nada (o REVIEWER não entregou)'}")


def cmd_aceitar_entrega(args):
    """Roda no job de publicação, com a entrega do agente já aplicada na árvore.

    Se a entrega for recusada, a árvore volta ao commit anterior antes de registrar a
    recusa: o que o agente escreveu fora das regras nunca chega à branch.
    """
    nx, cfg, st0 = _proxima(args)
    if nx["tipo"] != "AGENTE":
        raise ErroFL(f"nenhuma entrega esperada agora ({nx['tipo']})")
    rel, d = _tarefa(args)
    papel, alvo = nx["papel"], nx["alvo"]
    _git(args.repo, "add", "-A")
    raw = _git(args.repo, "diff", "--cached", "--raw", "--no-renames")
    v14 = core.fluxo(cfg) == "1.4"
    saida = None
    tam = _tamanhos(getattr(args, "tamanhos", None))
    if args.saida_agente and os.path.isfile(args.saida_agente):
        saida = core.ler(args.saida_agente)
    # Revisão em partes (DL-61): o plano é recalculado aqui, do diff real; nada do plano vem do agente.
    plano = (core.plano_revisao(_diff_tarefa(args.repo, args.base), cfg, st0.cobertura_revisao, st0.leituras_completas)
             if (v14 and papel == "REVIEWER" and alvo == "codigo") else None)
    if plano and plano.get("parar"):
        # DL-85: o limite de leituras completas do REVIEWER foi atingido. Nenhuma chamada foi feita; o PO decide.
        _git(args.repo, "reset", "-q", "--hard", "HEAD")
        _git(args.repo, "clean", "-fdq")
        core.Registro(d).anexar("ESGOTAMENTO", {"papel": papel, "causa": "leituras_completas", **plano["parar"]})
        print(f"revisão parada antes de gastar: {plano['parar']['motivo']}")
        return
    multi = bool(plano and (len(plano["partes"]) > 1 or plano.get("modo") == "incremental"))
    saidas = _usd_das_saidas(args.saidas_partes) if multi else []
    if multi:
        faltam = [p["n"] for p in plano["partes"]
                  if not (os.path.isfile(core.arquivo_parte(d, "revisao-codigo.md", p["n"]))
                          and os.path.isfile(core.arquivo_parte(d, "parecer-l4.md", p["n"])))]
        teto = _orcamento_esgotado(cfg, st0, d, len(plano["partes"]), saidas) if faltam else None
        if teto:
            # O teto da tarefa parou a revisão: não é defeito da entrega, não gasta tentativa. O custo já feito fica registrado.
            _git(args.repo, "reset", "-q", "--hard", "HEAD")
            _git(args.repo, "clean", "-fdq")
            _custos_partes(args.repo, d, cfg, nx, saidas, plano, tam, antes=True)
            if not core.estado(d, cfg).teto:
                core.Registro(d).anexar("TETO_ATINGIDO", {"papel": papel, **teto})
            print(f"revisão em partes parada pelo teto da tarefa: {teto['motivo']}")
            return
    parte_com_erro = None
    try:
        if multi:
            for n, txt in saidas:
                erro_cli, credencial = core.diagnosticar_saida_cli(txt)
                if erro_cli:
                    saida, parte_com_erro = txt, n
                    raise core.ErroAgente(f"{papel} (parte {n} de {len(plano['partes'])}): {erro_cli}", credencial,
                                          core.categoria_falha_cli(txt))
        else:
            erro_cli, credencial = core.diagnosticar_saida_cli(saida)
            if erro_cli:
                raise core.ErroAgente(f"{papel}: {erro_cli}", credencial, core.categoria_falha_cli(saida))
        caminhos = core.checar_escopo(raw, papel, alvo, rel, cfg)
        if papel in ("BUILDER", "TEST_DESIGNER"):
            core.checar_marcadores(_git(args.repo, "diff", "--cached", "-U0", "--no-renames", "--no-color"), papel, cfg)
        if papel == "TEST_DESIGNER" and alvo == "testes_green":
            # a lista vem do HEAD (já registrada), não do que o agente acabou de escrever em testes.txt
            antes = _mostrar(args.repo, "HEAD", rel.rstrip("/") + "/testes.txt") or ""
            core.checar_testes_da_tarefa(raw, [l.strip() for l in antes.splitlines() if l.strip() and not l.startswith("#")], cfg)
        if papel == "TEST_DESIGNER" and alvo == "testes_mutacao":
            core.checar_so_acrescimo(_git(args.repo, "diff", "--cached", "-U0", "--no-renames", "--no-color"), cfg)
        if papel == "BUILDER":
            core.checar_campos_protegidos(caminhos, lambda c: _mostrar(args.repo, "HEAD", c),
                                          lambda c: _mostrar(args.repo, "", c), cfg)
        consolidado = core.consolidar_revisao(d, plano) if multi else None
        dados = core.checar_entrega(args.repo, d, papel, alvo, cfg)
        if papel == "TEST_DESIGNER":
            dados["testes_modificados"] = core.testes_modificados(raw, cfg)
        if papel == "REVIEWER" and alvo == "codigo":
            if plano is not None:
                nao_lidos, n, lim = plano["nao_lidos"], plano["total_caracteres"], plano["limite"]
            else:
                lim = core.max_diff(cfg)
                _, nao_lidos, n = core.preparar_diff(_diff_tarefa(args.repo, args.base), cfg["testes"]["globs"], lim)
            dados.update({"diff_caracteres": n, "diff_limite": lim, "diff_cortado": bool(nao_lidos), "arquivos_nao_lidos": nao_lidos[:30]})
            if multi:
                usd = {n_: core.custo_da_saida(t) for n_, t in saidas}
                dados["partes"] = [dict(p, usd=usd.get(p["n"])) for p in consolidado["partes"]]
                dados["cobertura"] = consolidado["cobertura"]
            elif plano and dados.get("veredito") == "APROVADO" and not nao_lidos:
                dados["cobertura"] = {n_: h for p in plano["partes"] for n_, h in (p.get("hashes") or {}).items()}
            dados["modo"] = (plano or {}).get("modo", "completa")
            if dados["modo"] == "incremental":
                # DL-102 (R1): quantas partes uma leitura completa teria pedido; mede a economia da incremental
                completo = core.plano_revisao(_diff_tarefa(args.repo, args.base), cfg, None, 0)
                if completo:
                    dados["partes_completa"] = len(completo["partes"])
                    dados["partes_evitadas"] = max(0, len(completo["partes"]) - len(plano["partes"]))
            if dados.get("veredito") == "BLOQUEADO":
                rev_md = core.ler(os.path.join(d, "revisao-codigo.md")) if os.path.isfile(os.path.join(d, "revisao-codigo.md")) else ""
                dados["achados_bloqueantes"] = [l[2:].strip()[:300] for l in rev_md.splitlines() if l.startswith("- [BLOQUEANTE]")][:20]
        dados.update({"papel": papel, "alvo": alvo, "arquivos_alterados": caminhos,
                      "fornecedor": nx["fornecedor"], "modelo": nx["modelo"], "tentativa": nx["tentativa"]})
        core.Registro(d).anexar("ENTREGA_ACEITA", dados)
        if v14:
            if multi:
                _custos_partes(args.repo, d, cfg, nx, saidas, plano, tam)
            else:
                _custo_e_teto(args.repo, d, cfg, nx, saida, tam)
        print(f"entrega de {papel} aceita" + (f" ({len(plano['partes'])} partes)" if multi else ""))
    except ErroFL as e:
        _git(args.repo, "reset", "-q", "--hard", "HEAD")
        _git(args.repo, "clean", "-fdq")
        if not core.Registro(d).eventos():
            raise ErroFL("registro.jsonl não está no último commit da branch: a máquina precisa commitar cada etapa")
        recusa = {"papel": papel, "alvo": alvo, "motivo": str(e)[:6000],
                  "credencial": bool(getattr(e, "credencial", False)),
                  "fornecedor": nx["fornecedor"], "tentativa": nx["tentativa"]}
        categoria = getattr(e, "categoria", None) if isinstance(e, core.ErroAgente) else None
        if v14 and isinstance(e, core.ErroAgente) and core.eh_teto_gasto(saida or str(e)):
            recusa["teto"] = True   # o fornecedor disse que o crédito ou a cota acabou: sinal real de teto de gasto
        elif categoria:
            recusa["categoria"] = categoria   # DL-100: falha do fornecedor, não gasta tentativa nem chamada
            volta = core.volta_em(saida or str(e))
            if volta:
                recusa["volta_em"] = volta
        if "não alterou nada" in str(e) and saida:
            recusa["resposta_agente"] = core.resposta_do_agente(saida)
        core.Registro(d).anexar("ENTREGA_RECUSADA", recusa)
        if v14:
            erro_forn = bool(categoria or recusa.get("teto"))
            if multi:
                _custos_partes(args.repo, d, cfg, nx, saidas, plano, tam, erro_parte=parte_com_erro if erro_forn else None)
            else:
                _custo_e_teto(args.repo, d, cfg, nx, saida, tam, erro_fornecedor=erro_forn)
        print(f"entrega de {papel} recusada:\n{e}")
        sys.exit(3)


def _tamanhos(arquivo: str | None) -> dict:
    """tamanhos.json escrito pelo job do agente: {"geral": N, "partes": {"1": N}} (caracteres enviados ao agente)."""
    try:
        return json.loads(core.ler(arquivo)) if arquivo and os.path.isfile(arquivo) else {}
    except (ValueError, OSError):
        return {}


def _custo_e_teto(repo: str, d: str, cfg: dict, nx: dict, saida: str | None, tamanhos: dict | None = None,
                  erro_fornecedor: bool = False) -> None:
    """1.4: registra o custo que a CLI informa (None se não informa) e para a tarefa se o limite do
    ciclo foi atingido. Só mede o que a CLI informa: o resto é 'gasto não medido' no relatório."""
    usd = core.custo_da_saida(saida)
    reg = core.registro_de_custo(cfg, nx, usd, core.rodada_do_papel(d, nx["papel"], nx.get("alvo")), (tamanhos or {}).get("geral"),
                                 len(saida) if saida is not None else None, core.uso_da_saida(saida))
    if erro_fornecedor:
        reg["erro_fornecedor"] = True   # DL-100: não conta no teto de chamadas
    core.Registro(d).anexar("CUSTO", reg)
    _checar_teto(repo, d, cfg, nx, reg["usd"])


def _custos_partes(repo: str, d: str, cfg: dict, nx: dict, saidas: list[tuple[int, str]], plano: dict, tamanhos: dict | None = None,
                   antes: bool = False, erro_parte: int | None = None) -> None:
    """Revisão em partes (DL-61): um evento CUSTO por chamada (cada parte conta como chamada no teto da tarefa), com
    o número da parte; depois confere os tetos uma vez. Cada parte a mais custa uma chamada, também para quem não informa US$."""
    ultimo = None
    for n, txt in saidas:
        usd = core.custo_da_saida(txt)
        ultimo = usd if usd is not None else ultimo
        reg = core.registro_de_custo(cfg, nx, usd, core.rodada_do_papel(d, nx["papel"], nx.get("alvo")) + (1 if antes else 0),
                                     ((tamanhos or {}).get("partes") or {}).get(str(n)), len(txt), core.uso_da_saida(txt))
        reg.update({"parte": n, "partes": len(plano["partes"])})
        if erro_parte is not None and n == erro_parte:
            reg["erro_fornecedor"] = True   # DL-100: a parte que o fornecedor recusou não conta no teto de chamadas
        usd = reg["usd"]
        core.Registro(d).anexar("CUSTO", reg)
    _checar_teto(repo, d, cfg, nx, ultimo)


def _checar_teto(repo: str, d: str, cfg: dict, nx: dict, usd: float | None) -> None:
    papel = nx["papel"]
    st = core.estado(d, cfg)
    if st.teto:
        return
    # Teto por TAREFA (1.4, DL-60): protege uma tarefa em laço de consumir o ciclo inteiro. Chamadas valem para todo
    # fornecedor; dólares só onde a CLI informa o custo.
    chamadas = core.chamadas_contadas(d)
    max_ch = st.chamadas_max or (cfg.get("limites") or {}).get("chamadas_por_tarefa")
    if max_ch and chamadas >= max_ch:
        core.Registro(d).anexar("TETO_ATINGIDO", {"papel": papel, "escopo": "tarefa_chamadas", "chamadas": chamadas, "limite": max_ch,
                                                 "motivo": f"{chamadas} chamadas de IA nesta tarefa, limite de {max_ch}"})
        return
    lim_t = st.limite_tarefa_usd or (cfg.get("orcamento") or {}).get("limite_por_tarefa_usd")
    gasto_t = round(sum(float(x["usd"]) for x in (e["dados"] for e in core.Registro(d).eventos() if e["evento"] == "CUSTO") if x.get("usd") is not None), 4)
    if lim_t and gasto_t >= lim_t:
        core.Registro(d).anexar("TETO_ATINGIDO", {"papel": papel, "escopo": "tarefa_usd", "gasto": gasto_t, "limite": lim_t,
                                                 "motivo": f"gasto de US$ {gasto_t:.2f} nesta tarefa, limite de US$ {lim_t:.2f}"})
        return
    lim = core.limite_vigente(cfg, st, papel)
    if usd is None or lim is None:
        return
    gasto, _ = core.gasto_do_ciclo(repo, cfg, papel)
    if gasto >= lim:
        core.Registro(d).anexar("TETO_ATINGIDO", {"papel": papel, "gasto": gasto, "limite": lim, "escopo": "ciclo",
                                                 "motivo": f"gasto de US$ {gasto:.2f} no ciclo, limite de US$ {lim:.2f}"})


def _diff_tarefa(repo: str, base: str) -> str:
    """Diff da tarefa sem registro, evidências e lockfiles: o mesmo que o REVIEWER recebe."""
    return _git(repo, "diff", f"{base}...HEAD", "--", ".", *[f":(exclude){x}" for x in core.DIFF_EXCLUIR])


def cmd_diff_tarefa(args):
    with open(args.saida, "w", encoding="utf-8") as f:
        f.write(_diff_tarefa(args.repo, args.base))


def _mostrar(repo: str, rev: str, caminho: str) -> str | None:
    """Conteúdo do arquivo no commit rev, ou no índice (rev vazio). None se não existe."""
    p = subprocess.run(["git", "show", f"{rev}:{caminho}"], cwd=repo, capture_output=True, text=True)
    return p.stdout if p.returncode == 0 else None


def cmd_evidencia(args):
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    st = core.estado(d, cfg)
    etapa = {"TESTES": "RED", "CODIGO": "GREEN"}.get(st.fase)
    if not etapa or st.bloqueio:
        raise ErroFL(f"nenhuma evidência de máquina esperada na fase {st.fase}")
    commit = _git(args.repo, "rev-parse", "HEAD").strip()
    ev = core.rodar_evidencia(args.repo, d, etapa, cfg, commit)
    with open(args.saida, "w", encoding="utf-8") as f:
        json.dump(ev, f, ensure_ascii=False, indent=2)
    try:
        arqs = core.arquivos_de_teste(args.repo, d, cfg)
    except ErroFL:
        arqs = None
    ok, problemas = core.avaliar(etapa, ev["passos"], cfg, st.nivel, st.testes_red_total, arqs)
    print(f"{etapa}: {'ok' if ok else 'falhou'}" + "".join(f"\n- {p}" for p in problemas))


def cmd_registrar_evidencia(args):
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    ev = json.loads(core.ler(args.arquivo))
    commit = _git(args.repo, "rev-parse", "HEAD").strip()
    r = core.registrar_evidencia(args.repo, d, ev, cfg, commit)
    print(f"{r['etapa']} registrado: {'ok' if r['ok'] else 'falhou'}")


def _commit(repo: str) -> str:
    return _git(repo, "rev-parse", "HEAD").strip()


def cmd_local(args):
    """Etapa de código determinístico (sem agente, sem executar código da tarefa): roda no job que escreve."""
    nx, cfg, st = _proxima(args)
    if nx["tipo"] != "LOCAL":
        raise ErroFL(f"nenhuma etapa local agora ({nx['tipo']})")
    _, d = _tarefa(args)
    etapa, reg = nx["etapa"], core.Registro(d)
    if etapa == "PREVIA_LOCAL":
        cas = riscos.roteiro(args.repo, d, cfg)
        reg.anexar("PREVIA_PUBLICADA", {"modo": "docker_local", "commit": _commit(args.repo), "url": None, "cas": cas,
                                        "hash_codigo": core.hash_codigo(args.repo),
                                        "instrucao": (cfg["comandos"].get("PREVIA") or {}).get("cmd", "")})
    elif etapa == "CALCULAR_RISCOS":
        dados = riscos.calcular(args.repo, d, cfg, args.base)
        reg.anexar("RISCOS_LISTADOS", dados)
        print(f"{len(dados['itens'])} risco(s) listado(s); riscos graves: {dados['a']}")
    elif etapa == "VERIFICAR_MITIGACAO":
        lista, ver = riscos.verificar_mitigacao(args.repo, d, cfg, args.base)
        reg.anexar("RISCOS_LISTADOS", lista)
        reg.anexar("MITIGACAO_VERIFICADA", ver)
        print("mitigação " + ("confirmada pela regra de código" if ver["ok"] else "NÃO confirmada: " + ", ".join(ver["restantes"])))
    else:
        raise ErroFL(f"etapa local desconhecida: {etapa}")
    print(f"etapa local {etapa} registrada")


def cmd_previa(args):
    """Job com a credencial do Environment s2r-previa: publica a prévia e devolve o endereço."""
    nx, cfg, _ = _proxima(args)
    if nx["tipo"] != "PREVIA":
        raise ErroFL(f"nenhuma prévia a publicar agora ({nx['tipo']})")
    cmd = (cfg["comandos"].get("PREVIA") or {}).get("cmd")
    if not cmd:
        raise ErroFL("comandos.PREVIA.cmd vazio")
    timeout = int(cfg.get("limites", {}).get("timeout_comando_s", 900))
    passo = core._rodar("PREVIA", cmd, args.repo, timeout)
    urls = re.findall(r"https?://[^\s'\"<>]+", passo["saida_final"])
    with open(args.saida, "w", encoding="utf-8") as f:
        json.dump({"etapa": "PREVIA", "commit": _commit(args.repo), "hash_codigo": core.hash_codigo(args.repo),
                   "passos": [passo], "url": urls[-1] if urls else None, "em": core.agora()}, f, ensure_ascii=False, indent=2)
    print("prévia: " + ("ok" if passo["codigo_saida"] == 0 else "falhou"))


def cmd_registrar_previa(args):
    nx, cfg, _ = _proxima(args)
    if nx["tipo"] != "PREVIA":
        raise ErroFL(f"nenhuma prévia esperada agora ({nx['tipo']})")
    _, d = _tarefa(args)
    ev = json.loads(core.ler(args.arquivo))
    if ev.get("commit") != _commit(args.repo) or ev.get("hash_codigo") != core.hash_codigo(args.repo):
        raise ErroFL("a prévia não é do commit atual da branch: o código mudou depois de publicada")
    passo = ev["passos"][0]
    if passo["codigo_saida"] != 0:
        core.Registro(d).anexar("PREVIA_FALHOU", {"commit": ev["commit"], "resumo": passo["saida_final"][-500:]})
        print("prévia falhou; registrado")
        return
    cas = riscos.roteiro(args.repo, d, cfg)
    core.Registro(d).anexar("PREVIA_PUBLICADA", {"modo": cfg["previa"]["modo"], "commit": ev["commit"], "url": ev.get("url"),
                                                 "cas": cas, "hash_codigo": ev["hash_codigo"], "instrucao": ""})
    print("prévia registrada")


def cmd_previa_local(args):
    """No seu notebook: confere que o código local é o da prévia que a tarefa registrou e mostra o roteiro."""
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    st = core.estado(d, cfg)
    if st.fase != "ACEITE_PO":
        raise ErroFL(f"a tarefa está na fase {st.fase}; a prévia só vale na fase ACEITE_PO")
    if core.hash_codigo(args.repo) != st.previa_hash:
        raise ErroFL("o código desta pasta NÃO é o da prévia registrada. Traga a branch da tarefa "
                     f"(git fetch && git checkout s2r/tarefa-{args.tarefa} && git pull) e rode de novo")
    print("código conferido: é o da prévia desta tarefa.\n")
    print(riscos.texto_roteiro(st.cas, st.previa_url, st.previa_instrucao, st.previa_modo))


def cmd_painel(args):
    cfg = core.carregar_config(args.repo)
    custos = ""
    raiz = os.path.join(args.repo, ".spec2run", "tarefas")
    if os.path.isdir(raiz):
        for n in sorted(os.listdir(raiz), key=lambda x: (len(x), x)):
            dd = os.path.join(raiz, n)
            if (args.so_tarefa is None or n == str(args.so_tarefa)) and os.path.isfile(os.path.join(dd, "registro.jsonl")):
                custos += f"\n\n### Custo da tarefa {n}\n\n" + core.tabela_custos(dd)
    txt = core.para_o_po(riscos.painel(args.repo, cfg, args.so_tarefa) + "\n\n" + core.LEGENDA_RISCO + custos)
    if args.saida:
        with open(args.saida, "w", encoding="utf-8") as f:
            f.write(txt + "\n")
    else:
        print(txt)


MARCA_PAINEL = "<!-- s2r-painel -->"


def texto_painel_tarefa(nx: dict, st: core.Estado, cfg: dict, d: str, agora: datetime | None = None) -> str:
    """DL-103: painel fixo de andamento. Um único comentário na issue, editado a cada passo do robô (editar não notifica)."""
    lim = cfg.get("limites") or {}
    max_tent = int(lim.get("tentativas_por_papel", 3))
    tent = ", ".join(f"{p} {n} de {max_tent}" for p, n in sorted(st.tentativas.items()) if n) or "nenhuma gasta"
    chamadas = core.chamadas_contadas(d)
    max_ch = st.chamadas_max or lim.get("chamadas_por_tarefa")
    custos = [e["dados"] for e in core.Registro(d).eventos() if e["evento"] == "CUSTO"]
    medidos = [float(x["usd"]) for x in custos if x.get("usd") is not None]
    lim_t = st.limite_tarefa_usd or (cfg.get("orcamento") or {}).get("limite_por_tarefa_usd")
    gasto = f"US$ {sum(medidos):.2f}" if medidos else "não medido"
    if lim_t:
        gasto += f" de US$ {float(lim_t):.2f}"
    if len(medidos) < len(custos):
        gasto += f" ({len(custos) - len(medidos)} chamada(s) sem custo informado)"
    hora = (agora or datetime.now(timezone.utc)).astimezone(timezone(timedelta(hours=-3))).strftime("%d/%m/%Y %H:%M")
    linhas = [
        MARCA_PAINEL,
        "### Andamento da tarefa (este quadro é atualizado a cada passo do robô)",
        "",
        "| | |",
        "|---|---|",
        f"| Etapa | {st.fase} |",
        f"| Tentativas | {tent} |",
        f"| Chamadas de IA | {chamadas}" + (f" de {max_ch}" if max_ch else "") + " |",
        f"| Gasto | {gasto} |",
        f"| Atualizado | {hora} (horário de Brasília) |",
        "",
        "**Agora:** " + passo_atual(nx, st),
    ]
    return core.para_o_po("\n".join(linhas))


def cmd_painel_tarefa(args):
    nx, cfg, st = _proxima(args)
    _, d = _tarefa(args)
    with open(args.saida, "w", encoding="utf-8") as f:
        f.write(texto_painel_tarefa(nx, st, cfg, d) + "\n")


def cmd_delegacoes(args):
    """DL-105: lê os /s2r delegar|revogar da issue de configuração (JSON por linha, do gh api) e grava no registro da
    tarefa as regras automáticas em vigor quando mudam. O aviso para a issue da tarefa vai para --mensagem-arquivo."""
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    if not core.Registro(d).eventos():
        return
    linhas = [l for l in core.ler(args.arquivo).splitlines() if l.strip()] if os.path.isfile(args.arquivo) else []
    txt = core.registrar_delegacoes(d, cfg, [json.loads(l) for l in linhas])
    if args.mensagem_arquivo and txt:
        with open(args.mensagem_arquivo, "w", encoding="utf-8") as f:
            f.write(core.para_o_po(txt) + "\n")


def cmd_normativa_arquivos(args):
    """DL-108: lista (um por linha) os arquivos normativos que a branch da tarefa mudou em relação à main."""
    cfg = core.carregar_config(args.repo)
    if args.conferir:
        # o que vai no commit do pedido normativo (inclusive o que o gerador de registros refez) só pode ser normativo
        globs = list(core.normativa_cfg(cfg).get("arquivos") or [])
        fora = [a for a in core.ler(args.conferir).splitlines() if a.strip() and not core.casa(a, globs)]
        if fora:
            raise ErroFL("o pedido normativo teria arquivo fora da lista normativa: " + ", ".join(fora[:10]))
        return
    _, d = _tarefa(args)
    st = core.estado(d, cfg)
    if st.fase != "NORMATIVA_PR":
        raise ErroFL(f"não é hora de abrir o pedido de mesclagem normativo (fase {st.fase})")
    aprov = next((e["dados"] for e in reversed(core.Registro(d).eventos())
                  if e["evento"] == "DECISAO" and e["dados"].get("gate") == "NORMATIVA" and e["dados"].get("acao") == "APROVAR"), {})
    arqs = core.arquivos_normativos_alterados(args.repo, cfg, args.base)
    if not arqs or arqs != sorted(aprov.get("arquivos") or []):
        raise ErroFL("os arquivos normativos mudaram depois da sua aprovação (ou não há nenhum): comente /s2r rejeitar normativa <motivo>")
    print("\n".join(arqs))


def cmd_registrar_normativa_pr(args):
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    if args.falha:
        core.Registro(d).anexar("NORMATIVA_PR_FALHOU", {"motivo": args.falha[:500]})
        return
    if not re.fullmatch(r"\d{1,9}", args.numero or "") or not re.fullmatch(r"https://[A-Za-z0-9./_-]{1,300}", args.url or ""):
        raise ErroFL("número ou endereço do pedido de mesclagem inválido")
    arqs = [a for a in core.ler(args.arquivos).splitlines() if a.strip()] if args.arquivos else []
    core.Registro(d).anexar("NORMATIVA_PR_ABERTO", {"numero": int(args.numero), "url": args.url,
                                                    "branch": f"s2r/normativa-{args.tarefa}", "arquivos": arqs})


def cmd_conferir_normativa(args):
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    if not core.Registro(d).eventos():
        return
    txt = core.conferir_normativa(args.repo, d, cfg, args.base)
    if txt and args.mensagem_arquivo:
        with open(args.mensagem_arquivo, "w", encoding="utf-8") as f:
            f.write(core.para_o_po(txt) + "\n")


def cmd_decisao(args):
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    e = core.decidir(d, cfg, args.autor, args.associacao, core.ler(args.texto_arquivo), args.url)
    print("nenhum comando /s2r" if e is None else f"decisão registrada: {e['dados']['acao']}")


def cmd_comandos(args):
    """Lê os comentários /s2r da issue (JSON por linha, do gh api) e aplica os pendentes."""
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    if not core.Registro(d).eventos():
        return
    linhas = [l for l in core.ler(args.arquivo).splitlines() if l.strip()]
    recibos: list[str] = []
    msgs = core.processar_comentarios(d, cfg, [json.loads(l) for l in linhas], recibos)
    if args.recusas_arquivo and msgs:
        try:
            nx, _, st = _proxima(args)
            passo = "\n\n**O que a tarefa espera agora:** " + passo_atual(nx, st)
        except ErroFL:
            passo = ""
        with open(args.recusas_arquivo, "w", encoding="utf-8") as f:
            f.write(core.para_o_po("**Spec2Run Light:** comando não aceito.\n\n" + "\n\n".join(f"```\n{m[:3000]}\n```" for m in msgs) + passo))
    if getattr(args, "recibos_arquivo", None) and recibos:
        with open(args.recibos_arquivo, "w", encoding="utf-8") as f:
            f.write(core.para_o_po("\n\n".join(recibos)))
    print(f"{len(msgs)} comando(s) recusado(s); {len(recibos)} recibo(s)")


def cmd_revalidar(args):
    """2.0 (DL-72): se o código mudou depois da prévia que o PO viu, grava PREVIA_INVALIDADA para a prévia ser refeita."""
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    if not core.Registro(d).eventos() or core.fluxo(cfg) != "1.4":
        return
    st = core.estado(d, cfg)
    if st.bloqueio or st.fase not in core.FASES_COM_PREVIA or not st.previa_hash:
        return
    atual = core.hash_codigo(args.repo)
    if atual == st.previa_hash:
        return
    core.Registro(d).anexar("PREVIA_INVALIDADA", {"hash_anterior": st.previa_hash, "hash_novo": atual, "fase_anterior": st.fase,
                                                  "motivo": "o código da branch mudou depois da prévia (por exemplo, a main trouxe outra tarefa)"})
    msg = ("**Spec2Run Light:** o código desta tarefa mudou depois da prévia que você viu (por exemplo, porque outra tarefa "
           "entrou na main). Por isso refiz a prévia: **os aceites e a lista de riscos de antes não valem mais.** Espere o aviso "
           "com o roteiro novo e comente o aceite de novo. Você não precisa fazer mais nada agora.")
    if args.mensagem_arquivo:
        with open(args.mensagem_arquivo, "w", encoding="utf-8") as f:
            f.write(core.para_o_po(msg))
    print("prévia invalidada: o código mudou")


def cmd_resumo_final(args):
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    txt = core.para_o_po(core.resumo_final(d, cfg))
    with open(args.saida, "w", encoding="utf-8") as f:
        f.write(txt + "\n")
    print(txt)


def cmd_verificar_pr(args):
    cfg = core.carregar_config(args.repo)
    _, d = _tarefa(args)
    st = core.estado(d, cfg)
    no_pr = _git(args.repo, "diff", "--name-only", "--no-renames", f"{args.base}...HEAD").split()
    desde_green = []
    if st.commit_green:
        desde_green = _git(args.repo, "diff", "--name-only", "--no-renames", st.commit_green, "HEAD").split()
        # DL-47: arquivo que só mudou porque a main foi trazida para a branch (o PR não o altera)
        # não é mudança da tarefa depois do GREEN.
        desde_green = core.so_do_pr(desde_green, no_pr)
    core.verificar_pr(args.repo, d, cfg, desde_green, no_pr)
    print("merge liberado")


def cmd_pos_merge(args):
    cfg = core.carregar_config(args.repo)
    if not cfg.get("verificacao_pos_merge"):
        txt = (f"**Spec2Run, depois do merge (tarefa #{args.tarefa}):** nenhuma verificação da aplicação completa está configurada "
               "(verificacao_pos_merge no config.json); nada foi conferido além do CI.")
        ok = True
    else:
        txt, ok = core.texto_pos_merge(args.tarefa, core.verificar_pos_merge(args.repo, cfg), cfg, args.repo)
    with open(args.saida, "w", encoding="utf-8") as f:
        f.write(txt + "\n")
    print(txt)
    if not ok:
        raise ErroFL("a verificação depois do merge não passou")


def cmd_pacote_conferir(args):
    """3.0-a (DL-114, rascunho): confere um pacote escrito no chat (forma e repositório; --so-forma só a forma). Só lê; não altera registro, branch nem issue.
    Código de saída 0 = passou, 1 = há problemas (o texto para colar no chat sai na tela), 2 = erro de uso."""
    cfg = core.carregar_config(args.repo)
    texto = core.ler(args.arquivo)
    r = pacote.conferir_forma(texto, cfg) if args.so_forma else pacote.conferir(texto, args.repo, cfg)
    txt = r.texto()
    if args.saida:
        with open(args.saida, "w", encoding="utf-8") as f:
            f.write(txt + "\n")
    print(txt)
    if not r.ok:
        sys.exit(1)


def cmd_pacote_aplicar(args):
    """3.0-b (B4, rascunho): aplica por código os deltas do pacote em CÓPIAS dos arquivos normativos, em --saida-dir, com um
    relatório do que o código não alcança. Nunca grava no repositório. Código de saída 0 = tudo aplicado; 1 = sobrou delta sem aplicar."""
    cfg = core.carregar_config(args.repo)
    r = aplicar.aplicar_do_pacote(core.ler(args.arquivo), args.repo, cfg)
    os.makedirs(args.saida_dir, exist_ok=True)
    for arq, txt in r["depois"].items():
        d = os.path.join(args.saida_dir, arq)
        os.makedirs(os.path.dirname(d), exist_ok=True)
        with open(d, "w", encoding="utf-8") as f:
            f.write(txt)
    md = aplicar.relatorio_md(r["relatorio"], r["mapa"])
    with open(os.path.join(args.saida_dir, "RELATORIO.md"), "w", encoding="utf-8") as f:
        f.write(md)
    print(md)
    if any(x["status"] != "APLICADO" for x in r["relatorio"]):
        sys.exit(1)


def cmd_pacote_contexto(args):
    """3.0-a (DL-114, rascunho): recorte do repositório para o chat (base, IDs livres, trechos dos IDs citados, arquivos
    pedidos). Só lê. Com --saida e recorte maior que um comentário, grava <saida>-1.md, <saida>-2.md..."""
    cfg = core.carregar_config(args.repo)
    pedido = core.ler(args.pedido_arquivo) if args.pedido_arquivo else (args.pedido or "")
    ids = [i.strip() for i in (args.ids or "").split(",") if i.strip()]
    arqs = [a.strip() for a in (args.arquivos or "").split(",") if a.strip()]
    txt = pacote.contexto(args.repo, cfg, pedido, ids, arqs)
    partes = pacote.dividir(txt, pacote._cfg_contexto(cfg)["comentario_max"])
    if not args.saida:
        print("\n\n".join(partes))
        return
    base, ext = os.path.splitext(args.saida)
    alvos = [args.saida] if len(partes) == 1 else [f"{base}-{i}{ext or '.md'}" for i in range(1, len(partes) + 1)]
    for a, t in zip(alvos, partes):
        with open(a, "w", encoding="utf-8") as f:
            f.write(t + "\n")
    print(f"recorte de {len(txt)} caracteres em {len(partes)} arquivo(s): " + ", ".join(alvos))


def cmd_plano_conferir(args):
    """3.0-a (DL-115, rascunho): confere o plano de uma feature (e, com --pacote, se o pacote de uma story é a próxima do
    plano). Só lê. Código de saída 0 passou, 1 há problemas, 2 erro de uso."""
    cfg = core.carregar_config(args.repo)
    plano = core.ler(args.arquivo)
    r = pacote.conferir_plano(plano, cfg, args.repo)
    if args.pacote and r.ok:
        r2 = pacote.conferir_story_no_plano(core.ler(args.pacote), plano, cfg, [x.strip() for x in (args.mescladas or "").split(",") if x.strip()])
        r.erros += r2.erros
        r.avisos += r2.avisos
        r.resumo.update(r2.resumo)
    txt = r.texto()
    if args.saida:
        with open(args.saida, "w", encoding="utf-8") as f:
            f.write(txt + "\n")
    print(txt)
    if not r.ok:
        sys.exit(1)


def cmd_pacote_kit(args):
    """3.0-a (DL-121, rascunho): gera o texto único do kit (versão e hash carimbados por código) para o PO colar no chat."""
    if args.saida_dir:
        os.makedirs(args.saida_dir, exist_ok=True)
        for nome, txt in pacote.montar_embalagens(args.repo).items():
            with open(os.path.join(args.saida_dir, nome), "w", encoding="utf-8", newline="") as f:
                f.write(txt)
            print(f"{nome}: {len(txt)} caracteres")
        return
    txt = pacote.montar_kit(args.repo)
    if args.saida:
        with open(args.saida, "w", encoding="utf-8") as f:
            f.write(txt)
        print(f"kit {pacote.kit_versao(args.repo)}: {len(txt)} caracteres em {args.saida}")
    else:
        print(txt, end="")


def cmd_verificar(args):
    _, d = _tarefa(args)
    n = len(core.Registro(d).verificar())
    print(f"registro íntegro: {n} eventos")


def main(argv=None):
    ap = argparse.ArgumentParser(prog="spec2run")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def novo(nome, f, tarefa=True):
        p = sub.add_parser(nome)
        p.add_argument("--repo", default=".")
        if tarefa:
            p.add_argument("--tarefa", required=True)
        p.set_defaults(f=f)
        return p

    novo("checar-config", cmd_checar_config, tarefa=False)
    novo("verificar-ordem-ci", cmd_verificar_ordem_ci, tarefa=False)
    p = novo("iniciar", cmd_iniciar)
    for a in ("--pedido-arquivo", "--autor", "--rotulador"):
        p.add_argument(a, required=True)
    p = novo("comandos", cmd_comandos)
    p.add_argument("--arquivo", required=True)
    p.add_argument("--recusas-arquivo")
    p.add_argument("--recibos-arquivo")
    p = novo("estado", cmd_estado)
    p.add_argument("--formato", choices=("json", "github"), default="json")
    p.add_argument("--mensagem-arquivo")
    p = novo("prompt", cmd_prompt)
    p.add_argument("--diff-arquivo")
    p.add_argument("--plano-arquivo")
    p.add_argument("--parte", type=int)
    p = novo("plano-revisao", cmd_plano_revisao)
    p.add_argument("--base", default="origin/main")
    p.add_argument("--saida-dir", required=True)
    p = novo("parte-liberada", cmd_parte_liberada)
    p.add_argument("--parte", type=int, required=True)
    p.add_argument("--plano-arquivo", required=True)
    p.add_argument("--saidas-dir")
    novo("parte-guardar", cmd_parte_guardar).add_argument("--parte", type=int, required=True)
    p = novo("aceitar-entrega", cmd_aceitar_entrega)
    p.add_argument("--base", default="origin/main")
    p.add_argument("--saida-agente")
    p.add_argument("--saidas-partes", help="pasta com saida-parte-<n>.json da revisão em partes")
    p.add_argument("--tamanhos", help="tamanhos.json com os caracteres enviados ao agente (custo estimado)")
    p = novo("diff-tarefa", cmd_diff_tarefa)
    p.add_argument("--base", default="origin/main")
    p.add_argument("--saida", required=True)
    novo("evidencia", cmd_evidencia).add_argument("--saida", required=True)
    novo("registrar-evidencia", cmd_registrar_evidencia).add_argument("--arquivo", required=True)
    p = novo("decisao", cmd_decisao)
    for a in ("--autor", "--associacao", "--texto-arquivo", "--url"):
        p.add_argument(a, required=True)
    novo("verificar-pr", cmd_verificar_pr).add_argument("--base", default="origin/main")
    p = novo("pacote-conferir", cmd_pacote_conferir, tarefa=False)
    p.add_argument("--arquivo", required=True)
    p.add_argument("--saida")
    p.add_argument("--so-forma", action="store_true", help="não lê o repositório (só a forma do pacote)")
    p = novo("pacote-aplicar", cmd_pacote_aplicar, tarefa=False)
    p.add_argument("--arquivo", required=True)
    p.add_argument("--saida-dir", required=True)
    p = novo("pacote-contexto", cmd_pacote_contexto, tarefa=False)
    p.add_argument("--pedido")
    p.add_argument("--pedido-arquivo")
    p.add_argument("--ids", help="IDs separados por vírgula, além dos citados no pedido")
    p.add_argument("--arquivos", help="caminhos separados por vírgula, relativos ao repositório")
    p.add_argument("--saida")
    p = novo("plano-conferir", cmd_plano_conferir, tarefa=False)
    p.add_argument("--arquivo", required=True)
    p.add_argument("--pacote", help="pacote de uma story, para conferir se é a próxima do plano")
    p.add_argument("--mescladas", help="stories já mescladas, separadas por vírgula (ex.: F2-S1,F2-S2)")
    p.add_argument("--saida")
    p = novo("pacote-kit", cmd_pacote_kit, tarefa=False)
    p.add_argument("--saida")
    p.add_argument("--saida-dir", help="grava KIT.md, SKILL.md e GEMINI.md juntos, da mesma versão e hash")
    novo("verificar", cmd_verificar)
    novo("pos-merge", cmd_pos_merge).add_argument("--saida", required=True)
    p = novo("revalidar", cmd_revalidar)
    p.add_argument("--mensagem-arquivo")
    novo("resumo-final", cmd_resumo_final).add_argument("--saida", required=True)
    novo("local", cmd_local).add_argument("--base", default="origin/main")
    novo("previa", cmd_previa).add_argument("--saida", required=True)
    novo("registrar-previa", cmd_registrar_previa).add_argument("--arquivo", required=True)
    novo("previa-local", cmd_previa_local)
    p = novo("painel", cmd_painel, tarefa=False)
    p.add_argument("--saida")
    p.add_argument("--so-tarefa")
    novo("painel-tarefa", cmd_painel_tarefa).add_argument("--saida", required=True)
    p = novo("normativa-arquivos", cmd_normativa_arquivos)
    p.add_argument("--base", default="origin/main")
    p.add_argument("--conferir")
    p = novo("registrar-normativa-pr", cmd_registrar_normativa_pr)
    for a in ("--numero", "--url", "--arquivos", "--falha"):
        p.add_argument(a)
    p = novo("conferir-normativa", cmd_conferir_normativa)
    p.add_argument("--base", default="origin/main")
    p.add_argument("--mensagem-arquivo")
    p = novo("delegacoes", cmd_delegacoes)
    p.add_argument("--arquivo", required=True)
    p.add_argument("--mensagem-arquivo")
    args = ap.parse_args(argv)
    try:
        args.f(args)
    except ErroFL as e:
        print(f"ERRO: {e}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
