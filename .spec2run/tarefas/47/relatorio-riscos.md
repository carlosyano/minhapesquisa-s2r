# Relatório de riscos

## R-01 Plano pessoal de IA usado em automação
Nível: B
**Em linguagem simples:** Um dos papéis automatizados (o que escreveu os testes, TEST_DESIGNER) usou uma conta de IA de plano pessoal, e não uma conta empresarial. Isso pode ter implicações de contrato e de uso de dados. Nenhuma máquina conferiu essa questão. A lista indica consultar o Jurídico.
**Prós de aceitar:** Nada na evidência indica problema técnico com os testes por causa disso: os testes passaram e o teste de mutação deu OK. Os dados da tarefa são sintéticos (SPEC: "Dados: SINTETICO"), o que reduz a exposição.
**Contras de aceitar:** Não sei o que os termos do plano pessoal dizem sobre uso comercial ou retenção de dados. Se houver restrição, o projeto pode estar fora das regras do fornecedor. Só o Jurídico pode confirmar.

## R-02.1 Risco alto apontado pela revisão independente: formato de dados da tela do rascunho
Nível: B
**Em linguagem simples:** A tela de demonstração passou a ler o rascunho do formulário em outro formato (`v.conteudo.perguntas` e `v.resumo.status`, no lugar de `v.perguntas` e `v.status`). Isso só funciona se o contrato da API (`getFormVersion`) tiver exatamente essa forma. O revisor não viu o contrato nessa parte e pediu que isso fosse garantido. Se não bater, a lista do rascunho aparece vazia e o botão Publicar fica desabilitado.
**Prós de aceitar:** A máquina conferiu o contrato da API (OK), os testes (OK) e os tipos (OK). Isso sugere, mas não prova, que o formato bate. É um problema só da tela de demonstração, e a API não é afetada. O parecer final do revisor foi APROVAR.
**Contras de aceitar:** Nenhuma máquina abriu a tela real para ver se a lista aparece. O próprio revisor recomendou abrir a demonstração e conferir. Se o formato estiver errado, a demonstração fica quebrada para o fluxo de publicação.

## R-03 Teste aprovado corrigido pelo PO depois do início do código
Nível: B
**Em linguagem simples:** Depois que o código começou, o PO (carlosyano) corrigiu um teste já aprovado. A correção foi nas credenciais do banco de teste (test/test do Testcontainers). Segundo o registro, nenhuma verificação mudou.
**Prós de aceitar:** A mudança foi feita pelo próprio PO e, pelo registro, só mexeu em credenciais do banco de teste, não no que o teste confere. Os testes e o teste de mutação passaram.
**Contras de aceitar:** Alterar teste aprovado depois do início do código foge do fluxo normal (testes primeiro, sem mexer depois). Não tenho como confirmar, só pelo registro, que nada além das credenciais mudou. Esse caminho pode virar costume.

## R-04 Alteração grande
Nível: C
**Em linguagem simples:** A entrega mexe em 1725 linhas de 18 arquivos. Quanto maior a mudança, mais difícil de revisar e maior a chance de passar algo despercebido.
**Prós de aceitar:** A mudança é coerente com o pedido, que envolve banco, contrato, regras e tela. As máquinas deram OK em compilação, tipos, testes, mutação, contrato e consistência. A revisão independente foi feita e recomendou aprovar.
**Contras de aceitar:** A revisão desta última rodada viu só o arquivo da tela de demonstração. Os demais arquivos foram vistos em rodadas anteriores, segundo o parecer. Não sei se a revisão cobriu bem o conjunto.

## R-05.1 Melhoria sugerida: linha sem efeito na tela de conferência
Nível: C
**Em linguagem simples:** Na tela de demonstração há uma linha que esconde a mensagem de "importação finalizada" e que, na prática, não faz nada. O revisor disse que o achado anterior sobre isso não foi resolvido. Ele sugere remover a linha ou fazer a tela mostrar o estado final de forma explícita (critério NCA-004).
**Prós de aceitar:** Não causa erro visível. O servidor continua recusando a ação com ERR-018 e a tela mostra a mensagem por esse caminho.
**Contras de aceitar:** Pode deixar o critério NCA-004 (mostrar o estado final) coberto só de forma indireta. Código sem efeito confunde quem mantiver a tela depois.

## R-05.2 Melhoria sugerida: "Not OK" falso depois de confirmar com sucesso
Nível: C
**Em linguagem simples:** Ao confirmar, a tela mostra OK e depois recarrega a importação e a lista de formulários. Se uma dessas recargas falhar, a tela mostra "Not OK", embora o formulário já tenha sido criado.
**Prós de aceitar:** O formulário é criado corretamente no servidor. O problema é só de mensagem na tela de demonstração e exige uma falha de rede ou de servidor logo depois da confirmação.
**Contras de aceitar:** O usuário pode achar que a importação falhou e tentar de novo, ou ficar confuso. O fluxo definido pelo PO pede um aviso confiável de OK ou Not OK.

## R-05.3 Melhoria sugerida: botões não desabilitados durante a chamada
Nível: C
**Em linguagem simples:** Os botões Confirmar e Cancelar continuam ativos enquanto a chamada está em andamento. Um duplo clique envia dois pedidos.
**Prós de aceitar:** O servidor se protege com trava e conferência de estado, e o parecer diz que não cria formulário em dobro.
**Contras de aceitar:** O usuário pode ver um "Not OK" (ERR-018) logo depois de um OK. Isso causa confusão, não perda de dados.

## R-05.4 Melhoria sugerida: ERR-002 tratado como "sem permissão"
Nível: C
**Em linguagem simples:** A tela trata o erro ERR-002 como "sem permissão". O revisor não tem certeza de que o catálogo de erros diz isso e sugere conferir.
**Prós de aceitar:** O efeito é só o texto exibido na tela de demonstração. Não afeta segurança no servidor.
**Contras de aceitar:** Se ERR-002 significar outra coisa, o usuário recebe uma mensagem enganosa. Eu não conferi o catálogo e não sei qual é o significado correto.

## R-06 Vulnerabilidades de severidade baixa ou média
Nível: C
**Em linguagem simples:** A análise automática encontrou 1 problema de segurança de gravidade média e nenhum de gravidade baixa. A lista não diz qual é nem onde está.
**Prós de aceitar:** Não há problema de gravidade alta ou crítica nessa análise. A análise de segurança do código teve resultado OK e a busca por senhas e chaves também.
**Contras de aceitar:** Não sei do que se trata o achado. Há também uma falha em "dependências vulneráveis" no registro das máquinas. Não sei se as duas coisas têm relação, e a lista de riscos não traz esse item de forma separada. Convém que alguém veja os detalhes antes de aceitar.

## R-07 Dado real: só varredura por padrões
Nível: C
**Em linguagem simples:** Para checar se entrou dado pessoal real (CPF, e-mail), só se fez uma busca por padrões nas linhas acrescentadas. Essa busca acha o que parece CPF ou e-mail, mas não percebe nomes, dados de saúde ou outros dados pessoais sem formato fixo.
**Prós de aceitar:** A SPEC declara dados sintéticos e a busca por padrões não é citada como tendo achado algo.
**Contras de aceitar:** A busca não garante ausência de dado pessoal real. A tarefa lida com conteúdo lido de formulários, e o projeto proíbe dado pessoal real.

## R-08 Gasto com IA não medido
Nível: C
**Em linguagem simples:** Não houve custo informado para os papéis BUILDER, SPECIFIER e TEST_DESIGNER. Não se sabe quanto a tarefa custou em IA.
**Prós de aceitar:** Não afeta o funcionamento nem a segurança do produto.
**Contras de aceitar:** Não dá para saber o custo real nem comparar com o orçamento. Se esse padrão se repetir, o gasto total pode passar sem controle.

## R-09 Verificações que não rodaram
Nível: C
**Em linguagem simples:** Quatro verificações não rodaram: DEPLOY (publicação), SMOKE (teste rápido do sistema no ar), ROLLBACK (voltar atrás) e LICENCAS (licenças das dependências). Nada foi checado nessas áreas.
**Prós de aceitar:** Compilação, tipos, testes, mutação, contrato e segurança do código rodaram com OK. A entrega ainda não foi publicada, então ainda dá para checar essas áreas depois.
**Contras de aceitar:** Não sei se a publicação funciona, se dá para reverter, nem se as licenças das dependências são compatíveis. Há ainda uma falha em dependências vulneráveis, que convém entender antes de publicar. Esta entrega também inclui uma migração de banco (0012), e sem teste de reversão o risco de uma volta atrás difícil é maior.

## O que não foi verificado
- **R-07** (dado real: só varredura por padrões): não se verificou de fato que não há dado pessoal real. Só se procuraram formatos de CPF e e-mail. Nomes e dados de saúde poderiam passar.
- **R-08** (gasto com IA não medido): não se sabe quanto custou a tarefa em BUILDER, SPECIFIER e TEST_DESIGNER.
- **R-09** (verificações que não rodaram): DEPLOY, SMOKE, ROLLBACK e LICENCAS não foram executados. Na prática, não há evidência de que a entrega publica, funciona no ar, volta atrás ou respeita as licenças.

Além disso, o registro das máquinas mostra FALHOU em "dependências vulneráveis". Não conheço os detalhes dessa falha, e ela merece atenção antes de aceitar.

## Custo de não seguir adiante (estimativa da IA)
Esta é uma estimativa minha, não evidência. Sem esta entrega, a importação de formulário continua criando o formulário direto, sem o usuário conferir as perguntas lidas. Erros de leitura da IA só aparecem depois, no editor. O fluxo definido pelo PO (listar as perguntas, confirmar com ação explícita, avisar OK ou Not OK) ficaria sem atender. Esta fatia também é só de leitura: o passo de alterar ou remover perguntas já é adiado de qualquer forma. Atrasar ou rejeitar a entrega teria um custo moderado, de tempo e de retrabalho. Não vejo perda grave de negócio, e a decisão de seguir cabe ao PO, que pode pesar as pendências acima, em especial a falha em dependências vulneráveis e a migração de banco sem teste de reversão.
