// Resposta ao aviso de arquivo diferente do formulário escolhido (RN-056, DEC-238 a DEC-242):
// Prosseguir segue a análise sem nova chamada de IA; Cancelar descarta o formulário respondido (a
// aplicação inteira no envio inicial, só as folhas do pedido pendente depois de um
// `addApplicationPages`). Usado por `resolveFormMismatch` e por `discardApplication` com o aviso
// ERR-047 pendente. Toda a gravação é condicional ao estado e ao aviso.

import { parametro } from '../escopo.js';
import { linha, linhas, sql, type Executor } from '../infra/banco.js';
import { ErroApi } from '../infra/erros.js';
import { DIA, somar } from '../infra/relogio.js';
import { iniciarLeitura } from '../leitura/dominio.js';
import { perguntasDaVersao } from '../leitura/worker.js';
import type { LinhaEliminacao } from '../manutencao/eliminacoes-log.js';
import { Nucleo, type SessaoAtiva } from '../nucleo.js';
import { conferirPaginas, type FolhaLocalizada } from '../regras/papel-antigo.js';
import { lerConteudoQr } from '../regras/upload.js';
import { chaveRecorte } from '../infra/armazenamento.js';

/** Validade do registro na ListaEliminacoes (ENT-019). */
const VALIDADE_LISTA = 180 * DIA;

interface AppDivergencia {
  id: string;
  tenant_id: string;
  estado: string;
  aviso: string | null;
  versao_id: string | null;
  formulario_id: string | null;
  projeto_id: string;
  paginas_informadas: boolean;
  diferenca_confirmada: boolean;
  lote_pendente: string | null;
  aviso_anterior: string | null;
  versao_anterior_id: string | null;
}

interface FolhaDiv {
  id: string;
  ordem_envio: number;
  qr_codigo: string | null;
  numero_pagina: number | null;
  chave_storage: string;
  pagina_localizada: number | null;
  confianca_localizacao: string | null;
  localizada_em: Date | null;
}

export interface ResultadoDivergencia {
  /** Chaves de armazenamento a apagar depois do commit. */
  apagar: string[];
  /** Linhas do `eliminacoes.log` a gravar depois do commit (DEC-120). */
  eliminacoes: LinhaEliminacao[];
}

/** Carrega a aplicação travada; fora de `identificacao_pendente` com ERR-047 → 409 ERR-018. */
async function carregar(tx: Executor, aplicacaoId: string): Promise<AppDivergencia> {
  const a = await linha<AppDivergencia>(
    tx,
    sql`SELECT id, tenant_id, estado, aviso, versao_id, formulario_id, projeto_id, paginas_informadas,
               diferenca_confirmada, lote_pendente, aviso_anterior, versao_anterior_id
          FROM aplicacao WHERE id = ${aplicacaoId} FOR UPDATE`,
  );
  if (!a || a.estado !== 'identificacao_pendente' || a.aviso !== 'ERR-047') throw new ErroApi('ERR-018');
  return a;
}

/** Folhas de formulário da aplicação, na ordem do envio. */
function folhasDe(tx: Executor, aplicacaoId: string): Promise<FolhaDiv[]> {
  return linhas<FolhaDiv>(
    tx,
    sql`SELECT id, ordem_envio, qr_codigo, numero_pagina, chave_storage, pagina_localizada,
               confianca_localizacao::text AS confianca_localizacao, localizada_em
          FROM pagina_aplicacao
         WHERE aplicacao_id = ${aplicacaoId} AND tipo = 'formulario' AND expurgada_em IS NULL
         ORDER BY ordem_envio, id`,
  );
}

/**
 * Prosseguir: mantém formulário e versão, grava `diferenca_confirmada`, audita e segue as
 * conferências da RN-052 sem nova chamada de IA. Se as páginas não forem reconhecidas, a aplicação
 * fica em `identificacao_pendente` com ERR-004 e a data e o local do envio não são aplicados
 * (DEC-186); senão fica em leitura, com a leitura solicitada pelo outbox.
 */
async function prosseguir(n: Nucleo, tx: Executor, ator: SessaoAtiva, a: AppDivergencia): Promise<void> {
  const r = await linhas(
    tx,
    sql`UPDATE aplicacao SET diferenca_confirmada = true, estado = 'em_leitura', aviso = NULL,
               aviso_anterior = NULL, versao_anterior_id = NULL, data_anterior = NULL,
               local_anterior = NULL, lote_pendente = NULL, versao = versao + 1
         WHERE id = ${a.id} AND estado = 'identificacao_pendente' AND aviso = 'ERR-047'
         RETURNING id`,
  );
  if (!r.length) throw new ErroApi('ERR-018');
  await n.auditar(tx, ator, 'FORMULARIO_DIVERGENTE_PROSSEGUIU', 'Aplicacao', a.id, { formulario_id: a.formulario_id, versao_id: a.versao_id });

  const folhas = await folhasDe(tx, a.id);
  const v = (await linha<{ numero: number; total_paginas: number }>(tx, sql`SELECT numero, total_paginas FROM versao WHERE id = ${a.versao_id}`))!;
  const perguntas = await perguntasDaVersao(tx, a.versao_id!);
  const comPerguntas = new Set(perguntas.map((p) => p.pagina));
  const semPerguntas = new Set(Array.from({ length: v.total_paginas }, (_, i) => i + 1).filter((pagina) => !comPerguntas.has(pagina)));
  const limite = Number(await parametro(tx, 'limite_confianca_localizacao', ator.tenantId, a.projeto_id));
  const conferir: FolhaLocalizada[] = folhas.map((f) => {
    const qr = f.qr_codigo ? lerConteudoQr(f.qr_codigo) : null;
    return {
      id: f.id,
      paginaQr: qr && qr.versao === v.numero ? qr.pagina : null,
      paginaLocalizada: f.pagina_localizada,
      confianca: f.confianca_localizacao === null ? null : Number(f.confianca_localizacao),
      numeroPagina: f.numero_pagina,
    };
  });
  const paginas = conferirPaginas(conferir, { total: v.total_paginas, semPerguntas, limite, informadas: a.paginas_informadas });
  if (!paginas) {
    // Nada é lido agora. A data e o local do envio continuam guardados até o identifyApplication
    // confirmar a versão e as páginas, como no ERR-004 comum (DEC-186).
    await tx.execute(sql`
      UPDATE aplicacao SET estado = 'identificacao_pendente', aviso = 'ERR-004', versao = versao + 1
       WHERE id = ${a.id} AND estado = 'em_leitura'`);
    await tx.execute(sql`UPDATE tarefa_leitura SET situacao = 'cancelada' WHERE aplicacao_id = ${a.id} AND situacao = 'pendente'`);
    return;
  }
  // Páginas reconhecidas: a leitura segue pelo worker, que cria os itens e as tarefas (RN-052).
  await iniciarLeitura(n, tx, ator.tenantId, a.id);
}

/**
 * Cancelar: no envio inicial descarta a aplicação inteira (DEC-077); com `lote_pendente`, remove só
 * as folhas do pedido, restaura o estado anterior e registra um `descarte_pagina` por folha. Devolve
 * as chaves de armazenamento a apagar fora da transação.
 */
async function cancelar(n: Nucleo, tx: Executor, ator: SessaoAtiva, a: AppDivergencia, motivo: string | null): Promise<ResultadoDivergencia> {
  const agora = n.agora();
  const aplicar = async () => {
    const r = await linhas(
      tx,
      sql`UPDATE aplicacao SET estado = 'identificacao_pendente', aviso = 'ERR-047'
           WHERE id = ${a.id} AND estado = 'identificacao_pendente' AND aviso = 'ERR-047' RETURNING id`,
    );
    if (!r.length) throw new ErroApi('ERR-018');
  };

  if (a.lote_pendente === null) {
    await aplicar();
    // Envio inicial: descarta a aplicação inteira (mesmo efeito do discardApplication, DEC-077).
    const paginas = await linhas<{ id: string; chave_storage: string }>(
      tx,
      sql`UPDATE pagina_aplicacao SET expurgada_em = ${agora}, nome_arquivo = NULL
           WHERE aplicacao_id = ${a.id} AND expurgada_em IS NULL RETURNING id, chave_storage`,
    );
    const itens = await linhas<{ id: string }>(
      tx,
      sql`UPDATE item_resposta SET valor_ia = NULL, valor_final = NULL, confianca = NULL WHERE aplicacao_id = ${a.id} RETURNING id`,
    );
    await tx.execute(sql`UPDATE tarefa_leitura SET situacao = 'cancelada' WHERE aplicacao_id = ${a.id} AND situacao = 'pendente'`);
    // O motivo só é gravado quando o pedido é um `discardApplication` que vai a `descartada`
    // (DEC-242 (7)); o Cancelar de `resolveFormMismatch` não tem motivo.
    await tx.execute(sql`
      UPDATE aplicacao SET estado = 'descartada', aviso = NULL, motivo_descarte = ${n.cifrar(motivo)},
                           local_aplicacao = NULL, data_aplicacao = NULL, cpf_hash = NULL, manter_cadastro = NULL,
                           respondente_anterior_id = NULL, cpf_exibido_em = NULL,
                           aviso_anterior = NULL, versao_anterior_id = NULL, data_anterior = NULL, local_anterior = NULL,
                           lote_pendente = NULL, versao = versao + 1
       WHERE id = ${a.id}`);
    await tx.execute(sql`
      INSERT INTO lista_eliminacoes (id, tenant_id, motivo, aplicacao_id, eliminado_em, valido_ate)
      VALUES (${n.id()}, ${ator.tenantId}, 'descarte_aplicacao', ${a.id}, ${agora}, ${somar(agora, VALIDADE_LISTA)})`);
    await n.auditar(tx, ator, 'FORMULARIO_DIVERGENTE_CANCELOU', 'Aplicacao', a.id, { formulario_id: a.formulario_id, versao_id: a.versao_id });
    return { apagar: [...paginas.map((p) => p.chave_storage), ...itens.map((i) => chaveRecorte(ator.tenantId, a.id, i.id))], eliminacoes: [] };
  }

  await aplicar();
  // Cancelar parcial: remove só as folhas do pedido pendente e restaura o estado anterior (Q-141).
  const removidas = await linhas<{ id: string; chave_storage: string; ordem_envio: number }>(
    tx,
    sql`DELETE FROM pagina_aplicacao
         WHERE aplicacao_id = ${a.id} AND lote_envio = ${a.lote_pendente}
         RETURNING id, chave_storage, ordem_envio`,
  );
  const eliminacoes: LinhaEliminacao[] = [];
  for (const p of removidas) {
    await tx.execute(sql`
      INSERT INTO lista_eliminacoes (id, tenant_id, motivo, aplicacao_id, pagina_aplicacao_id, eliminado_em, valido_ate)
      VALUES (${n.id()}, ${ator.tenantId}, 'descarte_pagina', ${a.id}, ${p.id}, ${agora}, ${somar(agora, VALIDADE_LISTA)})`);
    // O log é gravado depois do commit; se o commit falhar, nenhuma folha nunca cancelada é reaplicada.
    eliminacoes.push({ tenantId: ator.tenantId, motivo: 'descarte_pagina', aplicacaoId: a.id, paginaAplicacaoId: p.id, eliminadoEm: agora });
  }
  // A folha que fica perde a página e a identificação só quando a versão restaurada difere da do
  // pedido cancelado (RN-056, item 6); com a mesma versão, a identificação continua válida.
  if (a.versao_anterior_id !== a.versao_id) {
    await tx.execute(sql`
      UPDATE pagina_aplicacao SET numero_pagina = NULL, localizada_em = NULL, pagina_localizada = NULL,
               confianca_localizacao = NULL, confianca_identificacao = NULL, perguntas_reconhecidas = NULL,
               regioes = NULL, regiao_assinatura = NULL
       WHERE aplicacao_id = ${a.id} AND tipo = 'formulario' AND expurgada_em IS NULL`);
  }
  await tx.execute(sql`
    UPDATE aplicacao SET estado = 'identificacao_pendente', aviso = coalesce(aviso_anterior, 'ERR-004'),
                         versao_id = versao_anterior_id, data_aplicacao = data_anterior, local_aplicacao = local_anterior,
                         aviso_anterior = NULL, versao_anterior_id = NULL, data_anterior = NULL, local_anterior = NULL,
                         lote_pendente = NULL, versao = versao + 1
     WHERE id = ${a.id}`);
  await tx.execute(sql`UPDATE tarefa_leitura SET situacao = 'cancelada' WHERE aplicacao_id = ${a.id} AND situacao = 'pendente'`);
  await n.auditar(tx, ator, 'FORMULARIO_DIVERGENTE_CANCELOU', 'Aplicacao', a.id, { formulario_id: a.formulario_id, versao_id: a.versao_anterior_id });
  return { apagar: removidas.map((p) => p.chave_storage), eliminacoes };
}

/** Resposta da usuária ao aviso ERR-047 (Prosseguir ou Cancelar). */
export async function resolverDivergencia(
  n: Nucleo,
  tx: Executor,
  ator: SessaoAtiva,
  aplicacaoId: string,
  acao: 'prosseguir' | 'cancelar',
  motivo: string | null = null,
): Promise<ResultadoDivergencia> {
  const a = await carregar(tx, aplicacaoId);
  if (acao === 'prosseguir') {
    await prosseguir(n, tx, ator, a);
    return { apagar: [], eliminacoes: [] };
  }
  return cancelar(n, tx, ator, a, motivo);
}
