// Tela de conferência da importação no modo de demonstração (pedido #47, NRF-002, NRF-004, NRF-005,
// NRF-008, NCA-003, NCA-004, NCA-009, NCA-013; TL-015, ADR-009). A demonstração é a única tela hoje
// (apps/web não existe); o repositório a testa pelo conteúdo de PAGINA_DEMO, como no pedido #34.
// A conferência é somente leitura nesta fatia: lista as perguntas com opções, linhas e faixa, os
// avisos, e tem Confirmar / Cancelar; o texto lido entra por textContent, nunca por innerHTML.

import { describe, expect, it } from 'vitest';
import { PAGINA_DEMO } from '../../apps/api/src/demo/pagina.js';

describe('PAGINA_DEMO: conferência da importação (NRF-002)', () => {
  it('NCA-003 a conferência lista opções, linhas de matriz e faixa, e o texto lido entra por textContent (sem innerHTML)', () => {
    // @trace NCA-003, NRF-002, NRF-008, AME-005
    expect(PAGINA_DEMO).toContain('opcoes');
    expect(PAGINA_DEMO).toContain('linhas');
    expect(PAGINA_DEMO).toMatch(/valor_min|valor_max/);
    expect(PAGINA_DEMO).not.toContain('innerHTML');
  });

  it('NCA-004 a tela trata o estado aguardando_conferencia e os estados finais da importação', () => {
    // @trace NCA-004, NRF-002, NRF-001
    expect(PAGINA_DEMO).toContain('aguardando_conferencia');
    expect(PAGINA_DEMO).toContain('cancelada');
  });

  it('NCA-009 a confirmação é uma ação explícita do usuário: botão Confirmar e endpoint de confirmação', () => {
    // @trace NCA-009, NRF-004
    expect(PAGINA_DEMO).toMatch(/Confirmar/);
    expect(PAGINA_DEMO).toContain('/confirm');
    expect(PAGINA_DEMO).toContain('form-imports');
  });

  it('NCA-013 o cancelamento é uma ação explícita: botão Cancelar e endpoint de cancelamento', () => {
    // @trace NCA-013, NRF-005
    expect(PAGINA_DEMO).toMatch(/Cancelar/);
    expect(PAGINA_DEMO).toContain('/cancel');
  });
});
