// Conferência da importação: cancelar e o descarte por fim de sessão (pedido #47, NRF-005, NRF-006,
// NRF-008, NCA-013, NCA-014, NCA-016, NCA-012, NCA-015, NERR-003; RN-028, RN-048, RN-053, ERR-018).
// O descarte zera a estrutura e apaga os arquivos; nada de conteúdo lido em log, auditoria ou
// idempotência. Modelos em branco e enunciados fictícios (DEC-133, Q-001).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { esperarErro } from '../../support/catalogo.js';
import { Cliente, chaveIdempotencia } from '../../support/cliente.js';
import { MINUTO, entrar, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import {
  cancelar,
  confirmar,
  estruturaNula,
  expirarSessaoDaImportacao,
  importarParaConferencia,
  respostaIdempotencia,
  ROTEIRO_CONFERENCIA,
  tentarEstrutura,
} from '../../support/conferencia.js';
import { projetoCriado } from '../../support/formularios.js';
import { criarHarness, type Harness } from '../../support/harness.js';
import { consultarImportacao, importarEProcessar } from '../../support/importacao.js';
import { logsDesde, marcaLogs } from '../../support/limpeza.js';
import { prepararCotacao } from '../../support/leitura.js';

let h: Harness;
let T: TenantPronto;
let c: Cliente;
let projeto: string;

const LIDOS = ['Estado civil', 'Satisfação com', 'Dor de zero a dez', 'Observações', 'Renda mensal'];

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  T = await tenantComUsuaria(h, 'Tenant Conferência Cancelar');
  c = await entrar(h, T.usuaria);
  projeto = await projetoCriado(c, 'Saúde 60+');
});
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

describe('NCA-013 — cancelar descarta a estrutura e os arquivos na hora', () => {
  // @trace NCA-013, NRF-005, NRF-008, NRN-001
  it('NCA-013 cancelar: estado final cancelada, estrutura e arquivos apagados, nenhum formulário criado', async () => {
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA, 'Hábitos cancelados');
    expect((await h.inspect.importacao(imp.id)).objetos).toBeGreaterThan(0);

    const r = await cancelar(c, imp.id);
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo).toMatchObject({ id: imp.id, estado: 'cancelada', formulario_id: null, versao_id: null });
    for (const lido of LIDOS) expect(JSON.stringify(r.corpo)).not.toContain(lido);

    const fim = (await consultarImportacao(c, imp.id)).corpo;
    expect(fim).toMatchObject({ estado: 'cancelada', formulario_id: null, versao_id: null });
    expect(fim.concluida_em).toBeTruthy();
    expect(await estruturaNula(imp.id)).toBe(true);
    expect(await h.inspect.importacao(imp.id)).toMatchObject({ estado: 'cancelada', chave_storage: null, objetos: 0, tarefas: [] });
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual({ ...antes, importacoes: antes.importacoes + 1 });

    const eventos = (await h.inspect.auditoria(T.tenantId)).filter((e) => e.acao === 'CANCELAR_IMPORTACAO' && e.registro_id === imp.id);
    expect(eventos).toHaveLength(1);
    expect(eventos[0].usuario_id).toBe(T.usuaria.usuarioId);
    for (const lido of [...LIDOS, 'Hábitos cancelados']) expect(JSON.stringify(eventos[0].detalhes)).not.toContain(lido);
  });

  // @trace NCA-013, NRF-005
  it('NCA-013 cancelar duas vezes: a segunda recusa com ERR-018 (estado final cancelada)', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    expect((await cancelar(c, imp.id)).status).toBe(200);
    const r = await cancelar(c, imp.id);
    esperarErro(r, 'ERR-018');
    expect(r.corpo.estado).toBe('cancelada');
  });
});

describe('NERR-003 — cancelar importação já concluida não apaga o formulário', () => {
  // @trace NERR-003, NRF-005, ERR-018
  it('NERR-003 cancelar concluida: ERR-018 com o estado atual; o formulário criado continua', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const ok = await confirmar(c, imp.id);
    expect(ok.status).toBe(200);
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const r = await cancelar(c, imp.id);
    esperarErro(r, 'ERR-018');
    expect(r.corpo.estado).toBe('concluida');
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual(antes);
    expect((await consultarImportacao(c, imp.id)).corpo.formulario_id).toBe(ok.corpo.formulario_id);
  });

  // @trace NERR-003, NRF-005, ERR-018
  it('NERR-003 cancelar importação falhou: ERR-018 com o estado atual', async () => {
    const imp = await importarEProcessar(h, c, projeto, { 1: { perguntas: [] } });
    const r = await cancelar(c, imp.id);
    esperarErro(r, 'ERR-018');
    expect(r.corpo.estado).toBe('falhou');
  });
});

describe('NCA-014 — sair sem confirmar nem cancelar descarta ao fim da sessão', () => {
  // @trace NCA-014, NRF-006, RN-048
  it('NCA-014 logout: a importação em conferência vai a cancelada, estrutura e arquivos descartados', async () => {
    const cx = await entrar(h, T.usuaria);
    const imp = await importarParaConferencia(h, cx, projeto, ROTEIRO_CONFERENCIA);
    expect((await cx.post('/auth/logout')).status).toBe(204);

    const fim = (await consultarImportacao(c, imp.id)).corpo;
    expect(fim).toMatchObject({ estado: 'cancelada', formulario_id: null, versao_id: null });
    expect(await estruturaNula(imp.id)).toBe(true);
    expect(await h.inspect.importacao(imp.id)).toMatchObject({ estado: 'cancelada', chave_storage: null, objetos: 0 });
  });

  // @trace NCA-014, NRF-006, RN-048
  it('NCA-014 expiração por inatividade: o ciclo do worker descarta a conferência órfã', async () => {
    const cx = await entrar(h, T.usuaria);
    const imp = await importarParaConferencia(h, cx, projeto, ROTEIRO_CONFERENCIA);
    await h.clock.advance(31 * MINUTO);
    await h.worker.processar();

    // O avanço de 31 min vence também a sessão ociosa do cliente compartilhado: renova o login.
    c = await entrar(h, T.usuaria);
    const fim = (await consultarImportacao(c, imp.id)).corpo;
    expect(fim).toMatchObject({ estado: 'cancelada', formulario_id: null, versao_id: null });
    expect(await estruturaNula(imp.id)).toBe(true);
    expect(await h.inspect.importacao(imp.id)).toMatchObject({ estado: 'cancelada', chave_storage: null, objetos: 0 });
  });
});

describe('NCA-016 — privacidade do descarte e da confirmação', () => {
  // @trace NCA-016, NRF-008, RN-028
  it('NCA-016 cancelar: estrutura e arquivos saem do armazenamento; log e auditoria sem pergunta, enunciado ou aviso', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA, 'Hábitos privacidade');
    const marca = await marcaLogs(h);
    expect((await cancelar(c, imp.id)).status).toBe(200);

    expect(await estruturaNula(imp.id)).toBe(true);
    expect((await h.inspect.importacao(imp.id)).objetos).toBe(0);
    const texto = (await logsDesde(h, marca)) + JSON.stringify(await h.inspect.auditoria(T.tenantId));
    for (const lido of [...LIDOS, 'Hábitos privacidade', 'tipo_incerto']) expect(texto).not.toContain(lido);
  });

  // @trace NCA-016, NRF-008, RN-028, ADR-002
  it('NCA-016 a chave de idempotência da confirmação não guarda conteúdo lido', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const chave = chaveIdempotencia();
    expect((await confirmar(c, imp.id, chave)).status).toBe(200);
    const resposta = await respostaIdempotencia(imp.id, T.usuaria.usuarioId, chave);
    expect(resposta).not.toBeNull();
    const texto = JSON.stringify(resposta);
    for (const lido of LIDOS) expect(texto).not.toContain(lido);
    expect(texto).not.toContain('perguntas');
    expect(texto).not.toContain('enunciado');
  });

  // @trace NCA-016, NRF-008, RN-028
  it('NCA-016 descarte por fim de sessão também não deixa conteúdo lido em log nem auditoria', async () => {
    const cx = await entrar(h, T.usuaria);
    const imp = await importarParaConferencia(h, cx, projeto, ROTEIRO_CONFERENCIA);
    const marca = await marcaLogs(h);
    await expirarSessaoDaImportacao(imp.id);
    await h.worker.processar();
    expect((await h.inspect.importacao(imp.id)).estado).toBe('cancelada');
    expect(await estruturaNula(imp.id)).toBe(true);
    const texto = (await logsDesde(h, marca)) + JSON.stringify(await h.inspect.auditoria(T.tenantId));
    for (const lido of LIDOS) expect(texto).not.toContain(lido);
  });
});

describe('NRF-008 — a estrutura só existe em aguardando_conferencia (CHECK do banco)', () => {
  // @trace NRF-008, NRN-001, NCA-016
  it('NRF-008 o CHECK recusa estrutura nula na conferência e estrutura fora da conferência', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const nula = await tentarEstrutura(imp.id, null);
    expect(nula.aceita).toBe(false);
    expect(nula.constraint).toBe('ck_importacao_estrutura');

    expect((await confirmar(c, imp.id)).status).toBe(200);
    const fora = await tentarEstrutura(imp.id, []);
    expect(fora.aceita).toBe(false);
    expect(fora.constraint).toBe('ck_importacao_estrutura');
  });
});

describe('NCA-012 — confirmar contra o descarte por fim de sessão', () => {
  // @trace NCA-012, NRF-004, NRF-006, NRF-007
  it('NCA-012 confirmar contra o descarte do worker: um único estado final, nenhum formulário em dobro', async () => {
    const cx = await entrar(h, T.usuaria);
    const imp = await importarParaConferencia(h, cx, projeto, ROTEIRO_CONFERENCIA);
    await expirarSessaoDaImportacao(imp.id);
    const c2 = await entrar(h, T.usuaria);
    const antes = await h.inspect.contagemImportacao(T.tenantId);

    await Promise.all([confirmar(c2, imp.id), h.worker.processar()]);

    const fim = (await consultarImportacao(c2, imp.id)).corpo;
    expect(['concluida', 'cancelada']).toContain(fim.estado);
    const cont = await h.inspect.contagemImportacao(T.tenantId);
    if (fim.estado === 'concluida') {
      expect(fim.formulario_id).toBeTruthy();
      expect(cont.formularios).toBe(antes.formularios + 1);
    } else {
      expect(fim.formulario_id).toBeNull();
      expect(cont.formularios).toBe(antes.formularios);
      expect(await estruturaNula(imp.id)).toBe(true);
    }
  });

  // @trace NCA-012, NRF-004, NRF-006, NRF-007
  it('NCA-012 confirmar contra o logout: um único estado final, nenhum formulário em dobro', async () => {
    const cx = await entrar(h, T.usuaria);
    const imp = await importarParaConferencia(h, cx, projeto, ROTEIRO_CONFERENCIA);
    const antes = await h.inspect.contagemImportacao(T.tenantId);

    await Promise.all([confirmar(cx, imp.id), cx.post('/auth/logout')]);

    const fim = (await consultarImportacao(c, imp.id)).corpo;
    expect(['concluida', 'cancelada']).toContain(fim.estado);
    const cont = await h.inspect.contagemImportacao(T.tenantId);
    expect(cont.formularios).toBe(antes.formularios + (fim.estado === 'concluida' ? 1 : 0));
    if (fim.estado === 'cancelada') expect(await estruturaNula(imp.id)).toBe(true);
  });
});

describe('NCA-015 — cancelar exige sessão e importação do projeto da operação', () => {
  // @trace NCA-015, NERR-006, NRF-007
  it('NCA-015 NERR-006 cancelar sem sessão, de outro tenant ou inexistente: recusado, sem alterar nada', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const antes = await h.inspect.contagemImportacao(T.tenantId);

    esperarErro(await cancelar(new Cliente(h.baseUrl), imp.id), 'ERR-015');
    const outro = await tenantComUsuaria(h, 'Tenant B Cancelar');
    const b = await entrar(h, outro.usuaria);
    esperarErro(await cancelar(b, imp.id), 'ERR-002');
    esperarErro(await cancelar(c, '00000000-0000-4000-8000-000000000000'), 'ERR-002');

    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual(antes);
    expect((await consultarImportacao(c, imp.id)).corpo.estado).toBe('aguardando_conferencia');
  });

  // @trace NRF-007, NRF-005, ERR-016, AME-002
  it('NRF-007 cancelar sem CSRF: ERR-016, nada descartado', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const r = await c.post(`/form-imports/${imp.id}/cancel`, { corpo: {}, headers: { 'idempotency-key': chaveIdempotencia() }, csrf: false });
    esperarErro(r, 'ERR-016');
    expect((await consultarImportacao(c, imp.id)).corpo.estado).toBe('aguardando_conferencia');
    expect((await h.inspect.importacao(imp.id)).objetos).toBeGreaterThan(0);
  });
});
