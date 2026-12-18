# Revisão: código (parte 3 de 3)

Li só os arquivos desta parte: dois testes de integração (estado e visão), o auxiliar `tests/support/conferencia.ts` e o teste unitário da página de demonstração. Não vi o código de produção (partes 1 e 2).

## Achados
- [MELHORIA] tests/integracao/formularios/conferencia-visao.test.ts: NCA-015 e NERR-006 falam em importação "de outro projeto". O teste cobre só inexistente, outro tenant e sem sessão. Falta um caso de projeto diferente dentro do mesmo tenant (escopo por projeto, `projetoNoEscopo`).
- [MELHORIA] tests/unit/pagina-demo-conferencia.test.ts: as asserções são só de texto na página (`toContain('opcoes')`, `not.toContain('innerHTML')`). Passam mesmo que a tela não renderize nada de fato. Os estados carregando, erro e sem permissão (NRF-002) não são verificados. O DESIGN prevê acessibilidade e E2E para isso.
- [MELHORIA] tests/integracao/formularios/conferencia-estado.test.ts: NCA-001 não cobre o texto do aviso nem a posição no original guardada; isso só é conferido na visão.
- [DIVIDA] tests/support/conferencia.ts: o auxiliar conecta como superusuário a qualquer contêiner `postgres:17*` do Docker e varre todos os bancos até achar a importação. Funciona só no ambiente de teste, mas é frágil se houver mais de um harness ou outro PostgreSQL na máquina. Convém uma ligação explícita com o banco do harness.
- [DIVIDA] tests/support/conferencia.ts: `expirarSessaoDaImportacao` vence a sessão com data fixa em 2000, sem passar pelo relógio do harness. Se a RN-048 passar a usar também `expira_absoluta_em`, o teste precisa acompanhar.
- [ALTO] tests/integracao/formularios/conferencia-estado.test.ts: o teste NRN-001 supõe que a leitura que termina com a sessão já vencida leva direto a `cancelada` (R3 do DESIGN, ainda sem Q-xxx aprovada). A parte 1 (`leitura/importacao.ts`) precisa garantir esse caminho e que nenhum arquivo ou estrutura fique guardado.
- [ALTO] tests/support/conferencia.ts: o contrato descrito no cabeçalho (ERR-018 com o estado no corpo, 404 ERR-002, CSRF ERR-016, ERR-019) depende de `importacao.controller.ts` e do OpenAPI (parte 1). A parte 1 precisa garantir que o estado atual vai no corpo do 409 e que a resposta do cancelamento e da confirmação não traz conteúdo lido.
- Nenhum uso de `nosemgrep`, `eslint-disable`, `@ts-ignore` nem segredo. Dados são sintéticos. O nome do gatilho de teste vem de UUID, sem entrada externa.

VEREDITO: APROVADO
