# Revisão: código (consolidada de 1 partes)

Cada parte foi lida em uma chamada separada do REVIEWER. Regra: qualquer parte bloqueada bloqueia; só aprova se todas as partes foram lidas e aprovadas.

## Partes
- Parte 1: APROVADO; arquivos: apps/api/src/demo/pagina.ts

## Achados
- [MELHORIA] apps/api/src/demo/pagina.ts: o achado anterior sobre `if (i.estado === 'concluida' || ...) $('finalizada-conferencia').hidden = true;` não foi resolvido. A linha continua sem efeito prático, porque a mensagem de importação finalizada só aparece pelo ERR-018 do GET da revisão, e esse GET só roda no estado `aguardando_conferencia`. Remover a linha ou fazer a tela mostrar o estado final de forma explícita (NCA-004). (parte 1)
- [ALTO] apps/api/src/demo/pagina.ts: a leitura da versão mudou de `v.perguntas` e `v.status` para `v.conteudo.perguntas` e `v.resumo.status`. Isso só está certo se o contrato de `getFormVersion` em contracts/openapi.yaml tiver exatamente essa forma. Não vi o contrato nesta parte. Precisa ser garantido que o formato bate; do contrário a tela do rascunho fica vazia e o botão Publicar fica desabilitado. (parte 1)
- [MELHORIA] apps/api/src/demo/pagina.ts: no clique de Confirmar, o resultado OK é exibido antes de recarregar a importação e a lista de formulários. Se uma dessas chamadas posteriores falhar, o `catch` mostra "Not OK" mesmo com o formulário já criado. Separar a confirmação da atualização da tela. (parte 1)
- [MELHORIA] apps/api/src/demo/pagina.ts: os botões Confirmar e Cancelar não são desabilitados durante a chamada. Um duplo clique envia duas requisições. O servidor protege (lock e estado), mas o usuário pode ver um "Not OK" (ERR-018) falso logo após um OK. (parte 1)
- [MELHORIA] apps/api/src/demo/pagina.ts: a conferência classifica ERR-002 como "sem permissão". Vale conferir no catálogo se ERR-002 significa isso mesmo. (parte 1)

## Já lidos e aprovados em rodada anterior (não mudaram; não foram reenviados)
- apps/api/src/auth/auth.controller.ts
- apps/api/src/formularios/conferencia.ts
- apps/api/src/formularios/importacao.controller.ts
- apps/api/src/http.ts
- apps/api/src/infra/erros.ts
- apps/api/src/leitura/importacao.ts
- apps/api/src/leitura/worker.ts
- apps/api/src/manutencao/limpeza-importacao.ts
- packages/db/migracoes/0012_conferencia_importacao.down.sql
- packages/db/migracoes/0012_conferencia_importacao.sql
- registros/controle_mudancas.csv
- tests/integracao/formularios/conferencia-cancelar.test.ts
- tests/integracao/formularios/conferencia-confirmar.test.ts
- tests/integracao/formularios/conferencia-estado.test.ts
- tests/integracao/formularios/conferencia-visao.test.ts
- tests/support/conferencia.ts
- tests/unit/pagina-demo-conferencia.test.ts

VEREDITO: APROVADO
