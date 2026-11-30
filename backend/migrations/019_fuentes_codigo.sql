-- Código de fuente de financiamiento (09 = Recursos Directamente Recaudados, 00 = Recursos Ordinarios)
-- Columna nueva: no modifica filas existentes.
ALTER TABLE fuentes_financiamiento ADD COLUMN codigo VARCHAR(2) NULL AFTER abreviatura;

UPDATE fuentes_financiamiento SET codigo = '09' WHERE nombre = 'Recursos Directamente Recaudados';
UPDATE fuentes_financiamiento SET codigo = '00' WHERE nombre = 'Recursos Ordinarios';
