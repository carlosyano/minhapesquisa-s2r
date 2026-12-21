# SPEC: Numeração do original na importação

Nível: ELEVADO
Dados: SINTETICO

## Contexto
Na importação de formulário (RF-011), a leitura pela IA gera o código da pergunta pela transformação T da RN-049, que tira a numeração do início do enunciado: hoje "3) Você fuma?" vira VOCE_FUMA, e a versão não registra se o original era numerado. O pedido do PO (CHG-026, DEC-246) manda manter a numeração impressa no enunciado e no código (Q3_VOCE_FUMA), marcar a versão importada com `numeracao_original` e gerar o PDF dessa versão sem o número de ordem do sistema. É o IMP-014, já propagado na REQ v2.14 (RF-019, RN-058, CA-089, CA-090) e no PLANO v3.29.

## Requisitos
- RF-019 [FUNCIONAL][MUST][USUARIO] Em toda importação de formulário e em todo PDF de versão com `numeracao_original = true`, o sistema grava o enunciado da pergunta como impresso, inclusive a numeração do início; gera o código da pergunta numerada como `Q` + o número + `_` + a transformação T do resto do enunciado (RN-049); marca `numeracao_original = true` na versão importada que tem ao menos uma pergunta numerada, e a cópia de versão leva a marca; e no PDF e na medida de altura (DEC-143) da versão marcada imprime cada pergunta só com o enunciado, sem o número de ordem do sistema; formulários e versões criados antes da v2.14 não mudam e nenhum erro novo é introduzido.

## Regras de negócio
- RN-058 Numeração do original na importação: (1) o enunciado importado é o texto impresso, inclusive a numeração do início (um ou mais dígitos seguidos de ".", ")" ou "-", como "3)", "12." e "4-"), e letras ("a)", "b)") não são numeração; (2) o código da pergunta cujo enunciado começa com numeração é `Q` + os dígitos + `_` + a transformação T da RN-049 sobre o resto do enunciado, com o corte em 40 caracteres, a retirada de "_" do fim e o sufixo `_2`/`_3` aplicados ao código inteiro, e com o resto vazio gera só `Q` + os dígitos; a pergunta sem numeração segue a RN-049 e os 5 campos da RN-050 mantêm os códigos da tabela; (3) a versão criada pela importação recebe `numeracao_original = true` quando ao menos uma pergunta lida tem enunciado que começa com numeração, senão `false` (padrão `false`), e a cópia de versão (`createVersion` com versão de origem) leva a marca, sem a usuária poder mudá-la nesta versão; (4) na versão com `numeracao_original = true`, o PDF (`generatePdf`) e a medida de altura da DEC-143 imprimem cada pergunta só com o enunciado, sem o número de ordem do sistema, inclusive os 5 campos da RN-050 e as perguntas sem numeração, e na versão com `false` nada muda; (5) formulários e versões criados antes da v2.14 não mudam e ficam com a marca `false`.

## Critérios de aceite
- CA-089 (RF-019) Dado que o projeto "Saúde 60+" está ativo e a usuária importa um formulário em branco com a declaração `sem_dados_reais`, e o extrator devolve, na página 1 e nessa ordem, "3) Você fuma?", "12. Qual a rotina básica do seu dia a dia?", "Estado civil:", "b) Já realizou alguma cirurgia?", "7)" e, outra vez, "3) Você fuma?", Quando a importação termina e a usuária confirma a conferência (RN-057) Então os enunciados são gravados como impresso e os códigos gerados são, respectivamente, Q3_VOCE_FUMA, Q12_QUAL_A_ROTINA_BASICA_DO_SEU_DIA_A_DI (cortado em 40), ESTADO_CIVIL, B_JA_REALIZOU_ALGUMA_CIRURGIA (letra não é numeração), Q7 e Q3_VOCE_FUMA_2, e a versão 1 tem `numeracao_original = true`.
- CA-090 (RF-019) Dado que existem as versões: uma importada com `numeracao_original = true` com NOME (enunciado "Nome completo", ordem 1) e Q3_VOCE_FUMA (enunciado "3) Você fuma?", ordem 8); uma criada à mão (`createForm`) com `numeracao_original = false` e NOME (enunciado "Nome completo", ordem 1); uma importada antes da v2.14 com `numeracao_original = false` e VOCE_FUMA (enunciado "Você fuma?", ordem 6); e uma cópia (`createVersion`) da versão importada com Q3_VOCE_FUMA na ordem 8, Quando a usuária gera o PDF de cada uma (`generatePdf`) Então o PDF imprime, respectivamente, "Nome completo", "3) Você fuma?", "1. Nome completo", "6. Você fuma?" e "3) Você fuma?" (a cópia leva a marca), e a medida de altura da DEC-143 usa o mesmo texto impresso.
- CA-045 (RF-019) Dado que o extrator devolve a pergunta impressa "3) Você fuma? ( ) Sim ( ) Não" como `sim_nao`, Quando a importação termina e a usuária confirma a conferência (RN-057) Então o código gerado é Q3_VOCE_FUMA (RN-058; era VOCE_FUMA até a v2.13) com as opções `sim` e `nao`.

## Casos de erro

## Fora do escopo
Letras ("a)", "b)") tratadas como numeração, títulos de grupo e pergunta cujo enunciado continua na página seguinte ficam para outra mudança (RN-058: letra não é numeração e segue a transformação T da RN-049). Formulários e versões criados antes da v2.14 não mudam (RN-058, item 5).

## Perguntas abertas
Nenhuma.
