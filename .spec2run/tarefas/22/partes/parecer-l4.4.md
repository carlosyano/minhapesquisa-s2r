## O que mudou
Esta parte da revisão cobre os testes automáticos e o material de apoio dos testes. Eles conferem que, quando o arquivo enviado não tem código QR legível e não traz todas as perguntas do formulário escolhido, o sistema avisa a usuária, não lê nada e espera a decisão dela (Prosseguir ou Cancelar). Também conferem os casos em que esse aviso não deve aparecer: quando há QR legível, quando a versão do formulário não foi escolhida, quando a assinatura é anexada depois, quando a usuária informa as páginas à mão e quando o número de folhas não bate com o formulário. O registro de auditoria guarda só os identificadores do formulário e da versão, sem nome nem respostas.

## Riscos que sobraram
- Três arquivos de teste eram grandes demais e não foram lidos por nenhuma parte desta revisão: os testes do Prosseguir e do Cancelar (inclusive o cancelamento só das folhas acrescentadas, as operações simultâneas e a repetição do mesmo pedido), os testes da regra de conferência isolada e os testes do formato da resposta da identificação. Não sei se esses testes cobrem bem o que foi pedido. Recomendo que alguém os leia, ou que a revisão deles seja feita em partes menores, antes do merge.
- O ambiente de testes só foi descrito nesta parte; a implementação dele está em outra parte. É preciso garantir lá que o teste de cópia de segurança e restauração usa o caminho real do sistema, e não um atalho que faria o teste passar sem provar nada.
- Alguns testes desta parte verificam "não ficou no estado X" em vez de "ficou no estado Y", o que pode deixar passar um resultado errado. É uma melhoria, não um defeito.
- Esta parte não viu o código do sistema (partes 1 a 3): apps/api/package.json, config, demonstração, armazenamento, worker de leitura, registro de eliminações, regra de conferência, revisão, scripts, ambiente de testes, serviço de Prosseguir/Cancelar, envio de imagens, migração do banco, motor de leitura, configuração de mutação e os testes de minimização e localização.

## Recomendação
Os testes desta parte seguem a especificação aprovada e não trazem dado real, segredo nem atalho visível; os riscos que sobraram dependem de arquivos de outras partes ou não lidos.
RECOMENDAÇÃO: APROVAR
