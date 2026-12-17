// Migración 040: reparto de un comprobante por día (p. ej. hospedaje de varias noches) y solicitud de reparto del control.
// rendicion_dias: cada fila es la parte del monto de un comprobante que corresponde a un día. Si un comprobante no tiene
// filas aquí, se controla todo en su fecha (consumo o comprobante), como antes. Idempotente.
const { pool } = require('../config/database');

const existeColumna = async (tabla, columna) => {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabla, columna]
  );
  return rows.length > 0;
};
const existeTabla = async (tabla) => {
  const [rows] = await pool.query(
    `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tabla]
  );
  return rows.length > 0;
};

const migration = async () => {
  try {
    if (!(await existeTabla('rendicion_dias'))) {
      await pool.query(`
        CREATE TABLE rendicion_dias (
          id INT AUTO_INCREMENT PRIMARY KEY,
          rendicion_id INT NOT NULL,
          dia DATE NOT NULL,
          monto DECIMAL(12,2) NOT NULL,
          creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_rendicion_dias_rendicion (rendicion_id),
          INDEX idx_rendicion_dias_dia (dia),
          CONSTRAINT fk_rendicion_dias_rendicion FOREIGN KEY (rendicion_id) REFERENCES rendiciones(id) ON DELETE CASCADE
        )`);
      console.log('✅ tabla rendicion_dias creada');
    }
    if (!(await existeColumna('rendiciones', 'reparto_solicitado'))) {
      await pool.query('ALTER TABLE rendiciones ADD COLUMN reparto_solicitado TINYINT(1) NOT NULL DEFAULT 0');
      console.log('✅ columna rendiciones.reparto_solicitado creada');
    }
  } catch (error) {
    console.error('❌ Error en migración 040 (reparto por día):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = migration;
