-- CHG-021 (IMP-012, DEC-238 a DEC-242, RF-017, RN-056): conferência do arquivo com o formulário
-- escolhido. Campos da aplicação para o aviso ERR-047 e o Cancelar parcial, as perguntas
-- reconhecidas por folha e o registro do descarte de uma folha.

-- ENT-010: a marca do Prosseguir e o estado imediatamente anterior ao `addApplicationPages` pendente.
ALTER TABLE aplicacao
  ADD COLUMN diferenca_confirmada boolean NOT NULL DEFAULT false,
  ADD COLUMN aviso_anterior varchar(10),
  ADD COLUMN versao_anterior_id uuid,
  ADD COLUMN data_anterior date,
  -- Dado pessoal, cifrado como `local_aplicacao` (DEC-041): `text`, porque o valor guardado é o
  -- cifrado (`v1:` + base64), que passa de 200 caracteres antes do limite do contrato.
  ADD COLUMN local_anterior text,
  ADD COLUMN lote_pendente uuid,
  ADD CONSTRAINT ck_aplicacao_aviso_anterior CHECK (aviso_anterior IS NULL OR aviso_anterior IN ('ERR-004', 'ERR-039'));

-- ENT-025: códigos reconhecidos pela identificação e o lote do pedido que trouxe a folha (RN-056).
ALTER TABLE pagina_aplicacao
  ADD COLUMN perguntas_reconhecidas jsonb,
  ADD COLUMN confianca_identificacao numeric(3, 2),
  ADD COLUMN lote_envio uuid;

UPDATE pagina_aplicacao SET lote_envio = gen_random_uuid() WHERE lote_envio IS NULL;

ALTER TABLE pagina_aplicacao
  ALTER COLUMN lote_envio SET NOT NULL,
  ADD CONSTRAINT ck_pagina_perguntas_reconhecidas CHECK (
    perguntas_reconhecidas IS NULL
    OR (jsonb_typeof(perguntas_reconhecidas) = 'array'
        AND NOT jsonb_path_exists(perguntas_reconhecidas, '$[*] ? (@.type() != "string")')));

CREATE INDEX ix_pagina_lote_envio ON pagina_aplicacao (aplicacao_id, lote_envio);

-- ENT-019: motivo `descarte_pagina`, com a folha removida; a unicidade passa a ser por folha.
ALTER TABLE lista_eliminacoes ADD COLUMN pagina_aplicacao_id uuid;
ALTER TABLE lista_eliminacoes DROP CONSTRAINT ck_eliminacao_motivo;
ALTER TABLE lista_eliminacoes ADD CONSTRAINT ck_eliminacao_motivo CHECK (motivo IN (
  'eliminacao', 'anonimizacao_reabertura', 'descarte_aplicacao', 'descarte_pagina'));
ALTER TABLE lista_eliminacoes DROP CONSTRAINT uq_eliminacao_aplicacao;
ALTER TABLE lista_eliminacoes DROP CONSTRAINT ck_eliminacao_alvo;
ALTER TABLE lista_eliminacoes ADD CONSTRAINT ck_eliminacao_alvo CHECK (
  (motivo = 'descarte_aplicacao' AND aplicacao_id IS NOT NULL AND pagina_aplicacao_id IS NULL AND respondente_id_original IS NULL)
  OR (motivo = 'descarte_pagina' AND aplicacao_id IS NOT NULL AND pagina_aplicacao_id IS NOT NULL AND respondente_id_original IS NULL)
  OR (motivo NOT IN ('descarte_aplicacao', 'descarte_pagina') AND respondente_id_original IS NOT NULL AND aplicacao_id IS NULL AND pagina_aplicacao_id IS NULL));

CREATE UNIQUE INDEX uq_eliminacao_descarte_aplicacao ON lista_eliminacoes (aplicacao_id) WHERE motivo = 'descarte_aplicacao';
CREATE UNIQUE INDEX uq_eliminacao_descarte_pagina ON lista_eliminacoes (pagina_aplicacao_id) WHERE motivo = 'descarte_pagina';
