# Pedido (issue #22)

## Implementar IMP-012: aviso de arquivo diferente do formulário escolhido (CHG-021)

## Pedido

Implementar o incremento IMP-012 de `registros/plano_incrementos.csv`, conforme a REQ v2.11 (RN-056, RF-017, ERR-047, DEC-238, DEC-240, DEC-241, DEC-242) e o `contracts/openapi.yaml` (operação `resolveFormMismatch`). A CHG-021 já foi aceita pelo responsável em 28/11/2026. **Não há regra de negócio nova a decidir.**

Resumo: sem QR legível, se o arquivo enviado não traz todas as perguntas do formulário escolhido, o sistema avisa (ERR-047), a aplicação fica em `identificacao_pendente`, nada é lido, e a usuária escolhe **Prosseguir** ou **Cancelar**.

## Critérios de aceite desta tarefa

Os critérios novos desta tarefa são só os **CA-071 a CA-075** da REQ. A SPEC deve declarar apenas esses cinco, ligados ao RF-017.

**Regressão (não reespecificar):** os critérios já aprovados CA-013, CA-052, CA-053, CA-055, CA-057, CA-058 e CA-061, e o ERR-045, continuam passando. Eles não entram na SPEC como critérios novos; entram só como condição de aceite geral ("os testes já aprovados continuam verdes").

## Escopo a entregar

- identificação devolve também as perguntas reconhecidas por folha (DEC-241); a fixture da identificação simulada devolve as perguntas da página que indica;
- regra no envio (`uploadImages`) e no `addApplicationPages`, só sem QR legível;
- operação `resolveFormMismatch` (Prosseguir ou Cancelar), incluindo o Cancelar parcial (`descarte_pagina`, `aviso_anterior` restaurado);
- migração dos campos novos, conforme o IMP-012;
- marca `diferenca_confirmada` na revisão (fora da exportação);
- auditoria `FORMULARIO_DIVERGENTE_DETECTADO`, `_PROSSEGUIU` e `_CANCELOU`, sem dado pessoal (RN-028).

## Fora do escopo

Qualquer mudança de REQ ou PLANO. Se encontrar lacuna ou contradição, registre como item novo (CHG ou Q) e pare o trecho afetado; não invente regra.

## Observação do piloto

Este é um teste do Spec2Run 1.4 e o escopo é grande para os tetos (30 chamadas, US$ 3,00 por tarefa). Se o teto estourar, pare e relate, sem aumentar o limite sem o PO.

<!-- Nota para quem abre a issue: o formato de critério da SPEC é "- CA-071 (RF-017) Dado ... Quando ... Então ...", com um único ID entre parênteses. A #20 falhou porque os critérios de regressão vieram como "(RF-017, regressão)". -->
