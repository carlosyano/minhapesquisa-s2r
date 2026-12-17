-- Reverte 0012_conferencia_importacao.
DROP INDEX IF EXISTS ix_importacao_sessao;
ALTER TABLE importacao_formulario DROP CONSTRAINT IF EXISTS ck_importacao_estrutura;
ALTER TABLE importacao_formulario DROP CONSTRAINT IF EXISTS ck_importacao_fim;
ALTER TABLE importacao_formulario DROP CONSTRAINT IF EXISTS ck_importacao_estado;
UPDATE importacao_formulario SET estrutura = NULL WHERE estrutura IS NOT NULL;
UPDATE importacao_formulario
   SET estado = 'falhou', aviso = 'ERR-044', concluida_em = coalesce(concluida_em, now()), chave_storage = NULL
 WHERE estado IN ('aguardando_conferencia', 'cancelada');
ALTER TABLE importacao_formulario ALTER COLUMN estado TYPE varchar(20);
ALTER TABLE importacao_formulario
  ADD CONSTRAINT ck_importacao_estado
  CHECK (estado IN ('enfileirada', 'aguardando_cota', 'em_andamento', 'concluida', 'falhou'));
ALTER TABLE importacao_formulario
  ADD CONSTRAINT ck_importacao_fim
  CHECK ((estado IN ('concluida', 'falhou')) = (concluida_em IS NOT NULL));
ALTER TABLE importacao_formulario DROP CONSTRAINT IF EXISTS fk_importacao_sessao;
ALTER TABLE sessao DROP CONSTRAINT IF EXISTS uq_sessao_id_tenant;
ALTER TABLE importacao_formulario DROP COLUMN IF EXISTS sessao_id, DROP COLUMN IF EXISTS estrutura;
