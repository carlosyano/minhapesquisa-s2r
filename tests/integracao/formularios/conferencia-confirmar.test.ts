// Conferência da importação: confirmar cria o formulário e a versão 1 (pedido #47, NRF-004,
// NCA-009, NCA-010, NCA-011, NCA-012, NCA-015, NERR-001, NERR-002; RN-049, RN-050, ERR-001,
// ERR-018, ERR-019, ERR-044). A falha da criação é forçada pelo auxiliar de teste, sem gancho no
// código de produção (ADR-011). Modelos em branco e enunciados fictícios (DEC-133, Q-001).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CATALOGO, esperarErro } from '../../support/catalogo.js';
import { Cliente, chaveIdempotencia } from '../../support/cliente.js';
import { MINUTO, entrar, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import {
  cancelar,
  confirmar,
  estruturaDe,
  estruturaNula,
  gatilhoFalhaFormulario,
  importarParaConferencia,
  removerCampoRn050,
  restaurarEstrutura,
  ROTEIRO_CONFERENCIA,
} from '../../support/conferencia.js';
import { projetoCriado } from '../../support/formularios.js';
import { criarHarness, type Harness } from '../../support/harness.js';
import { consultarImportacao, importarEProcessar, versaoImportada } from '../../support/importacao.js';
import { prepararCotacao } from '../../support/leitura.js';

let h: Harness;
let T: TenantPronto;
let c: Cliente;
let projeto: string;

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  T = await tenantComUsuaria(h, 'Tenant Conferência Confirmar');
  c = await entrar(h, T.usuaria);
  projeto = await projetoCriado(c, 'Saúde 60+');
});
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

/** Not OK da confirmação com ERR-044: 500, mensagem do catálogo, sem conteúdo lido (ADR-005). */
function esperarErr044(r: any): void {
  expect(r.status, r.texto).toBe(500);
  expect(r.headers.get('content-type') ?? '').toMatch(/^application\/problem\+json/);
  expect(r.corpo).toMatchObject({ status: 500, errorCode: 'ERR-044', detail: CATALOGO.get('ERR-044')!.mensagem });
  expect(r.corpo.correlationId).toBe(r.headers.get('x-correlation-id'));
}

describe('NCA-009 — confirmar cria o formulário e a versão 1 em rascunho', () => {
  // @trace NCA-009, NRF-004, RN-049, RN-050
  it('NCA-009 confirmação explícita: OK, importação concluida, formulário e versão 1 criados, estrutura e arquivos descartados', async () => {
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA, 'Hábitos confirmados');

    const r = await confirmar(c, imp.id);
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo).toMatchObject({ id: imp.id, estado: 'concluida' });
    expect(r.corpo.formulario_id).toBeTruthy();
    expect(r.corpo.versao_id).toBeTruthy();
    // A resposta da mutação não traz conteúdo lido (ADR-002, NRF-008).
    for (const lido of ['Estado civil', 'Satisfação com', 'Observações', 'Hábitos confirmados']) expect(JSON.stringify(r.corpo)).not.toContain(lido);

    const fim = (await consultarImportacao(c, imp.id)).corpo;
    expect(fim).toMatchObject({ estado: 'concluida', formulario_id: r.corpo.formulario_id, versao_id: r.corpo.versao_id });
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual({ ...antes, importacoes: antes.importacoes + 1, formularios: antes.formularios + 1 });

    const v = await versaoImportada(c, fim);
    expect(v.perguntas.map((p) => p.codigo)).toContain('ESTADO_CIVIL');
    expect(v.regras_salto).toEqual([]);

    // A estrutura guardada e os arquivos saem na confirmação.
    expect(await estruturaNula(imp.id)).toBe(true);
    expect(await h.inspect.importacao(imp.id)).toMatchObject({ estado: 'concluida', chave_storage: null, objetos: 0, tarefas: [] });

    const eventos = (await h.inspect.auditoria(T.tenantId)).filter((e) => e.acao === 'IMPORTACAO_FORMULARIO' && e.registro_id === imp.id);
    expect(eventos).toHaveLength(1);
    expect(eventos[0].usuario_id).toBe(T.usuaria.usuarioId);
  });
});

describe('NCA-010 — falha na criação mantém a conferência para nova tentativa', () => {
  // @trace NCA-010, NRF-004, ERR-001, RN-050
  it('NCA-010 estrutura que a validação recusa: Not OK com ERR-001, nada criado, segue em aguardando_conferencia; corrigida, confirma', async () => {
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const original = await removerCampoRn050(imp.id, 'CPF');

    const r = await confirmar(c, imp.id);
    esperarErro(r, 'ERR-001');
    expect(r.corpo.campos).toContain('CPF');
    expect(JSON.stringify(r.corpo)).not.toContain('Estado civil');

    expect((await consultarImportacao(c, imp.id)).corpo).toMatchObject({ estado: 'aguardando_conferencia', formulario_id: null, versao_id: null });
    const meio = await h.inspect.contagemImportacao(T.tenantId);
    expect(meio.importacoes).toBe(antes.importacoes + 1);
    expect(meio.formularios).toBe(antes.formularios);
    expect(await estruturaDe(imp.id)).not.toBeNull();

    // Nova tentativa com a estrutura restaurada: agora confirma.
    await restaurarEstrutura(imp.id, original);
    const ok = await confirmar(c, imp.id);
    expect(ok.status, ok.texto).toBe(200);
    expect(ok.corpo.estado).toBe('concluida');
    expect((await h.inspect.contagemImportacao(T.tenantId)).formularios).toBe(antes.formularios + 1);
  });

  // @trace NCA-010, NRF-004, ERR-044
  it('NCA-010 falha inesperada na gravação: Not OK com ERR-044, nada criado, segue em aguardando_conferencia; sem o gatilho, confirma', async () => {
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const limpar = await gatilhoFalhaFormulario(imp.id);
    try {
      const r = await confirmar(c, imp.id);
      esperarErr044(r);
      expect(JSON.stringify(r.corpo)).not.toContain('Estado civil');
      expect((await consultarImportacao(c, imp.id)).corpo).toMatchObject({ estado: 'aguardando_conferencia', formulario_id: null, versao_id: null });
      const meio = await h.inspect.contagemImportacao(T.tenantId);
      expect(meio.importacoes).toBe(antes.importacoes + 1);
      expect(meio.formularios).toBe(antes.formularios);
    } finally {
      await limpar();
    }
    const ok = await confirmar(c, imp.id);
    expect(ok.status, ok.texto).toBe(200);
    expect(ok.corpo.estado).toBe('concluida');
    expect((await h.inspect.contagemImportacao(T.tenantId)).formularios).toBe(antes.formularios + 1);
  });
});

describe('NCA-011, NERR-002 — idempotência da confirmação', () => {
  // @trace NCA-011, NRF-004, REQ §6.5
  it('NCA-011 mesma chave e mesmo conteúdo: mesmo resultado, sem criar um segundo formulário', async () => {
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const chave = chaveIdempotencia();
    const a = await confirmar(c, imp.id, chave);
    expect(a.status, a.texto).toBe(200);
    const b = await confirmar(c, imp.id, chave);
    expect(b.status, b.texto).toBe(200);
    expect(b.corpo.formulario_id).toBe(a.corpo.formulario_id);
    expect(b.corpo.versao_id).toBe(a.corpo.versao_id);
    expect((await h.inspect.contagemImportacao(T.tenantId)).formularios).toBe(antes.formularios + 1);
  });

  // @trace NERR-002, NRF-004, ERR-019
  it('NERR-002 mesma chave em outra importação (conteúdo diferente): ERR-019, nada gravado', async () => {
    const a = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const b = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const chave = chaveIdempotencia();
    expect((await confirmar(c, a.id, chave)).status).toBe(200);
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const r = await confirmar(c, b.id, chave);
    esperarErro(r, 'ERR-019');
    expect((await consultarImportacao(c, b.id)).corpo).toMatchObject({ estado: 'aguardando_conferencia', formulario_id: null });
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual(antes);
  });

  // @trace NRF-004, ERR-001
  it('NRF-004 confirmar sem Idempotency-Key: ERR-001 (campos: Idempotency-Key), nada criado', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const r = await c.post(`/form-imports/${imp.id}/confirm`, { corpo: {} });
    esperarErro(r, 'ERR-001');
    expect(r.corpo.campos).toEqual(['Idempotency-Key']);
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual(antes);
    expect((await consultarImportacao(c, imp.id)).corpo.estado).toBe('aguardando_conferencia');
  });
});

describe('NERR-001 — confirmar importação que não está em conferência', () => {
  // @trace NERR-001, NRF-004, ERR-018
  it('NERR-001 confirmar importação já concluida: ERR-018 com o estado atual, sem criar de novo', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    expect((await confirmar(c, imp.id)).status).toBe(200);
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const r = await confirmar(c, imp.id);
    esperarErro(r, 'ERR-018');
    expect(r.corpo.estado).toBe('concluida');
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual(antes);
  });

  // @trace NERR-001, NRF-004, ERR-018
  it('NERR-001 confirmar importação cancelada ou falhou: ERR-018 com o estado atual', async () => {
    const cancelada = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    expect((await cancelar(c, cancelada.id)).status).toBe(200);
    const rc = await confirmar(c, cancelada.id);
    esperarErro(rc, 'ERR-018');
    expect(rc.corpo.estado).toBe('cancelada');

    const falhou = await importarEProcessar(h, c, projeto, { 1: { perguntas: [] } });
    const rf = await confirmar(c, falhou.id);
    esperarErro(rf, 'ERR-018');
    expect(rf.corpo.estado).toBe('falhou');
  });
});

describe('NCA-012 — confirmar e cancelar ao mesmo tempo', () => {
  // @trace NCA-012, NRF-004, NRF-005, NRF-007
  it('NCA-012 confirmar e cancelar concorrentes: um único estado final, nenhum formulário em dobro', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const [rc, rk] = await Promise.all([confirmar(c, imp.id), cancelar(c, imp.id)]);
    expect([rc.status, rk.status].sort((a, b) => a - b)).toEqual([200, 409]);

    const fim = (await consultarImportacao(c, imp.id)).corpo;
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
});

describe('NCA-015 — confirmar exige sessão e importação do projeto da operação', () => {
  // @trace NCA-015, NERR-006, NRF-007
  it('NCA-015 NERR-006 confirmar sem sessão, de outro tenant ou inexistente: recusado, sem alterar nada', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const antes = await h.inspect.contagemImportacao(T.tenantId);

    esperarErro(await confirmar(new Cliente(h.baseUrl), imp.id), 'ERR-015');
    const outro = await tenantComUsuaria(h, 'Tenant B Confirmar');
    const b = await entrar(h, outro.usuaria);
    esperarErro(await confirmar(b, imp.id), 'ERR-002');
    esperarErro(await confirmar(c, '00000000-0000-4000-8000-000000000000'), 'ERR-002');

    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual(antes);
    expect((await consultarImportacao(c, imp.id)).corpo.estado).toBe('aguardando_conferencia');
  });

  // @trace NRF-007, NRF-004, ERR-016, AME-002
  it('NRF-007 confirmar sem CSRF: ERR-016, nada criado', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const r = await c.post(`/form-imports/${imp.id}/confirm`, { corpo: {}, headers: { 'idempotency-key': chaveIdempotencia() }, csrf: false });
    esperarErro(r, 'ERR-016');
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual(antes);
    expect((await consultarImportacao(c, imp.id)).corpo.estado).toBe('aguardando_conferencia');
  });
});
