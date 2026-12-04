-- Reversão da 0012 (IMP-012, CHG-021). Os registros `descarte_pagina` saem antes de voltar o CHECK;
-- a lista é imutável, então o gatilho sai só durante a migração.
ALTER TABLE lista_eliminacoes DISABLE TRIGGER tg_eliminacoes_imutavel;
DELETE FROM lista_eliminacoes WHERE motivo = 'descarte_pagina';
ALTER TABLE lista_eliminacoes ENABLE TRIGGER tg_eliminacoes_imutavel;

DROP INDEX IF EXISTS uq_eliminacao_descarte_pagina;
DROP INDEX IF EXISTS uq_eliminacao_descarte_aplicacao;
ALTER TABLE lista_eliminacoes DROP CONSTRAINT ck_eliminacao_alvo;
ALTER TABLE lista_eliminacoes ADD CONSTRAINT ck_eliminacao_alvo CHECK (
  (motivo = 'descarte_aplicacao' AND aplicacao_id IS NOT NULL AND respondente_id_original IS NULL)
  OR (motivo <> 'descarte_aplicacao' AND respondente_id_original IS NOT NULL AND aplicacao_id IS NULL));
ALTER TABLE lista_eliminacoes ADD CONSTRAINT uq_eliminacao_aplicacao UNIQUE (tenant_id, aplicacao_id);
ALTER TABLE lista_eliminacoes DROP CONSTRAINT ck_eliminacao_motivo;
ALTER TABLE lista_eliminacoes ADD CONSTRAINT ck_eliminacao_motivo CHECK (motivo IN (
  'eliminacao', 'anonimizacao_reabertura', 'descarte_aplicacao'));
ALTER TABLE lista_eliminacoes DROP COLUMN pagina_aplicacao_id;

DROP INDEX IF EXISTS ix_pagina_lote_envio;
ALTER TABLE pagina_aplicacao
  DROP CONSTRAINT ck_pagina_perguntas_reconhecidas,
  DROP COLUMN lote_envio,
  DROP COLUMN confianca_identificacao,
  DROP COLUMN perguntas_reconhecidas;

ALTER TABLE aplicacao
  DROP CONSTRAINT ck_aplicacao_aviso_anterior,
  DROP COLUMN lote_pendente,
  DROP COLUMN local_anterior,
  DROP COLUMN data_anterior,
  DROP COLUMN versao_anterior_id,
  DROP COLUMN aviso_anterior,
  DROP COLUMN diferenca_confirmada;
