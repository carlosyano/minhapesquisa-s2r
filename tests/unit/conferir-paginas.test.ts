// Conferência das páginas ao fim da localização e primeira folha com erro (RN-052, item 3; RN-062,
// RF-024 a RF-026; DEC-171, DEC-188, DEC-251). Função pura: nada aqui conhece banco nem provedor.
// Dados 100% sintéticos (Q-001).

import { describe, expect, it } from 'vitest';
import { conferirPaginas, type Conferencia, type FolhaLocalizada } from '../../apps/api/src/regras/papel-antigo.js';

const c = (extra: Partial<Conferencia> = {}): Conferencia => ({ total: 3, semPerguntas: new Set<number>(), limite: 0.5, informadas: false, ...extra });
const folha = (id: string, extra: Partial<FolhaLocalizada> = {}): FolhaLocalizada => ({
  id,
  paginaQr: null,
  paginaLocalizada: null,
  confianca: null,
  numeroPagina: null,
  ...extra,
});
const vista = (id: string, pagina: number, confianca = 0.9): FolhaLocalizada => folha(id, { paginaLocalizada: pagina, confianca });

describe('conferirPaginas', () => {
  // @trace RN-052, RF-026
  it('folhas reconhecidas na ordem: devolve a página de cada uma e nenhuma recusa', () => {
    const r = conferirPaginas([vista('a', 1), vista('b', 2), vista('c', 3)], c());
    expect(r.recusa).toBeNull();
    expect([...r.paginas!]).toEqual([['a', 1], ['b', 2], ['c', 3]]);
  });

  // @trace RF-026
  it('confiança igual ao limite conta como reconhecida', () => {
    expect(conferirPaginas([vista('a', 1, 0.5), vista('b', 2, 0.5)], c({ total: 2 })).recusa).toBeNull();
  });

  // @trace RF-025, CA-109
  it('confiança abaixo do limite: a folha não é reconhecida e a recusa cita a posição e a página vista', () => {
    const r = conferirPaginas([vista('a', 1), vista('b', 2, 0.4)], c({ total: 2 }));
    expect(r.paginas).toBeNull();
    expect(r.recusa).toEqual({ folha: 2, motivo: 'nao_reconhecida', paginaVista: 2 });
  });

  // @trace RF-025, CA-108
  it('folha sem página indicada: não reconhecida, sem página vista', () => {
    const r = conferirPaginas([folha('a'), vista('b', 2)], c({ total: 2 }));
    expect(r.recusa).toEqual({ folha: 1, motivo: 'nao_reconhecida', paginaVista: null });
  });

  // @trace RF-025
  it('página indicada fora do total ou menor que 1: não reconhecida', () => {
    expect(conferirPaginas([vista('a', 4), vista('b', 2)], c({ total: 2 })).recusa).toEqual({ folha: 1, motivo: 'nao_reconhecida', paginaVista: 4 });
    expect(conferirPaginas([vista('a', 0), vista('b', 2)], c({ total: 2 })).recusa).toEqual({ folha: 1, motivo: 'nao_reconhecida', paginaVista: 0 });
  });

  // @trace RF-025
  it('confiança ausente conta como zero', () => {
    const r = conferirPaginas([folha('a', { paginaLocalizada: 1 }), vista('b', 2)], c({ total: 2 }));
    expect(r.recusa).toEqual({ folha: 1, motivo: 'nao_reconhecida', paginaVista: 1 });
  });

  // @trace DEC-188
  it('uma folha solta e uma página sem perguntas faltando: a folha ocupa a página por eliminação', () => {
    const r = conferirPaginas([vista('a', 1), vista('b', 2), folha('c')], c({ semPerguntas: new Set([3]) }));
    expect(r.recusa).toBeNull();
    expect(r.paginas!.get('c')).toBe(3);
  });

  // @trace DEC-188, RF-025
  it('folha solta e a página que falta tem perguntas: descarta pela primeira folha solta', () => {
    const r = conferirPaginas([vista('a', 1), vista('b', 2), folha('c')], c());
    expect(r.recusa).toEqual({ folha: 3, motivo: 'nao_reconhecida', paginaVista: null });
  });

  // @trace DEC-188, RF-025
  it('duas folhas soltas: não há eliminação; cita a primeira delas', () => {
    const r = conferirPaginas([vista('a', 1), folha('b'), folha('c')], c({ semPerguntas: new Set([2, 3]) }));
    expect(r.recusa).toEqual({ folha: 2, motivo: 'nao_reconhecida', paginaVista: null });
  });

  // @trace DEC-171, RF-024
  it('QR legível com a página da localização diferente: divergiu, com a página vista', () => {
    const r = conferirPaginas([folha('a', { paginaQr: 1, paginaLocalizada: 2, confianca: 0.9 }), vista('b', 2)], c({ total: 2 }));
    expect(r.recusa).toEqual({ folha: 1, motivo: 'divergiu', paginaVista: 2 });
  });

  // @trace DEC-171
  it('QR legível e localização de acordo: usa a página do QR', () => {
    const r = conferirPaginas([folha('a', { paginaQr: 1, paginaLocalizada: 1, confianca: 0.9 }), vista('b', 2)], c({ total: 2 }));
    expect(r.recusa).toBeNull();
    expect(r.paginas!.get('a')).toBe(1);
  });

  // @trace DEC-171, RF-025
  it('QR legível e localização não reconhecida: não reconhecida, com a página vista', () => {
    const r = conferirPaginas([folha('a', { paginaQr: 1, paginaLocalizada: 1, confianca: 0.1 }), vista('b', 2)], c({ total: 2 }));
    expect(r.recusa).toEqual({ folha: 1, motivo: 'nao_reconhecida', paginaVista: 1 });
  });

  // @trace RN-052, RF-024
  it('página repetida: a primeira repetição diverge e cita a posição dela', () => {
    const r = conferirPaginas([vista('a', 1), vista('b', 1)], c({ total: 2 }));
    expect(r.recusa).toEqual({ folha: 2, motivo: 'divergiu', paginaVista: 1 });
  });

  // @trace RN-052
  it('menos folhas que o total, todas reconhecidas: não há página para a última; recusa na última folha, sem página vista', () => {
    const r = conferirPaginas([vista('a', 1), vista('b', 2)], c({ total: 3 }));
    expect(r.paginas).toBeNull();
    expect(r.recusa).toEqual({ folha: 2, motivo: 'nao_reconhecida', paginaVista: null });
  });

  // @trace RN-052, item 3a
  it('páginas informadas completas: vale o número informado, sem olhar a confiança', () => {
    const r = conferirPaginas([folha('a', { numeroPagina: 2 }), folha('b', { numeroPagina: 1 })], c({ total: 2, informadas: true }));
    expect(r.recusa).toBeNull();
    expect([...r.paginas!]).toEqual([['a', 2], ['b', 1]]);
  });

  // @trace RN-052, item 3a
  it('páginas informadas com uma folha sem número: recusa na posição dela', () => {
    const r = conferirPaginas([folha('a', { numeroPagina: 1 }), folha('b')], c({ total: 2, informadas: true }));
    expect(r.recusa).toEqual({ folha: 2, motivo: 'nao_reconhecida', paginaVista: null });
  });

  // @trace RN-052, item 3a
  it('páginas informadas repetidas ou incompletas: recusa na primeira folha quando todas têm número', () => {
    const r = conferirPaginas([folha('a', { numeroPagina: 1 }), folha('b', { numeroPagina: 1 })], c({ total: 2, informadas: true }));
    expect(r.paginas).toBeNull();
    expect(r.recusa).not.toBeNull();
  });
});
