-- IMP-014 (CHG-026): a versão importada guarda se o original tinha numeração impressa (ENT-006,
-- RN-058, item 5). As versões que já existem ficam `false`.
ALTER TABLE versao ADD COLUMN numeracao_original boolean NOT NULL DEFAULT false;
