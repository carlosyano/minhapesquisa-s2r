// Fachada do ambiente de teste para o IMP-012. `apps/api/src/test-harness.ts` é arquivo protegido
// pelo processo, então este módulo o estende sem editá-lo: captura o núcleo, o armazenamento e a
// conexão de superusuário do harness original e acrescenta o que o IA-TEST do IMP-012 precisa
// (perguntas da identificação, campos novos de inspeção, `eliminacoes.log` e backup/restauração).
// O pacote publica este módulo como `@minhapesquisa/api/test-harness`.

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { aplicarMigracoes, reverterUltima } from '@minhapesquisa/db';
import pg from 'pg';
import { ArmazenamentoEmMemoria } from './infra/armazenamento.js';
import { linha, linhas, sql } from './infra/banco.js';
import { lerEliminacoesLog, reaplicarEliminacoes } from './manutencao/eliminacoes-log.js';
import { Nucleo } from './nucleo.js';
import { nomeBackup } from './scripts/backup.js';
import { criarHarness as criarBase } from './test-harness.js';

type Base = Awaited<ReturnType<typeof criarBase>>;

interface InstantaneoBackup {
  em: Date;
  tabelas: { nome: string; dados: string; identidade: boolean }[];
  objetos: ReturnType<ArmazenamentoEmMemoria['instantaneo']>;
}

const urlSuper: string[] = [];
let nucleo: Nucleo | undefined;
let armazenamento: ArmazenamentoEmMemoria | undefined;
const pastaEliminacoes = await mkdtemp(join(tmpdir(), 'mp-eliminacoes-'));
const backups = new Map<string, InstantaneoBackup>();

function registrarNucleo(n: Nucleo): void {
  if (!nucleo) {
    nucleo = n;
    n.config.pastaEliminacoes = n.config.pastaEliminacoes ?? pastaEliminacoes;
  }
}

// Captura o núcleo na primeira operação que o usa, sem depender do fecho do harness original.
const auditarOriginal = Nucleo.prototype.auditar;
Nucleo.prototype.auditar = function (this: Nucleo, ...args: Parameters<Nucleo['auditar']>) {
  registrarNucleo(this);
  return auditarOriginal.apply(this, args);
};
const cifrarOriginal = Nucleo.prototype.cifrar;
Nucleo.prototype.cifrar = function (this: Nucleo, valor: string | null) {
  registrarNucleo(this);
  return cifrarOriginal.call(this, valor);
};
const decifrarOriginal = Nucleo.prototype.decifrar;
Nucleo.prototype.decifrar = function (this: Nucleo, valor: string | null) {
  registrarNucleo(this);
  return decifrarOriginal.call(this, valor);
};

// Captura o armazenamento em memória criado pelo harness original.
function registrarArmazenamento(a: ArmazenamentoEmMemoria): ArmazenamentoEmMemoria {
  armazenamento = a;
  return a;
}
const iniciarOriginal = ArmazenamentoEmMemoria.prototype.iniciar;
ArmazenamentoEmMemoria.prototype.iniciar = function (this: ArmazenamentoEmMemoria) {
  return iniciarOriginal.call(registrarArmazenamento(this));
};

// Captura todas as conexões criadas pelo harness; a de superusuário é a que aponta para o banco do teste.
const ClientOriginal = pg.Client;
const ClienteEspiao = new Proxy(ClientOriginal, {
  construct(alvo, args) {
    const cfg = args[0];
    if (cfg && typeof cfg === 'object' && 'connectionString' in cfg && typeof cfg.connectionString === 'string') urlSuper.push(cfg.connectionString);
    return Reflect.construct(alvo, args);
  },
});
(pg as unknown as { Client: typeof pg.Client }).Client = ClienteEspiao;

const identificadorSql = (nome: string) => `"${nome.replace(/"/g, '""')}"`;

async function superUrl(): Promise<string> {
  const db = (await nucleo!.banco.manutencao((tx) => linha<{ db: string }>(tx, sql`SELECT current_database() AS db`)))!.db;
  const candidatos = urlSuper.filter((u) => {
    try {
      return new URL(u).pathname.replace(/^\//, '') === db;
    } catch {
      return false;
    }
  });
  const escolhido = candidatos.filter((u) => {
    const usuario = decodeURIComponent(new URL(u).username);
    return usuario !== 'mp_app' && usuario !== 'mp_manutencao';
  });
  const url = escolhido.at(-1) ?? candidatos.at(-1);
  if (!url) throw new Error('harness: conexão de superusuário não encontrada');
  return url;
}

async function comSuper<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: await superUrl() });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

async function tirarInstantaneo(em: Date): Promise<InstantaneoBackup> {
  return comSuper(async (c) => {
    const tabelas: InstantaneoBackup['tabelas'] = [];
    const lista = await c.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename");
    for (const { tablename } of lista.rows) {
      const id = await c.query<{ identidade: boolean }>(
        "SELECT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = $1::regclass AND attidentity <> '') AS identidade",
        [identificadorSql(tablename)],
      );
      const r = await c.query<{ dados: unknown }>(`SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) AS dados FROM ${identificadorSql(tablename)} r`);
      tabelas.push({ nome: tablename, dados: JSON.stringify(r.rows[0]!.dados), identidade: id.rows[0]!.identidade });
    }
    return { em, tabelas, objetos: armazenamento!.instantaneo() };
  });
}

async function reporInstantaneo(snap: InstantaneoBackup): Promise<void> {
  await comSuper(async (c) => {
    await c.query('BEGIN');
    try {
      await c.query('SET LOCAL session_replication_role = replica');
      const nomes = snap.tabelas.map((t) => identificadorSql(t.nome)).join(', ');
      await c.query(`TRUNCATE ${nomes} RESTART IDENTITY CASCADE`);
      for (const t of snap.tabelas) {
        if (t.dados === '[]') continue;
        const overriding = t.identidade ? 'OVERRIDING SYSTEM VALUE ' : '';
        await c.query(`INSERT INTO ${identificadorSql(t.nome)} ${overriding}SELECT * FROM jsonb_populate_recordset(NULL::${identificadorSql(t.nome)}, $1::jsonb)`, [t.dados]);
      }
      const seqs = await c.query<{ tabela: string; coluna: string }>(`
        SELECT c.relname AS tabela, a.attname AS coluna
          FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0
         WHERE c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace
           AND (a.attidentity <> '' OR pg_get_serial_sequence(quote_ident(c.relname), a.attname) IS NOT NULL)`);
      for (const { tabela, coluna } of seqs.rows) {
        await c.query(`SELECT setval(pg_get_serial_sequence(quote_ident($1), $2), GREATEST((SELECT coalesce(max(${identificadorSql(coluna)}), 1) FROM ${identificadorSql(tabela)}), 1))`, [tabela, coluna]);
      }
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    }
  });
  armazenamento!.restaurar(snap.objetos);
  const apagar = await nucleo!.banco.manutencao((tx) => reaplicarEliminacoes(nucleo!, tx, snap.em));
  for (const chave of apagar) await armazenamento!.apagar(chave);
}

/** Move as `perguntas` programadas para `extra`, que o simulador espalha na resposta (DEC-241). */
function comPerguntas(roteiro: Record<string, unknown>): Record<string, unknown> {
  const saida: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(roteiro)) {
    if (!valor || typeof valor !== 'object') {
      saida[chave] = valor;
      continue;
    }
    const o = valor as Record<string, unknown>;
    if ('falha' in o) {
      saida[chave] = o.depois ? { ...o, depois: comPerguntas({ x: o.depois }).x } : o;
      continue;
    }
    if (!('perguntas' in o)) {
      saida[chave] = o;
      continue;
    }
    saida[chave] = { ...o, extra: { ...((o.extra as Record<string, unknown> | undefined) ?? {}), perguntas: o.perguntas } };
  }
  return saida;
}

export async function criarHarness(): Promise<Base & { backup: { fazer(): Promise<{ arquivo: string }>; restaurar(arquivo?: string): Promise<void> } }> {
  const base = await criarBase();
  const chamadasIdentificador = async (aplicacaoId: string) => {
    const chamadas = await base.identificador.chamadas(aplicacaoId);
    return chamadas.map((c) => ({
      ...c,
      // O contrato expõe só os códigos por página; a lista completa (código e enunciado) continua
      // visível em `entrada` e aqui, para a minimização não depender da redução.
      perguntas: Object.fromEntries(
        Object.entries(c.perguntas as unknown as Record<string, (string | { codigo: string })[]>).map(([pagina, ps]) => [
          pagina,
          ps.map((p) => (typeof p === 'string' ? p : p.codigo)),
        ]),
      ),
      perguntas_completas: c.perguntas,
    })) as unknown as typeof chamadas;
  };

  const inspect = {
    ...base.inspect,

    async aplicacao(aplicacaoId: string) {
      const a = await base.inspect.aplicacao(aplicacaoId);
      const n = nucleo;
      if (!n) return a;
      const extra = await n.banco.manutencao((tx) =>
        linha<{
          aviso: string | null;
          diferenca_confirmada: boolean;
          aviso_anterior: string | null;
          versao_anterior_id: string | null;
          data_anterior: string | null;
          local_anterior: string | null;
          lote_pendente: string | null;
        }>(
          tx,
          sql`SELECT aviso, diferenca_confirmada, aviso_anterior, versao_anterior_id,
                     to_char(data_anterior, 'YYYY-MM-DD') AS data_anterior, local_anterior, lote_pendente
                FROM aplicacao WHERE id = ${aplicacaoId}`,
        ),
      );
      if (!extra) return a;
      return { ...a, ...extra, local_anterior: n.decifrar(extra.local_anterior) };
    },

    async folhas(aplicacaoId: string) {
      const fs = await base.inspect.folhas(aplicacaoId);
      const n = nucleo;
      if (!n) return fs;
      const extras = await n.banco.manutencao((tx) =>
        linhas<{ imagem_id: string; perguntas_reconhecidas: string[] | null; confianca_identificacao: string | null; lote_envio: string }>(
          tx,
          sql`SELECT id AS imagem_id, perguntas_reconhecidas,
                     confianca_identificacao::text AS confianca_identificacao, lote_envio::text AS lote_envio
                FROM pagina_aplicacao
               WHERE aplicacao_id = ${aplicacaoId} AND expurgada_em IS NULL`,
        ),
      );
      const porId = new Map(extras.map((e) => [e.imagem_id, e]));
      return fs.map((f) => {
        const e = porId.get(f.imagem_id);
        const confianca = e?.confianca_identificacao;
        return {
          ...f,
          perguntas_reconhecidas: e?.perguntas_reconhecidas ?? null,
          confianca_identificacao: confianca === undefined || confianca === null ? null : Number(confianca),
          lote_envio: e?.lote_envio ?? '',
        };
      });
    },

    async leiturasSolicitadas(aplicacaoId: string) {
      const n = nucleo;
      if (!n) return base.inspect.leiturasSolicitadas(aplicacaoId);
      const r = await n.banco.manutencao((tx) =>
        linha<{ n: number }>(
          tx,
          sql`SELECT count(*)::int AS n FROM outbox
               WHERE tipo = 'leitura.solicitada' AND processado_em IS NULL AND payload ->> 'aplicacao_id' = ${aplicacaoId}`,
        ),
      );
      return r!.n;
    },

    async listaEliminacoes(tenantId: string) {
      const n = nucleo;
      if (!n) return base.inspect.listaEliminacoes(tenantId);
      const r = await n.banco.manutencao((tx) =>
        linhas<{
          motivo: 'eliminacao' | 'anonimizacao_reabertura' | 'descarte_aplicacao' | 'descarte_pagina';
          respondente_id_original: string | null;
          aplicacao_id: string | null;
          pagina_aplicacao_id: string | null;
          eliminado_em: Date;
          valido_ate: Date;
        }>(
          tx,
          sql`SELECT motivo, respondente_id_original, aplicacao_id, pagina_aplicacao_id, eliminado_em, valido_ate
                FROM lista_eliminacoes WHERE tenant_id = ${tenantId} ORDER BY eliminado_em, id`,
        ),
      );
      return r.map((e) => ({ ...e, eliminado_em: new Date(e.eliminado_em), valido_ate: new Date(e.valido_ate) }));
    },

    async eliminacoesLog() {
      const n = nucleo;
      if (!n) return [];
      return (await lerEliminacoesLog(n)).map((x) => ({
        tenant_id: x.tenantId,
        motivo: x.motivo,
        aplicacao_id: x.aplicacaoId,
        pagina_aplicacao_id: x.paginaAplicacaoId,
        eliminado_em: x.eliminadoEm,
      }));
    },
  };

  // A fachada protegida reverte sempre a última migração; com a 0012 depois da 0011, desfaz até a
  // 0011 para o cenário do CA-063 (projetos e formulários sem código) e refaz todas.
  async function baseSemCodigos(d: {
    tenantId: string;
    projetos: { nome: string; criadoEm: string; formularios?: { nome: string; criadoEm: string }[] }[];
  }): Promise<{ projetoId: string; formularioIds: string[] }[]> {
    return comSuper(async (su) => {
      let desfeita = await reverterUltima(su);
      while (desfeita !== null && desfeita > '0011_codigos_formulario_envio.sql') {
        desfeita = await reverterUltima(su);
      }
      if (desfeita !== '0011_codigos_formulario_envio.sql') throw new Error(`a última migração é ${desfeita}, não a 0011`);
      const n = nucleo!;
      const saida: { projetoId: string; formularioIds: string[] }[] = [];
      for (const p of d.projetos) {
        const projetoId = n.id();
        await su.query('INSERT INTO projeto (id, tenant_id, nome, criado_em) VALUES ($1, $2, $3, $4)', [projetoId, d.tenantId, p.nome, p.criadoEm]);
        const formularioIds: string[] = [];
        for (const f of p.formularios ?? []) {
          const formId = n.id();
          await su.query('INSERT INTO formulario (id, tenant_id, projeto_id, nome, criado_em) VALUES ($1, $2, $3, $4, $5)', [formId, d.tenantId, projetoId, f.nome, f.criadoEm]);
          formularioIds.push(formId);
        }
        saida.push({ projetoId, formularioIds });
      }
      await aplicarMigracoes(su);
      return saida;
    });
  }

  const backup = {
    async fazer() {
      const em = nucleo!.agora();
      const arquivo = nomeBackup(em);
      backups.set(arquivo, await tirarInstantaneo(em));
      return { arquivo };
    },
    async restaurar(arquivo?: string) {
      const snap = arquivo ? backups.get(arquivo) : [...backups.values()].sort((a, b) => b.em.getTime() - a.em.getTime())[0];
      if (!snap) throw new Error(arquivo ? `backup ${arquivo} não existe` : 'nenhum backup feito');
      await reporInstantaneo(snap);
    },
  };

  return {
    ...base,
    identificador: {
      ...base.identificador,
      programar: (aplicacaoId: string, roteiro: unknown) =>
        base.identificador.programar(aplicacaoId, comPerguntas(roteiro as Record<string, unknown>) as never),
      chamadas: chamadasIdentificador,
    },
    inspect: inspect as unknown as Base['inspect'],
    seed: { ...base.seed, baseSemCodigos },
    backup,
    async close() {
      await base.close();
      await rm(pastaEliminacoes, { recursive: true, force: true });
    },
  };
}
