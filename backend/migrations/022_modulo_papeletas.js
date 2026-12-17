// Migración 022: módulo Papeletas de Salida de Vehículos (esquema).
// Crea 8 tablas nuevas y agrega ambitos.codigo (prefijo del número: 102-001).
// Solo crea lo que falta: no borra ni modifica datos existentes.
const { pool } = require('../config/database');

const TABLAS = [
  ['combustibles', `
    CREATE TABLE IF NOT EXISTS combustibles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nombre VARCHAR(100) NOT NULL UNIQUE,
      unidad_medida VARCHAR(30) NOT NULL DEFAULT 'GALON',
      activo BOOLEAN DEFAULT 1,
      creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],

  ['vehiculos', `
    CREATE TABLE IF NOT EXISTS vehiculos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      placa VARCHAR(10) NOT NULL UNIQUE,
      clase VARCHAR(50) NOT NULL,
      marca VARCHAR(50),
      modelo VARCHAR(50),
      condicion VARCHAR(30),
      ambito_id INT NOT NULL,
      activo BOOLEAN DEFAULT 1,
      creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (ambito_id) REFERENCES ambitos(id) ON DELETE RESTRICT,
      INDEX idx_ambito (ambito_id),
      INDEX idx_activo (activo)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],

  ['vehiculo_asignaciones', `
    CREATE TABLE IF NOT EXISTS vehiculo_asignaciones (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vehiculo_id INT NOT NULL,
      chofer_id INT NOT NULL,
      fecha_asignacion DATE NOT NULL,
      activo BOOLEAN DEFAULT 1,
      creado_por INT,
      creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (vehiculo_id) REFERENCES vehiculos(id) ON DELETE RESTRICT,
      FOREIGN KEY (chofer_id) REFERENCES users(id) ON DELETE RESTRICT,
      FOREIGN KEY (creado_por) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_vehiculo (vehiculo_id),
      INDEX idx_chofer (chofer_id),
      INDEX idx_activo (activo)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],

  ['papeleta_correlativos', `
    CREATE TABLE IF NOT EXISTS papeleta_correlativos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      ambito_id INT NOT NULL,
      tipo ENUM('PAPELETA', 'VALE') NOT NULL,
      anio INT NOT NULL,
      ultimo_numero INT NOT NULL DEFAULT 0,
      creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (ambito_id) REFERENCES ambitos(id) ON DELETE RESTRICT,
      UNIQUE KEY unique_ambito_tipo_anio (ambito_id, tipo, anio)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],

  ['papeletas_salida', `
    CREATE TABLE IF NOT EXISTS papeletas_salida (
      id INT AUTO_INCREMENT PRIMARY KEY,
      numero VARCHAR(20) NOT NULL,
      anio INT NOT NULL,
      ambito_id INT NOT NULL,
      fecha_documento DATE NOT NULL,
      comisionado_id INT NOT NULL,
      asignacion_id INT NOT NULL,
      comision_id INT NULL,
      personal_adicional TEXT,
      destino TEXT NOT NULL,
      motivo TEXT NOT NULL,
      fecha_salida DATETIME NOT NULL,
      fecha_retorno DATETIME NOT NULL,
      hora_salida_real TIME NULL,
      km_salida INT NULL,
      hora_retorno_real TIME NULL,
      km_retorno INT NULL,
      estado ENUM('VIGENTE', 'ANULADA') NOT NULL DEFAULT 'VIGENTE',
      motivo_anulacion VARCHAR(255),
      fecha_anulacion DATETIME NULL,
      anulado_por INT NULL,
      creado_por INT,
      creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (ambito_id) REFERENCES ambitos(id) ON DELETE RESTRICT,
      FOREIGN KEY (comisionado_id) REFERENCES users(id) ON DELETE RESTRICT,
      FOREIGN KEY (asignacion_id) REFERENCES vehiculo_asignaciones(id) ON DELETE RESTRICT,
      FOREIGN KEY (comision_id) REFERENCES comisiones(id) ON DELETE SET NULL,
      FOREIGN KEY (anulado_por) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (creado_por) REFERENCES users(id) ON DELETE SET NULL,
      UNIQUE KEY unique_numero_anio (numero, anio),
      INDEX idx_anio_estado (anio, estado),
      INDEX idx_ambito (ambito_id),
      INDEX idx_comisionado (comisionado_id),
      INDEX idx_asignacion (asignacion_id),
      INDEX idx_fecha_salida (fecha_salida)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],

  ['papeleta_detalles_dia', `
    CREATE TABLE IF NOT EXISTS papeleta_detalles_dia (
      id INT AUTO_INCREMENT PRIMARY KEY,
      papeleta_id INT NOT NULL,
      dia INT NOT NULL,
      fecha DATE NOT NULL,
      destino TEXT NOT NULL,
      hora_salida TIME NOT NULL,
      km_salida INT NOT NULL,
      hora_retorno TIME NOT NULL,
      km_retorno INT NOT NULL,
      comprobante VARCHAR(50),
      galones DECIMAL(11, 3),
      monto DECIMAL(11, 2),
      observaciones TEXT,
      creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (papeleta_id) REFERENCES papeletas_salida(id) ON DELETE CASCADE,
      UNIQUE KEY unique_papeleta_dia (papeleta_id, dia)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],

  ['vales_combustible', `
    CREATE TABLE IF NOT EXISTS vales_combustible (
      id INT AUTO_INCREMENT PRIMARY KEY,
      papeleta_id INT NOT NULL,
      numero VARCHAR(20) NOT NULL,
      anio INT NOT NULL,
      ambito_id INT NOT NULL,
      fecha DATE NOT NULL,
      proveedor_id INT NOT NULL,
      justificacion TEXT NOT NULL,
      observacion TEXT,
      comprobante_numero VARCHAR(50),
      comprobante_fecha DATE NULL,
      estado ENUM('VIGENTE', 'ANULADO') NOT NULL DEFAULT 'VIGENTE',
      creado_por INT,
      creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (papeleta_id) REFERENCES papeletas_salida(id) ON DELETE RESTRICT,
      FOREIGN KEY (ambito_id) REFERENCES ambitos(id) ON DELETE RESTRICT,
      FOREIGN KEY (proveedor_id) REFERENCES proveedores(id) ON DELETE RESTRICT,
      FOREIGN KEY (creado_por) REFERENCES users(id) ON DELETE SET NULL,
      UNIQUE KEY unique_papeleta (papeleta_id),
      UNIQUE KEY unique_numero_anio (numero, anio),
      INDEX idx_fecha (fecha)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],

  ['vale_combustible_detalles', `
    CREATE TABLE IF NOT EXISTS vale_combustible_detalles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vale_id INT NOT NULL,
      combustible_id INT NOT NULL,
      detalle VARCHAR(255),
      cantidad DECIMAL(11, 3) NOT NULL,
      precio_unitario DECIMAL(11, 2) NULL,
      sub_total DECIMAL(11, 2) NULL,
      creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (vale_id) REFERENCES vales_combustible(id) ON DELETE CASCADE,
      FOREIGN KEY (combustible_id) REFERENCES combustibles(id) ON DELETE RESTRICT,
      INDEX idx_vale (vale_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`],
];

const migration = async () => {
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ambitos' AND COLUMN_NAME = 'codigo'`
    );
    if (cols.length === 0) {
      await pool.query('ALTER TABLE ambitos ADD COLUMN codigo VARCHAR(3) NULL AFTER nombre_largo');
      console.log('✅ Columna ambitos.codigo agregada');
    }

    for (const [nombre, ddl] of TABLAS) {
      await pool.query(ddl);
      console.log(`✅ Tabla ${nombre} lista`);
    }
  } catch (error) {
    console.error('❌ Error en migración 022 (papeletas):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
