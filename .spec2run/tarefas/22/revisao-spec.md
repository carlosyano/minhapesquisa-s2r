# Revisão: spec

## Achados
- [MELHORIA] spec.md (NRF-001): a frase "a conferência da RN-056 usa só códigos de pergunta" vem logo antes de "a identificação recebe ... o código e o enunciado". Não há contradição (a comparação da RN-056 é feita só sobre códigos; o enunciado vai na entrada da IA, como manda a DEC-241 (2)), mas a leitura apressada pode sugerir o contrário. Vale trocar por "a comparação da RN-056 é feita só sobre códigos de pergunta".
- [MELHORIA] spec.md (NCA-001): o NRF-001 também afirma o link assinado de 5 minutos (RN-029), a não retenção pelo provedor (RN-033, DEC-216) e a remoção dos objetos das folhas no Cancelar parcial, mas o NCA-001 só verifica a entrada e a saída da identificação, a auditoria e o apagamento no Cancelar do envio inicial. O Cancelar parcial já é coberto pelo CA-073, exemplo 2 (objeto da imagem apagado), e as demais garantias são regras já aprovadas e testadas fora desta tarefa; não bloqueia, mas o NCA-001 poderia citar o CA-073, exemplo 2, para o apagamento parcial.
- [MELHORIA] spec.md (Fora do escopo): a lista de minimização já aprovada cita a RN-052, que trata das conferências depois da identificação, não de minimização; o Contexto cita corretamente RN-028, RN-056, DEC-241 e DEC-242. Uniformizar.

Conferência dos achados da rodada anterior:
- [BLOQUEANTE] NRF-001 e NCA-001 com "apenas os códigos" contra a DEC-241 (2): corrigido. Os dois textos agora dizem que a identificação recebe a página inteira e, por pergunta da versão escolhida, o código e o enunciado, e devolve por folha só códigos da lista enviada. Isso confere com o PLANO §2.1 (linha 64) e a DEC-241, e deixa SPEC e DESIGN (ADR-004) consistentes.
- [MELHORIA] citar a RN-045: corrigido, citada no texto do NRF-001 e do NCA-001 sem ser declarada como regra.

O resto continua como na rodada anterior: CA-071 a CA-075 reproduzem as tabelas da REQ v2.11, cada um com um único ID entre parênteses (RF-017); a regressão aparece só como condição de aceite geral; `Nível: ELEVADO` e `Dados: SENSIVEL` estão certos; todo requisito MUST tem critério; nenhuma regra de negócio foi inventada, e a SPEC registra que os itens N entram na REQ por CHG, fora desta tarefa.

(A máquina trocou o veredito de APROVADO para BLOQUEADO: a revisão tem achado [BLOQUEANTE].)
VEREDITO: BLOQUEADO