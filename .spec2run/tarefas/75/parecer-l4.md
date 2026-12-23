## O que mudou
Ao importar um formulário, quando uma pergunta começa no fim de uma página e as opções continuam no começo da seguinte, o sistema passa a juntar as duas partes numa só pergunta, com todas as opções na ordem do original. Isso vale também quando a continuação passa por várias páginas e para a importação de papel antigo. A pergunta unida não gera aviso novo e não aparece mais como "pergunta descartada". Trechos sem enunciado e sem nada para juntar continuam sendo descartados com aviso. A instrução dada à leitura da página também foi ajustada para pedir esse tipo de trecho.

## Riscos que sobraram
- Quando a página anterior termina com uma pergunta descartada ou de tipo incerto, a continuação não é unida e é descartada como hoje. É uma decisão do projeto, mas pode surpreender.
- A pergunta unida fica maior e, na importação comum, pode ir para outra página do PDF ou sair com aviso de que não cabe.
- A conferência final com o arquivo real de 8 páginas é manual e depende de a leitura da página seguir a nova instrução. Os testes automáticos só cobrem a união.
- O registro da regra nova na REQ e no PLANO ainda precisa ser feito pelo responsável depois do merge.
- Nenhum arquivo ficou sem ser lido.

## Recomendação
A mudança é pequena, bem testada e não mexe em dado pessoal nem em segurança. Os pontos acima são ajustes finos.
RECOMENDAÇÃO: APROVAR
