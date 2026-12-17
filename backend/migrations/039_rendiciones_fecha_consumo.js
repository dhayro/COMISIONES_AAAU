// Migración 039: fecha real de consumo de cada comprobante de rendición.
// Si el comprobante dice que el consumo fue otro día (consumo_distinto = 1), el tope diario de viáticos
// se controla por fecha_consumo y no por fecha_comprobante. Sin dato, se usa fecha_comprobante. Idempotente.
const { pool } = require('../config/database');

const existeColumna = async (tabla, columna) => {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabla, columna]
  );
  return rows.length > 0;
};

const migration = async () => {
  try {
    if (!(await existeColumna('rendiciones', 'fecha_consumo'))) {
      await pool.query('ALTER TABLE rendiciones ADD COLUMN fecha_consumo DATE NULL AFTER fecha_comprobante');
      console.log('✅ columna rendiciones.fecha_consumo creada');
    }
    if (!(await existeColumna('rendiciones', 'consumo_distinto'))) {
      await pool.query('ALTER TABLE rendiciones ADD COLUMN consumo_distinto TINYINT(1) NOT NULL DEFAULT 0 AFTER fecha_consumo');
      console.log('✅ columna rendiciones.consumo_distinto creada');
    }
  } catch (error) {
    console.error('❌ Error en migración 039 (fecha de consumo en rendiciones):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = migration;
