-- Página em análise (RF-020, ENT-031): página que o worker está lendo; nulo nos demais estados
-- e enquanto nenhuma página começou. A API filtra pelo estado (ADR-002).
ALTER TABLE importacao_formulario
  ADD COLUMN pagina_em_analise smallint NULL,
  ADD CONSTRAINT ck_importacao_pagina_em_analise
    CHECK (pagina_em_analise IS NULL OR pagina_em_analise BETWEEN 1 AND total_paginas);
