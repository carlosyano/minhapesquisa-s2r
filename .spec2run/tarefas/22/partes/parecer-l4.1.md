## O que mudou
Quando o arquivo enviado não tem código QR legível, o sistema passa a conferir se as perguntas impressas nas folhas são as do formulário escolhido. Se faltar alguma, a aplicação fica parada com o aviso "Este arquivo parece não ser do formulário escolhido", nada é lido, e a usuária escolhe Prosseguir ou Cancelar. O Cancelar de folhas acrescentadas depois remove só essas folhas e volta a aplicação ao estado de antes. Esse descarte fica anotado num registro fora do banco, para que uma restauração de backup antigo não traga as folhas de volta. A tela de revisão mostra quando a usuária confirmou seguir com um arquivo diferente. Esta parte da revisão cobre o motor da conferência, a tela de demonstração, o descarte e a restauração do backup.

## Riscos que sobraram
- Defeito na restauração de backup: se o Cancelar removeu duas ou mais folhas de um mesmo envio, a restauração apaga por engano a versão do formulário, a data e o local da aplicação, e pode trocar o aviso. A aplicação restaurada fica diferente do que estava antes. Os testes não pegam isso porque só testam uma folha. Precisa de correção.
- O ambiente de testes foi trocado por outro sem passar pelo processo: o arquivo de testes original é protegido, e o pacote passou a usar um arquivo novo no lugar dele. O arquivo de configuração dos testes de mutação, também protegido, aparece alterado na parte 3. Quem libera arquivos protegidos é o processo ou o PO.
- Se o apagamento de uma imagem falhar no meio da restauração, a imagem (com dado de saúde) pode ficar guardada sem nenhum registro que leve a apagá-la depois.
- Pontos que dependem de outras partes, que não vi: o motivo digitado no descarte não pode ser gravado; o Cancelar pela tela nova também precisa anotar o descarte no registro fora do banco; a leitura pela IA precisa recusar respostas com texto além dos códigos das perguntas.
- Não li o conteúdo das partes 2, 3 e 4 nem dos três arquivos de teste que ficaram sem parte (resolver-divergencia, formulario-divergente unitário e identificacao-perguntas). Ninguém revisou esses três.

## Recomendação
Rejeitar esta parte: a restauração de backup pode corromper aplicações, e a troca de um arquivo protegido do ambiente de testes não foi autorizada.
RECOMENDAÇÃO: REJEITAR
