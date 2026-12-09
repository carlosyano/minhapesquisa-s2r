# Relatório de riscos

## R-01 Plano pessoal de IA usado em automação
Nível: B
**Em linguagem simples:** Um dos papéis de IA desta tarefa (o TEST_DESIGNER, que escreveu o teste) rodou numa conta de plano pessoal, e não numa conta empresarial ou de API. Isso pode ter implicações nos termos de uso e no tratamento de dados. A lista indica consultar o Jurídico.
**Prós de aceitar:** A tarefa usa só dados sintéticos e texto fixo de título, sem dado pessoal. O que passou pela IA, portanto, é de baixa sensibilidade. As máquinas conferiram testes, análise de segurança e busca por segredos, e todas deram OK.
**Contras de aceitar:** Não sei se os termos do plano pessoal permitem uso em automação da empresa; nenhuma máquina conferiu isso. Se o Jurídico entender que não é permitido, haverá uma pendência contratual, e o mesmo padrão pode se repetir em tarefas futuras mais sensíveis.

## R-02.1 Melhoria sugerida pela revisão: teste mistura duas verificações
Nível: C
**Em linguagem simples:** O teste do título também confere se partes da página (marcador de dados, seções e script) continuam no lugar. Isso protege, mas mistura duas verificações num mesmo caso. Se falhar, fica menos claro qual das duas quebrou.
**Prós de aceitar:** O teste passa e funciona como proteção contra mudança acidental fora do título. Separar é só uma questão de organização.
**Contras de aceitar:** Se o teste falhar no futuro, o diagnóstico pode ser um pouco mais lento. Não há impacto no funcionamento da aplicação.

## R-02.2 Melhoria sugerida pela revisão: propagação da CHG-023 pendente
Nível: C
**Em linguagem simples:** A mudança foi registrada como CHG-023, mas a atualização da REQ, do PLANO e da matriz de rastreabilidade ainda está pendente (status "aceita, propagação pendente"). Depois do merge, é preciso pedir uma nova versão desses documentos.
**Prós de aceitar:** A mudança de código é pequena e está pronta. A pendência de documentação pode ser tratada logo em seguida, sem bloquear a entrega.
**Contras de aceitar:** Se ninguém lembrar, os documentos oficiais ficam desatualizados em relação à página. Isso pode gerar confusão em auditorias ou nas próximas tarefas.

## R-03 Dado real: só varredura por padrões
Nível: C
**Em linguagem simples:** A checagem de dado pessoal real foi só uma varredura automática por padrões de CPF e e-mail nas linhas acrescentadas. Ela acha o que tem formato de CPF ou e-mail, mas não reconhece nomes ou outros dados pessoais.
**Prós de aceitar:** A mudança é um texto fixo de título e um teste. É improvável que haja dado pessoal ali, e a varredura não achou nada.
**Contras de aceitar:** Um dado pessoal fora desses padrões não seria detectado. Eu não sei se existe algum; ninguém conferiu manualmente.

## R-04 Gasto com IA não medido
Nível: C
**Em linguagem simples:** O custo de uso de IA não foi informado para os papéis BUILDER, SPECIFIER e TEST_DESIGNER. Não dá para saber quanto esta tarefa custou.
**Prós de aceitar:** A tarefa é pequena (duas linhas e um teste), então o gasto tende a ser baixo. Isso é suposição minha, não medida.
**Contras de aceitar:** Sem medição, o gasto total não pode ser controlado nem comparado com o orçamento.

## R-05 Verificações que não rodaram
Nível: C
**Em linguagem simples:** Quatro etapas não rodaram: DEPLOY (publicação), SMOKE (teste rápido da aplicação no ar), ROLLBACK (voltar atrás) e LICENCAS (conferência de licenças de dependências). Nenhuma máquina verificou esses pontos.
**Prós de aceitar:** Nenhuma dependência nova foi adicionada, segundo o DESIGN, então licenças pouco importam aqui. A mudança é texto estático. Compilação, tipos, testes e mutação passaram.
**Contras de aceitar:** Não há prova de que a página funciona no ambiente publicado, nem de que dá para reverter sem problema. A troca de texto é simples de desfazer, mas isso não foi testado.

## O que não foi verificado
Itens de regra NV_ da lista: R-03 (dado real só por padrões), R-04 (gasto com IA não medido) e R-05 (DEPLOY, SMOKE, ROLLBACK e LICENCAS não rodaram). Na prática: não há conferência humana nem automática de dado pessoal fora dos formatos de CPF e e-mail, não se sabe o custo da IA, e a mudança não foi testada num ambiente publicado, nem o retorno à versão anterior, nem as licenças. Também não foi aberta a página num navegador real: o teste confere o texto no código, não a tela.

## Custo de não seguir adiante (estimativa da IA)
Esta é uma estimativa minha, não evidência. A mudança é só de título, e o pedido do negócio é pequeno. Se a entrega não seguir, a aplicação continua com o título antigo ("demonstração"), o que pode passar uma imagem provisória a quem usa a página. O prejuízo direto parece baixo. O custo maior de adiar seria o retrabalho de refazer o registro da CHG-023 e a pendência jurídica de R-01, que existe independentemente da decisão sobre esta entrega.
