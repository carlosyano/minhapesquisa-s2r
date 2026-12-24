# Revisão: spec

## Achados
- [MELHORIA] SPEC (NRN-001 / NCA): o caso misto (só algumas folhas com QR legível, ou QR de outra versão ou de outro formulário) está coberto só pela definição "nenhuma folha com QR no formato do MinhaPesquisa de versão válida do formulário escolhido" (DEC-187 e DEC-180). Não há critério de aceite para ele. Vale um NCA com uma folha com QR e outra sem, para fixar que vale o QR e que a regra da folha N = página N não se aplica. A SPEC se apoia em DEC existentes e não cria regra nova, por isso não é bloqueante.
- [MELHORIA] SPEC (NERR-001 / NRF-004): a SPEC já exige erro novo (HTTP 400, distinto do ERR-004), registrado na REQ e no enum do contrato antes do código. Falta fixar o código e a mensagem no texto da SPEC. Isso pode ficar para a ARCHITECT, desde que o DESIGN os defina e a REQ os registre.
- [MELHORIA] SPEC (NRF-003 / NCA-006): o critério de "nada em log" é difícil de verificar de forma automática. Convém que o teste confira que nenhuma linha de log do envio recusado contém nome de arquivo, conteúdo ou contagens ligadas a dado pessoal (RN-028).
- [MELHORIA] SPEC (NRF-001 / NRN-001): a ordem das folhas passa a valer na parte 1, e só a IA detecta a troca ou a desordem. A SPEC cita isso na NRF-004 (atualizar Risco 1, DEC-171 e DEC-196). Recomenda-se deixar explícito no Risco 1 que, entre a parte 1 e a parte 2, a conferência é a do comportamento de hoje (pendência por divergência).

Os achados da rodada anterior foram tratados: NRF-004 e NCA-010 cobrem CHG, REQ, PLANO e contrato com marcação por parte; NERR-001 define erro novo; NCA-007 cobre a folha não reconhecida; NCA-008 e NCA-009 cobrem os casos de borda; o fora do escopo confirma que `addApplicationPages` e `identifyApplication` seguem como hoje. Nível ELEVADO e Dados SENSIVEL estão coerentes com o tratamento de páginas de pesquisa de saúde. As origens USUARIO e IA_INFERIDO estão coerentes com o pedido. Todo MUST tem critério de aceite. Não há requisito inventado sem base no pedido.

VEREDITO: APROVADO
