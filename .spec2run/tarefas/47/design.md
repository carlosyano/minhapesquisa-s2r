# DESIGN: Importação de formulário com conferência do usuário

## Componentes
- `docs/spec/REQ.md`, `docs/architecture/PLANO.md`, `contracts/openapi.yaml`, `registros/controle_mudancas.csv`: a mudança é normativa (AGENTS.md §5). Antes do código entram o CHG, o texto novo da FL-004, da ENT-031, do RF-011 e da RN-053, os CAs novos, as DEC deste design e os operationIds novos. O código só começa depois disso.
- `apps/api/src/leitura/importacao.ts` (`WorkerImportacao`): `concluirSeCompleta` deixa de criar o formulário. Com ao menos uma pergunta aproveitada, guarda a versão montada (`montarVersao` ou `montarVersaoAntiga`, já com os 5 campos da RN-050, os códigos, as páginas e os avisos) em `importacao_formulario.estrutura` e passa a `aguardando_conferencia`. Sem pergunta aproveitada, segue para `falhou` (ERR-044) como hoje. Os arquivos ficam guardados até a confirmação ou o descarte. Ganha também `descartarConferenciasOrfas()`, chamado a cada `processar` do `WorkerLeitura` (NRF-006).
- `apps/api/src/regras/conferencia.ts` (novo, funções puras, sem banco): `alterarPergunta`, `removerPergunta`, `redistribuir` e `validarConfirmacao`. Aplicam a NRN-002 e a NRN-003 sobre a lista de `PerguntaEntrada`. Reaproveitam `normalizarConteudo` (RN-047), `reaplicarCampos`/`CAMPOS_RN050` (RN-050, DEC-145) e a `Medida` da DEC-143. `redistribuir` é o passo 4 de `montarVersao`, extraído de `regras/importacao.ts` para as duas funções usarem o mesmo código.
- `apps/api/src/regras/importacao.ts`: a extração do passo 4 para `redistribuir`, sem mudar o comportamento de `montarVersao`.
- `apps/api/src/formularios/importacao.controller.ts`: cinco handlers novos, com as mesmas defesas dos atuais (`exigirSessao`, `exigirCsrf` nas mutações, `projetoNoEscopo`, `idempotente`):
  - `getFormImportReview`: `GET /form-imports/{importId}/review`
  - `updateFormImportQuestion`: `PATCH /form-imports/{importId}/review/questions/{codigo}`
  - `removeFormImportQuestion`: `DELETE /form-imports/{importId}/review/questions/{codigo}`
  - `confirmFormImport`: `POST /form-imports/{importId}/confirm`
  - `cancelFormImport`: `POST /form-imports/{importId}/cancel`

  `importForm` passa a gravar `sessao_id`. `corpo()` passa a expor os estados novos.
- `apps/api/src/formularios/conferencia.ts` (novo): `confirmarImportacao(tx, ...)` e `descartarImportacao(tx, ..., motivo)`. São compartilhados pelo controller, pelo logout e pelo worker. `confirmarImportacao` faz exatamente o que a transação final de hoje faz: `reaplicarCampos` → `normalizarConteudo` → `criarFormularioRascunho` → `gravarConteudo` → marca de papel antigo → auditoria `IMPORTACAO_FORMULARIO`.
- `apps/api/src/auth/auth.controller.ts` (`logout`): na mesma transação que revoga a sessão, descarta as importações em `aguardando_conferencia` daquela sessão. Os arquivos são apagados depois do commit.
- `apps/api/src/manutencao/limpeza-importacao.ts`: `cancelada` entra na lista fechada de estados finais (RN-053 (3), alterada pelo CHG). Assim, arquivo que sobrar de um descarte é apagado pelo job diário.
- `packages/db/migracoes/0012_conferencia_importacao.sql` (e `.down.sql`): os estados e as colunas novas.
- `apps/api/src/demo/pagina.ts`: a tela de conferência da demonstração (TL-015). Ela lista as perguntas e os avisos, tem os campos editáveis, os botões Remover, Confirmar importação e Cancelar, e os estados carregando, erro, sem permissão e importação finalizada. O resultado aparece como OK ou Not OK com a mensagem do catálogo. `apps/web` ainda não existe.
- `apps/api/src/test-harness.ts`: ganchos para os testes forçarem a falha na criação (NCA-010) e o fim da sessão (NCA-014).

## Dados
- `importacao_formulario` (ENT-031), colunas novas:
  - `estrutura jsonb NULL`: a lista de `PerguntaEntrada` montada (página, código, enunciado, tipo, obrigatoriedade, opções, linhas, faixa, sensibilidade, marcações). Não é dado pessoal, porque o arquivo é um modelo em branco ou fictício (DEC-133). Mesmo assim, é tratada como conteúdo lido, que não pode ir para log, métrica, auditoria nem mensagem de erro (RN-028). Fica preenchida só em `aguardando_conferencia`, o que um CHECK garante.
  - `revisao_conferencia integer NOT NULL DEFAULT 0`: sobe a cada alteração ou remoção. Vira o ETag da conferência.
  - `sessao_id uuid NULL`: a sessão que criou a importação (FK composta para `sessao`). Serve ao descarte da NRF-006.
- O CHECK `ck_importacao_estado` ganha `aguardando_conferencia` e `cancelada`. `ck_importacao_fim` passa a valer para `concluida`, `falhou` e `cancelada`. O CHECK novo `ck_importacao_estrutura` exige `(estado = 'aguardando_conferencia') = (estrutura IS NOT NULL)`. O CHECK `ck_importacao_formulario` não muda: `cancelada` nunca tem formulário.
- `avisos` (coluna que já existe) passa a ser gravada ao entrar em `aguardando_conferencia`, para a conferência mostrar a página e a posição de cada aviso. Ela não é editável.
- `tarefa_importacao`: as tarefas são apagadas ao entrar em `aguardando_conferencia`, porque o resultado por página já está consolidado em `estrutura`. Assim não sobra uma segunda cópia.
- Quem acessa: o papel `mp_app`, com a RLS por tenant que já existe. O worker acessa por `mp_manutencao` só para achar as conferências órfãs (id, tenant e sessão, sem ler `estrutura`). As permissões da tabela não mudam.
- `chave_idempotencia.resposta` guarda só `{ id, estado, revisao_conferencia, formulario_id, versao_id }`, nunca a estrutura (NRF-008).

## Decisões
- ADR-001 (NRF-008) A estrutura lida fica em uma coluna `jsonb` de `importacao_formulario`, zerada na mesma transação que leva a um estado final, com um CHECK que impede estrutura fora de `aguardando_conferencia`. Alternativas: uma tabela `conferencia_importacao` com uma linha por pergunta; manter os resultados em `tarefa_importacao`. Por quê: é uma linha só, travada por `FOR UPDATE`, que não deixa resto. O CHECK torna a retenção da NRF-008 uma regra do banco, e não só do código.
- ADR-002 (NRF-007, NRF-008) Endpoints novos sob `/form-imports/{importId}/...`. A pergunta é identificada pelo `codigo`, que é único na estrutura e não pode ser alterado na conferência. Toda mutação exige CSRF e `Idempotency-Key`, e as respostas das mutações não trazem conteúdo: a tela relê pelo GET. Alternativas: um único `PUT` da estrutura inteira; identificar pela posição. Por quê: a mudança é pequena e auditável, a posição muda quando se remove uma pergunta, e a resposta sem conteúdo evita uma cópia permanente da estrutura em `chave_idempotencia`.
- ADR-003 (NRF-004, NRF-007) Concorrência: cada mutação trava a linha da importação com `SELECT ... FOR UPDATE` e confere `estado = 'aguardando_conferencia'` dentro da transação. Alterar, remover e confirmar exigem `If-Match` com `revisao_conferencia`; se divergir, devolvem 412 ERR-017. Alternativas: só o lock da linha; um lock otimista sem lock de linha. Por quê: o lock serializa confirmar, cancelar e alterar, e só um deles chega a um estado final (NCA-012). O `If-Match` garante que a confirmação grava exatamente a estrutura que o usuário viu, sem uma versão 1 meio alterada. Esse é o padrão da DEC-112.
- ADR-004 (NRF-004, NRF-007) Recusa por estado: importação em estado final ou ainda em leitura → 409 ERR-018 (`InvalidState`), com o estado atual no corpo. Importação inexistente, de outro tenant ou fora do escopo do projeto → 404, como em `getFormImport`. Sem sessão → 401. Alternativas: um ERR novo para a conferência. Por quê: o catálogo já tem o código de estado inválido, e um 404 para outro projeto não revela que o recurso existe.
- ADR-005 (NRF-004) Falha na confirmação: a criação roda numa transação só (a de hoje). Se falhar, há rollback e a importação continua em `aguardando_conferencia` com a mesma `revisao_conferencia`. Erro de validação → 400 ERR-001, com `campos` contendo os códigos das perguntas. Falha inesperada na gravação → 500 com ERR-044 e nada gravado. A chave de idempotência só é registrada em caso de sucesso, para permitir uma nova tentativa com a mesma chave. Alternativas: levar a importação a `falhou`. Por quê: a NRF-004 pede que a nova tentativa seja possível. O CHG precisa deixar explícito na FL-004 que ERR-044 na confirmação não leva a `falhou` (risco R2).
- ADR-006 (NRF-003) Alterações validadas no servidor por funções puras em `regras/conferencia.ts`, reaproveitando `normalizarConteudo` (RN-047, sem correção silenciosa: o desvio é recusado com ERR-001), `CAMPOS_RN050` (nos 5 campos só o enunciado pode mudar; remover, mudar o tipo ou mudar a obrigatoriedade → ERR-001) e a `Medida` da DEC-143 (pergunta mais alta que a área útil → ERR-001). Depois de cada alteração ou remoção aceita, `redistribuir` recalcula as páginas, salvo no papel antigo, que mantém a página do original (DEC-181). Os códigos não mudam. As opções novas recebem código pela transformação T. Alternativas: validar só na confirmação; validar só no navegador. Por quê: a NCA-008 e a NERR-004 pedem a recusa no momento da alteração, e a página mostrada precisa continuar verdadeira depois da edição.
- ADR-007 (NRF-006, NRF-008) Fim da sessão: no logout, o descarte acontece na transação da revogação. Na expiração por inatividade ou pelo limite absoluto (RN-048), `descartarConferenciasOrfas()` roda a cada `processar` do worker e descarta as importações em `aguardando_conferencia` cuja `sessao_id` está revogada ou vencida (`ultima_atividade_em + SESSAO_INATIVIDADE` ou `expira_absoluta_em` ≤ agora). O prazo máximo verificável entre a expiração e o descarte é um ciclo do worker. Se a leitura terminar com a sessão já encerrada, a importação vai direto a `cancelada`. Alternativas: um job diário; ligar a importação ao usuário, e não à sessão. Por quê: reaproveita o relógio e o ciclo que já existem (DEC-124), sem processo novo. Um job diário deixaria a estrutura guardada por até 24 h.
- ADR-008 (NRF-005, NRF-008) Descarte: numa transação, `estado = 'cancelada'`, `estrutura = NULL`, `chave_storage = NULL`, `concluida_em = agora` e auditoria `CANCELAR_IMPORTACAO` (motivo: `usuario`, `logout` ou `expiracao`, só ids e contagens). Depois do commit, os arquivos são apagados com `Promise.allSettled`, sem retentativa no caminho da requisição. Arquivo que sobrar é apagado pelo job diário, porque `cancelada` entra na lista fechada da RN-053. Alternativas: apagar os arquivos antes do commit. Por quê: apagar é repetível e sem efeito duplo. Se apagasse antes e o commit falhasse, a importação ficaria em conferência sem os arquivos.
- ADR-009 (NRF-008) Logs e auditoria só com `importacao_id`, `tenant_id`, contagens e o nome da classe do erro. As mensagens ERR-001 levam só os códigos das perguntas e os nomes dos campos, nunca o enunciado nem as opções. A estrutura não passa por outbox nem por fila. Alternativas: nenhuma aceitável (RN-028). Por quê: a RN-028 exige.
- ADR-010 (NRF-002) A tela de conferência é feita na página de demonstração (`demo/pagina.ts`), e o texto lido é inserido com `textContent`. Alternativas: criar `apps/web` agora. Por quê: `apps/web` não existe, e a TL-015 de hoje está na demonstração.
- ADR-011 (NRF-001) A estrutura guardada é a versão já montada (passos 1 a 4 da RN-049), e não a saída bruta do extrator. Alternativas: guardar a saída bruta e montar na confirmação. Por quê: a conferência precisa mostrar o código, a página e os 5 campos exatamente como serão gravados. Sem dependência nova.

## Arquivos previstos
- docs/spec/REQ.md
- docs/architecture/PLANO.md
- contracts/openapi.yaml
- contracts/oasdiff-erros-aceitos.txt
- registros/controle_mudancas.csv
- packages/db/migracoes/0012_conferencia_importacao.sql
- packages/db/migracoes/0012_conferencia_importacao.down.sql
- apps/api/src/regras/conferencia.ts
- apps/api/src/regras/importacao.ts
- apps/api/src/formularios/conferencia.ts
- apps/api/src/formularios/importacao.controller.ts
- apps/api/src/leitura/importacao.ts
- apps/api/src/leitura/worker.ts
- apps/api/src/auth/auth.controller.ts
- apps/api/src/manutencao/limpeza-importacao.ts
- apps/api/src/demo/pagina.ts
- apps/api/src/test-harness.ts

## Ameaças
- AME-001 Acesso à conferência de outro tenant ou projeto (IDOR) pelo `importId`. Mitigação: a RLS com FORCE já existente, `projetoNoEscopo` em todo handler, e 404 sem distinguir entre inexistente e alheio (ADR-004).
- AME-002 CSRF numa mutação que confirma ou cancela em nome do usuário. Mitigação: `exigirCsrf` em PATCH, DELETE e POST, e cookie de sessão como em `importForm`.
- AME-003 Corrida entre confirmar, cancelar e alterar, que poderia criar dois formulários ou gravar uma estrutura meio alterada. Mitigação: `FOR UPDATE` e conferência do estado na transação, `If-Match` com `revisao_conferencia` e `Idempotency-Key` com o hash do corpo (ERR-019) (ADR-003).
- AME-004 Exposição do conteúdo lido em log, auditoria, mensagem de erro, `chave_idempotencia` ou backup. Mitigação: ADR-009 e ADR-002 (resposta sem conteúdo), mais o CHECK `ck_importacao_estrutura`, que zera a estrutura em todo estado final. O que sobra é que o backup diário pode conter a estrutura de uma conferência aberta na hora do backup, ainda que seja um modelo sem dado pessoal (DEC-133). Esse risco está apontado em R4.
- AME-005 Injeção: SQL pelo código da pergunta ou pelo corpo, e XSS pelo enunciado na tela. Mitigação: SQL só com parâmetros (`sql` template), `codigo` validado contra a estrutura, corpo validado pelo schema `additionalProperties: false`, e `textContent` na tela.
- AME-006 Abuso de recurso: um corpo enorme ou muitas opções, que deixariam a estrutura e a medida da altura caras. Mitigação: os limites que já existem (enunciado de 2000 caracteres, rótulo de 200), um `maxItems` para opções e linhas no contrato, o limite de corpo do Fastify e o 429 já existente.
- AME-007 Resto de estrutura ou de arquivo depois do descarte. Mitigação: a estrutura é zerada na transação, e o job diário (RN-053) apaga arquivos de `cancelada`.
- AME-008 Sessão expirada que continua alterando a conferência. Mitigação: `exigirSessao` em todo handler e o descarte da ADR-007.

## Riscos (dúvidas de negócio para o responsável, não decididas aqui)
- R1 Quem pode conferir: a SPEC diz "do projeto da operação". Este design aceita qualquer usuário com o projeto no escopo, mas o descarte segue a sessão de quem iniciou a importação. Se só o autor puder conferir, basta acrescentar `criada_por = usuário`. Isso precisa ser confirmado ao aprovar o CHG.
- R2 ERR-044 na confirmação mantém `aguardando_conferencia`, ao contrário do ERR-044 da leitura, que leva a `falhou`. O texto da FL-004 precisa distinguir os dois casos.
- R3 Uma leitura longa pode terminar depois do fim da sessão que a iniciou. Nesse caso a importação vai direto a `cancelada` (ADR-007), e o usuário perde o custo da leitura. A regra de descarte ao fim da sessão (NRF-006, IA_INFERIDO) precisa da confirmação do responsável.
- R4 Backup diário que pega uma conferência aberta (AME-004).

## Plano
1. CHG em `registros/controle_mudancas.csv`. REQ: FL-004 e ENT-031 com `aguardando_conferencia` e `cancelada`, RF-011, RN-053 com `cancelada`, os CAs da SPEC e as Q-xxx de R1 e R3. PLANO: as DEC das ADR-001 a ADR-011, a ameaça e o incremento. OpenAPI: os 5 operationIds, os schemas `FormImportReview`, `FormImportQuestionPatch` e `FormImportConfirmResult`, o enum de `FormImport.estado` e a entrada no `oasdiff-erros-aceitos.txt`. Em seguida, `gerar_registros.py`. Testes: contrato (Schemathesis e validação da forma das respostas) e os validadores do repositório.
2. Migração `0012` (estados, `estrutura`, `revisao_conferencia`, `sessao_id`, CHECKs) e o `down`. Testes: integração com Testcontainers, que confere que o CHECK recusa estrutura fora de `aguardando_conferencia` e que a RLS isola tenants.
3. `regras/conferencia.ts` e a extração de `redistribuir` de `montarVersao`. Testes: unidade e propriedades com fast-check (os 5 campos da RN-050 ficam intactos depois de qualquer sequência de alterações; o tipo recusado não muda a estrutura; o NRN-003). Esse é o alvo da mutação do Stryker.
4. Worker: `concluirSeCompleta` passa a guardar a estrutura e ir a `aguardando_conferencia` (ou a `falhou` sem perguntas), sem criar formulário. Testes: integração (NCA-001, NCA-002, e o papel antigo mantendo as páginas do original).
5. `formularios/conferencia.ts` e os handlers de GET, PATCH e DELETE. Testes: integração (NCA-003, NCA-005 a NCA-008, NERR-004) e segurança (NCA-015, NERR-006: sem sessão, sem CSRF, outro tenant, estado final).
6. Handlers de confirmar e cancelar, com idempotência, `If-Match` e lock. A criação reaproveita a transação de hoje e não tem chamada externa. A remoção dos arquivos, depois do commit, não tem retentativa, e o que falhar fica para o job diário. Testes: integração (NCA-009 a NCA-011, NCA-013, NERR-001 a NERR-003, NERR-005), concorrência (NCA-012: confirmar e cancelar em paralelo, e alterar durante a confirmação) e segurança (ERR-019).
7. Descarte ao fim da sessão: hook no `logout` e `descartarConferenciasOrfas()` no `processar`, com o prazo de um ciclo. Testes: integração (NCA-014 com logout e com expiração pelo relógio de teste) e concorrência (confirmação contra o descarte do worker).
8. Limpeza diária com `cancelada` e as verificações de privacidade. Testes: integração (NCA-016: arquivos apagados, estrutura nula, `chave_idempotencia` sem conteúdo) e segurança (o log e a auditoria capturados não contêm texto sintético das perguntas).
9. Tela de conferência na demonstração. Testes: E2E com Playwright e axe, que cobrem a acessibilidade, os estados carregando, erro, sem permissão e finalizada, e a confirmação OK ou Not OK.
