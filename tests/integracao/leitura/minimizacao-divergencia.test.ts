// Minimização e proteção do dado de saúde na conferência do formulário (RNF-015, CA-076, CHG-022,
// RN-028, RN-045, RN-056, DEC-077, DEC-241, DEC-242). A identificação recebe a página inteira e, por
// pergunta da versão, o código e o enunciado, sem projeto, tenant nem respondente; devolve por folha só
// códigos da lista enviada, nunca valores, regiões, nome, CPF ou dado de saúde; a auditoria
// FORMULARIO_DIVERGENTE_* grava só formulario_id e versao_id; o Cancelar apaga imagens e valores lidos.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { entrar, MINUTO, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import { arquivo, projetoCriado } from '../../support/formularios.js';
import { conteudoDemografia, demografiaPublicada, NAO_CONSTA, resolver } from '../../support/formulario-divergente.js';
import { criarHarness, type Harness, type RoteiroIdentificacao } from '../../support/harness.js';
import { consultar, prepararCotacao, semIdentificadores } from '../../support/leitura.js';
import { acrescentar, enviarAntigo, folhaAntiga, folhasAntigas, imagens, localizarELer, type VersaoAntiga } from '../../support/papel-antigo.js';
import type { Cliente } from '../../support/cliente.js';

const LARGURA = 1240;
const ALTURA = 1754;

let h: Harness;
let A: TenantPronto;
let admin: Cliente;
let dig: Cliente;
let projeto: string;
let demografia: VersaoAntiga;

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  A = await tenantComUsuaria(h, 'Tenant Minimização');
  admin = await entrar(h, A.usuaria);
  projeto = await projetoCriado(admin, 'Saúde Idoso');
  demografia = await demografiaPublicada(admin, projeto);
  await h.seed.parametro({ tenantId: A.tenantId, chave: 'limite_confianca_localizacao', valor: '0.50' });
  dig = await entrar(h, A.usuaria);
});
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

async function eventosDe(id: string) {
  return (await h.inspect.auditoria(A.tenantId)).filter((e) => e.registro_id === id);
}

/** Envio de 2 folhas sem QR escolhendo Demografia; programa a identificação e roda o worker. */
async function envio(roteiro: (f: string[]) => RoteiroIdentificacao): Promise<{ id: string; f: string[] }> {
  const r = await enviarAntigo(dig, projeto, await folhasAntigas(2, 'minimizacao'), { versaoId: demografia.versaoId, formularioId: demografia.formId });
  expect(r.status, r.texto).toBe(202);
  const id: string = r.corpo.aplicacao_id;
  const f = imagens(r);
  await localizarELer(h, id, roteiro(f));
  return { id, f };
}

const completa = (f: string[]): RoteiroIdentificacao => ({ [f[0]]: { pagina: 1, confianca: 0.95, perguntas: ['NOME', 'IDADE'] }, [f[1]]: { pagina: 2, confianca: 0.95, perguntas: ['ESCOLARIDADE'] } });
const habitos = (f: string[]): RoteiroIdentificacao => ({ [f[0]]: { pagina: null, confianca: 0.2, perguntas: ['NOME'] }, [f[1]]: { pagina: null, confianca: 0.2, perguntas: [] } });
const faltaIdade = (f: string[]): RoteiroIdentificacao => ({ [f[0]]: { pagina: 1, confianca: 0.95, perguntas: ['NOME'] }, [f[1]]: { pagina: 2, confianca: 0.95, perguntas: ['ESCOLARIDADE'] } });

describe('CA-076 — minimização e proteção do dado de saúde na conferência (RNF-015)', () => {
  // @trace CA-076, RNF-015, RN-045, DEC-241, RN-028
  it('CA-076 exemplo 1: a entrada da identificação é a página inteira com código e enunciado por pergunta, sem projeto, tenant nem respondente', async () => {
    const { id } = await envio(completa);
    const chamadas = await h.identificador.chamadas(id);
    expect(chamadas.length).toBeGreaterThanOrEqual(2);
    const proibidos = [A.tenantId, projeto, demografia.formId, demografia.versaoId, id, 'Saúde Idoso', 'Demografia', A.usuaria.email, A.usuaria.nome];
    for (const c of chamadas) {
      // A página inteira, sem metadados, no máximo 2000 px no lado maior (DEC-220 (5)).
      expect(c.largura).toBe(LARGURA);
      expect(c.altura).toBe(ALTURA);
      // Por pergunta da versão, o código e o enunciado (DEC-241 (2)).
      for (const p of conteudoDemografia().perguntas.filter((x) => !x.nao_consta)) {
        expect(c.entrada, p.codigo).toContain(p.codigo);
        expect(c.entrada, p.codigo).toContain(p.enunciado as string);
      }
      // As nao_consta não vão à identificação (DEC-179).
      for (const nc of NAO_CONSTA) expect(c.entrada, nc).not.toContain(nc);
      // Sem nome de projeto, tenant nem respondente (RN-045).
      for (const proibido of proibidos) expect(c.entrada, proibido).not.toContain(proibido);
    }
  });

  // @trace CA-076, RNF-015, DEC-241, RN-028, RN-056
  it('CA-076 exemplo 2: a saída da identificação traz só códigos da lista enviada, nunca valores, regiões, nome, CPF ou dado de saúde', async () => {
    const { id } = await envio(faltaIdade);
    expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-047' });
    // Nada é lido na conferência: nenhuma chamada de leitura.
    expect(await h.motor.chamadas(id)).toHaveLength(0);
    const enviadas = new Set((await h.identificador.chamadas(id)).flatMap((c) => Object.values(c.perguntas).flat()));
    for (const folha of await h.inspect.folhas(id)) {
      for (const codigo of folha.perguntas_reconhecidas ?? []) expect(enviadas.has(codigo), codigo).toBe(true);
    }
    // O log não traz valor lido, nome, CPF nem conteúdo (RN-028).
    const logs = semIdentificadores(await h.inspect.logs());
    for (const proibido of ['Maria', '12345678909', 'NOME=', 'valor_ia']) expect(logs).not.toContain(proibido);
  });

  // @trace CA-076, RNF-015, RN-028, FORMULARIO_DIVERGENTE_DETECTADO, FORMULARIO_DIVERGENTE_PROSSEGUIU, FORMULARIO_DIVERGENTE_CANCELOU
  it('CA-076 exemplo 3: a auditoria DETECTADO, PROSSEGUIU e CANCELOU grava só formulario_id e versao_id, sem dado pessoal', async () => {
    const detect = await envio(habitos);
    const pros = await envio(faltaIdade);
    const canc = await envio(habitos);
    await resolver(dig, pros.id, 'prosseguir');
    await resolver(dig, canc.id, 'cancelar');

    const eventos = [
      ...(await eventosDe(detect.id)).filter((e) => e.acao === 'FORMULARIO_DIVERGENTE_DETECTADO'),
      ...(await eventosDe(pros.id)).filter((e) => e.acao === 'FORMULARIO_DIVERGENTE_PROSSEGUIU'),
      ...(await eventosDe(canc.id)).filter((e) => e.acao === 'FORMULARIO_DIVERGENTE_CANCELOU'),
    ];
    expect(eventos).toHaveLength(3);
    for (const e of eventos) {
      expect(Object.keys(e.detalhes as object).sort()).toEqual(['formulario_id', 'versao_id']);
      expect(e.detalhes).toMatchObject({ formulario_id: demografia.formId });
    }
    // Ator de sistema na detecção; a usuária nas escolhas.
    expect((await eventosDe(detect.id)).find((e) => e.acao === 'FORMULARIO_DIVERGENTE_DETECTADO')!.usuario_id).toBeNull();
    expect((await eventosDe(pros.id)).find((e) => e.acao === 'FORMULARIO_DIVERGENTE_PROSSEGUIU')!.usuario_id).toBe(A.usuaria.usuarioId);

    const serializado = semIdentificadores(JSON.stringify(eventos));
    for (const proibido of ['Maria', '12345678909', 'NOME', 'IDADE', 'ESCOLARIDADE', 'conteudo']) expect(serializado).not.toContain(proibido);
    const logs = semIdentificadores(await h.inspect.logs());
    for (const proibido of ['Maria', '12345678909']) expect(logs).not.toContain(proibido);
  });

  // @trace CA-076, RNF-015, DEC-077, RN-056, Cancelar
  it('CA-076 exemplo 4: no Cancelar do envio inicial as imagens e os valores lidos são apagados do armazenamento', async () => {
    const { id } = await envio(habitos);
    const paginas = (await consultar(dig, id)).corpo.paginas as { imagem_id: string }[];
    const antes = await h.inspect.contagemUpload(A.tenantId);
    const r = await resolver(dig, id, 'cancelar');
    expect(r.status, r.texto).toBe(200);
    expect(r.corpo.estado).toBe('descartada');
    expect((await h.inspect.contagemUpload(A.tenantId)).objetos).toBe(antes.objetos - paginas.length);
    const g = await h.inspect.aplicacao(id);
    for (const i of g.itens) expect(i).toMatchObject({ valor_ia: null, valor_final: null });
  });

  // @trace CA-076, RNF-015, DEC-077, RN-056, descarte_pagina, Cancelar parcial
  it('CA-076 exemplo 5: no Cancelar parcial o objeto da imagem da folha removida é apagado e o da folha que fica continua', async () => {
    const folhaA = arquivo('a.jpg', 'image/jpeg', await folhaAntiga('A'));
    const rA = await enviarAntigo(dig, projeto, [folhaA], { formularioId: demografia.formId });
    expect(rA.corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
    const id: string = rA.corpo.aplicacao_id;
    const fA = imagens(rA)[0];
    const add = await acrescentar(dig, id, [arquivo('b.jpg', 'image/jpeg', await folhaAntiga('B'))], { versaoId: demografia.versaoId });
    expect(add.status, add.texto).toBe(200);
    const fB = (await h.inspect.folhas(id)).find((x) => x.imagem_id !== fA)!.imagem_id;
    await localizarELer(h, id, { [fA]: { pagina: 1, confianca: 0.95, perguntas: ['NOME', 'IDADE'] }, [fB]: { pagina: null, confianca: 0.2, perguntas: [] } });
    expect((await consultar(dig, id)).corpo.aviso).toBe('ERR-047');

    const antes = await h.inspect.contagemUpload(A.tenantId);
    const r = await resolver(dig, id, 'cancelar');
    expect(r.status, r.texto).toBe(200);
    expect((await h.inspect.contagemUpload(A.tenantId)).objetos).toBe(antes.objetos - 1);
    // A folha B saiu; a folha A continua, com a imagem ainda acessível.
    expect((await h.inspect.folhas(id)).map((x) => x.imagem_id)).toEqual([fA]);
    const img = await dig.get(`/applications/${id}/pages/${fA}/image`);
    expect(img.status, img.texto).toBe(200);
  });
});
