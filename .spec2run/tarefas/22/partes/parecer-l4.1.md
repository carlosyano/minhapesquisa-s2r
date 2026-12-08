## O que mudou
Quando alguém envia um arquivo sem QR legível e ele não traz todas as perguntas do formulário escolhido, o sistema passa a parar e avisar, sem ler nada. A pessoa escolhe entre Prosseguir e Cancelar. O sistema também passa a registrar, num arquivo fora do banco, o descarte de folhas feito no Cancelar. Se o banco for restaurado de um backup antigo, essas folhas não voltam. A auditoria dos três eventos guarda só os identificadores do formulário e da versão, sem dado pessoal.

## Riscos que sobraram
Esta revisão cobre só a parte 1 de 4. Não vi os arquivos de envio, de resolução do aviso, do banco de dados, do motor de leitura nem os testes (partes 2, 3 e 4): `test-bed.ts`, `divergencia.ts`, `upload.controller.ts`, as migrações `0012`, `motor-leitura/src/index.ts`, `stryker.config.json` e os arquivos de teste. Também não vi três arquivos de teste grandes, que ninguém vai ler. Três pontos dependem dessas partes: o contrato precisa declarar os campos novos da resposta; a troca do arquivo de apoio aos testes não pode mudar o que a mutação mede; e a limpeza do pedido pendente precisa impedir que um Cancelar apague folhas erradas.

## Recomendação
Nenhum defeito provado nos arquivos desta parte; os pontos acima ficam como risco médio para as outras partes confirmarem.
RECOMENDAÇÃO: APROVAR
