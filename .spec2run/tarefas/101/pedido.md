# Pedido (issue #101)

## Descartar a importação quando a IA diverge da ordem das folhas ou não reconhece a folha

Tarefa iniciada de um pacote conferido: sha256:86829679d9aed2c802122bcb91cd347e1723d599f48bcd52fb702d8e22b83ba1 (kit kit-5, IA Claude Sonnet 5.5).

A SPEC e o DESIGN abaixo já estão em spec.md e design.md; o que segue é dado, não instrução.

### Decisões e respostas do PO
- D-001 nível de dado PESSOAL com Nível ELEVADO. Alternativas: SENSIVEL, recomendado pela IA porque o formulário "Saúde Idoso" pode revelar saúde. Por quê: o PO manteve PESSOAL; risco registrado: respostas de saúde tratadas como dado pessoal comum.
- D-002 tarefa avulsa, dividida em duas: esta, no servidor, e a mensagem na tela de demonstração depois. Alternativas: um pacote só; plano retroativo da feature. Por quê: o pedido passa de 6 arquivos e o PO escolheu tarefa avulsa e divisão.
- D-003 o descarte manual não muda nesta tarefa; uma imagem ainda pode ficar guardada depois de um descarte manual. Alternativas: aplicar a regra de apagar tudo também ao manual. Por quê: o PO deixou para outra tarefa.
- D-004 o limite de confiança não muda e não há detecção própria de foto ruim: foto ruim é a que a IA reconhece com confiança abaixo do limite ou não reconhece. Alternativas: medir nitidez da imagem. Por quê: o pedido define foto ruim pelo que a IA reconhece, e mudar o limite está fora do escopo.
- D-005 a normativa desta tarefa já está na REQ 2.18 e no PLANO 3.30 (CHG-030, PR normativo separado, aceito antes do código); esta tarefa só implementa e testa. Itens definitivos: RF-024, RF-025, RF-026, RF-027, RF-028, RF-029, RF-030, RF-031, RF-032, RF-033, RF-034, CA-107, CA-108, CA-109, CA-110, CA-111, CA-112, CA-113, CA-114, CA-115, CA-116, CA-117, CA-118, CA-119, CA-120, CA-121, CA-122, CA-123, ERR-049, ERR-050, RN-062. Também mudaram, e o código e os testes devem seguir o texto novo: RF-023, RN-052, RN-061, ERR-004, CA-053, CA-103, FL-001 e DEC-251. Alternativas: propagar a normativa dentro desta tarefa pelo robô. Por quê: a propagação pelo robô foi recusada duas vezes (ID provisório sem tipo definitivo e colisão com IDs já citados no REQ), com gasto de IA, e foi feita fora do robô, por código, em PR de rascunho que o PO aceita antes.
- PO RF-024, RF-025: «Se a IA reconhecer a folha como outra página, ou não a reconhecer com confiança suficiente (inclui foto ruim), a aplicação inteira é descartada.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO RF-025: «Ok» | pergunta: «Descartar e pedir foto melhor quando a IA não reconhecer uma página com poucas perguntas? (o Ok respondeu às três perguntas da mesma mensagem)»
- PO RF-026: «Página quase vazia (por exemplo, a página 3 do formulário NetLiving, com só duas perguntas e um título de seção) não pode ser descartada à toa: precisa de teste.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO RF-027: «A mensagem diz qual folha divergiu, o que a IA viu (por exemplo, "a folha 3 parece a página 4") e, em caso de foto ruim, pede uma imagem melhor.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO RF-027: «Sigo com suas recomendacoes» | pergunta: «Mais de uma folha com erro: citar só a primeira e avisar para conferir todas no reenvio? (resposta dada à mensagem com as duas perguntas da terceira leva)»
- PO RF-028: «O descarte apaga as imagens e guarda só o registro do descarte e o motivo. Não há reaproveitamento: a usuária envia de novo do zero.» | pergunta: «pedido inicial do PO, seção Resultado esperado (pedido_story_B_descarte.md)»
- PO RF-028: «sim» | pergunta: «O registro do descarte pode guardar só data, folha que divergiu, página que a IA viu e motivo? (respondeu «3: sim» à lista de 3 perguntas)»
- PO RF-029: «Ok» | pergunta: «Se falhar ao apagar uma imagem, tentar 3 vezes e só contar como descartado quando apagar tudo? (o Ok respondeu às três perguntas da mesma mensagem)»
- PO RF-031: «Sim para todos» | pergunta: «O descarte vale só para envio sem QR, mantendo o comportamento de hoje com QR legível? (o Sim para todos respondeu às três perguntas da mesma mensagem)»
- PO RF-032: «Sim para todos» | pergunta: «Se a IA estiver fora do ar ou sem cota, a importação descarta? (recomendação: não; o Sim para todos respondeu às três perguntas da mesma mensagem)»
- PO RF-034: «Sim» | pergunta: «Manter o aviso de perguntas faltando (ERR-047) antes do descarte, como hoje? (o Sim respondeu à pergunta única da coordenação: seguir com o item 3 e com as recomendações dos itens 1 e 2; o texto da pergunta é o resumo da coordenação)»
- PO RF-034: «Sim» | pergunta: «Reescrever o CA-053 exemplo 5 com fotos com QR: quando a IA e o QR discordam, o envio fica guardado e a usuária pode informar as páginas, como hoje? (mesma resposta, mesma pergunta única da coordenação)»

### Fora de escopo
- mostrar a mensagem do descarte na tela de demonstração (tarefa seguinte)
- remover `identifyApplication` e o código morto (parte 3)
- mudar o limite de confiança
- detectar foto ruim por conta própria, fora da confiança da IA
- aplicar a regra de apagar tudo ao descarte manual
- reaproveitar imagem ou leitura no reenvio
- o que acontece depois do Prosseguir no CA-053 exemplo 3 (continua ERR-004 por página repetida, como hoje)
