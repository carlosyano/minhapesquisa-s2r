# Revisão: código

## Achados
- [MELHORIA] tests/unit/pagina-demo-importacao.test.ts: os testes de CA-093, CA-094 e ERR-048 só conferem se o texto aparece em `PAGINA_DEMO` (`toContain`). Não provam o ramo certo por estado. O código está correto, mas uma regressão no `if` passaria. O teste já foi aprovado (DEC-053), então vira dívida para um próximo incremento.
- [ALTO] apps/api/src/demo/pagina.ts: a tela confia em `i.pagina_em_analise` sem validar o tipo. O valor entra por `textContent`, sem risco de XSS, e vem da própria API, que só grava inteiros limitados por CHECK. Risco baixo, mas não há verificação na tela.
- [DIVIDA] packages/db/migracoes/0014_pagina_em_analise.sql: a coluna fica preenchida fora de `em_andamento` e só o `corpo()` a filtra (ADR-002). Qualquer leitura nova da coluna que não passe por `corpo()` pode expor valor antigo. Está de acordo com o DESIGN aprovado.
- [DIVIDA] REQ, PLANO e registros: a propagação normativa (CHG, item da REQ, DEC) fica fora desta tarefa, como o DESIGN registrou em R1. Precisa ser feita pelo responsável depois do merge.

Verificado sem problema no diff:
- Autorização: o campo sai pelo mesmo `getFormImport`, com a sessão, o escopo e a RLS que já existem.
- SQL: o valor entra como parâmetro do template `sql`; o CHECK limita de 1 a `total_paginas`.
- Log: nenhum log novo.
- Contrato e migração: a migração 0014 segue a 0013, sem conflito de numeração, e tem `down`.
- Concorrência: o `UPDATE` roda na transação que já trava a linha.
- Escopo: não há dependência nova nem supressão de alerta.
- Arquivos: só os previstos no DESIGN foram alterados. A mudança em `contracts/openapi.yaml` prevista no DESIGN não aparece no DIFF_DA_TAREFA. Não pude confirmar se o contrato foi atualizado. Se o contrato não for atualizado, a resposta passa a ter um campo fora do schema (`additionalProperties: false`).

- [ALTO] contracts/openapi.yaml: o diff não mostra o schema `FormImport` com `pagina_em_analise`, embora o DESIGN o preveja. A máquina ou o responsável deve confirmar que o contrato foi alterado (contrato primeiro, AGENTS.md §2).

VEREDITO: APROVADO
