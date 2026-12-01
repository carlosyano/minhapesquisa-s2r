# Revisão: spec

## Achados
- [MELHORIA] spec.md (NRF-001): o requisito junta num só parágrafo garantias já aprovadas e testadas fora desta tarefa (link assinado de 5 minutos, RN-029; não retenção pelo provedor e transferência internacional, RN-032, RN-033, DEC-216) com a minimização própria da RN-056. Não é regra inventada (todas têm base citada) e o NCA-001 verifica a parte nova; vale, na CHG que levar o NRF-001 à REQ, separar o que é novo do que é só lembrete, para o critério cobrir exatamente o que o requisito afirma.

Conferência dos achados da rodada anterior (todos de gravidade MELHORIA):
- NRF-001, "a conferência da RN-056 usa só códigos de pergunta" lido como contrário ao envio do enunciado: corrigido. O texto agora diz "a comparação da RN-056 é feita só sobre códigos de pergunta" e, em seguida, que a identificação recebe a página inteira e, por pergunta, código e enunciado (DEC-241 (2)).
- NCA-001 sem o apagamento no Cancelar parcial: corrigido. O NCA-001 agora termina com "no Cancelar parcial, o objeto da imagem da folha removida é apagado (CA-073, exemplo 2)".
- Fora do escopo citando a RN-052 como minimização: corrigido. A lista agora é RN-028, RN-056, DEC-241 e DEC-242, igual ao Contexto.

Observação: o veredito BLOQUEADO da rodada anterior veio da máquina, que leu a palavra de gravidade máxima na conferência de um achado já corrigido de uma rodada mais antiga; não havia defeito aberto daquele nível. Nesta rodada nenhum achado bloqueia.

O resto confere: a SPEC atende o pedido; CA-071 a CA-075 seguem as tabelas da REQ v2.11 (CA-071 a CA-075, RN-056 itens 1 a 8, ERR-047), cada um com um único ID entre parênteses (RF-017); a regressão (CA-013, CA-052, CA-053, CA-055, CA-057, CA-058, CA-061, ERR-045) aparece só como condição de aceite geral, sem reespecificação; `Nível: ELEVADO` e `Dados: SENSIVEL` estão certos (folhas com dado de saúde); todo requisito MUST tem critério (RF-017 → CA-071 a CA-075; NRF-001 → NCA-001); os itens novos usam o prefixo N e a SPEC registra que entram na REQ por CHG, fora desta tarefa; nenhuma regra de negócio foi inventada; privacidade e segurança estão cobertas (minimização da saída da IA, auditoria só com `formulario_id` e `versao_id`, apagamento no Cancelar, corrida e idempotência no CA-075); não há pergunta aberta.

VEREDITO: APROVADO
