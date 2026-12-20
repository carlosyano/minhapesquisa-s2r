// Conferência da importação de formulário (RF-011, pedido #47): confirmação (cria o formulário e a
// versão 1 em rascunho sobre a estrutura lida) e descarte (cancelamento, logout e fim de sessão).
// A estrutura lida fica em `importacao_formulario.estrutura` só em `aguardando_conferencia`
// (CHECK `ck_importacao_estrutura`); confirmar ou descartar zeram a estrutura na transação, e os
// arquivos são apagados depois do commit. Nada do conteúdo lido entra em log ou auditoria (RN-028).

import { criarFormularioRascunho, gravarConteudo } from './conteudo.js';
import { sql, type Executor } from '../infra/banco.js';
import { ErroApi } from '../infra/erros.js';
import type { Nucleo } from '../nucleo.js';
import { reaplicarCampos } from '../regras/campos-padrao.js';
import { normalizarConteudo, type PerguntaEntrada } from '../regras/formularios.js';
import { temNumeracao } from '../regras/importacao.js';

/** Pasta da importação na pasta privada de imagens, fora das pastas de aplicação (PLANO §4.8). */
export const pastaImportacao = (tenantId: string, importacaoId: string) => `tenant/${tenantId}/importacao/${importacaoId}/`;
export const chavePaginaImportacao = (tenantId: string, importacaoId: string, pagina: number) => `${pastaImportacao(tenantId, importacaoId)}${pagina}.jpg`;

export interface ImportacaoConferencia {
  id: string;
  projeto_id: string;
  nome_formulario: string;
  estado: string;
  total_paginas: number;
  formulario_id: string | null;
  versao_id: string | null;
  avisos: unknown[] | null;
  criada_em: Date;
  concluida_em: Date | null;
  criada_por: string;
  papel_antigo: boolean;
  estrutura: unknown[] | null;
  sessao_id: string | null;
}

export interface AtorConferencia {
  tenantId: string;
  usuarioId: string | null;
  ip: string | null;
}

export type MotivoDescarte = 'usuario' | 'logout' | 'expiracao';

export interface AlvoDescarte {
  tenantId: string;
  importacaoId: string;
  totalPaginas: number;
}

/**
 * Confirmação explícita: reaplica a RN-050, normaliza o conteúdo e cria o formulário e a versão 1
 * em rascunho na mesma transação, auditando `IMPORTACAO_FORMULARIO`. A estrutura sai da linha na
 * mesma transação; os arquivos são apagados depois do commit pelo chamador.
 */
export async function confirmarImportacao(n: Nucleo, tx: Executor, ator: AtorConferencia, imp: ImportacaoConferencia): Promise<void> {
  if (imp.estado !== 'aguardando_conferencia') throw new ErroApi('ERR-018', { estado: imp.estado });
  const estrutura = (imp.estrutura ?? []) as PerguntaEntrada[];
  const perguntas = normalizarConteudo(reaplicarCampos(estrutura), []);
  const { formId, versaoId } = await criarFormularioRascunho(n, tx, { tenantId: ator.tenantId, projetoId: imp.projeto_id, nome: imp.nome_formulario });
  await gravarConteudo(n, tx, ator.tenantId, versaoId, perguntas, []);
  const numeracaoOriginal = temNumeracao(estrutura.map((p) => p.enunciado));
  await tx.execute(sql`UPDATE versao SET numeracao_original = ${numeracaoOriginal} WHERE id = ${versaoId}`);
  if (imp.papel_antigo) await tx.execute(sql`UPDATE versao SET papel_antigo = true, total_paginas = ${imp.total_paginas} WHERE id = ${versaoId}`);
  await tx.execute(sql`
    UPDATE importacao_formulario
       SET estado = 'concluida', aviso = NULL, formulario_id = ${formId}, versao_id = ${versaoId},
           concluida_em = ${n.agora()}, chave_storage = NULL, estrutura = NULL
     WHERE id = ${imp.id}`);
  await tx.execute(sql`DELETE FROM tarefa_importacao WHERE importacao_id = ${imp.id}`);
  const avisos = Array.isArray(imp.avisos) ? imp.avisos : [];
  await n.auditar(tx, ator, 'IMPORTACAO_FORMULARIO', 'ImportacaoFormulario', imp.id, {
    formulario_id: formId,
    versao_id: versaoId,
    paginas: imp.total_paginas,
    perguntas: perguntas.length,
    avisos: avisos.length,
  });
  n.log(`importacao_concluida importacao=${imp.id} perguntas=${perguntas.length} avisos=${avisos.length}`);
}

/**
 * Descarte da estrutura lida: estado final `cancelada`, estrutura, arquivos e avisos zerados na
 * transação, tarefas apagadas e auditoria `CANCELAR_IMPORTACAO`. Só ids, contagens e o motivo
 * entram na auditoria (RN-028). Devolve o alvo da exclusão dos arquivos depois do commit.
 */
export async function descartarImportacao(
  n: Nucleo,
  tx: Executor,
  ator: AtorConferencia,
  imp: Pick<ImportacaoConferencia, 'id' | 'total_paginas'>,
  motivo: MotivoDescarte,
): Promise<AlvoDescarte> {
  await tx.execute(sql`
    UPDATE importacao_formulario
       SET estado = 'cancelada', aviso = NULL, estrutura = NULL, chave_storage = NULL, avisos = NULL, concluida_em = ${n.agora()}
     WHERE id = ${imp.id}`);
  await tx.execute(sql`DELETE FROM tarefa_importacao WHERE importacao_id = ${imp.id}`);
  await n.auditar(tx, ator, 'CANCELAR_IMPORTACAO', 'ImportacaoFormulario', imp.id, { motivo, paginas: imp.total_paginas });
  n.log(`importacao_cancelada importacao=${imp.id} motivo=${motivo}`);
  return { tenantId: ator.tenantId, importacaoId: imp.id, totalPaginas: imp.total_paginas };
}

/** Apaga os arquivos da importação descartada (repetível e sem retentativa na requisição). */
export async function apagarArquivosImportacao(n: Nucleo, alvo: AlvoDescarte): Promise<void> {
  await Promise.allSettled(
    Array.from({ length: alvo.totalPaginas }, (_, i) => n.config.armazenamento.apagar(chavePaginaImportacao(alvo.tenantId, alvo.importacaoId, i + 1))),
  );
}
