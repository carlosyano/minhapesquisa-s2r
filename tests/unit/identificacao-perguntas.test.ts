// Contrato da identificação por IA com as perguntas (RF-017, RNF-015, CA-071, CA-076, DEC-241,
// CHG-021). A entrada leva, por pergunta da versão, o código e o enunciado; a saída fechada
// {pagina, confianca, perguntas} só aceita códigos da lista enviada, sem duplicados; código fora da
// lista, duplicado ou fora do schema é falha da chamada (DEC-129). maxTokens = 200 + 30 por pergunta,
// limitado ao máximo do modelo; a estimativa de custo soma os enunciados (DEC-241 (5)). O adaptador
// usa o SDK com fetch injetado, sem rede. Tipos locais para o typecheck não depender do código por escrever.

import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { AdaptadorClaude, ErroLeitura } from '../../packages/motor-leitura/src/index.js';

/** Nova entrada da identificação (DEC-241 (2)): por pergunta, o código e o enunciado. */
type PerguntasIdentificacao = Record<number, { codigo: string; enunciado: string }[]>;
interface ResultadoIdentificacao {
  pagina: number | null;
  confianca: number;
  perguntas: string[];
  custoUsd: number;
}
type Identificar = (a: AdaptadorClaude, img: Buffer, p: PerguntasIdentificacao) => Promise<ResultadoIdentificacao>;
const identificar: Identificar = (a, img, p) =>
  (a as unknown as { identificarPagina(i: Buffer, p: PerguntasIdentificacao): Promise<ResultadoIdentificacao> }).identificarPagina(img, p);
type Estimar = (a: AdaptadorClaude, img: Buffer, p: PerguntasIdentificacao) => number;
const estimar: Estimar = (a, img, p) =>
  (a as unknown as { estimarCustoIdentificacaoUsd(i: Buffer, p: PerguntasIdentificacao): number }).estimarCustoIdentificacaoUsd(img, p);

const PERGUNTAS: PerguntasIdentificacao = {
  1: [
    { codigo: 'NOME', enunciado: 'Nome completo' },
    { codigo: 'IDADE', enunciado: 'Idade em anos' },
  ],
  2: [{ codigo: 'ESCOLARIDADE', enunciado: 'Escolaridade' }],
};
const TOTAL_PERGUNTAS = 3;

function imagem(): Buffer {
  const c = createCanvas(120, 40);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 120, 40);
  ctx.fillStyle = '#000';
  ctx.fillRect(10, 10, 20, 20);
  return c.toBuffer('image/png');
}

interface Pedido { url: string; metodo: string; headers: Headers; corpo: any }
function transporte(responder: (p: Pedido) => Response | Promise<Response>) {
  const pedidos: Pedido[] = [];
  const fetchFalso = async (entrada: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const req = new Request(entrada, init);
    const p = { url: req.url, metodo: req.method, headers: req.headers, corpo: JSON.parse(await req.text()) };
    pedidos.push(p);
    return responder(p);
  };
  return { pedidos, fetch: fetchFalso as typeof fetch };
}
function mensagem(texto: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({
    id: 'msg_teste', type: 'message', role: 'assistant', model: 'claude-opus-5-5',
    content: [{ type: 'text', text: texto }], stop_reason: 'end_turn', stop_sequence: null,
    usage: { input_tokens: 1000, output_tokens: 200 }, ...extra,
  });
}
function adaptador(fetch: typeof globalThis.fetch, maxTokensModelo?: number) {
  return new AdaptadorClaude({ apiKey: 'chave-sintetica-de-teste', modelo: 'claude-opus-5-5', precoUsdPorMTok: { entrada: 4, saida: 20 }, fetch, ...(maxTokensModelo === undefined ? {} : { maxTokensModelo }) });
}
const IDENT_OK = JSON.stringify({ pagina: 1, confianca: 0.95, perguntas: ['NOME', 'IDADE'] });

describe('AdaptadorClaude — identificação com as perguntas (DEC-241)', () => {
  // @trace CA-076, DEC-241, RN-045, RNF-015
  it('a entrada leva o código e o enunciado de cada pergunta; o schema de saída é fechado e pede perguntas como enum dos códigos', async () => {
    const t = transporte(() => mensagem(IDENT_OK));
    await identificar(adaptador(t.fetch), imagem(), PERGUNTAS);
    expect(t.pedidos).toHaveLength(1);
    const corpo = t.pedidos[0].corpo;
    const texto = JSON.stringify(corpo);
    for (const pagina of Object.values(PERGUNTAS)) {
      for (const p of pagina) {
        expect(texto, p.codigo).toContain(p.codigo);
        expect(texto, p.codigo).toContain(p.enunciado);
      }
    }
    const schema = corpo.output_config.format.schema;
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toContain('perguntas');
    const perguntasSchema = JSON.stringify(schema.properties.perguntas);
    expect(perguntasSchema).toContain('enum');
    for (const codigo of ['NOME', 'IDADE', 'ESCOLARIDADE']) expect(perguntasSchema).toContain(codigo);
    // Nunca pede valor lido nem região na saída da identificação.
    expect(JSON.stringify(schema)).not.toContain('regiao');
    expect(corpo.tools ?? []).toHaveLength(0);
  });

  // @trace CA-071, DEC-241
  it('devolve a página, a confiança e os códigos das perguntas reconhecidas', async () => {
    const r = await identificar(adaptador(transporte(() => mensagem(IDENT_OK)).fetch), imagem(), PERGUNTAS);
    expect(r).toMatchObject({ pagina: 1, confianca: 0.95, perguntas: ['NOME', 'IDADE'] });
  });

  // @trace CA-071, DEC-241, DEC-178
  it('página nula com lista vazia é válida (não reconhecida)', async () => {
    const t = transporte(() => mensagem(JSON.stringify({ pagina: null, confianca: 0.2, perguntas: [] })));
    const r = await identificar(adaptador(t.fetch), imagem(), PERGUNTAS);
    expect(r.pagina).toBeNull();
    expect(r.perguntas).toEqual([]);
  });

  // @trace CA-071, CA-076, DEC-241, RN-037, DEC-129
  it.each([
    ['código fora da lista enviada', { pagina: 1, confianca: 0.9, perguntas: ['NOME', 'FUMO'] }],
    ['código duplicado', { pagina: 1, confianca: 0.9, perguntas: ['NOME', 'NOME'] }],
    ['valor lido junto da página', { pagina: 1, confianca: 0.9, perguntas: ['NOME'], texto: 'Maria' }],
    ['perguntas ausente', { pagina: 1, confianca: 0.9 }],
    ['perguntas que não é lista', { pagina: 1, confianca: 0.9, perguntas: 'NOME' }],
    ['objeto com valor no lugar do código', { pagina: 1, confianca: 0.9, perguntas: [{ codigo: 'NOME', valor: 'Maria' }] }],
    ['regiões na resposta', { pagina: 1, confianca: 0.9, perguntas: ['NOME'], regioes: {} }],
    ['página inexistente', { pagina: 9, confianca: 0.9, perguntas: [] }],
  ])('saída com %s → ErroLeitura "malformada"', async (_n, corpo) => {
    const t = transporte(() => mensagem(JSON.stringify(corpo)));
    const erro = await identificar(adaptador(t.fetch), imagem(), PERGUNTAS).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroLeitura);
    expect((erro as ErroLeitura).tipo).toBe('malformada');
  });

  // @trace DEC-241, DEC-051
  it('max_tokens = 200 + 30 por pergunta da versão, limitado ao máximo de saída do modelo', async () => {
    const t = transporte(() => mensagem(IDENT_OK));
    await identificar(adaptador(t.fetch), imagem(), PERGUNTAS);
    expect(t.pedidos[0].corpo.max_tokens).toBe(200 + 30 * TOTAL_PERGUNTAS);

    const limitado = transporte(() => mensagem(IDENT_OK));
    await identificar(adaptador(limitado.fetch, 250), imagem(), PERGUNTAS);
    expect(limitado.pedidos[0].corpo.max_tokens).toBe(250);
  });

  // @trace DEC-241, DEC-051, RNF-015
  it('a estimativa de custo para a reserva soma os enunciados, sem chamar a API', () => {
    const t = transporte(() => mensagem(IDENT_OK));
    const a = adaptador(t.fetch);
    const longo = estimar(a, imagem(), PERGUNTAS);
    const curto: PerguntasIdentificacao = { 1: [{ codigo: 'NOME', enunciado: 'x' }], 2: [{ codigo: 'ESCOLARIDADE', enunciado: 'y' }] };
    const estimativaCurta = estimar(a, imagem(), curto);
    expect(longo).toBeGreaterThan(estimativaCurta);
    expect(longo).toBeGreaterThan(0);
    expect(estimar(a, imagem(), PERGUNTAS)).toBe(longo);
    expect(t.pedidos).toHaveLength(0);
  });
});
