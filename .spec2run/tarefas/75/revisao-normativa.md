# Revisão: normativa

## Achados
- [MELHORIA] docs/spec/REQ.md (RN-060 item 2): a regra da faixa (a da pergunta de origem; a do trecho só se a origem não tem) e a regra de alvo (item 4) vêm do DESIGN (ADR-003, ADR-004, riscos R2 e R3) e não do PEDIDO. O DEC-248 e a RN-060 as registram, mas o PO só as confirma pelo aceite do CHG-028. Sugestão: o responsável confirmar expressamente esses dois pontos ao aceitar.
- [MELHORIA] docs/spec/REQ.md (RN-060 item 1): "o trecho que abre uma página" não diz que só o primeiro trecho da página é candidato (ADR-006 do DESIGN) nem que `opcoes_com_complemento` sozinho não conta (DEC-248). Isso está só no PLANO. Sugestão: uma frase na RN-060 ou no RF-022, para a regra ficar inteira na REQ.
- [MELHORIA] docs/spec/REQ.md (CA-097): reúne dois casos (sem conteúdo; começo da página 1) num só critério, como na SPEC. Aceitável, mas um teste por caso é mais claro.
- [MELHORIA] docs/architecture/PLANO.md: a versão do plano segue 3.29 apesar de DEC-248 e IMP-016 novos. Isso é igual ao que a CHG-027 fez, então é coerente com o histórico. Confirmar se a política de versão do PLANO é essa.

Conferido sem problema:
- Todos os 8 itens do MAPA_IDS estão propagados: NRF-001→RF-022, NRN-001→RN-060, NCA-001 a NCA-006→CA-095 a CA-100. O conteúdo é fiel à SPEC e ao PEDIDO. Os IDs provisórios não vazam para a REQ ou o PLANO.
- Contagens: 94→95 CAs, RF-001 a RF-022, RN-001 a RN-060, DEC até a 248. A matriz RF-022 é idêntica na REQ e no PLANO, e o IMP-016 lista os mesmos CAs.
- A CHG-028 no CSV segue o formato da CHG-027 (13 campos, classificação `normativa`, versões 2.15→2.16, status `aprovada`) e o PLANO §12 a repete.
- Versão da REQ v2.16 atualizada no cabeçalho, no status, na data, nas "Fontes normativas" do PLANO e no `info.description` do `contracts/openapi.yaml`. Isso é só texto, sem operação nem campo novo, como o PEDIDO exige.
- A RN-049 foi emendada para remeter à RN-060, sem contradição com a tabela de ajustes. Nenhuma regra de privacidade ou log muda (RN-028 mantida).
- Fora do escopo respeitado: sem aviso novo, sem enunciado que continua, sem mudança no PDF.

VEREDITO: APROVADO
