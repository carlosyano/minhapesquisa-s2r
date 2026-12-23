// Montagem da versão importada (RN-049, RN-050, DEC-138, DEC-139, DEC-143, DEC-144, DEC-149) como
// funções puras: validação da saída do extrator, ajustes com aviso, campos padronizados, códigos
// pela transformação T e distribuição pela altura do PDF. Nada aqui conhece banco nem provedor.

import { CAMPOS_RN050, CODIGOS_RESERVADOS, padronizar, semColisao, type CampoPadrao } from './campos-padrao.js';
import { OPCOES_SIM_NAO, type OpcaoEntrada, type PerguntaEntrada } from './formularios.js';

const TIPOS_PERGUNTA_DEF = {
  escolha_unica: null,
  multipla_escolha: null,
  escala: null,
  matriz: null,
  numero: null,
  data: null,
  sim_nao: null,
  cpf: null,
  texto_curto: null,
  texto_livre: null,
} as const;
export type TipoPergunta = keyof typeof TIPOS_PERGUNTA_DEF;
export const TIPOS_PERGUNTA: readonly TipoPergunta[] = Object.keys(TIPOS_PERGUNTA_DEF) as TipoPergunta[];

const CAMPOS_LIDOS_DEF = {
  nome: null,
  data_nascimento: null,
  cpf: null,
  data_aplicacao: null,
  local_aplicacao: null,
  endereco: null,
  aplicador: null,
} as const;
export type CampoLido = keyof typeof CAMPOS_LIDOS_DEF;
export const CAMPOS_LIDOS: readonly CampoLido[] = Object.keys(CAMPOS_LIDOS_DEF) as CampoLido[];

/** Uma pergunta como o extrator a devolve: só o que está impresso (RN-049). */
export interface PerguntaLida {
  enunciado: string;
  /** Um dos 10 tipos do ENT-007 ou `desconhecido`. */
  tipo: string;
  opcoes?: string[];
  /** Opções (pelo texto de `opcoes`) impressas com um espaço para escrever ao lado, como "Outros: ____" (DEC-197). */
  opcoes_com_complemento?: string[];
  linhas?: string[];
  faixa?: { min: number; max: number } | null;
  campo_padrao?: CampoLido | null;
}

export type MotivoAviso = 'descartada' | 'tipo_incerto' | 'texto_cortado' | 'campo_repetido' | 'nao_cabe';

export interface Aviso {
  pagina: number;
  /** Ordem da pergunta na página do original, a partir de 1. */
  posicao: number;
  motivo: MotivoAviso;
}

const LIMITE_ENUNCIADO = 2000;
const LIMITE_ROTULO = 200;
const LIMITE_CODIGO = 40;

// ───────────────────────────── validação da saída (RN-037) ─────────────────────────────

const ehTextos = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const ehNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Confere a saída do extrator contra o formato da RN-049. Devolve a mensagem do primeiro desvio
 * (texto fixo, nunca conteúdo lido) ou as perguntas: qualquer desvio é falha da chamada.
 */
export function validarEstrutura(bruto: unknown): { perguntas: PerguntaLida[] } | { erro: string } {
  if (!bruto || typeof bruto !== 'object' || !Array.isArray((bruto as { perguntas?: unknown }).perguntas)) return { erro: 'sem lista de perguntas' };
  const perguntas: PerguntaLida[] = [];
  for (const item of (bruto as { perguntas: unknown[] }).perguntas) {
    if (!item || typeof item !== 'object') return { erro: 'pergunta não é objeto' };
    const { enunciado, tipo, opcoes, opcoes_com_complemento, linhas, faixa, campo_padrao, ...extra } = item as Record<string, unknown>;
    if (Object.keys(extra).length) return { erro: 'propriedade fora do formato' };
    if (typeof enunciado !== 'string') return { erro: 'enunciado não é texto' };
    if (typeof tipo !== 'string' || !(tipo === 'desconhecido' || (TIPOS_PERGUNTA as readonly string[]).includes(tipo))) return { erro: 'tipo fora do formato' };
    if (opcoes !== undefined && !ehTextos(opcoes)) return { erro: 'opções fora do formato' };
    if (opcoes_com_complemento !== undefined && !ehTextos(opcoes_com_complemento)) return { erro: 'opções com complemento fora do formato' };
    if (linhas !== undefined && !ehTextos(linhas)) return { erro: 'linhas fora do formato' };
    if (faixa !== undefined && faixa !== null) {
      const f = faixa as Record<string, unknown>;
      if (typeof faixa !== 'object' || !ehNumero(f.min) || !ehNumero(f.max) || Object.keys(f).length !== 2) return { erro: 'faixa fora do formato' };
    }
    if (campo_padrao !== undefined && campo_padrao !== null && !(CAMPOS_LIDOS as readonly string[]).includes(campo_padrao as string)) return { erro: 'campo_padrao fora do formato' };
    perguntas.push({
      enunciado,
      tipo,
      ...(opcoes !== undefined ? { opcoes: opcoes as string[] } : {}),
      ...(opcoes_com_complemento !== undefined ? { opcoes_com_complemento: opcoes_com_complemento as string[] } : {}),
      ...(linhas !== undefined ? { linhas: linhas as string[] } : {}),
      ...(faixa !== undefined ? { faixa: faixa as PerguntaLida['faixa'] } : {}),
      ...(campo_padrao !== undefined ? { campo_padrao: campo_padrao as CampoLido | null } : {}),
    });
  }
  return { perguntas };
}

// ───────────────────────────── transformação T ─────────────────────────────

/**
 * Transformação T da RN-049: sem a numeração do início (só no enunciado), sem acentos, cada
 * sequência fora de A-Z e 0-9 vira `_`, sem `_` nas pontas, cortado em 40.
 */
export function transformar(texto: string, enunciado: boolean): string {
  const s = enunciado ? texto.replace(/^\s*\d+[.)-]/, '') : texto;
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, LIMITE_CODIGO)
    .replace(/_+$/, '');
}

/** Numeração impressa no início do enunciado (RN-058, item 1): letra não é numeração. */
const NUMERACAO = /^\s*(\d+)[.)-]/;

/** Diz se algum enunciado começa com a numeração do original (RN-058, item 3). */
export function temNumeracao(enunciados: readonly string[]): boolean {
  return enunciados.some((e) => NUMERACAO.test(e));
}

/**
 * Código da pergunta (RN-058, item 2): com numeração impressa, `Q` + dígitos + `_` + T do resto,
 * cortado em 40 e sem `_` no fim; com o resto vazio, só `Q` + dígitos; sem numeração, a T da RN-049.
 */
export function codigoPergunta(enunciado: string): string {
  const m = NUMERACAO.exec(enunciado);
  if (!m) return transformar(enunciado, true);
  const resto = transformar(enunciado.slice(m[0].length), false);
  const codigo = resto ? `Q${m[1]}_${resto}` : `Q${m[1]}`;
  return codigo.slice(0, LIMITE_CODIGO).replace(/_+$/, '');
}

// ───────────────────────────── montagem ─────────────────────────────

/** Campos que a importação reconhece além dos 5 da RN-050 (DEC-149, DEC-152); não são obrigatórios nem injetados. */
const CAMPOS_DEC149: Record<'endereco' | 'aplicador', CampoPadrao> = {
  endereco: { codigo: 'ENDERECO', tipo: 'texto_curto', enunciado: 'Endereço do respondente', campo_respondente: 'endereco', campo_aplicacao: null, sensibilidade: 'identificacao' },
  aplicador: { codigo: 'APLICADOR', tipo: 'texto_curto', enunciado: 'Nome do aplicador', campo_respondente: null, campo_aplicacao: 'aplicador', sensibilidade: 'identificacao' },
};

const campoDe = (c: CampoLido): CampoPadrao =>
  c === 'endereco' || c === 'aplicador' ? CAMPOS_DEC149[c] : CAMPOS_RN050.find((x) => (x.campo_respondente ?? x.campo_aplicacao) === c)!;

/** Pergunta comum depois dos ajustes da tabela, ainda sem código, ordem nem página. */
interface Ajustada {
  pagina: number;
  posicao: number;
  enunciado: string;
  tipo: string;
  opcoes: string[];
  /** Rótulos (já limpos) das opções com complemento (DEC-197). */
  complementos?: string[];
  linhas: string[];
  faixa: { min: number; max: number } | null;
  /** Campo da DEC-149 reconhecido (endereço ou aplicador), que fica entre as comuns. */
  campo: CampoPadrao | null;
}

/** Medida da altura do bloco no PDF e base de cada página (DEC-143), do módulo de layout. */
export interface Medida {
  altura(p: PerguntaEntrada, opcoes?: { semOrdem?: boolean }): number;
  /** Espaço vertical entre blocos (DEC-219). */
  espaco: number;
  /** Topo da área das perguntas, igual em todas as páginas. */
  topo: number;
  limiteInferior(pagina: number): number;
}

export interface VersaoImportada {
  perguntas: PerguntaEntrada[];
  avisos: Aviso[];
  /** Perguntas lidas que entraram na versão (as reconhecidas contam; as injetadas não). */
  lidas: number;
  /** Alguma pergunta lida tinha numeração impressa no início (RN-058, item 3). */
  numeracaoOriginal: boolean;
}

function cortar(texto: string, limite: number, aviso: () => void): string {
  if (texto.length <= limite) return texto;
  aviso();
  return texto.slice(0, limite);
}

function faixaValida(f: PerguntaLida['faixa']): { min: number; max: number } | null {
  return f && ehNumero(f.min) && ehNumero(f.max) && f.min <= f.max ? { min: f.min, max: f.max } : null;
}

/** Ajustes da tabela da RN-049 para uma pergunta comum; `null` quando descartada. */
function ajustar(q: PerguntaLida, pagina: number, posicao: number, avisar: (m: MotivoAviso) => void): Ajustada | null {
  const enunciado = q.enunciado.trim();
  if (!enunciado) {
    avisar('descartada');
    return null;
  }
  const rotulos = (lista: string[] | undefined) => {
    const saida: string[] = [];
    for (const r of lista ?? []) {
      if (!r.trim()) avisar('tipo_incerto');
      else saida.push(cortar(r.trim(), LIMITE_ROTULO, () => avisar('texto_cortado')));
    }
    return saida;
  };
  let tipo = q.tipo;
  if (!(TIPOS_PERGUNTA as readonly string[]).includes(tipo)) {
    avisar('tipo_incerto');
    tipo = 'texto_curto';
  }
  let opcoes: string[] = [];
  let complementos: string[] = [];
  let linhas: string[] = [];
  let faixa: Ajustada['faixa'] = null;
  if (tipo === 'escolha_unica' || tipo === 'multipla_escolha') {
    // Opção com complemento: o rótulo sem a linha de escrever e sem os dois-pontos do fim (RN-049, DEC-197).
    const marcadas = new Set((q.opcoes_com_complemento ?? []).map((r) => r.trim()));
    const limpar = (r: string) => (marcadas.has(r.trim()) ? r.replace(/[\s:_.…]+$/u, '') : r);
    opcoes = rotulos(q.opcoes?.map(limpar));
    complementos = rotulos(q.opcoes?.filter((r) => marcadas.has(r.trim())).map(limpar));
    if (!opcoes.length) avisar('tipo_incerto');
    if (!opcoes.length) tipo = 'texto_curto';
  } else if (tipo === 'matriz') {
    linhas = rotulos(q.linhas);
    opcoes = rotulos(q.opcoes);
    if (!linhas.length || !opcoes.length) {
      avisar('tipo_incerto');
      tipo = 'texto_curto';
      linhas = [];
      opcoes = [];
    }
  } else if (tipo === 'escala' || tipo === 'numero') {
    faixa = faixaValida(q.faixa);
    if (tipo === 'escala' && !faixa) {
      avisar('tipo_incerto');
      tipo = 'numero';
    }
  }
  return {
    pagina,
    posicao,
    enunciado: cortar(enunciado, LIMITE_ENUNCIADO, () => avisar('texto_cortado')),
    tipo,
    opcoes,
    ...(tipo === 'escolha_unica' || tipo === 'multipla_escolha' ? { complementos } : {}),
    linhas,
    faixa,
    campo: null,
  };
}

/**
 * Opções ou linhas com códigos pela transformação T, únicos na pergunta (RN-019); a opção com
 * complemento leva a marca, salvo `nenhuma_das_anteriores` (RN-047).
 */
function itens(rotulos: string[], prefixo: 'opcao' | 'linha', complementos: readonly string[] = []): OpcaoEntrada[] {
  const usados = new Set<string>();
  return rotulos.map((rotulo, i) => {
    const codigo = semColisao(transformar(rotulo, false).toLowerCase() || `${prefixo}_${i + 1}`, usados);
    const com = complementos.includes(rotulo) && codigo !== 'nenhuma_das_anteriores';
    return { codigo, rotulo, ordem: i + 1, ...(com ? { com_complemento: true } : {}) };
  });
}

/**
 * Monta a versão 1 a partir das páginas lidas, na ordem do envio (RN-049): ajustes com aviso,
 * passo 1 (RN-050 e DEC-149), códigos (passo 2), sensibilidade `saude` sem regras de salto (passo 3)
 * e distribuição pelas páginas do PDF (passo 4).
 */
export function montarVersao(paginas: readonly (readonly PerguntaLida[])[], medida: Medida): VersaoImportada {
  const { avisos, reconhecidas, comuns } = lerPaginas(paginas, false);
  const numeracaoOriginal = temNumeracao(paginas.flat().map((q) => q.enunciado).filter((e) => e.trim() !== ''));
  const opcoesMedida = { semOrdem: numeracaoOriginal };

  // Passo 1: os 5 campos, reconhecidos (com o enunciado do original) ou injetados.
  const cinco = CAMPOS_RN050.map((c, i) => {
    const lida = [...reconhecidas.entries()].find(([k]) => campoDe(k) === c)?.[1];
    // O passo 1 não passa pela tabela de ajustes: sem aviso, como as opções descartadas.
    const enunciado = lida?.enunciado.trim().slice(0, LIMITE_ENUNCIADO) || c.enunciado;
    return padronizar({ codigo: c.codigo, tipo: c.tipo, enunciado, ordem: i + 1, pagina: 1 }, c);
  });

  // Passo 4 (com a medida da DEC-143): os 5 no início da página 1; as demais na ordem do original.
  let pagina = 1;
  let y = medida.topo;
  for (const p of cinco) y -= medida.altura(p, opcoesMedida) + medida.espaco;
  const usados = new Set([...CODIGOS_RESERVADOS, ...comuns.flatMap((p) => (p.campo ? [p.campo.codigo] : []))]);
  const perguntas: PerguntaEntrada[] = [...cinco];
  for (const a of comuns) {
    const base = comoEntrada(a, perguntas.length + 1, pagina);
    const altura = medida.altura(base, opcoesMedida);
    if (altura > medida.topo - medida.limiteInferior(2)) {
      avisos.push({ pagina: a.pagina, posicao: a.posicao, motivo: 'nao_cabe' });
      continue;
    }
    if (y - altura < medida.limiteInferior(pagina)) {
      pagina += 1;
      y = medida.topo;
    }
    y -= altura + medida.espaco;
    // Passo 2: códigos pela RN-058, com sufixo quando já usados (inclusive os reservados).
    if (!a.campo) base.codigo = semColisao(codigoPergunta(a.enunciado).toUpperCase() || `P${a.pagina}_${a.posicao}`, usados);
    perguntas.push({ ...base, pagina });
  }

  avisos.sort((x, z) => x.pagina - z.pagina || x.posicao - z.posicao);
  return { perguntas, avisos, lidas: reconhecidas.size + perguntas.length - cinco.length - comuns.filter((p) => p.campo).length, numeracaoOriginal };
}

/**
 * Versão 1 de papel antigo (DEC-181, DEC-190): cada pergunta, inclusive os campos reconhecidos, fica
 * na página e na posição do original, sem a medida da DEC-143; os campos da RN-050 que faltam são
 * injetados no início da página 1, na ordem da tabela, com `nao_consta` (salvo o NOME, DEC-179).
 */
export function montarVersaoAntiga(paginas: readonly (readonly PerguntaLida[])[]): VersaoImportada {
  const { avisos, reconhecidas, comuns } = lerPaginas(paginas, true);
  const numeracaoOriginal = temNumeracao(paginas.flat().map((q) => q.enunciado).filter((e) => e.trim() !== ''));
  const presentes = new Set([...reconhecidas.keys()].map(campoDe));
  const injetadas = CAMPOS_RN050.filter((c) => !presentes.has(c)).map((c, i) => ({
    ...padronizar({ codigo: c.codigo, tipo: c.tipo, enunciado: c.enunciado, ordem: i + 1, pagina: 1 }, c),
    ...(c.codigo === 'NOME' ? {} : { nao_consta: true }),
  }));
  const usados = new Set([...CODIGOS_RESERVADOS, ...comuns.flatMap((p) => (p.campo ? [p.campo.codigo] : []))]);
  const perguntas: PerguntaEntrada[] = [...injetadas];
  for (const a of comuns) {
    const base = comoEntrada(a, perguntas.length + 1, a.pagina, false); // sem "nenhuma das anteriores" (DEC-195)
    if (!a.campo) base.codigo = semColisao(codigoPergunta(a.enunciado).toUpperCase() || `P${a.pagina}_${a.posicao}`, usados);
    perguntas.push(base);
  }
  avisos.sort((x, z) => x.pagina - z.pagina || x.posicao - z.posicao);
  return { perguntas, avisos, lidas: reconhecidas.size + comuns.filter((p) => !p.campo).length, numeracaoOriginal };
}

/** Pergunta ajustada no formato de entrada do conteúdo, ainda sem o código das comuns. */
function comoEntrada(a: Ajustada, ordem: number, pagina: number, comNenhuma = true): PerguntaEntrada {
  const ehRn050 = !!a.campo && CAMPOS_RN050.includes(a.campo);
  const base: PerguntaEntrada = a.campo
    ? // Endereço e aplicador são opcionais no formulário (DEC-152).
      { ...padronizar({ codigo: a.campo.codigo, tipo: a.tipo, enunciado: a.enunciado, ordem, pagina }, a.campo), ...(ehRn050 ? {} : { obrigatorio: false }) }
    : {
        codigo: '',
        tipo: a.tipo,
        enunciado: a.enunciado,
        ordem,
        pagina,
        sensibilidade: 'saude', // DEC-138
        ...(a.opcoes.length ? { opcoes: itens(a.opcoes, 'opcao', a.complementos) } : {}),
        ...(a.linhas.length ? { linhas: itens(a.linhas, 'linha') } : {}),
        ...(a.faixa ? { valor_min: a.faixa.min, valor_max: a.faixa.max } : {}),
      };
  if (comNenhuma && base.tipo === 'multipla_escolha' && !base.opcoes!.some((o) => o.codigo === 'nenhuma_das_anteriores')) {
    base.opcoes = [...base.opcoes!, { codigo: 'nenhuma_das_anteriores', rotulo: 'Nenhuma das anteriores', ordem: base.opcoes!.length + 1 }];
  }
  if (base.tipo === 'sim_nao') base.opcoes = OPCOES_SIM_NAO.map((o) => ({ ...o })); // opções fixas sim e nao (RN-047)
  return base;
}

export interface TrechoUnido {
  q: PerguntaLida;
  pagina: number;
  posicao: number;
}

const temRotuloNaoVazio = (lista?: string[]): boolean => (lista ?? []).some((r) => r.trim() !== '');
const temFaixa = (f: PerguntaLida['faixa']): boolean => f !== undefined && f !== null;

/** Diz se o trecho traz o conteúdo que caracteriza uma continuação (RN-060, ADR-005). */
function ehConteudoDeContinuacao(q: PerguntaLida): boolean {
  return temRotuloNaoVazio(q.opcoes) || temRotuloNaoVazio(q.linhas) || temFaixa(q.faixa);
}

/** Une um trecho de continuação ao alvo, sem mutar nenhum dos dois (RN-060, ADR-003, AME-005). */
function unirTrecho(alvo: PerguntaLida, trecho: PerguntaLida): PerguntaLida {
  const juntar = (a?: string[], b?: string[]): string[] | undefined =>
    a === undefined && b === undefined ? undefined : [...(a ?? []), ...(b ?? [])];
  const alvoTemOpcoes = (alvo.opcoes ?? []).length > 0;
  const trechoTemOpcoes = (trecho.opcoes ?? []).length > 0;
  const tipo = !alvoTemOpcoes && trechoTemOpcoes ? trecho.tipo : alvo.tipo;
  const opcoes = juntar(alvo.opcoes, trecho.opcoes);
  const opcoes_com_complemento = juntar(alvo.opcoes_com_complemento, trecho.opcoes_com_complemento);
  const linhas = juntar(alvo.linhas, trecho.linhas);
  const faixa = temFaixa(alvo.faixa) ? alvo.faixa : temFaixa(trecho.faixa) ? trecho.faixa : alvo.faixa;
  return {
    ...alvo,
    tipo,
    ...(opcoes !== undefined ? { opcoes } : {}),
    ...(opcoes_com_complemento !== undefined ? { opcoes_com_complemento } : {}),
    ...(linhas !== undefined ? { linhas } : {}),
    ...(faixa !== undefined ? { faixa } : {}),
  };
}

/**
 * Une à última pergunta da página anterior o trecho que abre uma página com enunciado vazio e
 * com opções, linhas ou faixa (RN-060). Devolve a lista plana na ordem do envio, com a página e a
 * posição do original (ADR-002); a continuação que atravessa páginas vai inteira para a origem.
 */
export function unirContinuacoes(paginas: readonly (readonly PerguntaLida[])[]): TrechoUnido[] {
  const resultado: TrechoUnido[] = [];
  let ultimoDaPaginaAnterior: TrechoUnido | null = null;
  for (let i = 0; i < paginas.length; i++) {
    const pagina = i + 1;
    const lidas = paginas[i];
    let ultimoDaPagina: TrechoUnido | null = null;
    for (let j = 0; j < lidas.length; j++) {
      const posicao = j + 1;
      const q = lidas[j];
      const continuacao =
        pagina > 1 && posicao === 1 && q.enunciado.trim() === '' && ehConteudoDeContinuacao(q);
      if (continuacao && ultimoDaPaginaAnterior) {
        ultimoDaPaginaAnterior.q = unirTrecho(ultimoDaPaginaAnterior.q, q);
        ultimoDaPagina = ultimoDaPaginaAnterior;
      } else {
        const item: TrechoUnido = { q: { ...q }, pagina, posicao };
        resultado.push(item);
        const enunciado = item.q.enunciado.trim();
        ultimoDaPagina =
          enunciado === ''
            ? null
            : (TIPOS_PERGUNTA as readonly string[]).includes(item.q.tipo)
              ? item
              : ultimoDaPagina;
      }
    }
    ultimoDaPaginaAnterior = ultimoDaPagina;
  }
  return resultado;
}

/**
 * Leitura das páginas na ordem do envio: ajustes com aviso e campos reconhecidos. Endereço e
 * aplicador ficam entre as comuns; no papel antigo, os da RN-050 também, na posição do original.
 */
function lerPaginas(paginas: readonly (readonly PerguntaLida[])[], papelAntigo: boolean) {
  const avisos: Aviso[] = [];
  const reconhecidas = new Map<CampoLido, PerguntaLida>();
  const comuns: Ajustada[] = [];

  for (const { q, pagina, posicao } of unirContinuacoes(paginas)) {
    const avisar = (motivo: MotivoAviso) => {
      if (!avisos.some((a) => a.pagina === pagina && a.posicao === posicao && a.motivo === motivo)) avisos.push({ pagina, posicao, motivo });
    };
    const c = q.campo_padrao ?? null;
    if (c && !reconhecidas.has(c)) {
      reconhecidas.set(c, q);
      const dec149 = c === 'endereco' || c === 'aplicador';
      if (dec149) {
        const enunciado = q.enunciado.trim().slice(0, LIMITE_ENUNCIADO) || CAMPOS_DEC149[c].enunciado;
        comuns.push({ pagina, posicao, enunciado, tipo: 'texto_curto', opcoes: [], linhas: [], faixa: null, campo: CAMPOS_DEC149[c] });
      } else if (papelAntigo) {
        const campo = campoDe(c);
        const enunciado = q.enunciado.trim().slice(0, LIMITE_ENUNCIADO) || campo.enunciado;
        comuns.push({ pagina, posicao, enunciado, tipo: campo.tipo, opcoes: [], linhas: [], faixa: null, campo });
      }
      continue;
    }
    if (c) avisar('campo_repetido');
    const a = ajustar(q, pagina, posicao, avisar);
    if (a) comuns.push(a);
  }

  return { avisos, reconhecidas, comuns };
}
