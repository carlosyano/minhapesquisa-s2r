# DESIGN: Envio sem QR: a ordem das folhas vale como número da página

## Componentes
- `docs/spec/REQ.md` (v2.16 → v2.17): fonte normativa da mudança inteira da #78 (partes 1, 2 e 3).
  - FL-001: muda a linha 4 da tabela de criação. Sem QR legível e com versão escolhida, a folha N da ordem do envio vale como página N.
  - Nova linha de recusa por contagem de folhas, com o erro novo ERR-049.
  - Novas DEC-249 (ordem das folhas) e DEC-250 (recusa por contagem, ERR-049).
  - A DEC-171 e a DEC-196 são reescritas, e o Risco 1 é atualizado: entre as partes 1 e 2, a conferência continua a de hoje, e a divergência vai a pendência.
  - Catálogo de erros: entra o ERR-049.
  - A matriz ganha os CA novos da regra (exemplos da folha N = página N, da contagem 3≠2, 2≠3 e 0 folhas, e do caso misto QR + sem QR).
  - Cada item leva a marcação da parte em que entra: IMP-017 (parte 1), IMP-018 (parte 2) e IMP-019 (parte 3).
- `docs/architecture/PLANO.md`:
  - Na tabela de incrementos: IMP-017 (parte 1, esta tarefa), IMP-018 (parte 2: conferência da IA e descarte por divergência ou foto ruim) e IMP-019 (parte 3: remoção do `identifyApplication`, da tela antiga e do código morto).
  - DEC técnica da precedência da recusa no `uploadImages`.
  - Registro da rodada de revisão.
- `contracts/openapi.yaml`:
  - `ERR-049` entra no enum de `errorCode`.
  - O `uploadImages` ganha a resposta 400 ERR-049 descrita, com exemplo.
  - O schema de problema ganha `folhas_enviadas` e `paginas_versao` (inteiros, só no ERR-049).
  - A versão do contrato sobe.
- `registros/controle_mudancas.csv`: CHG-029, `classificacao` = `normativa`, `fase_origem` = especificação, com impacto e `trabalho_bloqueado` (testes e código do `uploadImages` e da conferência das páginas).
- `apps/api/src/regras/upload.ts` (regra pura, sem banco):
  - Nova função `recusaPorContagem(paginas, resolver, escolhida)`. Devolve `{ enviadas, total }` quando não há QR legível no formato (`lerConteudoQr`) em nenhuma folha, a versão escolhida é válida e `paginas.length !== total`. Nos outros casos devolve `null`.
  - Nova função `paginaPorOrdem(i)`: a folha de índice i vale como página i+1.
  - `classificarCriacao` fica igual. O `addApplicationPages` continua usando a linha 4 de hoje (fora do escopo).
- `apps/api/src/upload/upload.controller.ts` (`uploadImages`):
  1. Resolve a versão escolhida (`resolverEscolhida`).
  2. Antes de gravar imagens ou páginas, chama `recusaPorContagem`. Se a recusa vier, lança `ErroApi('ERR-049', { folhas_enviadas, paginas_versao })` dentro da transação: o rollback desfaz o `INSERT` da aplicação e nenhuma imagem chega ao armazenamento.
  3. No caso sem QR com versão escolhida válida e contagem certa, `gravarPaginas` grava `numero_pagina = ordem` (1..N, pela posição em `paginas`). A aplicação nasce em `em_leitura`, como a linha 6 de hoje.
  - `gravarPaginas` ganha um parâmetro opcional que liga a numeração por ordem só no `uploadImages`. O `addApplicationPages` não passa esse parâmetro e continua como hoje.
- `apps/api/src/regras/papel-antigo.ts` (`conferirPaginas`, chamada pelo worker sem mudança): no ramo não informado, a folha sem página de QR e com `numeroPagina` não nulo (a página atribuída pela ordem) passa a ser conferida contra a IA:
  - reconhecida e com página diferente da atribuída → `null` (pendência ERR-004);
  - reconhecida e igual → página atribuída;
  - não reconhecida → entra nas "soltas", e a eliminação da DEC-188 funciona como hoje;
  - folha sem página atribuída → como hoje.
- Worker (`apps/api/src/leitura/worker.ts`): sem mudança. Já repassa `numero_pagina` como `numeroPagina` e já leva a pendência a `identificacao_pendente` com ERR-004.

## Dados
- Sem migração. Usa campos que já existem:
  - `pagina_aplicacao.numero_pagina`: passa a ser preenchido no envio pela ordem, no caso sem QR. Hoje fica nulo até a identificação.
  - `pagina_aplicacao.ordem_envio`.
  - `versao.total_paginas` (ENT-006).
  - `aplicacao.estado`, `aviso`, `versao_id`, `origem_qr` (`false` nesse caso).
- Dado pessoal: as imagens das folhas (pesquisa de saúde, SENSIVEL) e `nome_arquivo`. Continuam só no notebook (armazenamento local e Postgres), com acesso da usuária local e do provedor de IA nas páginas inteiras da identificação e da leitura (DEC-216). Nada muda nisso.
- A resposta do ERR-049 leva só duas contagens e o texto fixo. Não leva nome de arquivo, hash nem conteúdo.
- A auditoria do envio recusado não é gravada, porque o rollback a desfaz. A recusa não gera linha de log com dado do envio (RN-028).

## Decisões
- ADR-001 (NRF-001, NRF-002) A regra nova é uma função pura nova (`recusaPorContagem`), chamada só no `uploadImages`, e `classificarCriacao` fica igual. Alternativas: mudar a linha 4 dentro de `classificarCriacao`; criar um modo novo na `Criacao`. Por quê: `classificarCriacao` também serve ao `addApplicationPages`, que a SPEC manda manter como hoje. Uma função separada isola a mudança e é fácil de testar em unidade.
- ADR-002 (NRF-001) A página atribuída pela ordem é gravada em `numero_pagina` no próprio envio. A `conferirPaginas` usa esse valor como página esperada da folha sem QR. Alternativas: coluna nova `pagina_atribuida`; recalcular a página pela `ordem_envio` no worker. Por quê: não precisa de migração e o worker não muda. O `addApplicationPages` já zera `numero_pagina` das folhas sem QR (`paginaDoQr`), e o `identifyApplication` usa o ramo `informadas`, então a página atribuída só vale no fluxo do envio inicial.
- ADR-003 (NRF-001) Folha atribuída pela ordem e não reconhecida pela IA continua passando pela eliminação da DEC-188, como hoje. Folha reconhecida com página diferente da atribuída vai a pendência (ERR-004). Alternativas: tratar a folha atribuída igual à folha com QR (não reconhecida → pendência sempre). Por quê: a SPEC manda manter o comportamento de hoje na falta de reconhecimento. A eliminação só fecha na própria página atribuída, porque as outras folhas reconhecidas batem com as suas.
- ADR-004 (NRF-002, NRF-003) A recusa por contagem acontece dentro da transação do `uploadImages`, depois de `resolverEscolhida` e antes de `gravarPaginas`, com `throw` e rollback. Alternativas: conferir antes de abrir a transação; criar a aplicação e marcá-la como recusada. Por quê: a versão escolhida só é resolvida dentro da transação, com RLS. O rollback garante que nada é criado. Sem imagem gravada não há o que apagar, e a IA só é chamada depois, pelo worker, sobre aplicação em `em_leitura`. Logo, nenhuma página do envio recusado sai do notebook.
- ADR-005 (NRF-002, NRF-004) Erro novo ERR-049, HTTP 400, mensagem "Foram enviadas {folhas_enviadas} folhas, mas a versão escolhida do formulário tem {paginas_versao} páginas. Envie todas as folhas, na ordem das páginas, e tente de novo.". O problema leva os campos `folhas_enviadas` e `paginas_versao`. A ordem é REQ e contrato antes do código. Alternativas: reusar o ERR-004; usar o ERR-001 com `campos`. Por quê: a SPEC exige erro distinto do ERR-004. As contagens como campos permitem testar sem interpretar o texto.
- ADR-006 (NRF-001, NRF-002) As linhas de hoje continuam valendo antes da regra nova, nesta ordem:
  - linha 0 (ERR-045, QR de outro projeto ou formulário);
  - linha 1 (QR legível de versão inválida → ERR-039);
  - com algum QR legível de versão válida, vale o QR, inclusive no caso misto;
  - sem versão escolhida → linha 2 (ERR-004);
  - versão escolhida inválida → linha 3 (ERR-039);
  - envio com 0 folhas recusado antes, pelo ERR-001 de hoje (arquivos ausentes), sem criar nada nem chamar a IA.

  Alternativas: aplicar a ordem também sem versão escolhida. Por quê: a SPEC só fala da versão escolhida, e as demais linhas não mudam.
- ADR-007 (NRF-003) Nada de log novo. A resposta do ERR-049 e a auditoria não levam nome de arquivo, hash nem conteúdo. Alternativas: auditar a tentativa recusada. Por quê: a RN-028 proíbe conteúdo em log, e a SPEC exige que nada do envio recusado seja gravado. Os campos são contagens que não identificam ninguém.
- ADR-008 (NRF-004) A REQ e o PLANO descrevem as três partes, cada item com a marcação IMP-017, IMP-018 ou IMP-019. A matriz e os registros gerados (`catalogo_erros`, `registro_decisoes`, `plano_incrementos`, `matriz_rastreabilidade`, `revisoes`) vêm de `tools/gerar_registros.py`. O CHG-029 é a única edição à mão em `registros/`. Alternativas: um CHG por parte. Por quê: o pedido exige a normativa inteira nesta parte, e o AGENTS §2 proíbe editar CSV gerado à mão.

## Arquivos previstos
- registros/controle_mudancas.csv
- docs/spec/REQ.md
- docs/architecture/PLANO.md
- contracts/openapi.yaml
- apps/api/src/regras/upload.ts
- apps/api/src/regras/papel-antigo.ts
- apps/api/src/upload/upload.controller.ts
- registros/catalogo_erros.csv
- registros/registro_decisoes.csv
- registros/plano_incrementos.csv
- registros/matriz_rastreabilidade.csv
- registros/revisoes.csv

São 7 arquivos escritos à mão, mais os registros gerados por `tools/gerar_registros.py`. Isso passa do limite de 6 do pedido. Divisão proposta, se quem aprova o L1 pedir: PR A com a normativa e o contrato (CHG, REQ, PLANO, OpenAPI e registros gerados), juntado antes; PR B com o código (`upload.ts`, `papel-antigo.ts`, `upload.controller.ts`). É o mesmo corte "contrato primeiro, código depois" do AGENTS §2.

## Ameaças
- AME-001 Vazamento de dado de saúde ao provedor de IA num envio que deveria ser recusado. Mitigação: a recusa acontece na requisição, antes de gravar imagem e antes de qualquer tarefa de leitura. A IA só roda no worker, sobre aplicação em `em_leitura`. Teste de integração confere que o cliente de IA falso não recebe chamada.
- AME-002 Exposição de dado no log ou na resposta de erro (nome de arquivo, conteúdo, CPF). Mitigação: o ERR-049 leva só contagens e texto fixo, e nenhum log novo é criado. O teste captura os logs do envio recusado e confere que não há `nome_arquivo`, hash nem conteúdo (RN-028).
- AME-003 Autorização: envio para projeto, formulário ou versão de outro tenant ou de outro projeto. Mitigação: continuam valendo `exigirSessao`, CSRF, `projetoNoEscopo`, `formularioDoProjeto` e `resolverEscolhida` com RLS. O ERR-049 só sai depois de a versão escolhida ser resolvida dentro do escopo, então não revela o `total_paginas` de versão alheia. Versão fora do escopo continua indo ao ERR-039 ou ao ERR-001.
- AME-004 Páginas trocadas entram na leitura com a página errada (integridade, Risco 1). Mitigação: a conferência da IA continua. Folha reconhecida com página diferente da atribuída vai a `identificacao_pendente` com ERR-004, e o Risco 1 da REQ registra que, até a parte 2, a detecção depende só da IA.
- AME-005 Abuso de recurso: reenvios grandes recusados repetidamente. Mitigação: os limites de hoje continuam (20 MB e 50 páginas por arquivo, DEC-029, idempotência). A recusa não grava nada nem chama a IA, então não consome cota.
- AME-006 Corrida e idempotência: a mesma `Idempotency-Key` reenviada depois da recusa. Mitigação: a recusa é lançada dentro do `idempotente` e a transação volta inteira, como o ERR-045 de hoje. O reenvio corrigido é processado de novo, sem aplicação duplicada.

## Plano
1. **Normativa (REQ, CHG, PLANO).**
   - CHG-029 em `registros/controle_mudancas.csv`, com impacto em FL-001, DEC-171, DEC-196, Risco 1, ERR-049, CA, `uploadImages`, IMP-017/018/019 e testes.
   - REQ v2.17: DEC-249 e DEC-250, linha 4 da FL-001, Risco 1, DEC-171, DEC-196, ERR-049 no catálogo, CA novos e marcação por parte.
   - PLANO: IMP-017 a IMP-019 e a DEC técnica.
   - Testes: nenhum teste de código; verificação por `validar_consistencia.py`, `lint:spec` e o ciclo de revisão (REV-REQ/REV-PLANO).
2. **Contrato.**
   - `contracts/openapi.yaml`: ERR-049 no enum, a resposta 400 do `uploadImages` com exemplo, `folhas_enviadas` e `paginas_versao` no problema, e a versão do contrato.
   - Rodar `gerar_registros.py` para gerar os registros.
   - Testes: contrato (lint do OpenAPI e a checagem dos testes de contrato que o repositório já tem).
3. **Regra pura.**
   - `apps/api/src/regras/upload.ts`: `recusaPorContagem` e a numeração por ordem.
   - `apps/api/src/regras/papel-antigo.ts`: conferência da página atribuída em `conferirPaginas`.
   - Testes: unidade (3≠2, 2≠3, 1=1, caso misto QR + sem QR, QR de versão inválida, sem versão escolhida, divergência → `null`, não reconhecida com eliminação da DEC-188, não reconhecida sem eliminação → `null`).
4. **Controller.**
   - `apps/api/src/upload/upload.controller.ts`: no `uploadImages`, chamar a recusa (ERR-049, rollback) antes de `gravarPaginas`, e gravar `numero_pagina` pela ordem no caso sem QR.
   - Não há chamada externa nova. A identificação e a leitura do worker mantêm o timeout, a retentativa e o estado final de hoje (`identificacao_pendente`/`falhou`).
   - Testes:
     - integração: NCA-001 a NCA-005, NCA-007 a NCA-009, com o provedor de IA falso;
     - contrato: ERR-049 com os dois campos;
     - segurança: NCA-006, sem chamada ao provedor, sem imagem no armazenamento e sem `nome_arquivo` ou conteúdo nos logs capturados; versão de outro tenant não devolve ERR-049.
5. **Regressão.** Testes do `addApplicationPages`, do `identifyApplication` e do envio com QR, sem mudança de comportamento. Testes: integração, os que já existem.

### Riscos (dúvida de negócio, não decidida aqui)
- A REQ precisa descrever as partes 2 e 3 sem regra inventada. O pedido só diz "descarte automático por divergência ou foto ruim" (parte 2) e "remover `identifyApplication`, a tela antiga e o código morto" (parte 3). Faltam: o que é descartado (a folha ou a aplicação), com que motivo e mensagem, e o que é "foto ruim". Se a REQ não puder fixar isso com o que o PO já disse, vira Q-xxx, e as partes 2 e 3 dependem da resposta.
- Sem versão escolhida e sem QR, a linha 2 (ERR-004, pendência) continua. Quando a parte 3 remover o `identifyApplication`, esse caso fica sem saída. A parte 3 precisa decidir isso (Q para o PO).
- QR legível de versão inválida em alguma folha continua indo ao ERR-039 (linha 1), sem aplicar a ordem. A definição de "sem QR legível" da SPEC cita a DEC-187 e a DEC-180, e esta leitura mantém a linha 1 como hoje. Confirmar na revisão da REQ.
- Pela ADR-003, a eliminação da DEC-188 continua para a folha não reconhecida, como hoje. Se o PO quiser pendência sempre que a IA não reconhecer a folha atribuída, é mudança de regra (Q).
