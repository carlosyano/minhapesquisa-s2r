## O que mudou
Esta parte da revisão cobre a mudança do banco de dados, o pedido feito à inteligência artificial que identifica as páginas e dois arquivos de teste. O banco passa a guardar se a usuária confirmou seguir com um arquivo diferente e o estado da aplicação antes de um acréscimo de folhas, para o Cancelar conseguir desfazê-lo. Guarda também quais perguntas foram reconhecidas em cada folha e o registro do descarte de uma folha. A inteligência artificial passa a devolver só os códigos das perguntas que reconhece na folha, escolhidos de uma lista fechada, sem valores lidos.

## Riscos que sobraram
- Defeito que impede a aprovação: o campo que guarda o local da aplicação anterior a um acréscimo de folhas é curto demais para o valor cifrado. Quando o local digitado tem mais ou menos 120 caracteres, ou menos se tiver acentos, acrescentar folhas a essa aplicação dá erro. O campo precisa ter o mesmo tamanho livre do local original.
- O programa de identificação tem um atalho feito para os testes. Quando a resposta não traz a lista de perguntas, ele preenche a lista sozinho, inclusive com todas as perguntas quando a página não foi reconhecida, e o aviso de arquivo diferente deixa de aparecer. Hoje só o caminho real exige a lista. As outras partes precisam confirmar que nenhum outro caminho de produção usa o atalho.
- Um teste de regressão já aprovado (ordem das folhas) teve o resultado esperado alterado para incluir o novo aviso. A mudança parece coerente com a regra nova, mas mudar um teste aprovado é decisão do responsável.
- Pontos menores: a checagem do banco sobre a lista de perguntas é mais frouxa que a do desenho; um teste de apagamento pode passar sem provar nada; desfazer a mudança do banco apaga registros de descarte de folhas.
- Não vi as partes 1, 2 e 4. Também ninguém leu os testes `tests/integracao/upload/resolver-divergencia.test.ts`, `tests/unit/formulario-divergente.test.ts` e `tests/unit/identificacao-perguntas.test.ts`, que ficaram grandes demais.

## Recomendação
Rejeitar esta parte até o campo do local anterior caber o valor cifrado. Como está, acrescentar folhas a uma aplicação com local longo falha.
RECOMENDAÇÃO: REJEITAR
