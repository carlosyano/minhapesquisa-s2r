-- Conferência da importação de formulário (pedido #47): o estado `aguardando_conferencia` entre a
-- leitura e a criação do formulário, a estrutura lida guardada só nesse estado e o estado final
-- `cancelada`. A sessão que iniciou a importação permite o descarte ao fim da sessão (NRF-006).

ALTER TABLE importacao_formulario
  ALTER COLUMN estado TYPE varchar(30),
  ADD COLUMN estrutura jsonb,
  ADD COLUMN sessao_id uuid;

ALTER TABLE sessao ADD CONSTRAINT uq_sessao_id_tenant UNIQUE (id, tenant_id);
ALTER TABLE importacao_formulario
  ADD CONSTRAINT fk_importacao_sessao FOREIGN KEY (sessao_id, tenant_id) REFERENCES sessao (id, tenant_id);

ALTER TABLE importacao_formulario DROP CONSTRAINT ck_importacao_estado;
ALTER TABLE importacao_formulario
  ADD CONSTRAINT ck_importacao_estado
  CHECK (estado IN ('enfileirada', 'aguardando_cota', 'em_andamento', 'aguardando_conferencia', 'concluida', 'cancelada', 'falhou'));

ALTER TABLE importacao_formulario DROP CONSTRAINT ck_importacao_fim;
ALTER TABLE importacao_formulario
  ADD CONSTRAINT ck_importacao_fim
  CHECK ((estado IN ('concluida', 'falhou', 'cancelada')) = (concluida_em IS NOT NULL));

ALTER TABLE importacao_formulario
  ADD CONSTRAINT ck_importacao_estrutura
  CHECK ((estado = 'aguardando_conferencia') = (estrutura IS NOT NULL));

CREATE INDEX ix_importacao_sessao ON importacao_formulario (sessao_id) WHERE estado = 'aguardando_conferencia';
