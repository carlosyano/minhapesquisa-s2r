// Numeração do original na importação (RF-019, RN-058, CA-089, CHG-026, DEC-246) como funções
// puras de `apps/api/src/regras/importacao.ts`, sem banco nem provedor. Dados 100% sintéticos
// (Q-001, DEC-133): enunciados fictícios, modelos em branco.
//
// O IA-DEV acrescenta ao módulo (DESIGN do IMP-014):
//   export function codigoPergunta(enunciado: string): string
//   export function temNumeracao(enunciados: readonly string[]): boolean
// e o campo `numeracaoOriginal: boolean` em `VersaoImportada`. As funções novas são carregadas
// por especificador em variável, para que o typecheck dos testes não dependa delas; o campo
// novo é lido por tipo local. `transformar`, `montarVersao` e `montarVersaoAntiga` já existem.
//
// O bloco final cobre o restante do módulo (validação da saída, ajustes com aviso, complementos,
// faixas, distribuição e papel antigo): a mutação do nível ELEVADO muta o arquivo inteiro, e o
// módulo não tinha teste unitário. No RED, o beforeAll acima falha e o arquivo todo fica vermelho.

import { beforeAll, describe, expect, it } from 'vitest';
import { CAMPOS_RN050 } from '../../apps/api/src/regras/campos-padrao.js';
import {
  CAMPOS_LIDOS,
  montarVersao,
  montarVersaoAntiga,
  TIPOS_PERGUNTA,
  transformar,
  validarEstrutura,
  type Medida,
  type PerguntaLida,
  type VersaoImportada,
} from '../../apps/api/src/regras/importacao.js';

const MODULO = '../../apps/api/src/regras/importacao.js';
let codigoPergunta: (enunciado: string) => string;
let temNumeracao: (enunciados: readonly string[]) => boolean;

beforeAll(async () => {
  const mod = (await import(MODULO)) as {
    codigoPergunta?: (enunciado: string) => string;
    temNumeracao?: (enunciados: readonly string[]) => boolean;
  };
  if (typeof mod.codigoPergunta !== 'function') throw new Error('IA-TEST: regras/importacao.ts deve exportar codigoPergunta (RN-058, item 2, IMP-014)');
  if (typeof mod.temNumeracao !== 'function') throw new Error('IA-TEST: regras/importacao.ts deve exportar temNumeracao (RN-058, item 3, IMP-014)');
  codigoPergunta = mod.codigoPergunta;
  temNumeracao = mod.temNumeracao;
});

/** Versão montada com a marca nova, lida por tipo local para o typecheck não depender dela. */
type VersaoComMarca = VersaoImportada & { numeracaoOriginal?: boolean };

/** Medida constante: os testes daqui são de código, enunciado e marca, não de distribuição. */
const medidaFalsa: Medida = { altura: () => 50, espaco: 19, topo: 741.89, limiteInferior: (pagina) => (pagina === 1 ? 260 : 120) };

const lida = (enunciado: string, tipo: string, extra: Omit<PerguntaLida, 'enunciado' | 'tipo'> = {}): PerguntaLida => ({ enunciado, tipo, ...extra });
const porOrdem = (v: VersaoImportada) => [...v.perguntas].sort((a, b) => a.ordem - b.ordem);
const comuns = (v: VersaoImportada) => porOrdem(v).slice(5);

describe('RN-058, item 2 — codigoPergunta: Q + número + transformação T do resto', () => {
  // @trace CA-089, RF-019, RN-058, DEC-246
  it.each([
    ['3) Você fuma?', 'Q3_VOCE_FUMA'],
    ['12. Qual a rotina básica do seu dia a dia?', 'Q12_QUAL_A_ROTINA_BASICA_DO_SEU_DIA_A_DI'],
    ['Estado civil:', 'ESTADO_CIVIL'],
    ['b) Já realizou alguma cirurgia?', 'B_JA_REALIZOU_ALGUMA_CIRURGIA'],
    ['7)', 'Q7'],
  ])('CA-089 "%s" gera %s', (enunciado, codigo) => {
    expect(codigoPergunta(enunciado).toUpperCase()).toBe(codigo);
    expect(codigo.length).toBeLessThanOrEqual(40);
  });

  // @trace RN-058, RF-019, DEC-246
  it.each([
    ['4- Ação', 'Q4_ACAO'],
    ['12.Você fuma?', 'Q12_VOCE_FUMA'],
    ['  3) Você fuma?', 'Q3_VOCE_FUMA'],
    ['0. Início', 'Q0_INICIO'],
    ['a) Algo', 'A_ALGO'],
    ['B) Outro', 'B_OUTRO'],
  ])('RN-058 "%s" gera %s (separadores ., ) e -; espaços antes; letra não é numeração)', (enunciado, codigo) => {
    expect(codigoPergunta(enunciado).toUpperCase()).toBe(codigo);
  });

  // @trace RN-058, RN-049, RF-019
  it('o corte em 40 e a retirada de "_" do fim valem para o código inteiro; resto vazio gera só Q + dígitos', () => {
    const longo = codigoPergunta(`9) ${'abcdefghij'.repeat(6)}`).toUpperCase();
    expect(longo).toHaveLength(40);
    expect(longo.startsWith('Q9_')).toBe(true);
    expect(longo.endsWith('_')).toBe(false);
    expect(codigoPergunta('3) Você fuma?   ').toUpperCase()).toBe('Q3_VOCE_FUMA');
    expect(codigoPergunta('3) ???').toUpperCase()).toBe('Q3');
    expect(codigoPergunta('7)').toUpperCase()).toBe('Q7');
  });

  // @trace RN-058, RN-049, DEC-246
  it('pergunta sem numeração segue a transformação T de hoje; transformar não muda (opções e linhas dependem dela)', () => {
    for (const enunciado of ['Estado civil:', 'Você fuma?', 'Ações praticadas', '???']) {
      expect(codigoPergunta(enunciado).toUpperCase()).toBe(transformar(enunciado, true).toUpperCase());
    }
    expect(transformar('3) Você fuma?', true)).toBe('Voce_fuma');
    expect(transformar('3) Você fuma?', false)).toBe('3_Voce_fuma');
  });
});

describe('RN-058, item 3 — temNumeracao: ao menos uma pergunta lida com numeração', () => {
  // @trace RN-058, RF-019, CA-089
  it.each([
    [['3) Você fuma?'], true],
    [['12. Qual a rotina?'], true],
    [['4- Ação'], true],
    [[' 7)'], true],
    [['Estado civil:', '3) Você fuma?'], true],
    [['Estado civil:', 'b) Já realizou alguma cirurgia?'], false],
    [['a) Algo', 'b) Outro'], false],
    [[''], false],
    [['   '], false],
    [[], false],
  ] as [string[], boolean][])('temNumeracao(%j) → %s', (enunciados, esperado) => {
    expect(temNumeracao(enunciados)).toBe(esperado);
  });
});

describe('CA-089 — montarVersao com a numeração do original', () => {
  const PAGINA_CA089: PerguntaLida[] = [
    lida('3) Você fuma?', 'sim_nao'),
    lida('12. Qual a rotina básica do seu dia a dia?', 'texto_livre'),
    lida('Estado civil:', 'escolha_unica', { opcoes: ['Solteiro', 'Casado', 'Viúvo'] }),
    lida('b) Já realizou alguma cirurgia?', 'sim_nao'),
    lida('7)', 'texto_curto'),
    lida('3) Você fuma?', 'sim_nao'),
  ];

  // @trace CA-089, RF-019, RN-058, RN-049, DEC-246
  it('os seis exemplos: enunciado como impresso, códigos da tabela e sufixo _2 no código inteiro; numeracaoOriginal true', () => {
    const v = montarVersao([PAGINA_CA089], medidaFalsa) as VersaoComMarca;
    expect(v.avisos).toEqual([]);
    expect(v.lidas).toBe(6);
    expect(comuns(v).map((p) => p.enunciado)).toEqual([
      '3) Você fuma?',
      '12. Qual a rotina básica do seu dia a dia?',
      'Estado civil:',
      'b) Já realizou alguma cirurgia?',
      '7)',
      '3) Você fuma?',
    ]);
    expect(comuns(v).map((p) => p.codigo)).toEqual([
      'Q3_VOCE_FUMA',
      'Q12_QUAL_A_ROTINA_BASICA_DO_SEU_DIA_A_DI',
      'ESTADO_CIVIL',
      'B_JA_REALIZOU_ALGUMA_CIRURGIA',
      'Q7',
      'Q3_VOCE_FUMA_2',
    ]);
    expect(v.numeracaoOriginal).toBe(true);
    expect(porOrdem(v).slice(0, 5).map((p) => p.codigo)).toEqual(CAMPOS_RN050.map((c) => c.codigo));
  });

  // @trace RN-058, RN-049, RF-019
  it('importação sem numeração: códigos da RN-049 sem mudança e numeracaoOriginal false', () => {
    const v = montarVersao([[lida('Você fuma?', 'sim_nao'), lida('Estado civil:', 'escolha_unica', { opcoes: ['Solteiro', 'Casado'] })]], medidaFalsa) as VersaoComMarca;
    expect(comuns(v).map((p) => p.codigo)).toEqual(['VOCE_FUMA', 'ESTADO_CIVIL']);
    expect(v.numeracaoOriginal).toBe(false);
  });

  // @trace RN-058, RN-050, DEC-149, RF-019
  it('os 5 campos da RN-050 e os da DEC-149 mantêm os códigos da tabela com enunciado numerado; a marca conta a pergunta reconhecida', () => {
    const soReconhecida = montarVersao([[lida('2) Nome do entrevistado', 'texto_curto', { campo_padrao: 'nome' })]], medidaFalsa) as VersaoComMarca;
    expect(soReconhecida.perguntas).toHaveLength(5);
    expect(soReconhecida.perguntas[0]).toMatchObject({ codigo: 'NOME', enunciado: '2) Nome do entrevistado', campo_respondente: 'nome' });
    expect(soReconhecida.numeracaoOriginal).toBe(true);
    expect(soReconhecida.lidas).toBe(1);

    const comEndereco = montarVersao(
      [[lida('3) Endereço completo', 'texto_curto', { campo_padrao: 'endereco' }), lida('3) Você fuma?', 'sim_nao')]],
      medidaFalsa,
    ) as VersaoComMarca;
    const endereco = comEndereco.perguntas.find((p) => p.codigo === 'ENDERECO')!;
    expect(endereco).toMatchObject({ enunciado: '3) Endereço completo', campo_respondente: 'endereco' });
    expect(comuns(comEndereco).map((p) => p.codigo)).toEqual(['ENDERECO', 'Q3_VOCE_FUMA']);
    expect(comEndereco.numeracaoOriginal).toBe(true);
  });

  // @trace RN-058, RN-049, RN-019, RF-019
  it('opções e linhas mantêm os códigos da transformação T, sem o prefixo Q da pergunta numerada', () => {
    const v = montarVersao(
      [[
        lida('3) Estado civil:', 'escolha_unica', { opcoes: ['Solteiro', 'Casado'] }),
        lida('1. Satisfação com:', 'matriz', { linhas: ['Moradia', 'Saúde'], opcoes: ['Ruim', 'Boa'] }),
        lida('2) Quais bens possui?', 'multipla_escolha', { opcoes: ['Carro'] }),
      ]],
      medidaFalsa,
    ) as VersaoComMarca;
    const p = (codigo: string) => v.perguntas.find((x) => x.codigo === codigo)!;
    expect(p('Q3_ESTADO_CIVIL').opcoes!.map((o) => o.codigo)).toEqual(['solteiro', 'casado']);
    expect(p('Q1_SATISFACAO_COM').linhas!.map((l) => l.codigo)).toEqual(['moradia', 'saude']);
    expect(p('Q1_SATISFACAO_COM').opcoes!.map((o) => o.codigo)).toEqual(['ruim', 'boa']);
    expect(p('Q2_QUAIS_BENS_POSSUI').opcoes!.map((o) => o.codigo)).toEqual(['carro', 'nenhuma_das_anteriores']);
    expect(v.numeracaoOriginal).toBe(true);
  });

  // @trace RN-058, RN-049, RF-019
  it('colisão de código numerado ganha sufixo no código inteiro, cortado antes para caber em 40', () => {
    const longo = `9) ${'abcdefghijklmnopqrstuvwxyz0123456789ABCD'}`;
    const v = montarVersao([[lida(longo, 'texto_curto'), lida(longo, 'texto_curto')]], medidaFalsa) as VersaoComMarca;
    const [primeiro, segundo] = comuns(v).map((p) => p.codigo);
    expect(primeiro).toHaveLength(40);
    expect(primeiro.startsWith('Q9_')).toBe(true);
    expect(segundo).toHaveLength(40);
    expect(segundo.endsWith('_2')).toBe(true);
    expect(segundo).not.toBe(primeiro);
    expect(v.numeracaoOriginal).toBe(true);
  });

  // @trace RN-049, RN-058, RF-019
  it('sem numeração e sem código aproveitável, o fallback P<página>_<posição> continua; marca false', () => {
    const v = montarVersao([[lida('???', 'texto_curto')]], medidaFalsa) as VersaoComMarca;
    expect(comuns(v).map((p) => p.codigo)).toEqual(['P1_1']);
    expect(v.numeracaoOriginal).toBe(false);
  });
});

describe('RN-058 — montarVersaoAntiga (papel antigo) com a numeração do original', () => {
  // @trace RN-058, RN-049, DEC-181, DEC-190, RF-019
  it('códigos numerados na página do original, campos reconhecidos com o código da tabela e numeracaoOriginal true', () => {
    const v = montarVersaoAntiga([
      [lida('3) Você fuma?', 'sim_nao'), lida('1) Nome do entrevistado', 'texto_curto', { campo_padrao: 'nome' })],
    ]) as VersaoComMarca;
    const fuma = v.perguntas.find((p) => p.codigo === 'Q3_VOCE_FUMA')!;
    expect(fuma).toMatchObject({ enunciado: '3) Você fuma?', pagina: 1 });
    const nome = v.perguntas.find((p) => p.codigo === 'NOME')!;
    expect(nome).toMatchObject({ enunciado: '1) Nome do entrevistado', pagina: 1, campo_respondente: 'nome' });
    expect(v.numeracaoOriginal).toBe(true);
    expect(v.lidas).toBe(2);
  });

  // @trace RN-058, RN-049, DEC-181, RF-019
  it('papel antigo sem numeração mantém os códigos de hoje e a marca false', () => {
    const v = montarVersaoAntiga([[lida('Você fuma?', 'sim_nao')]]) as VersaoComMarca;
    expect(v.perguntas.some((p) => p.codigo === 'VOCE_FUMA')).toBe(true);
    expect(v.numeracaoOriginal).toBe(false);
  });
});

// ─────────────── cobertura do restante do módulo para a mutação (DEC-052) ───────────────
// Regressão das regras já aprovadas (RN-049, RN-050, RN-047, DEC-143, DEC-197), conferidas
// aqui como funções puras porque a mutação do nível ELEVADO muta o arquivo inteiro.

describe('RN-037/RN-049 — validarEstrutura: a saída do extrator contra o formato', () => {
  const valida = { perguntas: [{ enunciado: 'Você fuma?', tipo: 'sim_nao' }] };

  // @trace RN-049, RN-037
  it('saída mínima aceita devolve as perguntas sem as chaves ausentes', () => {
    expect(validarEstrutura(valida)).toEqual({ perguntas: [{ enunciado: 'Você fuma?', tipo: 'sim_nao' }] });
  });

  // @trace RN-049, RN-037
  it('saída completa preserva opções, complementos, linhas, faixa e campo_padrao', () => {
    const completa = {
      perguntas: [
        {
          enunciado: '3) Você fuma?',
          tipo: 'escolha_unica',
          opcoes: ['Sim', 'Não'],
          opcoes_com_complemento: ['Não'],
          linhas: ['L1'],
          faixa: { min: 0, max: 10 },
          campo_padrao: 'nome',
        },
      ],
    };
    expect(validarEstrutura(completa)).toEqual(completa);
    expect(validarEstrutura({ perguntas: [{ enunciado: 'x', tipo: 'texto_curto', faixa: null, campo_padrao: null }] })).toEqual({
      perguntas: [{ enunciado: 'x', tipo: 'texto_curto', faixa: null, campo_padrao: null }],
    });
  });

  // @trace RN-049, RN-037
  it.each([
    [null, 'sem lista de perguntas'],
    [42, 'sem lista de perguntas'],
    [{}, 'sem lista de perguntas'],
    [{ perguntas: {} }, 'sem lista de perguntas'],
    [{ perguntas: [null] }, 'pergunta não é objeto'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'texto_curto', extra: 1 }] }, 'propriedade fora do formato'],
    [{ perguntas: [{ enunciado: 1, tipo: 'texto_curto' }] }, 'enunciado não é texto'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'foo' }] }, 'tipo fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 3 }] }, 'tipo fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'escolha_unica', opcoes: [1] }] }, 'opções fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'escolha_unica', opcoes: 'Sim' }] }, 'opções fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'escolha_unica', opcoes_com_complemento: [2] }] }, 'opções com complemento fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'matriz', linhas: [{}] }] }, 'linhas fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'escala', faixa: { min: 0 } }] }, 'faixa fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'escala', faixa: { min: 'a', max: 1 } }] }, 'faixa fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'escala', faixa: { min: 0, max: 1, extra: 2 } }] }, 'faixa fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'escala', faixa: { min: Number.NaN, max: 1 } }] }, 'faixa fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'escala', faixa: 7 }] }, 'faixa fora do formato'],
    [{ perguntas: [{ enunciado: 'x', tipo: 'texto_curto', campo_padrao: 'outro' }] }, 'campo_padrao fora do formato'],
  ] as [unknown, string][])('desvio %j → erro "%s"', (bruto, erro) => {
    expect(validarEstrutura(bruto)).toEqual({ erro });
  });

  // @trace RN-049, RN-037
  it.each([...TIPOS_PERGUNTA, 'desconhecido'])('tipo %s é aceito', (tipo) => {
    expect(validarEstrutura({ perguntas: [{ enunciado: 'x', tipo }] })).toEqual({ perguntas: [{ enunciado: 'x', tipo }] });
  });

  // @trace RN-049, DEC-144, DEC-149
  it.each([...CAMPOS_LIDOS])('campo_padrao %s é aceito', (campo) => {
    expect(validarEstrutura({ perguntas: [{ enunciado: 'x', tipo: 'texto_curto', campo_padrao: campo }] })).toEqual({
      perguntas: [{ enunciado: 'x', tipo: 'texto_curto', campo_padrao: campo }],
    });
  });
});

describe('RN-049 — transformação T e ajustes da pergunta lida', () => {
  // @trace RN-049, RN-018, RN-019
  it.each([
    ['Você fuma?', true, 'Voce_fuma'],
    ['3) Você fuma?', true, 'Voce_fuma'],
    ['3) Você fuma?', false, '3_Voce_fuma'],
    ['12- Ação', true, 'Acao'],
    ['Ações praticadas', true, 'Acoes_praticadas'],
    ['  Olá, mundo!  ', true, 'Ola_mundo'],
    ['___', true, ''],
    ['abc_def', false, 'abc_def'],
    ['a'.repeat(50), true, 'a'.repeat(40)],
    [`${'a'.repeat(39)}_b`, true, 'a'.repeat(39)],
  ])('transformar(%j, %s) → %s', (texto, enunciado, esperado) => {
    expect(transformar(texto, enunciado)).toBe(esperado);
  });

  const longo = 'Pergunta muito longa sobre hábitos '.repeat(70); // 2450 caracteres
  const rotuloLongo = 'Opção comprida '.repeat(20); // 300 caracteres

  // @trace RN-049, RN-047
  it('tabela de ajustes: descartada, tipo_incerto, texto_cortado; sim_nao e nenhuma_das_anteriores sem aviso', () => {
    const v = montarVersao(
      [
        [
          lida('', 'texto_curto'), // 1
          lida('Renda mensal', 'desconhecido'), // 2
          lida('Religião', 'escolha_unica', { opcoes: [] }), // 3
          lida('Sintomas na semana', 'matriz', { linhas: ['Dor'], opcoes: [] }), // 4
          lida('Dor de zero a dez', 'escala'), // 5
          lida('Nota para o bairro', 'escala', { faixa: { min: 0, max: 10 } }), // 6
          lida(longo, 'texto_livre'), // 7
        ],
        [
          lida('Cor preferida', 'escolha_unica', { opcoes: ['Azul', '', 'Verde'] }), // 1
          lida('Bebidas', 'multipla_escolha', { opcoes: ['Café', 'Nenhuma das anteriores'] }), // 2
          lida('Tem filhos?', 'sim_nao', { opcoes: ['Yes', 'No', 'Talvez'] }), // 3
          lida('Lazer', 'escolha_unica', { opcoes: [rotuloLongo, 'Cinema'] }), // 4
        ],
      ],
      medidaFalsa,
    );
    expect(v.avisos).toEqual([
      { pagina: 1, posicao: 1, motivo: 'descartada' },
      { pagina: 1, posicao: 2, motivo: 'tipo_incerto' },
      { pagina: 1, posicao: 3, motivo: 'tipo_incerto' },
      { pagina: 1, posicao: 4, motivo: 'tipo_incerto' },
      { pagina: 1, posicao: 5, motivo: 'tipo_incerto' },
      { pagina: 1, posicao: 7, motivo: 'texto_cortado' },
      { pagina: 2, posicao: 1, motivo: 'tipo_incerto' },
      { pagina: 2, posicao: 4, motivo: 'texto_cortado' },
    ]);
    const p = (codigo: string) => v.perguntas.find((x) => x.codigo === codigo)!;
    expect(p('RENDA_MENSAL').tipo).toBe('texto_curto');
    expect(p('RELIGIAO').tipo).toBe('texto_curto');
    expect(p('SINTOMAS_NA_SEMANA').tipo).toBe('texto_curto');
    expect(p('DOR_DE_ZERO_A_DEZ').tipo).toBe('numero');
    expect(p('DOR_DE_ZERO_A_DEZ').valor_min ?? null).toBeNull();
    expect(p('NOTA_PARA_O_BAIRRO')).toMatchObject({ tipo: 'escala', valor_min: 0, valor_max: 10 });
    const cortada = v.perguntas.find((x) => x.enunciado.startsWith('Pergunta muito longa'))!;
    expect(cortada.enunciado).toBe(longo.slice(0, 2000));
    expect(cortada.codigo).toBe('PERGUNTA_MUITO_LONGA_SOBRE_HABITOS_PERGU');
    expect(p('COR_PREFERIDA').opcoes!.map((o) => o.codigo)).toEqual(['azul', 'verde']);
    expect(p('BEBIDAS').opcoes!.map((o) => o.codigo)).toEqual(['cafe', 'nenhuma_das_anteriores']);
    expect(p('TEM_FILHOS').opcoes!.map((o) => o.codigo)).toEqual(['sim', 'nao']);
    expect(p('LAZER').opcoes![0].rotulo).toBe(rotuloLongo.slice(0, 200));
    expect(v.perguntas).toHaveLength(5 + 6 + 4);
  });

  // @trace RN-049, RN-018, RN-019
  it('sem código aproveitável: P<página>_<posição>, opcao_<n> e linha_<n>; repetidos ganham sufixo', () => {
    const v = montarVersao(
      [
        [lida('Pressão alta?', 'sim_nao')],
        [
          lida('???', 'escolha_unica', { opcoes: ['***', 'Sim', 'sim', 'SIM'] }),
          lida('Avaliação', 'matriz', { linhas: ['---', 'Água', 'agua'], opcoes: ['Boa', 'Ruim'] }),
        ],
      ],
      medidaFalsa,
    );
    const p = (codigo: string) => v.perguntas.find((x) => x.codigo === codigo)!;
    expect(p('P2_1').opcoes!.map((o) => o.codigo)).toEqual(['opcao_1', 'sim', 'sim_2', 'sim_3']);
    expect(p('AVALIACAO').linhas!.map((l) => l.codigo)).toEqual(['linha_1', 'agua', 'agua_2']);
    expect(p('AVALIACAO').opcoes!.map((o) => o.codigo)).toEqual(['boa', 'ruim']);
  });

  // @trace RN-049, RN-050, DEC-147
  it('pergunta comum cujo enunciado gera um código reservado ganha sufixo; a reconhecida fica com o código da tabela', () => {
    const v = montarVersao(
      [[lida('Nome', 'texto_curto'), lida('CPF', 'texto_curto'), lida('Nome', 'texto_curto', { campo_padrao: 'nome' })]],
      medidaFalsa,
    );
    expect(v.perguntas.find((x) => x.codigo === 'NOME')).toMatchObject({ campo_respondente: 'nome' });
    expect(comuns(v).map((x) => x.codigo)).toEqual(['NOME_2', 'CPF_2']);
    expect(v.perguntas.find((x) => x.codigo === 'CPF_2')!.campo_respondente ?? null).toBeNull();
  });

  // @trace RN-049, DEC-197, RN-047
  it('opção com complemento: rótulo limpo e com_complemento; nenhuma_das_anteriores nunca leva complemento', () => {
    const v = montarVersao(
      [[
        lida('Outros bens?', 'escolha_unica', { opcoes: ['Carro', 'Outros: ______'], opcoes_com_complemento: ['Outros: ______'] }),
        lida('Nada?', 'multipla_escolha', { opcoes: ['Nenhuma das anteriores: ____'], opcoes_com_complemento: ['Nenhuma das anteriores: ____'] }),
      ]],
      medidaFalsa,
    );
    const outros = v.perguntas.find((x) => x.codigo === 'OUTROS_BENS')!;
    expect(outros.opcoes).toEqual([
      { codigo: 'carro', rotulo: 'Carro', ordem: 1 },
      { codigo: 'outros', rotulo: 'Outros', ordem: 2, com_complemento: true },
    ]);
    const nada = v.perguntas.find((x) => x.codigo === 'NADA')!;
    expect(nada.opcoes).toEqual([{ codigo: 'nenhuma_das_anteriores', rotulo: 'Nenhuma das anteriores', ordem: 1 }]);
  });

  // @trace RN-049, RN-050, DEC-144
  it('campo reconhecido recebe o tipo da tabela; opções lidas são descartadas sem aviso; enunciado vazio vira o padrão; repetido vira comum com aviso', () => {
    const v = montarVersao(
      [[
        lida('Documento (CPF)', 'escolha_unica', { opcoes: ['Sim', 'Não'], campo_padrao: 'cpf' }),
        lida('', 'texto_curto', { campo_padrao: 'local_aplicacao' }),
        lida('Nome do entrevistado', 'texto_curto', { campo_padrao: 'nome' }),
        lida('Nome social', 'texto_curto', { campo_padrao: 'nome' }),
      ]],
      medidaFalsa,
    );
    expect(v.avisos).toEqual([{ pagina: 1, posicao: 4, motivo: 'campo_repetido' }]);
    const p = (codigo: string) => v.perguntas.find((x) => x.codigo === codigo)!;
    expect(p('CPF')).toMatchObject({ enunciado: 'Documento (CPF)', tipo: 'cpf', campo_respondente: 'cpf', obrigatorio: true });
    expect(p('CPF').opcoes ?? []).toEqual([]);
    expect(p('LOCAL_APLICACAO')).toMatchObject({ enunciado: 'Local da aplicação', tipo: 'texto_curto' });
    expect(p('NOME')).toMatchObject({ enunciado: 'Nome do entrevistado', campo_respondente: 'nome' });
    expect(p('NOME_SOCIAL')).toMatchObject({ enunciado: 'Nome social', sensibilidade: 'saude' });
    expect(p('NOME_SOCIAL').campo_respondente ?? null).toBeNull();
  });

  // @trace DEC-149, DEC-152, RN-047
  it('endereço e aplicador reconhecidos: texto_curto, identificacao e opcionais; sem injeção quando faltam', () => {
    const v = montarVersao(
      [[
        lida('Endereço completo', 'texto_livre', { campo_padrao: 'endereco' }),
        lida('Entrevistador', 'escolha_unica', { opcoes: ['Ana', 'Rosa'], campo_padrao: 'aplicador' }),
      ]],
      medidaFalsa,
    );
    const p = (codigo: string) => v.perguntas.find((x) => x.codigo === codigo)!;
    expect(p('ENDERECO')).toMatchObject({ enunciado: 'Endereço completo', tipo: 'texto_curto', campo_respondente: 'endereco', sensibilidade: 'identificacao', obrigatorio: false });
    expect(p('APLICADOR')).toMatchObject({ tipo: 'texto_curto', campo_aplicacao: 'aplicador', sensibilidade: 'identificacao', obrigatorio: false });
    expect(p('APLICADOR').opcoes ?? []).toEqual([]);
    const sem = montarVersao([[lida('Tem plano de saúde?', 'sim_nao')]], medidaFalsa);
    expect(sem.perguntas.map((x) => x.codigo)).not.toContain('ENDERECO');
    expect(sem.perguntas.map((x) => x.codigo)).not.toContain('APLICADOR');
  });

  // @trace RN-049, DEC-143
  it('distribuição pela altura: pergunta mais alta que a página inteira sai com aviso nao_cabe; as demais viram a página quando não cabem', () => {
    const alta: Medida = { altura: () => 300, espaco: 19, topo: 741.89, limiteInferior: (pagina) => (pagina === 1 ? 260 : 120) };
    const v = montarVersao([[lida('Um', 'texto_curto'), lida('Dois', 'texto_curto'), lida('Três', 'texto_curto')]], alta);
    expect(comuns(v).map((x) => x.pagina)).toEqual([2, 2, 3]);
    expect(comuns(v).map((x) => x.ordem)).toEqual([6, 7, 8]);
    expect(v.avisos).toEqual([]);

    const gigante: Medida = { altura: () => 700, espaco: 19, topo: 741.89, limiteInferior: (pagina) => (pagina === 1 ? 260 : 120) };
    const sem = montarVersao([[lida('Enorme', 'matriz', { linhas: ['L'], opcoes: ['C'] })]], gigante);
    expect(sem.avisos).toEqual([{ pagina: 1, posicao: 1, motivo: 'nao_cabe' }]);
    expect(sem.perguntas).toHaveLength(5);
  });
});

describe('RN-050/DEC-181 — montarVersaoAntiga: posição do original e injeção com nao_consta', () => {
  // @trace DEC-181, DEC-190, DEC-195, RN-050, DEC-179
  it('campos que faltam são injetados na página 1 com nao_consta (salvo NOME); as perguntas ficam na página do original, sem nenhuma_das_anteriores', () => {
    const v = montarVersaoAntiga([[], [lida('Pressão alta?', 'sim_nao'), lida('Bens', 'multipla_escolha', { opcoes: ['Carro'] })]]);
    const p = (codigo: string) => v.perguntas.find((x) => x.codigo === codigo)!;
    expect(p('NOME').pagina).toBe(1);
    expect(p('NOME').nao_consta ?? false).toBe(false);
    for (const codigo of ['DATA_NASCIMENTO', 'CPF', 'DATA_APLICACAO', 'LOCAL_APLICACAO']) {
      expect(p(codigo), codigo).toMatchObject({ pagina: 1, nao_consta: true });
    }
    expect(p('PRESSAO_ALTA')).toMatchObject({ pagina: 2, enunciado: 'Pressão alta?' });
    expect(p('BENS').opcoes!.map((o) => o.codigo)).toEqual(['carro']);
    expect(v.lidas).toBe(2);
  });
});
