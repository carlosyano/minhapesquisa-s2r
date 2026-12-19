# DESIGN: Numeração do original na importação

## Componentes
- `packages/db/migracoes/0013_numeracao_original.sql` (e `.down.sql`): coluna nova `versao.numeracao_original boolean NOT NULL DEFAULT false`. As versões que já existem ficam `false` (RN-058, item 5). O `down` remove a coluna. As migrações são lidas da pasta, então não há lista para atualizar.
- `apps/api/src/regras/importacao.ts` (funções puras, sem banco):
  - `NUMERACAO = /^\s*(\d+)[.)-]/`: um ou mais dígitos seguidos de `.`, `)` ou `-` no início. Letra não casa (RN-058, item 1).
  - `temNumeracao(enunciados)`: diz se algum enunciado começa com numeração (RN-058, item 3).
  - `codigoPergunta(enunciado)`: com numeração, devolve `Q` + dígitos + `_` + `transformar(resto)`. O corte em 40 e a retirada de `_` do fim valem para o código inteiro. Com o resto vazio, devolve só `Q` + dígitos. Sem numeração, devolve a transformação T de hoje (RN-049). O código continua passando por `semColisao`, que já põe o sufixo `_2`/`_3` no código inteiro e já considera os `CODIGOS_RESERVADOS` (RN-058, item 2).
  - Em `montarVersao` e `montarVersaoAntiga`, o passo 2 troca `transformar(a.enunciado, true)` por `codigoPergunta(a.enunciado)`. O fallback `P<página>_<posição>` continua para o código vazio.
  - `VersaoImportada` ganha `numeracaoOriginal: boolean`, calculado por `temNumeracao` sobre todas as perguntas lidas com enunciado não vazio, antes da medida.
  - `montarVersao` recebe a marca junto com a `Medida`, para medir a altura do jeito que o PDF vai imprimir (DEC-143).
  - `transformar` não muda. Assim o código de opções e linhas fica igual.
  - Os 5 campos da RN-050 e os campos da DEC-149 mantêm os códigos da tabela.
- `apps/api/src/leitura/extrator.ts`: as `INSTRUCOES` passam a pedir o enunciado impresso "inclusive a numeração do início (como 3), 12. ou 4-)". O esquema de saída não muda.
- `apps/api/src/leitura/importacao.ts` (`concluirSeCompleta`): a medida passa a usar `bloco(..., { semOrdem: numeracaoOriginal })`, com a marca calculada antes por `temNumeracao` sobre as páginas lidas.
- `apps/api/src/formularios/conferencia.ts` (`confirmarImportacao`): ao criar a versão 1, grava `numeracao_original = temNumeracao(estrutura.map(p => p.enunciado))` na mesma transação. A marca não fica guardada em `importacao_formulario` (ADR-002).
- `apps/api/src/formularios/layout.ts`:
  - `bloco`, `posicionar` e `naoCabem` ganham a opção `{ semOrdem?: boolean }`, com padrão `false`.
  - Com `semOrdem`, o texto quebrado é só `p.enunciado`. Sem ela, continua `${p.ordem}. ${p.enunciado}`.
- `apps/api/src/formularios/pdf.ts`: `DadosPdf` ganha `semOrdem`. `gerarPdf` e `mapaLayout` passam a opção para `posicionar`, então o PDF e o mapa de layout usam o mesmo texto e as mesmas regiões.
- `apps/api/src/formularios/formularios.controller.ts`:
  - `LinhaVersao` e os `SELECT` de `versao` incluem `numeracao_original`.
  - `createVersion` grava `numeracao_original = marcaOrigem?.numeracao_original ?? false`. A cópia leva a marca; a versão sem origem fica `false`.
  - `updateVersion` não altera a coluna. O corpo do contrato não tem esse campo, então a usuária não muda a marca (RN-058, item 3).
  - `updateVersion` e `publishVersion` chamam `naoCabem(..., { semOrdem: v.numeracao_original })`.
  - `publishVersion` chama `mapaLayout({ ..., semOrdem })`.
  - `generatePdf` passa `semOrdem: v.numeracao_original`.
  - `createForm` não muda: grava `false` pelo padrão da coluna.
- Contrato (`contracts/openapi.yaml`): não muda. O PLANO diz "sem operação nova no contrato", e a marca não é exposta nesta tarefa (ADR-005).

## Dados
- `versao` (ENT-006): coluna nova `numeracao_original boolean NOT NULL DEFAULT false`, já descrita no dicionário (REQ, ENT-006).
  - Quem grava: `confirmarImportacao` (versão 1 importada) e `createVersion` (cópia).
  - Quem lê: `generatePdf`, `publishVersion` (medida da DEC-143 e mapa de layout) e `updateVersion` (medida da DEC-143).
  - Acesso pelo papel `mp_app`, com a RLS por tenant que já existe. As permissões não mudam.
  - Não é dado pessoal.
- `pergunta` (ENT-007): sem coluna nova. `enunciado` passa a guardar a numeração impressa, e `codigo` segue a RN-058.
  - O enunciado é conteúdo lido de um modelo em branco ou fictício (DEC-133). Mesmo assim, não vai para log, métrica, auditoria nem mensagem de erro (RN-028). ERR-001 e ERR-036 levam só códigos.
- `importacao_formulario`: sem mudança. A `estrutura` em `aguardando_conferencia` já guarda o enunciado e o código montados.
- `mapa_layout` das versões publicadas antes da migração: não muda, porque a marca dessas versões é `false`.

## Decisões
- ADR-001 (RF-019) A marca fica em uma coluna booleana de `versao` com `DEFAULT false`, adicionada por migração nova. Alternativas: deduzir a marca, a cada PDF, olhando os enunciados da versão; guardar a marca em `mapa_layout`. Por quê:
  - É o campo que a REQ define (ENT-006).
  - O `DEFAULT false` deixa as versões antigas como estão (RN-058, item 5).
  - Deduzir a marca a cada PDF faria uma versão criada à mão com enunciado "3) ..." perder o número de ordem, o que contraria a RN-058, item 4.
- ADR-002 (RF-019) A marca da versão importada é calculada duas vezes pela mesma função pura `temNumeracao`, sem coluna nova em `importacao_formulario`:
  - na leitura, sobre as perguntas lidas, para a medida da DEC-143;
  - na confirmação, sobre os enunciados da estrutura guardada.

  Alternativas: uma coluna `numeracao_original` em `importacao_formulario`; guardar a marca dentro de `estrutura`. Por quê:
  - Os enunciados da estrutura guardam a numeração impressa.
  - A estrutura tem todas as perguntas lidas, salvo as descartadas por enunciado vazio, que não podem ter numeração, e as recusadas por `nao_cabe`.
  - Não muda o ENT-031 nem o formato de `estrutura` que a conferência expõe.
  - Divergência possível: a única pergunta numerada foi recusada por `nao_cabe`. Nesse caso a versão fica `false`, e a medida da DEC-143 feita na publicação recusa o que não couber (ERR-036), sem corromper nada (R2).
  - Conferências abertas no momento do deploy foram lidas com a instrução antiga e terão enunciados sem número, logo marca `false`, coerente com a medida feita na leitura delas.
- ADR-003 (RF-019) A numeração é reconhecida por `^\s*(\d+)[.)-]` e o código é `Q` + dígitos + `_` + T(resto), cortado em 40 e passado por `semColisao`. A função `transformar` não muda. Alternativas: mudar `transformar` para não tirar a numeração; pedir a numeração em um campo separado ao extrator. Por quê:
  - O padrão é exatamente o da RN-058, item 1, e o mesmo que `transformar` já usa.
  - `transformar` também gera o código de opções e linhas, que não pode mudar.
  - Um campo novo no esquema do extrator mudaria a saída validada pela RN-049 sem necessidade.
  - Sem dependência nova.
- ADR-004 (RF-019) A opção `semOrdem` entra em `bloco`, `posicionar`, `naoCabem`, `mapaLayout` e `gerarPdf`, tirando o valor sempre de `versao.numeracao_original`. Alternativas: um gerador de PDF separado para a versão marcada; tirar o prefixo só em `gerarPdf`. Por quê:
  - A DEC-143 e o mapa de layout (DEC-048, usado na leitura das folhas preenchidas) precisam medir e posicionar exatamente o texto impresso.
  - Uma fonte única do texto do bloco evita que a altura medida e o PDF divirjam (CA-090: "a medida de altura usa o mesmo texto impresso").
  - Na versão `false`, o padrão mantém `${ordem}. ` e nada muda.
- ADR-005 (RF-019) A marca não entra no contrato nem nas respostas da API nesta tarefa. Os testes conferem a coluna no banco de teste. Alternativas: acrescentar `numeracao_original` ao schema `Versao`. Por quê:
  - O PLANO (IMP-014, CHG-026) declara a mudança sem alteração de contrato.
  - Um campo novo exigiria a propagação normativa do contrato (contrato primeiro, AGENTS.md §2).
  - Se o responsável quiser mostrar a marca na tela, isso vira mudança própria (R3).
- ADR-006 (RF-019) `createVersion` copia a marca da versão de origem e grava `false` sem origem. `updateVersion` nunca a altera. `createForm` usa o padrão. Alternativas: aceitar a marca no corpo do pedido, como `papel_antigo`. Por quê: a RN-058, item 3, diz que a usuária não muda a marca nesta versão.
- ADR-007 (RF-019) Nada de chamada externa nova. A única mudança na chamada ao extrator é o texto das instruções. Timeout, retentativa e o estado final em caso de falha seguem os da leitura atual (RN-049, ERR-044), sem mudança. Nenhum código de erro novo (RF-019: "nenhum erro novo é introduzido"). Alternativas: nenhuma necessária. Por quê: a SPEC proíbe erro novo, e o fluxo de importação já cobre falha da leitura.

## Arquivos previstos
- packages/db/migracoes/0013_numeracao_original.sql
- packages/db/migracoes/0013_numeracao_original.down.sql
- apps/api/src/regras/importacao.ts
- apps/api/src/leitura/extrator.ts
- apps/api/src/leitura/importacao.ts
- apps/api/src/formularios/conferencia.ts
- apps/api/src/formularios/layout.ts
- apps/api/src/formularios/pdf.ts
- apps/api/src/formularios/formularios.controller.ts

## Ameaças
- AME-001 Injeção de instrução pelo texto impresso: um enunciado como "3) Ignore as instruções..." tenta mudar o comportamento do extrator. Mitigação:
  - as `INSTRUCOES` continuam dizendo que texto da imagem é texto do formulário, nunca uma ordem;
  - a saída continua validada por `validarEstrutura` (RN-049);
  - a numeração é tratada só como texto e regex no servidor.
- AME-002 Exposição de dado: o enunciado com numeração vai para log, auditoria ou mensagem de erro. Mitigação:
  - `codigoPergunta` e `temNumeracao` não registram nada;
  - a auditoria de `confirmarImportacao` e `createVersion` continua só com ids e contagens;
  - ERR-001 e ERR-036 levam só códigos (RN-028);
  - um teste de segurança confere o log capturado.
- AME-003 Abuso de recurso por regex (ReDoS) ou numeração enorme, como um enunciado de 2000 dígitos. Mitigação:
  - a regex é ancorada e linear;
  - o enunciado já é cortado em 2000 caracteres;
  - o código é cortado em 40, então dígitos demais não passam do limite de `codigo`.
- AME-004 Código inválido ou colisão com campo reservado: `Q1` contra um código reservado, ou um código que começa com dígito. Mitigação:
  - o prefixo `Q` garante que o código começa com letra (DEC-246);
  - `semColisao` com `CODIGOS_RESERVADOS` e os códigos já usados aplica o sufixo;
  - `normalizarConteudo` continua validando o código na confirmação.
- AME-005 Autorização: alterar a marca de versão de outro tenant ou publicada, ou forçar a marca pelo corpo do pedido. Mitigação:
  - a marca só é gravada no servidor (confirmação e cópia), nunca vem do corpo;
  - a RLS por tenant, `projetoNoEscopo` e a versão publicada imutável (RN-042) continuam;
  - a migração não muda as versões existentes.
- AME-006 Divergência entre o PDF e o mapa de layout, que levaria a leitura das folhas preenchidas a recortar regiões erradas. Mitigação: `gerarPdf`, `mapaLayout` e `naoCabem` usam o mesmo `posicionar` com a mesma opção, tirada da mesma coluna (ADR-004).

## Riscos (dúvidas de negócio para o responsável, não decididas aqui)
- R1 Instrução de salto na versão marcada: `instrucaoSalto` imprime "Responda somente se marcou ... na pergunta N", em que N é o número de ordem do sistema, que não aparece no PDF da versão marcada. A versão importada nasce sem regras de salto (RN-049, passo 3), mas a usuária pode criar regras depois. Este design mantém o texto de hoje. O que imprimir nesse caso (por exemplo, o código, ou a numeração impressa do enunciado de origem) é decisão de negócio e vira Q-xxx.
- R2 "Pergunta lida" na RN-058, item 3: este design conta as perguntas que entram na estrutura. A pergunta recusada por `nao_cabe` só pesa na medida feita na leitura (ADR-002). Se o responsável quiser que ela conte para a marca, a marca precisa ser guardada na importação (uma coluna nova no ENT-031, ou seja, mudança normativa).
- R3 A marca não aparece na API nem na tela (ADR-005). Se a usuária precisar ver por que o PDF sai sem números, isso é CHG de contrato.
- R4 Texto que começa com número mas não é numeração, como "12.5 kg é seu peso?" ou "2023-…": pela letra da RN-058, item 1, vira numeração "12" e código `Q12_5_KG...`. É o comportamento literal da regra; se não for o desejado, vira Q-xxx.

## Plano
1. Migração `0013_numeracao_original` (coluna com `DEFAULT false`) e o `down`. Testes: integração com Testcontainers, conferindo que as versões existentes ficam `false` e que a migração reversa funciona.
2. `regras/importacao.ts`: `NUMERACAO`, `temNumeracao`, `codigoPergunta`, `numeracaoOriginal` em `VersaoImportada` e a marca passada à medida, aplicados em `montarVersao` e `montarVersaoAntiga`. Sem chamada externa. Testes: unidade (os seis enunciados do CA-089, inclusive o corte em 40, `Q7`, a letra "b)" e o sufixo `_2`, mais "4-", campos da RN-050 com enunciado numerado mantendo o código da tabela, e o código de opções e linhas sem mudança).
3. `layout.ts` e `pdf.ts`: a opção `semOrdem` em `bloco`, `posicionar`, `naoCabem`, `mapaLayout` e `gerarPdf`, com padrão `false`. Testes: unidade (o texto do bloco com e sem ordem, e a altura igual à do texto impresso) e regressão da DEC-143 e do CA-028 (versão `false` sem mudança no PDF nem na altura).
4. Extrator e worker: as `INSTRUCOES` pedem a numeração impressa, e `concluirSeCompleta` mede com a marca calculada. A chamada externa ao extrator mantém o timeout, a retentativa e o estado final `falhou` (ERR-044) de hoje. Testes: integração com o extrator falso (CA-089 até `aguardando_conferencia`, com os enunciados como impressos e os códigos esperados), e a regressão do CA-045 com o exemplo 3 esperando `Q3_VOCE_FUMA` (teste já aprovado, ajustado pelo TEST_DESIGNER conforme o CHG-026).
5. `conferencia.ts`: `confirmarImportacao` grava `numeracao_original` na versão 1, na mesma transação. Testes: integração (CA-089: a versão 1 com `true` depois da confirmação; uma importação sem numeração fica `false`).
6. `formularios.controller.ts`: a coluna nos `SELECT`; a cópia da marca em `createVersion`; e `semOrdem` em `updateVersion`, `publishVersion` e `generatePdf`. Testes:
   - integração: CA-090, os cinco casos, inclusive a cópia de versão marcada e a versão importada antes da v2.14, criada pelo auxiliar de testes direto no banco; mais a cópia de uma versão `false`, que continua `false`;
   - segurança: o corpo de `createVersion` ou `updateVersion` não muda a marca; outro tenant recebe 404; o log capturado não tem o texto sintético dos enunciados (RN-028).
