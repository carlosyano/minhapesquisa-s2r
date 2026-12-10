"""`/s2r pre-requisitos` (DL-77, DL-94): lista única em cinco grupos e um script de PowerShell que SÓ LÊ e mostra OK ou FALTA.

O script não instala nem muda nada: cada linha é uma consulta (`Get-Command`, `docker info`, `docker compose version`,
`gh auth status`, `git ls-remote`). O robô confere sozinho o que está no repositório; o que depende do seu computador, das
chaves e dos fornecedores ele só lista, porque não tem como ver.
"""
from __future__ import annotations

import os
import re
import subprocess

from . import core, previa_local

_SLUG = re.compile(r"^[A-Za-z0-9._-]{1,100}/[A-Za-z0-9._-]{1,100}$")
PROIBIDO_NO_SCRIPT = re.compile(r"Invoke-Expression|\biex\b|Invoke-WebRequest|\biwr\b|Remove-Item|Set-|Install|winget|choco|Out-File|Add-Content|>>|\bcurl\b", re.I)


def _git(repo: str, *a: str) -> str:
    p = subprocess.run(["git", *a], cwd=repo, capture_output=True, text=True, errors="replace")
    return p.stdout.strip() if p.returncode == 0 else ""


def repo_slug(repo: str) -> str:
    s = os.environ.get("GITHUB_REPOSITORY", "")
    if not s:
        m = re.search(r"github\.com[:/]([^/\s]+/[^/\s]+?)(?:\.git)?\s*$", _git(repo, "remote", "get-url", "origin"))
        s = m.group(1) if m else ""
    return s


def commit_da_main(repo: str) -> str | None:
    c = _git(repo, "rev-parse", "origin/main") or _git(repo, "rev-parse", "main")
    return c if re.match(r"^[0-9a-f]{40}$", c) else None


def script_conferencia(slug: str) -> str:
    """PowerShell de leitura: um OK ou FALTA por item do notebook do PO."""
    if not _SLUG.match(slug or ""):
        raise ValueError("repositório inválido para o script de conferência")
    l = [
        "# Spec2Run: conferência dos pré-requisitos do seu computador. Só lê; não instala nem muda nada.",
        "function Conferir($nome, $ok, $dica) { if ($ok) { Write-Host \"OK     $nome\" -ForegroundColor Green } else { Write-Host \"FALTA  $nome  ->  $dica\" -ForegroundColor Red } }",
        "$temGit = [bool](Get-Command git -ErrorAction SilentlyContinue)",
        "$temDocker = [bool](Get-Command docker -ErrorAction SilentlyContinue)",
        "$temGh = [bool](Get-Command gh -ErrorAction SilentlyContinue)",
        "Conferir \"Git instalado\" $temGit \"instale o Git para Windows (git-scm.com)\"",
        "Conferir \"Docker Desktop instalado\" $temDocker \"instale o Docker Desktop (docker.com)\"",
        "$dockerLigado = $false; if ($temDocker) { docker info *> $null; $dockerLigado = ($LASTEXITCODE -eq 0) }",
        "Conferir \"Docker Desktop ligado\" $dockerLigado \"abra o Docker Desktop e espere ele terminar de iniciar\"",
        "$composeOk = $false; if ($temDocker) { docker compose version *> $null; $composeOk = ($LASTEXITCODE -eq 0) }",
        "Conferir \"Docker Compose disponível\" $composeOk \"atualize o Docker Desktop\"",
        "$ghLogado = $false; if ($temGh) { gh auth status *> $null; $ghLogado = ($LASTEXITCODE -eq 0) }",
        "Conferir \"GitHub CLI (gh) instalado e com login (opcional)\" $ghLogado \"opcional: só é preciso se você for agir no GitHub pelo PowerShell\"",
        "$env:GIT_TERMINAL_PROMPT = '0'",
        "$acesso = $false; if ($temGit) { git ls-remote --exit-code https://github.com/" + slug + ".git HEAD *> $null; $acesso = ($LASTEXITCODE -eq 0) }",
        "Conferir \"Acesso de leitura ao repositório " + slug + "\" $acesso \"o repositório é privado? faça gh auth login\"",
    ]
    for x in l:
        if PROIBIDO_NO_SCRIPT.search(x):
            raise ValueError(f"linha proibida no script de conferência: {x[:60]}")
    return "\n".join(l)


def _estado(ok: bool) -> str:
    return "OK" if ok else "FALTA"


def texto_pre_requisitos(repo: str, cfg: dict, slug: str, commit_main: str | None) -> str:
    """A mensagem inteira que o robô posta na issue."""
    pv = cfg.get("previa") or {}
    modo = pv.get("modo")
    cmds = cfg.get("comandos") or {}
    compose = ""
    cam = os.path.join(repo, previa_local.ARQUIVO_COMPOSE)
    if os.path.isfile(cam):
        compose = core.ler(cam)
    recusas = previa_local.recusas_compose(compose) if compose else []
    linhas = ["**Spec2Run, pré-requisitos.** O robô conferiu sozinho o que está no repositório (OK ou FALTA). "
              "O que depende do seu computador, das chaves e dos fornecedores ele só lista, porque não consegue ver.", "",
              "**1. No seu computador (rode o script abaixo; ele só confere)**",
              "- Git, Docker Desktop (instalado e ligado), Docker Compose e acesso de leitura ao repositório; o GitHub CLI é opcional.", "",
              "**2. No repositório (conferido pelo robô agora)**",
              f"- {_estado(bool(cfg.get('humanos')))}: pessoas autorizadas a decidir (campo humanos do config.json): {', '.join(cfg.get('humanos') or []) or 'nenhuma'}",
              f"- {_estado(modo in core.MODOS_PREVIA)}: modo da prévia: {modo or 'não definido'}",
              f"- {_estado(bool((cmds.get('PREVIA') or {}).get('cmd')))}: comando da prévia (comandos.PREVIA)"]
    if modo == "docker_local":
        linhas += [f"- {_estado(bool(compose))}: arquivo {previa_local.ARQUIVO_COMPOSE} existe",
                   f"- {_estado(bool(compose) and not recusas)}: o arquivo da prévia não pede acesso ao seu computador"
                   + (" (" + "; ".join(recusas[:3]) + ")" if recusas else "")]
    linhas += [f"- {_estado(bool((cfg.get('verificacao_pos_merge') or {}).get('passos')))}: verificação da aplicação completa depois do merge (verificacao_pos_merge)",
               "- Confira no GitHub (o robô não vê): Settings, Secrets and variables, Actions: um Environment por papel com a chave do fornecedor "
               "(nomes abaixo) e o Environment s2r-previa.", "",
               "**3. Fornecedores de IA (confira se há crédito e a chave vale)**"]
    for papel, r in (cfg.get("papeis") or {}).items():
        linhas.append(f"- {papel}: {r.get('fornecedor')} / {r.get('modelo')}; chave no Environment `{r.get('ambiente', '?')}`, nome do segredo `{r.get('variavel_chave', 'AGENT_API_KEY')}`")
    linhas += ["", "**4. Dados**",
               "- A prévia e os testes usam só dado sintético (nunca dado real de paciente ou de pessoa).",
               f"- Classificação de dado do projeto no config.json: {cfg.get('dados_sensiveis', 'não definida')}.", "",
               "**5. Projeto sob teste: a prévia sobe e responde (DL-94)**",
               "- Antes da primeira tarefa, suba a prévia uma vez com a `main` e confira que a página abre. "
               "O bloco abaixo faz isso e desliga tudo no fim."]
    try:
        linhas += ["", "Script de conferência do seu computador (cole no PowerShell):", "```powershell", script_conferencia(slug), "```"]
        if modo == "docker_local" and compose and not recusas and commit_main:
            linhas += ["", "Prévia de teste com a main (cole no PowerShell, com o Docker Desktop ligado):", "```powershell",
                       previa_local.bloco_powershell("0", slug, commit_main, previa_local.porta_local(compose)), "```"]
    except ValueError as e:
        linhas += ["", f"Não consegui montar os blocos de PowerShell: {e}. Comente /s2r diagnostico e leve o texto ao assistente."]
    return "\n".join(linhas)
