# Revisão: código

## Achados
- [MELHORIA] apps/api/src/regras/importacao.ts (`unirContinuacoes`): a escolha do alvo usa `TIPOS_PERGUNTA.includes(tipo)`. Uma última pergunta da página com tipo fora dessa lista (por exemplo `desconhecido`) não vira alvo e o alvo passa a ser a pergunta anterior da mesma página, ou nenhum. O DESIGN (ADR-004) fala em "tem enunciado". Vale conferir se é o critério de "pergunta mantida" de `ajustar` e deixar um teste para esse caso.
- [MELHORIA] apps/api/src/regras/importacao.ts: a continuação que traz `campo_padrao` perde o campo, porque só o do alvo é mantido. É coerente com ADR-003, mas não há teste.
- [MELHORIA] tests/unit/continuacao-importacao.test.ts: não há teste para `opcoes_com_complemento` na união nem para a continuação cujo alvo foi descartado (ADR-004, última pergunta da página anterior sem enunciado).

Conferido sem problema: a função é pura e não muta a entrada (copia o alvo e concatena em listas novas); a página e a posição do original são mantidas (CA-098); `montarVersao` e `montarVersaoAntiga` passam pela mesma `lerPaginas` (CA-099); não há log novo, dado pessoal, endpoint, dependência nova nem supressão de alerta; a frase nova em `INSTRUCOES` mantém a frase de que texto da imagem nunca é ordem; a união não gera aviso novo; o trecho sem opções, linhas ou faixa, ou no começo da página 1, segue descartado (CA-097).

VEREDITO: APROVADO
