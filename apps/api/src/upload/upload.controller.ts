// RF-006 e RF-013: upload, montagem da aplicação, identificação manual e imagem da página
// (CA-003, CA-004, CA-013, CA-027, CA-029, CA-039, CA-040, CA-052, CA-057; RN-029, RN-040, RN-052;
// DEC-029, DEC-034, DEC-042, DEC-048, DEC-098 a DEC-100, DEC-169, DEC-179 a DEC-187, DEC-192; FL-001).
//
// O envio inteiro é validado e processado em memória antes de gravar qualquer coisa: um
// arquivo recusado recusa o envio e nada é gravado (CA-029).

import { Body, Controller, Get, Headers, HttpCode, Inject, Param, Post, Req } from '@nestjs/common';
import type { Multipart } from '@fastify/multipart';
import { createHash } from 'node:crypto';
import { NUCLEO } from '../auth/auth.controller.js';
import { parametro, projetoNoEscopo } from '../escopo.js';
import { exigirCsrf, exigirSessao, type Req as Requisicao } from '../http.js';
import { chaveImagem } from '../infra/armazenamento.js';
import { linha, linhas, sql, type Executor } from '../infra/banco.js';
import { ErroApi, naoEncontrado } from '../infra/erros.js';
import { analisarPagina, contarPaginasPdf, normalizarImagem, renderizarPdf } from '../infra/imagens.js';
import { MINUTO, somar } from '../infra/relogio.js';
import { aplicacaoNoEscopo, corpoAplicacao, ESTADOS_REVISAO, hoje, iniciarLeitura, type LinhaAplicacao } from '../leitura/dominio.js';
import { ehUuid, Nucleo, type SessaoAtiva } from '../nucleo.js';
import { anexarAssinatura } from '../revisao/respondentes.js';
import { registrarEliminacao, type LinhaEliminacao } from '../manutencao/eliminacoes-log.js';
import { resolverDivergencia } from './divergencia.js';
import {
  classificarCriacao,
  LIMITE_BYTES,
  LIMITE_PAGINAS,
  lerConteudoQr,
  MOTIVO,
  paginasCompletas,
  primeiroQrDivergente,
  tipoPorConteudo,
  type Criacao,
  type Escolhida,
  type VersaoDoQr,
} from '../regras/upload.js';

interface PaginaProcessada {
  jpeg: Buffer;
  sha256: Buffer;
  /** Só o QR no formato do MinhaPesquisa (DEC-187); outro QR conta como ausente. */
  qr: string | null;
  /** QR de outro formato na folha: auditado sem o conteúdo (DEC-187). */
  qrOutro: boolean;
  registroOk: boolean;
  /** Nome original do arquivo de onde veio a página (DEC-198, DEC-203 (5)); dado pessoal (RN-028). */
  nomeArquivo: string | null;
}

/** Nome do arquivo como gravado: sem a pasta, em NFC e cortado em 255 caracteres (DEC-203 (5)). */
export function nomeDoArquivo(filename: string | undefined): string | null {
  const nome = (filename ?? '').split(/[\\/]/).pop()!.normalize('NFC').slice(0, 255);
  return nome === '' ? null : nome;
}

interface LinhaPagina {
  id: string;
  tipo: 'formulario' | 'assinatura';
  numero_pagina: number | null;
  qr_codigo: string | null;
  registro_ok: boolean;
  chave_storage: string;
  pagina_localizada: number | null;
  confianca_localizacao: string | null;
  localizada_em: Date | null;
  regiao_assinatura: unknown;
  ordem_envio: number;
  nome_arquivo: string | null;
}

interface Identificar {
  versao_id: string;
  paginas: { imagem_id: string; numero_pagina?: number; descartar?: boolean }[];
}

interface ResolveMismatch {
  acao: 'prosseguir' | 'cancelar';
}

/** Versão, data e local do envio (UploadRequest; DEC-169, DEC-179). */
interface Envio {
  formularioId?: string;
  versaoId?: string;
  data?: string;
  local?: string;
}

const CAMPOS_ENVIO = ['versao_id', 'data_aplicacao', 'local_aplicacao'];
/** O `uploadImages` também recebe o formulário escolhido (DEC-215); o `addApplicationPages` usa o da aplicação (DEC-221). */
const CAMPOS_UPLOAD = ['formulario_id', ...CAMPOS_ENVIO];

const cod = (n: number, largura: number) => String(n).padStart(largura, '0');

/** QR de projeto ou formulário diferente do escolhido: recusa, auditada só com os códigos lidos (DEC-215, DEC-224). */
function divergenciaDeQr(paginas: readonly { qr: string | null }[], projeto: number, formulario: number, aplicacaoId: string | null): ErroApi | null {
  const q = primeiroQrDivergente(paginas, projeto, formulario);
  if (!q) return null;
  const projeto_qr = cod(q.projeto, 5);
  const formulario_qr = cod(q.formulario, 3);
  return new ErroApi('ERR-045', {
    projetoQr: projeto_qr,
    formularioQr: formulario_qr,
    auditar: { acao: 'form_selection_mismatch', entidade: 'Aplicacao', registroId: aplicacaoId, detalhes: { projeto_qr, formulario_qr } },
  });
}

const recusa = (motivo: string, posicao?: number) => new ErroApi('ERR-029', { motivo, substituir: motivo, posicao });

type ReqMultipart = Requisicao & { isMultipart(): boolean; parts(): AsyncIterableIterator<Multipart> };

/** O que um envio multipart pode ter: o nome do campo dos arquivos e os campos de texto aceitos. */
interface FormatoEnvio {
  arquivos: string;
  textos?: string[];
  maxArquivos?: number;
}

const dataValida = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

@Controller()
export class UploadController {
  constructor(@Inject(NUCLEO) private readonly n: Nucleo) {}

  // ───────────────────────────── processamento dos arquivos ─────────────────────────────

  /**
   * Lê e valida cada arquivo na ordem da DEC-042, parando no primeiro motivo: (1) tamanho,
   * durante o recebimento; (2) antimalware; (3) tipo pelo conteúdo; (4) páginas. Depois
   * normaliza (sem metadados) e analisa cada página.
   */
  private async processarArquivos(req: Requisicao, formato: FormatoEnvio = { arquivos: 'arquivos' }, textos: Record<string, string> = {}): Promise<PaginaProcessada[]> {
    const r = req as ReqMultipart;
    if (typeof r.isMultipart !== 'function' || !r.isMultipart()) throw new ErroApi('ERR-001', { campos: [formato.arquivos] });
    const paginas: PaginaProcessada[] = [];
    let arquivos = 0;
    try {
      for await (const parte of r.parts()) {
        if (parte.type === 'field') {
          if (!formato.textos?.includes(parte.fieldname) || typeof parte.value !== 'string') throw new ErroApi('ERR-001', { campos: [parte.fieldname] });
          textos[parte.fieldname] = parte.value;
          continue;
        }
        if (parte.fieldname !== formato.arquivos) throw new ErroApi('ERR-001', { campos: [parte.fieldname] });
        arquivos++;
        if (formato.maxArquivos && arquivos > formato.maxArquivos) throw new ErroApi('ERR-001', { campos: [formato.arquivos] });
        const posicao = arquivos;
        const nomeArquivo = nomeDoArquivo(parte.filename);
        let bytes: Buffer;
        try {
          bytes = await parte.toBuffer();
        } catch (e) {
          if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') throw recusa(MOTIVO.tamanho, posicao);
          throw e;
        }
        if (bytes.length > LIMITE_BYTES || parte.file.truncated) throw recusa(MOTIVO.tamanho, posicao);
        if (!(await this.n.config.antimalware.limpo(bytes))) throw recusa(MOTIVO.malware, posicao);
        const tipo = tipoPorConteudo(bytes);
        if (!tipo) throw recusa(MOTIVO.tipo, posicao);
        let imagens: Buffer[];
        if (tipo === 'pdf') {
          const total = await contarPaginasPdf(bytes);
          if (total === null) throw recusa(MOTIVO.tipo, posicao);
          if (total > LIMITE_PAGINAS) throw recusa(MOTIVO.paginas, posicao);
          imagens = await renderizarPdf(bytes);
        } else {
          imagens = [bytes];
        }
        for (const img of imagens) {
          let jpeg: Buffer;
          try {
            jpeg = await normalizarImagem(img);
          } catch {
            throw recusa(MOTIVO.tipo, posicao); // imagem corrompida ou grande demais para decodificar
          }
          const a = await analisarPagina(jpeg);
          const doSistema = a.qr !== null && lerConteudoQr(a.qr) !== null;
          paginas.push({
            jpeg,
            sha256: createHash('sha256').update(jpeg).digest(),
            qr: doSistema ? a.qr : null,
            qrOutro: a.qr !== null && !doSistema,
            registroOk: a.registroOk,
            nomeArquivo,
          });
        }
      }
    } catch (e) {
      const codigo = (e as { code?: string }).code;
      if (codigo === 'FST_REQ_FILE_TOO_LARGE') throw recusa(MOTIVO.tamanho, arquivos || undefined);
      if (codigo === 'FST_FILES_LIMIT' || codigo === 'FST_FIELDS_LIMIT' || codigo === 'FST_PARTS_LIMIT') throw new ErroApi('ERR-001', { campos: [formato.arquivos] });
      throw e;
    }
    if (arquivos === 0) throw new ErroApi('ERR-001', { campos: [formato.arquivos] });
    return paginas;
  }

  /** Versão, data e local do envio; data futura ou fora do formato → ERR-001, antes de gravar (DEC-182). */
  private lerEnvio(textos: Record<string, string>, comFormulario = false): Envio {
    const campos: string[] = [];
    const formularioId = textos.formulario_id;
    if (comFormulario && (formularioId === undefined || !ehUuid(formularioId))) campos.push('formulario_id');
    const versaoId = textos.versao_id;
    if (versaoId !== undefined && !ehUuid(versaoId)) campos.push('versao_id');
    const data = textos.data_aplicacao;
    if (data !== undefined && (!dataValida(data) || data > hoje(this.n.agora()))) campos.push('data_aplicacao');
    const local = textos.local_aplicacao;
    if (local !== undefined && (local.trim().length < 1 || local.length > 200)) campos.push('local_aplicacao');
    if (campos.length) throw new ErroApi('ERR-001', { campos });
    return { formularioId, versaoId, data, local };
  }

  // ───────────────────────────── consultas ─────────────────────────────

  private async aplicacao(tx: Executor, _s: SessaoAtiva, id: string, bloquear = false): Promise<LinhaAplicacao> {
    return aplicacaoNoEscopo(tx, id, bloquear);
  }

  private async paginas(tx: Executor, aplicacaoId: string): Promise<LinhaPagina[]> {
    return linhas<LinhaPagina>(
      tx,
      sql`SELECT id, tipo, numero_pagina, qr_codigo, registro_ok, chave_storage, pagina_localizada,
                 confianca_localizacao::text AS confianca_localizacao, localizada_em, regiao_assinatura, ordem_envio, nome_arquivo
            FROM pagina_aplicacao WHERE aplicacao_id = ${aplicacaoId} AND expurgada_em IS NULL ORDER BY ordem_envio, id`,
    );
  }

  /** Versões publicadas do formulário, pelo número que o QR traz (DEC-218); a RLS esconde as de outros tenants. */
  private async versoesDoFormulario(tx: Executor, formularioId: string): Promise<(numero: number) => VersaoDoQr | undefined> {
    const vs = await linhas<{ numero: number; id: string; total: number; papel_antigo: boolean }>(
      tx,
      sql`SELECT numero, id, total_paginas AS total, papel_antigo FROM versao WHERE formulario_id = ${formularioId} AND status = 'publicada'`,
    );
    const mapa = new Map(vs.map((v) => [v.numero, { versaoId: v.id, totalPaginas: v.total, papelAntigo: v.papel_antigo }]));
    return (numero) => mapa.get(numero);
  }

  /**
   * Versão escolhida no envio (DEC-169): ausente, ou informada e resolvida (undefined = inválida:
   * inexistente ou de outro tenant, com a tentativa auditada sem o id, não publicada ou de outro
   * projeto, DEC-232, DEC-233). A de outro formulário do projeto recusa o pedido com ERR-039, sem
   * gravar nada (DEC-221, DEC-225).
   */
  private async resolverEscolhida(tx: Executor, s: SessaoAtiva, onde: { aplicacaoId: string; projetoId: string; formularioId: string; comQr: boolean }, versaoId: string | null | undefined): Promise<Escolhida> {
    if (!versaoId) return { informada: false };
    const v = await linha<{ id: string; status: string; total: number; papel_antigo: boolean; formulario_id: string; projeto_id: string }>(
      tx,
      sql`SELECT v.id, v.status, v.total_paginas AS total, v.papel_antigo, v.formulario_id, f.projeto_id
            FROM versao v JOIN formulario f ON f.id = v.formulario_id WHERE v.id = ${versaoId}`,
    );
    if (!v) {
      await this.n.auditar(tx, s, 'version_out_of_scope', 'Aplicacao', onde.aplicacaoId);
      return { informada: true, versao: undefined };
    }
    if (v.projeto_id !== onde.projetoId) return { informada: true, versao: undefined };
    if (v.formulario_id !== onde.formularioId) {
      // Com QR legível nas folhas do pedido, a versão do QR prevalece sobre a escolhida (DEC-169, DEC-180).
      if (onde.comQr) return { informada: true, versao: undefined };
      throw new ErroApi('ERR-039', { auditar: { acao: 'VERSAO_FORA_DE_CONTEXTO', entidade: 'Aplicacao', registroId: onde.aplicacaoId } });
    }
    if (v.status !== 'publicada') return { informada: true, versao: undefined };
    return { informada: true, versao: { versaoId: v.id, totalPaginas: v.total, papelAntigo: v.papel_antigo } };
  }

  private corpoPagina(p: LinhaPagina) {
    return { imagem_id: p.id, numero_pagina: p.numero_pagina, tipo: p.tipo, registro_ok: p.registro_ok, ordem_envio: p.ordem_envio, nome_arquivo: p.nome_arquivo };
  }

  private corpoAplicacao(tx: Executor, a: LinhaAplicacao) {
    return corpoAplicacao(this.n, tx, a);
  }

  /** Página do QR da folha quando o QR é da versão da aplicação; senão a página vem da identificação. */
  private paginaDoQr(qr: string | null, resolver: (numero: number) => VersaoDoQr | undefined, versaoId: string | null): number | null {
    const lido = qr ? lerConteudoQr(qr) : null;
    return lido && versaoId && resolver(lido.versao)?.versaoId === versaoId ? lido.pagina : null;
  }

  /** Grava as imagens; se algo falhar depois, o chamador apaga as que gravou. */
  private async gravarPaginas(tx: Executor, s: SessaoAtiva, aplicacaoId: string, paginas: PaginaProcessada[], resolver: (numero: number) => VersaoDoQr | undefined, versaoId: string | null, lote: string, gravadas: string[]): Promise<void> {
    const ordem = (await linha<{ n: number }>(tx, sql`SELECT coalesce(max(ordem_envio), 0)::int AS n FROM pagina_aplicacao WHERE aplicacao_id = ${aplicacaoId}`))!.n;
    for (const [i, p] of paginas.entries()) {
      const id = this.n.id();
      const chave = chaveImagem(s.tenantId, aplicacaoId, id);
      await this.n.config.armazenamento.gravar(chave, p.jpeg, 'image/jpeg');
      gravadas.push(chave);
      await tx.execute(sql`
        INSERT INTO pagina_aplicacao (id, tenant_id, aplicacao_id, tipo, numero_pagina, ordem_envio, qr_codigo, chave_storage,
                                      sha256, registro_ok, criado_em, nome_arquivo, lote_envio)
        VALUES (${id}, ${s.tenantId}, ${aplicacaoId}, 'formulario', ${this.paginaDoQr(p.qr, resolver, versaoId)}, ${ordem + i + 1},
                ${p.qr?.slice(0, 200) ?? null}, ${chave}, ${p.sha256}, ${p.registroOk}, ${this.n.agora()}, ${p.nomeArquivo}, ${lote})`);
    }
  }

  /**
   * Aplica o resultado da tabela de criação: estado, aviso, versão, origem, outbox e auditoria. Versão
   * nova refaz a localização de todas as folhas (RN-052, item 3a).
   */
  private async aplicarEstado(tx: Executor, s: SessaoAtiva, aplicacaoId: string, c: Criacao, anterior: string | null = null): Promise<void> {
    await tx.execute(sql`
      UPDATE aplicacao SET estado = ${c.estado}, aviso = ${c.aviso}, versao_id = ${c.versaoId}, origem_qr = ${c.origemQr}, versao = versao + 1
       WHERE id = ${aplicacaoId}`);
    if (c.versaoId !== anterior) {
      await tx.execute(sql`
        UPDATE pagina_aplicacao SET localizada_em = NULL, pagina_localizada = NULL, confianca_localizacao = NULL,
               confianca_identificacao = NULL, perguntas_reconhecidas = NULL, regioes = NULL, regiao_assinatura = NULL
         WHERE aplicacao_id = ${aplicacaoId} AND tipo = 'formulario'`);
    }
    // Pronta para ler: em_leitura, ou aguardando_cota com aviso ERR-003 se o teto do mês foi atingido.
    if (c.estado === 'em_leitura') await iniciarLeitura(this.n, tx, s.tenantId, aplicacaoId);
    if (c.aviso === 'ERR-039') await this.n.auditar(tx, s, 'QR_FORA_DE_CONTEXTO', 'Aplicacao', aplicacaoId); // CA-039, DEC-100
  }

  /** O padrão de data e local do projeto muda no próprio envio, só com o que vier (DEC-192). */
  private async atualizarPadrao(tx: Executor, projetoId: string, e: Envio): Promise<void> {
    if (e.data === undefined && e.local === undefined) return;
    await tx.execute(sql`
      UPDATE projeto SET padrao_data_aplicacao = coalesce(${e.data ?? null}::date, padrao_data_aplicacao),
                         padrao_local_aplicacao = coalesce(${this.n.cifrar(e.local ?? null)}, padrao_local_aplicacao)
       WHERE id = ${projetoId}`);
  }

  /** Presença de QR de outro formato, sem o conteúdo (DEC-187). */
  private async auditarQrOutro(tx: Executor, s: SessaoAtiva, aplicacaoId: string, paginas: PaginaProcessada[]): Promise<void> {
    const n = paginas.filter((p) => p.qrOutro).length;
    if (n) await this.n.auditar(tx, s, 'QR_OUTRO_FORMATO', 'Aplicacao', aplicacaoId, { folhas: n });
  }

  private async apagarObjetos(chaves: string[]): Promise<void> {
    await Promise.allSettled(chaves.map((k) => this.n.config.armazenamento.apagar(k)));
  }

  // ───────────────────────────── uploadImages ─────────────────────────────

  @Post('projects/:projectId/applications/upload')
  @HttpCode(202)
  async uploadImages(@Param('projectId') projetoId: string, @Headers('idempotency-key') chave: string | undefined, @Req() req: Requisicao) {
    const s = await exigirSessao(this.n, req);
    exigirCsrf(this.n, req);
    if (!chave || chave.length < 16 || chave.length > 64) throw new ErroApi('ERR-001', { campos: ['Idempotency-Key'] });
    // Escopo, perfil e projeto ativo antes de receber os arquivos.
    await this.n.comAtor(s, async (tx) => {
      const p = await projetoNoEscopo(tx, projetoId);
      if (p.status !== 'ativo') throw new ErroApi('ERR-001', { campos: ['projeto'] }); // CA-027
    });
    const textos: Record<string, string> = {};
    let paginas: PaginaProcessada[];
    try {
      paginas = await this.processarArquivos(req, { arquivos: 'arquivos', textos: CAMPOS_UPLOAD }, textos);
    } catch (e) {
      // O formulário do projeto vem antes da validação dos arquivos (DEC-220 (3)), se já foi lido.
      if (e instanceof ErroApi && textos.formulario_id !== undefined) await this.n.comAtor(s, (tx) => this.formularioDoProjeto(tx, projetoId, textos.formulario_id));
      throw e;
    }
    const envio = this.lerEnvio(textos, true);

    const gravadas: string[] = [];
    try {
      return await this.n.comAtor(s, async (tx) => {
        const p = await projetoNoEscopo(tx, projetoId, true);
        if (p.status !== 'ativo') throw new ErroApi('ERR-001', { campos: ['projeto'] });
        const formulario = await this.formularioDoProjeto(tx, projetoId, envio.formularioId!);
        const impressao = { projetoId, arquivos: paginas.map((x) => x.sha256.toString('hex')), ...envio };
        const feito = await this.n.idempotente(tx, s, 'uploadImages', chave, impressao, async () => {
          // QR de outro projeto ou formulário: nada é gravado (DEC-215, DEC-224).
          const divergente = divergenciaDeQr(paginas, p.codigo, formulario.codigo, null);
          if (divergente) throw divergente;
          const id = this.n.id();
          const lote = this.n.id();
          // Data e local ficam gravados até a identificação confirmar a versão e as páginas (DEC-186).
          await tx.execute(sql`
            INSERT INTO aplicacao (id, tenant_id, projeto_id, formulario_id, estado, criada_em, criada_por, data_aplicacao, local_aplicacao)
            VALUES (${id}, ${s.tenantId}, ${projetoId}, ${formulario.id}, 'identificacao_pendente', ${this.n.agora()}, ${s.usuarioId},
                    ${envio.data ?? null}::date, ${this.n.cifrar(envio.local ?? null)})`);
          const resolver = await this.versoesDoFormulario(tx, formulario.id);
          const escolhida = await this.resolverEscolhida(tx, s, { aplicacaoId: id, projetoId, formularioId: formulario.id, comQr: paginas.some((x) => x.qr) }, envio.versaoId);
          const c = classificarCriacao(paginas, resolver, escolhida);
          await this.gravarPaginas(tx, s, id, paginas, resolver, c.versaoId, lote, gravadas);
          await this.aplicarEstado(tx, s, id, c);
          await this.atualizarPadrao(tx, projetoId, envio);
          await this.auditarQrOutro(tx, s, id, paginas);
          await this.n.auditar(tx, s, 'UPLOAD_APLICACAO', 'Aplicacao', id, { paginas: paginas.length, estado: c.estado, origem_qr: c.origemQr });
          return { status: 202, recursoId: id };
        });
        const a = await this.aplicacao(tx, s, feito.recursoId);
        return {
          aplicacao_id: a.id,
          estado: a.estado,
          paginas: (await this.paginas(tx, a.id)).map((x) => this.corpoPagina(x)),
          aviso: a.aviso,
        };
      });
    } catch (e) {
      await this.apagarObjetos(gravadas);
      throw e;
    }
  }

  /** Formulário do projeto escolhido no envio; ausente ou de outro projeto → ERR-001 (DEC-215). */
  private async formularioDoProjeto(tx: Executor, projetoId: string, formularioId: string | undefined): Promise<{ id: string; codigo: number }> {
    const f = formularioId && ehUuid(formularioId) ? await linha<{ id: string; codigo: number }>(tx, sql`SELECT id, codigo FROM formulario WHERE id = ${formularioId} AND projeto_id = ${projetoId}`) : undefined;
    if (!f) throw new ErroApi('ERR-001', { campos: ['formulario_id'] });
    return f;
  }

  // ───────────────────────────── resolveFormMismatch ─────────────────────────────

  /** Resposta ao aviso ERR-047: Prosseguir segue a análise; Cancelar descarta o formulário (RN-056). */
  @Post('applications/:applicationId/form-mismatch')
  @HttpCode(200)
  async resolveFormMismatch(
    @Param('applicationId') id: string,
    @Body() corpo: ResolveMismatch,
    @Headers('idempotency-key') chave: string | undefined,
    @Req() req: Requisicao,
  ) {
    const s = await exigirSessao(this.n, req);
    exigirCsrf(this.n, req);
    if (!chave || chave.length < 16 || chave.length > 64) throw new ErroApi('ERR-001', { campos: ['Idempotency-Key'] });
    const apagar: string[] = [];
    const eliminacoes: LinhaEliminacao[] = [];
    const r = await this.n.comAtor(s, async (tx) => {
      // A transação pode ser repetida; as listas são preenchidas de novo a cada tentativa.
      apagar.length = 0;
      eliminacoes.length = 0;
      await this.aplicacao(tx, s, id, true);
      const campos = this.n.contrato.validarCorpo('resolveFormMismatch', corpo);
      if (campos) throw new ErroApi('ERR-001', { campos });
      await this.n.idempotente(tx, s, 'resolveFormMismatch', chave, { id, ...corpo }, async () => {
        const d = await resolverDivergencia(this.n, tx, s, id, corpo.acao);
        apagar.push(...d.apagar);
        eliminacoes.push(...d.eliminacoes);
        return { status: 200, recursoId: id };
      });
      return this.corpoAplicacao(tx, await this.aplicacao(tx, s, id));
    });
    await this.apagarObjetos(apagar);
    // O log só é gravado depois do commit (DEC-120); sem ele um backup anterior ressuscitaria a
    // folha (AME-006). Os ids no aviso permitem refazer a linha a partir da `lista_eliminacoes`.
    for (const e of eliminacoes) {
      try {
        await registrarEliminacao(this.n, e);
      } catch {
        this.n.log(`eliminacao_log_erro aplicacao=${e.aplicacaoId} pagina=${e.paginaAplicacaoId}`);
      }
    }
    return r;
  }

  // ───────────────────────────── addApplicationPages ─────────────────────────────

  @Post('applications/:applicationId/pages')
  @HttpCode(200)
  async addApplicationPages(@Param('applicationId') id: string, @Headers('idempotency-key') chave: string | undefined, @Req() req: Requisicao) {
    const s = await exigirSessao(this.n, req);
    exigirCsrf(this.n, req);
    if (!chave || chave.length < 16 || chave.length > 64) throw new ErroApi('ERR-001', { campos: ['Idempotency-Key'] });
    await this.n.comAtor(s, async (tx) => {
      const a = await this.aplicacao(tx, s, id);
      // Aplicação anterior à v2.9, sem formulário: só depois do identifyApplication (DEC-226). Com o
      // aviso ERR-047 pendente, o pedido é recusado (RN-056, item 4).
      if (a.estado !== 'identificacao_pendente' || a.formulario_id === null || a.aviso === 'ERR-047') throw new ErroApi('ERR-018');
    });
    const textos: Record<string, string> = {};
    const novas = await this.processarArquivos(req, { arquivos: 'arquivos', textos: CAMPOS_ENVIO }, textos);
    const envio = this.lerEnvio(textos);

    const gravadas: string[] = [];
    try {
      return await this.n.comAtor(s, async (tx) => {
        const a = await this.aplicacao(tx, s, id, true);
        if (a.estado !== 'identificacao_pendente' || a.formulario_id === null || a.aviso === 'ERR-047') throw new ErroApi('ERR-018');
        const lote = this.n.id();
        const impressao = { aplicacaoId: id, arquivos: novas.map((x) => x.sha256.toString('hex')), ...envio };
        await this.n.idempotente(tx, s, 'addApplicationPages', chave, impressao, async () => {
          const codigos = (await linha<{ projeto: number; formulario: number }>(
            tx,
            sql`SELECT p.codigo AS projeto, f.codigo AS formulario FROM formulario f JOIN projeto p ON p.id = f.projeto_id WHERE f.id = ${a.formulario_id}`,
          ))!;
          const divergente = divergenciaDeQr(novas, codigos.projeto, codigos.formulario, id);
          if (divergente) throw divergente;
          const existentes = (await this.paginas(tx, id)).filter((p) => p.tipo === 'formulario');
          const todas = [...existentes.map((p) => ({ qr: p.qr_codigo })), ...novas];
          const resolver = await this.versoesDoFormulario(tx, a.formulario_id!);
          // A versão do pedido substitui a escolhida no envio (DEC-169); data e local, só o que vier (DEC-185).
          const escolhida = await this.resolverEscolhida(tx, s, { aplicacaoId: id, projetoId: a.projeto_id, formularioId: a.formulario_id!, comQr: novas.some((x) => x.qr) }, envio.versaoId ?? a.versao_id);
          // Versão inválida no pedido e nenhuma folha nova com QR legível: vale a linha 3 da tabela, e o QR
          // das folhas anteriores não a substitui (DEC-230, DEC-232).
          const c: Criacao =
            escolhida.informada && !escolhida.versao && !novas.some((p) => p.qr)
              ? { estado: 'identificacao_pendente', aviso: 'ERR-039', versaoId: null, origemQr: false }
              : classificarCriacao(todas, resolver, escolhida);
          // Guarda o estado anterior para o Cancelar restaurar (RN-056, item 6, Q-141); só há pedido
          // pendente quando a identificação pode levar ao aviso ERR-047 (em_leitura, sem QR legível e
          // sem `diferenca_confirmada`).
          if (c.estado === 'em_leitura' && !a.diferenca_confirmada && !novas.some((p) => p.qr)) {
            await tx.execute(sql`
              UPDATE aplicacao SET aviso_anterior = aviso, versao_anterior_id = versao_id,
                                   data_anterior = data_aplicacao, local_anterior = local_aplicacao, lote_pendente = ${lote}
               WHERE id = ${id}`);
          }
          await this.gravarPaginas(tx, s, id, novas, resolver, c.versaoId, lote, gravadas);
          // Páginas já gravadas ganham o número quando o QR é da versão da aplicação.
          for (const p of existentes) {
            await tx.execute(sql`UPDATE pagina_aplicacao SET numero_pagina = ${this.paginaDoQr(p.qr_codigo, resolver, c.versaoId)} WHERE id = ${p.id}`);
          }
          await tx.execute(sql`
            UPDATE aplicacao SET data_aplicacao = coalesce(${envio.data ?? null}::date, data_aplicacao),
                                 local_aplicacao = coalesce(${this.n.cifrar(envio.local ?? null)}, local_aplicacao)
             WHERE id = ${id}`);
          await this.aplicarEstado(tx, s, id, c, a.versao_id);
          await this.atualizarPadrao(tx, a.projeto_id, envio);
          await this.auditarQrOutro(tx, s, id, novas);
          await this.n.auditar(tx, s, 'ACRESCENTAR_PAGINAS', 'Aplicacao', id, { paginas: novas.length, estado: c.estado, origem_qr: c.origemQr });
          return { status: 200, recursoId: id };
        });
        return this.corpoAplicacao(tx, await this.aplicacao(tx, s, id));
      });
    } catch (e) {
      await this.apagarObjetos(gravadas);
      throw e;
    }
  }

  // ───────────────────────────── identifyApplication ─────────────────────────────

  @Post('applications/:applicationId/identify')
  @HttpCode(200)
  async identifyApplication(@Param('applicationId') id: string, @Body() corpo: Identificar, @Headers('idempotency-key') chave: string | undefined, @Req() req: Requisicao) {
    const s = await exigirSessao(this.n, req);
    exigirCsrf(this.n, req);
    const removidas: string[] = [];
    // ERR-004 que grava o formulário da aplicação antiga: a recusa sai depois do commit (DEC-229).
    let recusa: ErroApi | null = null;
    const r = await this.n.comAtor(s, async (tx) => {
      const a = await this.aplicacao(tx, s, id, true);
      const campos = this.n.contrato.validarCorpo('identifyApplication', corpo);
      if (campos) throw new ErroApi('ERR-001', { campos });
      const feito = await this.n.idempotente(tx, s, 'identifyApplication', chave, { id, ...corpo }, async () => {
        // Com o aviso ERR-047 pendente, a usuária responde por resolveFormMismatch (RN-056, item 4).
        if (a.estado !== 'identificacao_pendente' || a.aviso === 'ERR-047') throw new ErroApi('ERR-018');
        const foraDeContexto = new ErroApi('ERR-039', { auditar: { acao: 'VERSAO_FORA_DE_CONTEXTO', entidade: 'Aplicacao', registroId: id } });
        const v = ehUuid(corpo.versao_id)
          ? await linha<{ formulario_id: string; projeto_id: string; status: string; numero: number; total: number; papel_antigo: boolean; cod_projeto: number; cod_formulario: number }>(
              tx,
              sql`SELECT v.formulario_id, f.projeto_id, v.status, v.numero, v.total_paginas AS total, v.papel_antigo, p.codigo AS cod_projeto, f.codigo AS cod_formulario
                    FROM versao v JOIN formulario f ON f.id = v.formulario_id JOIN projeto p ON p.id = f.projeto_id WHERE v.id = ${corpo.versao_id}`,
            )
          : undefined;
        // Inexistente, de outro tenant (a RLS esconde), de outro projeto ou não publicada (DEC-100).
        if (!v || v.status !== 'publicada' || v.projeto_id !== a.projeto_id) throw foraDeContexto;
        // A versão é do formulário da aplicação (DEC-221); na antiga sem formulário, ela o define (DEC-223).
        if (a.formulario_id !== null && v.formulario_id !== a.formulario_id) throw foraDeContexto;

        const imagens = (await this.paginas(tx, id)).filter((p) => p.tipo === 'formulario');
        const ids = corpo.paginas.map((p) => p.imagem_id);
        const coerente =
          new Set(ids).size === ids.length && ids.length === imagens.length && imagens.every((i) => ids.includes(i.id));
        const mantidas = corpo.paginas.filter((p) => !p.descartar);
        // A conferência com o QR considera só as folhas mantidas (FL-001).
        const qrs = imagens.filter((i) => mantidas.some((m) => m.imagem_id === i.id) && i.qr_codigo !== null);
        // QR legível e válido: do projeto e do formulário da versão informada, de versão publicada (DEC-180).
        const resolver = await this.versoesDoFormulario(tx, v.formulario_id);
        const validos = qrs.flatMap((i) => {
          const q = lerConteudoQr(i.qr_codigo!);
          const versao = q && q.projeto === v.cod_projeto && q.formulario === v.cod_formulario ? resolver(q.versao) : undefined;
          return versao ? [versao] : [];
        });
        // Versão diferente da do QR legível e válido (DEC-180); papel antigo com QR legível (DEC-184).
        if (validos.some((x) => x.versaoId !== corpo.versao_id) || (v.papel_antigo && qrs.length > 0)) throw foraDeContexto;
        if (!coerente || mantidas.some((p) => p.numero_pagina === undefined) || !paginasCompletas(mantidas.map((p) => p.numero_pagina!), v.total)) {
          if (a.formulario_id === null) {
            // Grava só o formulário, uma única vez, e zera a versão de outro projeto (DEC-229, DEC-234).
            await this.definirFormularioPelaVersao(tx, s, id, v.formulario_id, a.projeto_id);
            recusa = new ErroApi('ERR-004');
            return { status: 400, recursoId: id };
          }
          throw new ErroApi('ERR-004');
        }
        if (a.formulario_id === null) await this.definirFormularioPelaVersao(tx, s, id, v.formulario_id, a.projeto_id);

        // A página informada prevalece; só a folha cuja página mudou ou não tinha sido reconhecida é
        // identificada de novo (RN-052, item 3a). Versão nova: todas (aplicarEstado).
        const limite = Number(await parametro(tx, 'limite_confianca_localizacao', s.tenantId, a.projeto_id));
        for (const p of corpo.paginas) {
          const img = imagens.find((i) => i.id === p.imagem_id)!;
          if (p.descartar) {
            await tx.execute(sql`DELETE FROM pagina_aplicacao WHERE id = ${p.imagem_id}`);
            removidas.push(img.chave_storage);
            continue;
          }
          const reconhecida = img.pagina_localizada === p.numero_pagina && Number(img.confianca_localizacao ?? 0) >= limite;
          const informadaAntes = a.paginas_informadas && img.numero_pagina === p.numero_pagina;
          const manter = img.localizada_em !== null && (reconhecida || informadaAntes);
          await tx.execute(sql`
            UPDATE pagina_aplicacao SET numero_pagina = ${p.numero_pagina!},
                   localizada_em = CASE WHEN ${manter} THEN localizada_em END,
                   regioes = CASE WHEN ${manter} THEN regioes END
             WHERE id = ${p.imagem_id}`);
        }
        await tx.execute(sql`UPDATE aplicacao SET paginas_informadas = true WHERE id = ${id}`);
        const origemQr = validos.length > 0;
        await this.aplicarEstado(tx, s, id, { estado: 'em_leitura', aviso: null, versaoId: corpo.versao_id, origemQr }, a.versao_id);
        await this.n.auditar(tx, s, 'IDENTIFICAR_APLICACAO', 'Aplicacao', id, { descartadas: removidas.length, origem_qr: origemQr });
        return { status: 200, recursoId: id };
      });
      // Repetição da mesma chave depois da recusa que gravou o formulário: a mesma recusa.
      if (feito.repetida && feito.status === 400) recusa = new ErroApi('ERR-004');
      return recusa ? null : this.corpoAplicacao(tx, await this.aplicacao(tx, s, id));
    });
    if (recusa) throw recusa;
    await this.apagarObjetos(removidas);
    return r;
  }

  /** Define o formulário da aplicação antiga pela versão informada, uma única vez (DEC-223, DEC-229). */
  private async definirFormularioPelaVersao(tx: Executor, s: SessaoAtiva, id: string, formularioId: string, projetoId: string): Promise<void> {
    const r = await tx.execute(sql`UPDATE aplicacao SET formulario_id = ${formularioId} WHERE id = ${id} AND formulario_id IS NULL`);
    if (!r.rowCount) return;
    // Versão gravada de outro projeto não fica ao lado do formulário novo (DEC-234).
    await tx.execute(sql`
      UPDATE aplicacao SET versao_id = NULL
       WHERE id = ${id} AND versao_id IN (SELECT v.id FROM versao v JOIN formulario f ON f.id = v.formulario_id WHERE f.projeto_id <> ${projetoId})`);
    await this.n.auditar(tx, s, 'form_set_from_version', 'Aplicacao', id);
  }

  // ───────────────────────────── attachSignaturePage ─────────────────────────────

  /**
   * Página 1 assinada de uma aplicação em sem_assinatura (CA-044, RN-044): com QR legível, confere a
   * versão e a página; sem ele, vale a confirmação da usuária, sem chamada à IA (DEC-183). Grava a
   * imagem como `assinatura` (a página 1 original fica) e conclui sem reler.
   */
  @Post('applications/:applicationId/signature')
  @HttpCode(200)
  async attachSignaturePage(@Param('applicationId') id: string, @Headers('idempotency-key') chave: string | undefined, @Req() req: Requisicao) {
    const s = await exigirSessao(this.n, req);
    exigirCsrf(this.n, req);
    if (!chave || chave.length < 16 || chave.length > 64) throw new ErroApi('ERR-001', { campos: ['Idempotency-Key'] });
    await this.n.comAtor(s, async (tx) => {
      const a = await this.aplicacao(tx, s, id);
      if (a.estado !== 'sem_assinatura') throw new ErroApi('ERR-018');
    });
    const textos: Record<string, string> = {};
    const paginas = await this.processarArquivos(req, { arquivos: 'arquivo', textos: ['assinatura'], maxArquivos: 1 }, textos);
    if (textos.assinatura !== 'presente') throw new ErroApi('ERR-001', { campos: ['assinatura'] });
    if (paginas.length !== 1) throw new ErroApi('ERR-004');
    const [p] = paginas;

    const gravadas: string[] = [];
    try {
      return await this.n.comAtor(s, async (tx) => {
        const a = await this.aplicacao(tx, s, id, true);
        await this.n.idempotente(tx, s, 'attachSignaturePage', chave, { id, arquivo: p.sha256.toString('hex') }, async () => {
          if (a.estado !== 'sem_assinatura') throw new ErroApi('ERR-018');
          const v = await linha<{ numero: number; total: number; cod_projeto: number; cod_formulario: number }>(
            tx,
            sql`SELECT v.numero, v.total_paginas AS total, p.codigo AS cod_projeto, f.codigo AS cod_formulario
                  FROM versao v JOIN formulario f ON f.id = v.formulario_id JOIN projeto p ON p.id = f.projeto_id WHERE v.id = ${a.versao_id}`,
          );
          if (!v) throw new ErroApi('ERR-004');
          const lido = p.qr ? lerConteudoQr(p.qr) : null;
          if (lido) {
            // Outro projeto ou formulário: ERR-045; outra versão ou total diferente: ERR-039 (DEC-222, DEC-227).
            const divergente = divergenciaDeQr([p], v.cod_projeto, v.cod_formulario, id);
            if (divergente) throw divergente;
            if (lido.versao !== v.numero || lido.total !== v.total) throw new ErroApi('ERR-039', { auditar: { acao: 'VERSAO_FORA_DE_CONTEXTO', entidade: 'Aplicacao', registroId: id } });
            if (lido.pagina !== 1) throw new ErroApi('ERR-004');
          }
          const imagemId = this.n.id();
          const chaveObjeto = chaveImagem(s.tenantId, id, imagemId);
          const lote = this.n.id();
          await this.n.config.armazenamento.gravar(chaveObjeto, p.jpeg, 'image/jpeg');
          gravadas.push(chaveObjeto);
          const ordem = (await linha<{ n: number }>(tx, sql`SELECT coalesce(max(ordem_envio), 0)::int AS n FROM pagina_aplicacao WHERE aplicacao_id = ${id}`))!.n;
          await tx.execute(sql`
            INSERT INTO pagina_aplicacao (id, tenant_id, aplicacao_id, tipo, numero_pagina, ordem_envio, qr_codigo, chave_storage,
                                          sha256, registro_ok, criado_em, nome_arquivo, lote_envio)
            VALUES (${imagemId}, ${s.tenantId}, ${id}, 'assinatura', 1, ${ordem + 1}, ${p.qr?.slice(0, 200) ?? null}, ${chaveObjeto},
                    ${p.sha256}, ${p.registroOk}, ${this.n.agora()}, ${p.nomeArquivo}, ${lote})`);
          await anexarAssinatura(this.n, tx, s, a);
          return { status: 200, recursoId: id };
        });
        return this.corpoAplicacao(tx, await this.aplicacao(tx, s, id));
      });
    } catch (e) {
      await this.apagarObjetos(gravadas);
      throw e;
    }
  }

  // ───────────────────────────── getPageImage ─────────────────────────────

  @Get('applications/:applicationId/pages/:pageId/image')
  async getPageImage(@Param('applicationId') id: string, @Param('pageId') paginaId: string, @Req() req: Requisicao) {
    const s = await exigirSessao(this.n, req);
    return this.n.comAtor(s, async (tx) => {
      const a = await this.aplicacao(tx, s, id);
      // Sem reserva (DEC-112): identificação e estados de revisão (contrato, getPageImage).
      if (a.estado !== 'identificacao_pendente' && !ESTADOS_REVISAO.has(a.estado)) throw new ErroApi('ERR-018');
      if (!ehUuid(paginaId)) throw naoEncontrado('PaginaAplicacao', null);
      const todas = await this.paginas(tx, id);
      const p = todas.find((x) => x.id === paginaId);
      if (!p) throw naoEncontrado('PaginaAplicacao', paginaId);
      const expira = somar(this.n.agora(), 5 * MINUTO); // DEC-034
      // A região da assinatura vem da localização da página 1, nula quando não achada (DEC-174 (5)).
      let regiao: unknown = null;
      if (p.numero_pagina === 1) {
        const formulario = p.tipo === 'formulario' ? p : todas.find((x) => x.tipo === 'formulario' && x.numero_pagina === 1);
        regiao = formulario?.regiao_assinatura ?? null;
      }
      await this.n.auditar(tx, s, 'VER_IMAGEM', 'PaginaAplicacao', p.id); // DEC-099
      return { url: await this.n.config.armazenamento.urlAssinada(p.chave_storage, expira), expira_em: expira.toISOString(), regiao_assinatura: regiao };
    });
  }
}
