# Revisão: código

## Achados
- [MELHORIA] tests/unit/pagina-demo-titulo.test.ts: o teste NCA-001 também confere `__DADOS__`, as seções e o `<script>` (ADR-004). Isso funciona como proteção, mas mistura duas verificações no mesmo caso; um caso separado deixaria a falha mais clara.
- [MELHORIA] registros/controle_mudancas.csv: a CHG-023 deixa a propagação para REQ, PLANO e matriz pendente (status "aceita, propagação pendente"). Lembrar de pedir a nova versão normativa depois do merge.

Conferido, sem achado:
- apps/api/src/demo/pagina.ts: só as linhas do `<title>` e do `<h1>` mudaram, com o literal exato "MinhaPesquisa - Gestor de Formulários de Pesquisa" (hífen simples, acento correto). Texto fixo, sem interpolação de entrada do usuário (sem risco de injeção). O aviso, o CSS, o script e o marcador `__DADOS__` ficam intactos.
- Sem supressão de alerta, sem segredo, sem dado pessoal, sem log novo, sem dependência nova, sem mudança em `package.json`.
- O teste não é atalho: compara o texto exato extraído das tags e ausência do texto antigo sem diferenciar maiúsculas, conforme ADR-002.
- Autorização, validação de entrada, concorrência, erros e telas: não se aplicam, pois nenhuma rota, entrada ou fluxo mudou.

VEREDITO: APROVADO
