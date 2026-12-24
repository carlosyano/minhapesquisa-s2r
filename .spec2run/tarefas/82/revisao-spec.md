# Revisão: spec

## Achados
- [MELHORIA] SPEC (NRN-002): a regra "sem versão escolhida, segue o comportamento atual" não tem critério de aceite. Acrescentar um NCA (envio sem QR e sem versão → `identificacao_pendente` com ERR-004, sem recusa por contagem) para que o teste cubra a regressão.
- [MELHORIA] SPEC (NRF-003): não diz o que acontece quando a IA não reconhece a página da folha (sem página indicada, confiança baixa). Hoje isso leva a ERR-004. Deixar explícito que "não reconhecida" também conta como divergência, ou que segue o comportamento atual, para não haver dúvida na implementação.
- [MELHORIA] SPEC (NERR-001 / NRF-002): a recusa por contagem não cita código de erro nem a ordem em relação a outras validações do envio (por exemplo, ERR-047 da conferência do formulário, que vem antes do ERR-004 segundo o PLANO). Dizer que a recusa não troca de lugar nenhuma validação anterior e qual o código ou categoria da mensagem, sem criar regra de negócio.
- [MELHORIA] SPEC (NCA-006): o critério fala em "regras atuais" de forma genérica. Incluir um exemplo de envio misto (uma folha com QR, outra sem) e de QR de outra versão, que o PEDIDO cita explicitamente, para ficarem verificáveis.
- [MELHORIA] SPEC (NRF-004): o requisito é de privacidade e está marcado IA_INFERIDO. Está correto, porque o PEDIDO não o pede, e ele só reafirma garantias já existentes (RN-028, RN-045, DEC-216). Convém que o NCA-007 também confira que a mensagem de recusa e os logs não trazem nome, CPF nem conteúdo lido (RN-028).

Não encontrei requisito inventado: NRF-001, NRF-002 e NRF-003 vêm do PEDIDO e estão marcados USUARIO. Nível ELEVADO e Dados SENSIVEL são coerentes com folhas de pesquisa enviadas a um provedor de IA. Todo MUST tem critério de aceite. Não há pergunta aberta indevida: o envio misto é decisão do PO e está tratado em NRN-001.

VEREDITO: APROVADO
