## O que mudou
Esta parte traz só testes. Eles conferem que, ao importar um formulário, a numeração impressa ("3)", "12.") fica no texto da pergunta e no código dela. Conferem também que a versão importada com numeração é marcada, que a cópia dessa versão leva a marca e que o PDF dela sai sem o número de ordem do sistema. Versões antigas e criadas à mão continuam como eram.

## Riscos que sobraram
Eu vi apenas os testes (parte 2 de 3). Não vi o código do sistema (parte 1) nem os testes de regras de código (parte 3); quem revisa essas partes confirma que o código cumpre o que os testes pedem. Os testes dependem de auxiliares de teste que não vi. Um teste da migração mexe no banco de teste sem proteção: se falhar no meio, pode derrubar testes seguintes. É risco só de teste, não de produção.

## Recomendação
Os testes cobrem os critérios pedidos e não achei defeito nesta parte.
RECOMENDAÇÃO: APROVAR
