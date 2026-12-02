// Registro append-only das eliminações feitas depois do último backup (DEC-120), fora do banco e do
// .mpbak: cada linha só tem identificadores e datas, sem dado pessoal (RN-028). O `descarte_pagina`
// do Cancelar do aviso ERR-047 é reaplicado na restauração, para o banco restaurado não ressuscitar a
// folha removida (DEC-242 (4), Q-139).

import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { linha, sql, type Executor } from '../infra/banco.js';
import type { Nucleo } from '../nucleo.js';

export interface LinhaEliminacao {
  tenantId: string;
  motivo: string;
  aplicacaoId: string | null;
  paginaAplicacaoId: string | null;
  eliminadoEm: Date;
}

/** Diretório do `eliminacoes.log`; sem configuração, o arquivo não é gravado. */
export function pastaEliminacoes(n: Nucleo): string | null {
  return n.config.pastaEliminacoes ?? n.config.pastaBackup ?? n.config.pastaDados ?? null;
}

/** Acrescenta uma linha ao `eliminacoes.log` (arquivo append-only no disco de backup). */
export async function registrarEliminacao(n: Nucleo, dados: LinhaEliminacao): Promise<void> {
  const pasta = pastaEliminacoes(n);
  if (!pasta) return;
  await mkdir(pasta, { recursive: true });
  const registro = {
    tenant_id: dados.tenantId,
    motivo: dados.motivo,
    aplicacao_id: dados.aplicacaoId,
    pagina_aplicacao_id: dados.paginaAplicacaoId,
    eliminado_em: dados.eliminadoEm.toISOString(),
  };
  await appendFile(join(pasta, 'eliminacoes.log'), `${JSON.stringify(registro)}\n`, 'utf8');
}

/** Lê as linhas do `eliminacoes.log` em ordem de gravação; arquivo ausente devolve vazio. */
export async function lerEliminacoesLog(n: Nucleo): Promise<LinhaEliminacao[]> {
  const pasta = pastaEliminacoes(n);
  if (!pasta) return [];
  let texto: string;
  try {
    texto = await readFile(join(pasta, 'eliminacoes.log'), 'utf8');
  } catch {
    return [];
  }
  return texto
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => {
      const o = JSON.parse(l) as { tenant_id: string; motivo: string; aplicacao_id: string | null; pagina_aplicacao_id: string | null; eliminado_em: string };
      return { tenantId: o.tenant_id, motivo: o.motivo, aplicacaoId: o.aplicacao_id, paginaAplicacaoId: o.pagina_aplicacao_id, eliminadoEm: new Date(o.eliminado_em) };
    });
}

/**
 * Reaplica os `descarte_pagina` posteriores a `desde` no banco restaurado: remove a linha da folha
 * (se o backup ainda a tinha) e leva a aplicação ao estado do Cancelar. Idempotente: folha já
 * ausente não muda nada.
 */
export async function reaplicarEliminacoes(n: Nucleo, tx: Executor, desde: Date): Promise<void> {
  // `>=`: o Cancelar pode ter o mesmo instante do backup no relógio do teste, e ainda assim é
  // posterior a ele (CA-073, exemplo 4).
  const linhas = (await lerEliminacoesLog(n)).filter((l) => l.motivo === 'descarte_pagina' && l.eliminadoEm >= desde);
  for (const l of linhas) {
    if (!l.aplicacaoId || !l.paginaAplicacaoId) continue;
    const removida = await linha<{ id: string; chave_storage: string }>(
      tx,
      sql`DELETE FROM pagina_aplicacao WHERE id = ${l.paginaAplicacaoId} RETURNING id, chave_storage`,
    );
    if (!removida) continue;
    // O objeto da folha removida não volta com a restauração (DEC-242 (4), CA-073, exemplo 4).
    await n.config.armazenamento.apagar(removida.chave_storage);
    // Mesmo estado do Cancelar parcial: restaura o que o pedido pendente guardou (RN-056, item 6).
    await tx.execute(sql`
      UPDATE aplicacao SET estado = 'identificacao_pendente', aviso = coalesce(aviso_anterior, 'ERR-004'),
                           versao_id = versao_anterior_id, data_aplicacao = data_anterior,
                           local_aplicacao = local_anterior, aviso_anterior = NULL,
                           versao_anterior_id = NULL, data_anterior = NULL, local_anterior = NULL,
                           lote_pendente = NULL, versao = versao + 1
       WHERE id = ${l.aplicacaoId}`);
    await tx.execute(sql`
      UPDATE pagina_aplicacao SET numero_pagina = NULL, localizada_em = NULL, pagina_localizada = NULL,
               confianca_localizacao = NULL, confianca_identificacao = NULL, perguntas_reconhecidas = NULL,
               regioes = NULL, regiao_assinatura = NULL
       WHERE aplicacao_id = ${l.aplicacaoId} AND tipo = 'formulario' AND expurgada_em IS NULL`);
  }
}
