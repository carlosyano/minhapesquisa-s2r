# Revisão: spec

## Achados
- [MELHORIA] SPEC NRN-001 / NCA: a instrução dada à leitura da página (mudança em `extrator.ts`) é exigida na regra, mas nenhum critério a verifica. Sugestão: um critério (ou nota de teste) dizendo que o texto da instrução menciona a continuação de pergunta da página anterior, com trecho sem enunciado e com as opções.
- [MELHORIA] SPEC NRN-001: não diz o que fazer com a continuação quando a página anterior não tem pergunta (vazia) ou quando a última pergunta anterior foi ela mesma descartada. Sugestão: dizer se a união vai para a última pergunta mantida do documento ou se o trecho é descartado.
- [MELHORIA] SPEC NRN-001: "linhas de matriz" e "faixa" são unidas como "opções e linhas", mas a SPEC não define como a faixa se une quando a primeira pergunta já tem faixa (substitui, mantém a primeira?). Sugestão: explicitar ou limitar a faixa ao caso em que o primeiro trecho não a tem.
- [MELHORIA] SPEC NCA-003: cobre dois casos em um só critério; separar facilitaria o teste (sem opções/linhas/faixa; começo da página 1).
- [MELHORIA] SPEC NCA-006: é conferência manual do PO, não automatizável; manter, mas os critérios automatizados NCA-001 a NCA-005 já cobrem a regra.

Conferido sem problema: Nível ELEVADO e Dados SINTETICO coerentes; nenhum requisito de segurança ou privacidade faltando (não há log nem dado pessoal novo, sem endpoint novo); NRF-001 MUST tem critérios; IDs novos com prefixo N e RF-011/RN-049 reutilizados corretamente; nenhum requisito inventado além do pedido (a "faixa" está no pedido); origem USUARIO correta; Perguntas abertas vazia é compatível com o pedido, desde que os pontos acima sejam tratados como detalhe editorial.

VEREDITO: APROVADO
