# Revisão: spec

## Achados
- [MELHORIA] spec.md (Critérios): NCA-001 e NCA-002 exigem o texto exato novo e a ausência do texto antigo. Convém que o teste compare sem diferenciar maiúsculas de minúsculas, para não passar por não achar "Modo de Demonstração" (o pedido cita o texto de forma aproximada; os textos reais, conferidos em `apps/api/src/demo/pagina.ts` linhas 10 e 30, são "MinhaPesquisa — demonstração" e "MinhaPesquisa — modo de demonstração"). A SPEC já registra os textos reais no Contexto, e o DESIGN (ADR-002) cobre isso.
- [MELHORIA] spec.md (Fora do escopo): a permissão de atualizar teste existente que confirme o título antigo está registrada. O DESIGN informa que não há tal teste. Sem conflito.
- Conferido: o único requisito (NRF-001) vem do pedido e está marcado USUARIO corretamente. O critério "nenhuma outra tela ou funcionalidade é alterada" está coberto por Fora do escopo. Cada MUST tem critério de aceite. Os IDs usam o prefixo N sem colidir com a REQ. Nível ELEVADO e Dados SINTETICO estão coerentes, sem requisito de segurança ou privacidade faltando (texto estático, sem entrada do usuário). Nenhum requisito inventado, sem lacuna de negócio e sem perguntas abertas.

VEREDITO: APROVADO
