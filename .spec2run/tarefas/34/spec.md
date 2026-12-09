# SPEC: Trocar título da aplicação para Gestor de Formulários de Pesquisa

Nível: ELEVADO
Dados: SINTETICO

## Contexto
A página do modo de demonstração, em `apps/api/src/demo/pagina.ts`, exibe hoje o título da aba como "MinhaPesquisa — demonstração" (`<title>`, linha 10) e o cabeçalho da tela como "MinhaPesquisa — modo de demonstração" (`<h1>`, linha 30), ambos com travessão. O pedido troca os dois lugares para o texto "MinhaPesquisa - Gestor de Formulários de Pesquisa" (hífen simples). A mudança é só do texto visível do título; comentários, logs e documentação que citam o "modo de demonstração" continuam como estão.

## Requisitos
- NRF-001 [FUNCIONAL][MUST][USUARIO] A aplicação exibe o título "MinhaPesquisa - Gestor de Formulários de Pesquisa" no título da aba e no cabeçalho da tela.

## Regras de negócio

## Critérios de aceite
- NCA-001 (NRF-001) Dado que a página do modo de demonstração é aberta no navegador Quando a página carrega Então o título da aba (`<title>`) é exatamente "MinhaPesquisa - Gestor de Formulários de Pesquisa" e o texto anterior "MinhaPesquisa — demonstração" não aparece mais no título da aba.
- NCA-002 (NRF-001) Dado que a página do modo de demonstração é aberta no navegador Quando a página carrega Então o cabeçalho da tela (`<h1>`) é exatamente "MinhaPesquisa - Gestor de Formulários de Pesquisa" e o texto anterior "MinhaPesquisa — modo de demonstração" não aparece mais no cabeçalho da tela.

## Casos de erro

## Fora do escopo
Qualquer texto que não seja o título da aba (`<title>`) e o cabeçalho da tela (`<h1>`) de `apps/api/src/demo/pagina.ts`: o comentário de cabeçalho do arquivo, o aviso de dados sintéticos, o CSS, o script, `main.ts`, os logs e a documentação (ARCHITECTURE.md §9), que continuam citando "modo de demonstração". Se algum teste existente confirmar o título antigo, ele pode ser atualizado apenas nesse trecho.

## Perguntas abertas
Nenhuma.
