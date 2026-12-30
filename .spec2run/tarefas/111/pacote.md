~~~pacote
# PACOTE: Mostrar a mensagem do descarte na página de demonstração
Tipo: TAREFA
Versao: 2
Kit: kit-6
IA: Claude (Sonnet 5.5)
Base: docs/spec/REQ.md=2.20; docs/architecture/PLANO.md=3.31
Base-hash: sha256:ec8cc03f44bc4c98e49090cbe379e236efe49a2decd3b18445847da749d62de5

# BLOCO: spec
# SPEC: mensagem do descarte na página de demonstração

Nível: ELEVADO
Dados: PESSOAL

## Contexto
A leitura de resultados descarta a importação inteira quando a IA vê uma folha em outra página ou não reconhece uma folha (RF-024, RF-025, ERR-049). A API já devolve `mensagem_descarte` na aplicação descartada (RF-033, CA-122), mas a página de demonstração, única tela hoje, mostra só "Estado: descartada (aviso ERR-049)". A usuária não sabe o que fazer. Esta tarefa mostra a mensagem na seção "4. Resultado" da página de demonstração. A tela real de envio (TL-005) ainda não existe como código; o RF-040 da REQ v2.20 registra o que ela deverá mostrar.

## Requisitos
- RF-035 [FUNCIONAL][MUST][USUARIO] Quando a aplicação mostrada na página de demonstração está `descartada` e a resposta da API traz `mensagem_descarte`, a seção "4. Resultado" mostra um quadro em destaque com essa frase.
- RF-036 [FUNCIONAL][MUST][USUARIO] O quadro mostra só a frase de `mensagem_descarte`, sem nome de arquivo, sem código técnico e sem outro texto dentro dele. O "(aviso ERR-049)" continua ao lado do estado, fora do quadro.
- RF-037 [FUNCIONAL][MUST][USUARIO] O quadro continua visível enquanto a tela mostrar essa aplicação, mesmo depois de outras ações que só exibem mensagem, e some quando a usuária começa um novo envio.
- RF-038 [FUNCIONAL][MUST][USUARIO] Sem `mensagem_descarte` na resposta (aplicação em outro estado, ou descartada manualmente), o quadro não aparece.
- RF-039 [SEGURANCA][MUST][USUARIO] A frase entra na tela como texto simples, sem negrito nem link, e nunca como HTML.
- RF-040 [FUNCIONAL][SHOULD][USUARIO] A especificação registra que a tela real de envio de imagens (TL-005) também deverá mostrar a mensagem do descarte.

## Critérios de aceite
- CA-124 (RF-035) Dado a página de demonstração e uma aplicação `descartada` com `mensagem_descarte` igual a "A folha 2 parece ser a página 3 do formulário. Confira a ordem, confira todas as folhas e envie de novo, do início" Quando a tela mostra essa aplicação Então a seção "4. Resultado" tem um quadro visível com exatamente essa frase
- CA-125 (RF-036) Dado o quadro visível com a frase do descarte Quando se lê o conteúdo do quadro Então ele não contém "ERR-049" nem nome de arquivo, e o aviso ERR-049 continua ao lado do estado, fora do quadro
- CA-126 (RF-037) Dado o quadro visível Quando a tela exibe uma mensagem de falha da consulta Então o quadro continua visível; e Quando a usuária envia novas folhas Então o quadro some.
- CA-127 (RF-038) Dado uma aplicação em `em_leitura`, uma em `em_revisao` e uma `descartada` sem `mensagem_descarte` Quando a tela mostra cada uma Então o quadro não aparece, e, se estava visível, some.
- CA-128 (RF-039) Dado `mensagem_descarte` igual a "<b>folha</b> 2" Quando a tela mostra a aplicação Então o quadro exibe esse texto literal e não cria nenhum elemento `b` nem link.
- CA-129 (RF-040) Dado a REQ v2.20 Quando se lê o RF-040 Então ele cita a TL-005 e a mensagem do descarte.

## Casos de erro
- ERR-049 (RF-035) aplicação descartada pela conferência -> a tela mostra a frase no quadro e não cria erro novo; sem a frase na resposta, só o estado, como hoje

## Perguntas abertas
Nenhuma.

# BLOCO: design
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

# BLOCO: decisoes
- D-001 a tela desta tarefa é a página de demonstração. Alternativas: só a REQ e a API, sem tela. Por quê: é a única tela existente e permite ver a mensagem funcionando.
- D-002 o ERR-050 (falha ao apagar as imagens) fica fora desta tarefa. Alternativas: incluí-lo com mensagem nova. Por quê: caso raro, exige decidir o texto; vira tarefa própria.
- D-003 o quadro é um bloco fixo dentro da seção "4. Resultado", visível até o próximo envio. Alternativas: a faixa vermelha de erro, que some no primeiro clique. Por quê: a usuária precisa ler e agir com calma, e a faixa some ao primeiro clique.
- D-004 o dado continua classificado como PESSOAL (decisão anterior do responsável), por isso Nível ELEVADO. Por quê: o responsável manteve essa classificação para a leitura de resultados.
- D-005 os testes automáticos usam o `jsdom` como dependência só de teste, instalada antes em PR separado. A conferência final continua sendo a do responsável, com IA real. Alternativas: só teste de texto. Por quê: só um teste que executa o script prova que o quadro aparece e some nos estados certos.
- D-006 os itens RF-035 a RF-040 e CA-124 a CA-129 já estão na REQ v2.20 (PR normativo feito por código, sem IA); esta tarefa é só código e testes. Alternativas: normativa dentro desta tarefa. Por quê: a normativa pelo robô falhou duas vezes na tarefa anterior e custou IA sem resultado.
- D-007 o descarte pela conferência (ERR-049) e a mensagem na API (RF-033) já existem e não mudam; esta tarefa só os exibe na página. Alternativas: mudar o texto do ERR-049. Por quê: o texto foi decidido antes pelo responsável e fica fora do escopo.
- PO RF-035: «Sim» | pergunta: «Quando a aplicação é descartada e o sistema envia a mensagem, ela aparece em um quadro em destaque na seção "4. Resultado" da demonstração. Você aprova os seis requisitos, ou quer mudar algum?»
- PO RF-036: «Sim» | pergunta: «O quadro mostra só essa frase, sem nome de arquivo nem código técnico. O "(aviso ERR-049)" continua fora dele, ao lado do estado, como hoje. Você aprova os seis requisitos, ou quer mudar algum?»
- PO RF-037: «Sim» | pergunta: «O quadro continua visível após outros cliques e some quando começa um novo envio. Você aprova os seis requisitos, ou quer mudar algum?»
- PO RF-038: «Sim» | pergunta: «Sem mensagem de descarte, o quadro não aparece. Isso inclui o descarte manual. Você aprova os seis requisitos, ou quer mudar algum?»
- PO RF-039: «Sim» | pergunta: «A frase entra como texto simples, nunca como HTML. Você aprova os seis requisitos, ou quer mudar algum?»
- PO RF-040: «Sim» | pergunta: «A especificação registra que a tela real de envio também deverá mostrar essa mensagem. Você aprova os seis requisitos, ou quer mudar algum?»

# BLOCO: fora_de_escopo
- o aviso de falha ao apagar as imagens (ERR-050)
- a tela real de envio de imagens (TL-005)
- qualquer mudança no texto das mensagens do ERR-049
- mudar a tabela de páginas da seção de resultado
- instalar o `jsdom` (entra antes, em PR separado)
~~~
