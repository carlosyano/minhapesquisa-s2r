# Revisão: código

## Achados
- [MELHORIA] apps/api/src/demo/pagina.ts: o quadro é limpo no início do envio, antes da validação "Escolha o formulário". Se a validação falhar, o quadro já sumiu sem novo envio real. Aceitável pelo RF-037 ("começa um novo envio"), mas vale confirmar a intenção.
- [MELHORIA] tests/unit/pagina-demo-descarte.test.ts: o CA-125 só confere ausência de "formulario.pdf" no quadro. Como o quadro só recebe `mensagem_descarte`, o teste é suficiente; não há ação necessária.

Conferido sem achado: a frase entra por `textContent` (RF-039, ADR-001), sem `innerHTML`. O quadro é refeito a cada `mostrar` e escondido em qualquer estado diferente de `descartada` ou sem mensagem (ADR-002). `limpar()` e o envio também o esvaziam. Nenhum log novo, nenhuma dependência de produção nova, nenhuma supressão de alerta. O arquivo `tests/support/jsdom.d.ts` só declara tipos de teste. Falhas de consulta que só exibem mensagem não chamam `mostrar`, então o quadro permanece (RF-037).

VEREDITO: APROVADO
