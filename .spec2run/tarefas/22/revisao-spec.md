# Revisão: spec

## Achados
- [MELHORIA] spec.md (NRF-001 e NCA-001): a frase "a identificação recebe apenas a lista de códigos da versão escolhida" pode ser lida como se a IA recebesse só a lista, e não a página. A REQ diz o contrário: a página inteira vai ao provedor, com nome, CPF e respostas de saúde (REQ §Risco 3; RN-033; DEC-216). O NRF-001 diz isso antes, mas o NCA-001 não. Melhor escrever: "a identificação recebe a página inteira e, como lista de perguntas, apenas os códigos da versão escolhida", para que o teste não confira uma garantia que não existe.
- [MELHORIA] spec.md (NRF-001): falta a ressalva da RN-033. O processamento pelo provedor pode ocorrer fora do Brasil, e isso é transferência internacional, liberada só depois do GX-001 e do contrato com o provedor. A ressalva completa o "se sai para terceiros" do requisito de privacidade. A regra é a mesma da REQ, nada novo.
- [MELHORIA] spec.md (NCA-001): o Dado parte só da aplicação "em `identificacao_pendente` com o aviso ERR-047", mas a primeira garantia (o que a identificação recebe e devolve) vale para toda chamada de identificação sem QR, inclusive o exemplo 1 do CA-071, que vai a `em_leitura` sem aviso. Melhor citar os exemplos 1, 2 e 3 do CA-071 como base do critério.

Conferência dos achados da rodada anterior:
- NCA-001 a NCA-003 duplicando CA-072 a CA-074: corrigido. A SPEC usa CA-072, CA-073 e CA-074, iguais à REQ (linhas 2422 a 2460).
- `Dados: INTERNO` sem requisito de privacidade: corrigido. Agora é `Dados: SENSIVEL`, com NRF-001 [PRIVACIDADE][MUST] e o critério NCA-001. O texto bate com RN-028, RN-029, RN-032, RN-033, DEC-216 e DEC-241.
- Exemplos que faltavam no CA-071 e no Dado de "Hábitos": corrigido.
- Exemplo 3 do CA-072: corrigido.
- Exemplos 3 e 4 do CA-073 e a Q-141: corrigido.
- Exemplos 6 (ENT-029) e 9 do CA-075, e a simulação `{2, 0.90, []}` do exemplo 2 do CA-074: corrigido.

Os critérios CA-071 a CA-075 reproduzem fielmente as tabelas da REQ v2.11. A regressão (CA-013, CA-052, CA-053, CA-055, CA-057, CA-058, CA-061 e ERR-045) aparece só como condição geral, como o pedido manda. Nenhuma regra de negócio foi inventada. Os itens N (NRF-001 e NCA-001) só explicitam a minimização já aprovada, existem porque `Dados: SENSIVEL` exige requisito de privacidade, e a SPEC registra que eles entram na REQ por CHG.

VEREDITO: APROVADO
