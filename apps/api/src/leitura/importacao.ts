// Worker da importação de formulário (RF-011, FL-004, DEC-142), rodado pelo worker da leitura
// (DEC-124), com o mesmo relógio, as mesmas retentativas (1 e 2 s, DEC-129) e a mesma reserva de
// custo (DEC-051, DEC-130).
//
// - Tarefa: lê a página da pasta da importação, reduz para no máximo 2000 px no lado maior, reserva
//   o custo estimado, chama o extrator fora da transação, ajusta pelo custo real e guarda a
//   estrutura em `tarefa_importacao.resultado`. Página que não se lê do disco ou não se converte
//   em imagem é falha da tarefa, como a chamada (FL-004).
// - Cota: teto atingido ou mês sem cotação → `aguardando_cota`, com as tarefas restantes suspensas
//   e as páginas já lidas mantidas; a retomada roda a cada `processar`.
// - Fim: com todas as páginas lidas e ao menos uma pergunta aproveitada, uma só transação aplica a
//   RN-049 e a RN-050, guarda a estrutura montada em `importacao_formulario.estrutura` e leva a
//   `aguardando_conferencia`, sem criar formulário; as tarefas são consolidadas e apagadas, e os
//   arquivos ficam até a confirmação ou o descarte. Sem pergunta aproveitada, ou com a sessão já
//   encerrada, a importação termina sem conferência e os arquivos são apagados (ERR-044 / NRF-006).
// - Descarte: `descartarConferenciasOrfas` roda a cada ciclo e cancela as conferências cuja sessão
//   terminou (logout ou expiração da RN-048).
//
// Nada do conteúdo lido entra no log nem na auditoria (RN-028): só IDs, páginas e contagens.

import { ErroLeitura } from '@minhapesquisa/motor-leitura';
import sharp from 'sharp';
import {
  apagarArquivosImportacao,
  chavePaginaImportacao,
  descartarImportacao,
  pastaImportacao,
  type AlvoDescarte,
} from '../formularios/conferencia.js';
import { bloco, ESPACO_BLOCOS, fonteDeMedida, limiteInferior, A, TOPO } from '../formularios/layout.js';
import { linha, linhas, sql, type Executor } from '../infra/banco.js';
import { MINUTO, somar } from '../infra/relogio.js';
import { SESSAO_INATIVIDADE, type Nucleo } from '../nucleo.js';
import { normalizarConteudo, type PerguntaEntrada } from '../regras/formularios.js';
import { montarVersao, montarVersaoAntiga, temNumeracao, validarEstrutura, type PerguntaLida } from '../regras/importacao.js';
import { ajustar, cotaDoTenant, reservar } from './dominio.js';
import type { ExtratorEstrutura } from './extrator.js';
import { ESPERAS_MS } from './worker.js';

export { chavePaginaImportacao, pastaImportacao };

/** Maior lado da página enviada ao extrator (PLANO §4.8). */
export const LADO_EXTRATOR = 2000;

interface Tarefa {
  id: string;
  tenant_id: string;
  importacao_id: string;
  pagina: number;
  tentativas: number;
}

interface LinhaImportacao {
  id: string;
  projeto_id: string;
  nome_formulario: string;
  estado: string;
  total_paginas: number;
  criada_por: string;
  criada_em: Date;
  papel_antigo?: boolean;
  sessao_id?: string | null;
}

interface LinhaSessao {
  tipo: string;
  revogada_em: Date | null;
  expira_absoluta_em: Date;
  ultima_atividade_em: Date;
}

function sessaoEncerrada(s: LinhaSessao | undefined, agora: Date): boolean {
  if (!s) return true;
  if (s.revogada_em !== null) return true;
  if (new Date(s.expira_absoluta_em).getTime() <= agora.getTime()) return true;
  return s.tipo === 'plena' && new Date(s.ultima_atividade_em).getTime() + SESSAO_INATIVIDADE <= agora.getTime();
}

interface Preparada {
  extrator: ExtratorEstrutura;
  imagem: Buffer;
  estimadoUsd: number;
  inicio: string;
  cotacao: string;
}

const TERMINADA = ['concluida', 'falhou', 'cancelada', 'aguardando_conferencia'];

export class WorkerImportacao {
  constructor(private readonly n: Nucleo) {}

  /** Tarefas suspensas pela cota voltam quando o mês tem cotação e o teto não foi atingido (FL-004). */
  async retomarCota(): Promise<void> {
    const aguardando = await this.n.banco.manutencao((tx) =>
      linhas<{ id: string; tenant_id: string }>(tx, sql`SELECT id, tenant_id FROM importacao_formulario WHERE estado = 'aguardando_cota' ORDER BY criada_em, id`),
    );
    for (const i of aguardando) {
      await this.n.banco.noTenant(i.tenant_id, async (tx) => {
        const cota = await cotaDoTenant(this.n, tx, i.tenant_id);
        if (!cota.cotacao || cota.atingido) return;
        await tx.execute(sql`
          UPDATE tarefa_importacao SET situacao = 'pendente', executar_em = ${this.n.agora()}
           WHERE importacao_id = ${i.id} AND situacao = 'suspensa'`);
        this.n.log(`importacao_retomada importacao=${i.id}`);
      });
    }
  }

  /** Executa as tarefas já vencidas no relógio; devolve quantas encontrou. */
  async executarVencidas(): Promise<number> {
    const vencidas = await this.n.banco.manutencao((tx) =>
      linhas<Tarefa>(
        tx,
        sql`SELECT id, tenant_id, importacao_id, pagina, tentativas FROM tarefa_importacao
             WHERE situacao = 'pendente' AND executar_em <= ${this.n.agora()}
             ORDER BY executar_em, importacao_id, pagina`,
      ),
    );
    for (const t of vencidas) {
      try {
        await this.executar(t);
      } catch (e) {
        // Erro fora do extrator: conta como falha da tarefa, para não travar a fila nela (DEC-130).
        const nome = e instanceof Error ? e.name : 'erro';
        this.n.log(`worker_erro importacao=${t.importacao_id} pagina=${t.pagina} erro=${nome}`);
        await this.n.banco.noTenant(t.tenant_id, (tx) => this.registrarFalha(tx, t, new ErroLeitura('erro', nome)));
      }
    }
    return vencidas.length;
  }

  private async executar(t: Tarefa): Promise<void> {
    const preparada = await this.n.banco.noTenant(t.tenant_id, (tx) => this.prepararChamada(tx, t));
    if (!preparada) return;
    let resultado: Awaited<ReturnType<ExtratorEstrutura['extrairPagina']>> | undefined;
    let falha: ErroLeitura | undefined;
    try {
      resultado = await preparada.extrator.extrairPagina(preparada.imagem);
      const v = validarEstrutura(resultado); // RN-037: a saída é conferida qualquer que seja o extrator
      if ('erro' in v) throw new ErroLeitura('malformada', v.erro);
    } catch (e) {
      falha = e instanceof ErroLeitura ? e : new ErroLeitura('erro', e instanceof Error ? e.name : 'erro');
    }
    let descarte: AlvoDescarte | undefined;
    await this.n.banco.noTenant(t.tenant_id, async (tx) => {
      await ajustar(tx, t.tenant_id, preparada.inicio, preparada.cotacao, preparada.estimadoUsd, resultado?.custoUsd ?? 0);
      await tx.execute(sql`UPDATE tarefa_importacao SET custo_reservado_usd = NULL WHERE id = ${t.id}`);
      if (falha) await this.registrarFalha(tx, t, falha);
      else descarte = await this.gravarResultado(tx, t, resultado!.perguntas);
    });
    if (descarte) await apagarArquivosImportacao(this.n, descarte);
  }

  /** Primeira fase, numa transação: confere o estado, lê a página, estima e reserva a cota. */
  private async prepararChamada(tx: Executor, t: Tarefa): Promise<Preparada | undefined> {
    const imp = await linha<LinhaImportacao>(tx, sql`SELECT id, estado FROM importacao_formulario WHERE id = ${t.importacao_id} FOR UPDATE`);
    const atual = await linha<{ situacao: string }>(tx, sql`SELECT situacao FROM tarefa_importacao WHERE id = ${t.id}`);
    if (!imp || TERMINADA.includes(imp.estado) || atual?.situacao !== 'pendente') return undefined;
    const extrator = this.n.config.extratorEstrutura?.({ importacaoId: t.importacao_id, pagina: t.pagina });
    if (!extrator) {
      // Sem chave do provedor configurada: a tarefa espera, sem contar tentativa.
      this.n.log(`importacao_sem_extrator importacao=${t.importacao_id}`);
      await tx.execute(sql`UPDATE tarefa_importacao SET executar_em = ${somar(this.n.agora(), MINUTO)} WHERE id = ${t.id}`);
      return undefined;
    }
    const cota = await cotaDoTenant(this.n, tx, t.tenant_id);
    if (!cota.cotacao || cota.atingido) {
      await this.pausarPorCota(tx, t.importacao_id, cota.cotacao ? 'teto' : 'sem_cotacao');
      return undefined;
    }
    let imagem: Buffer;
    try {
      imagem = await sharp(await this.n.config.armazenamento.ler(chavePaginaImportacao(t.tenant_id, t.importacao_id, t.pagina)))
        .resize({ width: LADO_EXTRATOR, height: LADO_EXTRATOR, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 90 })
        .toBuffer();
    } catch {
      // Arquivo sumido ou corrompido: falha da tarefa, com as mesmas retentativas (FL-004, DEC-130).
      await this.registrarFalha(tx, t, new ErroLeitura('erro', 'página ilegível'));
      return undefined;
    }
    const estimadoUsd = extrator.estimarCustoUsd(imagem);
    if (!(await reservar(tx, t.tenant_id, cota, estimadoUsd))) {
      await this.pausarPorCota(tx, t.importacao_id, 'teto');
      return undefined;
    }
    await tx.execute(sql`UPDATE tarefa_importacao SET custo_reservado_usd = ${String(estimadoUsd)}::numeric WHERE id = ${t.id}`);
    await tx.execute(sql`UPDATE importacao_formulario SET estado = 'em_andamento', aviso = NULL, pagina_em_analise = ${t.pagina} WHERE id = ${t.importacao_id}`);
    return { extrator, imagem, estimadoUsd, inicio: cota.inicio, cotacao: cota.cotacao };
  }

  private async gravarResultado(tx: Executor, t: Tarefa, perguntas: PerguntaLida[]): Promise<AlvoDescarte | undefined> {
    const imp = await linha<LinhaImportacao>(tx, sql`SELECT estado FROM importacao_formulario WHERE id = ${t.importacao_id} FOR UPDATE`);
    this.n.log(`importacao importacao=${t.importacao_id} pagina=${t.pagina} resultado=ok tentativa=${t.tentativas + 1}`);
    if (!imp || TERMINADA.includes(imp.estado)) return undefined;
    await tx.execute(sql`
      UPDATE tarefa_importacao SET situacao = 'concluida', tentativas = ${t.tentativas + 1}, resultado = ${JSON.stringify({ perguntas })}::jsonb
       WHERE id = ${t.id}`);
    return this.concluirSeCompleta(tx, t.tenant_id, t.importacao_id);
  }

  private async registrarFalha(tx: Executor, t: Tarefa, falha: ErroLeitura): Promise<void> {
    const tentativa = t.tentativas + 1;
    // O detalhe é texto fixo (classe do erro, status HTTP), nunca conteúdo lido (RN-028).
    this.n.log(`importacao importacao=${t.importacao_id} pagina=${t.pagina} resultado=${falha.tipo} tentativa=${tentativa} detalhe="${falha.message}"`);
    const imp = await linha<LinhaImportacao>(tx, sql`SELECT estado FROM importacao_formulario WHERE id = ${t.importacao_id} FOR UPDATE`);
    if (!imp || TERMINADA.includes(imp.estado)) return;
    if (tentativa <= ESPERAS_MS.length) {
      await tx.execute(sql`
        UPDATE tarefa_importacao SET tentativas = ${tentativa}, ultima_falha = ${falha.tipo},
               executar_em = ${somar(this.n.agora(), ESPERAS_MS[tentativa - 1])}
         WHERE id = ${t.id}`);
      return;
    }
    await this.encerrar(tx, t.tenant_id, t.importacao_id, 'IMPORTACAO_FALHOU', { pagina: t.pagina, tentativas: tentativa, falha: falha.tipo });
  }

  /** Teto atingido ou mês sem cotação: suspende as tarefas restantes, mantendo as páginas lidas (FL-004). */
  private async pausarPorCota(tx: Executor, importacaoId: string, motivo: 'teto' | 'sem_cotacao'): Promise<void> {
    await tx.execute(sql`UPDATE importacao_formulario SET estado = 'aguardando_cota', aviso = 'ERR-003' WHERE id = ${importacaoId}`);
    await tx.execute(sql`UPDATE tarefa_importacao SET situacao = 'suspensa' WHERE importacao_id = ${importacaoId} AND situacao = 'pendente'`);
    this.n.log(`importacao_aguardando_cota importacao=${importacaoId} motivo=${motivo}`);
  }

  private async sessaoMaisNovaAtiva(
    tx: Executor,
    tenantId: string,
    usuarioId: string,
    criadaEm: Date,
    agora: Date,
  ): Promise<string | undefined> {
    const limite = new Date(agora.getTime() - SESSAO_INATIVIDADE);
    const s = await linha<{ id: string }>(
      tx,
      sql`SELECT id FROM sessao
           WHERE tenant_id = ${tenantId} AND usuario_id = ${usuarioId} AND tipo = 'plena'
             AND criada_em > ${criadaEm}
             AND revogada_em IS NULL
             AND expira_absoluta_em > ${agora}
             AND ultima_atividade_em > ${limite}
           ORDER BY criada_em DESC, id DESC LIMIT 1`,
    );
    return s?.id;
  }

  /** Todas as páginas lidas: guarda a estrutura para conferência (ao menos uma pergunta) ou falha (ERR-044). */
  private async concluirSeCompleta(tx: Executor, tenantId: string, importacaoId: string): Promise<AlvoDescarte | undefined> {
    const tarefas = await linhas<{ pagina: number; situacao: string; resultado: { perguntas: PerguntaLida[] } | null }>(
      tx,
      sql`SELECT pagina, situacao, resultado FROM tarefa_importacao WHERE importacao_id = ${importacaoId} ORDER BY pagina`,
    );
    if (tarefas.some((x) => x.situacao !== 'concluida')) return undefined;
    const imp = (await linha<LinhaImportacao>(
      tx,
      sql`SELECT id, projeto_id, nome_formulario, estado, total_paginas, criada_por, criada_em, papel_antigo, sessao_id FROM importacao_formulario WHERE id = ${importacaoId}`,
    ))!;
    const fonte = await fonteDeMedida();
    const lidas = tarefas.map((x) => x.resultado?.perguntas ?? []);
    const numeracaoOriginal = temNumeracao(lidas.flat().map((q) => q.enunciado).filter((e) => e.trim() !== ''));
    // Papel antigo: a página do original, sem a medida da DEC-143 (DEC-181).
    const v = imp.papel_antigo
      ? montarVersaoAntiga(lidas)
      : montarVersao(lidas, {
          altura: (p: PerguntaEntrada) => bloco(fonte, normalizarConteudo([p], [])[0], [], [], { semOrdem: numeracaoOriginal }).altura,
          topo: A - TOPO,
          espaco: ESPACO_BLOCOS,
          limiteInferior,
        });
    if (v.lidas === 0) {
      await this.encerrar(tx, tenantId, importacaoId, 'IMPORTACAO_FALHOU', { paginas: imp.total_paginas, perguntas: 0 });
      return undefined;
    }
    let sessaoId = imp.sessao_id ?? null;
    if (imp.sessao_id) {
      const agora = this.n.agora();
      const s = await linha<LinhaSessao>(
        tx,
        sql`SELECT tipo, revogada_em, expira_absoluta_em, ultima_atividade_em FROM sessao WHERE id = ${imp.sessao_id}`,
      );
      if (sessaoEncerrada(s, agora)) {
        const nova = await this.sessaoMaisNovaAtiva(tx, tenantId, imp.criada_por, new Date(imp.criada_em), agora);
        if (!nova) return descartarImportacao(this.n, tx, { tenantId, usuarioId: null, ip: null }, imp, 'expiracao');
        sessaoId = nova;
      }
    }
    await tx.execute(sql`
      UPDATE importacao_formulario
         SET estado = 'aguardando_conferencia', aviso = NULL, estrutura = ${JSON.stringify(v.perguntas)}::jsonb,
             avisos = ${JSON.stringify(v.avisos)}::jsonb, concluida_em = NULL, sessao_id = ${sessaoId}
       WHERE id = ${importacaoId}`);
    await tx.execute(sql`DELETE FROM tarefa_importacao WHERE importacao_id = ${importacaoId}`);
    this.n.log(`importacao_aguardando_conferencia importacao=${importacaoId} perguntas=${v.perguntas.length} avisos=${v.avisos.length}`);
    return undefined;
  }

  /** Descarta as conferências cuja sessão que iniciou a importação terminou (logout ou RN-048). */
  async descartarConferenciasOrfas(): Promise<void> {
    const agora = this.n.agora();
    const limiteInatividade = new Date(agora.getTime() - SESSAO_INATIVIDADE);
    const orfas = await this.n.banco.manutencao((tx) =>
      linhas<{ id: string; tenant_id: string; total_paginas: number }>(
        tx,
        sql`SELECT i.id, i.tenant_id, i.total_paginas
              FROM importacao_formulario i
              JOIN sessao s ON s.id = i.sessao_id AND s.tenant_id = i.tenant_id
             WHERE i.estado = 'aguardando_conferencia'
               AND (s.revogada_em IS NOT NULL
                    OR s.expira_absoluta_em <= ${agora}
                    OR (s.tipo = 'plena' AND s.ultima_atividade_em <= ${limiteInatividade}))
             ORDER BY i.tenant_id, i.id`,
      ),
    );
    for (const i of orfas) {
      try {
        const alvo = await this.n.banco.noTenant(i.tenant_id, async (tx) => {
          const imp = await linha<{ id: string; estado: string; total_paginas: number; sessao_id: string | null; criada_por: string; criada_em: Date }>(
            tx,
            sql`SELECT id, estado, total_paginas, sessao_id, criada_por, criada_em FROM importacao_formulario WHERE id = ${i.id} FOR UPDATE`,
          );
          if (!imp || imp.estado !== 'aguardando_conferencia' || !imp.sessao_id) return undefined;
          const agora = this.n.agora();
          const s = await linha<LinhaSessao>(
            tx,
            sql`SELECT tipo, revogada_em, expira_absoluta_em, ultima_atividade_em FROM sessao WHERE id = ${imp.sessao_id}`,
          );
          if (!sessaoEncerrada(s, agora)) return undefined;
          const nova = await this.sessaoMaisNovaAtiva(tx, i.tenant_id, imp.criada_por, new Date(imp.criada_em), agora);
          if (nova) {
            await tx.execute(sql`UPDATE importacao_formulario SET sessao_id = ${nova} WHERE id = ${imp.id}`);
            return undefined;
          }
          return descartarImportacao(this.n, tx, { tenantId: i.tenant_id, usuarioId: null, ip: null }, imp, 'expiracao');
        });
        if (alvo) await apagarArquivosImportacao(this.n, alvo);
      } catch (e) {
        this.n.log(`importacao_descarte_erro importacao=${i.id} erro=${e instanceof Error ? e.name : 'erro'}`);
      }
    }
  }

  /** Falha (ERR-044): cancela as tarefas restantes, apaga os arquivos e audita. */
  private async encerrar(tx: Executor, tenantId: string, importacaoId: string, acao: string, detalhes: Record<string, unknown>): Promise<void> {
    const imp = (await linha<LinhaImportacao>(tx, sql`SELECT total_paginas, criada_por FROM importacao_formulario WHERE id = ${importacaoId}`))!;
    await tx.execute(sql`
      UPDATE importacao_formulario SET estado = 'falhou', aviso = 'ERR-044', concluida_em = ${this.n.agora()}, chave_storage = NULL
       WHERE id = ${importacaoId}`);
    await tx.execute(sql`DELETE FROM tarefa_importacao WHERE importacao_id = ${importacaoId}`);
    await this.n.auditar(tx, { tenantId, usuarioId: imp.criada_por, ip: null }, acao, 'ImportacaoFormulario', importacaoId, detalhes);
    this.n.log(`importacao_falhou importacao=${importacaoId}`);
    await this.apagarArquivos(tenantId, importacaoId, imp.total_paginas);
  }

  private async apagarArquivos(tenantId: string, importacaoId: string, total: number): Promise<void> {
    await Promise.allSettled(Array.from({ length: total }, (_, i) => this.n.config.armazenamento.apagar(chavePaginaImportacao(tenantId, importacaoId, i + 1))));
  }
}
