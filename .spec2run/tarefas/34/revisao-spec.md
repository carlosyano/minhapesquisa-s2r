# Revisão: spec

## Achados
- [MELHORIA] spec.md (Contexto): a SPEC diz que hoje o título é "MinhaPesquisa - Modo de Demonstração" no cabeçalho e na aba. Em `apps/api/src/demo/pagina.ts` o texto real é diferente: `<title>MinhaPesquisa — demonstração</title>` (linha 10) e `<h1>MinhaPesquisa — modo de demonstração</h1>` (linha 30), com travessão e sem maiúsculas. A SPEC deveria registrar os textos reais, ou dizer que o pedido os descreve de forma aproximada. Isso evita que NCA-003 (que procura "Modo de Demonstração" com maiúsculas) passe por não achar nada, sem provar que o título antigo saiu. O critério deve exigir a ausência do texto antigo sem diferenciar maiúsculas de minúsculas, e que o título novo seja exatamente o texto de NRN-001 (hífen simples, como no pedido).
- [MELHORIA] spec.md (NRF-003 / NCA-004): se houver teste existente que confira o título ou o h1 antigos, ele vai quebrar com a troca. A SPEC deveria dizer que esse teste pode ser atualizado só no trecho do título. Hoje NRF-003 ("nada mais muda") entra em conflito com isso.
- [MELHORIA] spec.md (Fora do escopo): citar que o comentário de cabeçalho do arquivo, as mensagens de log e a documentação (ARCHITECTURE.md §9) continuam falando de "modo de demonstração" de propósito. O pedido só trata do título visível, e a SPEC já cobre isso em parte.
- [MELHORIA] spec.md (Nível/Dados): o nível ELEVADO é exigido pelo repositório e os dados são SINTETICO, o que está coerente. Não há requisito de segurança ou privacidade faltando. É só um texto estático, sem entrada do usuário.
- Conferido: os três requisitos (NRF-001 a NRF-003) vêm do pedido e estão marcados USUARIO corretamente. Nenhum requisito foi inventado. Cada MUST tem critério de aceite, e os IDs usam o prefixo N sem colidir com a REQ. Não há perguntas abertas, e não encontrei lacuna de negócio.

VEREDITO: APROVADO
