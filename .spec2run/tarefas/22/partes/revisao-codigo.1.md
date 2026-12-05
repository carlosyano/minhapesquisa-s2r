# Revisão: código (parte 1 de 4)

## Achados
- [ALTO] apps/api/package.json: o export `./test-harness` passou de `./dist/test-harness.js` para `./dist/test-bed.js`. Isso muda qual arquivo os testes carregam como harness. A Parte 2 (`test-bed.ts`, +354 linhas) precisaria garantir que `test-bed.ts` reexporta tudo o que o harness antigo exportava, sem desligar nenhuma proteção. O DESIGN previa alterar `test-harness.ts`, não trocar o export. Também não vi as mudanças em `tests/support/harness.ts` e em testes já aprovados (DEC-053): a Parte 4 precisaria garantir que não enfraquecem asserções aprovadas.
- [ALTO] apps/api/src/leitura/worker.ts: a Parte 2 (`divergencia.ts`, `upload.controller.ts`) precisaria garantir que o Prosseguir limpa `lote_pendente` e os campos `*_anterior`. Este arquivo só os limpa quando a regra não dispara. Também precisaria garantir que o envio com folhas diferentes do total vai a ERR-004 sem tarefa de identificação (DEC-242 (5)).
- [MELHORIA] apps/api/src/manutencao/eliminacoes-log.ts: `reaplicarEliminacoes` roda com `mp_manutencao` e apaga `pagina_aplicacao` só pelo id lido do log. O `tenant_id` e a `aplicacao_id` do log não são conferidos com a linha. O log é local e confiável, mas conferir `aplicacao_id` no `DELETE` reduziria o risco de um log adulterado apagar folha errada (AME-005).
- [MELHORIA] apps/api/src/scripts/cli.ts: `desde` vem da data no nome do arquivo (`dataDoBackup`) e cai em `new Date(0)` se não houver data. A reaplicação continua idempotente, mas reprocessa o log inteiro. Vale registrar a precisão da data.
- [MELHORIA] apps/api/src/leitura/dominio.ts: `folhas_pedido_pendente` e `cancelar_remove` entram no corpo da aplicação. Eles não estão no DESIGN. A Parte 2 ou o contrato precisam ter esses campos no `openapi.yaml`.

Conferido nesta parte: auditoria `FORMULARIO_DIVERGENTE_DETECTADO` só com `formulario_id` e `versao_id`; log só com ids (`formulario_divergente aplicacao=...`); a regra roda antes de `conferirPaginas` e não vale com `paginas_informadas`, nem com QR legível, nem com `diferenca_confirmada`; a identificação envia código e enunciado, sem projeto nem tenant; `discardApplication` delega ao Cancelar com o aviso ERR-047, sob gravação condicional; o arquivo `eliminacoes.log` guarda só ids e datas. Não achei segredo, supressão de alerta nem dependência nova nesta parte.

VEREDITO: APROVADO
