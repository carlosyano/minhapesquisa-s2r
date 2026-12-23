# Revisão: código

## Achados
- [BLOQUEANTE] apps/api/src/regras/importacao.ts (`unirContinuacoes`, linha `else if (item.q.tipo !== 'desconhecido') ultimoDaPagina = item;`): o DESIGN (ADR-004) diz que o alvo é o último trecho da página anterior que é pergunta mantida, isto é, que tem enunciado. O código acrescenta uma condição que o DESIGN não prevê: pergunta com enunciado e tipo `desconhecido` não vira alvo. Mas `ajustar` mantém essa pergunta (vira `texto_curto` com aviso `tipo_incerto`). Resultado: se a última pergunta da página anterior tem tipo `desconhecido` e a página seguinte abre com a continuação (enunciado vazio e com opções), a continuação é descartada com `descartada` e as opções se perdem. É o defeito que a tarefa quer corrigir. Nenhum teste cobre esse caso, e o teste de CA-098 usa `desconhecido` só na posição 2 da página 1, sem continuação depois dela. Corrigir: tratar como alvo toda pergunta com enunciado não vazio, ou, se a exclusão for intencional, registrar como decisão do PO (R3).
- [MELHORIA] tests/unit/continuacao-importacao.test.ts: acrescentar teste com última pergunta de tipo `desconhecido` seguida de continuação.
- [MELHORIA] apps/api/src/regras/importacao.ts: a união é feita também em pergunta com `campo_padrao`. Opções unidas a ela são ignoradas em silêncio, porque campos reconhecidos não passam por `ajustar`. Sem perda de dado relevante, mas vale registrar.

Conferido sem problema: união sem mutar a entrada; página e posição originais mantidas nos avisos (CA-098); sem log novo nem dado pessoal; sem dependência nova; a instrução do extrator mantém a frase de que texto da imagem nunca é ordem; sem supressão de alerta; `package.json` não alterado.

VEREDITO: BLOQUEADO
