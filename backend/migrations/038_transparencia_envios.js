// Migración 038: registro de formatos de viáticos ya enviados al Portal de Transparencia.
// Un formato aparece como enviado una sola vez; el reporte permite exportar solo los pendientes. Idempotente.
const { pool } = require('../config/database');

const migration = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS transparencia_envios (
        formato_emision_id INT NOT NULL PRIMARY KEY,
        fecha_envio DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        enviado_por INT NULL,
        CONSTRAINT fk_transp_envio_formato FOREIGN KEY (formato_emision_id) REFERENCES formato_emisiones(id) ON DELETE CASCADE,
        CONSTRAINT fk_transp_envio_usuario FOREIGN KEY (enviado_por) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ tabla transparencia_envios lista');
  } catch (error) {
    console.error('❌ Error en migración 038 (envíos al portal de transparencia):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = migration;
