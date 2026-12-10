"""Prévia local com Docker (DL-72, DL-73, DL-98): bloco de PowerShell montado por código e recusa de composição perigosa.

A prévia roda código escrito por IA e ainda não aceito no notebook do PO. Por isso:
1. o `docker-compose.previa.yml` é arquivo protegido (a IA não o altera);
2. antes de oferecer o bloco, `recusas_compose` lê o arquivo do commit exato e recusa o que dá à prévia acesso ao notebook;
3. o bloco só usa comandos de uma lista permitida (`validar_powershell`): nada de Invoke-Expression nem de baixar e rodar script.

LIMITE: a recusa é uma lista de proibições sobre o texto do arquivo, não uma prova de isolamento. Ela existe para pegar o
erro e a mudança descuidada; a proteção principal é a IA não poder editar o arquivo e a pessoa poder ler o bloco antes de colar.
Não foi testada com Docker real.
"""
from __future__ import annotations

import re

ARQUIVO_COMPOSE = "docker-compose.previa.yml"
VARIAVEL_OK = re.compile(r"^MP_DEMO_[A-Z0-9_]+$")   # única família de variável do notebook que entra na prévia (a chave de teste da IA)
_SLUG = re.compile(r"^[A-Za-z0-9._-]{1,100}/[A-Za-z0-9._-]{1,100}$")
_FONTE_SEGURA = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]*$")   # volume nomeado (do Docker), nunca pasta do computador

# chave de composição -> por que é recusada
CHAVES_PROIBIDAS = {
    "cap_add": "dá poderes extras ao contêiner (escape do contêiner)",
    "devices": "expõe dispositivos do computador ao contêiner",
    "security_opt": "desliga proteções do contêiner",
    "sysctls": "muda parâmetros do kernel",
    "extra_hosts": "aponta nomes para endereços escolhidos (rede local)",
    "env_file": "lê arquivo de variáveis do computador (pode vazar segredos)",
    "secrets": "lê segredos do computador",
    "configs": "lê arquivos do computador",
    "volumes_from": "compartilha volumes de outros contêineres",
    "extends": "puxa configuração de outro arquivo, que não foi conferido",
    "include": "puxa outro arquivo de composição, que não foi conferido",
    "runtime": "troca o executor do contêiner",
    "group_add": "adiciona grupos ao contêiner",
    "cgroup_parent": "muda os limites do contêiner",
    "driver_opts": "pode montar pasta do computador como volume",
    "pid": "compartilha processos do computador",
    "ipc": "compartilha memória do computador",
    "uts": "compartilha o nome do computador",
    "userns_mode": "desliga o isolamento de usuários",
    "cgroup": "muda o isolamento do contêiner",
}
CAMINHOS_PROIBIDOS = re.compile(r"docker\.sock|/var/run|/proc\b|/sys\b|/etc\b|/home\b|/Users\b|/mnt\b|/root\b|[A-Za-z]:\\|~")


def _sem_comentario(linha: str) -> str:
    return re.sub(r"\s+#.*$|^\s*#.*$", "", linha).rstrip()


def recusas_compose(texto: str) -> list[str]:
    """Lista de motivos (em português) para NÃO rodar esta composição no notebook; vazia = nada proibido encontrado."""
    motivos: list[str] = []
    bloco: tuple[str, int] | None = None   # ("volumes"|"ports", indentação do título)
    for n, bruto in enumerate(texto.splitlines(), 1):
        l = _sem_comentario(bruto)
        if not l.strip():
            continue
        ind = len(l) - len(l.lstrip())
        corpo = l.strip()
        if bloco and ind <= bloco[1] and not corpo.startswith("- "):
            bloco = None
        chave = re.match(r"^(?:-\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$", corpo)
        if re.match(r"^privileged\s*:\s*['\"]?true", corpo, re.I):
            motivos.append(f"linha {n}: modo privilegiado (o contêiner teria os poderes do computador)")
        if chave and chave.group(1) == "network_mode" and not re.match(r"^['\"]?service:[A-Za-z0-9_.-]+['\"]?$", chave.group(2).strip()):
            motivos.append(f"linha {n}: network_mode fora de service:<nome> (usaria a rede do computador ou de outro contêiner)")
        if chave and chave.group(1) in CHAVES_PROIBIDAS and not (chave.group(1) in ("pid", "ipc", "uts", "cgroup", "userns_mode")
                                                                 and not re.match(r"^['\"]?host", chave.group(2).strip())):
            motivos.append(f"linha {n}: {chave.group(1)}: {CHAVES_PROIBIDAS[chave.group(1)]}")
        if CAMINHOS_PROIBIDOS.search(l):
            motivos.append(f"linha {n}: caminho do computador ou do Docker proibido ({corpo[:80]})")
        for v in re.findall(r"\$\{?([A-Za-z_][A-Za-z0-9_]*)", l):
            if not VARIAVEL_OK.match(v):
                motivos.append(f"linha {n}: usa a variável do computador {v} (só MP_DEMO_* pode entrar na prévia)")
        if chave and chave.group(1) in ("volumes", "ports") and not chave.group(2).strip():
            bloco = (chave.group(1), ind)
            continue
        if bloco and bloco[0] == "volumes":
            if corpo.startswith("- "):
                item = corpo[2:].strip().strip("'\"")
                fonte = item.split(":", 1)[0] if ":" in item else ""
                if not _FONTE_SEGURA.match(fonte):
                    motivos.append(f"linha {n}: volume que não é nomeado ({item[:60]}); pasta do computador e volume anônimo são proibidos")
            if chave and chave.group(1) == "type" and chave.group(2).strip().strip("'\"") in ("bind", "npipe"):
                motivos.append(f"linha {n}: volume do tipo {chave.group(2).strip()} (pasta ou pipe do computador)")
            if chave and chave.group(1) == "source" and not _FONTE_SEGURA.match(chave.group(2).strip().strip("'\"")):
                motivos.append(f"linha {n}: origem de volume que não é nome simples ({chave.group(2).strip()[:60]})")
        if bloco and bloco[0] == "ports" and corpo.startswith("- "):
            item = corpo[2:].strip().strip("'\"")
            if not re.match(r"^127\.0\.0\.1:\d{1,5}:\d{1,5}(/(tcp|udp))?$", item):
                motivos.append(f"linha {n}: porta publicada fora de 127.0.0.1 ({item[:40]}); ficaria aberta para a rede")
        if chave and chave.group(1) == "context":
            c = chave.group(2).strip().strip("'\"")
            if c.startswith(("/", "~", "$")) or ".." in c or re.match(r"^[A-Za-z]:", c):
                motivos.append(f"linha {n}: contexto de construção fora da pasta do projeto ({c[:60]})")
    return motivos


def porta_local(texto: str) -> int | None:
    """Porta publicada em 127.0.0.1 (a que o PO abre no navegador); None se não houver."""
    m = re.search(r"127\.0\.0\.1:(\d{2,5}):\d{1,5}", texto)
    return int(m.group(1)) if m else None


_PERMITIDAS = [re.compile(p) for p in (
    r"^#.*$",
    r"^\$ErrorActionPreference = 'Stop'$",
    r"^\$pasta = Join-Path \$env:TEMP \"spec2run-previa-\d{1,9}\"$",
    r"^if \(Test-Path \$pasta\) \{ Remove-Item -Recurse -Force \$pasta \}$",
    r"^git clone --quiet https://github\.com/[A-Za-z0-9._-]{1,100}/[A-Za-z0-9._-]{1,100}\.git \$pasta$",
    r"^Set-Location \$pasta$",
    r"^git checkout --detach [0-9a-f]{40}$",
    r"^docker compose -f docker-compose\.previa\.yml (up --build -d|down -v)$",
    r"^Start-Process \"http://127\.0\.0\.1:\d{2,5}\"$",
    r"^Read-Host \"[^\"`$]{1,120}\"$",
    r"^Set-Location \$env:TEMP$",
    r"^Remove-Item -Recurse -Force \$pasta$",
)]


def validar_powershell(linhas: list[str]) -> None:
    """Levanta ValueError se alguma linha não está na lista permitida (DL-72)."""
    for l in linhas:
        if l.strip() and not any(p.match(l) for p in _PERMITIDAS):
            raise ValueError(f"linha de PowerShell fora da lista permitida: {l[:80]}")


def bloco_powershell(tarefa: str, slug: str, commit: str, porta: int | None) -> str:
    """Bloco único: baixar o commit exato, subir a prévia, abrir o endereço, esperar o PO e desligar tudo."""
    if not _SLUG.match(slug or ""):
        raise ValueError("repositório inválido para o bloco de PowerShell")
    if not re.match(r"^[0-9a-f]{40}$", commit or "") or not re.match(r"^\d{1,9}$", str(tarefa)):
        raise ValueError("commit ou tarefa inválidos para o bloco de PowerShell")
    l = [f"# Spec2Run: prévia da tarefa #{tarefa}, commit {commit[:8]}. Roda só no seu computador e some ao terminar.",
         "$ErrorActionPreference = 'Stop'",
         f"$pasta = Join-Path $env:TEMP \"spec2run-previa-{tarefa}\"",
         "if (Test-Path $pasta) { Remove-Item -Recurse -Force $pasta }",
         f"git clone --quiet https://github.com/{slug}.git $pasta",
         "Set-Location $pasta",
         f"git checkout --detach {commit}",
         "docker compose -f docker-compose.previa.yml up --build -d"]
    if porta:
        l.append(f"Start-Process \"http://127.0.0.1:{porta}\"")
    l += ["Read-Host \"Quando terminar o aceite, aperte Enter para desligar a prévia\"",
          "docker compose -f docker-compose.previa.yml down -v",
          "Set-Location $env:TEMP",
          "Remove-Item -Recurse -Force $pasta"]
    validar_powershell(l)
    return "\n".join(l)
