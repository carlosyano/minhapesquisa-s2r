// Regra pura da conferência do arquivo com o formulário escolhido (RF-017, RN-056, CA-071, CA-074,
// CHG-021, DEC-240, DEC-242), ao lado das demais regras puras (DEC-052). O IA-DEV acrescenta a
// `apps/api/src/regras/formulario-divergente.ts`:
//   export function haDiferenca(perguntas: PerguntaDaVersao[], folhas: FolhaDaAplicacao[]): boolean
//   export function aplicaRegra(e: EntradaAplicaRegra): boolean
// com as interfaces abaixo. O módulo é carregado por especificador em variável, para que o typecheck
// dos testes não dependa da função ainda por escrever.

import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';

/** Pergunta da versão escolhida: o código, a página e a marca `nao_consta` (DEC-179). */
export interface PerguntaDaVersao {
  codigo: string;
  pagina: number;
  nao_consta?: boolean;
}

/** Folha da aplicação: só as de formulário contam; os códigos reconhecidos pela identificação (DEC-241). */
export interface FolhaDaAplicacao {
  tipo: 'formulario' | 'assinatura';
  perguntas_reconhecidas: string[] | null;
}

/** Condições de aplicação da RN-056 (RN-056, item 1; DEC-242 (5)). */
export interface EntradaAplicaRegra {
  algumQrLegivel: boolean;
  versaoId: string | null;
  diferencaConfirmada: boolean;
  folhas: FolhaDaAplicacao[];
  totalPaginas: number;
}

type HaDiferenca = (perguntas: PerguntaDaVersao[], folhas: FolhaDaAplicacao[]) => boolean;
type AplicaRegra = (e: EntradaAplicaRegra) => boolean;

const MODULO = '../../apps/api/src/regras/formulario-divergente.js';
let haDiferenca: HaDiferenca;
let aplicaRegra: AplicaRegra;

beforeAll(async () => {
  const mod = (await import(MODULO)) as { haDiferenca?: HaDiferenca; aplicaRegra?: AplicaRegra };
  if (typeof mod.haDiferenca !== 'function') throw new Error('IA-TEST: regras/formulario-divergente.ts deve exportar haDiferenca (IMP-012)');
  if (typeof mod.aplicaRegra !== 'function') throw new Error('IA-TEST: regras/formulario-divergente.ts deve exportar aplicaRegra (IMP-012)');
  haDiferenca = mod.haDiferenca;
  aplicaRegra = mod.aplicaRegra;
});

const NOME: PerguntaDaVersao = { codigo: 'NOME', pagina: 1 };
const IDADE: PerguntaDaVersao = { codigo: 'IDADE', pagina: 1 };
const ESCOLARIDADE: PerguntaDaVersao = { codigo: 'ESCOLARIDADE', pagina: 2 };
const NAO_CONSTA: PerguntaDaVersao[] = [
  { codigo: 'DATA_NASCIMENTO', pagina: 1, nao_consta: true },
  { codigo: 'CPF', pagina: 1, nao_consta: true },
  { codigo: 'DATA_APLICACAO', pagina: 1, nao_consta: true },
  { codigo: 'LOCAL_APLICACAO', pagina: 1, nao_consta: true },
];
const DEMOGRAFIA: PerguntaDaVersao[] = [NOME, IDADE, ESCOLARIDADE, ...NAO_CONSTA];

const folha = (perguntas: string[] | null, tipo: 'formulario' | 'assinatura' = 'formulario'): FolhaDaAplicacao => ({ tipo, perguntas_reconhecidas: perguntas });

describe('haDiferenca — união das folhas contra as perguntas da versão (RN-056, item 2)', () => {
  // @trace CA-071, RN-056, DEC-240
  it('conjunto completo na união das folhas → sem diferença', () => {
    expect(haDiferenca(DEMOGRAFIA, [folha(['NOME', 'IDADE']), folha(['ESCOLARIDADE'])])).toBe(false);
  });

  // @trace CA-071, RN-056, ERR-047
  it('falta uma pergunta (IDADE) → há diferença', () => {
    expect(haDiferenca(DEMOGRAFIA, [folha(['NOME']), folha(['ESCOLARIDADE'])])).toBe(true);
  });

  // @trace CA-071, RN-056, DEC-179, Q-130
  it('as nao_consta não contam: só NOME, IDADE e ESCOLARIDADE bastam', () => {
    expect(haDiferenca(DEMOGRAFIA, [folha(['NOME', 'IDADE', 'ESCOLARIDADE'])])).toBe(false);
  });

  // @trace CA-071, RN-056, DEC-240
  it('a união vale entre folhas: cada pergunta numa folha diferente → sem diferença', () => {
    expect(haDiferenca(DEMOGRAFIA, [folha(['NOME']), folha(['IDADE']), folha(['ESCOLARIDADE'])])).toBe(false);
  });

  // @trace CA-074, RN-056, DEC-240
  it('folha de assinatura não conta na união', () => {
    expect(haDiferenca(DEMOGRAFIA, [folha(['NOME']), folha(['IDADE', 'ESCOLARIDADE'], 'assinatura')])).toBe(true);
  });

  // @trace CA-071, RN-056, DEC-241
  it('folha sem perguntas reconhecidas (null ou []) não contribui; tudo faltando → há diferença', () => {
    expect(haDiferenca(DEMOGRAFIA, [folha(null), folha([])])).toBe(true);
    expect(haDiferenca(DEMOGRAFIA, [])).toBe(true);
  });

  // @trace CA-071, RN-056, DEC-241
  it('código repetido entre folhas não cria diferença; código fora da versão é ignorado', () => {
    expect(haDiferenca(DEMOGRAFIA, [folha(['NOME', 'IDADE']), folha(['NOME', 'ESCOLARIDADE', 'FUMO'])])).toBe(false);
  });

  // @trace CA-071, RN-056, limite
  it('limite: exatamente uma pergunta faltando → diferença; nenhuma faltando → sem diferença', () => {
    expect(haDiferenca([NOME, IDADE], [folha(['NOME'])])).toBe(true);
    expect(haDiferenca([NOME, IDADE], [folha(['NOME', 'IDADE'])])).toBe(false);
    expect(haDiferenca([NOME], [folha(['NOME'])])).toBe(false);
    expect(haDiferenca([NOME], [folha([])])).toBe(true);
  });

  // @trace CA-071, RN-056, DEC-188
  it('versão só com nao_consta → nada a comparar, sem diferença', () => {
    expect(haDiferenca(NAO_CONSTA, [folha([])])).toBe(false);
  });

  // @trace CA-071, RN-056, propriedade
  it('propriedade: há diferença exatamente quando alguma pergunta não nao_consta falta na união', () => {
    const codigos = ['A', 'B', 'C', 'D', 'E'];
    fc.assert(
      fc.property(
        fc.subarray(codigos, { minLength: 1 }),
        fc.subarray(codigos),
        fc.subarray(codigos),
        (versao, reconhecidas, extras) => {
          const perguntas: PerguntaDaVersao[] = versao.map((codigo) => ({ codigo, pagina: 1 }));
          const uniao = new Set([...reconhecidas, ...extras]);
          const falta = versao.some((c) => !uniao.has(c));
          expect(haDiferenca(perguntas, [folha(reconhecidas), folha(extras)])).toBe(falta);
        },
      ),
    );
  });

  // @trace CA-071, RN-056, DEC-179, propriedade
  it('propriedade: marcar perguntas como nao_consta nunca cria diferença', () => {
    fc.assert(
      fc.property(fc.subarray(['A', 'B', 'C'], { minLength: 1 }), fc.subarray(['A', 'B', 'C']), (versao, reconhecidas) => {
        const semNaoConsta: PerguntaDaVersao[] = versao.map((codigo) => ({ codigo, pagina: 1 }));
        const comNaoConsta: PerguntaDaVersao[] = versao.map((codigo) => ({ codigo, pagina: 1, nao_consta: true }));
        // Com tudo nao_consta não há o que comparar: nunca há diferença.
        expect(haDiferenca(comNaoConsta, [folha(reconhecidas)])).toBe(false);
        // O resultado com nao_consta é o mesmo que sem as perguntas marcadas.
        const restantes = semNaoConsta.filter((p) => !reconhecidas.includes(p.codigo));
        expect(haDiferenca(semNaoConsta, [folha(reconhecidas)])).toBe(restantes.length > 0);
      }),
    );
  });
});

describe('aplicaRegra — onde a RN-056 vale (RN-056, item 1; DEC-242 (5))', () => {
  const base: EntradaAplicaRegra = { algumQrLegivel: false, versaoId: 'versao-01', diferencaConfirmada: false, folhas: [folha(['NOME']), folha(['IDADE'])], totalPaginas: 2 };

  // @trace CA-071, RN-056, DEC-240
  it('sem QR, com versão, não confirmada e número de folhas igual ao total → a regra vale', () => {
    expect(aplicaRegra(base)).toBe(true);
  });

  // @trace CA-074, RN-056, DEC-215
  it('com QR legível em alguma folha → a regra não vale', () => {
    expect(aplicaRegra({ ...base, algumQrLegivel: true })).toBe(false);
  });

  // @trace CA-071, RN-056, DEC-169
  it('sem versão na aplicação → a regra não vale', () => {
    expect(aplicaRegra({ ...base, versaoId: null })).toBe(false);
  });

  // @trace CA-072, RN-056, Q-128
  it('com diferenca_confirmada → a regra não é reavaliada', () => {
    expect(aplicaRegra({ ...base, diferencaConfirmada: true })).toBe(false);
  });

  // @trace CA-074, RN-056, Q-140, DEC-242, FL-001
  it('número de folhas diferente do total da versão → a regra não vale (segue ERR-004 sem identificação)', () => {
    expect(aplicaRegra({ ...base, folhas: [folha(['NOME'])], totalPaginas: 2 })).toBe(false);
    expect(aplicaRegra({ ...base, folhas: [folha(['NOME']), folha(['IDADE']), folha([])], totalPaginas: 2 })).toBe(false);
  });

  // @trace CA-071, RN-056, limite
  it('limite: uma folha a menos ou a mais que o total → não vale; igual → vale', () => {
    expect(aplicaRegra({ ...base, folhas: [folha([])], totalPaginas: 1 })).toBe(true);
    expect(aplicaRegra({ ...base, folhas: [], totalPaginas: 0 })).toBe(true);
    expect(aplicaRegra({ ...base, folhas: [folha([])], totalPaginas: 2 })).toBe(false);
  });

  // @trace CA-074, RN-056, propriedade
  it('propriedade: vale exatamente quando sem QR, com versão, não confirmada e folhas = total', () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.option(fc.constant('versao-01'), { nil: null }),
        fc.boolean(),
        fc.integer({ min: 0, max: 5 }),
        fc.integer({ min: 0, max: 5 }),
        (qr, versaoId, confirmada, nFolhas, total) => {
          const folhas = Array.from({ length: nFolhas }, () => folha([]));
          const esperado = !qr && versaoId !== null && !confirmada && nFolhas === total;
          expect(aplicaRegra({ algumQrLegivel: qr, versaoId, diferencaConfirmada: confirmada, folhas, totalPaginas: total })).toBe(esperado);
        },
      ),
    );
  });
});
