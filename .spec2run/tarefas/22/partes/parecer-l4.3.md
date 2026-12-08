## O que mudou
Esta parte prepara o terreno para o aviso de "arquivo diferente do formulário escolhido". O banco ganha os campos para guardar o aviso, a escolha da usuária e o registro de folhas descartadas. A leitura da imagem passa a devolver, por folha, quais perguntas do formulário foram reconhecidas, em formato fechado, sem valores lidos nem dados pessoais. Também há testes que conferem que só códigos e enunciados saem para a IA e que o registro de auditoria guarda só dois identificadores.

## Riscos que sobraram
- Não vi as outras três partes (regras do aviso, telas e rotas, envio e testes de upload). A decisão de quando o aviso aparece e o apagamento de imagens no Cancelar dependem delas.
- Não vi se o campo do aviso já aceita o novo código ERR-047 em migração anterior; se não aceitar, o aviso não seria gravado. Convém confirmar.
- Quando a IA não devolve a lista de perguntas, o modo de teste preenche por conta própria. Em produção isso não ocorre, mas o padrão deveria ser mais restritivo.
- A reversão da migração apaga registros de descarte de folha: use só em manutenção.

## Recomendação
Esta parte está correta e protege os dados de saúde. Aprovar, desde que as outras partes também sejam aprovadas.
RECOMENDAÇÃO: APROVAR
