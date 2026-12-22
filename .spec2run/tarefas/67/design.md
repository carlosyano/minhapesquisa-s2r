# DESIGN: Importação: mostrar a página em análise

## Componentes
- Área protegida fora desta tarefa: `docs/spec/REQ.md`, `docs/architecture/PLANO.md`, `registros/**` e `contracts/oasdiff-erros-aceitos.txt` não são alterados aqui (`protegidos` em `.spec2run/config.json`; `normativa.automatica = false`). A propagação normativa pedida no PEDIDO (CHG normativa em `registros/controle_mudancas.csv`, item novo na REQ para o campo da ENT-031 e para a FL-004/RF-011, DEC no PLANO §12.2 com as ADR deste design, CAs e matriz) é feita pelo responsável depois do merge, como na tarefa 47 (aviso de propagação pendente, DL-93). Ver R1.
- `contracts/openapi.yaml`: o schema `FormImport` ganha a propriedade `pagina_em_analise` (`integer`, `minimum: 1`, `maximum: 50`, `nullable: true`), fora de `required`, com a descrição "Página que o worker está lendo; só em em_andamento, nulo nos demais estados e enquanto nenhuma página começou (NRF-001)". Contrato primeiro, código depois (AGENTS.md §2). Nenhum operationId novo; `getFormImport` e as demais operações que devolvem `FormImport` passam a trazer o campo.
- `packages/db/migracoes/0014_pagina_em_analise.sql` (e `.down.sql`): coluna nova em `importacao_formulario`.
- `apps/api/src/leitura/importacao.ts` (`WorkerImportacao.prepararChamada`): o `UPDATE` que hoje leva a importação a `em_andamento` (logo depois de reservar a cota, antes da chamada ao extrator) passa a gravar também `pagina_em_analise = t.pagina`, na mesma instrução. Nenhuma outra mudança no worker: a ordem e a forma da leitura das páginas não mudam (Fora do escopo).
- `apps/api/src/formularios/importacao.controller.ts`: `COLUNAS` passa a ler `pagina_em_analise`, e `corpo()` devolve `pagina_em_analise` só quando `estado = 'em_andamento'`; em qualquer outro estado devolve `null` (ADR-002). O campo vai sempre no corpo, com valor ou `null`.
- `apps/api/src/demo/pagina.ts` (`mostrarImportacao`): com `estado === 'em_andamento'` e `pagina_em_analise` não nulo, `estado-importacao` mostra `'Analisando a página ' + X + ' de ' + Y` (NRF-002, NCA-003). Em qualquer outro caso, inclusive `em_andamento` com o campo nulo (NERR-001) e `aguardando_cota` (NRN-001), mantém o texto de hoje: `estado + ' (' + total_paginas + ' página(s))'` (NCA-004). Continua com `textContent`. A consulta a cada 2 s não muda.

## Dados
- `importacao_formulario` (ENT-031), coluna nova `pagina_em_analise smallint NULL`, com `CONSTRAINT ck_importacao_pagina_em_analise CHECK (pagina_em_analise IS NULL OR pagina_em_analise BETWEEN 1 AND total_paginas)`. As linhas que já existem ficam `NULL`. Não é dado pessoal nem conteúdo lido: é só um número de página (RN-028 não é afetada).
- Semântica gravada: a página da última tarefa de `tarefa_importacao` cuja chamada ao extrator começou. O valor fica igual durante as retentativas da mesma página (1 e 2 s, DEC-129) e é substituído quando a próxima página começa. A coluna não é zerada nas saídas de `em_andamento`; o que a API expõe é filtrado pelo estado (ADR-002).
- Quem acessa: `mp_app` (worker e controller) e `mp_manutencao`, com a RLS por tenant e os `GRANT` de tabela que já existem na `0007`. Nenhuma permissão nova.
- `chave_idempotencia.resposta` de `importForm`: a resposta é a de criação (`enfileirada`), em que o campo é sempre `null`; nada novo é guardado.

## Decisões
- ADR-001 (NRF-001) A página em análise fica numa coluna de `importacao_formulario`, gravada pelo worker no mesmo `UPDATE` que leva a `em_andamento`, antes da chamada ao extrator. Alternativas: derivar na consulta, como a menor página com tarefa `pendente` em `tarefa_importacao`; guardar só em memória no processo do worker. Por quê: a fila ordena por `executar_em`, e uma página em retentativa vai para trás das seguintes, então a "menor pendente" pode não ser a página que o extrator está lendo; a coluna registra exatamente a página da chamada em curso e é lida pelo `getFormImport` sem consulta extra. Memória não é vista pela API, que é outro processo. Sem dependência nova.
- ADR-002 (NRF-001, NRN-001) A API devolve `pagina_em_analise` só com `estado = 'em_andamento'` e `null` nos demais (`enfileirada`, `aguardando_cota`, `aguardando_conferencia`, `concluida`, `cancelada`, `falhou`), filtrando em `corpo()`. Alternativas: zerar a coluna em cada transição para fora de `em_andamento` (`pausarPorCota`, `encerrar`, `concluirSeCompleta`, `descartarImportacao`) e confiar no valor do banco; um CHECK ligando o estado à coluna. Por quê: um ponto só garante o NCA-002 para todos os estados, sem tocar nas quatro saídas do worker nem em `conferencia.ts`, e sem risco de uma transição esquecida violar o CHECK e travar a importação. Na volta de `aguardando_cota` para `em_andamento`, o mesmo `UPDATE` da ADR-001 grava a página que recomeça, então o valor exposto nunca é o de antes da pausa.
- ADR-003 (NRF-001) No contrato, o campo é `nullable` e opcional (fora de `required`), embora a API o envie sempre. Alternativas: torná-lo obrigatório. Por quê: acrescentar propriedade opcional na resposta não é mudança incompatível para o oasdiff, e `contracts/oasdiff-erros-aceitos.txt` é área protegida; o schema continua com `additionalProperties: false`.
- ADR-004 (NRF-002) A frase é montada na tela de demonstração (`demo/pagina.ts`), a mesma que hoje mostra o estado, com `textContent`. Alternativas: devolver a frase pronta na API; criar `apps/web`. Por quê: a API devolve dados, não texto de tela, e `apps/web` ainda não existe.
- ADR-005 (NRF-001) Sem mudança de concorrência: o `UPDATE` da ADR-001 roda na transação de `prepararChamada`, que já trava a linha da importação com `FOR UPDATE`; a leitura do `getFormImport` é uma consulta simples e vê o último valor confirmado. Alternativas: nenhuma necessária. Por quê: a escrita é uma coluna a mais numa instrução que já existe e já é serializada.

## Arquivos previstos
- contracts/openapi.yaml
- packages/db/migracoes/0014_pagina_em_analise.sql
- packages/db/migracoes/0014_pagina_em_analise.down.sql
- apps/api/src/leitura/importacao.ts
- apps/api/src/formularios/importacao.controller.ts
- apps/api/src/demo/pagina.ts

## Ameaças
- AME-001 Exposição do andamento de importação de outro tenant ou projeto pelo `importId` (IDOR). Mitigação: o campo sai pelo mesmo `getFormImport`, com `exigirSessao`, `projetoNoEscopo`, a RLS com FORCE e o 404 que não distingue inexistente de alheio; nenhum caminho novo de acesso.
- AME-002 Exposição de conteúdo lido no campo novo ou em log. Mitigação: o campo é só o número da página, vindo de `tarefa_importacao.pagina`; nenhum log novo, e os existentes já trazem só IDs e páginas (RN-028).
- AME-003 Injeção (SQL ou XSS) pelo valor do campo. Mitigação: o valor é inteiro gravado pelo worker com parâmetro do template `sql`, limitado pelo CHECK de 1 a `total_paginas`, e a tela usa `textContent`.
- AME-004 Abuso de recurso pela consulta repetida da situação. Mitigação: a consulta continua sendo a mesma leitura de uma linha por chave primária, já sujeita ao 429 existente; o intervalo de 2 s da tela não muda.
- AME-005 Valor velho exposto depois de sair de `em_andamento` (por exemplo, a página de antes da pausa por cota). Mitigação: o filtro por estado da ADR-002 e a regravação na volta a `em_andamento` (ADR-001).

## Riscos (dúvidas para o responsável, não decididas aqui)
- R1 Defasagem normativa temporária: até a propagação depois do merge, o contrato e o código terão `pagina_em_analise` sem o item correspondente na REQ (ENT-031, FL-004/RF-011), sem DEC no PLANO e sem CHG. `validar_consistencia.py` ou `gerar_registros.py --check` podem acusar o campo sem rastreio no dicionário de dados; se a máquina recusar no GREEN por isso, a correção é do responsável (área protegida), não desta tarefa.
- R2 Entre o fim de uma página e o começo da seguinte (um ciclo do worker), e durante a espera das retentativas, a tela continua mostrando a última página que começou. Este design entende isso como "a página em análise"; se o PO quiser outra regra (por exemplo, a próxima página a ler), é ajuste só no worker.
- R3 Na primeira consulta depois do envio a importação ainda está `enfileirada` e a tela mostra o texto de hoje; a frase aparece quando a primeira página começa. Bate com a SPEC (NCA-004 e NERR-001), mas o PO pode querer ver "Analisando a página 1" já na fila.

## Plano
1. Contrato: `pagina_em_analise` em `FormImport` (nullable, opcional, 1 a 50). Testes: contrato (validação da forma das respostas de `getFormImport` com o campo nulo e com valor).
2. Migração `0014` (coluna e CHECK) e o `down` (remove CHECK e coluna). Testes: integração com o banco de teste, conferindo que o CHECK recusa 0 e valor acima de `total_paginas`, e que `up` e `down` rodam.
3. Worker: `prepararChamada` grava `pagina_em_analise = t.pagina` no `UPDATE` que leva a `em_andamento`. Sem chamada externa nova: a do extrator mantém o timeout, as 3 tentativas (1 e 2 s) e o estado final `falhou` (ERR-044) que já existem. Testes: integração (NCA-001 com extrator sintético lendo a página 2 de 5; retomada depois de `aguardando_cota` gravando a página que recomeça).
4. Controller: `COLUNAS` e `corpo()` com o filtro por estado. Testes: integração (NCA-001 e NCA-002 para `enfileirada`, `aguardando_cota`, `aguardando_conferencia`, `concluida`, `cancelada` e `falhou`, com valor velho na coluna devolvido como `null`) e segurança (outro tenant e outro projeto continuam com 404).
5. Tela de demonstração: frase "Analisando a página X de Y" em `em_andamento` com valor; texto de hoje nos demais casos. Testes: unidade ou E2E com as ferramentas que o repositório já usa para a demonstração (NCA-003, NCA-004, NERR-001), e acessibilidade (o texto continua no mesmo elemento, lido por leitor de tela).
