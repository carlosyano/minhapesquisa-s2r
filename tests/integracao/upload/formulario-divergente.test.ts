// Conferência do arquivo com o formulário escolhido (RF-017, RN-056, CA-071 e CA-074, CHG-021,
// DEC-238, DEC-240, DEC-241, DEC-242). Sem QR legível, se faltar alguma pergunta da versão escolhida
// nas folhas, a aplicação fica em identificacao_pendente com o aviso ERR-047 e nada é lido; com QR
// legível, sem versão, com página informada ou número de folhas diferente, a regra não vale.
// Identificação e leitura simuladas do harness; folhas de papel antigo sintéticas, sem QR.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { comQr, jpeg, semQr } from '../../support/arquivos.js';
import { esperarErro } from '../../support/catalogo.js';
import { chaveIdempotencia, type Cliente } from '../../support/cliente.js';
import { entrar, MINUTO, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import { arquivo, formularioPublicado, projetoCriado, type FormularioPublicado } from '../../support/formularios.js';
import {
  codigoDoFormulario,
  codigoDoProjeto,
  demografiaPublicada,
  habitosPublicado,
  NAO_CONSTA,
  qr,
} from '../../support/formulario-divergente.js';
import { criarHarness, type Harness, type RoteiroLeitura } from '../../support/harness.js';
import { confirmarPendentes, concluir, consultar, CPF, leiturasCompletas, prepararCotacao } from '../../support/leitura.js';
import {
  conteudoDuasPaginas,
  emSequencia,
  enviarAntigo,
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
let habitos: VersaoAntiga;
let oficial: FormularioPublicado;
let projetoCod: string;
let demografiaCod: string;
let habitosCod: string;

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  A = await tenantComUsuaria(h, 'Tenant Divergência');
  admin = await entrar(h, A.usuaria);
  projeto = await projetoCriado(admin, 'Saúde Idoso');
  demografia = await demografiaPublicada(admin, projeto);
  habitos = await habitosPublicado(admin, projeto);
  oficial = await formularioPublicado(admin, projeto, 'Saúde Oficial', conteudoDuasPaginas());
  projetoCod = codigoDoProjeto(oficial.paginas[0].qr!.conteudo);
  demografiaCod = await codigoDoFormulario(admin, projeto, demografia.formId);
  habitosCod = await codigoDoFormulario(admin, projeto, habitos.formId);
  await h.seed.parametro({ tenantId: A.tenantId, chave: 'limite_confianca_localizacao', valor: '0.50' });
  dig = await entrar(h, A.usuaria);
});
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

/** Leitura legível das perguntas de "Demografia" que não são `nao_consta`. */
function leiturasDemografia(extra: RoteiroLeitura = {}): RoteiroLeitura {
  const alta = (valor: string) => ({ valor, confianca: 0.97 });
  return { NOME: alta('Maria Souza'), IDADE: alta('70'), ESCOLARIDADE: alta('fundamental'), ...extra };
}

/** Envio de `n` folhas sem QR escolhendo "Demografia" e a versão 01; devolve a aplicação e as folhas. */
async function envio(n: number): Promise<{ id: string; f: string[] }> {
  const r = await enviarAntigo(dig, projeto, await folhasAntigas(n, 'demografia'), { versaoId: demografia.versaoId, formularioId: demografia.formId });
  expect(r.status, r.texto).toBe(202);
  expect(r.corpo.estado).toBe('em_leitura');
  return { id: r.corpo.aplicacao_id, f: imagens(r) };
}

async function eventosDe(id: string) {
  return (await h.inspect.auditoria(A.tenantId)).filter((e) => e.registro_id === id);
}

async function detectados(id: string) {
  return (await eventosDe(id)).filter((e) => e.acao === 'FORMULARIO_DIVERGENTE_DETECTADO');
}

/** A aplicação ficou em identificacao_pendente com o aviso ERR-047 e nada foi lido. */
async function pendenteErr047(id: string): Promise<void> {
  const app = (await consultar(dig, id)).corpo;
  expect(app).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-047' });
  expect(await h.motor.chamadas(id)).toHaveLength(0);
  expect(await h.inspect.leiturasSolicitadas(id)).toBe(0);
}

describe('CA-071 — arquivo de outro formulário sem QR: aviso antes de qualquer leitura (RN-056)', () => {
  // @trace CA-071, RN-056, DEC-241, DEC-240
  it('CA-071 exemplo 1: conjunto completo de perguntas → segue à leitura sem aviso; 2 chamadas; as nao_consta não contam', async () => {
    const { id, f } = await envio(2);
    await localizarELer(
      h,
      id,
      { [f[0]]: { pagina: 1, confianca: 0.95, perguntas: ['NOME', 'IDADE'] }, [f[1]]: { pagina: 2, confianca: 0.95, perguntas: ['ESCOLARIDADE'] } },
      leiturasDemografia(),
    );
    const app = (await consultar(dig, id)).corpo;
    expect(app.estado).not.toBe('identificacao_pendente');
    expect(app.aviso ?? null).toBeNull();
    expect(await h.identificador.chamadas(id)).toHaveLength(2);
    expect(await detectados(id)).toHaveLength(0);
    // As nao_consta não vão à identificação nem contam na conferência (DEC-179, RN-056 item 2).
    for (const c of await h.identificador.chamadas(id)) {
      for (const nc of NAO_CONSTA) expect(Object.values(c.perguntas).flat(), nc).not.toContain(nc);
    }
    // As perguntas reconhecidas ficam gravadas por folha (ENT-025, DEC-241).
    const folhas = await h.inspect.folhas(id);
    expect(folhas[0].perguntas_reconhecidas).toEqual(['NOME', 'IDADE']);
    expect(folhas[1].perguntas_reconhecidas).toEqual(['ESCOLARIDADE']);
  });

  // @trace CA-071, RN-056, ERR-047, DEC-240, RN-028
  it('CA-071 exemplo 2: folhas de Hábitos sem página reconhecida → ERR-047 (não ERR-004); nada é lido; 2 chamadas; auditoria só com os ids', async () => {
    const { id, f } = await envio(2);
    await localizarELer(h, id, { [f[0]]: { pagina: null, confianca: 0.2, perguntas: ['NOME'] }, [f[1]]: { pagina: null, confianca: 0.2, perguntas: [] } });
    await pendenteErr047(id);
    expect(await h.identificador.chamadas(id)).toHaveLength(2);

    const ev = await detectados(id);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ usuario_id: null, registro_id: id });
    expect(ev[0].detalhes).toEqual({ formulario_id: demografia.formId, versao_id: demografia.versaoId });

    // Contrato: no envio inicial o Cancelar descarta a aplicação inteira (TL-005).
    const app = (await consultar(dig, id)).corpo;
    expect(app.cancelar_remove).toBe('aplicacao');
    expect(app.folhas_pedido_pendente ?? null).toBeNull();
    expect(app.diferenca_confirmada).toBe(false);
  });

  // @trace CA-071, RN-056, ERR-047, DEC-240
  it('CA-071 exemplo 3: falta IDADE, mesmo com páginas reconhecidas → ERR-047 antes do ERR-004; nada é lido', async () => {
    const { id, f } = await envio(2);
    await localizarELer(h, id, { [f[0]]: { pagina: 1, confianca: 0.95, perguntas: ['NOME'] }, [f[1]]: { pagina: 2, confianca: 0.95, perguntas: ['ESCOLARIDADE'] } });
    await pendenteErr047(id);
    expect(await h.identificador.chamadas(id)).toHaveLength(2);
    expect(await detectados(id)).toHaveLength(1);
    // O ERR-047 vem antes da conferência de páginas: o número da página ainda não foi gravado.
    const folhas = await h.inspect.folhas(id);
    expect(folhas.map((x) => x.numero_pagina)).toEqual([null, null]);
    expect(folhas[0].perguntas_reconhecidas).toEqual(['NOME']);
    expect(folhas[1].perguntas_reconhecidas).toEqual(['ESCOLARIDADE']);
  });

  // @trace CA-071, RN-056, DEC-169, ERR-004
  it('CA-071 exemplo 4: sem versão na aplicação a regra não vale → identificacao_pendente com ERR-004, sem identificação', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(2, 'sem-versao'), { formularioId: demografia.formId });
    expect(r.status, r.texto).toBe(202);
    expect(r.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
    const id: string = r.corpo.aplicacao_id;
    await h.worker.processar();
    const app = (await consultar(dig, id)).corpo;
    expect(app.aviso).toBe('ERR-004');
    expect(app.diferenca_confirmada).toBe(false);
    expect(await h.identificador.chamadas(id)).toHaveLength(0);
    expect(await detectados(id)).toHaveLength(0);
  });

  // @trace CA-071, DEC-241, DEC-129, ERR-041
  it('CA-071 exemplo 5: código fora da lista enviada (FUMO) → falha da chamada, 3 tentativas e erro_leitura (ERR-041), sem ERR-047', async () => {
    const { id, f } = await envio(2);
    await localizarELer(h, id, { [f[0]]: { pagina: 1, confianca: 0.95, perguntas: ['NOME', 'FUMO'] }, [f[1]]: { pagina: 2, confianca: 0.95, perguntas: ['ESCOLARIDADE'] } });
    const app = (await consultar(dig, id)).corpo;
    expect(app).toMatchObject({ estado: 'erro_leitura', aviso: 'ERR-041' });
    const daFolha1 = (await h.identificador.chamadas(id)).filter((c) => c.imagem_id === f[0]);
    expect(daFolha1).toHaveLength(3);
    expect(daFolha1.every((c) => c.resultado === 'malformada')).toBe(true);
    expect(await h.motor.chamadas(id)).toHaveLength(0);
    expect(await detectados(id)).toHaveLength(0);
  });
});

describe('CA-074 — onde a regra não vale (RN-056, item 1)', () => {
  // @trace CA-074, ERR-045, DEC-215, DEC-222, RN-056
  it('CA-074 exemplo 1: QR legível de Hábitos com Demografia escolhida → ERR-045, nada é gravado, sem Prosseguir ou Cancelar; sem QR o mesmo arquivo daria ERR-047', async () => {
    const folha = arquivo('habitos-qr.jpg', 'image/jpeg', await comQr(oficial.paginas[0], qr(projetoCod, habitosCod, 1, 2)));
    const antes = await h.inspect.contagemUpload(A.tenantId);
    const r = await enviarAntigo(dig, projeto, [folha], { versaoId: demografia.versaoId, formularioId: demografia.formId });
    esperarErro(r, 'ERR-045');
    expect(await h.inspect.contagemUpload(A.tenantId)).toEqual(antes);
    // Contraste: sem QR legível, folhas de outro formulário recebem o aviso ERR-047 (RN-056), com a
    // escolha Prosseguir ou Cancelar, e não a recusa ERR-045 do QR.
    const { id, f } = await envio(2);
    await localizarELer(h, id, { [f[0]]: { pagina: null, confianca: 0.2, perguntas: ['NOME'] }, [f[1]]: { pagina: null, confianca: 0.2, perguntas: [] } });
    const app = (await consultar(dig, id)).corpo;
    expect(app).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-047' });
    expect(app.cancelar_remove).toBe('aplicacao');
  });

  // @trace CA-074, RN-056, RN-052, DEC-180
  it('CA-074 exemplo 2: Saúde Oficial com QR legível na folha 1 e folha 2 sem QR de lista incompleta → a regra não vale; segue sem ERR-047', async () => {
    const r = await enviarAntigo(
      dig,
      projeto,
      [arquivo('of1.jpg', 'image/jpeg', await jpeg(oficial.paginas[0])), arquivo('of2.jpg', 'image/jpeg', await semQr(oficial.paginas[1]))],
      { versaoId: oficial.versaoId, formularioId: oficial.formId },
    );
    expect(r.status, r.texto).toBe(202);
    expect(r.corpo.estado).toBe('em_leitura');
    const id: string = r.corpo.aplicacao_id;
    const f = imagens(r);
    h.identificador.programar(id, { [f[1]]: { pagina: 2, confianca: 0.9, perguntas: [] } });
    await h.worker.processar();
    const app = (await consultar(dig, id)).corpo;
    expect(app.estado).not.toBe('identificacao_pendente');
    expect(app.aviso ?? null).not.toBe('ERR-047');
    expect(app.versao_id).toBe(oficial.versaoId);
    expect(app.diferenca_confirmada).toBe(false);
    expect(await detectados(id)).toHaveLength(0);
  });

  // @trace CA-074, ERR-039, RN-056, DEC-218
  it('CA-074 exemplo 3: QR legível de versão inexistente de Demografia → ERR-039, sem ERR-047', async () => {
    const folha = arquivo('versao-inexistente.jpg', 'image/jpeg', await comQr(oficial.paginas[0], qr(projetoCod, demografiaCod, 1, 2, '09')));
    const r = await enviarAntigo(dig, projeto, [folha], { versaoId: demografia.versaoId, formularioId: demografia.formId });
    expect(r.status, r.texto).toBe(202);
    expect(r.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-039' });
    const id: string = r.corpo.aplicacao_id;
    await h.worker.processar();
    const app = (await consultar(dig, id)).corpo;
    expect(app.aviso).toBe('ERR-039');
    expect(app.diferenca_confirmada).toBe(false);
    expect(await detectados(id)).toHaveLength(0);
  });

  // @trace CA-074, DEC-183, RN-056, CA-044
  it('CA-074 exemplo 4: página 1 assinada sem QR legível (attachSignaturePage) → confirmação da usuária, sem ERR-047 nem identificação', async () => {
    const id = await semAssinaturaOficial();
    const loc = (await h.identificador.chamadas(id)).length;
    const lei = (await h.motor.chamadas(id)).length;
    const r = await dig.enviarFormulario(
      `/applications/${id}/signature`,
      [['arquivo', arquivo('assinada.jpg', 'image/jpeg', await semQr(oficial.paginas[0]))], ['assinatura', 'presente']],
      { 'idempotency-key': chaveIdempotencia() },
    );
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo).toMatchObject({ estado: 'concluida', assinatura: 'presente' });
    await h.worker.processar();
    expect(await h.identificador.chamadas(id)).toHaveLength(loc);
    expect(await h.motor.chamadas(id)).toHaveLength(lei);
    expect((await consultar(dig, id)).corpo.diferenca_confirmada).toBe(false);
    expect(await detectados(id)).toHaveLength(0);
  });

  // @trace CA-074, RN-056, DEC-240, identifyApplication
  it('CA-074 exemplo 5: aplicação em ERR-004, identifyApplication com páginas informadas e folhas de outro formulário → sem ERR-047', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(2, 'err004'), { formularioId: demografia.formId });
    expect(r.status, r.texto).toBe(202);
    expect(r.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
    const id: string = r.corpo.aplicacao_id;
    const f = imagens(r);
    h.identificador.programar(id, { [f[0]]: { pagina: 1, perguntas: ['NOME', 'FUMO'] }, [f[1]]: { pagina: 2, perguntas: ['EXERCICIO'] } });
    const ok = await identificar(dig, id, demografia.versaoId, emSequencia(f));
    expect(ok.status, ok.texto).toBe(200);
    expect(ok.corpo.estado).toBe('em_leitura');
    await h.worker.processar();
    const app = (await consultar(dig, id)).corpo;
    expect(app.aviso ?? null).not.toBe('ERR-047');
    expect(app.diferenca_confirmada).toBe(false);
    expect(await h.identificador.chamadas(id)).toHaveLength(0);
    expect(await detectados(id)).toHaveLength(0);
  });

  // @trace CA-074, RN-056, FL-001, Q-140, DEC-242
  it('CA-074 exemplo 6: 3 folhas sem QR para uma versão de 2 páginas → ERR-004 pelo número de páginas, sem identificação e sem ERR-047', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(3, 'tres-folhas'), { versaoId: demografia.versaoId, formularioId: demografia.formId });
    expect(r.status, r.texto).toBe(202);
    expect(r.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
    const id: string = r.corpo.aplicacao_id;
    await h.worker.processar();
    const app = (await consultar(dig, id)).corpo;
    expect(app.aviso).toBe('ERR-004');
    expect(app.diferenca_confirmada).toBe(false);
    expect(await h.identificador.chamadas(id)).toHaveLength(0);
    expect(await h.motor.chamadas(id)).toHaveLength(0);
    expect(await detectados(id)).toHaveLength(0);
  });
});

/** Aplicação de "Saúde Oficial" em sem_assinatura, lida e revisada (CA-044, DEC-183). */
async function semAssinaturaOficial(): Promise<string> {
  const r = await enviarAntigo(
    dig,
    projeto,
    [arquivo('of1.jpg', 'image/jpeg', await jpeg(oficial.paginas[0])), arquivo('of2.jpg', 'image/jpeg', await jpeg(oficial.paginas[1]))],
    { versaoId: oficial.versaoId, formularioId: oficial.formId },
  );
  expect(r.status, r.texto).toBe(202);
  const id: string = r.corpo.aplicacao_id;
  await localizarELer(h, id, {}, leiturasCompletas({ CPF: { valor: CPF.joana, confianca: 0.97 } }));
  await confirmarPendentes(dig, id);
  const c = await concluir(dig, id, { assinatura: 'ausente' });
  expect(c.corpo.estado).toBe('sem_assinatura');
  return id;
}
