## O que mudou
Ao importar um formulário em papel, o sistema passa a guardar o enunciado exatamente como impresso, com o número do início ("3) Você fuma?"). O código da pergunta numerada passa a incluir o número (Q3_VOCE_FUMA). A versão importada que tem ao menos uma pergunta numerada fica marcada, e a cópia dessa versão leva a marca. Na versão marcada, o PDF e a medida de altura das perguntas saem sem o número de ordem do sistema. Versões antigas e criadas à mão não mudam.

## Riscos que sobraram
- Esta é a parte 1 de 3 da revisão. Não vi os arquivos de teste das outras partes (testes de integração da numeração, auxiliar de testes, testes unitários de layout e de numeração), então não afirmo que cobrem tudo.
- Nas versões marcadas, a instrução "Responda somente se marcou ... na pergunta N" ainda usa o número do sistema, que não aparece no PDF. A versão importada nasce sem regras de salto, mas a usuária pode criá-las depois. É uma decisão de negócio que o responsável precisa tomar.
- O código também mexeu, sem necessidade aparente, em trechos da importação que não tratam de numeração (tipos de pergunta, perguntas sim/não, campos padrão). Pela leitura, o resultado é o mesmo, mas convém conferir que os testes existentes passam.
- Um texto como "12.5 kg é seu peso?" será tratado como numerado, conforme a regra escrita.

## Recomendação
O código desta parte segue a especificação e o desenho, sem falha de segurança ou de privacidade aparente. Pode ser aprovado, com a decisão sobre as instruções de salto pendente.
RECOMENDAÇÃO: APROVAR
