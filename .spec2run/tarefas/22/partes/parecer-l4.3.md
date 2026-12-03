## O que mudou
Esta parte prepara o banco de dados e a consulta à inteligência artificial para o novo aviso "este arquivo parece não ser do formulário escolhido". O banco passa a guardar três coisas:
- a marca de que a usuária confirmou seguir mesmo assim;
- o estado anterior da aplicação, para desfazer um acréscimo de folhas cancelado;
- o registro de cada folha descartada.

A consulta à inteligência artificial passa a devolver, para cada folha, só os códigos das perguntas que ela reconhece impressas, escolhidos da lista que o sistema enviou. Nunca devolve o que a pessoa respondeu. Os testes novos conferem que a auditoria grava só os identificadores do formulário e da versão e que, no Cancelar, as imagens são apagadas.

## Riscos que sobraram
- **Atalho de teste no código principal.** O código principal ainda tem um atalho usado só pelo simulador de testes: quando a resposta simulada não traz a lista de perguntas, o sistema monta uma sozinho. Conferi que o sistema em funcionamento real não passa por esse caminho. Mesmo assim, o atalho deveria ficar só no simulador.
- **Teste que pode não provar nada.** Um dos testes de apagamento pode passar sem conferir nada, porque não há itens lidos para verificar. Vale reforçá-lo.
- **Reversão da atualização.** Desfazer a atualização do banco apaga os registros de folhas descartadas. Depois disso, só o arquivo de eliminações guardado no disco de backup prova esses descartes. Isso deve constar no manual de operação.
- **Testes antigos ajustados.** Três testes antigos de identificação de páginas mudaram o resultado esperado. A mudança segue a decisão Q-129, aprovada pelo responsável.
- **Arquivos que não vi.** Esta é a parte 3 de 4. Não li o conteúdo das outras partes:
  - parte 1: worker de leitura, regra da divergência, log de eliminações, revisão, configuração e demonstração;
  - parte 2: serviço do Prosseguir e Cancelar, envio de folhas e bancada de testes;
  - parte 4: testes de envio e apoio aos testes.
- **Arquivos que ninguém lerá.** Três arquivos de teste grandes demais não serão lidos por nenhuma parte: os testes de resolver a divergência, os testes unitários da regra e os testes de identificação de perguntas.

## Recomendação
Nesta parte não há defeito que impeça o uso. O problema grave da rodada anterior (o local da aplicação, depois de cifrado, não cabia no campo) foi corrigido, e o que sobrou são melhorias.
RECOMENDAÇÃO: APROVAR
