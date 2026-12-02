// Conferência do arquivo com o formulário escolhido (RF-017, RN-056, DEC-240, DEC-241, DEC-242)
// como funções puras (DEC-052): a união das perguntas reconhecidas nas folhas de formulário contra as
// perguntas da versão que não são `nao_consta`, e as condições em que a regra vale. Nada aqui conhece
// banco, provedor nem dado pessoal: só códigos de pergunta.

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

/**
 * Há diferença quando falta, na união das folhas de formulário, alguma pergunta da versão que não é
 * `nao_consta` (RN-056, item 2). Códigos fora da versão e repetidos não contam; versão só com
 * `nao_consta` não tem o que comparar.
 */
export function haDiferenca(perguntas: PerguntaDaVersao[], folhas: FolhaDaAplicacao[]): boolean {
  const reconhecidas = new Set(folhas.filter((f) => f.tipo === 'formulario').flatMap((f) => f.perguntas_reconhecidas ?? []));
  return perguntas.some((p) => !p.nao_consta && !reconhecidas.has(p.codigo));
}

/**
 * A RN-056 vale só sem QR legível em nenhuma folha, com versão na aplicação, sem `diferenca_confirmada`
 * e com o número de folhas igual ao total da versão (RN-056, item 1; DEC-242 (5)). Sem versão, com QR,
 * já confirmada ou com número de folhas diferente, a regra não é avaliada.
 */
export function aplicaRegra(e: EntradaAplicaRegra): boolean {
  return !e.algumQrLegivel && e.versaoId !== null && !e.diferencaConfirmada && e.folhas.length === e.totalPaginas;
}
