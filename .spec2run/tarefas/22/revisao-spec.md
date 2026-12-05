# Revisão: spec

## Achados
- [MELHORIA] spec.md (CA-076, RNF-015): o pedido diz que a SPEC declara "apenas" CA-071 a CA-075. A SPEC acrescenta o RNF-015 e o CA-076, que agora estão na REQ (CHG-022, já na main: REQ linha 1348, RNF-015; linha 2483, CA-076; matriz do RF-017 com CA-071 a CA-076). Pela precedência (REQ antes do pedido), incluir os dois está certo e não é regra inventada. Vale atualizar o texto da issue para não deixar os dois documentos em conflito.
- [MELHORIA] design.md (fora do alvo, para a próxima fase): o DESIGN ainda cita `NRF-001` nas ADR-004, ADR-005 e ADR-006 e no texto dos riscos. A SPEC agora usa o RNF-015 da REQ. O ARCHITECT deve trocar essas referências para manter a rastreabilidade.

Conferência dos achados da rodada anterior:
- MELHORIA sobre o NRF-001 juntar garantias antigas (RN-029, RN-032, DEC-216) com a minimização nova: resolvido. O NRF-001 virou o RNF-015 da REQ, e o texto da SPEC repete o RNF-015 da REQ (página inteira com código e enunciado, sem projeto, tenant nem respondente; saída só com códigos; auditoria só com `formulario_id` e `versao_id`; Cancelar apaga imagens e valores lidos; RN-033). Não sobrou garantia sem critério.
- O CA-076 da SPEC cobre os cinco exemplos da tabela do CA-076 da REQ (entrada, saída, auditoria, Cancelar inicial, Cancelar parcial).

O resto confere. A SPEC atende o pedido. Os critérios CA-071 a CA-075 seguem as tabelas da REQ v2.11 e se ligam só ao RF-017, cada um com um único ID entre parênteses. O CA-076 se liga ao RNF-015. A regressão (CA-013, CA-052, CA-053, CA-055, CA-057, CA-058, CA-061 e ERR-045) aparece só como condição de aceite geral. `Nível: ELEVADO` e `Dados: SENSIVEL` estão corretos, porque as folhas trazem dado de saúde. Todo requisito MUST tem critério: RF-017 → CA-071 a CA-075; RNF-015 → CA-076. Não há ID novo sem o prefixo N. A origem USUARIO tem base na REQ aprovada pelo responsável (CHG-021 e CHG-022). Segurança e privacidade estão cobertas: saída fechada da IA, auditoria só com os dois ids, apagamento no Cancelar, corrida e idempotência no CA-075. Não há pergunta aberta.

VEREDITO: APROVADO
