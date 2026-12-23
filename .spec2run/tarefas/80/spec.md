# SPEC: Envio sem QR: a ordem das folhas vale como número da página

Nível: ELEVADO
Dados: SENSIVEL

## Contexto
Hoje, quando o envio não tem QR legível (por exemplo, PDF de foto de papel sem QR), a aplicação para em `identificacao_pendente` (ERR-004) e a tela pede à usuária o número de cada página; a página de cada folha é indicada pela identificação da IA (DEC-171). A usuária já escolhe o projeto e o formulário antes do envio e é a responsável por enviar as folhas na ordem certa. Esta mudança (parte 1 de 3 da #78) faz a folha N do envio valer como página N da versão escolhida, indo direto a `em_leitura`, e recusa o envio cujo número de folhas difere do total de páginas da versão, antes de qualquer chamada à IA. Com QR legível, vale o QR, como hoje. A conferência da IA e o descarte por divergência ficam na parte 2.

## Requisitos
- NRF-001 [FUNCIONAL][MUST][USUARIO] Sem QR legível (nenhuma folha do envio com QR legível de versão válida do formulário escolhido), a folha N do envio vale como página N da versão escolhida, e a aplicação nasce em `em_leitura`, sem a usuária informar o número de nenhuma página.
- NRF-002 [FUNCIONAL][MUST][USUARIO] Sem QR legível, quando o número de folhas do envio difere do total de páginas da versão escolhida, o envio é recusado antes de qualquer chamada à IA, com mensagem clara informando quantas folhas foram enviadas e quantas páginas a versão tem, e nada é criado.
- NRF-003 [PRIVACIDADE][MUST][IA_INFERIDO] A recusa por número de folhas acontece antes de qualquer chamada à IA, então nenhuma página de um envio recusado sai do notebook para o provedor; a mudança não altera onde os dados ficam (só no notebook), quem os acessa (a usuária local e o provedor de IA, nas páginas inteiras da identificação e da leitura, DEC-216) nem o envio a terceiros, e as regras RN-028, RN-045 e RN-052 continuam valendo.

## Regras de negócio
- NRN-001 Sem QR legível (nenhuma folha com QR legível de versão válida do formulário escolhido), a folha N do envio vale como página N da versão escolhida: a aplicação nasce em `em_leitura` sem pedir páginas (muda a linha 4 da tabela de criação da FL-001 e a DEC-171/DEC-196), e a identificação continua rodando só para conferir — se a IA divergir da página atribuída (indicar outra página ou não reconhecer a folha, DEC-178), a aplicação vai a `identificacao_pendente` com ERR-004, como hoje. Com número de folhas diferente do `total_paginas` da versão (ENT-006), o envio é recusado, nada é criado, antes de qualquer chamada à IA, com mensagem informando as duas contagens. Com QR legível em alguma folha, nada muda: a versão e a página vêm do QR (DEC-180, DEC-171). A conferência reforçada e o descarte automático por divergência ficam na parte 2.

## Critérios de aceite
- NCA-001 (NRF-001) Dado o projeto "Saúde Idoso" com a versão 2 do formulário "Condições de Saúde" publicada com 2 páginas e a versão escolhida, e 2 folhas sem QR legível Quando a usuária envia Então a aplicação nasce em `em_leitura`, a folha 1 fica com `numero_pagina` 1 e a folha 2 com `numero_pagina` 2, e a usuária não informa o número de nenhuma página.
- NCA-002 (NRF-002) Dado a versão de 2 páginas escolhida e 3 folhas sem QR legível Quando a usuária envia Então o envio é recusado, nenhuma aplicação é criada, e a mensagem informa 3 folhas enviadas e 2 páginas na versão.
- NCA-003 (NRF-002) Dado a versão de 3 páginas escolhida e 2 folhas sem QR legível Quando a usuária envia Então o envio é recusado com a mensagem informando 2 folhas enviadas e 3 páginas na versão.
- NCA-004 (NRF-001) Dado 2 folhas sem QR legível para a versão de 2 páginas e a IA que indica que a folha 1 não é a página 1 (diverge da atribuída) Quando a identificação termina Então a aplicação vai a `identificacao_pendente` com ERR-004 e nada é lido (comportamento de hoje; o descarte automático fica na parte 2).
- NCA-005 (NRF-001) Dado 2 folhas com QR legível da versão 2 (páginas 1 e 2) Quando a usuária envia Então a versão e a página de cada folha vêm do QR, como hoje, sem aplicar a regra da folha N = página N.
- NCA-006 (NRF-003) Dado um envio recusado por número de folhas diferente do total da versão Quando o envio é recusado Então nenhuma página daquele envio é enviada ao provedor de IA e nenhum dado sai do notebook.

## Casos de erro
- NERR-001 (NRF-002) Envio sem QR legível com número de folhas diferente do total de páginas da versão escolhida -> o envio é recusado, nada é criado, a mensagem informa quantas folhas foram enviadas e quantas páginas a versão tem, e nenhuma chamada à IA é feita.

## Fora do escopo
Fatia seguinte (parte 2): a conferência da IA e o descarte automático por divergência ou foto ruim; nesta parte, a divergência continua indo a `identificacao_pendente` (ERR-004). Fatia seguinte (parte 3): remover `identifyApplication`, a tela antiga e o código morto. Mudar o limite de confiança da localização (DEC-178). O `addApplicationPages` (acrescentar páginas a uma aplicação em pendência) e o `identifyApplication` continuam como hoje; esta mudança vale para o envio inicial (`uploadImages`).

## Perguntas abertas
Nenhuma.
