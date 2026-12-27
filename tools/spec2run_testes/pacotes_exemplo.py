"""Pacotes de exemplo (sintéticos, de um sistema inventado de somar números) usados nos testes. Nenhum é do piloto."""

SPEC_MINIMA = """# SPEC: soma

Nível: PADRAO
Dados: SINTETICO

## Contexto
Quem usa a calculadora quer somar dois números inteiros.

## Requisitos
- REQ-001 [FUNCIONAL][MUST][USUARIO] somar dois números inteiros

## Critérios de aceite
- CA-001 (REQ-001) Dado 2 e 3 Quando soma Então mostra 5
- CA-002 (REQ-001) Dado -2 e 2 Quando soma Então mostra 0

## Casos de erro
- ERR-001 (REQ-001) entrada que não é número -> mostra a mensagem de erro

## Perguntas abertas
Nenhuma.
"""

SPEC_ELEVADA = """# SPEC: histórico de somas

Nível: ELEVADO
Dados: INTERNO

## Contexto
Guardar as últimas somas para consulta.

## Requisitos
- REQ-001 [FUNCIONAL][MUST][USUARIO] guardar as últimas 10 somas
- REQ-002 [SEGURANCA][MUST][IA_RECOMENDADO] não aceitar entrada acima de 1000 caracteres

## Critérios de aceite
- CA-001 (REQ-001) Dado 11 somas feitas Quando consulta o histórico Então mostra só as 10 últimas
- CA-002 (REQ-002) Dado entrada de 1001 caracteres Quando envia Então recusa com mensagem

## Casos de erro
- ERR-001 (REQ-002) entrada acima do limite -> recusa sem gravar

## Perguntas abertas
Nenhuma.
"""

DESIGN = """# DESIGN: histórico de somas

## Componentes
- módulo de histórico em `src/historico.py`, chamado pela tela de soma

## Dados
- lista em memória com no máximo 10 itens; sem dado pessoal

## Decisões
- ADR-001 (REQ-002) limitar a entrada na borda da tela. Alternativas: limitar no armazenamento. Por quê: recusa mais cedo.

## Arquivos previstos
- `src/historico.py`
- `src/tela_soma.py`

## Ameaças
- AME-001 entrada gigante para esgotar memória. Mitigação: limite de 1000 caracteres na borda.

## Plano
1. criar o histórico
2. ligar à tela
"""


def pacote(spec=SPEC_MINIMA, design=None, normativa=None, decisoes="- D-001 usar lista simples. Alternativas: banco. Por quê: são só 10 itens.",
           fora="- exportar histórico", cab=None, extra="", po="auto"):
    campos = {"Tipo": "TAREFA", "Versao": "1", "Kit": "kit-1", "IA": "Claude (teste)"}
    campos.update(cab or {})
    t = "# PACOTE: soma\n" + "".join(f"{k}: {v}\n" for k, v in campos.items() if v is not None)
    t += "\n# BLOCO: spec\n" + spec
    if design:
        t += "\n# BLOCO: design\n" + design
    if normativa is not None:
        t += "\n# BLOCO: normativa\n" + normativa + "\n"
    if po == "auto":       # o PO "respondeu" tudo o que está como USUARIO: a conferência exige a resposta citada em decisoes
        import re
        ids_po = re.findall(r"^- ([A-Z]{2,6}-\d{3,}) \[[A-Z_]+\]\[[A-Z]+\]\[USUARIO\]", spec, re.M)
        po = f"- PO {', '.join(ids_po)}: «sim, é isso mesmo» | pergunta: «você confirma?»" if ids_po else ""
    if po:
        decisoes = decisoes + "\n" + po
    t += "\n# BLOCO: decisoes\n" + decisoes + "\n"
    t += "\n# BLOCO: fora_de_escopo\n" + fora + "\n"
    return t + extra


PLANO_EXEMPLO = """# PLANO: histórico de somas
Epico: Calculadora
Feature: F2
Versao: 1
Kit: kit-1
IA: Claude (teste)
Teto-usd: 12.50

# BLOCO: escopo
- E-001 [MUST] guardar as últimas 10 somas
- E-002 [MUST] mostrar o histórico na tela
- E-003 [SHOULD] limpar o histórico

# BLOCO: stories
- F2-S1 [FUNCIONAL] Guardar e mostrar o histórico (caminho mais arriscado: persistência)
  cobre: E-001, E-002
  depende: nenhuma
  escreve: src/historico.py, src/tela_soma.py
  valida: pytest tests/test_historico.py
  estimativa: 3 arquivos
  aceite: as 10 últimas somas aparecem na tela depois de reabrir o programa
  risco: ALTO
- F2-S2 [FUNCIONAL] Limpar o histórico
  cobre: E-003
  depende: F2-S1
  escreve: src/historico.py
  valida: pytest tests/test_limpar.py
  estimativa: 2 arquivos
  aceite: o botão limpar apaga a lista e a tela mostra vazio
  risco: BAIXO

# BLOCO: decisoes
- D-001 historico em arquivo local. Alternativas: banco. Por quê: são só 10 itens.

# BLOCO: fora_de_escopo
- exportar o histórico
"""
