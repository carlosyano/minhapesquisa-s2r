# Revisão: código (parte 1 de 4)

## Achados
- [ALTO] apps/api/package.json: o export `./test-harness` agora aponta para `dist/test-bed.js`, e o DESIGN previa `test-harness.ts`. Isso muda de onde os testes importam o harness. A parte 2 (`test-bed.ts`) e a parte 3 (`stryker.config.json`) precisam garantir que o arquivo antigo não ficou órfão e que a mutação e os testes aprovados (DEC-053) rodam como antes, sem afrouxar o que é medido.
- [ALTO] apps/api/src/leitura/dominio.ts: `corpoAplicacao` passa a devolver `cancelar_remove` e `folhas_pedido_pendente`, além de `diferenca_confirmada`. A parte 3 ou 4 (contrato e testes de contrato) precisa garantir que `contracts/openapi.yaml` declara esses campos; sem isso há campo fora do contrato.
- [ALTO] apps/api/src/leitura/worker.ts: o `lote_pendente` e os campos `*_anterior` só são limpos quando a identificação chega ao fim (`concluirIdentificacao`). No `addApplicationPages` que cai direto no ERR-004 por número de folhas diferente, a parte 2 precisa garantir que um `lote_pendente` antigo não faça um Cancelar posterior remover folhas erradas. A remoção deve depender do aviso ERR-047 e do lote atual.
- [MELHORIA] apps/api/src/manutencao/eliminacoes-log.ts: `reaplicarEliminacoes` filtra por `eliminadoEm >= desde`, com `desde` vindo do nome do arquivo de backup. É seguro porque a reaplicação é idempotente. Vale um teste com data do backup só com o dia.
- [MELHORIA] Dockerfile.previa: copia `contracts` e `registros` para a imagem de prévia. É coerente com a leitura em tempo de execução e não traz segredo, mas está fora da lista de arquivos do DESIGN.
- [MELHORIA] apps/api/src/revisao/revisao.controller.ts: o `discardApplication` lê o aviso antes da trava e depois de novo sob a trava. Funciona para a corrida do CA-075 ex. 9, mas o comentário deveria apontar o teste de concorrência que cobre isso.

Pontos conferidos sem defeito nesta parte: a auditoria `FORMULARIO_DIVERGENTE_DETECTADO` grava só `formulario_id` e `versao_id`; o log operacional só tem ids; `eliminacoes.log` só tem ids e datas; a regra é pura e fica antes do ERR-004; a regra não vale com as páginas informadas; o Cancelar só grava o log depois do commit; a restauração não aborta quando uma imagem falha ao apagar; as ações de restauração são idempotentes. Não vi suspensão de alerta nem dependência nova.

VEREDITO: APROVADO
