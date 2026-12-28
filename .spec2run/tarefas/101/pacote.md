~~~
# PACOTE: Descartar a importação quando a IA diverge da ordem das folhas ou não reconhece a folha
Tipo: TAREFA
Versao: 7
Kit: kit-5
IA: Claude Sonnet 5.5
Base: docs/spec/REQ.md=2.18; docs/architecture/PLANO.md=3.30
Base-hash: sha256:be2ec2b40665794d0ca14bce7638e1b6f5aa7a133a12e2fb3f7a2b1963a47ea4

# BLOCO: spec
# SPEC: descarte da importação pela conferência das folhas

Nível: ELEVADO
Dados: PESSOAL

## Contexto
No envio sem QR legível, a ordem das folhas já vale como número da página (RN-061). Hoje, se a IA indica outra página para uma folha, ou não reconhece uma folha, a aplicação vai a `identificacao_pendente` com ERR-004 e a usuária informa as páginas. Esta tarefa troca esse caminho, só nesse envio, pelo descarte da aplicação inteira: as imagens são apagadas, fica só um registro curto, e a usuária envia de novo do início. A mensagem na tela de demonstração fica para a tarefa seguinte; aqui a mensagem sai pela API da aplicação.

## Requisitos
- RF-024 [FUNCIONAL][MUST][USUARIO] No envio sem QR legível em nenhuma folha, com a ordem das folhas valendo como página, se a IA indicar para uma folha outra página que não a da ordem, com confiança igual ou acima do limite, a aplicação inteira é descartada.
- RF-025 [FUNCIONAL][MUST][USUARIO] No mesmo envio, se a IA não reconhecer uma folha de página com perguntas (sem página, página fora do total ou confiança abaixo do limite, o que inclui foto ruim), a aplicação inteira é descartada.
- RF-026 [FUNCIONAL][MUST][USUARIO] Folha cuja página a IA reconhece com confiança igual ou acima do limite e que confere com a ordem não é descartada, mesmo que a página tenha poucas perguntas. A folha de página sem nenhuma pergunta que a IA não reconhece continua valendo pela ordem, como hoje (RN-061, item 4).
- RF-027 [FUNCIONAL][MUST][USUARIO] A mensagem do descarte cita só a primeira folha com erro. Na divergência diz qual página a IA viu; na folha não reconhecida pede uma imagem melhor. Nos dois casos pede conferir todas as folhas e enviar de novo, do início.
- RF-028 [FUNCIONAL][MUST][USUARIO] O descarte apaga as imagens e guarda só o registro: data, número da folha, página que a IA viu e motivo. Não há reaproveitamento de imagem nem de leitura: o reenvio é do zero.
- RF-029 [PRIVACIDADE][MUST][USUARIO] O descarte só conta como concluído quando todas as imagens da aplicação foram apagadas do armazenamento. Se alguma falhar, nada aparece como descartado, o sistema tenta de novo até 3 vezes, como nas outras falhas da leitura, e, esgotadas as tentativas, a aplicação fica em `erro_leitura`.
- RF-030 [PRIVACIDADE][MUST][IA_RECOMENDADO] O registro, a mensagem e o log do descarte não trazem nome de arquivo, texto lido, CPF nem nome de pessoa: só números e frases fixas.
- RF-031 [FUNCIONAL][MUST][USUARIO] O descarte vale só quando todas as folhas vieram sem QR legível, com página atribuída pela ordem e sem páginas informadas pela usuária. Com QR legível em alguma folha, ou com páginas informadas, o comportamento de hoje não muda.
- RF-032 [FUNCIONAL][MUST][USUARIO] Se a chamada à IA falhar, esgotar o tempo ou faltar cota, a aplicação não é descartada: espera e tenta de novo, como hoje.
- RF-033 [FUNCIONAL][MUST][IA_RECOMENDADO] A aplicação descartada por esta regra expõe a mensagem do descarte na resposta da API que devolve a aplicação; o descarte manual não expõe nada novo.

- RF-034 [FUNCIONAL][MUST][USUARIO] A conferência de perguntas da RN-056 continua antes do descarte: no envio sem QR, se ela acusa diferença de perguntas, a aplicação vai a `identificacao_pendente` com o aviso ERR-047, como hoje, e não é descartada. O descarte só vale quando a RN-056 não acusa diferença. O que acontece depois do Prosseguir não muda nesta tarefa.

## Critérios de aceite
- CA-107 (RF-024) Dado a versão de 3 páginas escolhida e 3 folhas sem QR, com limite de confiança 0,50 Quando a IA indica a página 3 para a folha 2 com confiança 0,90 Então a aplicação vai a `descartada`, nada é lido e a mensagem é "A folha 2 parece ser a página 3 do formulário. Confira a ordem, confira todas as folhas e envie de novo, do início."
- CA-108 (RF-025) Dado o mesmo envio Quando a IA não indica página para a folha 2, que tem perguntas Então a aplicação vai a `descartada` e a mensagem é "Não foi possível reconhecer a folha 2. Envie uma foto melhor da folha, inteira, reta, com boa luz e sem cortes, confira todas as folhas e envie de novo, do início."
- CA-109 (RF-025) Dado o mesmo envio Quando a IA reconhece a folha 2 com confiança 0,49 Então a aplicação vai a `descartada` com a mensagem de folha não reconhecida.
- CA-110 (RF-026) Dado um formulário cuja página 3 tem só 2 perguntas e um título de seção, e o envio com 3 folhas sem QR Quando a IA reconhece a folha 3 como página 3 com confiança exatamente 0,50 Então nenhuma aplicação é descartada e a leitura segue.
- CA-111 (RF-026) Dado a página 3 sem nenhuma pergunta e a IA sem indicar página para a folha 3 Quando a conferência termina Então a folha 3 vale pela ordem, sem regiões e sem leitura, e a aplicação não é descartada.
- CA-112 (RF-027) Dado as folhas 2 e 3 com erro Quando a conferência descarta Então a mensagem cita só a folha 2 e pede conferir todas as folhas.
- CA-113 (RF-028) Dado um descarte feito pela conferência Quando ele termina Então as imagens estão apagadas do armazenamento, `expurgada_em` está preenchido, o nome do arquivo está nulo, os itens ficam sem valor, as tarefas pendentes ficam canceladas e o registro tem data, número da folha, página vista e motivo.
- CA-114 (RF-028) Dado uma aplicação descartada pela conferência Quando a usuária envia as folhas de novo com outra chave de idempotência Então nasce uma aplicação nova, sem imagem nem leitura da anterior.
- CA-115 (RF-029) Dado um descarte com 2 imagens e a remoção da segunda falhando Quando o worker tenta Então a transação é desfeita, a aplicação continua `em_leitura`, nenhum registro de descarte é gravado e a tarefa conta uma falha.
- CA-116 (RF-029) Dado a remoção falhando 3 vezes seguidas Quando as tentativas se esgotam Então a aplicação fica em `erro_leitura`, sem registro de descarte.
- CA-117 (RF-029) Dado uma imagem já apagada numa tentativa anterior Quando o worker repete o descarte Então a imagem ausente conta como apagada e o descarte conclui.
- CA-118 (RF-030) Dado qualquer descarte pela conferência Quando se lê a mensagem, o registro e o log Então não há nome de arquivo, texto lido, CPF nem nome de pessoa.
- CA-119 (RF-031) Dado uma folha com QR legível e a IA indicando outra página Quando a conferência termina Então a aplicação vai a `identificacao_pendente` com ERR-004, como hoje.
- CA-120 (RF-031) Dado páginas informadas pela usuária no `identifyApplication` Quando a conferência roda Então não há descarte, como hoje.
- CA-121 (RF-032) Dado a chamada à IA falhando, esgotando o tempo ou sem cota Quando o worker processa Então a tarefa segue as retentativas ou espera a cota e a aplicação não é descartada.
- CA-122 (RF-033) Dado uma aplicação descartada pela conferência Quando a API devolve a aplicação Então vem o campo `mensagem_descarte` com a mensagem; numa descartada manualmente o campo não vem.
- CA-123 (RF-034) Dado um envio sem QR com 2 folhas em que a IA indica a página 1 nas duas e faltam as perguntas da página 2 (CA-053, exemplo 3) Quando a conferência termina Então a aplicação vai a `identificacao_pendente` com o aviso ERR-047 e não é descartada.

## Casos de erro
- ERR-049 (RF-024) a IA diverge ou não reconhece a folha no envio sem QR com a ordem valendo -> aplicação descartada com o aviso ERR-049 e a mensagem do descarte.
- ERR-050 (RF-029) falha ao apagar imagem do armazenamento -> sem descarte, nova tentativa e, esgotadas as 3, `erro_leitura`.

## Perguntas abertas
Nenhuma.

# BLOCO: design
# DESIGN: descarte pela conferência das folhas

## Componentes
- `conferirPaginas` (função pura em `apps/api/src/regras/papel-antigo.ts`) passa a devolver, além das páginas, o motivo da recusa: a primeira folha com erro (posição a partir de 1), se divergiu ou não foi reconhecida, e a página vista. Os outros usos continuam recebendo "recusada" como hoje.
- `concluirIdentificacao` (`worker.ts`) decide: se a RN-056 acusa diferença de perguntas, segue `identificacao_pendente` com ERR-047 (como hoje); senão, se todas as folhas vieram sem QR, com página gravada pela ordem e sem páginas informadas, a recusa vira descarte; senão segue `identificacao_pendente` com ERR-004.
- Função compartilhada de descarte em `dominio.ts`, extraída do `discardApplication`: expurga páginas, zera itens, cancela tarefas, grava o estado `descartada`, anonimiza o respondente anterior, grava a lista de eliminações e a auditoria, e devolve as chaves a apagar. O descarte manual passa a chamá-la sem mudar nada do que faz hoje.
- `corpoAplicacao` (`dominio.ts`) acrescenta `mensagem_descarte` só quando a aplicação está `descartada` com o aviso do ERR-049.

## Dados
- Sem coluna nova nem migração. A mensagem fica em `motivo_descarte`, que já é cifrado. O aviso da aplicação recebe o código definitivo do ERR-049 (ERR-049, já definitivo na REQ 2.18).
- O registro estruturado (folha, página vista, motivo em código curto: `divergiu` ou `nao_reconhecida`) vai nos detalhes do evento de auditoria do descarte; a data vem do evento e da lista de eliminações. Nenhum nome de arquivo, texto lido ou dado de pessoa.

## Decisões
- ADR-001 (RF-029) o descarte pela conferência apaga as imagens do armazenamento antes de gravar o estado `descartada`, dentro do tratamento da tarefa; se alguma remoção falhar, a transação é desfeita e a falha conta como falha da tarefa (mesmas retentativas, depois `erro_leitura`). Remover imagem já ausente conta como removida. Alternativas: apagar depois do commit, como no descarte manual; criar um estado intermediário "descartando". Por quê: o PO quer descarte concluído só com tudo apagado, e assim não se cria estado novo.
- ADR-002 (RF-030) mensagem em `motivo_descarte` (cifrado) e registro estruturado na auditoria, só com números e códigos curtos. Alternativas: colunas novas com migração; guardar a mensagem na auditoria. Por quê: menor mudança e sem lugar para dado pessoal.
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
- AME-001 mensagem ou registro vazando nome de arquivo ou texto lido. Mitigação: só números e frases fixas (RF-030, CA-118).
- AME-002 descarte indevido por erro da IA faz a usuária perder o envio inteiro. Mitigação: só descarta com página divergente ou confiança abaixo do limite, que não muda; a mensagem diz o que fazer.
- AME-003 imagem de dado pessoal ficando guardada depois do descarte. Mitigação: o descarte só conclui com todas as imagens apagadas (RF-029); no descarte manual isso continua como hoje.
- AME-004 outro tenant lendo a mensagem de descarte. Mitigação: `corpoAplicacao` só roda sobre aplicação do escopo do tenant, como hoje.

## Plano
1. Fazer `conferirPaginas` devolver o motivo e testar a função com os casos de divergência, página nula, confiança 0,49 e 0,50.
2. Extrair a função de descarte para `dominio.ts` e fazer o descarte manual usá-la, com os testes manuais existentes iguais.
3. No `worker.ts`, decidir entre descarte e `identificacao_pendente`, apagar as imagens antes de gravar e ligar a falha à contagem de tentativas.
4. Expor `mensagem_descarte` no `corpoAplicacao`.
5. Ajustar os testes que esperavam `identificacao_pendente` no envio sem QR com a ordem valendo e acrescentar os testes do descarte.

# BLOCO: decisoes
- D-001 nível de dado PESSOAL com Nível ELEVADO. Alternativas: SENSIVEL, recomendado pela IA porque o formulário "Saúde Idoso" pode revelar saúde. Por quê: o PO manteve PESSOAL; risco registrado: respostas de saúde tratadas como dado pessoal comum.
- D-002 tarefa avulsa, dividida em duas: esta, no servidor, e a mensagem na tela de demonstração depois. Alternativas: um pacote só; plano retroativo da feature. Por quê: o pedido passa de 6 arquivos e o PO escolheu tarefa avulsa e divisão.
- D-003 o descarte manual não muda nesta tarefa; uma imagem ainda pode ficar guardada depois de um descarte manual. Alternativas: aplicar a regra de apagar tudo também ao manual. Por quê: o PO deixou para outra tarefa.
- D-004 o limite de confiança não muda e não há detecção própria de foto ruim: foto ruim é a que a IA reconhece com confiança abaixo do limite ou não reconhece. Alternativas: medir nitidez da imagem. Por quê: o pedido define foto ruim pelo que a IA reconhece, e mudar o limite está fora do escopo.
- D-005 a normativa desta tarefa já está na REQ 2.18 e no PLANO 3.30 (CHG-030, PR normativo separado, aceito antes do código); esta tarefa só implementa e testa. Itens definitivos: RF-024, RF-025, RF-026, RF-027, RF-028, RF-029, RF-030, RF-031, RF-032, RF-033, RF-034, CA-107, CA-108, CA-109, CA-110, CA-111, CA-112, CA-113, CA-114, CA-115, CA-116, CA-117, CA-118, CA-119, CA-120, CA-121, CA-122, CA-123, ERR-049, ERR-050, RN-062. Também mudaram, e o código e os testes devem seguir o texto novo: RF-023, RN-052, RN-061, ERR-004, CA-053, CA-103, FL-001 e DEC-251. Alternativas: propagar a normativa dentro desta tarefa pelo robô. Por quê: a propagação pelo robô foi recusada duas vezes (ID provisório sem tipo definitivo e colisão com IDs já citados no REQ), com gasto de IA, e foi feita fora do robô, por código, em PR de rascunho que o PO aceita antes.
- PO RF-024, RF-025: «Se a IA reconhecer a folha como outra página, ou não a reconhecer com confiança suficiente (inclui foto ruim), a aplicação inteira é descartada.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO RF-025: «Ok» | pergunta: «Descartar e pedir foto melhor quando a IA não reconhecer uma página com poucas perguntas? (o Ok respondeu às três perguntas da mesma mensagem)»
- PO RF-026: «Página quase vazia (por exemplo, a página 3 do formulário NetLiving, com só duas perguntas e um título de seção) não pode ser descartada à toa: precisa de teste.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO RF-027: «A mensagem diz qual folha divergiu, o que a IA viu (por exemplo, "a folha 3 parece a página 4") e, em caso de foto ruim, pede uma imagem melhor.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO RF-027: «Sigo com suas recomendacoes» | pergunta: «Mais de uma folha com erro: citar só a primeira e avisar para conferir todas no reenvio? (resposta dada à mensagem com as duas perguntas da terceira leva)»
- PO RF-028: «O descarte apaga as imagens e guarda só o registro do descarte e o motivo. Não há reaproveitamento: a usuária envia de novo do zero.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO RF-028: «sim» | pergunta: «O registro do descarte pode guardar só data, folha que divergiu, página que a IA viu e motivo? (respondeu «3: sim» à lista de 3 perguntas)»
- PO RF-029: «Ok» | pergunta: «Se falhar ao apagar uma imagem, tentar 3 vezes e só contar como descartado quando apagar tudo? (o Ok respondeu às três perguntas da mesma mensagem)»
- PO RF-031: «Sim para todos» | pergunta: «O descarte vale só para envio sem QR, mantendo o comportamento de hoje com QR legível? (o Sim para todos respondeu às três perguntas da mesma mensagem)»
- PO RF-032: «Sim para todos» | pergunta: «Se a IA estiver fora do ar ou sem cota, a importação descarta? (recomendação: não; o Sim para todos respondeu às três perguntas da mesma mensagem)»
- PO RF-034: «Sim» | pergunta: «Manter o aviso de perguntas faltando (ERR-047) antes do descarte, como hoje? (o Sim respondeu à pergunta única da coordenação: seguir com o item 3 e com as recomendações dos itens 1 e 2; o texto da pergunta é o resumo da coordenação)»
- PO RF-034: «Sim» | pergunta: «Reescrever o CA-053 exemplo 5 com fotos com QR: quando a IA e o QR discordam, o envio fica guardado e a usuária pode informar as páginas, como hoje? (mesma resposta, mesma pergunta única da coordenação)»

# BLOCO: fora_de_escopo
- mostrar a mensagem do descarte na tela de demonstração (tarefa seguinte)
- remover `identifyApplication` e o código morto (parte 3)
- mudar o limite de confiança
- detectar foto ruim por conta própria, fora da confiança da IA
- aplicar a regra de apagar tudo ao descarte manual
- reaproveitar imagem ou leitura no reenvio
- o que acontece depois do Prosseguir no CA-053 exemplo 3 (continua ERR-004 por página repetida, como hoje)
~~~
