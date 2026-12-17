// Migración 035: historial de autorizadores de viáticos por ámbito. Cada autorizador tiene fecha de inicio y
// fin; el último queda con fin abierto (NULL) hasta que se registre otro. Idempotente.
// Pasa el autorizador único (ambitos.autorizador_user_id, migración 034) a este historial y luego lo quita.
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
      CREATE TABLE IF NOT EXISTS ambito_autorizadores (
        id INT AUTO_INCREMENT PRIMARY KEY,
        ambito_id INT NOT NULL,
        user_id INT NOT NULL,
        fecha_inicio DATE NOT NULL,
        fecha_fin DATE NULL COMMENT 'NULL = vigente hasta que se registre otro autorizador',
        creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_amb_aut_ambito_fecha (ambito_id, fecha_inicio),
        CONSTRAINT fk_amb_aut_ambito FOREIGN KEY (ambito_id) REFERENCES ambitos(id) ON DELETE CASCADE,
        CONSTRAINT fk_amb_aut_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ tabla ambito_autorizadores lista');

    if (await existeColumna('ambitos', 'autorizador_user_id')) {
      // Autorizador único que ya estuviera asignado: vigente desde hoy (no hay fecha previa registrada).
      const [pasa] = await pool.query(
        `INSERT INTO ambito_autorizadores (ambito_id, user_id, fecha_inicio)
         SELECT a.id, a.autorizador_user_id, CURDATE() FROM ambitos a
          WHERE a.autorizador_user_id IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM ambito_autorizadores aa WHERE aa.ambito_id = a.id)`
      );
      console.log(`✅ autorizadores pasados al historial: ${pasa.affectedRows}`);
      if (await existeFk('ambitos', 'fk_ambitos_autorizador')) {
        await pool.query('ALTER TABLE ambitos DROP FOREIGN KEY fk_ambitos_autorizador');
      }
      await pool.query('ALTER TABLE ambitos DROP COLUMN autorizador_user_id');
      console.log('✅ ambitos.autorizador_user_id quitada');
    }
  } catch (error) {
    console.error('❌ Error en migración 035 (historial de autorizadores):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = migration;
