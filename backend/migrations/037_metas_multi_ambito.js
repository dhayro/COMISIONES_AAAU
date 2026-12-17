// Migración 037: una meta puede asignarse a varios ámbitos (tabla meta_ambitos).
// metas.ambito_id queda como ámbito principal (el primero de la lista) para compatibilidad.
// Backfill: cada meta con ambito_id pasa a meta_ambitos. Idempotente.
const { pool } = require('../config/database');

const migration = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS meta_ambitos (
        meta_id INT NOT NULL,
        ambito_id INT NOT NULL,
        PRIMARY KEY (meta_id, ambito_id),
        KEY idx_meta_ambitos_ambito (ambito_id),
        CONSTRAINT fk_meta_ambitos_meta FOREIGN KEY (meta_id) REFERENCES metas(id) ON DELETE CASCADE,
        CONSTRAINT fk_meta_ambitos_ambito FOREIGN KEY (ambito_id) REFERENCES ambitos(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ tabla meta_ambitos lista');

    const [r] = await pool.query(
      `INSERT IGNORE INTO meta_ambitos (meta_id, ambito_id)
       SELECT id, ambito_id FROM metas WHERE ambito_id IS NOT NULL`
    );
    console.log(`✅ asignaciones de metas pasadas a meta_ambitos: ${r.affectedRows}`);
  } catch (error) {
    console.error('❌ Error en migración 037 (metas multi ámbito):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = migration;
