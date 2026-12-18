// Apoio à conferência da importação de formulário (pedido #47, NRF-001 a NRF-008, NRN-001,
// NCA-001 a NCA-016, NERR-001 a NERR-006). Dados 100% sintéticos (Q-001, DEC-133): modelos em
// branco e enunciados fictícios; o que o extrator "lê" vem do roteiro, não da imagem.
//
// Contrato para o IA-DEV (o test-harness é protegido; nada aqui exige mudá-lo, ADR-011):
//
// 1. A leitura que termina com ao menos uma pergunta aproveitada deixa a importação em
//    `aguardando_conferencia`, com a estrutura montada guardada em `importacao_formulario.estrutura`
//    (jsonb), as tarefas apagadas e os arquivos ainda na pasta; nenhum formulário nem versão é
//    criado. Sem pergunta aproveitada, segue a `falhou` (ERR-044), como hoje.
// 2. Três operações novas no contrato, sob `/form-imports/{importId}`:
//      GET  /review  → 200 FormImportReview { id, estado, nome_formulario, total_paginas,
//                      perguntas: Question[], avisos: FormImportWarning[] }, somente leitura;
//      POST /confirm → 200 { id, estado: 'concluida', formulario_id, versao_id }, cria o formulário
//                      e a versão 1 em rascunho na transação de hoje (RN-049, RN-050);
//      POST /cancel  → 200 { id, estado: 'cancelada', formulario_id: null, versao_id: null }.
//    As mutações exigem sessão, CSRF e `Idempotency-Key`; estado final ou em leitura → 409 ERR-018
//    com o estado atual no corpo; inexistente ou de outro tenant → 404 ERR-002; sem sessão → 401
//    ERR-015; sem CSRF → 403 ERR-016; reuso da chave com outro conteúdo → 409 ERR-019.
// 3. A falha da criação na confirmação (NCA-010) mantém `aguardando_conferencia`: estrutura que
//    `reaplicarCampos`/`normalizarConteudo` recusam → 400 ERR-001; falha inesperada na gravação →
//    500 ERR-044. A chave de idempotência só é registrada no sucesso.
// 4. Cancelar, logout e o descarte por fim de sessão (worker) zeram `estrutura` e `chave_storage`,
//    levam a `cancelada` e apagam os arquivos; a estrutura só existe em `aguardando_conferencia`
//    (CHECK `ck_importacao_estrutura`).
//
// O acesso direto ao banco de teste (forçar a falha da criação, ler a estrutura guardada, vencer a
// sessão, provar o CHECK) é feito por este auxiliar, sem gancho no código de produção: ele descobre
// o PostgreSQL do harness (Testcontainers via soquete Docker, ou MP_TEST_DATABASE_URL) e conecta
// como superusuário, só para teste.

import { request as httpRequest } from 'node:http';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { expect } from 'vitest';
import { chaveIdempotencia, type Cliente, type Resposta } from './cliente.js';
import type { Harness, RoteiroImportacao } from './harness.js';
import { CAMPOS_RN050, consultarImportacao, importar, lida, modeloPdf, processarComRetentativas } from './importacao.js';

export { lida, modeloPdf, CAMPOS_RN050 };

// ─────────────────────────── operações da conferência (pela API) ───────────────────────────

/** GET /form-imports/{id}/review: a estrutura lida, somente leitura (NRF-002). */
export function verRevisao(c: Cliente, importacaoId: string): Promise<Resposta> {
  return c.get(`/form-imports/${importacaoId}/review`);
}

/** POST /form-imports/{id}/confirm: confirmação explícita (NRF-004). */
export function confirmar(c: Cliente, importacaoId: string, chave = chaveIdempotencia(), corpo: unknown = {}): Promise<Resposta> {
  return c.post(`/form-imports/${importacaoId}/confirm`, { corpo, headers: { 'idempotency-key': chave } });
}

/** POST /form-imports/{id}/cancel: cancelamento e descarte (NRF-005). */
export function cancelar(c: Cliente, importacaoId: string, chave = chaveIdempotencia(), corpo: unknown = {}): Promise<Resposta> {
  return c.post(`/form-imports/${importacaoId}/cancel`, { corpo, headers: { 'idempotency-key': chave } });
}

/**
 * Envia o modelo, programa o extrator, processa e exige que a importação tenha parado em
 * `aguardando_conferencia` (NCA-001). É a pré-condição de quase todo teste da conferência: no RED
 * a importação ainda vai direto a `concluida`, então esta asserção falha e o teste fica vermelho.
 */
export async function importarParaConferencia(
  h: Harness,
  c: Cliente,
  projetoId: string,
  roteiro: RoteiroImportacao,
  nome = 'Hábitos',
): Promise<any> {
  const paginas = Math.max(1, ...Object.keys(roteiro).map(Number));
  const r = await importar(c, projetoId, [await modeloPdf(paginas)], { nome });
  expect(r.status, r.texto).toBe(202);
  h.extrator.programar(r.corpo.id, roteiro);
  await processarComRetentativas(h);
  const imp = (await consultarImportacao(c, r.corpo.id)).corpo;
  expect(imp.estado, `esperava aguardando_conferencia; veio ${imp.estado} (aviso ${imp.aviso})`).toBe('aguardando_conferencia');
  expect(imp.formulario_id).toBeNull();
  expect(imp.versao_id).toBeNull();
  return imp;
}

/** Pergunta da revisão pelo código, conferindo que existe exatamente uma. */
export function perguntaRevisao(revisao: any, codigo: string): any {
  const achadas = (revisao.perguntas as any[]).filter((p) => p.codigo === codigo);
  expect(achadas, `pergunta ${codigo} na revisão`).toHaveLength(1);
  return achadas[0];
}

/** Opções/linhas vazias quando a pergunta não as tem (null ou [] contam como vazio). */
export const lista = (v: unknown): any[] => (v ?? []) as any[];
export const codigos = (v: unknown): string[] => lista(v).map((o) => o.codigo);

// ─────────────────────────── acesso direto ao banco de teste ───────────────────────────

interface Servidor {
  host: string;
  port: number;
  user: string;
  password: string;
  /** Banco inicial para listar os demais (o da URL no MP_TEST_DATABASE_URL). */
  database?: string;
}

/** GET no soquete do Docker (sem dependência além do node:http), para achar o PostgreSQL do harness. */
function dockerGet(caminho: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const dh = process.env.DOCKER_HOST ?? '';
    const opcoes: { socketPath?: string; host?: string; port?: number; path: string; method: string } = { path: caminho, method: 'GET' };
    if (dh.startsWith('tcp://')) {
      const u = new URL(dh);
      opcoes.host = u.hostname;
      opcoes.port = Number(u.port || 2375);
    } else {
      opcoes.socketPath = dh.startsWith('unix://') ? dh.slice('unix://'.length) : process.platform === 'win32' ? '//./pipe/docker_engine' : '/var/run/docker.sock';
    }
    const req = httpRequest(opcoes, (res) => {
      let dados = '';
      res.on('data', (c) => (dados += c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(dados));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

/** Servidores PostgreSQL candidatos: o do MP_TEST_DATABASE_URL ou os contêineres do Testcontainers. */
async function servidores(): Promise<Servidor[]> {
  const externo = process.env.MP_TEST_DATABASE_URL;
  if (externo) {
    const u = new URL(externo);
    return [{ host: u.hostname, port: Number(u.port || 5432), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: u.pathname.replace(/^\//, '') || 'postgres' }];
  }
  const conteineres = (await dockerGet('/containers/json')) as any[];
  const imagem = process.env.MP_TEST_PG_IMAGE ?? 'postgres:17-alpine';
  const achados: Servidor[] = [];
  for (const c of conteineres) {
    if (c.State !== 'running') continue;
    if (c.Image !== imagem && !/^postgres:17/.test(c.Image ?? '')) continue;
    const porta = (c.Ports ?? []).find((p: any) => p.PrivatePort === 5432 && p.PublicPort);
    if (!porta) continue;
    // As credenciais vêm do próprio contêiner: o Testcontainers usa test/test por padrão, não postgres/postgres.
    const env: string[] = ((await dockerGet(`/containers/${c.Id}/json`)) as any)?.Config?.Env ?? [];
    const valor = (k: string, padrao: string) => env.find((e) => e.startsWith(`${k}=`))?.slice(k.length + 1) || padrao;
    achados.push({ host: '127.0.0.1', port: porta.PublicPort, user: valor('POSTGRES_USER', 'test'), password: valor('POSTGRES_PASSWORD', 'test'), database: valor('POSTGRES_DB', 'test') });
  }
  return achados;
}

async function conectar(s: Servidor, database: string): Promise<pg.Client> {
  const cliente = new pg.Client({ host: s.host, port: s.port, user: s.user, password: s.password, database });
  await cliente.connect();
  return cliente;
}

/**
 * Conexão de superusuário ao banco do harness que contém a importação dada. Procura o banco entre
 * os não-template de cada servidor candidato (um só harness ativo por arquivo de teste).
 */
async function conexaoBanco(importacaoId: string): Promise<pg.Client> {
  const candidatos = await servidores();
  if (!candidatos.length) throw new Error('IA-TEST: nenhum PostgreSQL de teste achado (Docker ou MP_TEST_DATABASE_URL); ver tests/support/conferencia.ts');
  for (const s of candidatos) {
    let inicial: pg.Client | undefined;
    try {
      inicial = await conectar(s, s.database ?? 'postgres');
      const bases = (await inicial.query(`SELECT datname FROM pg_database WHERE datistemplate = false`)).rows as { datname: string }[];
      for (const { datname } of bases) {
        let probe: pg.Client | undefined;
        try {
          probe = await conectar(s, datname);
          const r = await probe.query(`SELECT 1 FROM importacao_formulario WHERE id = $1`, [importacaoId]);
          if (r.rowCount && r.rowCount > 0) {
            await inicial.end();
            return probe;
          }
        } catch {
          // banco sem a tabela ou sem a linha: não é o do harness ativo.
        }
        if (probe) await probe.end();
      }
    } catch {
      // servidor inacessível: tenta o próximo.
    }
    if (inicial) await inicial.end();
  }
  throw new Error(`IA-TEST: banco de teste com a importação ${importacaoId} não achado; ver tests/support/conferencia.ts`);
}

/** Roda `fn` numa conexão de superusuário ao banco da importação e a encerra ao fim. */
export async function comBanco<T>(importacaoId: string, fn: (cliente: pg.Client) => Promise<T>): Promise<T> {
  const cliente = await conexaoBanco(importacaoId);
  try {
    return await fn(cliente);
  } finally {
    await cliente.end();
  }
}

/** A estrutura montada guardada em `importacao_formulario.estrutura` (null fora da conferência). */
export function estruturaDe(importacaoId: string): Promise<any[] | null> {
  return comBanco(importacaoId, async (cliente) => {
    const r = await cliente.query(`SELECT estrutura FROM importacao_formulario WHERE id = $1`, [importacaoId]);
    return (r.rows[0]?.estrutura ?? null) as any[] | null;
  });
}

/** Se a estrutura saiu de fato do banco (NCA-016). */
export function estruturaNula(importacaoId: string): Promise<boolean> {
  return comBanco(importacaoId, async (cliente) => {
    const r = await cliente.query(`SELECT estrutura IS NULL AS nula FROM importacao_formulario WHERE id = $1`, [importacaoId]);
    return r.rows[0]?.nula === true;
  });
}

/** Grava a estrutura dada (jsonb), como um caminho direto de teste; devolve a recusa do banco, se houver. */
export function tentarEstrutura(importacaoId: string, estrutura: unknown): Promise<{ aceita: boolean; constraint?: string }> {
  return comBanco(importacaoId, async (cliente) => {
    try {
      if (estrutura === null || estrutura === undefined) await cliente.query(`UPDATE importacao_formulario SET estrutura = NULL WHERE id = $1`, [importacaoId]);
      else await cliente.query(`UPDATE importacao_formulario SET estrutura = $1::jsonb WHERE id = $2`, [JSON.stringify(estrutura), importacaoId]);
      return { aceita: true };
    } catch (e) {
      const constraint = (e as any).constraint ?? (e as any).cause?.constraint;
      return { aceita: false, ...(constraint ? { constraint } : {}) };
    }
  });
}

/**
 * Remove da estrutura guardada a pergunta de um campo da RN-050: a confirmação passa a recusar com
 * ERR-001 (reaplicarCampos), sem criar nada (NCA-010). Devolve a estrutura original para restaurar.
 */
export function removerCampoRn050(importacaoId: string, codigo: string): Promise<any[]> {
  return comBanco(importacaoId, async (cliente) => {
    const r = await cliente.query(`SELECT estrutura FROM importacao_formulario WHERE id = $1`, [importacaoId]);
    const original = r.rows[0]?.estrutura as any[];
    expect(Array.isArray(original), 'estrutura guardada').toBe(true);
    const sem = original.filter((p) => p.codigo !== codigo);
    expect(sem.length, `campo ${codigo} removido`).toBe(original.length - 1);
    await cliente.query(`UPDATE importacao_formulario SET estrutura = $1::jsonb WHERE id = $2`, [JSON.stringify(sem), importacaoId]);
    return original;
  });
}

/** Restaura a estrutura guardada (nova tentativa depois da falha, NCA-010). */
export function restaurarEstrutura(importacaoId: string, estrutura: unknown): Promise<void> {
  return comBanco(importacaoId, async (cliente) => {
    await cliente.query(`UPDATE importacao_formulario SET estrutura = $1::jsonb WHERE id = $2`, [JSON.stringify(estrutura), importacaoId]);
  });
}

/**
 * Gatilho de teste que faz o INSERT em `formulario` falhar (NCA-010, ERR-044): a confirmação rola
 * back e nada é criado. Devolve a função que o remove. Só no banco de teste; o código de produção
 * não ganha gancho (ADR-011).
 */
export function gatilhoFalhaFormulario(importacaoId: string): Promise<() => Promise<void>> {
  const nome = `falha_form_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  return comBanco(importacaoId, async (cliente) => {
    await cliente.query(`CREATE FUNCTION ${nome}() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'falha simulada de gravacao'; END $$ LANGUAGE plpgsql`);
    await cliente.query(`CREATE TRIGGER ${nome} BEFORE INSERT ON formulario FOR EACH ROW EXECUTE FUNCTION ${nome}()`);
    return async () => {
      const limpa = await conexaoBanco(importacaoId);
      try {
        await limpa.query(`DROP TRIGGER IF EXISTS ${nome} ON formulario`);
        await limpa.query(`DROP FUNCTION IF EXISTS ${nome}()`);
      } finally {
        await limpa.end();
      }
    };
  });
}

/** A resposta guardada da chave de idempotência da confirmação (não pode trazer conteúdo lido, ADR-002). */
export function respostaIdempotencia(importacaoId: string, usuarioId: string, chave: string): Promise<any> {
  return comBanco(importacaoId, async (cliente) => {
    const r = await cliente.query(`SELECT resposta FROM chave_idempotencia WHERE usuario_id = $1 AND chave = $2`, [usuarioId, chave]);
    return r.rows[0]?.resposta ?? null;
  });
}

/**
 * Vence a sessão que criou a importação (NCA-014, NRF-006): `ultima_atividade_em` bem no passado,
 * para o descarte por expiração da RN-048 sem avançar o relógio. Devolve o id da sessão.
 */
export function expirarSessaoDaImportacao(importacaoId: string): Promise<string> {
  return comBanco(importacaoId, async (cliente) => {
    const r = await cliente.query(`SELECT sessao_id FROM importacao_formulario WHERE id = $1`, [importacaoId]);
    const sessaoId = r.rows[0]?.sessao_id as string;
    expect(sessaoId, 'sessao_id da importação').toBeTruthy();
    await cliente.query(`UPDATE sessao SET ultima_atividade_em = '2000-01-01T00:00:00Z' WHERE id = $1`, [sessaoId]);
    return sessaoId;
  });
}

/** Roteiro sintético com uma pergunta de cada formato que a conferência mostra (NCA-003). */
export const ROTEIRO_CONFERENCIA: RoteiroImportacao = {
  1: {
    perguntas: [
      lida('Estado civil:', 'escolha_unica', { opcoes: ['Solteiro', 'Casado'] }),
      lida('Satisfação com:', 'matriz', { linhas: ['Moradia', 'Saúde'], opcoes: ['Ruim', 'Boa'] }),
      lida('Dor de zero a dez', 'escala', { faixa: { min: 0, max: 10 } }),
      lida('Observações', 'texto_livre'),
      lida('Renda mensal', 'desconhecido'),
    ],
  },
};
