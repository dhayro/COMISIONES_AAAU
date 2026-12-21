// Migración 042: cuenta del Banco de la Nación del comisionado.
// Agrega users.cuenta_bn (VARCHAR 20, NULL). Se muestra en el Anexo N° 02 debajo del nombre ("Cte. BN ...").
// Idempotente: si la columna ya existe, no hace nada.
const { pool } = require('../config/database');

const existeColumna = async () => {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'cuenta_bn'`
  );
  return rows.length > 0;
};

const migration = async () => {
  try {
    if (await existeColumna()) {
      console.log('ℹ️  users.cuenta_bn ya existe, no se modifica');
      return;
    }
    await pool.query('ALTER TABLE users ADD COLUMN cuenta_bn VARCHAR(20) NULL AFTER dni');
    console.log('✅ Columna users.cuenta_bn agregada');
  } catch (error) {
    console.error('❌ Error en migración 042 (cuenta_bn):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = migration;
