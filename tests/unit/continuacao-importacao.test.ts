// Continuação de pergunta entre páginas na importação (RF-022, RN-060, CHG-028; CA-095 a CA-100)
// como funções puras de `apps/api/src/regras/importacao.ts`, sem banco nem provedor. Dados 100%
// sintéticos (Q-001, DEC-133): enunciados fictícios, modelos em branco.
//
// O IA-DEV acrescenta ao módulo (DESIGN do IMP-016):
//   export function unirContinuacoes(paginas): { q: PerguntaLida; pagina: number; posicao: number }[]
// A função nova é carregada por especificador em variável, para que o typecheck dos testes não
// dependa dela. `montarVersao` e `montarVersaoAntiga` já existem e passam a usar a função.

import { beforeAll, describe, expect, it } from 'vitest';
import {
  montarVersao,
  montarVersaoAntiga,
  type Medida,
  type PerguntaLida,
  type VersaoImportada,
} from '../../apps/api/src/regras/importacao.js';

const MODULO = '../../apps/api/src/regras/importacao.js';

/** Item plano devolvido por unirContinuacoes (RF-022, RN-060). */
interface TrechoUnido {
  q: PerguntaLida;
  pagina: number;
  posicao: number;
}

let unirContinuacoes: (paginas: readonly (readonly PerguntaLida[])[]) => TrechoUnido[];

beforeAll(async () => {
  const mod = (await import(MODULO)) as { unirContinuacoes?: unknown };
  if (typeof mod.unirContinuacoes !== 'function') {
    throw new Error('IA-TEST: regras/importacao.ts deve exportar unirContinuacoes (RF-022, RN-060, IMP-016)');
  }
  unirContinuacoes = mod.unirContinuacoes as (paginas: readonly (readonly PerguntaLida[])[]) => TrechoUnido[];
});

/** Medida constante: os testes daqui são de código, opções e avisos, não de distribuição. */
const medidaFalsa: Medida = { altura: () => 50, espaco: 19, topo: 741.89, limiteInferior: (pagina) => (pagina === 1 ? 260 : 120) };

const lida = (enunciado: string, tipo: string, extra: Omit<PerguntaLida, 'enunciado' | 'tipo'> = {}): PerguntaLida => ({ enunciado, tipo, ...extra });
const porOrdem = (v: VersaoImportada) => [...v.perguntas].sort((a, b) => a.ordem - b.ordem);
const comuns = (v: VersaoImportada) => porOrdem(v).slice(5);
const rotulos = (p: { opcoes?: { rotulo: string }[] }) => (p.opcoes ?? []).map((o) => o.rotulo);

describe('RF-022 / RN-060 — unirContinuacoes (função pura)', () => {
  // @trace RF-022, RN-060, CA-095
  it('CA-095 une o trecho da página seguinte à última pergunta da anterior, na página e posição de origem', () => {
    const r = unirContinuacoes([
      [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
      [lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })],
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      pagina: 1,
      posicao: 1,
      q: { enunciado: '5) Marque as frutas', tipo: 'escolha_unica', opcoes: ['Abacaxi', 'Banana', 'Caju', 'Damasco'] },
    });
  });

  // @trace RF-022, RN-060, CA-096
  it('CA-096 une inteira a continuação que atravessa três páginas', () => {
    const r = unirContinuacoes([
      [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
      [lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })],
      [lida('', 'escolha_unica', { opcoes: ['Figo', 'Goiaba'] })],
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ pagina: 1, posicao: 1 });
    expect(r[0].q.opcoes).toEqual(['Abacaxi', 'Banana', 'Caju', 'Damasco', 'Figo', 'Goiaba']);
  });

  // @trace RN-060, RF-022, CA-098
  it('o trecho não ocupa posição e a pergunta seguinte da página mantém a sua página e posição', () => {
    const r = unirContinuacoes([
      [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
      [lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] }), lida('Outra pergunta', 'texto_curto')],
    ]);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ pagina: 1, posicao: 1 });
    expect(r[1]).toMatchObject({ pagina: 2, posicao: 2, q: { enunciado: 'Outra pergunta' } });
  });

  // @trace RN-060, RF-022
  it('tipo do trecho que traz opções quando a pergunta de origem não as tem', () => {
    const r = unirContinuacoes([
      [lida('5) Como avalia o serviço?', 'escolha_unica')],
      [lida('', 'multipla_escolha', { opcoes: ['Bom', 'Ótimo'] })],
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].q.tipo).toBe('multipla_escolha');
    expect(r[0].q.opcoes).toEqual(['Bom', 'Ótimo']);
  });

  // @trace RN-060, RF-022
  it('tipo da origem prevalece quando ela já tem opções', () => {
    const r = unirContinuacoes([
      [lida('5) Marque', 'escolha_unica', { opcoes: ['A', 'B'] })],
      [lida('', 'multipla_escolha', { opcoes: ['C', 'D'] })],
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].q.tipo).toBe('escolha_unica');
    expect(r[0].q.opcoes).toEqual(['A', 'B', 'C', 'D']);
  });

  // @trace RN-060, RF-022
  it('faixa do trecho entra quando a pergunta de origem não a tem', () => {
    const r = unirContinuacoes([
      [lida('Dor de zero a dez', 'escala')],
      [lida('', 'escala', { faixa: { min: 0, max: 10 } })],
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].q.tipo).toBe('escala');
    expect(r[0].q.faixa).toEqual({ min: 0, max: 10 });
  });

  // @trace RN-060, RF-022
  it('faixa da origem prevalece quando ela já a tem', () => {
    const r = unirContinuacoes([
      [lida('Dor', 'escala', { faixa: { min: 1, max: 5 } })],
      [lida('', 'escala', { faixa: { min: 0, max: 10 } })],
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].q.faixa).toEqual({ min: 1, max: 5 });
  });

  // @trace RN-060, RF-022
  it('linhas de matriz são concatenadas na ordem; as opções ficam as da origem', () => {
    const r = unirContinuacoes([
      [lida('Satisfação com:', 'matriz', { linhas: ['Moradia', 'Saúde'], opcoes: ['Ruim', 'Boa'] })],
      [lida('', 'matriz', { linhas: ['Lazer', 'Transporte'] })],
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].q.tipo).toBe('matriz');
    expect(r[0].q.linhas).toEqual(['Moradia', 'Saúde', 'Lazer', 'Transporte']);
    expect(r[0].q.opcoes).toEqual(['Ruim', 'Boa']);
  });

  // @trace RN-060, RF-022, CA-097
  it('trecho só com rótulos em branco não é continuação e é devolvido como item separado', () => {
    const r = unirContinuacoes([
      [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
      [lida('', 'escolha_unica', { opcoes: ['', '   '] })],
    ]);
    expect(r).toHaveLength(2);
    expect(r[0].q.opcoes).toEqual(['Abacaxi', 'Banana']);
    expect(r[1]).toMatchObject({ pagina: 2, posicao: 1, q: { enunciado: '' } });
  });

  // @trace RN-060, RF-022, CA-097
  it('trecho no começo da página 1 não tem alvo e é devolvido como item separado, mesmo com opções', () => {
    const r = unirContinuacoes([[lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })]]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ pagina: 1, posicao: 1, q: { enunciado: '' } });
  });

  // @trace RN-060, RF-022, CA-097
  it('página anterior sem trecho não é alvo e o trecho é devolvido como item separado', () => {
    const r = unirContinuacoes([[], [lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })]]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ pagina: 2, posicao: 1, q: { enunciado: '' } });
  });

  // @trace RN-060, RF-022
  it('trecho sem enunciado fora da posição 1 não é continuação', () => {
    const r = unirContinuacoes([
      [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
      [lida('Outra pergunta', 'texto_curto'), lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })],
    ]);
    expect(r).toHaveLength(3);
    expect(r[0].q.opcoes).toEqual(['Abacaxi', 'Banana']);
    expect(r[2]).toMatchObject({ pagina: 2, posicao: 2, q: { enunciado: '' } });
  });

  // @trace RN-060, RF-022
  it('trecho com enunciado só de espaços é tratado como vazio e é continuação', () => {
    const r = unirContinuacoes([
      [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
      [lida('   ', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })],
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].q.opcoes).toEqual(['Abacaxi', 'Banana', 'Caju', 'Damasco']);
  });

  // @trace RN-060, RF-022, AME-005
  it('não muta as páginas de entrada', () => {
    const paginas: PerguntaLida[][] = [
      [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
      [lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })],
    ];
    const antes = JSON.parse(JSON.stringify(paginas)) as PerguntaLida[][];
    unirContinuacoes(paginas);
    expect(paginas).toEqual(antes);
  });

  // @trace RN-060, RF-022
  it('chamadas repetidas devolvem o mesmo resultado, sem estado entre chamadas', () => {
    const paginas = [
      [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
      [lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })],
    ];
    expect(unirContinuacoes(paginas)).toEqual(unirContinuacoes(paginas));
  });
});

describe('RF-022 / RN-060 — montarVersao une a continuação', () => {
  // @trace CA-095, RF-022, RN-060
  it('CA-095 uma só pergunta com A, B, C e D, sem aviso e sem pergunta extra', () => {
    const v = montarVersao(
      [
        [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
        [lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })],
      ],
      medidaFalsa,
    );
    expect(v.avisos).toEqual([]);
    expect(comuns(v)).toHaveLength(1);
    expect(rotulos(comuns(v)[0])).toEqual(['Abacaxi', 'Banana', 'Caju', 'Damasco']);
    expect(v.lidas).toBe(1);
  });

  // @trace CA-096, RF-022, RN-060
  it('CA-096 continuação em três páginas unida inteira, sem aviso e sem pergunta extra', () => {
    const v = montarVersao(
      [
        [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
        [lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })],
        [lida('', 'escolha_unica', { opcoes: ['Figo', 'Goiaba'] })],
      ],
      medidaFalsa,
    );
    expect(v.avisos).toEqual([]);
    expect(comuns(v)).toHaveLength(1);
    expect(rotulos(comuns(v)[0])).toEqual(['Abacaxi', 'Banana', 'Caju', 'Damasco', 'Figo', 'Goiaba']);
    expect(v.lidas).toBe(1);
  });

  // @trace CA-097, RF-022, RN-060
  it('CA-097 trecho sem enunciado, sem opções e sem linhas continua descartado', () => {
    const v = montarVersao(
      [
        [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
        [lida('', 'texto_curto')],
      ],
      medidaFalsa,
    );
    expect(v.avisos).toEqual([{ pagina: 2, posicao: 1, motivo: 'descartada' }]);
    expect(comuns(v)).toHaveLength(1);
    expect(rotulos(comuns(v)[0])).toEqual(['Abacaxi', 'Banana']);
  });

  // @trace CA-097, RF-022, RN-060
  it('CA-097 trecho sem enunciado no começo da página 1 é descartado mesmo com opções', () => {
    const v = montarVersao([[lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })]], medidaFalsa);
    expect(v.avisos).toEqual([{ pagina: 1, posicao: 1, motivo: 'descartada' }]);
    expect(comuns(v)).toHaveLength(0);
    expect(v.lidas).toBe(0);
  });

  // @trace CA-098, RF-022, RN-060
  it('CA-098 os avisos das outras perguntas mantêm a página e a posição', () => {
    const v = montarVersao(
      [
        [
          lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] }),
          lida('Renda mensal', 'desconhecido'),
        ],
        [
          lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] }),
          lida('Religião', 'escolha_unica', { opcoes: [] }),
        ],
      ],
      medidaFalsa,
    );
    expect(v.avisos).toEqual([
      { pagina: 1, posicao: 2, motivo: 'tipo_incerto' },
      { pagina: 2, posicao: 2, motivo: 'tipo_incerto' },
    ]);
    expect(comuns(v)).toHaveLength(3);
    const frutas = comuns(v).find((p) => p.tipo === 'escolha_unica')!;
    expect(rotulos(frutas)).toEqual(['Abacaxi', 'Banana', 'Caju', 'Damasco']);
  });

  // @trace CA-100, RF-022, RN-060
  it('CA-100 arquivo de 8 páginas: continuações das páginas 3, 4, 6 e 7 somem e as perguntas ficam com todas as opções', () => {
    const v = montarVersao(
      [
        [lida('1) Primeira', 'escolha_unica', { opcoes: ['A', 'B'] })], // p1
        [lida('2) Segunda', 'escolha_unica', { opcoes: ['A', 'B'] })], // p2
        [lida('', 'escolha_unica', { opcoes: ['C', 'D'] })], // p3, continuação da 2)
        [lida('', 'escolha_unica', { opcoes: ['E', 'F'] })], // p4, continuação da 2)
        [lida('5) Quinta', 'escolha_unica', { opcoes: ['A', 'B'] })], // p5
        [lida('', 'escolha_unica', { opcoes: ['C', 'D'] })], // p6, continuação da 5)
        [lida('', 'escolha_unica', { opcoes: ['E', 'F'] })], // p7, continuação da 5)
        [lida('8) Oitava', 'escolha_unica', { opcoes: ['A', 'B'] })], // p8
      ],
      medidaFalsa,
    );
    expect(v.avisos).toEqual([]);
    expect(comuns(v)).toHaveLength(4);
    const segunda = comuns(v).find((p) => p.enunciado === '2) Segunda')!;
    expect(rotulos(segunda)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    const quinta = comuns(v).find((p) => p.enunciado === '5) Quinta')!;
    expect(rotulos(quinta)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });
});

describe('RF-022 / RN-060 — montarVersaoAntiga une a continuação', () => {
  // @trace CA-099, RF-022, RN-060, DEC-181
  it('CA-099 papel antigo une a continuação na página em que a pergunta começa, como na comum', () => {
    const v = montarVersaoAntiga([
      [lida('5) Marque as frutas', 'escolha_unica', { opcoes: ['Abacaxi', 'Banana'] })],
      [lida('', 'escolha_unica', { opcoes: ['Caju', 'Damasco'] })],
    ]);
    expect(v.avisos).toEqual([]);
    const frutas = v.perguntas.filter((p) => p.enunciado === '5) Marque as frutas');
    expect(frutas).toHaveLength(1);
    expect(frutas[0].pagina).toBe(1);
    expect(rotulos(frutas[0])).toEqual(['Abacaxi', 'Banana', 'Caju', 'Damasco']);
    expect(v.lidas).toBe(1);
  });
});
