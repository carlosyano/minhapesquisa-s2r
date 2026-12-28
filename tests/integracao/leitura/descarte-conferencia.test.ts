// Descarte da aplicação pela conferência das folhas (CHG-030, IMP-018, tarefa #101): CA-107 a
// CA-123, ERR-049, ERR-050. No envio sem QR legível em nenhuma folha, com a ordem das folhas valendo
// (RN-061) e sem páginas informadas, a folha que a IA indica como outra página (confiança no limite ou
// acima) ou que a IA não reconhece (página nula, fora do total ou confiança abaixo do limite, inclui
// foto ruim) descarta a aplicação inteira. Fotos de papel antigo sintéticas, sem QR, de 1240 × 1754 px.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { jpeg } from '../../support/arquivos.js';
import { type Cliente } from '../../support/cliente.js';
import { entrar, MINUTO, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import { arquivo, formularioPublicado, projetoCriado, type Conteudo, type FormularioPublicado, type Pergunta } from '../../support/formularios.js';
import { criarHarness, type Harness, type RoteiroLeitura } from '../../support/harness.js';
import { comMotivo, consultar, prepararCotacao } from '../../support/leitura.js';
import { desfalharApagar, falharApagar } from '../../support/limpeza.js';
import {
  conteudoCondicoes,
  conteudoDuasPaginas,
  conteudoMemorias,
  emSequencia,
  enviarAntigo,
  folhasAntigas,
  identificar,
  imagens,
  leiturasAntigas,
  localizarELer,
  papelAntigoPublicado,
  type VersaoAntiga,
} from '../../support/papel-antigo.js';

const NAO_RECONHECIDA = (folha: number) =>
  `Não foi possível reconhecer a folha ${folha}. Envie uma foto melhor da folha, inteira, reta, com boa luz e sem cortes, confira todas as folhas e envie de novo, do início.`;
const DIVERGENCIA = (folha: number, pagina: number) =>
  `A folha ${folha} parece ser a página ${pagina} do formulário. Confira a ordem, confira todas as folhas e envie de novo, do início.`;

/** Versão de 3 páginas: página 1 com NOME e PRESSAO, página 2 com ESTADO_CIVIL, página 3 com 2 perguntas. */
function conteudoTresPaginas(): Conteudo {
  let ordem = 0;
  const q = (p: Omit<Pergunta, 'ordem'>): Pergunta => ({ ...p, ordem: ++ordem }) as Pergunta;
  return {
    perguntas: [
      // Papel antigo: os quatro campos da RN-050 que o original não tem ficam marcados `nao_consta` (DEC-179, DEC-190).
      q({ codigo: 'DATA_NASCIMENTO', tipo: 'data', enunciado: 'Data de nascimento', pagina: 1, campo_respondente: 'data_nascimento', nao_consta: true }),
      q({ codigo: 'CPF', tipo: 'cpf', enunciado: 'CPF', pagina: 1, campo_respondente: 'cpf', nao_consta: true }),
      q({ codigo: 'DATA_APLICACAO', tipo: 'data', enunciado: 'Data da aplicação', pagina: 1, campo_aplicacao: 'data_aplicacao', nao_consta: true }),
      q({ codigo: 'LOCAL_APLICACAO', tipo: 'texto_curto', enunciado: 'Local da aplicação', pagina: 1, campo_aplicacao: 'local_aplicacao', nao_consta: true }),
      q({ codigo: 'NOME', tipo: 'texto_curto', enunciado: 'Nome completo', pagina: 1, campo_respondente: 'nome' }),
      q({ codigo: 'PRESSAO', tipo: 'sim_nao', enunciado: 'Tem pressão alta?', pagina: 1, sensibilidade: 'saude' }),
      q({
        codigo: 'ESTADO_CIVIL',
        tipo: 'escolha_unica',
        enunciado: 'Estado civil',
        pagina: 2,
        opcoes: [
          { codigo: 'casado', rotulo: 'Casado(a)', ordem: 1 },
          { codigo: 'solteiro', rotulo: 'Solteiro(a)', ordem: 2 },
        ],
      }),
      q({ codigo: 'SONO', tipo: 'sim_nao', enunciado: 'Dorme bem?', pagina: 3, sensibilidade: 'saude' }),
      q({ codigo: 'EXERCICIO', tipo: 'sim_nao', enunciado: 'Faz exercícios?', pagina: 3, sensibilidade: 'saude' }),
    ],
    regras_salto: [],
  };
}

const leiturasTres: RoteiroLeitura = {
  NOME: { valor: 'Maria Souza', confianca: 0.97 },
  PRESSAO: { valor: 'sim', confianca: 0.97 },
  ESTADO_CIVIL: { valor: 'casado', confianca: 0.97 },
  SONO: { valor: 'sim', confianca: 0.97 },
  EXERCICIO: { valor: 'sim', confianca: 0.97 },
};

let h: Harness;
let A: TenantPronto;
let dig: Cliente;
let projeto: string;
let tres: VersaoAntiga;
let tresSemPerguntas: VersaoAntiga;
let condicoes: VersaoAntiga;
let condicoesQr: FormularioPublicado;

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  A = await tenantComUsuaria(h, 'Tenant Descarte');
  const admin = await entrar(h, A.usuaria);
  await h.seed.parametro({ tenantId: A.tenantId, chave: 'limite_confianca_localizacao', valor: '0.50' });
  projeto = await projetoCriado(admin, 'Saúde Idoso');
  tres = await papelAntigoPublicado(admin, projeto, 'Condições 3 Páginas', conteudoTresPaginas());
  tresSemPerguntas = await papelAntigoPublicado(admin, projeto, 'Memórias', conteudoMemorias(), 3);
  condicoes = await papelAntigoPublicado(admin, projeto, 'Condições de Saúde', conteudoCondicoes());
  condicoesQr = await formularioPublicado(admin, projeto, 'Condições QR', conteudoDuasPaginas());
  dig = await entrar(h, A.usuaria);
});
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

/** Chave de armazenamento da folha, no formato do `chaveImagem` (tenant/aplicacao/imagem). */
const chavePagina = (id: string, imagemId: string) => `tenant/${A.tenantId}/aplicacao/${id}/${imagemId}.jpg`;

const descartar = (id: string, motivo: string) => dig.post(`/applications/${id}/discard`, comMotivo(motivo));

/** Envia n folhas sem QR com a versão dada e devolve o id e as imagens. */
async function enviar(n: number, versaoId: string, prefixo = 'descarte'): Promise<{ id: string; f: string[] }> {
  const r = await enviarAntigo(dig, projeto, await folhasAntigas(n, prefixo), { versaoId });
  expect(r.status, r.texto).toBe(202);
  expect(r.corpo.estado).toBe('em_leitura');
  return { id: r.corpo.aplicacao_id, f: imagens(r) };
}

describe('descarte pela conferência das folhas (CA-107 a CA-123, ERR-049, ERR-050)', () => {
  it('CA-107 divergência da IA descarta com a mensagem da folha e da página vista (ERR-049)', async () => {
    const { id, f } = await enviar(3, tres.versaoId);
    await localizarELer(h, id, { [f[1]]: { pagina: 3, confianca: 0.9 } });
    const corpo = (await consultar(dig, id)).corpo;
    expect(corpo).toMatchObject({ estado: 'descartada', aviso: 'ERR-049' });
    expect(corpo.mensagem_descarte).toBe(DIVERGENCIA(2, 3));
    expect(await h.motor.chamadas(id)).toHaveLength(0);
  });

  it('CA-108 folha sem página indicada, de página com perguntas, descarta com pedido de foto melhor (ERR-049)', async () => {
    const { id, f } = await enviar(3, tres.versaoId);
    await localizarELer(h, id, { [f[1]]: { pagina: null } });
    const corpo = (await consultar(dig, id)).corpo;
    expect(corpo).toMatchObject({ estado: 'descartada', aviso: 'ERR-049' });
    expect(corpo.mensagem_descarte).toBe(NAO_RECONHECIDA(2));
    expect(await h.motor.chamadas(id)).toHaveLength(0);
  });

  it('CA-109 confiança abaixo do limite descarta com pedido de foto melhor (ERR-049)', async () => {
    const { id, f } = await enviar(3, tres.versaoId);
    await localizarELer(h, id, { [f[1]]: { pagina: 2, confianca: 0.49 } });
    const corpo = (await consultar(dig, id)).corpo;
    expect(corpo).toMatchObject({ estado: 'descartada', aviso: 'ERR-049' });
    expect(corpo.mensagem_descarte).toBe(NAO_RECONHECIDA(2));
    expect(await h.motor.chamadas(id)).toHaveLength(0);
  });

  it('CA-110 página de poucas perguntas reconhecida com confiança igual ao limite não descarta', async () => {
    const { id, f } = await enviar(3, tres.versaoId);
    await localizarELer(h, id, { [f[2]]: { pagina: 3, confianca: 0.5 } }, leiturasTres);
    expect((await consultar(dig, id)).corpo.estado).toBe('em_revisao');
    expect((await h.inspect.folhas(id)).map((x) => x.numero_pagina)).toEqual([1, 2, 3]);
  });

  it('CA-111 página sem perguntas e sem indicação da IA vale pela ordem, sem descarte', async () => {
    const { id, f } = await enviar(3, tresSemPerguntas.versaoId);
    await localizarELer(h, id, { [f[2]]: { pagina: null } }, leiturasAntigas());
    expect((await consultar(dig, id)).corpo.estado).toBe('em_revisao');
    expect((await h.inspect.folhas(id))[2]).toMatchObject({ numero_pagina: 3, regioes: null });
  });

  it('CA-112 a mensagem cita só a primeira folha com erro e pede conferir todas as folhas', async () => {
    const { id, f } = await enviar(3, tres.versaoId);
    await localizarELer(h, id, { [f[1]]: { pagina: 3, confianca: 0.9 }, [f[2]]: { pagina: 2, confianca: 0.9 } });
    const msg = (await consultar(dig, id)).corpo.mensagem_descarte as string;
    expect(msg).toBe(DIVERGENCIA(2, 3));
    expect(msg).toContain('confira todas as folhas');
    expect(msg).not.toContain('folha 3');
  });

  it('CA-113 o descarte apaga imagens e deixa só o registro de data, folha, página vista e motivo', async () => {
    const antes = await h.inspect.contagemUpload(A.tenantId);
    const { id, f } = await enviar(2, condicoes.versaoId, 'ca113');
    await localizarELer(h, id, { [f[0]]: { pagina: 2, confianca: 0.9 } });
    const corpo = (await consultar(dig, id)).corpo;
    expect(corpo).toMatchObject({ estado: 'descartada', aviso: 'ERR-049' });
    expect(corpo.mensagem_descarte).toBe(DIVERGENCIA(1, 2));
    expect(corpo.paginas).toEqual([]); // páginas expurgadas (expurgada_em preenchido)
    expect(await h.inspect.nomesArquivo(id)).toEqual([null, null]); // nome do arquivo nulo
    expect((await h.inspect.contagemUpload(A.tenantId)).objetos).toBe(antes.objetos); // imagens apagadas
    const gravada = await h.inspect.aplicacao(id);
    expect(gravada.itens.every((i) => i.valor_ia === null && i.valor_final === null)).toBe(true); // itens sem valor
    const lista = (await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id);
    expect(lista).toHaveLength(1);
    expect(lista[0].motivo).toBe('descarte_aplicacao');
    expect(lista[0].eliminado_em).toBeInstanceOf(Date); // data
    const eventos = (await h.inspect.auditoria(A.tenantId)).filter((e) => e.registro_id === id && e.usuario_id === null);
    const descarte = eventos.find((e) => typeof e.detalhes === 'object' && e.detalhes !== null && !Array.isArray(e.detalhes) && 'motivo' in e.detalhes);
    expect(descarte).toBeTruthy();
    expect(descarte!.detalhes as Record<string, unknown>).toMatchObject({ folha: 1, pagina_vista: 2, motivo: 'divergiu' });
  });

  it('CA-114 o reenvio depois do descarte cria aplicação nova, sem reaproveitar imagem nem leitura', async () => {
    const a = await enviar(2, condicoes.versaoId, 'ca114a');
    await localizarELer(h, a.id, { [a.f[1]]: { pagina: null } });
    expect((await consultar(dig, a.id)).corpo.estado).toBe('descartada');

    const b = await enviar(2, condicoes.versaoId, 'ca114b');
    expect(b.id).not.toBe(a.id);
    expect((await consultar(dig, b.id)).corpo.estado).toBe('em_leitura');
    expect(await h.motor.chamadas(b.id)).toHaveLength(0);
    expect(await h.motor.chamadas(a.id)).toHaveLength(0);
  });

  it('CA-115 falha ao apagar a segunda imagem desfaz o descarte, continua em_leitura e conta falha', async () => {
    const { id, f } = await enviar(2, condicoes.versaoId, 'ca115');
    h.identificador.programar(id, { [f[0]]: { pagina: 2, confianca: 0.9 } });
    await falharApagar(chavePagina(id, f[1]));
    try {
      await h.worker.processar();
      expect((await consultar(dig, id)).corpo.estado).toBe('em_leitura'); // transação desfeita
      expect((await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id)).toHaveLength(0);
      expect(await h.motor.chamadas(id)).toHaveLength(0);
    } finally {
      await desfalharApagar();
    }
  });

  it('CA-116 três falhas seguidas ao apagar levam a erro_leitura, sem registro de descarte (ERR-050)', async () => {
    const { id, f } = await enviar(2, condicoes.versaoId, 'ca116');
    h.identificador.programar(id, { [f[0]]: { pagina: 2, confianca: 0.9 } });
    await falharApagar(chavePagina(id, f[0]));
    try {
      await h.worker.processar();
      await h.clock.advance(1_000);
      await h.worker.processar();
      await h.clock.advance(2_000);
      await h.worker.processar();
      expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'erro_leitura' });
      expect((await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id)).toHaveLength(0);
    } finally {
      await desfalharApagar();
    }
  });

  it('CA-117 imagem já apagada numa tentativa anterior conta como apagada e o descarte conclui', async () => {
    const { id, f } = await enviar(2, condicoes.versaoId, 'ca117');
    h.identificador.programar(id, { [f[0]]: { pagina: 2, confianca: 0.9 } });
    await falharApagar(chavePagina(id, f[1]));
    try {
      await h.worker.processar(); // primeira tentativa: apaga a 1ª e falha na 2ª → desfeito
      expect((await consultar(dig, id)).corpo.estado).toBe('em_leitura');
      await desfalharApagar();
      await h.clock.advance(1_000);
      await h.worker.processar(); // repetição: a 1ª (já ausente) conta como apagada; a 2ª apaga → conclui
      expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'descartada', aviso: 'ERR-049' });
    } finally {
      await desfalharApagar();
    }
  });

  it('CA-118 mensagem, registro e log do descarte sem dado de pessoa nem de arquivo (RF-030)', async () => {
    const { id, f } = await enviar(2, condicoes.versaoId, 'segredo-maria');
    await localizarELer(h, id, { [f[0]]: { pagina: 2, confianca: 0.9 } });
    const corpo = (await consultar(dig, id)).corpo;
    const msg = corpo.mensagem_descarte as string;
    expect(msg).toContain('folha 1');
    expect(msg).not.toContain('segredo-maria');
    expect(msg).not.toMatch(/\d{11}/); // sem CPF
    const eventos = JSON.stringify((await h.inspect.auditoria(A.tenantId)).filter((e) => e.registro_id === id));
    const lista = JSON.stringify((await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id));
    expect(eventos).not.toContain('segredo-maria');
    expect(lista).not.toContain('segredo-maria');
    expect(await h.inspect.logs()).not.toContain('segredo-maria');
  });

  it('CA-119 com QR legível a divergência continua em identificacao_pendente com ERR-004', async () => {
    const r = await enviarAntigo(dig, projeto, [
      arquivo('qr-1.jpg', 'image/jpeg', await jpeg(condicoesQr.paginas[0])),
      arquivo('qr-2.jpg', 'image/jpeg', await jpeg(condicoesQr.paginas[1])),
    ], { versaoId: condicoesQr.versaoId, formularioId: condicoesQr.formId });
    expect(r.status, r.texto).toBe(202);
    const id: string = r.corpo.aplicacao_id;
    const f = imagens(r);
    await localizarELer(h, id, { [f[0]]: { pagina: 2 }, [f[1]]: { pagina: 1 } });
    expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-004' });
  });

  it('CA-120 com páginas informadas no identifyApplication não há descarte', async () => {
    const r = await enviarAntigo(dig, projeto, await folhasAntigas(2, 'ca120'), { formularioId: condicoes.formId });
    expect(r.status, r.texto).toBe(202);
    expect(r.corpo.estado).toBe('identificacao_pendente'); // sem versão → pendente
    const id: string = r.corpo.aplicacao_id;
    const f = imagens(r);
    const ok = await identificar(dig, id, condicoes.versaoId, emSequencia(f));
    expect(ok.status, ok.texto).toBe(200);
    expect(ok.corpo.estado).toBe('em_leitura');
    await localizarELer(h, id, {}, leiturasAntigas());
    expect((await consultar(dig, id)).corpo.estado).toBe('em_revisao'); // não descartada
  });

  it('CA-121 falha da IA ou falta de cota não descarta', async () => {
    const { id, f } = await enviar(2, condicoes.versaoId, 'ca121');
    await localizarELer(h, id, { [f[1]]: { falha: { tipo: 'erro', vezes: 10 } } });
    expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'erro_leitura' }); // não descartada
    expect((await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id)).toHaveLength(0);
  });

  it('CA-122 a API traz mensagem_descarte só na descartada pela conferência; o descarte manual não traz', async () => {
    const a = await enviar(2, condicoes.versaoId, 'ca122a');
    await localizarELer(h, a.id, { [a.f[1]]: { pagina: null } });
    const conferida = (await consultar(dig, a.id)).corpo;
    expect(conferida.estado).toBe('descartada');
    expect(conferida.mensagem_descarte).toBe(NAO_RECONHECIDA(2));

    const b = await enviar(2, condicoes.versaoId, 'ca122b');
    await localizarELer(h, b.id, {}, leiturasAntigas());
    const d = await descartar(b.id, 'Agrupamento errado');
    expect(d.status, d.texto).toBe(200);
    const manual = (await consultar(dig, b.id)).corpo;
    expect(manual.estado).toBe('descartada');
    expect(manual.mensagem_descarte).toBeUndefined();
  });

  it('CA-123 com diferença de perguntas da RN-056 o envio vai a identificacao_pendente com ERR-047, sem descarte', async () => {
    const { id, f } = await enviar(2, condicoes.versaoId, 'ca123');
    await localizarELer(h, id, { [f[0]]: { pagina: 1 }, [f[1]]: { pagina: 1 } });
    expect((await consultar(dig, id)).corpo).toMatchObject({ estado: 'identificacao_pendente', aviso: 'ERR-047' });
    expect((await h.inspect.listaEliminacoes(A.tenantId)).filter((e) => e.aplicacao_id === id)).toHaveLength(0);
  });
});
