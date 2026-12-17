// Migración 032: el precio unitario del vale guarda 4 decimales. Así se puede registrar el monto total
// que cobró el grifo (vale de crédito) y derivar el precio sin que galones × precio deje de cuadrar.
// comprobante_numero / comprobante_fecha del vale pasan a ser el N° y la fecha del vale de crédito del grifo.
const { pool } = require('../config/database');

const migration = async () => {
  try {
    const [[col]] = await pool.query(
      `SELECT NUMERIC_SCALE AS escala FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vale_combustible_detalles' AND COLUMN_NAME = 'precio_unitario'`
    );
    if (col && Number(col.escala) < 4) {
      await pool.query('ALTER TABLE vale_combustible_detalles MODIFY precio_unitario DECIMAL(12,4) NULL');
    }
    console.log('✅ precio unitario del vale con 4 decimales');
  } catch (error) {
    console.error('❌ Error en migración 032 (precio del vale de crédito):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
