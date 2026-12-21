## O que mudou
Esta parte da revisão cobre apenas os testes automáticos que conferem a regra nova: ao importar um formulário, o sistema mantém a numeração impressa ("3)", "12.") no texto da pergunta e no código dela (por exemplo Q3_VOCE_FUMA), e marca a versão como "numeração do original". Os testes usam só textos inventados e conferem os exemplos do critério de aceite, o caso sem numeração e o papel antigo.

## Riscos que sobraram
Eu li somente o arquivo de testes desta parte. Não vi os arquivos das outras partes: a implementação (regras de importação, PDF, layout, controlador, migração, extrator) e os testes de integração e de layout. Esses testes só dão segurança se o código real for lido e passar na máquina. Fica também a dúvida de negócio já registrada no desenho: texto que começa com número mas não é numeração (como "12.5 kg") vira numeração pela letra da regra.

## Recomendação
Nenhum defeito encontrado nesta parte; os testes refletem a regra aprovada.
RECOMENDAÇÃO: APROVAR
