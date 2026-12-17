// Conferência da importação: o estado `aguardando_conferencia` entre a leitura e a criação
// (pedido #47, NRF-001, NRF-006, NRN-001, NCA-001, NCA-002, NCA-014; FL-004, ENT-031, RN-049).
// Modelos em branco e enunciados fictícios (DEC-133, Q-001). O extrator é o simulado do harness.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { esperarErro } from '../../support/catalogo.js';
import { Cliente } from '../../support/cliente.js';
import { MINUTO, entrar, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import {
  CAMPOS_RN050,
  estruturaDe,
  estruturaNula,
  expirarSessaoDaImportacao,
  importarParaConferencia,
  lida,
  ROTEIRO_CONFERENCIA,
  verRevisao,
} from '../../support/conferencia.js';
import { projetoCriado } from '../../support/formularios.js';
import { criarHarness, type Harness } from '../../support/harness.js';
import { consultarImportacao, importar, importarEProcessar, modeloPdf, processarComRetentativas } from '../../support/importacao.js';
import { prepararCotacao } from '../../support/leitura.js';

let h: Harness;
let T: TenantPronto;
let c: Cliente;
let projeto: string;

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  T = await tenantComUsuaria(h, 'Tenant Conferência Estado');
  c = await entrar(h, T.usuaria);
  projeto = await projetoCriado(c, 'Saúde 60+');
});
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

describe('NCA-001 — a leitura termina em aguardando_conferencia, sem criar formulário', () => {
  // @trace NCA-001, NRF-001, NRN-001, RN-049, FL-004
  it('NCA-001 com perguntas aproveitadas: estado aguardando_conferencia, estrutura guardada, arquivos e tarefas como manda a SPEC', async () => {
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA, 'Hábitos conferidos');

    expect(imp).toMatchObject({ estado: 'aguardando_conferencia', formulario_id: null, versao_id: null, aviso: null });
    expect(imp.avisos.length).toBeGreaterThan(0);

    // Nenhum formulário nem versão criado; a importação existe.
    const cont = await h.inspect.contagemImportacao(T.tenantId);
    expect(cont.importacoes).toBe(antes.importacoes + 1);
    expect(cont.formularios).toBe(antes.formularios);

    // A estrutura montada fica guardada no banco, com os 5 campos da RN-050 e as perguntas lidas.
    const estrutura = await estruturaDe(imp.id);
    expect(estrutura, 'estrutura guardada').not.toBeNull();
    const codigos = (estrutura ?? []).map((p) => p.codigo);
    for (const campo of CAMPOS_RN050) expect(codigos).toContain(campo.codigo);
    for (const codigo of ['ESTADO_CIVIL', 'SATISFACAO_COM', 'DOR_DE_ZERO_A_DEZ', 'OBSERVACOES', 'RENDA_MENSAL']) expect(codigos).toContain(codigo);

    // Os arquivos continuam na pasta (só saem na confirmação ou no descarte); as tarefas já foram consolidadas.
    const gravada = await h.inspect.importacao(imp.id);
    expect(gravada.estado).toBe('aguardando_conferencia');
    expect(gravada.objetos).toBeGreaterThan(0);
    expect(gravada.chave_storage).not.toBeNull();
    expect(gravada.tarefas).toEqual([]);
  });

  // @trace NCA-001, NRF-001, NRN-001
  it('NCA-001 limite mínimo: uma única pergunta aproveitada já leva a aguardando_conferencia', async () => {
    const imp = await importarParaConferencia(h, c, projeto, { 1: { perguntas: [lida('Você dorme bem?', 'sim_nao')] } });
    expect(imp.estado).toBe('aguardando_conferencia');
    const estrutura = await estruturaDe(imp.id);
    const codigos = (estrutura ?? []).slice().sort((a, b) => a.ordem - b.ordem).map((p) => p.codigo);
    expect(codigos).toEqual([...CAMPOS_RN050.map((x) => x.codigo), 'VOCE_DORME_BEM']);
    expect((await h.inspect.contagemImportacao(T.tenantId)).formularios).toBe(0);
  });

  // @trace NCA-001, NRF-001, RN-050
  it('NCA-001 só a pergunta reconhecida como campo da RN-050 basta: aguardando_conferencia com os 5 campos', async () => {
    const imp = await importarParaConferencia(h, c, projeto, { 1: { perguntas: [lida('Nome', 'texto_curto', { campo_padrao: 'nome' })] } });
    expect(imp.estado).toBe('aguardando_conferencia');
    const estrutura = await estruturaDe(imp.id);
    expect((estrutura ?? []).map((p) => p.codigo).sort()).toEqual([...CAMPOS_RN050.map((x) => x.codigo)].sort());
  });
});

describe('NCA-002 — sem pergunta aproveitada não há conferência', () => {
  // @trace NCA-002, NRF-001, NRN-001, ERR-044, FL-004
  it('NCA-002 nenhuma pergunta aproveitada: falhou com ERR-044, arquivo apagado, sem formulário e sem conferência', async () => {
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const imp = await importarEProcessar(h, c, projeto, { 1: { perguntas: [lida('', 'texto_curto')] } });
    expect(imp).toMatchObject({ estado: 'falhou', aviso: 'ERR-044', formulario_id: null, versao_id: null });
    expect(await h.inspect.importacao(imp.id)).toMatchObject({ estado: 'falhou', chave_storage: null, objetos: 0, tarefas: [] });
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual({ ...antes, importacoes: antes.importacoes + 1 });
    expect(await estruturaNula(imp.id)).toBe(true);
    // Não há etapa de conferência para uma importação que falhou.
    esperarErro(await verRevisao(c, imp.id), 'ERR-018');
  });
});

describe('NRN-001 — leitura que termina depois do fim da sessão', () => {
  // @trace NRN-001, NRF-006, NCA-014, RN-048
  it('NRN-001 sessão encerrada antes do fim da leitura: a importação vai a cancelada, sem guardar estrutura nem criar formulário', async () => {
    const antes = await h.inspect.contagemImportacao(T.tenantId);
    const cx = await entrar(h, T.usuaria);
    const r = await importar(cx, projeto, [await modeloPdf(1)], { nome: 'Hábitos sessão finda' });
    expect(r.status, r.texto).toBe(202);
    h.extrator.programar(r.corpo.id, { 1: { perguntas: [lida('Você dorme bem?', 'sim_nao')] } });
    await expirarSessaoDaImportacao(r.corpo.id);
    await processarComRetentativas(h);

    const imp = (await consultarImportacao(c, r.corpo.id)).corpo;
    expect(imp.estado).toBe('cancelada');
    expect(imp.formulario_id).toBeNull();
    expect(await estruturaNula(r.corpo.id)).toBe(true);
    expect(await h.inspect.importacao(r.corpo.id)).toMatchObject({ estado: 'cancelada', chave_storage: null, objetos: 0 });
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual({ ...antes, importacoes: antes.importacoes + 1 });
  });
});
