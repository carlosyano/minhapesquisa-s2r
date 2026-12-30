# Relatório de riscos

## R-01 Tratamento de dado pessoal ou sensível
Nível: B
**Em linguagem simples:** A especificação declara que esta tarefa mexe com dado classificado como pessoal. Na prática, a página só exibe a frase de orientação que a API já devolve. A página não acrescenta nada a essa frase. Pela regra RF-030, essa frase não deve ter nome, CPF nem nome de arquivo.
**Prós de aceitar:** A classificação como pessoal foi mantida de propósito pelo responsável, e a tarefa trata o dado com cuidado. A frase entra na tela como texto simples, nunca como HTML. Há um teste que confere isso com o texto "<b>folha</b> 2". As máquinas conferiram análise de segurança do código, busca por senhas e chaves, dependências vulneráveis, testes e teste de mutação, e tudo passou. O parecer do REVIEWER não achou risco de segurança.
**Contras de aceitar:** Nenhuma máquina conferiu se a frase vinda da API está livre de dado pessoal. Isso depende da regra RF-030, que fica na API e não foi alterada nem testada aqui. A lista também pede consulta ao DPO e ao Jurídico, e não há registro de que isso tenha sido feito. Eu não sei se foi.

## R-02.1 Melhoria sugerida: o quadro some antes da validação do formulário
Nível: C
**Em linguagem simples:** Quando a usuária clica em enviar, o quadro com a mensagem some logo no início. Isso acontece antes de a página checar se o formulário foi escolhido. Se faltar escolher o formulário, o envio não acontece, mas o quadro já sumiu.
**Prós de aceitar:** A regra RF-037 diz que o quadro some quando a usuária "começa um novo envio", e o comportamento é compatível com isso. O REVIEWER chamou de "detalhe menor". Este é só o comportamento da página de demonstração.
**Contras de aceitar:** A usuária pode perder a mensagem de orientação sem ter reenviado nada. Se ela ainda precisava ler a frase, não consegue mais. A revisão pede que o responsável confirme se essa é a intenção. Nenhum teste citado cobre esse caso.

## R-02.2 Melhoria sugerida: o teste do CA-125 confere pouco
Nível: C
**Em linguagem simples:** O teste que garante que o quadro não traz nome de arquivo só confere a ausência de "formulario.pdf". A revisão concluiu que isso basta, porque o quadro só recebe o texto de `mensagem_descarte`. Ela diz que não há ação necessária.
**Prós de aceitar:** A revisão independente considerou o teste suficiente. O quadro não recebe outra fonte de texto.
**Contras de aceitar:** O teste é estreito. Se no futuro o quadro passar a receber mais texto, ele pode não pegar o problema. Hoje não há consequência prática conhecida.

## R-03 Dado real: só varredura por padrões
Nível: C
**Em linguagem simples:** Foi feita uma busca automática por padrões de CPF e e-mail nas linhas acrescentadas. Essa busca acha só o que tem aquele formato. Um nome de pessoa ou outro dado real sem formato fixo passaria sem ser notado.
**Prós de aceitar:** A varredura rodou, e a lista não registra achado. Os exemplos desta tarefa são frases sintéticas de orientação, sem pessoa envolvida.
**Contras de aceitar:** Nenhuma máquina conferiu nomes nem dados de saúde nos arquivos novos. Um dado real fora dos padrões poderia ter ficado no código ou nos testes.

## R-04 Gasto com IA não medido
Nível: C
**Em linguagem simples:** Não há custo registrado para as etapas ARCHITECT e SPECIFIER. Não se sabe quanto a IA custou nessas duas etapas.
**Prós de aceitar:** Isso não afeta o funcionamento da página nem a segurança. Fica só a falta de informação sobre o gasto.
**Contras de aceitar:** O custo total da tarefa fica subestimado ou desconhecido. O controle de orçamento fica incompleto.

## R-05 Verificações que não rodaram
Nível: C
**Em linguagem simples:** Quatro verificações não rodaram: DEPLOY (publicação), SMOKE (teste rápido do sistema no ar), ROLLBACK (voltar atrás) e LICENCAS (licenças das dependências). Nada disso foi checado nesta entrega.
**Prós de aceitar:** A mudança é pequena e só mexe na página de demonstração. Os testes, a compilação, os tipos e a análise de segurança passaram. A conferência final com IA real continua com o responsável.
**Contras de aceitar:** Não se sabe se a mudança funciona depois de publicada, nem se dá para desfazê-la com segurança. Não se sabe se as licenças das dependências estão em ordem. A tarefa depende do `jsdom` como dependência de teste, e a licença dele não foi conferida por máquina.

## O que não foi verificado
Os itens de regra NV_ da lista são R-03, R-04 e R-05.
- R-03: dado real só foi procurado por padrões de CPF e e-mail. Nomes e outros dados sem formato fixo não foram conferidos por máquina.
- R-04: o gasto com IA em ARCHITECT e SPECIFIER não foi medido.
- R-05: publicação, teste rápido no ar, reversão e licenças não rodaram.

Na prática, a parte de código e testes foi conferida. A publicação e a reversão não foram, e a conferência final com IA real ainda é do responsável.

## Custo de não seguir adiante (estimativa da IA)
Esta seção é uma estimativa minha, não evidência. A decisão é do PO.

Se a entrega não seguir, a página de demonstração continua mostrando só "Estado: descartada (aviso ERR-049)". A usuária não vê o que fazer a seguir. Isso é uma perda de clareza em uma tela de demonstração. Não há indício de perda de dados nem de falha de segurança. Também fica parada a base para a futura tela real de envio (TL-005), que deverá mostrar a mesma mensagem. O custo parece moderado e limitado. Não tenho dados para estimar prazo ou valor.
