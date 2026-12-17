// Migración 025: la misma placa puede registrarse en varios ámbitos (como en SISAD,
// donde un vehículo de la sede también figura en las ALA que lo usan).
// - placa pasa de VARCHAR(10) a VARCHAR(15) (embarcaciones: IQ-67706-BF).
// - UNIQUE(placa) se reemplaza por UNIQUE(placa, ambito_id).
const { pool } = require('../config/database');

const migration = async () => {
  try {
    await pool.query('ALTER TABLE vehiculos MODIFY placa VARCHAR(15) NOT NULL');

    const [indices] = await pool.query(
      `SELECT INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columnas
         FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vehiculos' AND NON_UNIQUE = 0 AND INDEX_NAME <> 'PRIMARY'
        GROUP BY INDEX_NAME`
    );
    for (const i of indices.filter((x) => x.columnas === 'placa')) {
      await pool.query(`ALTER TABLE vehiculos DROP INDEX \`${i.INDEX_NAME}\``);
      console.log(`✅ Índice único ${i.INDEX_NAME}(placa) eliminado`);
    }
    if (!indices.some((x) => x.columnas === 'placa,ambito_id')) {
      await pool.query('ALTER TABLE vehiculos ADD UNIQUE KEY uq_vehiculos_placa_ambito (placa, ambito_id)');
    }
    console.log('✅ vehiculos: placa VARCHAR(15) y única por ámbito');
  } catch (error) {
    console.error('❌ Error en migración 025 (vehiculos):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
