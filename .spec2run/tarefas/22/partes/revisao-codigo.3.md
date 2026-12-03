# Revisão: código (parte 3 de 4)

Arquivos lidos nesta parte: `packages/db/migracoes/0012_formulario_divergente.sql`, `packages/db/migracoes/0012_formulario_divergente.down.sql`, `packages/motor-leitura/src/index.ts`, `stryker.config.json`, `tests/integracao/leitura/localizacao.test.ts`, `tests/integracao/leitura/minimizacao-divergencia.test.ts`.

## Achados
- [MELHORIA] packages/motor-leitura/src/index.ts (`validarIdentificacao`): o pacote de produção ainda guarda a derivação da fixture. Quando `exigirPerguntas` é falso (o padrão) e a resposta não traz `perguntas`, o validador monta a lista sozinho. Com `pagina: null`, devolve **todas** as perguntas da versão. O DESIGN põe essa regra na fixture e só para a "página que indica". O caso da página nula não está previsto e, nos testes que não passam `perguntas`, esconde o ERR-047. Conferi no repositório: o único chamador com o padrão é `apps/api/src/test-harness.ts:282`. O `AdaptadorClaude` passa `true`, e `demo/pagina.ts` não chama o validador. Por isso o risco em produção da rodada anterior (ALTO) não se confirmou. Ainda vale levar a derivação para a fixture ou inverter o padrão para `true`.
- [MELHORIA] tests/integracao/leitura/minimizacao-divergencia.test.ts (CA-076 exemplo 4): o laço que confere `valor_ia`/`valor_final` nulos percorre `g.itens`. Com o ERR-047 nenhum item é criado, então o laço pode rodar vazio e não provar nada. Convém afirmar também a quantidade de itens esperada (zero ou removidos).
- [MELHORIA] DESIGN / packages/db/migracoes/0012_formulario_divergente.sql: o DESIGN diz que "o check de `aviso` passa a aceitar `ERR-047`". `aplicacao.aviso` é `varchar(10)` sem check (0002 e 0007), então a migração não precisava mudar nada. Vale corrigir o texto do DESIGN para não sugerir uma garantia que não existe. O mesmo vale para `local_anterior`: o DESIGN diz `varchar(200)`, mas a coluna é `text` para caber o valor cifrado, como `local_aplicacao` (0003). O comentário da migração explica a escolha. É tipo físico, não regra; registrar como esclarecimento.
- [DIVIDA] packages/db/migracoes/0012_formulario_divergente.down.sql: a reversão desliga o gatilho de imutabilidade e apaga os registros `descarte_pagina` da `lista_eliminacoes`. Depois do down, só o `eliminacoes.log` prova a eliminação da folha. É aceitável para rollback; convém registrar no runbook.
- [MELHORIA] stryker.config.json: o `related: false` muda como a mutação roda: passa a usar todos os testes, não só os relacionados. Isso endurece a mutação, não a afrouxa, mas não estava no DESIGN. Registrar o motivo.

Conferência dos achados da rodada anterior:
- BLOQUEANTE `local_anterior varchar(200)` não cabe o cifrado: **resolvido**. A coluna agora é `text`, como `local_aplicacao`.
- ALTO derivação de `perguntas` no validador: **parcialmente resolvido**. Conferi que nenhum caminho de produção usa o padrão. A derivação da página nula continua; rebaixei para MELHORIA, com o motivo acima.
- ALTO cifra do `local_anterior` restaurado (outras partes): no repositório, `upload.controller.ts` grava `local_aplicacao` com `this.n.cifrar(...)`. A cópia para `local_anterior` e a volta (`divergencia.ts:188`, `eliminacoes-log.ts:180`) são de coluna para coluna, sem decifrar. Fica com a parte 2 confirmar; não vi o conteúdo dela no diff.
- ALTO DECISAO sobre a reescrita do CA-053 em `localizacao.test.ts`: **resolvido**. A Q-129 (REQ, opção A, aceita pelo responsável em 27/11/2026, DEC-240) diz que "os CAs afetados são ajustados pela IA-TEST do IMP-012". A reescrita dos exemplos 3, 8 e "eliminação não vale" segue essa decisão.
- MELHORIA check de `perguntas_reconhecidas` só com `array`: **resolvido**. Agora o check usa `jsonb_path_exists` e recusa item que não seja string.
- MELHORIA `enum` vazio no schema: **resolvido**. Sem códigos, o schema usa `maxLength: 0`, e uma string vazia cai em `malformada`.

Sem achado no restante desta parte:
- A migração é aditiva e tem `down`. Preenche `lote_envio` nas folhas antigas antes do NOT NULL.
- As únicas parciais atendem o CA-073 exemplo 3. O `ck_eliminacao_alvo` cobre `descarte_pagina`, e o `aviso_anterior` só aceita ERR-004 e ERR-039.
- No motor, o schema é fechado, com `enum` dos códigos enviados.
- Código fora da lista, código duplicado e campo extra viram `malformada`, sem repetir o conteúdo (RN-028).
- O `maxTokens` é 200 + 30 × perguntas, limitado ao máximo do modelo. A estimativa de custo usa esse teto de saída (DEC-241 (5)).
- As instruções tratam o texto da imagem como conteúdo, não como ordem.
- Os testes de minimização cobrem os cinco exemplos do CA-076.
- Não há supressão de alerta nem dependência nova.

VEREDITO: APROVADO
