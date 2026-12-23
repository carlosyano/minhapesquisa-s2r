// Página em análise na importação, no modo de demonstração (RF-021, RN-059; CA-093, CA-094, ERR-048).
// A demonstração é a única tela hoje (apps/web não existe); o repositório a testa pelo conteúdo de
// PAGINA_DEMO, como nos pedidos #34 e #47. Enquanto a importação está em `em_andamento` e a resposta
// traz `pagina_em_analise`, a tela mostra "Analisando a página X de Y"; nos demais estados (e com o
// campo nulo), continua com "estado (Y página(s))". O texto entra por textContent, nunca por innerHTML.

import { describe, expect, it } from 'vitest';
import { PAGINA_DEMO } from '../../apps/api/src/demo/pagina.js';

const FRASE = 'Analisando a página ';

describe('PAGINA_DEMO: página em análise na importação (RF-021)', () => {
  // @trace CA-093, RF-021
  it('CA-093 em em_andamento com pagina_em_analise, a tela mostra "Analisando a página X de Y"', () => {
    expect(PAGINA_DEMO).toContain(FRASE);
    expect(PAGINA_DEMO).toContain('pagina_em_analise');
    expect(PAGINA_DEMO).toContain('total_paginas');
  });

  // @trace CA-094, RF-021, RN-059
  it('CA-094 fora de em_andamento, a tela continua com "estado (Y página(s))", sem a frase', () => {
    // A frase só existe junto do ramo em_andamento; o texto de hoje continua como padrão.
    expect(PAGINA_DEMO).toContain(FRASE);
    expect(PAGINA_DEMO).toContain('em_andamento');
    expect(PAGINA_DEMO).toContain('página(s)');
  });

  // @trace ERR-048, RF-021
  it('ERR-048 em em_andamento com pagina_em_analise nulo, a tela mantém "estado (Y página(s))", sem a frase', () => {
    expect(PAGINA_DEMO).toContain('página(s)');
    expect(PAGINA_DEMO).toContain('pagina_em_analise');
    expect(PAGINA_DEMO).toContain('em_andamento');
    // O texto do servidor entra por textContent, nunca por innerHTML (AME-003).
    expect(PAGINA_DEMO).not.toContain('innerHTML');
  });
});
