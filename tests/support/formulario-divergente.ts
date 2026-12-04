// Apoio do IA-TEST do IMP-012 (CHG-021, CHG-022, RF-017, RN-056, DEC-238 a DEC-242): os formulários
// "Demografia" e "Hábitos" de papel antigo dos CA-071 a CA-076, a resposta ao aviso ERR-047
// (`resolveFormMismatch`) e a montagem de QR no formato da DEC-218. Conteúdo 100% sintético (Q-001).
//
// As folhas são imagens sintéticas sem QR (`support/papel-antigo.ts`); a identificação e a leitura
// usam os simulados do harness. A conferência do arquivo com o formulário escolhido (RN-056) compara
// só os códigos das perguntas reconhecidas, nunca valores (DEC-241, RNF-015).

import { expect } from 'vitest';
import { chaveIdempotencia, type Cliente, type Resposta } from './cliente.js';
import type { Conteudo, Pergunta } from './formularios.js';
import { papelAntigoPublicado, type VersaoAntiga } from './papel-antigo.js';

/** As quatro perguntas da RN-050 que o papel antigo marca `nao_consta` (DEC-179, DEC-190). */
const NAO_CONSTA = ['DATA_NASCIMENTO', 'CPF', 'DATA_APLICACAO', 'LOCAL_APLICACAO'] as const;

function camposNaoConsta(q: (p: Omit<Pergunta, 'ordem'>) => Pergunta, pagina: number): Pergunta[] {
  return [
    q({ codigo: 'DATA_NASCIMENTO', tipo: 'data', enunciado: 'Data de nascimento', pagina, campo_respondente: 'data_nascimento', nao_consta: true }),
    q({ codigo: 'CPF', tipo: 'cpf', enunciado: 'CPF', pagina, campo_respondente: 'cpf', nao_consta: true }),
    q({ codigo: 'DATA_APLICACAO', tipo: 'data', enunciado: 'Data da aplicação', pagina, campo_aplicacao: 'data_aplicacao', nao_consta: true }),
    q({ codigo: 'LOCAL_APLICACAO', tipo: 'texto_curto', enunciado: 'Local da aplicação', pagina, campo_aplicacao: 'local_aplicacao', nao_consta: true }),
  ];
}

/**
 * "Demografia" de papel antigo, 2 páginas (CA-071): NOME e IDADE na página 1, ESCOLARIDADE na
 * página 2, mais as quatro `nao_consta` na página 1. Os códigos fora das `nao_consta` são
 * NOME, IDADE e ESCOLARIDADE.
 */
export function conteudoDemografia(): Conteudo {
  let ordem = 0;
  const q = (p: Omit<Pergunta, 'ordem'>): Pergunta => ({ ...p, ordem: ++ordem }) as Pergunta;
  return {
    perguntas: [
      q({ codigo: 'NOME', tipo: 'texto_curto', enunciado: 'Nome completo', pagina: 1, campo_respondente: 'nome' }),
      q({ codigo: 'IDADE', tipo: 'numero', enunciado: 'Idade em anos', pagina: 1, valor_min: 0, valor_max: 120, unidade: 'anos' }),
      ...camposNaoConsta(q, 1),
      q({
        codigo: 'ESCOLARIDADE',
        tipo: 'escolha_unica',
        enunciado: 'Escolaridade',
        pagina: 2,
        opcoes: [
          { codigo: 'fundamental', rotulo: 'Fundamental', ordem: 1 },
          { codigo: 'medio', rotulo: 'Médio', ordem: 2 },
          { codigo: 'superior', rotulo: 'Superior', ordem: 3 },
        ],
      }),
    ],
    regras_salto: [],
  };
}

/**
 * "Hábitos" de papel antigo, 2 páginas (CA-071): NOME, FUMO e ALCOOL na página 1, EXERCICIO na
 * página 2, com as mesmas quatro `nao_consta`. Os códigos fora das `nao_consta` são NOME, FUMO,
 * ALCOOL e EXERCICIO.
 */
export function conteudoHabitos(): Conteudo {
  let ordem = 0;
  const q = (p: Omit<Pergunta, 'ordem'>): Pergunta => ({ ...p, ordem: ++ordem }) as Pergunta;
  return {
    perguntas: [
      q({ codigo: 'NOME', tipo: 'texto_curto', enunciado: 'Nome completo', pagina: 1, campo_respondente: 'nome' }),
      q({ codigo: 'FUMO', tipo: 'sim_nao', enunciado: 'Você fuma?', pagina: 1, sensibilidade: 'saude' }),
      q({ codigo: 'ALCOOL', tipo: 'sim_nao', enunciado: 'Você consome álcool?', pagina: 1, sensibilidade: 'saude' }),
      ...camposNaoConsta(q, 1),
      q({ codigo: 'EXERCICIO', tipo: 'sim_nao', enunciado: 'Pratica exercício?', pagina: 2, sensibilidade: 'saude' }),
    ],
    regras_salto: [],
  };
}

/**
 * Versão 02 de "Demografia", de papel antigo, 3 páginas, todas com perguntas (CA-073, exemplo 3):
 * NOME e IDADE na página 1, ESCOLARIDADE na página 2 e RENDA na página 3, mais as `nao_consta`.
 */
export function conteudoDemografia3(): Conteudo {
  const c = conteudoDemografia();
  let ordem = Math.max(...c.perguntas.map((p) => p.ordem));
  c.perguntas.push({ codigo: 'RENDA', tipo: 'numero', enunciado: 'Renda mensal', pagina: 3, ordem: ++ordem, valor_min: 0, valor_max: 100000, unidade: 'BRL' });
  return c;
}

/** "Demografia" de papel antigo publicada (versão 01, 2 páginas). */
export function demografiaPublicada(admin: Cliente, projetoId: string): Promise<VersaoAntiga> {
  return papelAntigoPublicado(admin, projetoId, 'Demografia', conteudoDemografia());
}

/** "Hábitos" de papel antigo publicada (versão 01, 2 páginas). */
export function habitosPublicado(admin: Cliente, projetoId: string): Promise<VersaoAntiga> {
  return papelAntigoPublicado(admin, projetoId, 'Hábitos', conteudoHabitos());
}

/** `resolveFormMismatch`: a resposta da usuária ao aviso ERR-047 (Prosseguir ou Cancelar). */
export function resolver(dig: Cliente, aplicacaoId: string, acao: 'prosseguir' | 'cancelar', chave = chaveIdempotencia()): Promise<Resposta> {
  return dig.post(`/applications/${aplicacaoId}/form-mismatch`, { corpo: { acao }, headers: { 'idempotency-key': chave } });
}

/** Conteúdo de QR no formato da DEC-218 (`PPPPP.FFF.VV.X/Y`). */
export function qr(projetoCod: string, formCod: string, x: number, y = 2, versao = '01'): string {
  return `${projetoCod}.${formCod}.${versao}.${x}/${y}`;
}

/** Código do formulário, lido da lista de formulários do projeto (como no CA-061). */
export async function codigoDoFormulario(admin: Cliente, projetoId: string, formId: string): Promise<string> {
  const lista = await admin.get(`/projects/${projetoId}/forms`);
  expect(lista.status, lista.texto).toBe(200);
  const achado = (lista.corpo.itens as { id: string; codigo: string }[]).find((f) => f.id === formId);
  expect(achado, `formulário ${formId}`).toBeTruthy();
  return achado!.codigo;
}

/** Código do projeto, lido do QR de uma página oficial dele (o primeiro trecho do conteúdo). */
export function codigoDoProjeto(qrDePaginaOficial: string): string {
  return qrDePaginaOficial.split('.')[0];
}

/** Os códigos das perguntas da versão que contam na conferência (fora as `nao_consta`). */
export function codigosConferidos(c: Conteudo): string[] {
  return c.perguntas.filter((p) => !p.nao_consta).map((p) => p.codigo);
}

export { NAO_CONSTA };
