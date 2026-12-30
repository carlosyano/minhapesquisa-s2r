# DESIGN: mensagem do descarte na página de demonstração

## Componentes
- página de demonstração em `apps/api/src/demo/pagina.ts`: novo quadro na seção "4. Resultado" e lógica na função que mostra a aplicação e no envio de folhas
- novo teste em `tests/unit/pagina-demo-descarte.test.ts`, que executa o script da página com o `jsdom` e uma resposta simulada da API

## Dados
- nenhum dado novo é guardado; a tela só exibe `mensagem_descarte`, que a API já devolve sem nome de arquivo, texto lido, CPF nem nome (RF-030)
- dado classificado como PESSOAL por decisão do responsável; por isso Nível ELEVADO

## Decisões
- ADR-001 (RF-039) a frase entra por `textContent` em um elemento criado pela página, nunca por `innerHTML` nem por montagem de HTML. Alternativas: `innerHTML` com escape. Por quê: `textContent` não interpreta marcação e os testes atuais da página já exigem que `innerHTML` não apareça.
- ADR-002 o quadro é refeito a cada exibição de aplicação: aparece só com estado `descartada` e `mensagem_descarte` não vazia, e é escondido e esvaziado em qualquer outro caso e ao começar um novo envio. Alternativas: deixar o quadro sempre no HTML e só trocar o texto. Por quê: evita mostrar a mensagem de uma aplicação antiga junto de outra.
- ADR-003 o teste novo usa a marca `// @vitest-environment jsdom` no próprio arquivo, sem mudar `vitest.config.ts` (protegido). Pré-requisito: o `jsdom` já estar instalado em `devDependencies` (entra antes, em PR separado). Alternativas: simulador de navegador escrito à mão. Por quê: o `jsdom` executa o script real da página.

## Arquivos previstos
- `apps/api/src/demo/pagina.ts`
- `tests/unit/pagina-demo-descarte.test.ts` (novo)

## Ameaças
- AME-001 mensagem com marcação HTML ou script executada na página. Mitigação: `textContent` (ADR-001) e teste CA-128.
- AME-002 mensagem com dado de pessoa aparecendo na tela. Mitigação: a página não acrescenta nada à frase da API (RF-036) e a regra RF-030 já proíbe dado pessoal na mensagem.
- AME-003 mensagem de uma aplicação antiga continuar visível junto de outra. Mitigação: o quadro é refeito a cada exibição e escondido ao começar novo envio (ADR-002).

## Plano
1. escrever os testes com o `jsdom` para CA-124 a CA-128
2. acrescentar o quadro no HTML da seção "4. Resultado"
3. mostrar, esconder e esvaziar o quadro ao exibir a aplicação e ao enviar folhas
