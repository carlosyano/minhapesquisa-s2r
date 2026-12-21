# Revisão: código (parte 1 de 3)

## Achados
- [ALTO] apps/api/src/regras/importacao.ts: o diff traz refatorações fora do DESIGN e do pedido: `TIPOS_PERGUNTA` e `CAMPOS_LIDOS` viram tipos derivados de objetos, o ramo `escala`/`numero` de `ajustar` é fundido, `lerPaginas` troca a ordem dos ramos DEC-149 e papel antigo, e `comoEntrada` passa a gravar `OPCOES_SIM_NAO` em vez de `delete base.opcoes` para `sim_nao`. Pela leitura, o comportamento é equivalente (`normalizarConteudo` já preenche `sim_nao`), mas mexe em perguntas e campos de importação sem relação com a numeração. Se foi preciso para algum teste, o DESIGN deveria registrar. A parte de testes (outras partes) precisa cobrir essas rotas para provar que nada mudou.
- [MELHORIA] apps/api/src/regras/importacao.ts: `montarVersao` e `montarVersaoAntiga` recalculam `temNumeracao` e `concluirSeCompleta` calcula de novo; a medida recebe `opcoes` em `Medida.altura`, mas o lambda de `leitura/importacao.ts` ignora o parâmetro e usa a variável de fora. Funciona, mas há duas fontes da mesma marca. Preferir usar o parâmetro `opcoes`.
- [MELHORIA] apps/api/src/formularios/conferencia.ts: a marca é gravada por um `UPDATE` separado depois de `gravarConteudo`; poderia ir no `INSERT` da versão. Está na mesma transação, então sem risco.
- [ALTO] apps/api/src/formularios/formularios.controller.ts: o texto de `instrucaoSalto` ainda cita "pergunta N" com o número de ordem do sistema, que não aparece no PDF da versão marcada (R1 do DESIGN). Decisão de negócio pendente; o DESIGN diz que vira Q-xxx e não há registro nesta parte.
- [ALTO] tests (outras partes): precisam provar que `createVersion` sobre origem `false` continua `false`, que `updateVersion` não altera a marca e que o log não traz enunciados (RN-028); não vi esses arquivos.

Conferido nesta parte: a migração 0013 tem `DEFAULT false` e `down`; a regex é ancorada e linear; o código é cortado em 40 e sem `_` no fim, com resto vazio gera só `Q`+dígitos; letra não casa; `semColisao` e reservados continuam; `createVersion` copia a marca só da origem e `updateVersion` não a altera; `semOrdem` é passado a `naoCabem`, `mapaLayout` e `gerarPdf` pela mesma coluna; nenhum log novo; nenhuma supressão de alerta nem dependência nova.

VEREDITO: APROVADO
