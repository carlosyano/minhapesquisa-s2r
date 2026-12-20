-- Reverte 0013_numeracao_original (PLANO §9.4).
ALTER TABLE versao DROP COLUMN IF EXISTS numeracao_original;
