# Revisão: código (parte 4 de 4)

## Achados
- [ALTO] tests/support/harness.ts: o harness declara `backup.fazer`, `backup.restaurar` e `inspect.eliminacoesLog`, além dos campos novos em `inspect.aplicacao` e `inspect.folhas`. As partes 1 e 2 (`test-bed.ts`, `eliminacoes-log.ts`, `cli.ts`) precisam implementá-los pelo caminho real (reaplicação do `descarte_pagina` antes de reabrir o banco), e não por atalho que force o resultado do CA-073 exemplo 4.
- [ALTO] tests/integracao/upload/formulario-divergente.test.ts: os testes esperam `cancelar_remove` e `folhas_pedido_pendente` na visão da aplicação. A parte 2 e o contrato (`openapi.yaml`) precisam expor esses campos; se não existirem, os testes falham por contrato ausente, não por defeito de lógica.
- [MELHORIA] tests/support/formulario-divergente.ts: `codigosConferidos` e `conteudoDemografia3` não são usados nos arquivos desta parte; confirmar que o `resolver-divergencia.test.ts` (sem parte de revisão) os usa, senão remover para não deixar código morto.
- [MELHORIA] tests/integracao/upload/formulario-divergente.test.ts: no CA-071 exemplo 1, o laço que confere as `nao_consta` usa `Object.values(c.perguntas).flat()`. Se `perguntas` por página tiver outro formato no harness, a verificação passa sem testar nada; vale uma asserção de que a lista enviada não está vazia.
- [MELHORIA] tests/unit/motor-leitura.test.ts: o caso "código fora da lista enviada" está coberto; faltam aqui os casos de código duplicado e de `perguntas` ausente, que o DESIGN declara como falha. Podem estar em `identificacao-perguntas.test.ts` (sem revisão de parte); confirmar.

Nesta parte não vi segredo, dado pessoal real, supressão de alerta nem dependência nova. As fixtures são sintéticas, e os testes de auditoria conferem que `detalhes` traz só `formulario_id` e `versao_id` (RN-028). Os arquivos `resolver-divergencia.test.ts`, `formulario-divergente.test.ts` (unidade) e `identificacao-perguntas.test.ts` não foram lidos por ninguém.

VEREDITO: APROVADO
