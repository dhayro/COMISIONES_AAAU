// Migración 030: cada vehículo puede tener definido el combustible que usa. El vale de suministro
// de sus papeletas solo ofrece ese combustible (el usuario solo indica los galones).
const { pool } = require('../config/database');

const migration = async () => {
  try {
    const [cols] = await pool.query(
      `SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vehiculos' AND COLUMN_NAME = 'combustible_id'`
    );
    if (!cols.length) {
      await pool.query('ALTER TABLE vehiculos ADD COLUMN combustible_id INT NULL AFTER condicion');
      await pool.query(
        'ALTER TABLE vehiculos ADD CONSTRAINT fk_vehiculos_combustible FOREIGN KEY (combustible_id) REFERENCES combustibles(id)'
      );
    }
    console.log('✅ vehiculos.combustible_id listo');
  } catch (error) {
    console.error('❌ Error en migración 030 (combustible del vehículo):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
