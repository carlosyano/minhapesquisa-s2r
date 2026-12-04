// Registro append-only das eliminações feitas depois do último backup (DEC-120), fora do banco e do
// .mpbak: cada linha só tem identificadores e datas, sem dado pessoal (RN-028). O `descarte_pagina`
// do Cancelar do aviso ERR-047 é reaplicado na restauração, para o banco restaurado não ressuscitar a
// folha removida (DEC-242 (4), Q-139).
//
// Com o disco de backup desconectado, a linha vai para uma fila local na pasta de dados e é
// descarregada no `eliminacoes.log` na próxima execução do backup (DEC-120, ADR-006).

import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { linha, sql, type Executor } from '../infra/banco.js';
import { DIA, somar } from '../infra/relogio.js';
import type { Nucleo } from '../nucleo.js';

const ARQUIVO = 'eliminacoes.log';
const ARQUIVO_FILA = 'eliminacoes-fila.log';
/** Validade do registro na ListaEliminacoes (ENT-019), como no Cancelar. */
const VALIDADE_LISTA = 180 * DIA;

export interface LinhaEliminacao {
  tenantId: string;
  motivo: string;
  aplicacaoId: string | null;
  paginaAplicacaoId: string | null;
  eliminadoEm: Date;
}

/** Pastas necessárias; o núcleo inteiro satisfaz a forma (config é público). */
export interface PastasEliminacao {
  pastaEliminacoes?: string;
  pastaBackup?: string;
  pastaDados?: string;
}

type ComPastas = { config: PastasEliminacao };

type RegistroLog = {
  tenant_id: string;
  motivo: string;
  aplicacao_id: string | null;
  pagina_aplicacao_id: string | null;
  eliminado_em: string;
};

/** Diretório do `eliminacoes.log`; sem configuração, o arquivo não é gravado. */
export function pastaEliminacoes(n: ComPastas): string | null {
  return n.config.pastaEliminacoes ?? n.config.pastaBackup ?? n.config.pastaDados ?? null;
}

/** Diretório da fila local, usada enquanto o disco de backup está desconectado. */
function pastaFila(n: ComPastas): string | null {
  return n.config.pastaDados ?? null;
}

function serializar(dados: LinhaEliminacao): string {
  const registro: RegistroLog = {
    tenant_id: dados.tenantId,
    motivo: dados.motivo,
    aplicacao_id: dados.aplicacaoId,
    pagina_aplicacao_id: dados.paginaAplicacaoId,
    eliminado_em: dados.eliminadoEm.toISOString(),
  };
  return `${JSON.stringify(registro)}\n`;
}

async function acrescentar(pasta: string, arquivo: string, texto: string): Promise<void> {
  await mkdir(pasta, { recursive: true });
  await appendFile(join(pasta, arquivo), texto, 'utf8');
}

async function lerArquivo(pasta: string, arquivo: string): Promise<string> {
  try {
    return await readFile(join(pasta, arquivo), 'utf8');
  } catch {
    return '';
  }
}

function interpretar(texto: string): LinhaEliminacao[] {
  return texto
    .split('\n')
    .filter((l) => l.trim() !== '')
    .flatMap((l) => {
      try {
        const o = JSON.parse(l) as RegistroLog;
        return [{
          tenantId: o.tenant_id,
          motivo: o.motivo,
          aplicacaoId: o.aplicacao_id,
          paginaAplicacaoId: o.pagina_aplicacao_id,
          eliminadoEm: new Date(o.eliminado_em),
        }];
      } catch {
        // Linha corrompida por gravação interrompida não derruba a restauração inteira (DEC-120).
        return [];
      }
    });
}

/**
 * Acrescenta uma linha ao `eliminacoes.log` (arquivo append-only no disco de backup). Se o disco não
 * estiver acessível, guarda na fila local para o backup seguinte (DEC-120, ADR-006).
 */
export async function registrarEliminacao(n: ComPastas, dados: LinhaEliminacao): Promise<void> {
  const texto = serializar(dados);
  const destino = pastaEliminacoes(n);
  // No disco de backup, a pasta tem de existir: criar o caminho criaria o ponto de montagem na
  // máquina e o registro ficaria fora do disco externo (AME-006).
  const noDiscoDeBackup = !n.config.pastaEliminacoes && !!n.config.pastaBackup && destino === n.config.pastaBackup;
  if (destino && (!noDiscoDeBackup || existsSync(destino))) {
    try {
      await acrescentar(destino, ARQUIVO, texto);
      return;
    } catch {
      // Disco de backup desconectado ou sem permissão: cai na fila local.
    }
  }
  const fila = pastaFila(n);
  if (!fila) return;
  await acrescentar(fila, ARQUIVO_FILA, texto);
}

/**
 * Lê as linhas do `eliminacoes.log` em ordem de gravação, incluindo as que ainda estão na fila local
 * à espera do disco de backup; arquivo ausente devolve vazio.
 */
export async function lerEliminacoesLog(n: ComPastas): Promise<LinhaEliminacao[]> {
  const destino = pastaEliminacoes(n);
  const fila = pastaFila(n);
  const fontes: { pasta: string; arquivo: string }[] = [];
  if (destino) fontes.push({ pasta: destino, arquivo: ARQUIVO });
  if (fila && fila !== destino) fontes.push({ pasta: fila, arquivo: ARQUIVO_FILA });
  const textos = await Promise.all(fontes.map((f) => lerArquivo(f.pasta, f.arquivo)));
  return textos.flatMap(interpretar);
}

/** Descarrega a fila local no `eliminacoes.log` do disco de backup (chamado no backup). */
export async function descarregarEliminacoes(n: ComPastas): Promise<void> {
  const destino = pastaEliminacoes(n);
  const fila = pastaFila(n);
  if (!destino || !fila || fila === destino) return;
  const origem = join(fila, ARQUIVO_FILA);
  if (!existsSync(origem)) return;
  // Renomeia antes de ler: uma linha nova gravada na fila enquanto o backup copia vai para um
  // arquivo novo e não se perde entre a leitura e a remoção (DEC-120).
  const emCurso = join(fila, `${ARQUIVO_FILA}.${randomUUID()}`);
  try {
    await rename(origem, emCurso);
  } catch {
    // A fila sumiu entre a checagem e a troca (outro backup a descarregou): nada a fazer.
    return;
  }
  try {
    const texto = await readFile(emCurso, 'utf8');
    if (texto.trim() !== '') await acrescentar(destino, ARQUIVO, texto.endsWith('\n') ? texto : `${texto}\n`);
  } finally {
    await rm(emCurso, { force: true });
  }
}

/**
 * Reaplica os `descarte_pagina` posteriores a `desde` no banco restaurado: remove a linha da folha
 * (se o backup ainda a tinha), registra a eliminação na `lista_eliminacoes` e leva a aplicação ao
 * estado do Cancelar. Idempotente: folha já ausente não muda nada. Devolve as chaves de
 * armazenamento a apagar depois do commit da transação.
 */
export async function reaplicarEliminacoes(n: Nucleo, tx: Executor, desde: Date): Promise<string[]> {
  // `>=`: o Cancelar pode ter o mesmo instante do backup no relógio do teste, e ainda assim é
  // posterior a ele (CA-073, exemplo 4).
  const linhas = (await lerEliminacoesLog(n)).filter((l) => l.motivo === 'descarte_pagina' && l.eliminadoEm >= desde);
  const apagar: string[] = [];
  for (const l of linhas) {
    if (!l.aplicacaoId || !l.paginaAplicacaoId) continue;
    const removida = await linha<{ id: string; chave_storage: string }>(
      tx,
      sql`DELETE FROM pagina_aplicacao WHERE id = ${l.paginaAplicacaoId} RETURNING id, chave_storage`,
    );
    if (!removida) continue;
    // A prova da eliminação volta para o banco restaurado, como no Cancelar (ENT-019).
    await tx.execute(sql`
      INSERT INTO lista_eliminacoes (id, tenant_id, motivo, aplicacao_id, pagina_aplicacao_id, eliminado_em, valido_ate)
      VALUES (${n.id()}, ${l.tenantId}, 'descarte_pagina', ${l.aplicacaoId}, ${l.paginaAplicacaoId},
              ${l.eliminadoEm}, ${somar(l.eliminadoEm, VALIDADE_LISTA)})
      ON CONFLICT DO NOTHING`);
    // A aplicação é restaurada uma única vez por pedido pendente: o mesmo cancelamento pode ter
    // várias folhas (CA-073, exemplo 3), e depois da primeira volta o `lote_pendente` já é nulo.
    const pendente = await linha<{ pendente: boolean }>(
      tx,
      sql`SELECT lote_pendente IS NOT NULL AS pendente FROM aplicacao WHERE id = ${l.aplicacaoId}`,
    );
    if (!pendente?.pendente) {
      apagar.push(removida.chave_storage);
      continue;
    }
    // Mesmo estado do Cancelar parcial (RN-056, item 6): limpa a identificação das folhas que ficam
    // só quando a versão restaurada difere da do pedido cancelado, como faz o Cancelar.
    await tx.execute(sql`
      UPDATE pagina_aplicacao SET numero_pagina = NULL, localizada_em = NULL, pagina_localizada = NULL,
               confianca_localizacao = NULL, confianca_identificacao = NULL, perguntas_reconhecidas = NULL,
               regioes = NULL, regiao_assinatura = NULL
       WHERE aplicacao_id = ${l.aplicacaoId} AND tipo = 'formulario' AND expurgada_em IS NULL
         AND EXISTS (SELECT 1 FROM aplicacao
                      WHERE id = ${l.aplicacaoId} AND versao_anterior_id IS DISTINCT FROM versao_id)`);
    await tx.execute(sql`
      UPDATE aplicacao SET estado = 'identificacao_pendente', aviso = coalesce(aviso_anterior, 'ERR-004'),
                           versao_id = versao_anterior_id, data_aplicacao = data_anterior,
                           local_aplicacao = local_anterior, aviso_anterior = NULL,
                           versao_anterior_id = NULL, data_anterior = NULL, local_anterior = NULL,
                           lote_pendente = NULL, versao = versao + 1
       WHERE id = ${l.aplicacaoId} AND lote_pendente IS NOT NULL`);
    // O objeto só é apagado depois do commit, pelo chamador.
    apagar.push(removida.chave_storage);
  }
  return apagar;
}
