// Migración 033: persona que autoriza los viáticos de cada ámbito (campo VC_VIATICOS_AUTORIZACION
// del reporte para el Portal de Transparencia). Se agrega la columna si falta; no toca los datos existentes.
const { pool } = require('../config/database');

const migration = async () => {
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ambitos' AND COLUMN_NAME = 'autorizador_nombre'`
    );
    if (cols.length === 0) {
      await pool.query('ALTER TABLE ambitos ADD COLUMN autorizador_nombre VARCHAR(150) NULL AFTER telefono');
      console.log('✅ Columna ambitos.autorizador_nombre creada');
    } else {
      console.log('ℹ️  Columna ambitos.autorizador_nombre ya existe');
    }
  } catch (error) {
    console.error('❌ Error en migración 033 (ambitos.autorizador_nombre):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = migration;
