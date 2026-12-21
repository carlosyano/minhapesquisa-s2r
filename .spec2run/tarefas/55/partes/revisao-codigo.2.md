# Revisão: código (parte 2 de 3)

Arquivos lidos: tests/integracao/formularios/numeracao-original.test.ts, tests/support/numeracao.ts, tests/unit/layout-sem-ordem.test.ts.

## Achados
- [ALTO] tests/unit/layout-sem-ordem.test.ts: o teste importa de `layout.ts` os nomes `A`, `L`, `TOPO`, `MARGEM_X`, `TAM_ENUNCIADO`, `ESPACO_BLOCOS`, `fonteDeMedida`, `bloco`, `posicionar`, `naoCabem` e o tipo `Bloco`. A parte 1 precisa garantir que todos são exportados e que `bloco`, `posicionar` e `naoCabem` aceitam `{ semOrdem }` como último argumento (nos testes a opção é tipada por conversão, então um erro de assinatura só aparece na execução).
- [ALTO] tests/integracao/formularios/numeracao-original.test.ts: depende de `h.seed.rascunhoAntigo`, `h.inspect.mapaLayout`, `h.inspect.auditoria`, `h.inspect.logs`, e de `comBanco`, `estruturaDe`, `verRevisao`, `confirmarSeConferencia`, `CAMPOS_RN050`, `modeloPdf` em `tests/support`. Não vi esses auxiliares; a parte 1 (ou o repositório) precisa tê-los com essas assinaturas. Também depende de a migração 0013 (parte 1) ter `down` e `up` executáveis como script único via `cli.query`.
- [MELHORIA] tests/integracao/formularios/numeracao-original.test.ts (teste da migração): o teste derruba e recria a coluna no banco compartilhado do harness, sem transação. Se uma asserção falhar entre o `down` e o `up`, os testes seguintes do arquivo rodam sem a coluna. Vale envolver em `try/finally` que reaplica o `up`, ou usar transação.
- [MELHORIA] tests/support/numeracao.ts: as constantes `LARGURA_A4`, `MARGEM_X`, `TAM_ENUNCIADO`, `LARGURA_TEXTO` duplicam as do `layout.ts`. É intencional no teste de integração (só HTTP), mas se o layout mudar a fronteira some e o teste falha com a mensagem "não achou texto", não com um erro claro.

Defeitos provados nos arquivos desta parte: nenhum. Os testes cobrem os critérios CA-089 e CA-090, a cópia, a marca vinda só do servidor, o isolamento de tenant, o log sem texto lido (RN-028) e a regressão da versão sem marca. Dados são sintéticos.

VEREDITO: APROVADO
