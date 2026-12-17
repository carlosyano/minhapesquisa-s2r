// Conferência da importação: a visão somente leitura das perguntas e avisos, os estados da tela e
// a segurança de acesso (pedido #47, NRF-002, NRF-007, NCA-003, NCA-004, NCA-015, NERR-006).
// Modelos em branco e enunciados fictícios (DEC-133, Q-001).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { esperarErro } from '../../support/catalogo.js';
import { Cliente } from '../../support/cliente.js';
import { MINUTO, entrar, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import {
  cancelar,
  codigos,
  confirmar,
  importarParaConferencia,
  lista,
  perguntaRevisao,
  ROTEIRO_CONFERENCIA,
  verRevisao,
} from '../../support/conferencia.js';
import { projetoCriado } from '../../support/formularios.js';
import { criarHarness, type Harness } from '../../support/harness.js';
import { importarEProcessar } from '../../support/importacao.js';
import { prepararCotacao } from '../../support/leitura.js';

let h: Harness;
let T: TenantPronto;
let c: Cliente;
let projeto: string;

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  T = await tenantComUsuaria(h, 'Tenant Conferência Visão');
  c = await entrar(h, T.usuaria);
  projeto = await projetoCriado(c, 'Saúde 60+');
});
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

describe('NCA-003 — a conferência mostra cada pergunta e os avisos', () => {
  // @trace NCA-003, NRF-002, RN-049
  it('NCA-003 página, código, enunciado, tipo, obrigatoriedade, opções, linhas e faixa; avisos com página e posição; vazios quando a pergunta não os tem', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const r = await verRevisao(c, imp.id);
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo).toMatchObject({ id: imp.id, estado: 'aguardando_conferencia', nome_formulario: 'Hábitos', total_paginas: 1 });

    const escolha = perguntaRevisao(r.corpo, 'ESTADO_CIVIL');
    expect(escolha).toMatchObject({ codigo: 'ESTADO_CIVIL', enunciado: 'Estado civil:', tipo: 'escolha_unica' });
    expect(escolha.pagina).toBeGreaterThanOrEqual(1);
    expect(typeof escolha.obrigatorio).toBe('boolean');
    expect(codigos(escolha.opcoes)).toEqual(['solteiro', 'casado']);
    expect(lista(escolha.opcoes).map((o) => o.rotulo)).toEqual(['Solteiro', 'Casado']);
    expect(lista(escolha.linhas)).toEqual([]);
    expect(escolha.valor_min ?? null).toBeNull();
    expect(escolha.valor_max ?? null).toBeNull();

    const matriz = perguntaRevisao(r.corpo, 'SATISFACAO_COM');
    expect(matriz).toMatchObject({ tipo: 'matriz', enunciado: 'Satisfação com:' });
    expect(codigos(matriz.linhas)).toEqual(['moradia', 'saude']);
    expect(codigos(matriz.opcoes)).toEqual(['ruim', 'boa']);

    const escala = perguntaRevisao(r.corpo, 'DOR_DE_ZERO_A_DEZ');
    expect(escala).toMatchObject({ tipo: 'escala', valor_min: 0, valor_max: 10 });

    // Pergunta sem opções, linhas nem faixa: os três aparecem vazios.
    const livre = perguntaRevisao(r.corpo, 'OBSERVACOES');
    expect(livre).toMatchObject({ tipo: 'texto_livre', enunciado: 'Observações' });
    expect(lista(livre.opcoes)).toEqual([]);
    expect(lista(livre.linhas)).toEqual([]);
    expect(livre.valor_min ?? null).toBeNull();
    expect(livre.valor_max ?? null).toBeNull();

    // Os avisos da RN-049 vêm com a página e a posição no original.
    expect(r.corpo.avisos).toEqual([{ pagina: 1, posicao: 5, motivo: 'tipo_incerto' }]);

    // Os 5 campos da RN-050 também aparecem, obrigatórios.
    for (const campo of ['NOME', 'DATA_NASCIMENTO', 'CPF', 'DATA_APLICACAO', 'LOCAL_APLICACAO']) {
      expect(perguntaRevisao(r.corpo, campo).obrigatorio, campo).toBe(true);
    }
  });
});

describe('NCA-004 — a conferência não abre para importação finalizada, e sem sessão é recusada', () => {
  // @trace NCA-004, NRF-002, NERR-001
  it('NCA-004 importação concluida: a revisão recusa com ERR-018 e mostra o estado atual', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    expect((await confirmar(c, imp.id)).status).toBe(200);
    const r = await verRevisao(c, imp.id);
    esperarErro(r, 'ERR-018');
    expect(r.corpo.estado).toBe('concluida');
  });

  // @trace NCA-004, NRF-002, NERR-003
  it('NCA-004 importação cancelada: a revisão recusa com ERR-018 e mostra o estado atual', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    expect((await cancelar(c, imp.id)).status).toBe(200);
    const r = await verRevisao(c, imp.id);
    esperarErro(r, 'ERR-018');
    expect(r.corpo.estado).toBe('cancelada');
  });

  // @trace NCA-004, NRF-002, NCA-002
  it('NCA-004 importação falhou: a revisão recusa com ERR-018 e mostra o estado atual', async () => {
    const imp = await importarEProcessar(h, c, projeto, { 1: { perguntas: [] } });
    expect(imp.estado).toBe('falhou');
    const r = await verRevisao(c, imp.id);
    esperarErro(r, 'ERR-018');
    expect(r.corpo.estado).toBe('falhou');
  });

  // @trace NCA-004, NRF-007, NCA-015
  it('NCA-004 sem sessão válida: a abertura da conferência é recusada com ERR-015', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const anonimo = new Cliente(h.baseUrl);
    esperarErro(await verRevisao(anonimo, imp.id), 'ERR-015');
  });
});

describe('NCA-015 e NERR-006 — ver a estrutura exige sessão e importação do projeto da operação', () => {
  // @trace NCA-015, NERR-006, NRF-007, RN-023, TS-001
  it('NCA-015 NERR-006 importação inexistente, de outro tenant/projeto ou sem sessão: recusada, sem alterar nada', async () => {
    const imp = await importarParaConferencia(h, c, projeto, ROTEIRO_CONFERENCIA);
    const antes = await h.inspect.contagemImportacao(T.tenantId);

    // Inexistente: 404 ERR-002, igual a recurso de outro tenant.
    esperarErro(await verRevisao(c, '00000000-0000-4000-8000-000000000000'), 'ERR-002');

    // Outro tenant (projeto de outra pessoa): 404 ERR-002, sem revelar que a importação existe.
    const outro = await tenantComUsuaria(h, 'Tenant B Conferência');
    const b = await entrar(h, outro.usuaria);
    esperarErro(await verRevisao(b, imp.id), 'ERR-002');

    // Sem sessão: 401 ERR-015.
    esperarErro(await verRevisao(new Cliente(h.baseUrl), imp.id), 'ERR-015');

    // Nada foi alterado na importação legítima.
    expect((await verRevisao(c, imp.id)).status).toBe(200);
    expect(await h.inspect.contagemImportacao(T.tenantId)).toEqual(antes);
    expect((await h.inspect.importacao(imp.id)).estado).toBe('aguardando_conferencia');
  });
});
