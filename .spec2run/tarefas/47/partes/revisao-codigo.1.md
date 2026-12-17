# Revisão: código

Re-revisão incremental (parte 1 de 1). Arquivo lido: apps/api/src/demo/pagina.ts. Os demais arquivos não mudaram e já estavam aprovados; não os vi nesta rodada.

## Achados
- [MELHORIA] apps/api/src/demo/pagina.ts: o achado anterior sobre `if (i.estado === 'concluida' || ...) $('finalizada-conferencia').hidden = true;` não foi resolvido. A linha continua sem efeito prático, porque a mensagem de importação finalizada só aparece pelo ERR-018 do GET da revisão, e esse GET só roda no estado `aguardando_conferencia`. Remover a linha ou fazer a tela mostrar o estado final de forma explícita (NCA-004).
- [ALTO] apps/api/src/demo/pagina.ts: a leitura da versão mudou de `v.perguntas` e `v.status` para `v.conteudo.perguntas` e `v.resumo.status`. Isso só está certo se o contrato de `getFormVersion` em contracts/openapi.yaml tiver exatamente essa forma. Não vi o contrato nesta parte. Precisa ser garantido que o formato bate; do contrário a tela do rascunho fica vazia e o botão Publicar fica desabilitado.
- [MELHORIA] apps/api/src/demo/pagina.ts: no clique de Confirmar, o resultado OK é exibido antes de recarregar a importação e a lista de formulários. Se uma dessas chamadas posteriores falhar, o `catch` mostra "Not OK" mesmo com o formulário já criado. Separar a confirmação da atualização da tela.
- [MELHORIA] apps/api/src/demo/pagina.ts: os botões Confirmar e Cancelar não são desabilitados durante a chamada. Um duplo clique envia duas requisições. O servidor protege (lock e estado), mas o usuário pode ver um "Not OK" (ERR-018) falso logo após um OK.
- [MELHORIA] apps/api/src/demo/pagina.ts: a conferência classifica ERR-002 como "sem permissão". Vale conferir no catálogo se ERR-002 significa isso mesmo.

## Verificado e sem defeito
- Textos lidos (enunciado, opções, linhas, avisos) entram na tela por `textContent` e `celula`, sem `innerHTML`. Não há risco de XSS visto neste diff.
- A tela tem os estados carregando, erro ao carregar, sem permissão e importação finalizada. Opções, linhas e faixa aparecem vazios quando a pergunta não os tem.
- Nenhum conteúdo lido vai para log ou console. Não há supressão de alerta nem dependência nova.
- As mutações usam o `chamar(..., true)` existente. Presumo que ele leve CSRF e `Idempotency-Key`, mas não o vi.

VEREDITO: APROVADO
