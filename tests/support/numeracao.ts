// Apoio aos testes da numeração do original na importação (RF-019, RN-058, CA-089, CA-090,
// CHG-026, DEC-246). Dados 100% sintéticos (Q-001, DEC-133).
//
// A fonte e as medidas repetem as do PDF (Helvetica, A4, DEC-143, PLANO §4.8), sem importar o
// código da API: os testes de integração falam com a API só por HTTP, como um cliente real.

import { PDFDocument, StandardFonts, type PDFFont } from 'pdf-lib';

/** Largura da página A4 e margem lateral do PDF, em pontos (DEC-143, PLANO §4.8). */
export const LARGURA_A4 = 595.28;
export const MARGEM_X = 57;
/** Tamanho do enunciado no PDF, em pontos (DEC-143). */
export const TAM_ENUNCIADO = 11;
/** Largura útil do texto do enunciado: a página menos as duas margens. */
export const LARGURA_TEXTO = LARGURA_A4 - 2 * MARGEM_X;

/** A mesma fonte do PDF (Helvetica), só para medir texto nos testes. */
export async function fonteHelvetica(): Promise<PDFFont> {
  const doc = await PDFDocument.create();
  return doc.embedFont(StandardFonts.Helvetica);
}

/**
 * Enunciado sintético na fronteira da largura: cabe numa linha sozinho, mas quebra em duas com
 * o número de ordem (`<ordem>. `) na frente. Prova que a medida de altura (DEC-143) e o PDF da
 * versão marcada usam o texto impresso sem o número de ordem (RN-058, item 4; CA-090).
 */
export function textoQueSoCabeSemOrdem(fonte: PDFFont, ordem: number, largura = LARGURA_TEXTO, tamanho = TAM_ENUNCIADO): string {
  const prefixo = `${ordem}. `;
  for (let n = 1; n <= 2000; n++) {
    const texto = Array(n).fill('x').join(' ');
    if (fonte.widthOfTextAtSize(texto, tamanho) <= largura && fonte.widthOfTextAtSize(prefixo + texto, tamanho) > largura) return texto;
  }
  throw new Error('IA-TEST: não achou texto na fronteira da largura; ver tests/support/numeracao.ts');
}
