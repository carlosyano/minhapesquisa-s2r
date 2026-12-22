# SPEC: Importação: mostrar a página em análise

Nível: ELEVADO
Dados: SINTETICO

## Contexto
A usuária acompanha a importação de um formulário (RF-011) numa tela que hoje mostra só o estado e o total, por exemplo "em_andamento (5 página(s))". Sem saber qual página está sendo analisada, ela não distingue uma importação em andamento de uma parada. Esta mudança expõe a página em análise na resposta de `getFormImport` e faz a tela mostrar "Analisando a página X de Y" enquanto a importação está em andamento. Os demais estados continuam como hoje.

## Requisitos
- NRF-001 [FUNCIONAL][MUST][USUARIO] A resposta de `getFormImport` passa a incluir o campo `pagina_em_analise` (inteiro, mínimo 1, máximo 50), com a página que o worker está lendo naquele momento, informado apenas no estado `em_andamento`.
- NRF-002 [FUNCIONAL][MUST][USUARIO] Enquanto a importação está em `em_andamento`, a tela de importação mostra a página em análise e o total no formato "Analisando a página X de Y", em que X é `pagina_em_analise` e Y é `total_paginas`.

## Regras de negócio
- NRN-001 Em `aguardando_cota`, a tela não mostra a página em análise: continua mostrando o estado e o total como hoje, pois a parada por cota já é informada pelo aviso ERR-003.

## Critérios de aceite
- NCA-001 (NRF-001) Dado uma importação em `em_andamento` com o worker lendo a página 2 de um envio de 5 páginas Quando a tela consulta `getFormImport` Então a resposta traz `pagina_em_analise` = 2 e `total_paginas` = 5.
- NCA-002 (NRF-001) Dado uma importação em `aguardando_cota`, `aguardando_conferencia`, `concluida`, `cancelada` ou `falhou` Quando a tela consulta `getFormImport` Então a resposta traz `pagina_em_analise` nulo.
- NCA-003 (NRF-002) Dado uma importação em `em_andamento` com `pagina_em_analise` = 2 e `total_paginas` = 5 Quando a tela exibe a situação da importação Então mostra "Analisando a página 2 de 5".
- NCA-004 (NRF-002) Dado uma importação em `aguardando_cota`, `aguardando_conferencia`, `concluida`, `cancelada` ou `falhou` Quando a tela exibe a situação da importação Então não mostra a frase "Analisando a página" e continua mostrando o estado e o total como hoje, por exemplo "aguardando_cota (5 página(s))".

## Casos de erro
- NERR-001 (NRF-001) `getFormImport` responde `em_andamento` com `pagina_em_analise` nulo (página ainda não registrada naquele instante) -> a tela mostra o estado e o total como hoje, sem a frase "Analisando a página".

## Fora do escopo
Porcentagem, tempo estimado ou barra de progresso.
Mudanças na leitura das páginas ou na ordem em que são lidas.
Mostrar em `aguardando_cota` até qual página já foi lida (a tela continua como hoje).

## Perguntas abertas
Nenhuma.
