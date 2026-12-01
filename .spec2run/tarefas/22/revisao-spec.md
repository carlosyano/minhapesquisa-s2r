# Revisão: spec

## Achados
- [BLOQUEANTE] spec.md (NRF-001 e NCA-001) contra PLANO DEC-241 (2) e §2.1 (PLANO.md linhas 64 e 651): a SPEC diz que a identificação recebe "como lista de perguntas, apenas os códigos da versão escolhida". A DEC-241 (2), definitiva, manda o contrário: a entrada leva a imagem e, por pergunta da versão, o código **e o enunciado**. A própria DEC diz que isso muda a DEC-236 (6) ("a identificação só com códigos"), porque sem o enunciado a IA não reconhece a pergunta. Pela precedência do AGENTS.md §1, a DEC vem antes da SPEC. Do jeito que está, o NCA-001 é um critério de privacidade MUST que o teste não consegue cumprir sem violar a DEC-241: ou o teste confere uma garantia que não existe, ou o código descumpre o PLANO. O DESIGN já percebeu isso (ADR-004 e "Riscos a apontar") e seguiu a DEC-241, o que deixa SPEC e DESIGN contraditórios. Correção: no NRF-001 e no NCA-001, trocar por "a identificação recebe a página inteira e, por pergunta da versão escolhida, o código e o enunciado (sem nome de projeto, tenant ou respondente, RN-045), e devolve, por folha, só códigos da lista enviada". Isto é só alinhar a SPEC à DEC aprovada, sem regra nova. Anti-oscilação: a frase "apenas os códigos" veio da minha sugestão na rodada anterior, que conferiu só a RN-033 e a DEC-216 e não viu a emenda da DEC-241 (2). Esta correção segue a decisão registrada; não contradiz decisão nenhuma.
- [MELHORIA] spec.md (NRF-001): junto com a correção acima, vale citar a RN-045 (sem nome de projeto, tenant nem respondente na chamada), que a DEC-241 (2) diz continuar valendo. É minimização já aprovada e torna a garantia verificável no teste (a entrada da identificação simulada não traz esses campos). Como a RN-045 não está na lista de IDs que a SPEC pode definir, basta citá-la no texto, sem declará-la como regra.

Conferência dos achados da rodada anterior:
- NCA-001 e a frase "recebe apenas a lista de códigos": corrigido em parte. Agora a SPEC diz que a página inteira vai ao provedor, mas a parte "apenas os códigos" contradiz a DEC-241 (2). Veja o BLOQUEANTE acima.
- Ressalva da RN-033 (transferência internacional, GX-001 e contrato com o provedor): corrigido no NRF-001.
- Dado do NCA-001 com os exemplos 1, 2 e 3 do CA-071: corrigido.

O resto continua como na rodada anterior. Os critérios CA-071 a CA-075 reproduzem as tabelas da REQ v2.11, cada um com um único ID entre parênteses (RF-017). A regressão aparece só como condição geral. `Nível: ELEVADO` e `Dados: SENSIVEL` estão certos. Nenhuma regra de negócio foi inventada, e a SPEC registra que os itens N entram na REQ por CHG.

VEREDITO: BLOQUEADO
