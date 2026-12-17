// Migración 034: un usuario puede pertenecer a varios ámbitos (tabla user_ambitos) y el autorizador de
// viáticos de cada ámbito pasa a ser una persona del sistema (ambitos.autorizador_user_id) en vez de texto libre.
// - users.ambito_id queda como ámbito principal (no cambia el código que ya lo usa).
// - Se carga user_ambitos con el ámbito principal de cada usuario. Es idempotente.
// - Se quita ambitos.autorizador_nombre (creado hoy, sin datos): solo si todas sus filas están vacías.
const { pool } = require('../config/database');

const existeColumna = async (tabla, columna) => {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabla, columna]
  );
  return rows.length > 0;
};

const existeFk = async (tabla, nombre) => {
  const [rows] = await pool.query(
    `SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?`,
    [tabla, nombre]
  );
  return rows.length > 0;
};

const migration = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_ambitos (
        user_id INT NOT NULL,
        ambito_id INT NOT NULL,
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, ambito_id),
        INDEX idx_user_ambitos_ambito (ambito_id),
        CONSTRAINT fk_user_ambitos_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_user_ambitos_ambito FOREIGN KEY (ambito_id) REFERENCES ambitos(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    const [carga] = await pool.query(
      `INSERT IGNORE INTO user_ambitos (user_id, ambito_id)
       SELECT id, ambito_id FROM users WHERE ambito_id IS NOT NULL`
    );
    console.log(`✅ user_ambitos lista (${carga.affectedRows} pertenencias cargadas desde el ámbito principal)`);

    if (!(await existeColumna('ambitos', 'autorizador_user_id'))) {
      await pool.query('ALTER TABLE ambitos ADD COLUMN autorizador_user_id INT NULL AFTER telefono');
    }
    if (!(await existeFk('ambitos', 'fk_ambitos_autorizador'))) {
      await pool.query(
        'ALTER TABLE ambitos ADD CONSTRAINT fk_ambitos_autorizador FOREIGN KEY (autorizador_user_id) REFERENCES users(id) ON DELETE SET NULL'
      );
    }
    console.log('✅ ambitos.autorizador_user_id listo');

    if (await existeColumna('ambitos', 'autorizador_nombre')) {
      const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM ambitos WHERE autorizador_nombre IS NOT NULL');
      if (n > 0) throw new Error(`ambitos.autorizador_nombre tiene ${n} valor(es); revisar antes de quitarla`);
      await pool.query('ALTER TABLE ambitos DROP COLUMN autorizador_nombre');
      console.log('✅ ambitos.autorizador_nombre quitada (sin datos)');
    }
  } catch (error) {
    console.error('❌ Error en migración 034 (usuarios multi-ámbito):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = migration;
