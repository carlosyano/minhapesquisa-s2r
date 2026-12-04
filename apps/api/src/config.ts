// Configuração da API. No notebook vem do ambiente e das chaves locais (DEC-113, DEC-114);
// nos testes, do harness. Nenhum segredo fica no repositório.

import type { ReadEngine } from '@minhapesquisa/motor-leitura';
import type { Antimalware } from './infra/antimalware.js';
import type { ExtratorEstrutura } from './leitura/extrator.js';
import type { Armazenamento } from './infra/armazenamento.js';
import type { Relogio } from './infra/relogio.js';

export interface Config {
  /** Conexão como mp_app (sujeito a RLS com FORCE). */
  urlBancoApp: string;
  /** Conexão como mp_manutencao (BYPASSRLS), só para jobs e outbox (DEC-046). */
  urlBancoManutencao: string;
  /** Raiz do repositório, de onde vêm o contrato e o catálogo de erros. */
  raizRepositorio: string;
  /** Chave de 32 bytes para HMAC do e-mail (falhas de login). */
  chaveHmacEmail: Buffer;
  /** Chave de 32 bytes da cifra de campo (AES-256-GCM, DEC-041, DEC-114). */
  chaveCifraCampo: Buffer;
  /** Chave de 32 bytes do HMAC do CPF (busca e vínculo do respondente, ENT-009). */
  chaveHmacCpf: Buffer;
  /** Origens aceitas no cabeçalho Origin das mutações (CSRF, Bloco P P.2). */
  origensPermitidas: string[];
  /** Cookies com atributo Secure (sempre em produção). */
  cookiesSeguros: boolean;
  /** Aceitar X-Forwarded-For como IP do cliente. Só atrás de proxy confiável ou em teste. */
  confiarProxy: boolean;
  relogio: Relogio;
  /** Imagens das páginas (DEC-101). */
  armazenamento: Armazenamento;
  /** Varredura de todo arquivo recebido (DEC-042, DEC-102). */
  antimalware: Antimalware;
  /** Gera IDs (UUID v4); injetável para testes determinísticos. */
  gerarId: () => string;
  /**
   * Motor de leitura (DEC-043, DEC-122) para cada chamada. O contexto só serve para o motor
   * simulado dos testes (DEC-123); o motor real recebe só a página inteira e o gabarito (RN-045,
   * DEC-216). Sem motor configurado, nenhuma leitura é feita.
   */
  motorLeitura?: (contexto: { aplicacaoId: string; pagina: number; campos: string[] }) => Pick<ReadEngine, 'estimarCustoUsd' | 'lerPagina'>;
  /**
   * Identificação da página de cada folha (RN-052, DEC-216). O contexto só serve para o identificador
   * simulado dos testes; o real recebe só a página inteira e os códigos das perguntas (RN-045). Sem
   * identificador configurado, nenhuma folha é identificada, e a aplicação espera em `em_leitura`.
   */
  identificador?: (contexto: ContextoIdentificacao) => Pick<ReadEngine, 'identificarPagina' | 'estimarCustoIdentificacaoUsd'>;
  /**
   * Extrator de estrutura da importação de formulário (DEC-141) para cada chamada; o contexto só
   * serve para o extrator simulado dos testes. Sem extrator configurado, nenhuma página é lida.
   */
  extratorEstrutura?: (contexto: { importacaoId: string; pagina: number }) => ExtratorEstrutura;
  /** Destino do log operacional (sem dado pessoal, RN-028); padrão: saída de erro. */
  log?: (linha: string) => void;
  /** Pasta do `eliminacoes.log` append-only (DEC-120); sem ela, o arquivo não é gravado. */
  pastaEliminacoes?: string;
  /** Pasta de dados locais e de backup (DEC-113, DEC-120); usadas para localizar o `eliminacoes.log`. */
  pastaDados?: string;
  pastaBackup?: string;
}

/** O que o identificador simulado precisa para o padrão da DEC-216; nada disso vai ao provedor. */
export interface ContextoIdentificacao {
  aplicacaoId: string;
  imagemId: string;
  /** Página do QR legível da folha, quando há. */
  paginaQr: number | null;
  /** Posição da folha entre as folhas de formulário da aplicação, na ordem do envio, a partir de 1. */
  posicao: number;
}
