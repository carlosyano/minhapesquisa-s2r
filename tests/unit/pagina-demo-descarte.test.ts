// Mensagem do descarte na página de demonstração (pedido #111; RF-035 a RF-039, CA-124 a CA-128,
// ERR-049; ADR-001 a ADR-003). A demonstração é a única tela hoje; este teste executa o script real
// de PAGINA_DEMO com o jsdom e uma resposta simulada da API, para provar que o quadro da mensagem
// aparece e some nos estados certos. O quadro é o elemento #descarte da seção "4. Resultado",
// preenchido por textContent (nunca innerHTML, que os testes da página já proíbem).

// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { PAGINA_DEMO } from '../../apps/api/src/demo/pagina.js';

const MENSAGEM = 'A folha 2 parece ser a página 3 do formulário. Confira a ordem, confira todas as folhas e envie de novo, do início.';

const abertas: JSDOM[] = [];
afterEach(() => {
  for (const dom of abertas.splice(0)) {
    try {
      dom.window.close();
    } catch {
      /* jsdom já deve limpar os temporizadores ao descartar a janela */
    }
  }
});

function respostaJson(corpo: unknown) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    text: async () => JSON.stringify(corpo),
  };
}

function garantirRandomUUID(win: Window): void {
  const cryptoWin = win.crypto as unknown as { randomUUID?: () => string } | undefined;
  if (cryptoWin && typeof cryptoWin.randomUUID === 'function') return;
  const uuid = () => '00000000-0000-4000-8000-000000000000';
  try {
    Object.defineProperty(win, 'crypto', { value: { randomUUID: uuid }, configurable: true, writable: true });
  } catch {
    try {
      if (cryptoWin) cryptoWin.randomUUID = uuid;
    } catch {
      /* o ambiente já deve oferecer randomUUID */
    }
  }
}

interface PaginaDemo {
  document: Document;
  fetchMock: { mockRejectedValueOnce: (reason: unknown) => unknown };
  aguardar: () => Promise<void>;
  enviar: () => Promise<void>;
}

function montarPagina(responderUpload: () => unknown): PaginaDemo {
  const dados = { email: 'pessoa@example.com', projetoId: 'proj-1', formId: 'form-1', versaoId: 'ver-1' };
  const html = PAGINA_DEMO.replace('__DADOS__', JSON.stringify(dados));
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost/' });
  abertas.push(dom);
  const win = dom.window;
  const fetchMock = vi.fn(async (url: unknown) => {
    const alvo = String(url);
    if (alvo.includes('/tenant/quota')) return respostaJson({ consumido: 0, teto: 100, atingido: false });
    return respostaJson(responderUpload());
  });
  (win as unknown as { fetch: unknown }).fetch = fetchMock;
  garantirRandomUUID(win);
  const aguardar = async () => {
    await new Promise((resolve) => win.setTimeout(resolve, 0));
  };
  const enviar = async () => {
    const form = win.document.getElementById('f-upload') as HTMLFormElement;
    form.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    await aguardar();
  };
  return { document: win.document, fetchMock, aguardar, enviar };
}

function quadroVisivel(doc: Document): boolean {
  const q = doc.getElementById('descarte');
  return !!q && !q.hidden && q.textContent !== '';
}

const descartadaComMensagem = { id: '1', estado: 'descartada', aviso: 'ERR-049', mensagem_descarte: MENSAGEM };

describe('PAGINA_DEMO: mensagem do descarte na seção "4. Resultado" (RF-035 a RF-039)', () => {
  // @trace CA-124, RF-035
  it('CA-124 descartada com mensagem_descarte mostra um quadro visível com exatamente a frase', async () => {
    const { document, enviar } = montarPagina(() => descartadaComMensagem);
    await enviar();
    const quadro = document.getElementById('descarte');
    expect(quadro).not.toBeNull();
    expect(quadro!.hidden).toBe(false);
    expect(quadro!.textContent).toBe(MENSAGEM);
  });

  // @trace CA-125, RF-036
  it('CA-125 o quadro mostra só a frase, sem ERR-049 nem nome de arquivo, e o aviso fica fora dele', async () => {
    const app = {
      id: '1',
      estado: 'descartada',
      aviso: 'ERR-049',
      mensagem_descarte: MENSAGEM,
      paginas: [{ tipo: 'formulario', nome_arquivo: 'formulario.pdf', registro_ok: true }],
    };
    const { document, enviar } = montarPagina(() => app);
    await enviar();
    const quadro = document.getElementById('descarte');
    expect(quadro).not.toBeNull();
    expect(quadro!.textContent).toBe(MENSAGEM);
    expect(quadro!.textContent ?? '').not.toContain('ERR-049');
    expect(quadro!.textContent ?? '').not.toContain('formulario.pdf');
    expect(document.getElementById('aviso')!.textContent).toBe('(aviso ERR-049)');
  });

  // @trace CA-126, RF-037
  it('CA-126 o quadro continua visível após uma ação que só exibe mensagem e some no novo envio', async () => {
    let app: unknown = descartadaComMensagem;
    const { document, enviar, fetchMock, aguardar } = montarPagina(() => app);
    await enviar();
    expect(quadroVisivel(document)).toBe(true);

    fetchMock.mockRejectedValueOnce(new Error('ERR-041: falha na leitura'));
    document.getElementById('tentar')!.click();
    await aguardar();
    expect(document.getElementById('mensagem')!.textContent ?? '').toContain('ERR-041');
    expect(quadroVisivel(document)).toBe(true);

    app = { id: '2', estado: 'em_leitura', aviso: null };
    await enviar();
    expect(quadroVisivel(document)).toBe(false);
  });

  // @trace CA-127, RF-038
  it('CA-127 sem mensagem_descarte o quadro some e não aparece em em_leitura, em_revisao e no descarte manual', async () => {
    let app: unknown = descartadaComMensagem;
    const { document, enviar } = montarPagina(() => app);
    await enviar();
    expect(quadroVisivel(document)).toBe(true);

    for (const outro of [
      { id: '2', estado: 'em_leitura', aviso: null },
      { id: '3', estado: 'em_revisao', aviso: null },
      { id: '4', estado: 'descartada', aviso: null },
    ]) {
      app = outro;
      await enviar();
      expect(quadroVisivel(document)).toBe(false);
    }
  });

  // @trace CA-128, RF-039
  it('CA-128 a frase entra como texto simples, sem criar elemento b nem link', async () => {
    const app = { id: '1', estado: 'descartada', aviso: 'ERR-049', mensagem_descarte: '<b>folha</b> 2' };
    const { document, enviar } = montarPagina(() => app);
    await enviar();
    const quadro = document.getElementById('descarte');
    expect(quadro).not.toBeNull();
    expect(quadro!.textContent).toBe('<b>folha</b> 2');
    expect(quadro!.querySelector('b')).toBeNull();
    expect(quadro!.querySelector('a')).toBeNull();
  });

  // @trace ERR-049, RF-035
  it('ERR-049 descartada pela conferência mostra a frase sem criar erro novo; sem a frase, só o estado', async () => {
    let app: unknown = descartadaComMensagem;
    const { document, enviar } = montarPagina(() => app);
    await enviar();
    const quadro = document.getElementById('descarte');
    expect(quadro).not.toBeNull();
    expect(quadro!.textContent).toBe(MENSAGEM);
    expect(document.getElementById('mensagem')!.textContent ?? '').toBe('');

    app = { id: '2', estado: 'descartada', aviso: null };
    await enviar();
    expect(quadroVisivel(document)).toBe(false);
    expect(document.getElementById('estado')!.textContent).toBe('descartada');
    expect(document.getElementById('mensagem')!.textContent ?? '').toBe('');
  });
});
