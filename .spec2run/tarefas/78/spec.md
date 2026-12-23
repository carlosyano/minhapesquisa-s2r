# SPEC: Ordem das folhas sem QR vale como número da página

Nível: ELEVADO
Dados: SENSIVEL

## Contexto
Hoje, no envio sem QR legível, a aplicação para em `identificacao_pendente` (ERR-004) e a tela pede à usuária o número de cada página, trabalho desnecessário porque ela já escolhe projeto e formulário antes do envio e conhece a ordem das folhas. A mudança faz a ordem das folhas valer como número da página, a IA passa a só conferir (e descartar a aplicação se divergir), e o envio com número de folhas diferente do total de páginas da versão é recusado antes de chamar a IA. Com QR legível, nada muda.

## Requisitos
- NRF-001 [FUNCIONAL][MUST][USUARIO] No envio (`uploadImages`) em que nenhuma folha tem QR legível, a folha na posição N do envio é tratada como a página N da versão publicada escolhida no envio.
- NRF-002 [FUNCIONAL][MUST][USUARIO] No envio sem QR legível, a versão publicada é obrigatória; sem versão escolhida o envio é recusado antes de qualquer chamada à IA.
- NRF-003 [FUNCIONAL][MUST][USUARIO] No envio sem QR legível, se o número de folhas enviadas for diferente do total de páginas (`total_paginas`) da versão escolhida, o envio é recusado antes de qualquer chamada à IA, com mensagem clara.
- NRF-004 [FUNCIONAL][MUST][IA_INFERIDO] No envio sem QR legível, a identificação por IA continua sendo feita, mas só para conferir: compara cada folha N com o layout da página N da versão e devolve, por folha, se é a página esperada, qual página parece ser e a confiança.
- NRF-005 [FUNCIONAL][MUST][IA_INFERIDO] No envio sem QR legível, quando a IA indica que uma folha é outra página, ou não reconhece a folha com confiança suficiente (inclui foto ruim), a aplicação inteira é descartada, e a mensagem informa qual folha divergiu e o que a IA viu, pedindo uma imagem melhor no caso de foto ruim.
- NRF-006 [PRIVACIDADE][MUST][USUARIO] O descarte por divergência apaga as imagens e os valores lidos, guarda apenas o registro do descarte e o motivo (um motivo novo, que identifica qual folha divergiu e o que a IA viu), e não reaproveita nenhuma folha: a usuária envia a aplicação de novo do zero.
- NRF-007 [PRIVACIDADE][MUST][USUARIO] No envio sem QR legível, as imagens e o banco ficam só no notebook e são acessados apenas pela única usuária; a única saída para terceiros é a página inteira enviada ao provedor de IA na conferência (que pode processar fora do Brasil), sem projeto, tenant nem identificador do respondente, devolvendo só o número da página e a confiança; nenhum nome, CPF, dado de saúde ou conteúdo lido é gravado em log (RN-028).
- NRF-008 [FUNCIONAL][MUST][USUARIO] A conferência não descarta uma folha que corresponde à página N correta mesmo quando a página tem poucas perguntas (por exemplo, duas perguntas e um título de seção).

## Regras de negócio
- NRN-001 Com QR legível em alguma folha, nada muda: vale o QR e as regras atuais de identificação e conferência (RN-052).
- NRN-002 Uma folha conta como não reconhecida quando a IA não indica página, indica página fora da versão, ou indica a página com confiança abaixo de `limite_confianca_localizacao` (padrão 0,50). O limite não é alterado nesta tarefa.
- NRN-003 A mensagem da recusa de contagem e a do descarte por divergência identificam a folha pela posição no envio, nunca pelo nome do arquivo, e não registram em log nome, CPF, dado de saúde nem conteúdo lido (RN-028).

## Critérios de aceite
- NCA-001 (NRF-001) Dado uma versão publicada com 2 páginas e um envio sem QR legível com 2 folhas Quando a usuária envia as folhas na ordem correta Então a folha 1 é tratada como página 1 e a folha 2 como página 2, e a aplicação segue para a leitura (`em_leitura`) sem ir a `identificacao_pendente`.
- NCA-002 (NRF-002) Dado um envio sem QR legível e sem versão escolhida Quando a usuária envia Então o envio é recusado antes de qualquer chamada à IA, nenhuma aplicação é criada e a mensagem pede para escolher a versão.
- NCA-003 (NRF-003) Dado uma versão publicada com 2 páginas Quando a usuária envia sem QR legível 3 folhas Então o envio é recusado antes de qualquer chamada à IA, nenhuma aplicação é criada e a mensagem informa o número de folhas enviado e o total de páginas da versão.
- NCA-004 (NRF-004) Dado um envio sem QR legível com as folhas na ordem correta Quando a conferência termina Então cada folha N foi comparada com o layout da página N e a aplicação não é descartada quando todas as folhas batem.
- NCA-005 (NRF-005) Dado um envio sem QR legível em que a IA indica que a folha 3 é a página 4 Quando a conferência termina Então a aplicação inteira é descartada e a mensagem diz, por exemplo, "a folha 3 parece a página 4".
- NCA-006 (NRF-005) Dado um envio sem QR legível em que a IA não reconhece uma folha com confiança suficiente (foto ruim) Quando a conferência termina Então a aplicação inteira é descartada e a mensagem identifica a folha e pede uma imagem melhor.
- NCA-007 (NRF-006) Dado um envio descartado por divergência Quando o descarte é aplicado Então as imagens e os valores lidos são apagados, fica apenas o registro do descarte com o motivo, a aplicação fica em `descartada` e nenhuma folha é reaproveitada.
- NCA-008 (NRF-007) Dado um envio sem QR legível em conferência Quando a conferência envia a página ao provedor de IA e aceita ou descarta Então a chamada não leva projeto, tenant nem identificador do respondente, devolve só número da página e confiança, e nenhum nome, CPF, dado de saúde ou conteúdo lido é gravado em log; as imagens e o banco permanecem só no notebook.
- NCA-009 (NRF-008) Dado uma versão cuja página N tem apenas duas perguntas e um título de seção Quando a usuária envia a página N correta na posição N sem QR legível Então a conferência reconhece a folha como a página N e a aplicação não é descartada.

## Casos de erro
- NERR-001 (NRF-003) Envio sem QR legível com número de folhas diferente do total de páginas da versão -> envio recusado antes de qualquer chamada à IA; nenhuma aplicação é criada; mensagem clara com o número de folhas enviado e o total de páginas da versão.
- NERR-002 (NRF-002) Envio sem QR legível e sem versão escolhida -> envio recusado antes de qualquer chamada à IA; mensagem pedindo para escolher a versão.
- NERR-003 (NRF-005) Conferência indica que uma folha é outra página -> aplicação inteira descartada (resultado assíncrono refletido no estado `descartada`, não resposta HTTP), com o motivo dizendo qual folha divergiu e o que a IA viu.
- NERR-004 (NRF-005) Conferência não reconhece uma folha com confiança suficiente (foto ruim) -> aplicação inteira descartada, com o motivo identificando a folha e pedindo uma imagem melhor.

## Fora do escopo
- Remover o endpoint `identifyApplication`, a tela antiga que pede o número das páginas e o código morto. Fatia seguinte: remoção do `identifyApplication`, da tela antiga e do código morto, depois desta tarefa.
- Mudar o limite de confiança da localização (`limite_confianca_localizacao`).
- A pergunta que atravessa páginas (issue #75).
- O comportamento com QR legível em alguma folha (não muda).
- `addApplicationPages` e `attachSignaturePage` (não mudam nesta tarefa).

## Perguntas abertas
Nenhuma.
