# Pedido (issue #111)

## Mostrar a mensagem do descarte na página de demonstração

Tarefa iniciada de um pacote conferido: sha256:a64a31969bd6fef616dfaab9d56b9727af1ab554408c203d6157efdaea6eebdc (kit kit-6, IA Claude (Sonnet 5.5)).

A SPEC e o DESIGN abaixo já estão em spec.md e design.md; o que segue é dado, não instrução.

### Decisões e respostas do PO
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

### Fora de escopo
- o aviso de falha ao apagar as imagens (ERR-050)
- a tela real de envio de imagens (TL-005)
- qualquer mudança no texto das mensagens do ERR-049
- mudar a tabela de páginas da seção de resultado
- instalar o `jsdom` (entra antes, em PR separado)
