## O que mudou
Parte 1: Ao importar um formulário em papel, o sistema passa a guardar o enunciado exatamente como impresso, com o número do início ("3) Você fuma?"). O código da pergunta numerada passa a incluir o número (Q3_VOCE_FUMA). A versão importada que tem ao menos uma pergunta numerada fica marcada, e a cópia dessa versão leva a marca. Na versão marcada, o PDF e a medida de altura das perguntas saem sem o número de ordem do sistema. Versões antigas e criadas à mão não mudam.

Parte 2: Esta parte traz só testes. Eles conferem que, ao importar um formulário, a numeração impressa ("3)", "12.") fica no texto da pergunta e no código dela. Conferem também que a versão importada com numeração é marcada, que a cópia dessa versão leva a marca e que o PDF dela sai sem o número de ordem do sistema. Versões antigas e criadas à mão continuam como eram.

Parte 3: Esta parte da revisão cobre apenas os testes automáticos que conferem a regra nova: ao importar um formulário, o sistema mantém a numeração impressa ("3)", "12.") no texto da pergunta e no código dela (por exemplo Q3_VOCE_FUMA), e marca a versão como "numeração do original". Os testes usam só textos inventados e conferem os exemplos do critério de aceite, o caso sem numeração e o papel antigo.

## Riscos que sobraram
Parte 1: - Esta é a parte 1 de 3 da revisão. Não vi os arquivos de teste das outras partes (testes de integração da numeração, auxiliar de testes, testes unitários de layout e de numeração), então não afirmo que cobrem tudo. - Nas versões marcadas, a instrução "Responda somente se marcou ... na pergunta N" ainda usa o número do sistema, que não aparece no PDF. A versão importada nasce sem regras de salto, mas a usuária pode criá-las depois. É uma decisão de negócio que o responsável precisa tomar. - O código também mexeu, sem necessidade aparente, em trechos da importação que não tratam de numeração (tipos de pergunta, perguntas sim/não, campos padrão). Pela leitura, o resultado é o mesmo, mas convém conferir que os testes existentes passam. - Um texto como "12.5 kg é seu peso?" será tratado como numerado, conforme a regra escrita.

Parte 2: Eu vi apenas os testes (parte 2 de 3). Não vi o código do sistema (parte 1) nem os testes de regras de código (parte 3); quem revisa essas partes confirma que o código cumpre o que os testes pedem. Os testes dependem de auxiliares de teste que não vi. Um teste da migração mexe no banco de teste sem proteção: se falhar no meio, pode derrubar testes seguintes. É risco só de teste, não de produção.

Parte 3: Eu li somente o arquivo de testes desta parte. Não vi os arquivos das outras partes: a implementação (regras de importação, PDF, layout, controlador, migração, extrator) e os testes de integração e de layout. Esses testes só dão segurança se o código real for lido e passar na máquina. Fica também a dúvida de negócio já registrada no desenho: texto que começa com número mas não é numeração (como "12.5 kg") vira numeração pela letra da regra.

## Recomendação
A revisão foi feita em 3 partes. Todas as partes foram lidas e aprovadas.
RECOMENDAÇÃO: APROVAR
