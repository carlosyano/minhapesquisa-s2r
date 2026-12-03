// Resposta ao aviso de arquivo diferente do formulário escolhido (RF-017, RN-056, CA-072, CA-073,
// CA-075, CHG-021, DEC-238, DEC-240, DEC-241, DEC-242). Prosseguir segue a análise com a marca
// diferenca_confirmada; Cancelar descarta o formulário respondido (inteiro no envio inicial, só as
// folhas do pedido depois de um addApplicationPages); com o aviso pendente, identifyApplication e
// addApplicationPages recusam com ERR-018 e discardApplication vale como Cancelar. Idempotência e
// corrida pela gravação condicional ao estado e ao aviso. Identificação e leitura simuladas do harness.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { esperarErro } from '../../support/catalogo.js';
import { chaveIdempotencia, type Cliente } from '../../support/cliente.js';
import { entrar, MINUTO, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import { arquivo, projetoCriado, publicar, salvarConteudo, type Conteudo } from '../../support/formularios.js';
import { exportada } from '../../support/exportacao.js';
import { conteudoDemografia3, demografiaPublicada, resolver } from '../../support/formulario-divergente.js';
import { criarHarness, type Harness, type RoteiroIdentificacao, type RoteiroLeitura } from '../../support/harness.js';
import { comMotivo, confirmarPendentes, concluir, consultar, prepararCotacao } from '../../support/leitura.js';
import {
  acrescentar,
  emSequencia,
  enviarAntigo,
  folhaAntiga,
  folhasAntigas,
  identificar,
  imagens,
  localizarELer,
  type VersaoAntiga,
} from '../../support/papel-antigo.js';

let h: Harness;
let A: TenantPronto;
let admin: Cliente;
let dig: Cliente;
let projeto: string;
let demografia: VersaoAntiga;
let versao02: string;

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  A = await tenantComUsuaria(h, 'Tenant Resolver');
  admin = await entrar(h, A.usuaria);
  projeto = await projetoCriado(admin, 'Saúde Idoso');
  demografia = await demografiaPublicada(admin, projeto);
  await h.seed.parametro({ tenantId: A.tenantId, chave: 'limite_confianca_localizacao', valor: '0.50' });
  // Versão 02 de "Demografia", de papel antigo, 3 páginas, todas com perguntas (CA-073, exemplo 3).
  const v2 = await admin.post(`/forms/${demografia.formId}/versions`, { corpo: { copiar_de_versao_id: demografia.versaoId }, headers: { 'idempotency-key': chaveIdempotencia() } });
  expect(v2.status, v2.texto).toBe(201);
  versao02 = v2.corpo.resumo.id;
  const s = await salvarConteudo(admin, demografia.formId, versao02, { ...conteudoDemografia3(), papel_antigo: true, total_paginas: 3 } as Conteudo);
  expect(s.status, s.texto).toBe(200);
  const p = await publicar(admin, demografia.formId, versao02);
  expect(p.status, p.texto).toBe(200);
  dig = await entrar(h, A.usuaria);
});
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

function leiturasDemografia(extra: RoteiroLeitura = {}): RoteiroLeitura {
  const alta = (valor: string) => ({ valor, confianca: 0.97 });
  return { NOME: alta('Maria Souza'), IDADE: alta('70'), ESCOLARIDADE: alta('fundamental'), ...extra };
}

async function eventosDe(id: string) {
  return (await h.inspect.auditoria(A.tenantId)).filter((e) => e.registro_id === id);
}
const acao = <T extends { acao: string }>(eventos: T[], nome: string): T[] => eventos.filter((e) => e.acao === nome);

async function padrao(): Promise<{ data: string | null; local: string | null }> {
  const p = await admin.get(`/projects/${projeto}`);
  expect(p.status, p.texto).toBe(200);
  return { data: p.corpo.padrao_data_aplicacao ?? null, local: p.corpo.padrao_local_aplicacao ?? null };
}

/**
 * Aplicação de "Demografia" em identificacao_pendente com o aviso ERR-047, como nos exemplos 2 e 3
 * do CA-071: `habitos` = duas folhas de Hábitos sem página reconhecida; `faltaIdade` = páginas 1 e 2
 * reconhecidas, mas falta IDADE.
 */
async function emErr047(exemplo: 'habitos' | 'faltaIdade', o: { data?: string; local?: string } = {}): Promise<{ id: string; f: string[] }> {
  const r = await enviarAntigo(dig, projeto, await folhasAntigas(2, 'err047'), { versaoId: demografia.versaoId, formularioId: demografia.formId, ...o });
  expect(r.status, r.texto).toBe(202);
  expect(r.corpo.estado).toBe('em_leitura');
  const id: string = r.corpo.aplicacao_id;
  const f = imagens(r);
  const roteiro: RoteiroIdentificacao =
    exemplo === 'habitos'
      ? { [f[0]]: { pagina: null, confianca: 0.2, perguntas: ['NOME'] }, [f[1]]: { pagina: null, confianca: 0.2, perguntas: [] } }
      : { [f[0]]: { pagina: 1, confianca: 0.95, perguntas: ['NOME'] }, [f[1]]: { pagina: 2, confianca: 0.95, perguntas: ['ESCOLARIDADE'] } };
  await localizarELer(h, id, roteiro);
  expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-047' });
  return { id, f };
}

/**
 * Aplicação do CA-073, exemplo 2: envio inicial sem versão (folha A, ERR-004), depois addApplicationPages
 * com a versão 01, data e local novos e a folha B de Hábitos, terminando em ERR-047.
 */
async function appParcial(): Promise<{ id: string; fA: string; fB: string }> {
  const folhaA = arquivo('folha-a.jpg', 'image/jpeg', await folhaAntiga('folha A'));
  const rA = await enviarAntigo(dig, projeto, [folhaA], { formularioId: demografia.formId });
  expect(rA.status, rA.texto).toBe(202);
  expect(rA.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
  const id: string = rA.corpo.aplicacao_id;
  const fA = imagens(rA)[0];
  const folhaB = arquivo('folha-b.jpg', 'image/jpeg', await folhaAntiga('folha B'));
  const add = await acrescentar(dig, id, [folhaB], { versaoId: demografia.versaoId, data: '2024-06-01', local: 'UBS Centro' });
  expect(add.status, add.texto).toBe(200);
  const fB = (await h.inspect.folhas(id)).find((x) => x.imagem_id !== fA)!.imagem_id;
  await localizarELer(h, id, { [fA]: { pagina: 1, confianca: 0.95, perguntas: ['NOME', 'IDADE'] }, [fB]: { pagina: null, confianca: 0.2, perguntas: [] } });
  expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-047' });
  return { id, fA, fB };
}

describe('CA-072 — Prosseguir segue a análise e deixa o registro (RN-056, itens 5 e 7)', () => {
  // @trace CA-072, RN-056, DEC-238, FORMULARIO_DIVERGENTE_PROSSEGUIU
  it('CA-072 exemplo 1: páginas reconhecidas → em_leitura com a versão escolhida, diferenca_confirmada, sem nova identificação; auditoria PROSSEGUIU', async () => {
    const { id } = await emErr047('faltaIdade');
    h.motor.programar(id, leiturasDemografia());
    const identAntes = (await h.identificador.chamadas(id)).length;
    const r = await resolver(dig, id, 'prosseguir');
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo).toMatchObject({ estado: 'em_leitura', diferenca_confirmada: true, versao_id: demografia.versaoId, formulario_id: demografia.formId });
    expect(await h.identificador.chamadas(id)).toHaveLength(identAntes);

    const ev = acao(await eventosDe(id), 'FORMULARIO_DIVERGENTE_PROSSEGUIU');
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ usuario_id: A.usuaria.usuarioId, registro_id: id });
    expect(ev[0].detalhes).toEqual({ formulario_id: demografia.formId, versao_id: demografia.versaoId });

    await h.worker.processar();
    expect((await consultar(dig, id)).corpo.estado).toBe('em_revisao');
    const g = await h.inspect.aplicacao(id);
    expect(g).toMatchObject({ diferenca_confirmada: true, aviso: null, aviso_anterior: null, versao_anterior_id: null, data_anterior: null, local_anterior: null, lote_pendente: null });
  });

  // @trace CA-072, RN-056, DEC-186, ERR-004, identifyApplication
  it('CA-072 exemplo 2: páginas não reconhecidas → ERR-004 com diferenca_confirmada; data e local não aplicados; identifyApplication segue sem novo ERR-047', async () => {
    const { id, f } = await emErr047('habitos', { data: '2024-05-10', local: 'Centro Dia' });
    const r = await resolver(dig, id, 'prosseguir');
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004', diferenca_confirmada: true });
    // Nada foi lido nem aplicado (DEC-186): nenhum item criado.
    expect((await h.inspect.aplicacao(id)).itens).toHaveLength(0);
    expect(await h.motor.chamadas(id)).toHaveLength(0);

    const ok = await identificar(dig, id, demografia.versaoId, emSequencia(f));
    expect(ok.status, ok.texto).toBe(200);
    expect(ok.corpo.estado).toBe('em_leitura');
    h.motor.programar(id, leiturasDemografia());
    await h.worker.processar();
    const app = (await consultar(dig, id)).corpo;
    expect(app.estado).toBe('em_revisao');
    expect(app.aviso ?? null).not.toBe('ERR-047');
    expect(acao(await eventosDe(id), 'FORMULARIO_DIVERGENTE_DETECTADO')).toHaveLength(1);
  });

  // @trace CA-072, RN-056, Q-128, Q-140, FL-001, DEC-242
  it('CA-072 exemplo 3: terceira folha depois do Prosseguir → ERR-004 pelo número de páginas, sem identificação nem novo ERR-047; descartada a terceira, segue à leitura', async () => {
    const { id, f } = await emErr047('habitos');
    await resolver(dig, id, 'prosseguir');
    const identAntes = (await h.identificador.chamadas(id)).length;
    const terceira = arquivo('terceira.jpg', 'image/jpeg', await folhaAntiga('terceira'));
    const add = await acrescentar(dig, id, [terceira], {});
    expect(add.status, add.texto).toBe(200);
    expect(add.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
    expect(await h.identificador.chamadas(id)).toHaveLength(identAntes);
    expect(acao(await eventosDe(id), 'FORMULARIO_DIVERGENTE_DETECTADO')).toHaveLength(1);
    const f3 = (await h.inspect.folhas(id))[2].imagem_id;

    const ok = await identificar(dig, id, demografia.versaoId, [
      { imagem_id: f[0], numero_pagina: 1 },
      { imagem_id: f[1], numero_pagina: 2 },
      { imagem_id: f3, descartar: true },
    ]);
    expect(ok.status, ok.texto).toBe(200);
    expect(ok.corpo.estado).toBe('em_leitura');
    h.motor.programar(id, leiturasDemografia());
    await h.worker.processar();
    const app = (await consultar(dig, id)).corpo;
    expect(app.estado).toBe('em_revisao');
    expect(app.aviso ?? null).toBeNull();
  });

  // @trace CA-072, RN-056, DEC-238, revisao, exportacao
  it('CA-072 exemplo 4: depois de concluída, a revisão mostra a marca e a exportação não traz diferenca_confirmada', async () => {
    const { id } = await emErr047('faltaIdade', { data: '2024-05-10', local: 'Centro Dia' });
    h.motor.programar(id, leiturasDemografia({ NOME: { valor: 'Divergência Confirmada', confianca: 0.97 } }));
    await resolver(dig, id, 'prosseguir');
    await h.worker.processar();
    await confirmarPendentes(dig, id);
    const c = await concluir(dig, id, { assinatura: 'presente' });
    expect(c.status, c.texto).toBe(200);
    expect(c.corpo.estado).toBe('concluida');

    expect((await consultar(dig, id)).corpo.diferenca_confirmada).toBe(true);
    const a = await exportada(h, dig, { formato: 'csv', escopo: 'linha_por_item', projeto_ids: [projeto] });
    expect(a.bytes.toString('utf8')).not.toContain('diferenca_confirmada');
  });
});

describe('CA-073 — Cancelar descarta o formulário respondido (RN-056, item 6)', () => {
  // @trace CA-073, RN-056, DEC-077, descarte_aplicacao, FORMULARIO_DIVERGENTE_CANCELOU
  it('CA-073 exemplo 1: envio inicial → descartada, imagens e valores apagados, descarte_aplicacao e auditoria CANCELOU', async () => {
    const { id } = await emErr047('habitos');
    const paginas = (await consultar(dig, id)).corpo.paginas as { imagem_id: string }[];
    const antes = await h.inspect.contagemUpload(A.tenantId);
    const r = await resolver(dig, id, 'cancelar');
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo.estado).toBe('descartada');
    expect((await h.inspect.contagemUpload(A.tenantId)).objetos).toBe(antes.objetos - paginas.length);

    const g = await h.inspect.aplicacao(id);
    expect(g.estado).toBe('descartada');
    expect(g.motivo_descarte).toBeNull();
    for (const i of g.itens) expect(i).toMatchObject({ valor_ia: null, valor_final: null });

    const lista = (await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ motivo: 'descarte_aplicacao', respondente_id_original: null, pagina_aplicacao_id: null });

    const ev = acao(await eventosDe(id), 'FORMULARIO_DIVERGENTE_CANCELOU');
    expect(ev).toHaveLength(1);
    expect(ev[0].detalhes).toEqual({ formulario_id: demografia.formId, versao_id: demografia.versaoId });
    esperarErro(await dig.get(`/applications/${id}/pages/${paginas[0].imagem_id}/image`), 'ERR-018');
  });

  // @trace CA-073, RN-056, Q-135, Q-141, descarte_pagina, DEC-242
  it('CA-073 exemplo 2: folha acrescentada → só a folha B removida, aviso/versão/data/local restaurados, padrão do projeto mantido, descarte_pagina e CANCELOU', async () => {
    const { id, fA, fB } = await appParcial();
    const padraoAntes = await padrao();
    expect(padraoAntes).toEqual({ data: '2024-06-01', local: 'UBS Centro' });
    const objetosAntes = await h.inspect.contagemUpload(A.tenantId);

    const r = await resolver(dig, id, 'cancelar');
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });

    const folhas = await h.inspect.folhas(id);
    expect(folhas).toHaveLength(1);
    expect(folhas[0].imagem_id).toBe(fA);
    expect((await h.inspect.contagemUpload(A.tenantId)).objetos).toBe(objetosAntes.objetos - 1);

    const g = await h.inspect.aplicacao(id);
    expect(g).toMatchObject({ aviso: 'ERR-004', versao_id: null, data_aplicacao: null, local_aplicacao: null, aviso_anterior: null, versao_anterior_id: null, data_anterior: null, local_anterior: null, lote_pendente: null });
    // A folha que fica perde a página e a identificação, porque a versão restaurada difere (RN-056, item 6).
    expect(folhas[0]).toMatchObject({ numero_pagina: null, perguntas_reconhecidas: null, confianca_identificacao: null });
    // O padrão do projeto, mudado pelo pedido cancelado, não volta (Q-141).
    expect(await padrao()).toEqual(padraoAntes);

    const lista = (await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ motivo: 'descarte_pagina', pagina_aplicacao_id: fB, respondente_id_original: null });

    const ev = acao(await eventosDe(id), 'FORMULARIO_DIVERGENTE_CANCELOU');
    expect(ev).toHaveLength(1);
    // Na auditoria o versao_id é o da aplicação depois da restauração (nulo).
    expect(ev[0].detalhes).toEqual({ formulario_id: demografia.formId, versao_id: null });
  });

  // @trace CA-073, RN-056, ENT-019, descarte_pagina, unicidade
  it('CA-073 exemplo 3: folhas B e C no mesmo pedido → dois descarte_pagina com o mesmo aplicacao_id e pagina_aplicacao_id diferentes', async () => {
    const folhaA = arquivo('a.jpg', 'image/jpeg', await folhaAntiga('A'));
    const rA = await enviarAntigo(dig, projeto, [folhaA], { versaoId: versao02, formularioId: demografia.formId });
    expect(rA.status, rA.texto).toBe(202);
    expect(rA.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
    const id: string = rA.corpo.aplicacao_id;
    const fA = imagens(rA)[0];
    const add = await acrescentar(dig, id, [arquivo('b.jpg', 'image/jpeg', await folhaAntiga('B')), arquivo('c.jpg', 'image/jpeg', await folhaAntiga('C'))], {});
    expect(add.status, add.texto).toBe(200);
    const folhas = await h.inspect.folhas(id);
    const fB = folhas[1].imagem_id;
    const fC = folhas[2].imagem_id;
    await localizarELer(h, id, { [fA]: { pagina: 1, confianca: 0.95, perguntas: ['NOME', 'IDADE'] }, [fB]: { pagina: null, confianca: 0.2, perguntas: [] }, [fC]: { pagina: null, confianca: 0.2, perguntas: [] } });
    expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-047' });

    const r = await resolver(dig, id, 'cancelar');
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo.estado).toBe('identificacao_pendente');
    expect(await h.inspect.folhas(id)).toHaveLength(1);

    const lista = (await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id);
    expect(lista).toHaveLength(2);
    expect(lista.every((e) => e.motivo === 'descarte_pagina')).toBe(true);
    expect(lista.map((e) => e.pagina_aplicacao_id).sort()).toEqual([fB, fC].sort());
    expect(new Set(lista.map((e) => e.pagina_aplicacao_id)).size).toBe(2);
  });

  // @trace CA-073, DEC-120, Q-139, DEC-242, eliminacoes.log, restauracao
  it('CA-073 exemplo 4: backup com o aviso pendente, Cancelar e restauração → reaplicação do descarte_pagina leva ao estado do Cancelar', async () => {
    const { id, fB } = await appParcial();
    // Backup feito com o aviso ERR-047 pendente, antes do Cancelar.
    const { arquivo: nomeBackup } = await h.backup.fazer();
    const objetosAntes = await h.inspect.contagemUpload(A.tenantId);

    const r = await resolver(dig, id, 'cancelar');
    expect(r.status, r.texto).toBe(200);
    const objetosPosCancel = (await h.inspect.contagemUpload(A.tenantId)).objetos;
    expect(objetosPosCancel).toBe(objetosAntes.objetos - 1);

    // O registro do descarte_pagina está no eliminacoes.log, fora do banco e do .mpbak (DEC-120).
    const log = await h.inspect.eliminacoesLog();
    const doCancel = log.filter((l) => l.motivo === 'descarte_pagina' && l.pagina_aplicacao_id === fB);
    expect(doCancel).toHaveLength(1);
    expect(doCancel[0].aplicacao_id).toBe(id);

    // Restaura o backup anterior ao Cancelar e reaplica as eliminações.
    await h.backup.restaurar(nomeBackup);
    const folhas = await h.inspect.folhas(id);
    expect(folhas).toHaveLength(1);
    const g = await h.inspect.aplicacao(id);
    expect(g).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004', versao_id: null, data_aplicacao: null, local_aplicacao: null });
    expect((await h.inspect.contagemUpload(A.tenantId)).objetos).toBe(objetosPosCancel);

    // A reaplicação é idempotente: restaurar de novo não muda o estado.
    await h.backup.restaurar(nomeBackup);
    expect(await h.inspect.folhas(id)).toHaveLength(1);
    expect((await h.inspect.aplicacao(id)).aviso).toBe('ERR-004');
  });
});

describe('CA-075 — com o aviso pendente, as outras operações; idempotência e corrida (RN-056, itens 4 e 5)', () => {
  // @trace CA-075, ERR-018, RN-056, identifyApplication
  it('CA-075 exemplo 1: identifyApplication com o aviso ERR-047 pendente → ERR-018, nada é gravado', async () => {
    const { id, f } = await emErr047('habitos');
    esperarErro(await identificar(dig, id, demografia.versaoId, emSequencia(f)), 'ERR-018');
    expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-047' });
  });

  // @trace CA-075, ERR-018, RN-056, addApplicationPages
  it('CA-075 exemplo 2: addApplicationPages com o aviso ERR-047 pendente → ERR-018, nada é gravado', async () => {
    const { id } = await emErr047('habitos');
    const antes = await h.inspect.folhas(id);
    esperarErro(await acrescentar(dig, id, await folhasAntigas(1, 'nova'), {}), 'ERR-018');
    expect(await h.inspect.folhas(id)).toEqual(antes);
  });

  // @trace CA-075, RN-056, discardApplication, FORMULARIO_DIVERGENTE_CANCELOU, DEC-242
  it('CA-075 exemplo 3: discardApplication no envio inicial vale como Cancelar → descartada, descarte_aplicacao e auditoria CANCELOU', async () => {
    const { id } = await emErr047('habitos');
    const r = await dig.post(`/applications/${id}/discard`, comMotivo('Formulário errado'));
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo.estado).toBe('descartada');
    const lista = (await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id);
    expect(lista).toHaveLength(1);
    expect(lista[0].motivo).toBe('descarte_aplicacao');
    expect(acao(await eventosDe(id), 'FORMULARIO_DIVERGENTE_CANCELOU')).toHaveLength(1);
    // O motivo só é gravado quando a aplicação vai a descartada (DEC-242 (7)).
    expect((await h.inspect.aplicacao(id)).motivo_descarte).toBe('Formulário errado');
  });

  // @trace CA-075, RN-056, discardApplication, descarte_pagina, Q-142, DEC-242
  it('CA-075 exemplo 4: discardApplication depois de addApplicationPages remove só as folhas do pedido, como o Cancelar, sem gravar o motivo', async () => {
    const { id, fA } = await appParcial();
    const r = await dig.post(`/applications/${id}/discard`, comMotivo('Não é deste formulário'));
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
    const folhas = await h.inspect.folhas(id);
    expect(folhas).toHaveLength(1);
    expect(folhas[0].imagem_id).toBe(fA);
    const lista = (await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id);
    expect(lista).toHaveLength(1);
    expect(lista[0].motivo).toBe('descarte_pagina');
    // No Cancelar parcial o motivo não é gravado (Q-142, DEC-242 (7)).
    expect((await h.inspect.aplicacao(id)).motivo_descarte).toBeNull();
    expect(acao(await eventosDe(id), 'FORMULARIO_DIVERGENTE_CANCELOU')).toHaveLength(1);
  });

  // @trace CA-075, ERR-018, RN-056, resolveFormMismatch
  it('CA-075 exemplo 5: resolveFormMismatch fora de identificacao_pendente com ERR-047 → ERR-018', async () => {
    // Aplicação em ERR-004 (sem versão), sem o aviso ERR-047.
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(2, 'err004'), { formularioId: demografia.formId });
    expect(r.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
    esperarErro(await resolver(dig, r.corpo.aplicacao_id, 'prosseguir'), 'ERR-018');
    // Aplicação em_leitura, sem aviso.
    const { id } = await emErr047('faltaIdade');
    await resolver(dig, id, 'prosseguir');
    esperarErro(await resolver(dig, id, 'cancelar'), 'ERR-018');
  });

  // @trace CA-075, ENT-029, idempotencia, resolveFormMismatch
  it('CA-075 exemplo 6: repetir com a mesma Idempotency-Key depois do sucesso devolve o mesmo status, com o estado atual, sem gravar de novo', async () => {
    const { id } = await emErr047('faltaIdade');
    const chave = chaveIdempotencia();
    const r1 = await resolver(dig, id, 'prosseguir', chave);
    expect(r1.status, r1.texto).toBe(200);
    const r2 = await resolver(dig, id, 'prosseguir', chave);
    expect(r2.status).toBe(r1.status);
    expect(r2.corpo.estado).toBe((await consultar(dig, id)).corpo.estado);
    expect(acao(await eventosDe(id), 'FORMULARIO_DIVERGENTE_PROSSEGUIU')).toHaveLength(1);
  });

  // @trace CA-075, ERR-018, corrida, gravação condicional
  it('CA-075 exemplo 7: prosseguir e cancelar ao mesmo tempo, com chaves diferentes → um é gravado e o outro recebe 409 ERR-018', async () => {
    const { id } = await emErr047('habitos');
    const [r1, r2] = await Promise.all([resolver(dig, id, 'prosseguir', chaveIdempotencia()), resolver(dig, id, 'cancelar', chaveIdempotencia())]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    esperarErro(r1.status === 409 ? r1 : r2, 'ERR-018');
    const eventos = await eventosDe(id);
    expect(acao(eventos, 'FORMULARIO_DIVERGENTE_PROSSEGUIU').length + acao(eventos, 'FORMULARIO_DIVERGENTE_CANCELOU').length).toBe(1);
  });

  // @trace CA-075, ERR-001, contrato, resolveFormMismatch
  it('CA-075 exemplo 8: acao ausente ou fora de prosseguir e cancelar → ERR-001, nada é gravado', async () => {
    const { id } = await emErr047('habitos');
    const semAcao = await dig.post(`/applications/${id}/form-mismatch`, { corpo: {}, headers: { 'idempotency-key': chaveIdempotencia() } });
    esperarErro(semAcao, 'ERR-001');
    const fora = await dig.post(`/applications/${id}/form-mismatch`, { corpo: { acao: 'outra' }, headers: { 'idempotency-key': chaveIdempotencia() } });
    esperarErro(fora, 'ERR-001');
    expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-047' });
  });

  // @trace CA-075, ERR-018, corrida, discardApplication, gravação condicional
  it('CA-075 exemplo 9: prosseguir e discardApplication ao mesmo tempo → um é gravado e o outro recebe 409 ERR-018', async () => {
    const { id } = await emErr047('habitos');
    const [r1, r2] = await Promise.all([resolver(dig, id, 'prosseguir', chaveIdempotencia()), dig.post(`/applications/${id}/discard`, comMotivo('Formulário errado'))]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    esperarErro(r1.status === 409 ? r1 : r2, 'ERR-018');
    const eventos = await eventosDe(id);
    expect(acao(eventos, 'FORMULARIO_DIVERGENTE_PROSSEGUIU').length + acao(eventos, 'FORMULARIO_DIVERGENTE_CANCELOU').length).toBe(1);
  });
});
