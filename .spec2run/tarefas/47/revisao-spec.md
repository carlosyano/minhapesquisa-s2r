# Revisão: spec

Revisão feita sobre o PEDIDO, a SPEC e o DESIGN recebidos. Não conferi RN-047, RN-048, RN-050, DEC-143, ERR-001, ERR-018, ERR-019, ERR-044 nem a FL-004 no repositório.

## Achados
- [MELHORIA] SPEC (Fora do escopo): o PEDIDO traz como decisão do PO (passo 3 e decisão 3) que o usuário altera enunciado, tipo, opções e obrigatoriedade e remove pergunta. A SPEC adia isso para uma "fatia seguinte" e entrega só leitura, com "Perguntas abertas: Nenhuma". Essa fatia é uma escolha da IA, não do PO. Registre-a como pergunta aberta ou como decisão a confirmar pelo responsável, e diga que, sem alteração, o passo 3 do fluxo do PO ainda não é atendido.
- [MELHORIA] SPEC x DESIGN: o DESIGN ainda prevê PATCH e DELETE de pergunta, a ADR-006 e `regras/conferencia.ts`. O Plano cita NCA-005 a NCA-008, NERR-004 e NERR-005, que não existem na SPEC. Alinhe os dois antes do TEST_DESIGNER, para não nascerem testes sem critério ou código fora do escopo.
- [MELHORIA] SPEC (NRF-006): é IA_INFERIDO, coerente com o PEDIDO, que só sugere o descarte ao fim da sessão. O responsável precisa confirmá-lo ao aprovar. Diga isso na SPEC. Acrescente também um prazo máximo verificável entre a expiração e o descarte (o DESIGN fala em um ciclo do worker; leve isso à SPEC).
- [MELHORIA] SPEC (NRF-007): diga se a conferência vale só para quem iniciou a importação ou para qualquer pessoa com o projeto no escopo (R1 do DESIGN). Sem isso o teste de autorização não tem resultado único. Vale registrar como pergunta aberta.
- [MELHORIA] SPEC (NRF-004, NRN-001): ERR-044 na confirmação mantém `aguardando_conferencia`, mas na leitura leva a `falhou`. Deixe explícito que o CHG deve distinguir os dois casos na FL-004. Quanto ao ERR-001 na confirmação: com a conferência só de leitura, diga quando a validação pode falhar.
- [MELHORIA] SPEC (NCA-012): cobre só confirmar contra cancelar. Acrescente confirmar contra o descarte por fim de sessão.
- [MELHORIA] SPEC (NERR-001, NERR-003): cite o código do catálogo para estado inválido (o DESIGN usa ERR-018), em vez de "o código do catálogo".
- [MELHORIA] SPEC (NRF-001): diga o que acontece se a leitura terminar depois de a sessão que a iniciou já ter acabado (R3 do DESIGN). Hoje a SPEC não cobre esse caso.

VEREDITO: APROVADO
