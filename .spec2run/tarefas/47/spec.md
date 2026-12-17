# SPEC: Importação de formulário com conferência do usuário

Nível: ELEVADO
Dados: SINTETICO

## Contexto
Na importação de formulário (RF-011), a leitura pela IA já cria o formulário com a versão 1 em rascunho ao fim do processamento (RN-049, DEC-132, FL-004), sem etapa de conferência da usuária. O pedido do PO acrescenta, entre a leitura e a criação, uma etapa em que o sistema lista todas as perguntas digitalizadas e os avisos da RN-049, e a usuária aceita, altera ou remove cada pergunta antes de confirmar a criação. A confirmação passa a ser ação explícita da usuária; cancelar ou sair sem confirmar descarta a estrutura lida sem criar formulário. É uma mudança normativa que será registrada como CHG na REQ, no PLANO e no contrato (OpenAPI).

## Requisitos
- NRF-001 [FUNCIONAL][MUST][USUARIO] Ao terminar a leitura de todas as páginas com ao menos uma pergunta aproveitada, a importação passa do estado `em_andamento` para o novo estado `aguardando_conferencia` e guarda a estrutura lida (perguntas, opções, linhas de matriz, faixas e avisos da RN-049), sem criar formulário nem versão.
- NRF-002 [FUNCIONAL][MUST][USUARIO] A conferência mostra, para cada pergunta lida, a página, o código, o enunciado, o tipo, a obrigatoriedade, as opções, as linhas de matriz e a faixa, e mostra os avisos da importação com a página e a posição no original.
- NRF-003 [FUNCIONAL][MUST][USUARIO] Na conferência, cada pergunta começa aceita e a usuária pode alterar o enunciado, o tipo, as opções e a obrigatoriedade, e remover a pergunta, respeitando a RN-050 e a medida de altura da DEC-143; incluir pergunta nova não é possível na conferência.
- NRF-004 [FUNCIONAL][MUST][USUARIO] A usuária confirma a importação com uma ação explícita, e o sistema cria o formulário e a versão 1 em rascunho na mesma transação de hoje (RN-049), informando OK; se a criação falhar, informa Not OK com a mensagem de erro do catálogo e mantém a importação em `aguardando_conferencia` para nova tentativa.
- NRF-005 [FUNCIONAL][MUST][USUARIO] A usuária cancela a conferência, e o sistema descarta a estrutura lida e apaga os arquivos na hora, sem criar formulário, passando a importação ao novo estado final `cancelada`.
- NRF-006 [FUNCIONAL][MUST][USUARIO] Se a usuária sair da conferência sem confirmar nem cancelar, o sistema descarta a estrutura lida ao fim da sessão (logout ou expiração) e passa a importação ao estado final `cancelada`.

## Regras de negócio
- NRN-001 Estados da FL-004 e retenção da estrutura (mudança à FL-004 e à ENT-031): `em_andamento` com todas as páginas lidas e ao menos uma pergunta aproveitada vai para `aguardando_conferencia` e não mais direto para `concluida`; `aguardando_conferencia` com confirmação da usuária cria o formulário e a versão 1 em rascunho (RN-049) e vai para `concluida`; `aguardando_conferencia` com cancelamento descarta a estrutura lida e os arquivos na hora e vai para o novo estado final `cancelada`; sair sem confirmar nem cancelar descarta a estrutura ao fim da sessão e vai para `cancelada`. A estrutura lida fica guardada somente enquanto a importação está em `aguardando_conferencia`.
- NRN-002 O que a conferência permite e o que não: a usuária altera enunciado, tipo, opções e obrigatoriedade, e remove pergunta; os 5 campos da RN-050 não podem ser removidos e mantêm tipo, obrigatoriedade, código e marcação (o sistema reaplica, DEC-145), podendo mudar só o enunciado; incluir pergunta nova fica para o editor depois da confirmação; as alterações respeitam a RN-050 e a medida de altura da DEC-143, e a gravação final aplica as regras existentes da RN-049 (opções da RN-047, sensibilidade e códigos).

## Critérios de aceite
- NCA-001 (NRF-001) Dado que a leitura de todas as páginas de uma importação terminou com ao menos uma pergunta aproveitada Quando a última página é processada Então a importação fica no estado `aguardando_conferencia`, a estrutura lida (perguntas, opções, linhas de matriz, faixas e avisos da RN-049) fica guardada e nenhum formulário nem versão é criado.
- NCA-002 (NRF-002) Dado que uma importação está em `aguardando_conferencia` com perguntas lidas e avisos da RN-049 Quando a usuária abre a conferência Então cada pergunta mostra página, código, enunciado, tipo, obrigatoriedade, opções, linhas de matriz e faixa, e cada aviso mostra a página e a posição no original.
- NCA-003 (NRF-003) Dado que uma pergunta da conferência não é um dos 5 campos da RN-050 Quando a usuária altera o enunciado, o tipo, as opções ou a obrigatoriedade Então a alteração é aplicada à estrutura guardada e passa a aparecer na conferência.
- NCA-004 (NRF-003) Dado que a usuária remove uma pergunta que não é um dos 5 campos da RN-050 Quando ela confirma a importação Então a pergunta removida não entra na versão 1 criada.
- NCA-005 (NRF-003) Dado que a usuária tenta remover um dos 5 campos da RN-050 ou alterar o seu tipo ou a sua obrigatoriedade Quando ela aplica a alteração ou confirma Então a alteração é recusada e o campo permanece com o tipo, a obrigatoriedade, o código e a marcação da RN-050.
- NCA-006 (NRF-004) Dado que a importação está em `aguardando_conferencia` e a usuária confirma Quando a criação do formulário e da versão 1 em rascunho é concluída Então a importação passa a `concluida` e a usuária recebe OK.
- NCA-007 (NRF-004) Dado que a importação está em `aguardando_conferencia` e a criação falha Quando a usuária confirma Então a importação permanece em `aguardando_conferencia`, nada é criado e a usuária recebe Not OK com a mensagem de erro do catálogo.
- NCA-008 (NRF-005) Dado que a importação está em `aguardando_conferencia` Quando a usuária cancela Então a estrutura lida é descartada e os arquivos são apagados na hora, nenhum formulário é criado e a importação passa ao estado final `cancelada`.
- NCA-009 (NRF-006) Dado que a usuária saiu da conferência sem confirmar nem cancelar Quando a sessão termina (logout ou expiração) Então a estrutura lida é descartada e a importação passa ao estado final `cancelada`.

## Casos de erro
- NERR-001 (NRF-004) Confirmar uma importação que não está em `aguardando_conferencia` (já `concluida`, `cancelada` ou `falhou`) -> a confirmação é recusada, nada é criado de novo e a usuária recebe o estado atual da importação.
- NERR-002 (NRF-004) Confirmar duas vezes (duplo clique ou reenvio) com a mesma `Idempotency-Key` e o mesmo conteúdo depois do sucesso -> devolve o mesmo resultado, sem criar um segundo formulário.
- NERR-003 (NRF-004) Reusar a `Idempotency-Key` com conteúdo diferente na confirmação -> devolve ERR-019 e nada é gravado.
- NERR-004 (NRF-005) Cancelar uma importação que já está em `concluida` -> a ação é recusada e o formulário já criado não é apagado.
- NERR-005 (NRF-003) Aplicar uma alteração que viola a RN-050 ou deixa a pergunta mais alta que a área útil da página (DEC-143) -> a alteração é recusada com a mensagem de erro do catálogo e a estrutura guardada não muda.

## Fora do escopo
Incluir pergunta nova na conferência (fica para o editor depois da confirmação, decisão 3 do PO). Alterar código, sensibilidade, página ou ordem das perguntas, as marcas da RN-050, regras de salto ou o projeto de destino na conferência; a curadoria completa continua no editor (TL-004) depois da confirmação. A publicação do formulário, que continua sendo feita no editor, e qualquer mudança nas regras de leitura do extrator (RN-049) além da etapa de conferência.

## Perguntas abertas
Nenhuma.
