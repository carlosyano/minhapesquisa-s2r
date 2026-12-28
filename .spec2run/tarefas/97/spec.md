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
