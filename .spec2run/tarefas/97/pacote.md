~~~
# PACOTE: Descartar a importação quando a IA diverge da ordem das folhas ou não reconhece a folha
Tipo: TAREFA
Versao: 4
Kit: kit-4
IA: Claude Sonnet 5.5
Base: docs/spec/REQ.md=2.17; docs/architecture/PLANO.md=3.29
Base-hash: sha256:4caed55fb025eef5aa5bfdfa8132c78d9d6343a8bf8dd81b61fc4fc70fbd511c

# BLOCO: spec
# SPEC: descarte da importação pela conferência das folhas

Nível: ELEVADO
Dados: PESSOAL

## Contexto
No envio sem QR legível, a ordem das folhas já vale como número da página (RN-061). Hoje, se a IA indica outra página para uma folha, ou não reconhece uma folha, a aplicação vai a `identificacao_pendente` com ERR-004 e a usuária informa as páginas. Esta tarefa troca esse caminho, só nesse envio, pelo descarte da aplicação inteira: as imagens são apagadas, fica só um registro curto, e a usuária envia de novo do início. A mensagem na tela de demonstração fica para a tarefa seguinte; aqui a mensagem sai pela API da aplicação.

## Requisitos
- NREQ-001 [FUNCIONAL][MUST][USUARIO] No envio sem QR legível em nenhuma folha, com a ordem das folhas valendo como página, se a IA indicar para uma folha outra página que não a da ordem, com confiança igual ou acima do limite, a aplicação inteira é descartada.
- NREQ-002 [FUNCIONAL][MUST][USUARIO] No mesmo envio, se a IA não reconhecer uma folha de página com perguntas (sem página, página fora do total ou confiança abaixo do limite, o que inclui foto ruim), a aplicação inteira é descartada.
- NREQ-003 [FUNCIONAL][MUST][USUARIO] Folha cuja página a IA reconhece com confiança igual ou acima do limite e que confere com a ordem não é descartada, mesmo que a página tenha poucas perguntas. A folha de página sem nenhuma pergunta que a IA não reconhece continua valendo pela ordem, como hoje (RN-061, item 4).
- NREQ-004 [FUNCIONAL][MUST][USUARIO] A mensagem do descarte cita só a primeira folha com erro. Na divergência diz qual página a IA viu; na folha não reconhecida pede uma imagem melhor. Nos dois casos pede conferir todas as folhas e enviar de novo, do início.
- NREQ-005 [FUNCIONAL][MUST][USUARIO] O descarte apaga as imagens e guarda só o registro: data, número da folha, página que a IA viu e motivo. Não há reaproveitamento de imagem nem de leitura: o reenvio é do zero.
- NREQ-006 [PRIVACIDADE][MUST][USUARIO] O descarte só conta como concluído quando todas as imagens da aplicação foram apagadas do armazenamento. Se alguma falhar, nada aparece como descartado, o sistema tenta de novo até 3 vezes, como nas outras falhas da leitura, e, esgotadas as tentativas, a aplicação fica em `erro_leitura`.
- NREQ-007 [PRIVACIDADE][MUST][IA_RECOMENDADO] O registro, a mensagem e o log do descarte não trazem nome de arquivo, texto lido, CPF nem nome de pessoa: só números e frases fixas.
- NREQ-008 [FUNCIONAL][MUST][USUARIO] O descarte vale só quando todas as folhas vieram sem QR legível, com página atribuída pela ordem e sem páginas informadas pela usuária. Com QR legível em alguma folha, ou com páginas informadas, o comportamento de hoje não muda.
- NREQ-009 [FUNCIONAL][MUST][USUARIO] Se a chamada à IA falhar, esgotar o tempo ou faltar cota, a aplicação não é descartada: espera e tenta de novo, como hoje.
- NREQ-010 [FUNCIONAL][MUST][IA_RECOMENDADO] A aplicação descartada por esta regra expõe a mensagem do descarte na resposta da API que devolve a aplicação; o descarte manual não expõe nada novo.

- NREQ-011 [FUNCIONAL][MUST][USUARIO] A conferência de perguntas da RN-056 continua antes do descarte: no envio sem QR, se ela acusa diferença de perguntas, a aplicação vai a `identificacao_pendente` com o aviso ERR-047, como hoje, e não é descartada. O descarte só vale quando a RN-056 não acusa diferença. O que acontece depois do Prosseguir não muda nesta tarefa.

## Critérios de aceite
- NCA-001 (NREQ-001) Dado a versão de 3 páginas escolhida e 3 folhas sem QR, com limite de confiança 0,50 Quando a IA indica a página 3 para a folha 2 com confiança 0,90 Então a aplicação vai a `descartada`, nada é lido e a mensagem é "A folha 2 parece ser a página 3 do formulário. Confira a ordem, confira todas as folhas e envie de novo, do início."
- NCA-002 (NREQ-002) Dado o mesmo envio Quando a IA não indica página para a folha 2, que tem perguntas Então a aplicação vai a `descartada` e a mensagem é "Não foi possível reconhecer a folha 2. Envie uma foto melhor da folha, inteira, reta, com boa luz e sem cortes, confira todas as folhas e envie de novo, do início."
- NCA-003 (NREQ-002) Dado o mesmo envio Quando a IA reconhece a folha 2 com confiança 0,49 Então a aplicação vai a `descartada` com a mensagem de folha não reconhecida.
- NCA-004 (NREQ-003) Dado um formulário cuja página 3 tem só 2 perguntas e um título de seção, e o envio com 3 folhas sem QR Quando a IA reconhece a folha 3 como página 3 com confiança exatamente 0,50 Então nenhuma aplicação é descartada e a leitura segue.
- NCA-005 (NREQ-003) Dado a página 3 sem nenhuma pergunta e a IA sem indicar página para a folha 3 Quando a conferência termina Então a folha 3 vale pela ordem, sem regiões e sem leitura, e a aplicação não é descartada.
- NCA-006 (NREQ-004) Dado as folhas 2 e 3 com erro Quando a conferência descarta Então a mensagem cita só a folha 2 e pede conferir todas as folhas.
- NCA-007 (NREQ-005) Dado um descarte feito pela conferência Quando ele termina Então as imagens estão apagadas do armazenamento, `expurgada_em` está preenchido, o nome do arquivo está nulo, os itens ficam sem valor, as tarefas pendentes ficam canceladas e o registro tem data, número da folha, página vista e motivo.
- NCA-008 (NREQ-005) Dado uma aplicação descartada pela conferência Quando a usuária envia as folhas de novo com outra chave de idempotência Então nasce uma aplicação nova, sem imagem nem leitura da anterior.
- NCA-009 (NREQ-006) Dado um descarte com 2 imagens e a remoção da segunda falhando Quando o worker tenta Então a transação é desfeita, a aplicação continua `em_leitura`, nenhum registro de descarte é gravado e a tarefa conta uma falha.
- NCA-010 (NREQ-006) Dado a remoção falhando 3 vezes seguidas Quando as tentativas se esgotam Então a aplicação fica em `erro_leitura`, sem registro de descarte.
- NCA-011 (NREQ-006) Dado uma imagem já apagada numa tentativa anterior Quando o worker repete o descarte Então a imagem ausente conta como apagada e o descarte conclui.
- NCA-012 (NREQ-007) Dado qualquer descarte pela conferência Quando se lê a mensagem, o registro e o log Então não há nome de arquivo, texto lido, CPF nem nome de pessoa.
- NCA-013 (NREQ-008) Dado uma folha com QR legível e a IA indicando outra página Quando a conferência termina Então a aplicação vai a `identificacao_pendente` com ERR-004, como hoje.
- NCA-014 (NREQ-008) Dado páginas informadas pela usuária no `identifyApplication` Quando a conferência roda Então não há descarte, como hoje.
- NCA-015 (NREQ-009) Dado a chamada à IA falhando, esgotando o tempo ou sem cota Quando o worker processa Então a tarefa segue as retentativas ou espera a cota e a aplicação não é descartada.
- NCA-016 (NREQ-010) Dado uma aplicação descartada pela conferência Quando a API devolve a aplicação Então vem o campo `mensagem_descarte` com a mensagem; numa descartada manualmente o campo não vem.
- NCA-017 (NREQ-011) Dado um envio sem QR com 2 folhas em que a IA indica a página 1 nas duas e faltam as perguntas da página 2 (CA-053, exemplo 3) Quando a conferência termina Então a aplicação vai a `identificacao_pendente` com o aviso ERR-047 e não é descartada.

## Casos de erro
- NERR-001 (NREQ-001) a IA diverge ou não reconhece a folha no envio sem QR com a ordem valendo -> aplicação descartada com o aviso NERR-001 e a mensagem do descarte.
- NERR-002 (NREQ-006) falha ao apagar imagem do armazenamento -> sem descarte, nova tentativa e, esgotadas as 3, `erro_leitura`.

## Perguntas abertas
Nenhuma.

# BLOCO: design
# DESIGN: descarte pela conferência das folhas

## Componentes
- `conferirPaginas` (função pura em `apps/api/src/regras/papel-antigo.ts`) passa a devolver, além das páginas, o motivo da recusa: a primeira folha com erro (posição a partir de 1), se divergiu ou não foi reconhecida, e a página vista. Os outros usos continuam recebendo "recusada" como hoje.
- `concluirIdentificacao` (`worker.ts`) decide: se a RN-056 acusa diferença de perguntas, segue `identificacao_pendente` com ERR-047 (como hoje); senão, se todas as folhas vieram sem QR, com página gravada pela ordem e sem páginas informadas, a recusa vira descarte; senão segue `identificacao_pendente` com ERR-004.
- Função compartilhada de descarte em `dominio.ts`, extraída do `discardApplication`: expurga páginas, zera itens, cancela tarefas, grava o estado `descartada`, anonimiza o respondente anterior, grava a lista de eliminações e a auditoria, e devolve as chaves a apagar. O descarte manual passa a chamá-la sem mudar nada do que faz hoje.
- `corpoAplicacao` (`dominio.ts`) acrescenta `mensagem_descarte` só quando a aplicação está `descartada` com o aviso do NERR-001.

## Dados
- Sem coluna nova nem migração. A mensagem fica em `motivo_descarte`, que já é cifrado. O aviso da aplicação recebe o código definitivo do NERR-001 (o ID definitivo vem da propagação normativa, que acontece antes do código).
- O registro estruturado (folha, página vista, motivo em código curto: `divergiu` ou `nao_reconhecida`) vai nos detalhes do evento de auditoria do descarte; a data vem do evento e da lista de eliminações. Nenhum nome de arquivo, texto lido ou dado de pessoa.

## Decisões
- ADR-001 (NREQ-006) o descarte pela conferência apaga as imagens do armazenamento antes de gravar o estado `descartada`, dentro do tratamento da tarefa; se alguma remoção falhar, a transação é desfeita e a falha conta como falha da tarefa (mesmas retentativas, depois `erro_leitura`). Remover imagem já ausente conta como removida. Alternativas: apagar depois do commit, como no descarte manual; criar um estado intermediário "descartando". Por quê: o PO quer descarte concluído só com tudo apagado, e assim não se cria estado novo.
- ADR-002 (NREQ-007) mensagem em `motivo_descarte` (cifrado) e registro estruturado na auditoria, só com números e códigos curtos. Alternativas: colunas novas com migração; guardar a mensagem na auditoria. Por quê: menor mudança e sem lugar para dado pessoal.
- ADR-003 o descarte pela conferência vale só quando todas as folhas têm página atribuída pela ordem, nenhuma tem QR e as páginas não foram informadas. Alternativas: descartar também com QR. Por quê: decisão do PO; QR legível segue o caminho de hoje.
- ADR-004 o descarte é feito pelo sistema como ator, sem sessão da usuária, reusando a mesma função do descarte manual. Alternativas: copiar a lógica no worker. Por quê: uma só fonte da regra de limpeza.

## Arquivos previstos
- `apps/api/src/regras/papel-antigo.ts`
- `apps/api/src/leitura/worker.ts`
- `apps/api/src/leitura/dominio.ts`
- `apps/api/src/revisao/revisao.controller.ts`
- `tests/integracao/upload/ordem-das-folhas.test.ts`
- `tests/integracao/leitura/localizacao.test.ts`

## Ameaças
- AME-001 mensagem ou registro vazando nome de arquivo ou texto lido. Mitigação: só números e frases fixas (NREQ-007, NCA-012).
- AME-002 descarte indevido por erro da IA faz a usuária perder o envio inteiro. Mitigação: só descarta com página divergente ou confiança abaixo do limite, que não muda; a mensagem diz o que fazer.
- AME-003 imagem de dado pessoal ficando guardada depois do descarte. Mitigação: o descarte só conclui com todas as imagens apagadas (NREQ-006); no descarte manual isso continua como hoje.
- AME-004 outro tenant lendo a mensagem de descarte. Mitigação: `corpoAplicacao` só roda sobre aplicação do escopo do tenant, como hoje.

## Plano
1. Fazer `conferirPaginas` devolver o motivo e testar a função com os casos de divergência, página nula, confiança 0,49 e 0,50.
2. Extrair a função de descarte para `dominio.ts` e fazer o descarte manual usá-la, com os testes manuais existentes iguais.
3. No `worker.ts`, decidir entre descarte e `identificacao_pendente`, apagar as imagens antes de gravar e ligar a falha à contagem de tentativas.
4. Expor `mensagem_descarte` no `corpoAplicacao`.
5. Ajustar os testes que esperavam `identificacao_pendente` no envio sem QR com a ordem valendo e acrescentar os testes do descarte.

# BLOCO: normativa
- ADDED NRN-001 Descarte pela conferência: no envio sem QR legível em nenhuma folha, com a ordem valendo e sem páginas informadas, a folha com outra página indicada pela IA com confiança no limite ou acima, ou não reconhecida numa página com perguntas, descarta a aplicação inteira, com a mensagem da primeira folha com erro; o descarte só conclui com todas as imagens apagadas.
- ADDED NERR-001 Aviso de descarte pela conferência das folhas: a aplicação foi descartada porque a IA divergiu da ordem das folhas ou não reconheceu uma folha; a mensagem cita só a primeira folha com erro e pede reenvio do início.
- ADDED NERR-002 Falha ao apagar imagem no descarte pela conferência: sem descarte, 3 tentativas e depois `erro_leitura`.
- ADDED NREQ-001 descartar a aplicação quando a IA indica outra página para uma folha no envio sem QR
- ADDED NREQ-002 descartar a aplicação quando a IA não reconhece uma folha de página com perguntas
- ADDED NREQ-003 não descartar folha reconhecida no limite ou acima, mesmo de página com poucas perguntas; página sem perguntas segue pela ordem
- ADDED NREQ-004 mensagem cita só a primeira folha com erro e pede conferir todas e reenviar do início
- ADDED NREQ-005 descarte apaga as imagens e guarda só data, folha, página vista e motivo; reenvio do zero
- ADDED NREQ-006 descarte só conclui com todas as imagens apagadas; 3 tentativas e depois `erro_leitura`
- ADDED NREQ-007 registro, mensagem e log do descarte sem nome de arquivo, texto lido, CPF nem nome
- ADDED NREQ-008 descarte só quando todas as folhas vieram sem QR, com a ordem valendo e sem páginas informadas
- ADDED NREQ-009 IA fora do ar, esgotando o tempo ou sem cota não descarta
- ADDED NREQ-010 a API devolve `mensagem_descarte` na aplicação descartada pela conferência
- ADDED NCA-001 divergência da IA descarta a aplicação com a mensagem da folha e da página vista
- ADDED NCA-002 folha sem página indicada, de página com perguntas, descarta com pedido de foto melhor
- ADDED NCA-003 confiança abaixo do limite descarta com pedido de foto melhor
- ADDED NCA-004 página de poucas perguntas reconhecida com confiança igual ao limite não descarta
- ADDED NCA-005 página sem perguntas e sem indicação da IA vale pela ordem
- ADDED NCA-006 a mensagem cita só a primeira folha com erro
- ADDED NCA-007 o descarte apaga imagens e deixa só o registro de data, folha, página vista e motivo
- ADDED NCA-008 o reenvio depois do descarte cria aplicação nova, sem reaproveitar nada
- ADDED NCA-009 falha ao apagar imagem desfaz o descarte e conta falha da tarefa
- ADDED NCA-010 três falhas seguidas levam a `erro_leitura`, sem registro de descarte
- ADDED NCA-011 imagem já apagada conta como apagada na repetição
- ADDED NCA-012 mensagem, registro e log sem dado de pessoa nem de arquivo
- ADDED NCA-013 com QR legível a divergência continua em `identificacao_pendente` com ERR-004
- ADDED NCA-014 com páginas informadas não há descarte
- ADDED NCA-015 falha da IA ou falta de cota não descarta
- ADDED NCA-016 a API traz `mensagem_descarte` só na descartada pela conferência
- ADDED NCA-017 com diferença de perguntas da RN-056 o envio vai a `identificacao_pendente` com ERR-047, sem descarte
- ADDED NREQ-011 a conferência da RN-056 (ERR-047) continua antes do descarte
- MODIFIED RN-061 item 3: Com a contagem igual, a aplicação nasce em `em_leitura` com a página de cada folha gravada, e a identificação por IA (RN-052, item 1) roda só para conferir: a página atribuída pela ordem é conferida como a página do QR (DEC-171). Se a IA indicar outra página para uma folha com confiança no limite ou acima, ou não reconhecer uma folha de página com perguntas (página nula, fora do total ou confiança abaixo do limite), a aplicação inteira é descartada (NRN-001, NERR-001), sem ler nada, e a usuária envia as folhas de novo, do início. Folha com QR legível em alguma folha, ou com páginas informadas, segue como antes.
- MODIFIED CA-103 CA-103 — A IA diverge da ordem das folhas (RF-023, RN-061, CHG-029). Dado um envio sem QR legível com a folha 1 atribuída à página 1 e a folha 2 à página 2. Quando a identificação indica a página 2 para a folha 1 e a página 1 para a folha 2, ou não reconhece uma folha de página com perguntas. Então a aplicação é descartada inteira, com o aviso NERR-001 que cita só a primeira folha com erro, e nada é lido. E a usuária envia as folhas de novo, do início.
- MODIFIED ERR-004 acrescentar às causas: no envio sem QR legível em nenhuma folha, com a ordem das folhas valendo, a divergência da IA ou a folha não reconhecida não gera ERR-004; gera o descarte do NERR-001
- MODIFIED RF-023 Erro e timeout: número de folhas diferente do total da versão → ERR-004, nada criado, sem chamada à IA (CA-102); divergência da IA com a ordem das folhas ou folha não reconhecida → aplicação descartada inteira, com o aviso NERR-001, nada lido (CA-103). Estado final: `em_leitura`, `descartada` (conferência) ou envio recusado (FL-001); com diferença de perguntas da RN-056, que vem antes, `identificacao_pendente` com ERR-047.
- MODIFIED RN-052 item 3: Antes desta conferência vem a da RN-056 (ERR-047, DEC-240). No envio sem QR legível em nenhuma folha, com a ordem das folhas valendo (RN-061) e sem páginas informadas, a folha não reconhecida ou divergente da ordem não leva a `identificacao_pendente`: a aplicação inteira é descartada (RN-061, item 3; NRN-001). Nos demais casos, a aplicação vai para `identificacao_pendente` (ERR-004) quando a localização não reconhece alguma folha (DEC-178), salvo a eliminação do item 3c, quando a página dela diverge da do QR, ou quando as páginas resultantes ficam faltantes, repetidas ou além do total da versão (CA-013; o total é o `total_paginas` da versão, ENT-006). Pergunta que a leitura não encontra na página (sem valor e sem região) vai a `a_revisar` (DEC-177).
- MODIFIED CA-053 exemplos 1a, 2 e 5 da tabela e a linha Dado do cabeçalho: 1a = foto 1 indicada como página 2 e foto 2 como página 1 → aplicação `descartada`, aviso NERR-001 (a folha 1 parece ser a página 2), nada é lido, imagens apagadas, e a usuária envia de novo, do início; 2 = foto 1 página 1 (confiança 0,90) e foto 2 página 2 com confiança 0,40 (não reconhecida, DEC-178) → aplicação `descartada`, aviso NERR-001 (não foi possível reconhecer a folha 2), nada é lido, imagens apagadas, e a usuária envia de novo, do início; 5 = o exemplo passa a ter QR legível, no mesmo envio do exemplo 4: depois do exemplo 4 (a identificação diverge do QR, `identificacao_pendente`), a usuária informa foto 1 = página 1 e foto 2 = página 2, as do QR, sem nova identificação → `em_leitura`, as duas fotos são lidas, a foto 2 como página 2 (RN-052, item 3a), e pergunta que a leitura não encontra vai a `a_revisar` (DEC-177); na linha Dado, os exemplos 1 a 3 e 6 são sem QR e os exemplos 4 e 5 são com QR legível

# BLOCO: decisoes
- D-001 nível de dado PESSOAL com Nível ELEVADO. Alternativas: SENSIVEL, recomendado pela IA porque o formulário "Saúde Idoso" pode revelar saúde. Por quê: o PO manteve PESSOAL; risco registrado: respostas de saúde tratadas como dado pessoal comum.
- D-002 tarefa avulsa, dividida em duas: esta, no servidor, e a mensagem na tela de demonstração depois. Alternativas: um pacote só; plano retroativo da feature. Por quê: o pedido passa de 6 arquivos e o PO escolheu tarefa avulsa e divisão.
- D-003 o descarte manual não muda nesta tarefa; uma imagem ainda pode ficar guardada depois de um descarte manual. Alternativas: aplicar a regra de apagar tudo também ao manual. Por quê: o PO deixou para outra tarefa.
- D-004 o limite de confiança não muda e não há detecção própria de foto ruim: foto ruim é a que a IA reconhece com confiança abaixo do limite ou não reconhece. Alternativas: medir nitidez da imagem. Por quê: o pedido define foto ruim pelo que a IA reconhece, e mudar o limite está fora do escopo.
- D-005 as correções de RF-023, RN-052 item 3 e CA-053 (exemplos 1a e 2) entram nesta tarefa. Alternativas: abrir antes uma tarefa só de normativa; deixar o REQ contraditório até o código sair. Por quê: o PO escolheu corrigir a especificação na própria tarefa do descarte, para a regra e o código mudarem juntos.
- D-006 a FL-001 (linha da transição `em_leitura` por identificação concluída) e o texto do Risco 1 (seção 2.8, linhas 106 e 113 do REQ 2.17) também citam `identificacao_pendente` para o caso do descarte, mas o formato de delta só endereça IDs REQ, CA, ERR e RN. Alternativas: acrescentar o tipo de ID da FL ao config; ajustar à mão no PR normativo. Por quê: a propagação normativa (NORMATIVA) deve ajustar essas duas linhas junto com os deltas acima; a conferência por código não as cobre.
- PO NREQ-001, NREQ-002: «Se a IA reconhecer a folha como outra página, ou não a reconhecer com confiança suficiente (inclui foto ruim), a aplicação inteira é descartada.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO NREQ-002: «Ok» | pergunta: «Descartar e pedir foto melhor quando a IA não reconhecer uma página com poucas perguntas? (o Ok respondeu às três perguntas da mesma mensagem)»
- PO NREQ-003: «Página quase vazia (por exemplo, a página 3 do formulário NetLiving, com só duas perguntas e um título de seção) não pode ser descartada à toa: precisa de teste.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO NREQ-004: «A mensagem diz qual folha divergiu, o que a IA viu (por exemplo, "a folha 3 parece a página 4") e, em caso de foto ruim, pede uma imagem melhor.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO NREQ-004: «Sigo com suas recomendacoes» | pergunta: «Mais de uma folha com erro: citar só a primeira e avisar para conferir todas no reenvio? (resposta dada à mensagem com as duas perguntas da terceira leva)»
- PO NREQ-005: «O descarte apaga as imagens e guarda só o registro do descarte e o motivo. Não há reaproveitamento: a usuária envia de novo do zero.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO NREQ-005: «sim» | pergunta: «O registro do descarte pode guardar só data, folha que divergiu, página que a IA viu e motivo? (respondeu «3: sim» à lista de 3 perguntas)»
- PO NREQ-006: «Ok» | pergunta: «Se falhar ao apagar uma imagem, tentar 3 vezes e só contar como descartado quando apagar tudo? (o Ok respondeu às três perguntas da mesma mensagem)»
- PO NREQ-008: «Sim para todos» | pergunta: «O descarte vale só para envio sem QR, mantendo o comportamento de hoje com QR legível? (o Sim para todos respondeu às três perguntas da mesma mensagem)»
- PO NREQ-009: «Sim para todos» | pergunta: «Se a IA estiver fora do ar ou sem cota, a importação descarta? (recomendação: não; o Sim para todos respondeu às três perguntas da mesma mensagem)»
- PO NREQ-011: «Sim» | pergunta: «Manter o aviso de perguntas faltando (ERR-047) antes do descarte, como hoje? (o Sim respondeu à pergunta única da coordenação: seguir com o item 3 e com as recomendações dos itens 1 e 2; o texto da pergunta é o resumo da coordenação)»
- PO NREQ-011: «Sim» | pergunta: «Reescrever o CA-053 exemplo 5 com fotos com QR: quando a IA e o QR discordam, o envio fica guardado e a usuária pode informar as páginas, como hoje? (mesma resposta, mesma pergunta única da coordenação)»

# BLOCO: fora_de_escopo
- mostrar a mensagem do descarte na tela de demonstração (tarefa seguinte)
- remover `identifyApplication` e o código morto (parte 3)
- mudar o limite de confiança
- detectar foto ruim por conta própria, fora da confiança da IA
- aplicar a regra de apagar tudo ao descarte manual
- reaproveitar imagem ou leitura no reenvio
- o que acontece depois do Prosseguir no CA-053 exemplo 3 (continua ERR-004 por página repetida, como hoje)
~~~
