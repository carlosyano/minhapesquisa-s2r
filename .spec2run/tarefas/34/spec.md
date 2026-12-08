# SPEC: Trocar título da aplicação para Gestor de Formulários de Pesquisa

Nível: ELEVADO
Dados: SINTETICO

## Contexto
A aplicação MinhaPesquisa, no modo de demonstração, exibe hoje o título "MinhaPesquisa - Modo de Demonstração" no cabeçalho da tela e na aba do navegador. O título deve passar a refletir a função da aplicação: "MinhaPesquisa - Gestor de Formulários de Pesquisa". A mudança é apenas do texto do título; nenhuma outra tela, texto, funcionalidade, regra ou comportamento é alterado.

## Requisitos
- NRF-001 [FUNCIONAL][MUST][USUARIO] A aplicação exibe o título "MinhaPesquisa - Gestor de Formulários de Pesquisa" no cabeçalho da tela e na aba do navegador.
- NRF-002 [FUNCIONAL][MUST][USUARIO] O texto "Modo de Demonstração" deixa de aparecer como título no cabeçalho da tela e na aba do navegador.
- NRF-003 [FUNCIONAL][MUST][USUARIO] A troca do título não altera nenhuma outra tela, texto, funcionalidade, regra, contrato ou comportamento da aplicação.

## Regras de negócio
- NRN-001 O título exibido é o texto exato "MinhaPesquisa - Gestor de Formulários de Pesquisa", idêntico no cabeçalho da tela e na aba do navegador.

## Critérios de aceite
- NCA-001 (NRF-001) Dado que a aplicação está em execução e a página é aberta no navegador Quando a página carrega Então o cabeçalho da tela exibe o texto "MinhaPesquisa - Gestor de Formulários de Pesquisa".
- NCA-002 (NRF-001) Dado que a aplicação está em execução e a página é aberta no navegador Quando a página carrega Então a aba do navegador exibe o título "MinhaPesquisa - Gestor de Formulários de Pesquisa".
- NCA-003 (NRF-002) Dado que a aplicação está em execução e a página é aberta no navegador Quando a página carrega Então o texto "Modo de Demonstração" não aparece no cabeçalho da tela nem na aba do navegador.
- NCA-004 (NRF-003) Dado que a aplicação está em execução e a página é aberta no navegador Quando o título é trocado Então o restante da página, as demais telas, textos, funcionalidades e o comportamento da aplicação permanecem inalterados.

## Casos de erro

## Fora do escopo
Qualquer alteração que não seja o texto do título no cabeçalho da tela e na aba do navegador: demais telas, textos, funcionalidades, regras de negócio, contrato da API, dados e comportamento. As ocorrências de "modo de demonstração" fora do título (por exemplo, em mensagens de log) permanecem inalteradas, pois o pedido pede a troca apenas do título.

## Perguntas abertas
Nenhuma.
