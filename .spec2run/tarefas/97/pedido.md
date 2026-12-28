# Pedido (issue #97)

## Descartar a importação quando a IA diverge da ordem das folhas ou não reconhece a folha

Tarefa iniciada de um pacote conferido: sha256:f693b9ad54b58b8bb4187d08af2fba070335ed02c75d72c8c4d0bc21d1894271 (kit kit-4, IA Claude Sonnet 5.5).

A SPEC e o DESIGN abaixo já estão em spec.md e design.md; o que segue é dado, não instrução.

### Mudança normativa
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

### Decisões e respostas do PO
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

### Fora de escopo
- mostrar a mensagem do descarte na tela de demonstração (tarefa seguinte)
- remover `identifyApplication` e o código morto (parte 3)
- mudar o limite de confiança
- detectar foto ruim por conta própria, fora da confiança da IA
- aplicar a regra de apagar tudo ao descarte manual
- reaproveitar imagem ou leitura no reenvio
- o que acontece depois do Prosseguir no CA-053 exemplo 3 (continua ERR-004 por página repetida, como hoje)
