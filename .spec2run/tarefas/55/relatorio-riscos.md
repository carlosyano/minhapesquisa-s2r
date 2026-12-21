# Relatório de riscos

## R-01 Plano pessoal de IA usado em automação
Nível: B
**Em linguagem simples:** Um dos papéis de IA (o TEST_DESIGNER, que escreveu os testes) usou um plano pessoal, e não um plano da empresa. Isso pode ter implicações de contrato e de uso de dados. A lista indica consultar o Jurídico.
**Prós de aceitar:** Nenhuma máquina apontou problema técnico por causa disso. Os dados da tarefa são sintéticos (SPEC: "Dados: SINTETICO"), então o dano potencial é menor.
**Contras de aceitar:** Não sei o que os termos do plano pessoal permitem. Pode haver questão contratual ou de confidencialidade que só o Jurídico responde.

## R-02.1 Mudanças fora do pedido em importacao.ts
Nível: B
**Em linguagem simples:** A revisão viu que, além da numeração, o código mexeu em outras partes da importação (tipos de pergunta, perguntas sim/não, ordem de alguns ramos). Pela leitura do revisor, o resultado é o mesmo, mas essas mudanças não estavam no pedido nem no desenho.
**Prós de aceitar:** O revisor julgou o comportamento equivalente. Os testes, a mutação e as demais verificações passaram.
**Contras de aceitar:** Mudança sem relação com o pedido pode esconder efeito não previsto que os testes não cobrem. O desenho não registra o motivo.

## R-02.2 Instrução de salto ainda usa o número do sistema
Nível: B
**Em linguagem simples:** Na versão marcada, o PDF não mostra o número de ordem do sistema. Mas a instrução "Responda somente se marcou ... na pergunta N" ainda usa esse número. A pessoa que responde o formulário não o vê e pode não saber a que pergunta a instrução se refere.
**Prós de aceitar:** A versão importada nasce sem regras de salto, então o problema só aparece se a usuária criar regras depois. O desenho já registra o ponto como dúvida de negócio (R1).
**Contras de aceitar:** A decisão de negócio ainda não foi tomada, e a revisão não achou o registro da pergunta (Q-xxx) nesta parte. Se a usuária criar salto numa versão marcada, o PDF pode ficar confuso.

## R-02.3 Provas de que a marca não muda sem querer
Nível: B
**Em linguagem simples:** O revisor da parte 1 não viu os testes e por isso não pôde confirmar que eles provam três coisas: a cópia de uma versão sem marca continua sem marca, a edição de versão não altera a marca, e o log não traz enunciados.
**Prós de aceitar:** O parecer final diz que as 3 partes foram lidas e aprovadas. O desenho prevê esses testes. Os testes e a mutação passaram.
**Contras de aceitar:** O apontamento é de visão parcial. Não consigo afirmar, pela evidência que recebi, que cada uma das três provas existe.

## R-02.4 Testes de layout dependem de nomes exportados
Nível: B
**Em linguagem simples:** Os testes de layout usam várias funções e constantes do código do PDF. Se algum nome não estiver exportado ou a função não aceitar a opção nova, o teste falharia só na execução.
**Prós de aceitar:** Os testes passaram na máquina, o que indica que esses nomes existem e funcionam.
**Contras de aceitar:** O apontamento vem da visão parcial da revisão. Os testes tipam a opção por conversão, então um erro de assinatura poderia passar despercebido em alguns casos.

## R-02.5 Testes de integração dependem de auxiliares não vistos
Nível: B
**Em linguagem simples:** Os testes de integração precisam de várias ferramentas de apoio e de uma migração que possa ser desfeita e refeita. O revisor dessa parte não viu esses arquivos.
**Prós de aceitar:** Os testes rodaram e passaram, então os auxiliares e a migração funcionam ao menos no ambiente de teste.
**Contras de aceitar:** A conferência foi só por execução. Não sei se a migração reversa foi exercida em ambiente parecido com o de produção.

## R-02.6 Contrato de exportações em importacao.ts
Nível: B
**Em linguagem simples:** Os testes exigem que o código exporte certas funções e devolva a marca também em casos especiais (campo padrão numerado, papel antigo). O revisor da parte de testes não viu o código.
**Prós de aceitar:** Os testes passaram, e a revisão da parte 1 leu o código.
**Contras de aceitar:** Os casos especiais são o tipo de detalhe que costuma falhar. Pelo que recebi, só a execução dos testes os confirma.

## R-02.7 A função transformar deve permanecer intacta
Nível: B
**Em linguagem simples:** Os testes de "4-" e "12.Você" supõem que a função `transformar` não mudou. Se ela mudasse, o código de opções e linhas das perguntas também mudaria.
**Prós de aceitar:** O desenho manda não mexer nela, e os testes passaram.
**Contras de aceitar:** Não vi o código, então não confirmo isso. Além disso, o apontamento R-02.1 mostra que o diff teve mudanças além do previsto.

## R-03 Teste antigo alterado: tests/README.md
Nível: B
**Em linguagem simples:** A IA mudou um arquivo de teste que já existia. A regra do projeto é não alterar testes aprovados, salvo quando a própria mudança normativa pede.
**Prós de aceitar:** É um arquivo de documentação dos testes, não um teste executável. É natural atualizá-lo ao acrescentar testes novos.
**Contras de aceitar:** Não sei o que foi mudado. O PO deve conferir se a alteração é só descritiva.

## R-04 Teste antigo alterado: importacao.test.ts
Nível: B
**Em linguagem simples:** O teste de importação que já existia foi alterado. O pedido manda ajustar o exemplo 3 do CA-045 para esperar `Q3_VOCE_FUMA`, então alguma mudança era esperada.
**Prós de aceitar:** O pedido e a SPEC autorizam esse ajuste (CHG-026). Os testes passaram.
**Contras de aceitar:** Não sei se a alteração ficou só nesse exemplo. Se foi além, um teste aprovado pode ter sido enfraquecido sem ninguém notar.

## R-05 Alteração grande
Nível: C
**Em linguagem simples:** Foram 1256 linhas alteradas em 15 arquivos. Parte são testes, mas o volume dificulta a revisão.
**Prós de aceitar:** Boa parte do volume é de testes. As máquinas conferiram compilação, tipos, testes, mutação e segurança.
**Contras de aceitar:** Mais linhas significam mais chance de algo escapar, como as mudanças fora do pedido do R-02.1.

## R-06.1 Dívida técnica nos testes unitários
Nível: C
**Em linguagem simples:** Um bloco de testes cobre código antigo só para a mutação e não tem relação direta com a numeração.
**Prós de aceitar:** O revisor disse que não causa dano. Não há dado pessoal real, nem alerta suprimido, nem dependência nova.
**Contras de aceitar:** Fica um teste de utilidade pequena para manter.

## R-07.1 Duas fontes da mesma marca
Nível: C
**Em linguagem simples:** A marca de numeração é calculada em mais de um lugar, e a medida de altura ignora o parâmetro e usa uma variável de fora.
**Prós de aceitar:** Funciona hoje, e as duas contas usam a mesma função.
**Contras de aceitar:** Numa mudança futura as fontes podem divergir.

## R-07.2 Marca gravada por UPDATE separado
Nível: C
**Em linguagem simples:** Na confirmação da importação, a marca é gravada num segundo passo, e não junto da criação da versão.
**Prós de aceitar:** Está na mesma transação, então o revisor não vê risco.
**Contras de aceitar:** É um pouco menos limpo e tem um passo a mais.

## R-07.3 Teste da migração sem proteção
Nível: C
**Em linguagem simples:** O teste da migração remove e recria a coluna no banco de teste compartilhado. Se falhar no meio, os testes seguintes podem rodar sem a coluna.
**Prós de aceitar:** O risco é só de teste, não de produção. Os testes passaram.
**Contras de aceitar:** Uma falha futura pode gerar erros em cascata e difíceis de entender.

## R-07.4 Constantes de layout duplicadas nos testes
Nível: C
**Em linguagem simples:** Os testes de integração repetem medidas do layout do PDF. Se o layout mudar, o teste falha com uma mensagem pouco clara.
**Prós de aceitar:** A duplicação é intencional, porque o teste só usa a interface HTTP.
**Contras de aceitar:** Manutenção mais difícil e diagnóstico pior quando falhar.

## R-07.5 Sufixo dentro dos 40 caracteres
Nível: C
**Em linguagem simples:** O teste fixa que o sufixo `_2` cabe dentro do limite de 40 caracteres do código. Isso segue a RN-058, mas exige que a implementação corte antes de sufixar.
**Prós de aceitar:** Está de acordo com a regra escrita, e os testes passaram.
**Contras de aceitar:** Se a leitura da regra pelo responsável for diferente, o teste e o código ficam errados juntos.

## R-08 Dado real: só varredura por padrões
Nível: C
**Em linguagem simples:** Só se procurou dado pessoal por padrões de CPF e e-mail nas linhas novas. Nomes e dados de saúde sem esse formato não são detectados.
**Prós de aceitar:** A SPEC declara dados sintéticos. A revisão não viu dado real e a busca por segredos passou.
**Contras de aceitar:** A varredura não garante que não há dado real fora desses padrões.

## R-09 Gasto com IA não medido
Nível: C
**Em linguagem simples:** Não há custo informado para BUILDER, SPECIFIER e TEST_DESIGNER. Não sei quanto essa entrega custou em IA.
**Prós de aceitar:** Não afeta o funcionamento nem a segurança do código.
**Contras de aceitar:** Não dá para controlar o orçamento nem comparar com outras tarefas.

## R-10 Verificações que não rodaram
Nível: C
**Em linguagem simples:** Quatro etapas não rodaram: DEPLOY, SMOKE, ROLLBACK e LICENCAS. Não se sabe se a entrega sobe e funciona no ambiente real, se dá para voltar atrás, nem se as licenças estão em dia.
**Prós de aceitar:** Testes, tipos, mutação, segurança e contrato passaram. Não há dependência nova segundo o revisor, o que reduz o risco de licença.
**Contras de aceitar:** A migração nova mexe no banco. Sem ensaio de deploy e de volta, um problema só aparece em produção.

## O que não foi verificado
- **R-08:** a busca por dado pessoal real foi só por padrões de CPF e e-mail. Outros dados pessoais, como nomes ou dados de saúde, podem ter passado sem ser vistos.
- **R-09:** o custo de IA de BUILDER, SPECIFIER e TEST_DESIGNER não foi medido.
- **R-10:** DEPLOY, SMOKE, ROLLBACK e LICENCAS não rodaram. Na prática, ninguém conferiu a subida em ambiente real, o funcionamento básico depois dela, a reversão da migração fora do teste e as licenças.

## Custo de não seguir adiante (estimativa da IA)
Esta é uma estimativa minha, não evidência. Se a entrega não seguir, o sistema continua tirando a numeração impressa dos enunciados importados. O código da pergunta continua sem o número (VOCE_FUMA), e o PDF continua com o número de ordem do sistema. O pedido do PO (CHG-026) não é atendido, e a REQ v2.14 e o PLANO v3.29 ficam descasados do código. O formulário em papel e o PDF gerado seguem diferentes na numeração, o que pode causar confusão para quem compara os dois. Não vejo perda financeira ou de segurança imediata por esperar, já que o comportamento atual é o de hoje. Os riscos de nível B, principalmente R-02.2 (a instrução de salto) e R-01 (o plano pessoal), podem justificar uma pausa curta para decidir e consultar o Jurídico.
