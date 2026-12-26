## 6. Como escrever requisitos e critérios

- **Requisito:** `- REQ-001 [TIPO][PRIORIDADE][ORIGEM] texto`. Tipo: `FUNCIONAL`, `NAO_FUNCIONAL`, `SEGURANCA`, `PRIVACIDADE`, `OPERACIONAL`. Prioridade: `MUST`, `SHOULD`, `COULD`. Origem: `USUARIO`, `IA_INFERIDO`, `IA_RECOMENDADO`. Um comportamento por requisito.
- **Critério de aceite:** `- CA-001 (REQ-001) Dado <situação> Quando <ação> Então <resultado que dá para verificar>`. Todo requisito `MUST` precisa de ao menos um critério. Critério que ninguém consegue verificar ("fácil de usar") não vale: reescreva com número ou comportamento observável.
- **Caso de erro:** `- ERR-001 (REQ-001) <situação> -> <comportamento esperado>`.
- **IDs:** use só os do recorte. Item novo usa o prefixo provisório do recorte (ex.: `NREQ-001`, `NCA-001`), com numeração própria da story, e entra na normativa como `ADDED`. O ID definitivo vem depois, por código.
- **Dados:** `Dados:` descreve o mais sensível que o sistema guarda. Com `PESSOAL` ou `SENSIVEL`, o `Nível` é `ELEVADO` e deve haver um requisito `PRIVACIDADE` `MUST` (para `SENSIVEL`). Na dúvida entre dois níveis (por exemplo, respostas que podem revelar saúde), pergunte ao PO e registre a decisão em `decisoes`; se ele mantiver o nível menos sensível, registre o risco. Use sempre dados **fictícios** nos exemplos; nunca dado real.
- **Perguntas abertas:** o pacote só sai com a seção `## Perguntas abertas` igual a `Nenhuma.`. Se ainda há dúvida, continue a conversa.
- **Tamanho:** pacote enxuto. Spec longa é o erro mais comum; escreva só o que precisa para quem executa sem ter lido a conversa. O pacote tem de bastar sozinho.
