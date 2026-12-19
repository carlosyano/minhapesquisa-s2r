# Pedido (issue #55)

## Importação: manter a numeração impressa no enunciado e no código

Implementar o IMP-014 (CHG-026, REQ v2.14 e PLANO v3.29), já propagado na REQ e no PLANO:
- RF-019 e RN-058: o enunciado importado guarda a numeração impressa ("3)", "12.");
  o código da pergunta numerada é Q + número + resto (Q3_VOCE_FUMA).
- A versão importada com numeração recebe numeracao_original = true (migração nova,
  padrão false); a cópia de versão leva a marca.
- O PDF e a medida de altura (DEC-143) da versão marcada saem sem o número de ordem.
- Critérios: CA-089 e CA-090. Ajustar o teste do CA-045, exemplo 3 (agora Q3_VOCE_FUMA).
- Fora do escopo: letras "a)", "b)", títulos de grupo e pergunta que continua na outra página.
