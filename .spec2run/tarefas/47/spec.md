# SPEC: Importação de formulário com conferência do usuário

Nível: ELEVADO
Dados: SINTETICO

## Contexto
Na importação de formulário (RF-011), a leitura pela IA já cria o formulário com a versão 1 em rascunho ao fim do processamento (RN-049, DEC-132, FL-004), sem etapa de conferência do usuário. O pedido do PO acrescenta, entre a leitura e a criação, uma etapa em que o sistema lista, em modo somente leitura, todas as perguntas digitalizadas e os avisos da RN-049, e o usuário confirma a criação com uma ação explícita ou cancela. Cancelar ou sair sem confirmar descarta a estrutura lida sem criar formulário. É uma mudança normativa a registrar como CHG na REQ, no PLANO e no contrato (OpenAPI).

## Requisitos
- NRF-001 [FUNCIONAL][MUST][USUARIO] Ao terminar a leitura de todas as páginas com ao menos uma pergunta aproveitada, a importação passa do estado `em_andamento` para o novo estado `aguardando_conferencia` e guarda a estrutura lida (perguntas, opções, linhas de matriz, faixas e avisos da RN-049), sem criar formulário nem versão.
- NRF-002 [FUNCIONAL][MUST][USUARIO] A conferência mostra em modo somente leitura, para cada pergunta lida, a página, o código, o enunciado, o tipo, a obrigatoriedade, as opções, as linhas de matriz e a faixa, e mostra os avisos da importação com a página e a posição no original; opções, linhas de matriz e faixa aparecem vazios quando a pergunta não os tem, e a tela tem os estados carregando, erro ao carregar, sem permissão e importação já finalizada.
- NRF-004 [FUNCIONAL][MUST][USUARIO] O usuário confirma a importação com uma ação explícita, e o sistema cria o formulário e a versão 1 em rascunho na mesma transação de hoje (RN-049, RN-050), informando OK; se a criação falhar, informa Not OK com a mensagem do erro do catálogo (ERR-001 para validação, ERR-044 para falha da importação) e mantém a importação em `aguardando_conferencia` para nova tentativa; a confirmação exige `Idempotency-Key` como as demais mutações, e o reuso com conteúdo diferente devolve ERR-019.
- NRF-005 [FUNCIONAL][MUST][USUARIO] O usuário cancela a conferência, e o sistema descarta a estrutura lida e apaga os arquivos na hora, sem criar formulário, passando a importação ao novo estado final `cancelada`.
- NRF-006 [FUNCIONAL][MUST][IA_INFERIDO] Se o usuário sair da conferência sem confirmar nem cancelar, o sistema descarta a estrutura lida ao fim da sessão (logout ou expiração da RN-048) e passa a importação ao estado final `cancelada`.
- NRF-007 [SEGURANCA][MUST][IA_INFERIDO] Ver, confirmar ou cancelar a estrutura lida exige sessão válida e uma importação existente em `aguardando_conferencia` do projeto da operação; importação inexistente, de outro projeto ou em estado final é recusada e nada é alterado.
- NRF-008 [PRIVACIDADE][MUST][IA_INFERIDO] A estrutura lida e os arquivos ficam guardados somente enquanto a importação está em `aguardando_conferencia`; no cancelamento ou no fim da sessão saem de fato do armazenamento, e nenhuma pergunta, enunciado ou aviso aparece em log, métrica ou mensagem de erro (RN-028), nem vira cópia permanente em backup ou fila.

## Regras de negócio
- NRN-001 Estados da FL-004 (mudança à FL-004 e à ENT-031): `em_andamento` com todas as páginas lidas e ao menos uma pergunta aproveitada vai para `aguardando_conferencia`, e não mais direto para `concluida`; `em_andamento` sem nenhuma pergunta aproveitada continua indo a `falhou` (ERR-044), sem conferência. `aguardando_conferencia` com confirmação cria o formulário e a versão 1 em rascunho (RN-049, RN-050) e vai para `concluida`; com cancelamento descarta a estrutura lida e os arquivos na hora e vai para o novo estado final `cancelada`; sair sem confirmar nem cancelar descarta a estrutura ao fim da sessão (RN-048) e vai para `cancelada`. A estrutura lida fica guardada somente enquanto a importação está em `aguardando_conferencia`.

## Critérios de aceite
- NCA-001 (NRF-001) Dado que a leitura de todas as páginas de uma importação terminou com ao menos uma pergunta aproveitada Quando a última página é processada Então a importação fica no estado `aguardando_conferencia`, a estrutura lida (perguntas, opções, linhas de matriz, faixas e avisos da RN-049) fica guardada e nenhum formulário nem versão é criado.
- NCA-002 (NRF-001) Dado que a leitura de todas as páginas terminou sem nenhuma pergunta aproveitada Quando a última página é processada Então a importação vai a `falhou` com ERR-044, o arquivo é apagado e nenhum formulário é criado, sem etapa de conferência.
- NCA-003 (NRF-002) Dado que uma importação está em `aguardando_conferencia` com perguntas lidas e avisos da RN-049 Quando o usuário abre a conferência Então cada pergunta mostra página, código, enunciado, tipo, obrigatoriedade, opções, linhas de matriz e faixa, e cada aviso mostra a página e a posição no original, com opções, linhas de matriz e faixa vazios quando a pergunta não os tem.
- NCA-004 (NRF-002) Dado que o usuário abre a conferência de uma importação em `concluida`, `cancelada` ou `falhou` Quando a tela carrega Então ela mostra o estado final da importação e não mostra a conferência; com erro ao carregar mostra uma mensagem de erro, e sem sessão válida a abertura é recusada (NRF-007).
- NCA-009 (NRF-004) Dado que a importação está em `aguardando_conferencia` e o usuário confirma Quando a criação do formulário e da versão 1 em rascunho é concluída Então a importação passa a `concluida` e o usuário recebe OK.
- NCA-010 (NRF-004) Dado que a importação está em `aguardando_conferencia` e a criação falha Quando o usuário confirma Então a importação permanece em `aguardando_conferencia`, nada é criado e o usuário recebe Not OK com a mensagem do erro do catálogo (ERR-001 ou ERR-044).
- NCA-011 (NRF-004) Dado que o usuário confirma duas vezes com a mesma `Idempotency-Key` e o mesmo conteúdo Quando a segunda confirmação chega depois do sucesso Então o sistema devolve o mesmo resultado, sem criar um segundo formulário.
- NCA-012 (NRF-004) Dado que confirmar e cancelar chegam ao mesmo tempo para a mesma importação Quando o sistema processa as duas Então a importação termina em um único estado final (`concluida` ou `cancelada`) e nenhum formulário é criado em dobro.
- NCA-013 (NRF-005) Dado que a importação está em `aguardando_conferencia` Quando o usuário cancela Então a estrutura lida é descartada e os arquivos são apagados na hora, nenhum formulário é criado e a importação passa ao estado final `cancelada`.
- NCA-014 (NRF-006) Dado que o usuário saiu da conferência sem confirmar nem cancelar Quando a sessão termina (logout ou expiração da RN-048) Então a estrutura lida é descartada e a importação passa ao estado final `cancelada`.
- NCA-015 (NRF-007) Dado que uma requisição para ver, confirmar ou cancelar a estrutura lida vem sem sessão válida, para uma importação inexistente, de outro projeto ou em estado final Quando ela é processada Então a requisição é recusada e nada é alterado.
- NCA-016 (NRF-008) Dado que uma importação é cancelada ou a sessão termina Quando o descarte é concluído Então a estrutura lida e os arquivos saem de fato do armazenamento, e nenhuma pergunta, enunciado ou aviso aparece em log, métrica ou mensagem de erro, nem fica cópia permanente em backup ou fila.

## Casos de erro
- NERR-001 (NRF-004) Confirmar uma importação que não está em `aguardando_conferencia` (já `concluida`, `cancelada` ou `falhou`) -> a confirmação é recusada com o código do catálogo para estado inválido, nada é criado de novo e o usuário recebe o estado atual da importação.
- NERR-002 (NRF-004) Reusar a `Idempotency-Key` da confirmação com conteúdo diferente -> devolve ERR-019 e nada é gravado.
- NERR-003 (NRF-005) Cancelar uma importação que já está em `concluida` -> a ação é recusada com o código do catálogo para estado inválido e o formulário já criado não é apagado.
- NERR-006 (NRF-007) Ver, confirmar ou cancelar a estrutura lida de uma importação inexistente, de outro projeto ou sem sessão válida -> a requisição é recusada e nada é alterado.

## Fora do escopo
Fatia seguinte: alterar ou remover pergunta na conferência — o usuário altera enunciado, tipo, opções e obrigatoriedade e remove pergunta (NRF-003, NRN-002, NRN-003), respeitando a RN-047, a RN-050 e a medida de altura da DEC-143; nesta fatia a conferência é somente leitura. Incluir pergunta nova na conferência (fica para o editor depois da confirmação, decisão 3 do PO). Alterar código, sensibilidade, página ou ordem das perguntas, as marcas da RN-050, regras de salto (a importação não as cria, DEC-139) ou o projeto de destino na conferência; a curadoria completa continua no editor (TL-004) depois da confirmação. A publicação do formulário, que continua sendo feita no editor, e qualquer mudança nas regras de leitura do extrator (RN-049) além da etapa de conferência.

## Perguntas abertas
Nenhuma.
