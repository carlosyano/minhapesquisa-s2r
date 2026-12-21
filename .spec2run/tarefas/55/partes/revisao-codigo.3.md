# Revisão: código (parte 3 de 3)

Arquivo lido nesta parte: tests/unit/numeracao-importacao.test.ts (só teste, sem código de produção).

## Achados
- [MELHORIA] tests/unit/numeracao-importacao.test.ts: o teste de colisão com código cortado em 40 (`Q9_...` e `_2`) fixa que o sufixo cabe dentro dos 40 caracteres. Está de acordo com a RN-058 item 2 ("sufixo aplicado ao código inteiro"), mas a implementação (parte 1, `semColisao`) precisa cortar antes de sufixar para passar.
- [ALTO] apps/api/src/regras/importacao.ts (parte 1): os testes exigem que `codigoPergunta` e `temNumeracao` sejam exportados, que `numeracaoOriginal` exista em `VersaoImportada` e seja `true` também quando a única pergunta numerada é um campo reconhecido da RN-050 (ex.: "2) Nome do entrevistado"), e que `montarVersaoAntiga` devolva a marca. Não vi o código; a parte 1 precisa garantir isso.
- [ALTO] apps/api/src/regras/importacao.ts (parte 1): o teste de "4-" e de "12.Você" assume que a regex `^\s*(\d+)[.)-]` e a transformação T ficam coerentes com `transformar`, que não pode mudar. A parte 1 precisa manter `transformar` intacto.
- [DIVIDA] tests/unit/numeracao-importacao.test.ts: o bloco final (validação da saída, ajustes, distribuição) cobre código antigo só para a mutação. Fica sem relação direta com o RF-019, mas não causa dano. Sem uso de dado pessoal real; enunciados são sintéticos; sem supressão de alerta, sem dependência nova, sem mudança em `package.json`.

Nenhum defeito provado nos arquivos desta parte: não há segredo, dado pessoal, atalho para passar teste nem supressão de alerta. Os resultados esperados batem com CA-089, CA-045 e RN-058 (itens 1 a 3).

VEREDITO: APROVADO
