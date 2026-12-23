# Relatório de riscos

## R-01.1 Risco alto da revisão: a tela não valida o tipo do número da página
Nível: B
**Em linguagem simples:** A tela pega o número da página que a API manda e o escreve direto no texto "Analisando a página X de Y", sem checar se é mesmo um número. A revisão considerou o risco baixo: o valor entra como texto simples (não como código), vem da nossa própria API, e o banco só guarda números inteiros dentro de um limite.
**Prós de aceitar:** O texto é inserido de forma que não executa código, então não há risco de ataque pela tela. O banco limita o valor a números válidos. A análise de segurança do código e os testes passaram.
**Contras de aceitar:** Se a API um dia mandar algo estranho (um erro futuro), a tela mostraria o valor sem filtrar, e pode aparecer uma frase esquisita. Nenhuma máquina conferiu esse caso na tela.

## R-01.2 Risco alto da revisão: o contrato da API não apareceu no diff revisado
Nível: B
**Em linguagem simples:** O desenho previa acrescentar o campo novo na descrição oficial da API (`contracts/openapi.yaml`). O revisor não viu essa alteração no material que recebeu e pediu confirmação. Eu também não tenho como dizer, só pelas evidências, se o arquivo foi alterado.
**Prós de aceitar:** A verificação automática do "contrato da API" passou (OK), e os testes e a checagem de tipos também. Isso sugere que o contrato e o código não estão em conflito aparente.
**Contras de aceitar:** Passar na verificação não prova que o campo foi descrito no contrato. Se não foi, quem consome a API não saberia do campo e o princípio "contrato primeiro" seria descumprido. Não sei dizer se isso aconteceu. Convém alguém abrir o arquivo e confirmar.

## R-02.1 Dívida técnica: o número da página fica gravado mesmo fora do estado "em andamento"
Nível: C
**Em linguagem simples:** O sistema guarda a página no banco e não a apaga quando a importação sai de "em andamento". Só a resposta da API esconde o número nos outros estados. Se alguém criar no futuro outra consulta que leia essa informação direto do banco, poderá mostrar um número antigo.
**Prós de aceitar:** Está de acordo com o desenho aprovado. Evita mexer em várias saídas do processo de leitura, o que reduz o risco de travar uma importação por esquecimento.
**Contras de aceitar:** Cria uma armadilha para mudanças futuras. A proteção está em um único ponto, e quem não souber dela pode quebrá-la.

## R-02.2 Dívida técnica: falta registrar a mudança nos documentos oficiais
Nível: C
**Em linguagem simples:** O campo novo existe no código, mas os documentos de requisitos e de plano e os registros de mudança ainda não o citam. Isso ficou de fora desta tarefa de propósito e deve ser feito pelo responsável depois do merge.
**Prós de aceitar:** Respeita a regra de que estes documentos são área protegida e só o responsável os altera. Permite entregar a funcionalidade sem esperar essa etapa.
**Contras de aceitar:** Até o responsável fazer isso, código e documentação ficam diferentes. Alguma verificação automática de consistência pode acusar a diferença. Se a etapa for esquecida, o campo fica sem rastreio formal.

## R-03.1 Melhoria sugerida: os testes da tela são fracos
Nível: C
**Em linguagem simples:** Os testes da tela só conferem se as frases existem no código da página. Eles não provam que a frase "Analisando a página" aparece apenas no estado certo. O revisor achou o código correto, mas um erro futuro nessa condição poderia passar sem ser notado. Esses testes já foram aprovados e, pela regra do projeto, não podem ser alterados nesta entrega.
**Prós de aceitar:** O código foi lido pelo revisor e considerado correto. O teste de mutação e os demais testes passaram. Não bloqueia a entrega.
**Contras de aceitar:** Uma regressão na condição da tela pode não ser detectada. É preciso reforçar os testes numa próxima entrega.

## R-04 Dado real: só varredura por padrões
Nível: C
**Em linguagem simples:** Procurou-se nas linhas novas qualquer coisa parecida com CPF ou e-mail e não se registrou problema nessa lista. Foi só uma busca por padrões, não uma leitura completa para achar dados pessoais de outro tipo (nomes, por exemplo).
**Prós de aceitar:** O campo novo é só um número de página. A busca por senhas e chaves também passou. A SPEC indica dados sintéticos.
**Contras de aceitar:** Nenhuma máquina garante a ausência de dados reais fora dos padrões buscados.

## R-05 Verificações que não rodaram
Nível: C
**Em linguagem simples:** Quatro verificações não rodaram: publicação (DEPLOY), teste rápido após publicar (SMOKE), volta atrás (ROLLBACK) e licenças (LICENCAS). Não sei se a mudança publica, volta atrás ou usa licenças de forma correta.
**Prós de aceitar:** A mudança é pequena e as demais verificações passaram. A migração tem arquivo de reversão previsto no desenho (não confirmado por máquina).
**Contras de aceitar:** O caminho de publicação e de reversão da nova coluna no banco não foi exercitado por estas verificações. Problemas só apareceriam ao publicar.

## O que não foi verificado
Itens de regra NV_: R-04 (varredura de dado real só por padrões) e R-05 (DEPLOY, SMOKE, ROLLBACK e LICENCAS não rodaram). Na prática: não há garantia de que a publicação, o teste pós-publicação, a reversão e as licenças funcionam. Também não há garantia de que não exista dado pessoal fora dos padrões de CPF e e-mail.

## Custo de não seguir adiante (estimativa da IA)
Esta é uma estimativa minha, não evidência. Sem a entrega, a usuária continua vendo só "em_andamento (5 página(s))" e sem saber se a importação anda ou está parada. Isso pode gerar dúvidas e cliques repetidos, mas não vejo perda grave de dados nem de dinheiro. O custo parece moderado e de conveniência. Os pontos em aberto (R-01.2 e R-02.2) podem ser resolvidos rapidamente com uma conferência do contrato e a propagação normativa, e a decisão cabe ao PO.
