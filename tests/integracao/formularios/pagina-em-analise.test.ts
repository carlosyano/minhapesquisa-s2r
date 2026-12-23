// Importação: página em análise (RF-020, RF-021, RN-059; CA-091, CA-092, ERR-048; ADR-001, ADR-002,
// AME-005). A resposta de `getFormImport` passa a trazer `pagina_em_analise`, o número da página que
// o worker está lendo naquele instante, só no estado `em_andamento`; nos demais estados o campo vem
// nulo. A tela de demonstração (RF-021, CA-093, CA-094, ERR-048) é testada em
// `unit/pagina-demo-importacao.test.ts`. Modelos em branco e enunciados fictícios (DEC-133, Q-001);
// nada de dado pessoal real.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { esperarErro } from '../../support/catalogo.js';
import { type Cliente } from '../../support/cliente.js';
import { MINUTO, entrar, tenantComUsuaria, type TenantPronto } from '../../support/cenarios.js';
import { cancelar, comBanco, importarParaConferencia } from '../../support/conferencia.js';
import { projetoCriado } from '../../support/formularios.js';
import { criarHarness, type Harness, type RoteiroImportacao } from '../../support/harness.js';
import {
  consultarImportacao,
  importar,
  importarEProcessar,
  lida,
  modeloPdf,
  processarComRetentativas,
} from '../../support/importacao.js';
import { prepararCotacao } from '../../support/leitura.js';

let h: Harness;
let T: TenantPronto;
let c: Cliente;
let projeto: string;
/** Importação só para localizar o banco de teste do harness (support/conferencia.ts). */
let ancora: string;

beforeAll(async () => {
  h = await criarHarness();
  await prepararCotacao(h);
  T = await tenantComUsuaria(h, 'Tenant Página em Análise');
  c = await entrar(h, T.usuaria);
  projeto = await projetoCriado(c, 'Saúde 60+');
  const r = await importar(c, projeto, [await modeloPdf(1)], { nome: 'Âncora de banco' });
  expect(r.status, r.texto).toBe(202);
  ancora = r.corpo.id;
});
// Uma só usuária faz quase todas as requisições: avançar o relógio a cada teste evita o limite de
// 100 requisições por minuto por usuária (Bloco P P.7), que não é o assunto aqui.
beforeEach(async () => {
  await h.clock.advance(MINUTO);
});
afterAll(async () => {
  await h?.close();
});

const SIMPLES: RoteiroImportacao = {
  1: { perguntas: [lida('Você fuma?', 'sim_nao')] },
};

const DUAS_PAGINAS: RoteiroImportacao = {
  1: { perguntas: [lida('Você dorme bem?', 'sim_nao')] },
  2: { perguntas: [lida('Você fuma?', 'sim_nao')] },
};

// Cinco páginas; a 5ª falha uma vez e fica em retentativa, deixando a importação em `em_andamento`
// com a página 5 como a última que começou a ser lida (a fila processa em ordem de página).
const CINCO_COM_FALHA: RoteiroImportacao = {
  1: { perguntas: [lida('Você dorme bem?', 'sim_nao')] },
  2: { perguntas: [lida('Você fuma?', 'sim_nao')] },
  3: { perguntas: [lida('Pratica esporte?', 'sim_nao')] },
  4: { perguntas: [lida('Tem filhos?', 'sim_nao')] },
  5: { falha: { tipo: 'erro', vezes: 1 }, depois: { perguntas: [lida('Bebe água?', 'sim_nao')] } },
};

/** `pagina_em_analise` como está no banco (a coluna é filtrada pelo estado na API, ADR-002). */
function paginaNoBanco(importacaoId: string): Promise<number | null> {
  return comBanco(importacaoId, async (cli) => {
    const r = await cli.query('SELECT pagina_em_analise FROM importacao_formulario WHERE id = $1', [importacaoId]);
    return (r.rows[0]?.pagina_em_analise ?? null) as number | null;
  });
}

describe('CA-091 — pagina_em_analise no estado em_andamento (RF-020)', () => {
  // @trace CA-091, RF-020, ADR-001, ADR-002
  it('CA-091 em em_andamento, getFormImport traz pagina_em_analise com a página lida e total_paginas', async () => {
    const r = await importar(c, projeto, [await modeloPdf(5)], { nome: 'Cinco páginas' });
    expect(r.status, r.texto).toBe(202);
    // Enquanto enfileirada, o campo ainda não tem valor (RF-020: só em em_andamento).
    expect(r.corpo.pagina_em_analise).toBeNull();

    h.extrator.programar(r.corpo.id, CINCO_COM_FALHA);
    await h.worker.processar();

    const imp = (await consultarImportacao(c, r.corpo.id)).corpo;
    expect(imp.estado).toBe('em_andamento');
    expect(imp.total_paginas).toBe(5);
    expect(imp.pagina_em_analise).toBe(5);
  });
});

describe('CA-092 — pagina_em_analise nulo fora de em_andamento (RF-020)', () => {
  // @trace CA-092, RF-020, ADR-002
  it('CA-092 aguardando_cota traz pagina_em_analise nulo', async () => {
    const t = await tenantComUsuaria(h, 'Tenant cota página');
    const u = await entrar(h, t.usuaria);
    const id = await projetoCriado(u, 'Saúde 60+');
    await h.seed.parametro({ tenantId: t.tenantId, chave: 'custo_ia_teto', valor: '500.00' });
    await h.seed.consumoIa({ tenantId: t.tenantId, valorReais: '500.00' });
    const r = await importar(u, id, [await modeloPdf(2)], { nome: 'Cota' });
    expect(r.status, r.texto).toBe(202);
    h.extrator.programar(r.corpo.id, DUAS_PAGINAS);
    await processarComRetentativas(h);
    const imp = (await consultarImportacao(u, r.corpo.id)).corpo;
    expect(imp.estado).toBe('aguardando_cota');
    expect(imp.pagina_em_analise).toBeNull();
  });

  // @trace CA-092, RF-020, ADR-002, AME-005
  it('CA-092/AME-005 aguardando_cota depois de ler a página 1 devolve nulo, mesmo com a coluna preenchida', async () => {
    const t = await tenantComUsuaria(h, 'Tenant cota parcial');
    const u = await entrar(h, t.usuaria);
    const id = await projetoCriado(u, 'Saúde 60+');
    await h.seed.parametro({ tenantId: t.tenantId, chave: 'custo_ia_teto', valor: '0.50' });
    h.extrator.custo({ estimadoUsd: 0.1, realUsd: 0.06 }); // R$ 0,50 estimado por página
    try {
      const r = await importar(u, id, [await modeloPdf(2)], { nome: 'Cota parcial' });
      expect(r.status, r.texto).toBe(202);
      h.extrator.programar(r.corpo.id, DUAS_PAGINAS);
      await processarComRetentativas(h);
      const imp = (await consultarImportacao(u, r.corpo.id)).corpo;
      expect(imp.estado).toBe('aguardando_cota');
      expect(imp.pagina_em_analise).toBeNull();
      // A coluna guarda a página que o worker começou antes de parar; a API filtra pelo estado.
      expect(await paginaNoBanco(r.corpo.id)).toBe(1);
    } finally {
      h.extrator.custo({ estimadoUsd: 0, realUsd: 0 });
    }
  });

  // @trace CA-092, RF-020, ADR-002
  it('CA-092 aguardando_conferencia traz pagina_em_analise nulo', async () => {
    const imp = await importarParaConferencia(h, c, projeto, SIMPLES, 'Conferência');
    expect(imp.pagina_em_analise).toBeNull();
  });

  // @trace CA-092, RF-020, ADR-002
  it('CA-092 concluida traz pagina_em_analise nulo', async () => {
    const imp = await importarEProcessar(h, c, projeto, SIMPLES, undefined, 'Concluída');
    expect(imp.estado).toBe('concluida');
    expect(imp.pagina_em_analise).toBeNull();
  });

  // @trace CA-092, RF-020, ADR-002
  it('CA-092 cancelada traz pagina_em_analise nulo', async () => {
    const imp = await importarParaConferencia(h, c, projeto, SIMPLES, 'Cancelada');
    expect(imp.pagina_em_analise).toBeNull();
    const r = await cancelar(c, imp.id);
    expect(r.status, r.texto).toBe(200);
    expect((await consultarImportacao(c, imp.id)).corpo).toMatchObject({ estado: 'cancelada', pagina_em_analise: null });
  });

  // @trace CA-092, RF-020, ADR-002
  it('CA-092 falhou traz pagina_em_analise nulo', async () => {
    const imp = await importarEProcessar(h, c, projeto, { 1: { perguntas: [] } }, undefined, 'Falha');
    expect(imp.estado).toBe('falhou');
    expect(imp.pagina_em_analise).toBeNull();
  });
});

describe('segurança — a página em análise não vaza para outro tenant (AME-001, RF-020)', () => {
  // @trace AME-001, RF-020, RN-023
  it('outro tenant não lê a importação em andamento (ERR-002), sem ver pagina_em_analise', async () => {
    const r = await importar(c, projeto, [await modeloPdf(5)], { nome: 'Isolamento' });
    expect(r.status, r.texto).toBe(202);
    h.extrator.programar(r.corpo.id, CINCO_COM_FALHA);
    await h.worker.processar();
    const imp = (await consultarImportacao(c, r.corpo.id)).corpo;
    expect(imp.estado).toBe('em_andamento');
    expect(imp.pagina_em_analise).toBe(5);

    const outro = await tenantComUsuaria(h, 'Tenant B página');
    const b = await entrar(h, outro.usuaria);
    esperarErro(await consultarImportacao(b, r.corpo.id), 'ERR-002');
  });
});

describe('migração 0014 — pagina_em_analise em importacao_formulario (RF-020, ENT-031)', () => {
  // @trace RF-020, ENT-031
  it('coluna smallint NULL com CHECK 1..total_paginas; o down remove e o up repõe', async () => {
    const up = readFileSync(fileURLToPath(new URL('../../../packages/db/migracoes/0014_pagina_em_analise.sql', import.meta.url)), 'utf8');
    const down = readFileSync(fileURLToPath(new URL('../../../packages/db/migracoes/0014_pagina_em_analise.down.sql', import.meta.url)), 'utf8');
    await comBanco(ancora, async (cli) => {
      const col = await cli.query(
        `SELECT data_type, is_nullable FROM information_schema.columns WHERE table_name = 'importacao_formulario' AND column_name = 'pagina_em_analise'`,
      );
      expect(col.rows[0], 'coluna pagina_em_analise').toMatchObject({ data_type: 'smallint', is_nullable: 'YES' });

      const total = (await cli.query('SELECT total_paginas FROM importacao_formulario WHERE id = $1', [ancora])).rows[0].total_paginas as number;
      const recusa = async (valor: number) => {
        try {
          await cli.query('UPDATE importacao_formulario SET pagina_em_analise = $1 WHERE id = $2', [valor, ancora]);
          return { aceita: true };
        } catch (e) {
          const constraint = (e as { constraint?: string }).constraint ?? (e as { cause?: { constraint?: string } }).cause?.constraint;
          return { aceita: false, constraint };
        }
      };
      // Limites: nulo e total_paginas aceitos; 0 (um abaixo do mínimo) e total_paginas + 1 (um acima) recusados.
      await cli.query('UPDATE importacao_formulario SET pagina_em_analise = NULL WHERE id = $1', [ancora]);
      await cli.query('UPDATE importacao_formulario SET pagina_em_analise = $1 WHERE id = $2', [total, ancora]);
      for (const invalido of [0, total + 1]) {
        const r = await recusa(invalido);
        expect(r.aceita, `pagina_em_analise = ${invalido} deveria ser recusado`).toBe(false);
        expect(r.constraint).toBe('ck_importacao_pagina_em_analise');
      }

      await cli.query(down);
      const semColuna = await cli.query(
        `SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name = 'importacao_formulario' AND column_name = 'pagina_em_analise'`,
      );
      expect(semColuna.rows[0].n).toBe(0);

      await cli.query(up);
      expect(
        (await cli.query(`SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name = 'importacao_formulario' AND column_name = 'pagina_em_analise'`)).rows[0].n,
      ).toBe(1);
      expect((await cli.query('SELECT pagina_em_analise FROM importacao_formulario WHERE id = $1', [ancora])).rows[0].pagina_em_analise).toBeNull();
    });
  });
});
