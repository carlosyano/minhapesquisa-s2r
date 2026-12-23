# Relatório de riscos

## R-01.1 Melhorias da revisão: critério de "pergunta mantida" como alvo da união
Nível: C
**Em linguagem simples:** O revisor notou que o código escolhe a pergunta que recebe a continuação olhando se o tipo dela está numa lista de tipos conhecidos. O projeto descreve a regra como "a pergunta tem enunciado". Se a última pergunta da página tiver um tipo fora da lista, a continuação não é unida a ela e pode ser descartada ou unida à pergunta anterior. Falta um teste para esse caso.
**Prós de aceitar:** Os testes, a compilação e o teste de mutação passaram. O revisor aprovou a entrega e tratou isso como ajuste fino. O caso é raro, e o comportamento atual (descartar com aviso) é o mesmo de antes da mudança.
**Contras de aceitar:** Nenhuma máquina conferiu esse caso. Pode haver diferença entre o que o código faz e o que a regra diz, e uma continuação pode ser descartada ou unida à pergunta errada sem que isso esteja coberto por teste. Não sei com que frequência isso aconteceria num formulário real.

## R-01.2 Melhorias da revisão: campo padrão da continuação é perdido
Nível: C
**Em linguagem simples:** Se o trecho de continuação trouxer um "campo padrão", ele é ignorado e vale só o da pergunta de origem. Isso segue o desenho aprovado, mas não há teste que mostre esse comportamento.
**Prós de aceitar:** É coerente com a decisão de projeto (a pergunta fica como começou). O impacto provável é pequeno.
**Contras de aceitar:** Sem teste, uma mudança futura poderia alterar esse comportamento sem ninguém notar. Não há evidência de como o PO espera que esse caso funcione.

## R-01.3 Melhorias da revisão: casos sem teste (opções com complemento e alvo descartado)
Nível: C
**Em linguagem simples:** Dois casos não têm teste: opções com complemento sendo unidas, e uma continuação cuja pergunta anterior foi descartada. O código trata ambos, mas ninguém verificou por teste.
**Prós de aceitar:** Os casos principais (duas e três páginas, papel antigo, descarte sem opções, avisos inalterados) têm testes, e a mutação passou.
**Contras de aceitar:** Se o código tiver defeito nesses dois casos, ele só apareceria na prática, com um formulário real. O parecer do REVIEWER lista o segundo caso como risco restante: a continuação é descartada, o que pode surpreender o PO.

## R-02 Dado real: só varredura por padrões
Nível: C
**Em linguagem simples:** Só se procuraram padrões de CPF e e-mail nas linhas acrescentadas. Isso não garante que não haja outro tipo de dado pessoal, como nomes ou dados de saúde nos exemplos de teste.
**Prós de aceitar:** A varredura não acusou nada. A tarefa é declarada com dados sintéticos e não cria log nem campo novo.
**Contras de aceitar:** Nenhuma máquina confirmou que nomes ou outros dados nos textos de teste são fictícios. Essa verificação ficaria a cargo de uma pessoa.

## R-03 Verificações que não rodaram
Nível: C
**Em linguagem simples:** Quatro etapas não rodaram: publicação (DEPLOY), teste rápido após publicar (SMOKE), volta atrás (ROLLBACK) e licenças (LICENCAS).
**Prós de aceitar:** A mudança é pequena, não mexe no contrato da API e não cria dependência nova, então o risco de licença e de publicação parece baixo.
**Contras de aceitar:** Não há evidência de que a publicação funcione, de que dê para desfazer ou de que as licenças estejam em ordem.

## O que não foi verificado
Itens de regra NV_: **R-02** (dado real só por padrões; nomes e outros dados pessoais não foram checados por máquina) e **R-03** (DEPLOY, SMOKE, ROLLBACK e LICENCAS não rodaram). Na prática: ninguém conferiu a publicação nem a reversão, e não há garantia de ausência de dado pessoal além de CPF e e-mail.

Também não foi verificado por máquina: o comportamento real com o arquivo de 8 páginas (CA-100, conferência manual do PO), pois os testes usam um leitor sintético; e se a leitura da página de fato segue a nova instrução. Segundo o REVIEWER, o registro da regra nova na REQ e no PLANO ainda falta e é do responsável.

## Custo de não seguir adiante (estimativa da IA)
Esta é uma estimativa minha, não evidência. Sem a mudança, a importação continuaria descartando as continuações de perguntas, como nas páginas 3, 4, 6 e 7 do arquivo do PO. O pesquisador teria de corrigir à mão as opções faltantes a cada importação, com risco de erro e retrabalho. O tamanho desse custo depende de quantos formulários têm perguntas que atravessam páginas, e não tenho esse número. Adiar também não elimina os riscos acima: eles só seriam tratados depois.
