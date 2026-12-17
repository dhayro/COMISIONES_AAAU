// Migración 028: rendición por día de papeletas más detallada.
// - papeleta_dia_rutas: tramos del día (origen → destino con horas), como "Rutas del Viaje" de formatos.
// - papeleta_dia_combustibles: comprobantes de combustible de la rendición de formatos (partida
//   23.1.3.1.1) enlazados a un día de la papeleta, con el combustible y los galones. Un comprobante
//   solo se enlaza una vez (UNIQUE rendicion_id); el monto, número y proveedor se leen de la rendición.
const { pool } = require('../config/database');

const migration = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS papeleta_dia_rutas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        detalle_dia_id INT NOT NULL,
        orden INT NOT NULL,
        origen VARCHAR(255) NOT NULL,
        hora_salida TIME NOT NULL,
        destino VARCHAR(255) NOT NULL,
        hora_llegada TIME NOT NULL,
        CONSTRAINT fk_pdr_dia FOREIGN KEY (detalle_dia_id) REFERENCES papeleta_detalles_dia(id) ON DELETE CASCADE,
        INDEX idx_pdr_dia (detalle_dia_id, orden)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS papeleta_dia_combustibles (
        id INT AUTO_INCREMENT PRIMARY KEY,
        detalle_dia_id INT NOT NULL,
        rendicion_id INT NOT NULL,
        combustible_id INT NOT NULL,
        galones DECIMAL(11, 3) NOT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_pdc_dia FOREIGN KEY (detalle_dia_id) REFERENCES papeleta_detalles_dia(id) ON DELETE CASCADE,
        CONSTRAINT fk_pdc_rendicion FOREIGN KEY (rendicion_id) REFERENCES rendiciones(id) ON DELETE CASCADE,
        CONSTRAINT fk_pdc_combustible FOREIGN KEY (combustible_id) REFERENCES combustibles(id),
        UNIQUE KEY uq_pdc_rendicion (rendicion_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    console.log('✅ papeleta_dia_rutas y papeleta_dia_combustibles listas');
  } catch (error) {
    console.error('❌ Error en migración 028 (rendición de papeletas):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
