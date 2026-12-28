// Envio sem QR: a folha N do envio vale como a página N da versão escolhida e o número de folhas é
// conferido antes de qualquer gravação ou chamada à IA (tarefa #82 do Spec2Run, parte 1 de 3; feita fora do
// robô). A regra vale só quando nenhuma folha tem QR legível e a versão escolhida é válida. A identificação
// continua conferindo cada folha; a divergência ou a folha não reconhecida descarta a aplicação inteira com
// ERR-049 (tarefa #101 do Spec2Run, parte 2 de 3).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chaveIdempotencia, type Cliente } from '../../support/cliente.js';
import { entrar, MINUTO, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import { projetoCriado } from '../../support/formularios.js';
import { criarHarness, type Harness } from '../../support/harness.js';
import { consultar, prepararCotacao } from '../../support/leitura.js';
import { conteudoCondicoes, enviarAntigo, folhasAntigas, imagens, leiturasAntigas, localizarELer, papelAntigoPublicado, type VersaoAntiga } from '../../support/papel-antigo.js';

/** Texto esperado da recusa: só as duas contagens. */
function textoContagemDeFolhas(folhas: number, paginas: number): string {
  const enviadas = folhas === 1 ? 'Foi enviada 1 folha' : `Foram enviadas ${folhas} folhas`;
  const daVersao = paginas === 1 ? '1 página' : `${paginas} páginas`;
  return `${enviadas}, mas a versão escolhida tem ${daVersao}. Envie uma folha por página, na ordem.`;
}

let h: Harness;
let A: TenantPronto;
let dig: Cliente;
let projeto: string;
let condicoes: VersaoAntiga;

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  A = await tenantComUsuaria(h, 'Tenant Ordem das Folhas');
  const admin = await entrar(h, A.usuaria);
  projeto = await projetoCriado(admin, 'Saúde Idoso');
  condicoes = await papelAntigoPublicado(admin, projeto, 'Condições de Saúde', conteudoCondicoes());
  dig = await entrar(h, A.usuaria);
});
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

describe('envio sem QR com a versão escolhida', () => {
  it('NCA-001: 2 folhas para a versão de 2 páginas → em_leitura; a folha 1 vale como página 1 e a 2 como página 2, sem a usuária informar nada', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(2), { versaoId: condicoes.versaoId });
    expect(r.status, r.texto).toBe(202);
    expect(r.corpo.estado).toBe('em_leitura');
    expect((r.corpo.paginas as { numero_pagina: number }[]).map((p) => p.numero_pagina)).toEqual([1, 2]);
  });

  it('NCA-001 e NRF-003: a IA só confirma; confirmada a ordem, as duas folhas são lidas', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(2), { versaoId: condicoes.versaoId });
    const id: string = r.corpo.aplicacao_id;
    const f = imagens(r);
    await localizarELer(h, id, { [f[0]]: { pagina: 1 }, [f[1]]: { pagina: 2 } }, leiturasAntigas());
    expect((await consultar(dig, id)).corpo.estado).toBe('em_revisao');
    expect((await h.inspect.folhas(id)).map((x) => x.numero_pagina)).toEqual([1, 2]);
  });

  it('CA-103: a IA indica outra página para a folha 1 → descartada com ERR-049, nada é lido', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(2), { versaoId: condicoes.versaoId });
    const id: string = r.corpo.aplicacao_id;
    const f = imagens(r);
    await localizarELer(h, id, { [f[0]]: { pagina: 2 }, [f[1]]: { pagina: 1 } });
    expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'descartada', aviso: 'ERR-049' });
    expect(await h.motor.chamadas(id)).toHaveLength(0);
  });

  it('CA-103: a IA não reconhece a folha (página nula, página com perguntas) → descartada com ERR-049', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(2), { versaoId: condicoes.versaoId });
    const id: string = r.corpo.aplicacao_id;
    const f = imagens(r);
    await localizarELer(h, id, { [f[0]]: { pagina: 1 }, [f[1]]: { pagina: null } });
    expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'descartada', aviso: 'ERR-049' });
  });

  it('NCA-003: 3 folhas para a versão de 2 páginas → recusa com ERR-004 e as duas contagens; nada é criado nem gravado', async () => {
    const antes = await h.inspect.contagemUpload(A.tenantId);
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(3), { versaoId: condicoes.versaoId });
    expect(r.status, r.texto).toBe(400);
    expect(r.corpo).toMatchObject({ errorCode: 'ERR-004', status: 400, detail: textoContagemDeFolhas(3, 2) });
    expect(await h.inspect.contagemUpload(A.tenantId)).toEqual(antes);
  });

  it('NCA-004: 1 folha para a versão de 2 páginas → recusa com ERR-004 e as duas contagens; nada é criado', async () => {
    const antes = await h.inspect.contagemUpload(A.tenantId);
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(1), { versaoId: condicoes.versaoId });
    expect(r.status, r.texto).toBe(400);
    expect(r.corpo).toMatchObject({ errorCode: 'ERR-004', detail: textoContagemDeFolhas(1, 2) });
    expect(await h.inspect.contagemUpload(A.tenantId)).toEqual(antes);
  });

  it('NCA-006: a mesma chave de idempotência repetida recusa de novo, porque o erro não fica gravado', async () => {
    const chave = chaveIdempotencia();
    const arquivos = await folhasAntigas(3);
    const a = await enviarAntigo(dig, projeto, arquivos, { versaoId: condicoes.versaoId, chave });
    const b = await enviarAntigo(dig, projeto, arquivos, { versaoId: condicoes.versaoId, chave });
    expect([a.status, b.status]).toEqual([400, 400]);
    expect(b.corpo.detail).toBe(textoContagemDeFolhas(3, 2));
  });

  it('NRF-004: a recusa e o log não trazem nome de arquivo nem conteúdo', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(3, 'segredo-maria'), { versaoId: condicoes.versaoId });
    expect(r.status).toBe(400);
    expect(r.texto).not.toContain('segredo-maria');
    expect(await h.inspect.logs()).not.toContain('segredo-maria');
  });

  it('NRN-002: sem versão escolhida e sem QR, a regra nova não vale → identificacao_pendente com ERR-004 (como antes)', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(3));
    expect(r.status, r.texto).toBe(202);
    expect(r.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
    expect((r.corpo.paginas as { numero_pagina: number | null }[]).map((p) => p.numero_pagina)).toEqual([null, null, null]);
  });
});
