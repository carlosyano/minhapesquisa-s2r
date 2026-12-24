# SPEC: Envio sem QR: a ordem das folhas vale como número da página

Nível: ELEVADO
Dados: SENSIVEL

## Contexto
Hoje, quando o envio não tem QR legível em nenhuma folha, a ordem das folhas não importa: a identificação por IA indica qual página da versão é cada folha (DEC-171), e a aplicação para em `identificacao_pendente` (ERR-004) quando alguma folha não é reconhecida. A usuária já escolhe o projeto, o formulário e a versão antes do envio e é a responsável por enviar as folhas na ordem certa. Este pedido inverte essa regra para o caso sem QR: a folha N do envio passa a valer como página N da versão escolhida, e a identificação por IA continua rodando só para conferir, levando a `identificacao_pendente` (ERR-004) quando divergir. Se o número de folhas diferir do total de páginas da versão, o envio é recusado antes de qualquer chamada à IA, sem criar nada.

## Requisitos
- NRF-001 [FUNCIONAL][MUST][USUARIO] Sem QR legível em nenhuma folha do envio e com a versão escolhida, a folha N na ordem do envio vale como página N da versão, e a aplicação vai a `em_leitura` quando o número de folhas é igual ao `total_paginas` da versão.
- NRF-002 [FUNCIONAL][MUST][USUARIO] Sem QR legível em nenhuma folha do envio e com a versão escolhida, se o número de folhas é diferente do `total_paginas` da versão, o envio é recusado antes de qualquer chamada à IA, com mensagem informando quantas folhas foram enviadas e quantas páginas a versão tem, e nada é criado.
- NRF-003 [FUNCIONAL][MUST][USUARIO] Sem QR legível em nenhuma folha do envio, a identificação por IA continua rodando sobre cada folha; quando a página indicada pela identificação difere da página atribuída pela ordem, a aplicação vai a `identificacao_pendente` com ERR-004 e nada é lido.
- NRF-004 [PRIVACIDADE][MUST][IA_INFERIDO] A mudança não altera onde o dado fica, quem o acessa nem se sai para terceiros: as imagens das folhas continuam guardadas só no notebook, acessíveis apenas à usuária, e a identificação e a leitura continuam enviando a página inteira ao provedor de IA (terceiro) sem nome de projeto, tenant nem identificador do respondente (RN-028, RN-045, DEC-216).

## Regras de negócio
- NRN-001 A regra nova (a folha N vale como página N e a recusa por contagem) vale somente quando nenhuma folha do envio tem QR legível. Com QR legível em alguma folha, inclusive QR de outra versão ou de outro formulário, nada muda: valem o QR e as regras atuais da FL-001 e da RN-052, como hoje.
- NRN-002 Sem versão escolhida no envio, a regra nova não vale: segue o comportamento atual (`identificacao_pendente` com ERR-004), como hoje.

## Critérios de aceite
- NCA-001 (NRF-001) Dado um envio de 2 folhas sem QR legível em nenhuma delas, com a versão de 2 páginas escolhida Quando o envio termina Então a folha 1 vale como página 1, a folha 2 vale como página 2 e a aplicação vai a `em_leitura`.
- NCA-002 (NRF-001) Dado um envio de 1 folha sem QR legível, com a versão de 1 página escolhida Quando o envio termina Então a folha 1 vale como página 1 e a aplicação vai a `em_leitura`.
- NCA-003 (NRF-002) Dado um envio de 3 folhas sem QR legível em nenhuma delas, com a versão de 2 páginas escolhida Quando o envio é feito Então o envio é recusado antes de qualquer chamada à IA, com mensagem informando que foram enviadas 3 folhas e que a versão tem 2 páginas, e nenhuma aplicação é criada.
- NCA-004 (NRF-002) Dado um envio de 1 folha sem QR legível, com a versão de 2 páginas escolhida Quando o envio é feito Então o envio é recusado antes de qualquer chamada à IA, com mensagem informando 1 folha enviada e 2 páginas, e nenhuma aplicação é criada.
- NCA-005 (NRF-003) Dado um envio sem QR legível com a folha 1 atribuída à página 1 e a folha 2 à página 2 Quando a identificação por IA devolve a página 2 para a folha 1 Então a aplicação vai a `identificacao_pendente` com ERR-004 e nada é lido.
- NCA-006 (NRF-001) Dado um envio com QR legível em alguma folha Quando o envio termina Então valem o QR e as regras atuais, e a página de nenhuma folha é atribuída pela ordem do envio.
- NCA-007 (NRF-004) Dado um envio sem QR legível que vai a `em_leitura` Quando a identificação roda sobre cada folha Então a página inteira é enviada ao provedor de IA sem nome de projeto, tenant nem identificador do respondente, e as imagens continuam guardadas só no notebook, acessíveis apenas à usuária.

## Casos de erro
- NERR-001 (NRF-002) Envio sem QR legível em nenhuma folha, com a versão escolhida e número de folhas diferente do `total_paginas` da versão -> o envio é recusado antes de qualquer chamada à IA, com mensagem informando o número de folhas enviadas e o total de páginas da versão, e nada é criado.

## Fora do escopo
- Escrever REQ, PLANO, contrato da API e registros: a mudança normativa (inclusive a inversão da frase do Risco 1 da REQ) sai depois da tarefa, pelo fluxo normal (`/s2r aprovar normativa`). Nenhum arquivo normativo entra nesta tarefa.
- Mudar `addApplicationPages` e `identifyApplication`: continuam como hoje.
- Mudar o limite de confiança da localização.
- Fatia seguinte: descartar por divergência ou foto ruim (parte 2).
- Fatia seguinte: remover o fluxo antigo (parte 3).

## Perguntas abertas
Nenhuma.
