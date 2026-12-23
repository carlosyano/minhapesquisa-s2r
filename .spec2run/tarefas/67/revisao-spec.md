# Revisão: spec

## Achados
- [MELHORIA] SPEC NRF-001/NCA-001: "a página que o worker está lendo" não diz qual página mostrar se várias estiverem em leitura ao mesmo tempo. O REQ (FL-004, linhas 1587-1594) fala em "tarefas" por página, e o RNF-013 diz que as páginas de uma aplicação são lidas em paralelo. Defina a regra, por exemplo a menor página ainda não concluída, ou diga que a leitura da importação é sequencial. Sem isso o NCA-001 só é verificável com uma página por vez.
- [MELHORIA] SPEC NCA-002/NCA-004: as listas de estados omitem `enfileirada`, que existe em FL-004 e no schema `FormImport`. O NRF-001 já limita o campo a `em_andamento`, mas os critérios de aceite devem cobrir todos os estados: acrescente `enfileirada`.
- [MELHORIA] SPEC NRF-001/NERR-001: diga que `pagina_em_analise` é `nullable` e opcional ou obrigatório no schema `FormImport` (hoje `additionalProperties: false`). Diga também o que acontece na volta de `aguardando_cota` para `em_andamento`, quando o campo deve voltar a ter valor. Isso evita ambiguidade no contrato.
- [MELHORIA] SPEC (geral): o PEDIDO diz que é preciso item novo na REQ e no PLANO, e que o `getFormImport` mudará em `contracts/openapi.yaml`. Registre nos Requisitos ou no Contexto que a mudança passa por CHG (AGENTS.md §5, classificação normativa), para a ARCHITECT não alterar só o contrato.
- [MELHORIA] SPEC NRN-001: está em "Regras de negócio", mas é regra de exibição, não de negócio. A escolha vem do PEDIDO ("a SPEC define"), e a origem pode ser marcada como decisão da SPEC (IA) para o PO confirmar na aprovação.

Verificado sem problemas: nível ELEVADO; todo MUST tem critério de aceite; os IDs usam o prefixo N; a origem USUARIO dos requisitos tem base no PEDIDO; o campo novo não traz dado pessoal e não exige requisito de segurança extra; o intervalo 1 a 50 bate com `total_paginas`.

VEREDITO: APROVADO
