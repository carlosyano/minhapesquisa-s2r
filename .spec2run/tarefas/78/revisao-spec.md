# Revisão: spec

## Achados
- [MELHORIA] SPEC NRF-004 e NRF-005: estão marcados IA_INFERIDO, mas vêm direto do PEDIDO ("a IA continua, mas só para conferir"; "a aplicação inteira é descartada", mensagem com a folha e o que a IA viu). A origem correta é USUARIO. Só detalhes como "devolve, por folha, a confiança" são inferência.
- [MELHORIA] SPEC NRF-007 e NCA-008: o PEDIDO não menciona a garantia de privacidade (sem projeto, tenant ou identificador; só página e confiança; log sem dado pessoal). O requisito é adequado, pois cobre a lacuna de segurança e privacidade, mas veio da IA e está marcado USUARIO. Marque como IA_INFERIDO ou cite a RN-028 e as DEC existentes como base.
- [MELHORIA] SPEC NRF-006: o PEDIDO diz que o descarte apaga as imagens. "Valores lidos" é acréscimo. Pode ser coerente com o comportamento atual de descarte, mas confirme na REQ e marque como inferido, se for o caso.
- [MELHORIA] SPEC NRF-002 e NCA-002: não definem a recusa quando a versão escolhida não existe, não está publicada ou não pertence ao projeto escolhido. É checagem de autorização e validação de entrada. Acrescente um critério ou erro para esse caso. A recusa deve vir antes da IA e sem criar aplicação.
- [MELHORIA] SPEC NRF-003 e NRN-001: o limite entre "sem QR legível" e "QR em alguma folha" ficou implícito. Quando só algumas folhas têm QR, vale o QR (NRN-001), mas não há critério de aceite para o caso misto. Acrescente um critério, ou diga que o caso permanece como hoje, para a validação de contagem não bloquear envios com QR.
- [MELHORIA] SPEC NRF-005 e NRN-002: não há critério para o envio concorrente ou repetido. É o caso da mesma conferência rodando duas vezes, ou do descarte chamado duas vezes. Peça que o descarte seja idempotente.
- [MELHORIA] SPEC NCA-004: "comparada com o layout da página N" é verificável só pela chamada à IA. Diga o que o teste observa, por exemplo a página enviada à IA em cada folha.
- [MELHORIA] SPEC NERR-003 e NERR-004: a mensagem do descarte chega de forma assíncrona. A SPEC não diz como a usuária a vê (estado da aplicação, tela). Como o pedido quer que a tela deixe de pedir o número das páginas, indique onde o motivo aparece, para o critério ser verificável.
- [MELHORIA] SPEC NRF-008 e NCA-009: o teste de página quase vazia depende da IA. Deixe claro que a verificação usa a conferência determinística, ou um stub de IA com fixtures sintéticas, sem dado pessoal real (AGENTS §2).
- [MELHORIA] SPEC (geral): o PEDIDO diz que a mudança altera RN-052, FL-001 e os critérios de aceite atuais, e que precisa de CHG, REQ e PLANO antes do código. A SPEC cobre o comportamento, mas não cita o CHG nem a atualização da REQ e do PLANO. Registre isso como item de entrega, ou nas perguntas abertas, e mencione a divisão se passar de 6 arquivos.

Pontos conferidos sem problema: Nível ELEVADO e Dados SENSIVEL estão coerentes com imagens de formulário e envio a terceiro. Todo MUST tem ao menos um critério de aceite. O escopo exclui o que o PEDIDO exclui (remoção do `identifyApplication`, limite de confiança, #75). Não há requisito inventado sem base. Os IDs usam o prefixo N.

VEREDITO: APROVADO
