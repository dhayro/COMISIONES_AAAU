-- Historial de versiones de certificaciones de crédito (ampliaciones)
-- Cada fila es el estado ANTERIOR de una certificación, guardado antes de reemplazarla
-- por una ampliación. Las versiones no se editan ni se borran.
CREATE TABLE IF NOT EXISTS certificaciones_credito_versiones (
  id INT AUTO_INCREMENT PRIMARY KEY,
  certificacion_credito_id INT NOT NULL,
  numero_version INT NOT NULL COMMENT 'Antecedente #n de la certificación',
  nota VARCHAR(255) NULL,
  mes VARCHAR(20) NULL,
  fecha_aprobacion DATE NULL,
  fecha_documento DATE NULL,
  estado_certificacion VARCHAR(50) NULL,
  tipo_documento VARCHAR(100) NULL,
  numero_documento VARCHAR(100) NULL,
  justificacion TEXT NULL,
  meta_id INT NULL,
  fuente_financiamiento_id INT NULL,
  monto_certificado DECIMAL(15, 2) NOT NULL DEFAULT 0,
  ruta_archivo_pdf VARCHAR(500) NULL COMMENT 'PDF antiguo, conservado en disco',
  nombre_archivo_pdf VARCHAR(255) NULL,
  detalles_json JSON NULL COMMENT 'Partidas tal como estaban en esa versión',
  reemplazada_por_usuario_id INT NULL,
  reemplazada_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (certificacion_credito_id) REFERENCES certificaciones_credito(id) ON DELETE CASCADE,
  UNIQUE KEY uq_cert_version (certificacion_credito_id, numero_version),
  INDEX idx_version_cert (certificacion_credito_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
