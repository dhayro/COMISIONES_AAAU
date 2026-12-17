// Migración 041: historial de observaciones de comprobantes.
// Cada fila es una observación (el control pide el día de cada noche, o el comprobante queda RECHAZADO) con el estado
// del comprobante antes de la observación (antes) y, cuando el usuario responde, el estado después (despues).
// Así se puede ver qué se observó, qué se corrigió y quién respondió. Idempotente.
const { pool } = require('../config/database');

const existeTabla = async (tabla) => {
  const [rows] = await pool.query(
    `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tabla]
  );
  return rows.length > 0;
};

const migration = async () => {
  try {
    if (!(await existeTabla('rendicion_observaciones'))) {
      await pool.query(`
        CREATE TABLE rendicion_observaciones (
          id INT AUTO_INCREMENT PRIMARY KEY,
          rendicion_id INT NOT NULL,
          tipo ENUM('RECHAZO','REPARTO') NOT NULL,
          motivo TEXT NULL,
          observado_por INT NULL,
          fecha_observacion DATETIME NULL,
          antes TEXT NULL,
          fecha_respuesta DATETIME NULL,
          respondido_por INT NULL,
          despues TEXT NULL,
          creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_obs_rendicion (rendicion_id),
          INDEX idx_obs_respuesta (fecha_respuesta),
          CONSTRAINT fk_obs_rendicion FOREIGN KEY (rendicion_id) REFERENCES rendiciones(id) ON DELETE CASCADE
        )`);
      console.log('✅ tabla rendicion_observaciones creada');
    }
  } catch (error) {
    console.error('❌ Error en migración 041 (observaciones):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = migration;
