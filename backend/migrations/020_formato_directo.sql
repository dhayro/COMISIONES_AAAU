-- Formatos de comisión directos: el formato puede crearse sin comisión (comision_id NULL).
-- Solo cambia la restricción de la columna; las filas existentes no se modifican.
ALTER TABLE formato_emisiones MODIFY COLUMN comision_id INT NULL;
