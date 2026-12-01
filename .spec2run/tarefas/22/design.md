# DESIGN: Aviso de arquivo diferente do formulário escolhido (IMP-012, CHG-021)

## Componentes
- `packages/motor-leitura/src/index.ts` — contrato da identificação (DEC-241): `ResultadoIdentificacao` ganha `perguntas: string[]`; `validarIdentificacao` passa a exigir `perguntas` só com códigos da lista enviada, sem duplicados (código fora da lista, duplicado ou fora do schema = falha da chamada, que segue as 3 tentativas da DEC-129 e termina em `erro_leitura`/ERR-041); `schemaIdentificacao` declara `perguntas` como array de `enum` dos códigos; a entrada passa a levar, por pergunta, código e enunciado (DEC-241 (2)); `maxTokens` = 200 + 30 × perguntas da versão (limitado ao máximo do modelo) e a estimativa de custo soma os enunciados (DEC-241 (5)). Nenhum valor lido, região, nome ou CPF entra na saída.
- `apps/api/src/regras/formulario-divergente.ts` (novo, puro, sem I/O) — `haDiferenca(perguntasDaVersao, folhas)`: união dos códigos reconhecidos em todas as folhas `formulario` da aplicação contra as perguntas da versão que não são `nao_consta`, de páginas com perguntas (RN-056 (2)); `aplicaRegra({algumQrLegivel, versaoId, diferencaConfirmada, folhas, totalPaginas})` devolve se a RN-056 vale (RN-056 (1); DEC-242 (5): número de folhas diferente do total → não vale, segue ERR-004 sem identificação).
- `apps/api/src/leitura/worker.ts` — grava `perguntas_reconhecidas` e `confianca_identificacao` da folha ao concluir cada identificação; em `concluirIdentificacao`, **antes** de `conferirPaginas`, se `aplicaRegra` e `haDiferenca`: `UPDATE aplicacao SET estado='identificacao_pendente', aviso='ERR-047'`, cancela tarefas, audita `FORMULARIO_DIVERGENTE_DETECTADO` com `{formulario_id, versao_id}` e não cria itens (ERR-047 antes do ERR-004, DEC-240 (3)). Com `diferenca_confirmada` a regra é pulada.
- `apps/api/src/upload/upload.controller.ts` — `uploadImages`: cada folha recebe `lote_envio` (o id do pedido); com número de folhas ≠ total da versão e sem QR legível, vai direto a ERR-004 sem tarefa de identificação (DEC-242 (5)). `addApplicationPages`: recusa com 409 ERR-018 se `aviso = 'ERR-047'`; antes de mudar a aplicação, guarda `aviso_anterior`, `versao_anterior_id`, `data_anterior`, `local_anterior` e grava `lote_pendente` = lote do pedido. `identifyApplication`: recusa com ERR-018 se `aviso = 'ERR-047'`. `attachSignaturePage`: folha com `lote_envio` próprio, sem RN-056 (DEC-240 (1)). Nova rota `resolveFormMismatch` (`POST /applications/{applicationId}/form-mismatch`), já no contrato.
- `apps/api/src/upload/divergencia.ts` (novo) — serviço transacional único `resolverDivergencia(tx, ator, aplicacaoId, acao)` usado por `resolveFormMismatch` e por `discardApplication` (com o aviso pendente):
  - Prosseguir: `UPDATE aplicacao SET diferenca_confirmada=true, estado='em_leitura', aviso=NULL, lote_pendente=NULL ... WHERE id=$1 AND estado='identificacao_pendente' AND aviso='ERR-047'`; 0 linhas → 409 ERR-018. Reaproveita as folhas já identificadas (sem nova chamada de IA) e chama a conclusão da identificação do worker, que segue a RN-052 (em_leitura, aguardando_cota ou ERR-004 sem aplicar data e local, DEC-186). Audita `FORMULARIO_DIVERGENTE_PROSSEGUIU`.
  - Cancelar sem `lote_pendente` (envio inicial): mesmo caminho do descarte atual (`descartada`, apaga imagens e valores lidos, `descarte_aplicacao`, DEC-077). Audita `FORMULARIO_DIVERGENTE_CANCELOU`.
  - Cancelar com `lote_pendente`: apaga as linhas `pagina_aplicacao` com `lote_envio = lote_pendente` e seus objetos no armazenamento, restaura `aviso_anterior`, `versao_anterior_id`, `data_anterior`, `local_anterior` (o padrão do projeto não volta, Q-141), limpa os campos `*_anterior` e `lote_pendente`, insere um `descarte_pagina` por folha na `lista_eliminacoes` e uma linha por folha no `eliminacoes.log`. O motivo do `discardApplication` não é gravado (DEC-242 (7)). Audita `FORMULARIO_DIVERGENTE_CANCELOU`.
- `apps/api/src/revisao/revisao.controller.ts` — `discardApplication`: com `aviso = 'ERR-047'` delega a `resolverDivergencia(..., 'cancelar')` com a mesma gravação condicional; sem o aviso, comportamento atual. A visão da aplicação na revisão expõe `diferenca_confirmada`.
- `apps/api/src/manutencao/eliminacoes-log.ts` (novo) — `registrarEliminacao` (linha append-only só com IDs e datas no `eliminacoes.log` do disco de backup; com o disco desconectado, fila na pasta de dados copiada no backup seguinte, DEC-120) e `reaplicarEliminacoes(desde)` para o motivo `descarte_pagina`: remove a linha da folha, apaga o objeto e restaura o estado do Cancelar (DEC-242 (4)); idempotente (folha já ausente = nada a fazer).
- `apps/api/src/scripts/cli.ts` e `apps/api/src/scripts/backup.ts` — a restauração chama `reaplicarEliminacoes` antes de reabrir o banco; o backup descarrega a fila no disco.
- `apps/api/src/test-harness.ts` — a identificação simulada devolve, por folha, `{pagina, confianca, perguntas}`; sem `perguntas` explícitas na fixture, devolve as perguntas (não `nao_consta`) da página que indica (regra do IMP-012); expõe a leitura do `eliminacoes.log` e o restore para o CA-073 exemplo 4. `apps/api/src/demo/pagina.ts` segue a mesma regra na demonstração.

## Dados
Migração `packages/db/migracoes/0012_formulario_divergente.sql` (+ `.down.sql`):
- `aplicacao` (ENT, tenant com RLS já existente): `diferenca_confirmada boolean NOT NULL DEFAULT false`; `aviso_anterior varchar(10)`; `versao_anterior_id uuid`; `data_anterior date`; `local_anterior text` (**dado pessoal possível**, cifrado como `local_aplicacao`, DEC-041); `lote_pendente uuid`. O check de `aviso` passa a aceitar `ERR-047`.
- `pagina_aplicacao` (ENT-025): `perguntas_reconhecidas text[]` (só códigos de pergunta, não é dado pessoal); `confianca_identificacao numeric(3,2)`; `lote_envio uuid NOT NULL` — a migração preenche um `gen_random_uuid()` próprio em cada folha existente; as do `attachSignaturePage` recebem um novo na criação.
- `lista_eliminacoes` (ENT-019): motivo `descarte_pagina`; coluna `pagina_aplicacao_id uuid`; o check passa a exigir, para `descarte_pagina`, `aplicacao_id` e `pagina_aplicacao_id` não nulos e `respondente_id_original` nulo; índices únicos parciais `(aplicacao_id) WHERE motivo='descarte_aplicacao'` e `(pagina_aplicacao_id) WHERE motivo='descarte_pagina'` (CA-073 exemplo 3). A tabela continua imutável (trigger existente).
- `auditoria`: ações `FORMULARIO_DIVERGENTE_DETECTADO|_PROSSEGUIU|_CANCELOU`, `registro_id` = aplicação, `detalhes` só `{formulario_id, versao_id}` (RN-028).
- `eliminacoes.log` (fora do banco e do .mpbak): `{tenant_id, motivo, aplicacao_id, pagina_aplicacao_id, eliminado_em}`; sem dado pessoal.
- Acesso: `mp_app` para as operações; `mp_manutencao` só na reaplicação. A exportação não lê `diferenca_confirmada` (consulta de colunas explícitas em `regras/exportacao.ts`, sem mudança).
- As imagens das folhas são **dado de saúde/pessoal** e continuam só na pasta privada, por link assinado de 5 min (RN-029).

## Decisões
- ADR-001 (RF-017, NRF-001) Regra da RN-056 numa função pura (`regras/formulario-divergente.ts`) chamada pelo worker no fim da identificação, antes da conferência de páginas. Alternativas: decidir no controller do envio; segunda chamada de IA de conferência. Por quê: as perguntas só existem depois da identificação assíncrona; a função pura é testável em unidade e fixa a precedência ERR-047 → ERR-004 num só ponto; sem nova chamada externa (DEC-241 (1)).
- ADR-002 (RF-017) Um serviço `resolverDivergencia` compartilhado por `resolveFormMismatch` e `discardApplication`, com `UPDATE ... WHERE estado='identificacao_pendente' AND aviso='ERR-047'` como trava. Alternativas: `SELECT ... FOR UPDATE` separado em cada operação; coluna de versão otimista. Por quê: um único ponto garante que Cancelar e descarte fazem o mesmo efeito (CA-075 ex. 3 e 4) e a gravação condicional resolve as corridas dos exemplos 7 e 9 com 409 ERR-018, sem lock longo; a idempotência usa o `idempotente` existente (ENT-029, ex. 6).
- ADR-003 (RF-017) Folhas do pedido identificadas por `lote_envio` e estado anterior guardado em colunas `*_anterior` + `lote_pendente` na própria aplicação. Alternativas: tabela de histórico de pedidos; reconstruir a partir da auditoria. Por quê: é o modelo já fixado no IMP-012; um pedido pendente por vez (o aviso bloqueia novo `addApplicationPages`), então colunas bastam.
- ADR-004 (NRF-001) Saída da identificação fechada em schema com `enum` dos códigos enviados e validação dupla no cliente (`validarIdentificacao`). Alternativas: aceitar texto livre e filtrar. Por quê: DEC-241 (3); impede que valores lidos ou dado pessoal voltem na resposta e transforma código estranho em falha (CA-071 ex. 5). A entrada leva código e enunciado por DEC-241 (2), que prevalece sobre a frase "apenas a lista de códigos" da SPEC; enunciado não é dado pessoal e a página inteira já vai ao provedor (RN-033, DEC-216).
- ADR-005 (NRF-001) Auditoria e logs só com `formulario_id`, `versao_id`, ids de aplicação e folha; `perguntas_reconhecidas` nunca vai a log. Alternativas: registrar a lista de faltantes. Por quê: RN-028; a lista de faltantes não é exigida e aumenta a superfície.
- ADR-006 (NRF-001) `eliminacoes.log` implementado como arquivo append-only no disco de backup com fila local, e reaplicação do `descarte_pagina` na restauração, idempotente. Alternativas: só a tabela no banco. Por quê: DEC-120 e CA-073 ex. 4; o banco restaurado não conhece o Cancelar posterior ao backup. Sem dependência nova (fs do Node).
- ADR-007 (RF-017) Migração aditiva única `0012` com `down`. Alternativas: alterar migrações antigas. Por quê: padrão do repositório (`schema_migracoes`), reversível.

## Arquivos previstos
- packages/motor-leitura/src/index.ts
- packages/db/migracoes/0012_formulario_divergente.sql
- packages/db/migracoes/0012_formulario_divergente.down.sql
- apps/api/src/regras/formulario-divergente.ts
- apps/api/src/leitura/worker.ts
- apps/api/src/upload/upload.controller.ts
- apps/api/src/upload/divergencia.ts
- apps/api/src/revisao/revisao.controller.ts
- apps/api/src/manutencao/eliminacoes-log.ts
- apps/api/src/scripts/cli.ts
- apps/api/src/scripts/backup.ts
- apps/api/src/test-harness.ts
- apps/api/src/demo/pagina.ts

## Ameaças
- AME-001 Injeção pela imagem (texto na folha induz a IA a listar todas as perguntas ou devolver texto livre). Mitigação: schema fechado com `enum` dos códigos enviados e validação no cliente (falha, não reconhecimento); risco residual de o aviso não aparecer aceito pela DEC-242 (2), com revisão humana.
- AME-002 Exposição de dado de saúde em auditoria, log ou resposta da IA. Mitigação: `detalhes` só `{formulario_id, versao_id}`; logs com ids; saída da identificação só códigos (ADR-004, ADR-005); `local_anterior` cifrado como `local_aplicacao`.
- AME-003 Autorização entre tenants em `resolveFormMismatch`. Mitigação: mesma pilha das demais rotas (sessão, CSRF, papel, RLS por `tenant_id`); aplicação de outro tenant → 404.
- AME-004 Corrida Prosseguir × Cancelar × `discardApplication` × `addApplicationPages`. Mitigação: gravação condicional ao estado e ao aviso em todas (ADR-002); perdedor recebe 409 ERR-018; `Idempotency-Key` evita dupla gravação.
- AME-005 Cancelar parcial apagando folhas erradas. Mitigação: remoção restrita a `lote_envio = lote_pendente` da mesma aplicação e tenant, na mesma transação; índice único parcial impede `descarte_pagina` duplicado.
- AME-006 Backup antigo ressuscita folhas canceladas. Mitigação: `eliminacoes.log` fora do .mpbak e reaplicação obrigatória antes de reabrir o banco (ADR-006).
- AME-007 Abuso de custo de IA. Mitigação: Prosseguir não chama IA; envio com número de folhas errado não chama IA (DEC-242 (5)); reserva de custo da DEC-051 inclui enunciados.

## Plano
1. Migração `0012` (campos de `aplicacao`, `pagina_aplicacao`, `lista_eliminacoes`, check de `aviso`, preenchimento de `lote_envio`). Testes: integração (migração sobe e desce; folhas antigas com `lote_envio` próprio; check e únicas parciais).
2. Motor de leitura: `perguntas` no schema, validação e `maxTokens`/estimativa (DEC-241). Testes: unidade (código fora da lista, duplicado, fora do schema → falha) e segurança (saída não aceita campos extras). Chamada externa: timeout já configurado no cliente, 3 tentativas (DEC-129, identificação é repetível sem efeito duplo), estado final `erro_leitura` ERR-041.
3. Fixture da identificação simulada (harness e demo) devolvendo as perguntas da página. Testes: rodar a regressão existente (CA-013, CA-052, CA-053, CA-055, CA-057, CA-058, CA-061, ERR-045) para confirmar que segue verde.
4. Função pura `formulario-divergente.ts`. Testes: unidade (união das folhas, `nao_consta` ignoradas, páginas sem perguntas, sem versão, QR legível, `diferenca_confirmada`, número de folhas ≠ total).
5. Worker: gravar perguntas e confiança por folha; aplicar a RN-056 antes do ERR-004; auditoria `DETECTADO`. Testes: integração (CA-071, CA-074 ex. 2 e 3) e segurança (detalhes da auditoria só com os dois ids).
6. Upload: `lote_envio`, campos `*_anterior` e `lote_pendente` no `addApplicationPages`, ERR-004 direto com folhas ≠ total, recusas ERR-018 de `identifyApplication` e `addApplicationPages`. Testes: integração (CA-074 ex. 1, 4, 5, 6; CA-075 ex. 1 e 2).
7. `divergencia.ts` + rota `resolveFormMismatch` + `discardApplication` delegando. Testes: integração (CA-072, CA-073 ex. 1 a 3, CA-075 ex. 3 a 6 e 8), contrato (corpo e respostas contra `openapi.yaml`), concorrência (CA-075 ex. 7 e 9).
8. Marca `diferenca_confirmada` na revisão e ausência na exportação. Testes: integração (CA-072 ex. 4).
9. `eliminacoes-log.ts`, fila no backup e reaplicação na restauração. Testes: integração (CA-073 ex. 4: backup com aviso pendente, Cancelar, restore, reaplicação → estado do Cancelar; reaplicação repetida não muda nada). Escrita no disco: sem retentativa síncrona; falha vai à fila local, copiada no backup seguinte (DEC-120).

Riscos a apontar (não decididos aqui):
- A SPEC (NRF-001/NCA-001) diz que a identificação recebe "apenas a lista de códigos"; a DEC-241 (2) manda enviar também os enunciados. O design segue a DEC-241; o texto da SPEC deve ser ajustado pela CHG que levar o NRF-001 à REQ.
- O `eliminacoes.log` da DEC-120 não existe hoje no código para os motivos antigos (`eliminacao`, `anonimizacao_reabertura`, `descarte_aplicacao`); esta tarefa o cria para o `descarte_pagina` (escopo do IMP-012) e deixa a extensão aos demais motivos como pendência a registrar, sem decidi-la aqui.
- Escopo grande para o teto do piloto; os passos 1–5 entregam valor isolado se for preciso dividir.
