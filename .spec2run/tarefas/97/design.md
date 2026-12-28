# DESIGN: descarte pela conferência das folhas

## Componentes
- `conferirPaginas` (função pura em `apps/api/src/regras/papel-antigo.ts`) passa a devolver, além das páginas, o motivo da recusa: a primeira folha com erro (posição a partir de 1), se divergiu ou não foi reconhecida, e a página vista. Os outros usos continuam recebendo "recusada" como hoje.
- `concluirIdentificacao` (`worker.ts`) decide: se a RN-056 acusa diferença de perguntas, segue `identificacao_pendente` com ERR-047 (como hoje); senão, se todas as folhas vieram sem QR, com página gravada pela ordem e sem páginas informadas, a recusa vira descarte; senão segue `identificacao_pendente` com ERR-004.
- Função compartilhada de descarte em `dominio.ts`, extraída do `discardApplication`: expurga páginas, zera itens, cancela tarefas, grava o estado `descartada`, anonimiza o respondente anterior, grava a lista de eliminações e a auditoria, e devolve as chaves a apagar. O descarte manual passa a chamá-la sem mudar nada do que faz hoje.
- `corpoAplicacao` (`dominio.ts`) acrescenta `mensagem_descarte` só quando a aplicação está `descartada` com o aviso do NERR-001.

## Dados
- Sem coluna nova nem migração. A mensagem fica em `motivo_descarte`, que já é cifrado. O aviso da aplicação recebe o código definitivo do NERR-001 (o ID definitivo vem da propagação normativa, que acontece antes do código).
- O registro estruturado (folha, página vista, motivo em código curto: `divergiu` ou `nao_reconhecida`) vai nos detalhes do evento de auditoria do descarte; a data vem do evento e da lista de eliminações. Nenhum nome de arquivo, texto lido ou dado de pessoa.

## Decisões
- ADR-001 (NREQ-006) o descarte pela conferência apaga as imagens do armazenamento antes de gravar o estado `descartada`, dentro do tratamento da tarefa; se alguma remoção falhar, a transação é desfeita e a falha conta como falha da tarefa (mesmas retentativas, depois `erro_leitura`). Remover imagem já ausente conta como removida. Alternativas: apagar depois do commit, como no descarte manual; criar um estado intermediário "descartando". Por quê: o PO quer descarte concluído só com tudo apagado, e assim não se cria estado novo.
- ADR-002 (NREQ-007) mensagem em `motivo_descarte` (cifrado) e registro estruturado na auditoria, só com números e códigos curtos. Alternativas: colunas novas com migração; guardar a mensagem na auditoria. Por quê: menor mudança e sem lugar para dado pessoal.
- ADR-003 o descarte pela conferência vale só quando todas as folhas têm página atribuída pela ordem, nenhuma tem QR e as páginas não foram informadas. Alternativas: descartar também com QR. Por quê: decisão do PO; QR legível segue o caminho de hoje.
- ADR-004 o descarte é feito pelo sistema como ator, sem sessão da usuária, reusando a mesma função do descarte manual. Alternativas: copiar a lógica no worker. Por quê: uma só fonte da regra de limpeza.

## Arquivos previstos
- `apps/api/src/regras/papel-antigo.ts`
- `apps/api/src/leitura/worker.ts`
- `apps/api/src/leitura/dominio.ts`
- `apps/api/src/revisao/revisao.controller.ts`
- `tests/integracao/upload/ordem-das-folhas.test.ts`
- `tests/integracao/leitura/localizacao.test.ts`

## Ameaças
- AME-001 mensagem ou registro vazando nome de arquivo ou texto lido. Mitigação: só números e frases fixas (NREQ-007, NCA-012).
- AME-002 descarte indevido por erro da IA faz a usuária perder o envio inteiro. Mitigação: só descarta com página divergente ou confiança abaixo do limite, que não muda; a mensagem diz o que fazer.
- AME-003 imagem de dado pessoal ficando guardada depois do descarte. Mitigação: o descarte só conclui com todas as imagens apagadas (NREQ-006); no descarte manual isso continua como hoje.
- AME-004 outro tenant lendo a mensagem de descarte. Mitigação: `corpoAplicacao` só roda sobre aplicação do escopo do tenant, como hoje.

## Plano
1. Fazer `conferirPaginas` devolver o motivo e testar a função com os casos de divergência, página nula, confiança 0,49 e 0,50.
2. Extrair a função de descarte para `dominio.ts` e fazer o descarte manual usá-la, com os testes manuais existentes iguais.
3. No `worker.ts`, decidir entre descarte e `identificacao_pendente`, apagar as imagens antes de gravar e ligar a falha à contagem de tentativas.
4. Expor `mensagem_descarte` no `corpoAplicacao`.
5. Ajustar os testes que esperavam `identificacao_pendente` no envio sem QR com a ordem valendo e acrescentar os testes do descarte.
