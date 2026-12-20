// Medida de altura e blocos do PDF sem o número de ordem (RF-019, RN-058, item 4, CA-090,
// DEC-143, DEC-246). O IA-DEV acrescenta a opção `{ semOrdem?: boolean }` (padrão false) a
// `bloco`, `posicionar` e `naoCabem` de `apps/api/src/formularios/layout.ts`; com ela, o texto
// do bloco é só o enunciado. Os wrappers abaixo tipam a opção sem depender do código novo.
// Dados 100% sintéticos (Q-001).

import { beforeAll, describe, expect, it } from 'vitest';
import type { PDFFont } from 'pdf-lib';
import {
  A,
  bloco,
  ESPACO_BLOCOS,
  fonteDeMedida,
  L,
  MARGEM_X,
  naoCabem,
  posicionar,
  TAM_ENUNCIADO,
  TOPO,
  type Bloco,
} from '../../apps/api/src/formularios/layout.js';
import type { Pergunta, RegraEntrada } from '../../apps/api/src/regras/formularios.js';
import { textoQueSoCabeSemOrdem } from '../support/numeracao.js';

type OpcoesSemOrdem = { semOrdem?: boolean };
const blocoCom = bloco as unknown as (fonte: PDFFont, p: Pergunta, regras?: readonly RegraEntrada[], perguntas?: readonly Pergunta[], o?: OpcoesSemOrdem) => Bloco;
const posicionarCom = posicionar as unknown as (
  fonte: PDFFont,
  perguntas: readonly Pergunta[],
  regras: readonly RegraEntrada[],
  totalPaginas: number,
  o?: OpcoesSemOrdem,
) => ReturnType<typeof posicionar>;
const naoCabemCom = naoCabem as unknown as (fonte: PDFFont, perguntas: readonly Pergunta[], regras: readonly RegraEntrada[], o?: OpcoesSemOrdem) => string[];

let fonte: PDFFont;
beforeAll(async () => {
  fonte = await fonteDeMedida();
});

function pergunta(p: Partial<Pergunta> & Pick<Pergunta, 'codigo' | 'enunciado' | 'ordem' | 'pagina'>): Pergunta {
  return {
    tipo: 'texto_curto',
    obrigatorio: false,
    campo_respondente: null,
    campo_aplicacao: null,
    sensibilidade: 'saude',
    linhas: null,
    valor_min: null,
    valor_max: null,
    unidade: null,
    opcoes: null,
    nao_consta: false,
    ...p,
  };
}

const SIM_NAO = [
  { codigo: 'sim', rotulo: 'Sim', ordem: 1 },
  { codigo: 'nao', rotulo: 'Não', ordem: 2 },
];
const LARGURA_TEXTO = L - 2 * MARGEM_X;

describe('CA-090 — bloco com semOrdem imprime só o enunciado; sem a opção, nada muda', () => {
  // @trace CA-090, RF-019, RN-058, DEC-143, DEC-246
  it('CA-090: Q3_VOCE_FUMA (ordem 8) sai como "3) Você fuma?"; NOME (ordem 1) como "Nome completo"; o padrão mantém "<ordem>. "', () => {
    const fuma = pergunta({ codigo: 'Q3_VOCE_FUMA', tipo: 'sim_nao', enunciado: '3) Você fuma?', ordem: 8, pagina: 2, opcoes: SIM_NAO });
    const sem = blocoCom(fonte, fuma, [], [], { semOrdem: true });
    expect(sem.linhasTexto).toEqual(['3) Você fuma?']);
    expect(sem.opcoes).toEqual(['( ) Sim', '( ) Não']);
    expect(sem.altura).toBe(1 * 14 + 2 * 15 + 14);
    const padrao = blocoCom(fonte, fuma);
    expect(padrao.linhasTexto).toEqual(['8. 3) Você fuma?']);
    expect(padrao.altura).toBe(sem.altura);

    const nome = pergunta({ codigo: 'NOME', enunciado: 'Nome completo', ordem: 1, pagina: 1 });
    expect(blocoCom(fonte, nome, [], [], { semOrdem: true }).linhasTexto).toEqual(['Nome completo']);
    expect(blocoCom(fonte, nome).linhasTexto).toEqual(['1. Nome completo']);
    expect(blocoCom(fonte, nome, [], [], { semOrdem: false }).linhasTexto).toEqual(['1. Nome completo']);
  });

  // @trace CA-090, RF-019, RN-058, DEC-143
  it('CA-090/DEC-143: a altura mede o texto impresso — enunciado que quebra linha com o número de ordem cabe numa linha sem ele', () => {
    const texto = textoQueSoCabeSemOrdem(fonte, 10);
    expect(fonte.widthOfTextAtSize(texto, TAM_ENUNCIADO)).toBeLessThanOrEqual(LARGURA_TEXTO);
    expect(fonte.widthOfTextAtSize(`10. ${texto}`, TAM_ENUNCIADO)).toBeGreaterThan(LARGURA_TEXTO);
    const p = pergunta({ codigo: 'FRONTEIRA', tipo: 'sim_nao', enunciado: texto, ordem: 10, pagina: 2, opcoes: SIM_NAO });
    const sem = blocoCom(fonte, p, [], [], { semOrdem: true });
    const padrao = blocoCom(fonte, p);
    expect(sem.linhasTexto).toEqual([texto]);
    expect(padrao.linhasTexto).toHaveLength(2);
    expect(padrao.linhasTexto.join(' ')).toBe(`10. ${texto}`);
    expect(sem.altura).toBe(1 * 14 + 2 * 15 + 14);
    expect(padrao.altura - sem.altura).toBe(14);
  });

  // @trace CA-090, RF-019, RN-058, DEC-143
  it('CA-090: posicionar com semOrdem — o bloco seguinte sobe exatamente a linha que o número de ordem ocupava', () => {
    const texto = textoQueSoCabeSemOrdem(fonte, 1);
    const primeira = pergunta({ codigo: 'FRONTEIRA', tipo: 'sim_nao', enunciado: texto, ordem: 1, pagina: 2, opcoes: SIM_NAO });
    const seguinte = pergunta({ codigo: 'SEGUINTES', enunciado: 'Pergunta seguinte', ordem: 2, pagina: 2 });
    const sem = posicionarCom(fonte, [primeira, seguinte], [], 2, { semOrdem: true }).get(2)!;
    const padrao = posicionarCom(fonte, [primeira, seguinte], [], 2).get(2)!;
    expect(sem[0].topo).toBeCloseTo(A - TOPO, 6);
    expect(padrao[0].topo).toBeCloseTo(A - TOPO, 6);
    expect(sem[1].topo).toBeCloseTo(A - TOPO - (1 * 14 + 2 * 15 + 14) - ESPACO_BLOCOS, 6);
    expect(padrao[1].topo).toBeCloseTo(A - TOPO - (2 * 14 + 2 * 15 + 14) - ESPACO_BLOCOS, 6);
    expect(padrao[1].topo - sem[1].topo).toBeCloseTo(-14, 6);
  });

  // @trace CA-090, RF-019, RN-058, DEC-143
  it('CA-090/DEC-143: naoCabem com semOrdem — a pergunta que só cabe sem o número de ordem não é recusada; sem a opção, é', () => {
    const perguntas: Pergunta[] = Array.from({ length: 8 }, (_, i) =>
      pergunta({ codigo: `C${i + 1}`, enunciado: `Pergunta fictícia ${i + 1}`, ordem: i + 1, pagina: 2 }),
    );
    const texto = textoQueSoCabeSemOrdem(fonte, 9);
    perguntas.push(pergunta({ codigo: 'FRONTEIRA', tipo: 'sim_nao', enunciado: texto, ordem: 9, pagina: 2, opcoes: SIM_NAO }));
    expect(naoCabemCom(fonte, perguntas, [])).toEqual(['FRONTEIRA']);
    expect(naoCabemCom(fonte, perguntas, [], { semOrdem: true })).toEqual([]);
    expect(naoCabemCom(fonte, perguntas, [], { semOrdem: false })).toEqual(['FRONTEIRA']);
  });
});
