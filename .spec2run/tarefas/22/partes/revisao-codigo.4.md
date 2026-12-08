# Revisão: código (parte 4 de 4)

Arquivos lidos: tests/integracao/upload/formulario-divergente.test.ts, tests/support/formulario-divergente.ts, tests/support/harness.ts, tests/unit/motor-leitura.test.ts.

## Achados
- [ALTO] tests/support/harness.ts e tests/unit/motor-leitura.test.ts: o diff altera arquivos de teste e apoio já existentes (assinatura de `identificarPagina`, casos da identificação). Se esses testes já estavam aprovados antes do BUILDER (DEC-053), a mudança precisa vir da etapa IA-TEST e não da implementação; a máquina/quem aprova deve confirmar a origem. Pelo conteúdo, as mudanças só acompanham o contrato novo da DEC-241 (perguntas na saída, código e enunciado na entrada) e não enfraquecem nenhuma asserção.
- [ALTO] tests/support/harness.ts: a interface declara `backup.fazer`, `backup.restaurar`, `inspect.eliminacoesLog` e os campos novos de `inspect.aplicacao`/`inspect.folhas`; a implementação (test-bed.ts, parte 2, e eliminacoes-log.ts, parte 1) precisa entregar todos, com `eliminacoesLog` só com ids e datas (RN-028). Não vi essas partes.
- [MELHORIA] tests/integracao/upload/formulario-divergente.test.ts: no exemplo 1 do CA-071 a checagem das `nao_consta` usa `Object.values(c.perguntas).flat()`, correta, mas não confere os enunciados em `c.entrada`; o CA-076 cobre isso em outro arquivo (parte 3).

Sem supressão de alerta, segredo, dado pessoal real (fixtures sintéticas) ou atalho para passar teste nesta parte.

VEREDITO: APROVADO
