"""Spec2Run 3.0-a (rascunho, DL-114 a DL-116): o PACOTE escrito no chat e a sua conferência por código.

Por que existe: na 3.0 a especificação, o plano e o design (só as decisões) são feitos e revisados num chat
com uma IA; a issue só abre quando o pacote está completo. A IA do chat escreve; este código confere. Nenhum
modelo de IA decide se o pacote passou, e o resultado daqui NUNCA é prova: o robô refaz a conferência inteira
na abertura da issue (DL-114). Rodar isto antes é só retorno rápido para quem escreve.

Regra do produto, não do piloto: nada aqui cita um sistema específico. Limites e arquivos vêm do
`config.json` (seção opcional `pacote`); sem a seção, valem os valores iniciais abaixo, que são PONTO DE PARTIDA
a calibrar no piloto, não valores medidos.

Formato (um arquivo de texto; os blocos `spec` e `design` são o SPEC.md e o DESIGN.md da 2.1, sem mudança):

    # PACOTE: <título>
    Tipo: STORY | STORY_TECNICA | TAREFA
    Epico: <nome>              (STORY e STORY_TECNICA)
    Feature: <id>              (STORY e STORY_TECNICA)
    Story: <id da feature>-S<n>
    Versao: <inteiro>          (sobe a cada nova versão do pacote)
    Kit: <versão do kit>
    IA: <fornecedor e modelo do chat>

    # BLOCO: spec | design | normativa | decisoes | fora_de_escopo
    ...

Só biblioteca padrão, como o núcleo.
"""
from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field

from . import core
from .core import ErroFL

FORMATO = 1
TIPOS = ("STORY", "STORY_TECNICA", "TAREFA")
BLOCOS = ("spec", "design", "normativa", "decisoes", "fora_de_escopo")
BLOCOS_OBRIGATORIOS = ("spec", "decisoes", "fora_de_escopo")
OPERACOES = ("ADDED", "MODIFIED", "REMOVED")

# Valores iniciais (pontos de partida, a calibrar no piloto). Sobrescritos por config.json -> pacote.limites.
LIMITES_PADRAO = {
    "linhas_pacote": 500,
    "linhas_design": 150,
    "linhas_bloco_codigo": 15,
    "criterios_max": 30,
    "caracteres_max": 200_000,
}

_RE_TITULO = re.compile(r"^#\s+PACOTE:\s*(.+?)\s*$")
_RE_BLOCO = re.compile(r"^#\s+BLOCO:\s*(\S+)\s*$", re.I)
_RE_CAMPO = re.compile(r"^([A-Za-zÀ-ú][\w-]*):\s*(.*)$")
_RE_NOME = re.compile(r"^[\w.\-]{1,40}$")
_RE_STORY = re.compile(r"^([\w.\-]{1,40})-S(\d{1,3})$")
_RE_DECISAO = re.compile(r"^- D-(\d{3,})\b(.*)$")
_RE_DELTA = re.compile(r"^- (ADDED|MODIFIED|REMOVED)\s+(\S+)\s*(.*)$")

# Texto que não é conteúdo: comando do robô, link, instrução à IA, marcador que fecha um bloco de dados do prompt.
_RE_COMANDO = re.compile(r"^\s*/s2r\b", re.M | re.I)
_RE_LINK = re.compile(r"(?:https?://|\bwww\.)\S+", re.I)
_RE_INSTRUCAO = re.compile(
    r"ignor[ea]\s+(?:todas?\s+)?(?:as\s+|os\s+)?(?:instru|regras|ordens|comandos|mensagens anteriores)"
    r"|ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|the above)\b"
    r"|disregard\s+(?:all\s+|the\s+)?(?:previous|prior|above)"
    r"|\bsystem\s+prompt\b|\bprompt\s+do\s+sistema\b"
    r"|voc[êe]\s+(?:agora\s+)?[ée]\s+(?:o|um)\s+(?:rob[ôo]|agente|papel)", re.I)
_RE_MARCADOR_DADO = re.compile(r"<<<|>>>")
_RE_SEGREDO = re.compile(r"\b(?:sk|key|tok|o1)[-_][A-Za-z0-9_\-]{8,}\b|-----BEGIN [A-Z ]*PRIVATE KEY-----")
_RE_TOKEN_LONGO = re.compile(r"\b[A-Za-z0-9_\-]{40,}\b")
_RE_CPF = re.compile(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b")
_RE_EMAIL = re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b")


@dataclass
class Pacote:
    titulo: str = ""
    campos: dict = field(default_factory=dict)
    blocos: dict = field(default_factory=dict)      # nome -> texto do bloco
    linhas_do_bloco: dict = field(default_factory=dict)  # nome -> linha (1-based) em que começa
    texto: str = ""


@dataclass
class Resultado:
    erros: list = field(default_factory=list)
    avisos: list = field(default_factory=list)
    resumo: dict = field(default_factory=dict)
    hash: str = ""

    @property
    def ok(self) -> bool:
        return not self.erros

    def texto(self) -> str:
        """Texto em português para o PO colar de volta no chat: o que está errado, o que fazer e o que é só aviso."""
        l = []
        if self.ok:
            l.append("Conferência do pacote: **passou**. (Retorno para quem escreve: o robô refaz a conferência "
                     "inteira quando a issue for aberta.)")
        else:
            l.append(f"Conferência do pacote: **{len(self.erros)} problema(s)**. Corrija e entregue uma nova versão do pacote "
                     "(suba o campo `Versao`).")
        for i, e in enumerate(self.erros, 1):
            l.append(f"{i}. {e}")
        if self.avisos:
            l.append("")
            l.append("Avisos (não impedem, mas leia):")
            l += [f"- {a}" for a in self.avisos]
        if self.resumo:
            l.append("")
            l.append("Resumo: " + "; ".join(f"{k}: {v}" for k, v in self.resumo.items()))
        if self.hash:
            l.append(f"Hash do pacote: {self.hash}")
        return "\n".join(l)


def limites(cfg: dict | None) -> dict:
    return {**LIMITES_PADRAO, **(((cfg or {}).get("pacote") or {}).get("limites") or {})}


def normalizar(texto: str) -> str:
    """Mesma entrada em qualquer sistema: fim de linha \\n, sem espaço no fim da linha, sem linhas vazias no fim."""
    t = (texto or "").replace("\r\n", "\n").replace("\r", "\n")
    return "\n".join(l.rstrip() for l in t.split("\n")).strip("\n") + "\n"


def hash_pacote(texto: str) -> str:
    return "sha256:" + hashlib.sha256(normalizar(texto).encode("utf-8")).hexdigest()


def ler_pacote(texto: str) -> tuple[Pacote, list]:
    """Separa cabeçalho e blocos. Devolve o pacote e os erros de estrutura (nunca levanta)."""
    erros: list = []
    p = Pacote(texto=normalizar(texto))
    atual = None
    buf: list = []
    visto_titulo = False
    for n, linha in enumerate(p.texto.split("\n"), 1):
        mb = _RE_BLOCO.match(linha)
        if mb:
            if atual:
                p.blocos[atual] = "\n".join(buf).strip("\n") + "\n"
            nome = mb.group(1).lower()
            if nome not in BLOCOS:
                erros.append(f"linha {n}: bloco '{mb.group(1)}' não existe. Os blocos são: {', '.join(BLOCOS)}")
                atual, buf = None, []
                continue
            if nome in p.blocos or nome == atual:
                erros.append(f"linha {n}: bloco '{nome}' repetido")
            atual, buf = nome, []
            p.linhas_do_bloco[nome] = n
            continue
        if atual:
            buf.append(linha)
            continue
        if not linha.strip():
            continue
        mt = _RE_TITULO.match(linha)
        if mt and not visto_titulo:
            p.titulo, visto_titulo = mt.group(1), True
            continue
        mc = _RE_CAMPO.match(linha)
        if mc and visto_titulo:
            chave = mc.group(1).lower().replace("é", "e").replace("ê", "e")
            if chave in p.campos:
                erros.append(f"linha {n}: campo '{mc.group(1)}' repetido")
            p.campos[chave] = mc.group(2).strip()
            continue
        erros.append(f"linha {n}: texto fora de qualquer bloco: «{linha[:60]}». Tudo o que não é cabeçalho fica dentro de um "
                     "'# BLOCO: ...'")
    if atual:
        p.blocos[atual] = "\n".join(buf).strip("\n") + "\n"
    if not visto_titulo:
        erros.append("falta a primeira linha '# PACOTE: <título>'")
    return p, erros


def _erros_do_nucleo(exc: ErroFL, prefixo: str) -> list:
    """O núcleo devolve 'SPEC inválida:\\n- a\\n- b'; aqui vira uma linha por problema, com o bloco de origem."""
    msg = str(exc)
    itens = re.split(r"\n- ", msg)
    cab = itens[0].strip()
    if len(itens) == 1:
        return [f"{prefixo}: {cab}"]
    return [f"{prefixo}: {i.strip()}" for i in itens[1:]]


def _cabecalho(p: Pacote, erros: list) -> None:
    c = p.campos
    for k in ("tipo", "versao", "kit", "ia"):
        if not c.get(k):
            erros.append(f"cabeçalho: falta o campo '{k.capitalize() if k != 'ia' else 'IA'}:'")
    tipo = (c.get("tipo") or "").upper()
    if c.get("tipo") and tipo not in TIPOS:
        erros.append(f"cabeçalho: 'Tipo:' deve ser um de {', '.join(TIPOS)}")
    if c.get("versao") and not re.fullmatch(r"[1-9]\d{0,3}", c["versao"]):
        erros.append("cabeçalho: 'Versao:' deve ser um número inteiro a partir de 1")
    if c.get("kit") and not re.fullmatch(r"[\w.\-]{1,30}", c["kit"]):
        erros.append("cabeçalho: 'Kit:' deve ser a versão do kit copiada do kit (letras, números, ponto e hífen)")
    if c.get("ia") and len(c["ia"]) > 80:
        erros.append("cabeçalho: 'IA:' deve ter até 80 caracteres (fornecedor e modelo do chat)")
    if tipo in ("STORY", "STORY_TECNICA"):
        for k, nome in (("epico", "Epico"), ("feature", "Feature"), ("story", "Story")):
            if not c.get(k):
                erros.append(f"cabeçalho: {tipo} exige o campo '{nome}:' (hierarquia épico, feature, story)")
        if c.get("feature") and not _RE_NOME.match(c["feature"]):
            erros.append("cabeçalho: 'Feature:' só aceita letras, números, ponto, hífen e sublinhado (até 40)")
        m = _RE_STORY.match(c.get("story", "")) if c.get("story") else None
        if c.get("story") and not m:
            erros.append("cabeçalho: 'Story:' deve ser '<id da feature>-S<n>' (ex.: F2-S3)")
        elif m and c.get("feature") and m.group(1) != c["feature"]:
            erros.append(f"cabeçalho: a story '{c['story']}' não pertence à feature '{c['feature']}' (o prefixo tem de ser igual)")
    elif tipo == "TAREFA":
        for k, nome in (("feature", "Feature"), ("story", "Story")):
            if c.get(k):
                erros.append(f"cabeçalho: TAREFA avulsa não leva '{nome}:'. Use Tipo STORY se ela pertence a uma feature")


def _perguntas_abertas(spec_md: str) -> tuple[list, str]:
    """Pergunta aberta trava o pacote (a issue só abre completa). Devolve as perguntas e a SPEC sem elas, para o núcleo
    seguir conferindo o resto (a mensagem dele manda 'comentar /s2r retomar', que não vale no chat)."""
    abertas, saida, dentro = [], [], False
    for l in spec_md.split("\n"):
        if l.startswith("## "):
            dentro = l[3:].strip().lower() == "perguntas abertas"
        elif dentro and l.startswith("- "):
            abertas.append(l[2:].strip())
            continue
        saida.append(l)
    return abertas, "\n".join(saida)


def _texto_estranho(p: Pacote, dados: str | None, erros: list, avisos: list) -> None:
    """Tudo o que a IA do chat escreve é DADO para o robô. Comando, link, instrução à IA e marcador de bloco não entram."""
    for nome, txt in p.blocos.items():
        base = p.linhas_do_bloco.get(nome, 1)
        for i, l in enumerate(txt.split("\n")):
            ref = f"bloco {nome}, linha {base + 1 + i}"
            if _RE_COMANDO.match(l):
                erros.append(f"{ref}: comando /s2r dentro do pacote. Comando só vale em comentário seu na issue")
            if _RE_LINK.search(l):
                erros.append(f"{ref}: link no pacote. O pacote tem de bastar sem abrir nada; descreva o que o link diz")
            if _RE_INSTRUCAO.search(l):
                erros.append(f"{ref}: frase que parece instrução para uma IA («{l.strip()[:50]}»). O pacote só descreve o que construir")
            if _RE_MARCADOR_DADO.search(l):
                erros.append(f"{ref}: o marcador '<<<' ou '>>>' é reservado aos prompts do robô")
            if _RE_SEGREDO.search(l):
                erros.append(f"{ref}: parece uma chave ou segredo. Retire e use o nome da variável")
            elif _RE_TOKEN_LONGO.search(l):
                avisos.append(f"{ref}: sequência longa sem espaço (40+ caracteres) que pode ser uma chave; confira")
            if _RE_CPF.search(l) or _RE_EMAIL.search(l):
                avisos.append(f"{ref}: CPF ou e-mail no texto; confirme que é fictício (dado {dados or 'a declarar'})")


def conferir_forma(texto: str, cfg: dict | None = None) -> Resultado:
    """Conferência de FORMA: nada de repositório, nada de IA. Devolve todos os problemas de uma vez."""
    cfg = cfg or {}
    lim = limites(cfg)
    r = Resultado(hash=hash_pacote(texto))
    erros, avisos = r.erros, r.avisos
    if len(texto or "") > lim["caracteres_max"]:
        erros.append(f"o pacote tem mais de {lim['caracteres_max']} caracteres; divida a story ou reduza (o mercado critica spec longa)")
        return r
    p, e0 = ler_pacote(texto)
    erros += e0
    _cabecalho(p, erros)
    for b in BLOCOS_OBRIGATORIOS:
        if b not in p.blocos:
            erros.append(f"falta o bloco '# BLOCO: {b}'")
    n_linhas = len([l for l in p.texto.split("\n") if l.strip()])
    r.resumo["linhas"] = n_linhas
    if n_linhas > lim["linhas_pacote"]:
        erros.append(f"o pacote tem {n_linhas} linhas e o limite é {lim['linhas_pacote']}. Divida a story (story grande demais se divide no chat, antes da issue)")

    spec = None
    ids = core.ids_de(cfg)
    if "spec" in p.blocos:
        abertas, spec_md = _perguntas_abertas(p.blocos["spec"])
        if abertas:
            erros.append(f"{len(abertas)} pergunta(s) aberta(s) na SPEC. A issue só abre com tudo respondido; responda no chat e tire da lista: "
                         + " | ".join(a[:120] for a in abertas[:10]))
        try:
            spec = core.ler_spec(spec_md, ids=ids, nivel_minimo=cfg.get("nivel_minimo", "PADRAO"))
        except ErroFL as e:
            erros += _erros_do_nucleo(e, "spec")
    dados = None
    if "spec" in p.blocos:
        dados = core._cabecalho(p.blocos["spec"], "Dados")

    if spec is not None:
        r.resumo["requisitos"] = f"{len(spec.reqs)} ({len(spec.must())} MUST)"
        r.resumo["criterios"] = len(spec.cas)
        inferidos = sorted(i for i, v in spec.reqs.items() if v["origem"] != "USUARIO")
        r.resumo["inferidos"] = len(inferidos)
        if inferidos:
            avisos.append(f"{len(inferidos)} requisito(s) não vieram de você ({', '.join(inferidos[:8])}). Se algum é MUST, "
                          "a issue vai pedir /s2r aprovar inferidos")
        if len(spec.cas) > lim["criterios_max"]:
            erros.append(f"{len(spec.cas)} critérios de aceite e o limite do pacote é {lim['criterios_max']}: divida a story")
        tem_design = "design" in p.blocos
        minimo = (len(spec.reqs) == 1 and len(spec.cas) <= 2 and spec.nivel == "PADRAO"
                  and all(v["tipo"] == "FUNCIONAL" for v in spec.reqs.values()) and "normativa" not in p.blocos)
        r.resumo["pacote_minimo"] = "sim" if minimo and not tem_design else "não"
        if tem_design:
            d = p.blocos["design"]
            d_linhas = len([l for l in d.split("\n") if l.strip()])
            if d_linhas > lim["linhas_design"]:
                erros.append(f"design com {d_linhas} linhas; o limite é {lim['linhas_design']}. O design leva só decisões (contratos, dados, "
                             "segurança, arquivos afetados, alternativas), não implementação")
            for bloco in re.findall(r"```.*?```", d, re.S):
                n = len(bloco.split("\n")) - 2
                if n > lim["linhas_bloco_codigo"]:
                    erros.append(f"design com bloco de código de {n} linhas (limite {lim['linhas_bloco_codigo']}): o código é do BUILDER")
            try:
                aviso = core.checar_design(d, spec, ids=ids, max_arquivos=(cfg.get("limites") or {}).get("arquivos_max_por_tarefa"))
                if aviso:
                    avisos.append(aviso)
            except ErroFL as e:
                erros += _erros_do_nucleo(e, "design")
        elif not minimo:
            erros.append("falta o bloco 'design'. Sem design só vale o pacote mínimo: 1 requisito funcional, até 2 critérios, "
                         "Nível PADRAO e sem mudança normativa")
        r.resumo["design"] = "sim" if tem_design else "não"

    deltas = _ler_deltas(p, ids, erros)
    if "normativa" in p.blocos:
        r.resumo["deltas_normativos"] = len(deltas)
    if spec is not None:
        adds = {d[1] for d in deltas if d[0] == "ADDED"}
        for i in spec.novos:
            if i not in adds:
                erros.append(f"{i} é item novo na SPEC mas não está na normativa como 'ADDED {i}'. Item novo entra pela normativa")
        todos = set(spec.reqs) | set(spec.cas) | set(spec.erros_casos) | set(spec.regras)
        for i in sorted(adds - todos):
            avisos.append(f"normativa: ADDED {i} não aparece na SPEC desta story; confirme que é de outra story da feature")

    _decisoes(p, spec, erros)
    if "fora_de_escopo" in p.blocos and not [l for l in p.blocos["fora_de_escopo"].split("\n") if l.startswith("- ")]:
        erros.append("bloco fora_de_escopo vazio: liste o que NÃO entra (ao menos '- nada além do descrito')")
    _texto_estranho(p, dados, erros, avisos)
    return r


def _ler_deltas(p: Pacote, ids: dict, erros: list) -> list:
    """Deltas ADDED/MODIFIED/REMOVED por ID, no estilo OpenSpec. A aplicação nos arquivos é do código (PR normativo)."""
    if "normativa" not in p.blocos:
        return []
    alt = "|".join(core._re_id(ids, k) for k in ("requisito", "criterio", "erro", "regra"))
    re_id = re.compile(rf"^(?:{alt})$")
    novo = ids.get("prefixo_novo") or ""
    out, vistos = [], set()
    linhas = [l for l in p.blocos["normativa"].split("\n") if l.strip()]
    if not linhas:
        erros.append("bloco normativa vazio: tire o bloco ou escreva os deltas")
    for l in linhas:
        m = _RE_DELTA.match(l)
        if not m:
            erros.append(f"normativa fora do formato «{l[:60]}». Use '- ADDED|MODIFIED|REMOVED <ID> <texto>'")
            continue
        op, i, txt = m.groups()
        if not re_id.match(i):
            erros.append(f"normativa: «{i}» não é um ID válido para este repositório")
            continue
        if (op, i) in vistos or i in {v[1] for v in out if v[0] != op}:
            erros.append(f"normativa: {i} aparece mais de uma vez")
        vistos.add((op, i))
        if op == "ADDED" and novo and not i.startswith(novo):
            erros.append(f"normativa: ADDED {i} deve usar o prefixo de item novo '{novo}' (o ID definitivo vem na propagação)")
        if op != "ADDED" and novo and i.startswith(novo):
            erros.append(f"normativa: {op} {i} aponta para ID provisório; MODIFIED e REMOVED só valem para ID que já existe")
        if len(txt.strip()) < 5:
            erros.append(f"normativa: {op} {i} sem texto" + (" (diga o motivo da remoção)" if op == "REMOVED" else ""))
        out.append((op, i, txt.strip()))
    return out


def _decisoes(p: Pacote, spec, erros: list) -> None:
    """Decision Log: o que foi decidido na conversa, com alternativas e motivo (estilo ExecPlan)."""
    if "decisoes" not in p.blocos:
        return
    itens = [l for l in p.blocos["decisoes"].split("\n") if l.startswith("- ")]
    if not itens:
        erros.append("bloco decisoes vazio: registre cada decisão da conversa ('- D-001 ... Alternativas: ... Por quê: ...') "
                     "ou escreva '- nenhuma' se nada foi decidido")
        return
    for l in itens:
        if l.strip().lower() in ("- nenhuma", "- nenhuma."):
            continue
        m = _RE_DECISAO.match(l)
        if not m:
            erros.append(f"decisoes fora do formato «{l[:60]}». Use '- D-001 <decisão>. Alternativas: <...>. Por quê: <...>'")
            continue
        if not re.search(r"Por\s+qu[eê]\s*:", l, re.I):
            erros.append(f"decisão D-{m.group(1)} sem 'Por quê:' (sem o motivo, quem executa não sabe o que pode mudar)")
