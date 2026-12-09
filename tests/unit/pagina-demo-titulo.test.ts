// Título da aplicação na página do modo de demonstração (pedido #34, NRF-001). Só o <title> e
// o <h1> mudam; marcador __DADOS__, seções e script permanecem (ADR-003, ADR-004).

import { describe, expect, it } from 'vitest';
import { PAGINA_DEMO } from '../../apps/api/src/demo/pagina.js';

const TITULO_NOVO = 'MinhaPesquisa - Gestor de Formulários de Pesquisa';

function conteudoDaTag(tag: 'title' | 'h1'): string {
  const achado = PAGINA_DEMO.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  expect(achado, `a página deve conter <${tag}>`).not.toBeNull();
  return achado ? achado[1] : '';
}

describe('PAGINA_DEMO: título da aplicação (NRF-001)', () => {
  it('NCA-001 título da aba é exatamente o texto novo e não contém o texto antigo', () => {
    // @trace NRF-001, NCA-001
    const titulo = conteudoDaTag('title');
    expect(titulo).toBe(TITULO_NOVO);
    const minusculas = titulo.toLowerCase();
    expect(minusculas).not.toContain('minhapesquisa — demonstração');
    expect(minusculas).not.toContain('demonstração');
    expect(PAGINA_DEMO).toContain('__DADOS__');
    expect(PAGINA_DEMO).toContain('id="entrar"');
    expect(PAGINA_DEMO).toContain('id="painel"');
    expect(PAGINA_DEMO).toContain('<script>');
  });

  it('NCA-002 cabeçalho da tela é exatamente o texto novo e não contém o texto antigo', () => {
    // @trace NRF-001, NCA-002
    const cabecalho = conteudoDaTag('h1');
    expect(cabecalho).toBe(TITULO_NOVO);
    const minusculas = cabecalho.toLowerCase();
    expect(minusculas).not.toContain('minhapesquisa — modo de demonstração');
    expect(minusculas).not.toContain('demonstração');
  });
});
