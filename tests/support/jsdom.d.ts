// jsdom não publica tipos; só o necessário para executar o script da página de demonstração nos
// testes (como em piexifjs.d.ts).
declare module 'jsdom' {
  export interface JSDOMOptions {
    runScripts?: 'dangerously' | 'outside-only';
    url?: string;
  }

  export class JSDOM {
    constructor(html?: string, options?: JSDOMOptions);
    window: Window & typeof globalThis;
  }
}
