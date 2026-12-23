-- Reverte 0014_pagina_em_analise (PLANO §9.4).
ALTER TABLE importacao_formulario DROP COLUMN IF EXISTS pagina_em_analise;
