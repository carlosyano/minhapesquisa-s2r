## O que mudou
Quando a folha enviada não tem QR legível, o sistema passa a conferir se ela traz as perguntas do formulário escolhido. Se faltar alguma, o sistema avisa ("Este arquivo parece não ser do formulário escolhido") e não lê nada até a usuária escolher Prosseguir ou Cancelar. A tela de demonstração mostra os dois botões e, na revisão, uma marca dizendo que a usuária confirmou seguir com um arquivo diferente. Também foi criado um registro, fora do banco, das folhas canceladas, para que uma restauração de backup não as traga de volta. Este parecer cobre só a parte 1 de 4 da mudança.

## Riscos que sobraram
- Formulários com pergunta em grade (tabela de linhas) dariam o aviso sempre, mesmo com o arquivo certo, porque a conferência compara os códigos da grade de dois jeitos diferentes. É preciso corrigir antes do merge.
- Depois que a usuária escolhe Prosseguir, aquela aplicação nunca mais pode ser descartada. Isso quebra uma operação que já existia. É preciso corrigir antes do merge.
- Depois de restaurar um backup, a mensagem agora diz que todas as eliminações foram reaplicadas. Só as folhas canceladas por este aviso são reaplicadas: os demais dados eliminados (por exemplo, a pedido do titular) voltariam sem que o operador soubesse. A mensagem precisa continuar pedindo a reaplicação manual.
- Com o disco de backup desconectado, o registro das folhas canceladas não tem a fila de espera que o desenho previa. O registro pode se perder, e uma restauração traria a folha de volta.
- A forma de carregar o ambiente de teste foi trocada por um arquivo novo que o desenho não previa. Não há garantia de que os testes antigos continuam verificando a mesma coisa.
- Não vi as partes 2, 3 e 4. Os arquivos que não li são: apps/api/src/test-bed.ts, apps/api/src/upload/divergencia.ts, apps/api/src/upload/upload.controller.ts, as migrações 0012, packages/motor-leitura/src/index.ts, stryker.config.json e os testes. Os arquivos tests/integracao/upload/resolver-divergencia.test.ts, tests/unit/formulario-divergente.test.ts e tests/unit/identificacao-perguntas.test.ts não foram lidos por ninguém. Dependem dessas partes: o motivo do descarte não ser gravado, a resposta da inteligência artificial trazer só códigos e os campos novos estarem no contrato.

## Recomendação
Rejeitar esta parte. Há defeitos comprovados: falso aviso em formulários com grade, descarte bloqueado depois do Prosseguir e uma mensagem de restauração que pode levar dados pessoais eliminados a voltar.
RECOMENDAÇÃO: REJEITAR
