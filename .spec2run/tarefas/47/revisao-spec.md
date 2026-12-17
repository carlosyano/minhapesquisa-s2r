# Revisão: spec

Revisão feita sobre o PEDIDO e a SPEC recebidos. Não conferi RN-047, RN-048, RN-050, DEC-143, ERR-001, ERR-019, ERR-044 nem a FL-004 no repositório. Os achados da rodada anterior foram conferidos um a um contra a SPEC atual.

## Conferência dos achados anteriores
- Origem do descarte ao fim da sessão: corrigido. NRF-006 está como IA_INFERIDO e o PEDIDO pede que a SPEC defina esse ponto. Fica a melhoria abaixo.
- Autorização: corrigido (NRF-007, NCA-015, NERR-006).
- Bordas (remover tudo, leitura sem pergunta, tipo inconsistente): corrigido (NRN-003, NCA-002, NCA-008, NERR-005).
- Privacidade e retenção: corrigido (NRF-008, NCA-016).
- Idempotência, concorrência, estados de tela, códigos ERR, momento da recusa, salto, linguagem: corrigidos (NRF-004, NCA-011, NCA-012, NRF-002, NRN-002).

## Achados
- [MELHORIA] SPEC (NRF-006): o descarte ao fim da sessão é a sugestão do PEDIDO, e a SPEC a registra como IA_INFERIDO com "Perguntas abertas: Nenhuma". Está coerente. O responsável deve confirmar essa regra ao aprovar a SPEC. Vale dizer isso com clareza na SPEC.
- [MELHORIA] SPEC (NRF-007): diz "importação do projeto da operação" mas não diz se vale só para quem iniciou a importação ou para qualquer pessoa com acesso ao projeto. Diga qual, para o teste de autorização ter um resultado único.
- [MELHORIA] SPEC (NCA-012): a concorrência cobre só confirmar contra cancelar. Acrescente alterar ou remover durante a confirmação, que deve terminar em um único estado, sem versão 1 meio alterada.
- [MELHORIA] SPEC (NERR-001, NERR-003): a recusa por estado não cita o código ERR-xxx. Cite o código ou diga que usa o do catálogo para estado inválido.
- [MELHORIA] SPEC (NRF-004, NRN-001): ERR-044 hoje leva a importação a `falhou`. Aqui ele deixa a importação em `aguardando_conferencia`. Confirme que isso é a intenção e que não contradiz a FL-004 no texto final da REQ.
- [MELHORIA] SPEC (NRF-006): a expiração depende de um processo que descarta a estrutura, e a SPEC não dá prazo máximo entre a expiração e o descarte. Acrescente um limite verificável.

VEREDITO: APROVADO
