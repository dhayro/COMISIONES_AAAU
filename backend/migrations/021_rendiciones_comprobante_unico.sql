-- Un comprobante es único por PROVEEDOR + TIPO DE COMPROBANTE + NÚMERO.
-- numero_norm normaliza el número (mayúsculas, sin espacios). Vacío = NULL (no cuenta como duplicado).
ALTER TABLE rendiciones
  ADD COLUMN numero_norm VARCHAR(255) AS (NULLIF(UPPER(TRIM(numero_comprobante)), '')) STORED,
  ADD UNIQUE KEY uq_rendicion_comprobante (proveedor_id, tipo_comprobante_id, numero_norm);
