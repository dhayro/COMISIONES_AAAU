// Migración 026: maestro de correlativos de papeletas y vales.
// papeleta_correlativos guarda, por ámbito + tipo + año, el número desde el que se empezó
// (numero_inicial) y quién lo cambió por última vez (actualizado_por).
const { pool } = require('../config/database');

const migration = async () => {
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'papeleta_correlativos'
          AND COLUMN_NAME IN ('numero_inicial', 'actualizado_por')`
    );
    const existentes = cols.map((c) => c.COLUMN_NAME);
    if (!existentes.includes('numero_inicial')) {
      await pool.query('ALTER TABLE papeleta_correlativos ADD COLUMN numero_inicial INT NOT NULL DEFAULT 1 AFTER anio');
    }
    if (!existentes.includes('actualizado_por')) {
      await pool.query(
        `ALTER TABLE papeleta_correlativos
           ADD COLUMN actualizado_por INT NULL AFTER ultimo_numero,
           ADD CONSTRAINT fk_papcorr_actualizado_por FOREIGN KEY (actualizado_por) REFERENCES users(id) ON DELETE SET NULL`
      );
    }
    console.log('✅ papeleta_correlativos: numero_inicial y actualizado_por listos');
  } catch (error) {
    console.error('❌ Error en migración 026 (papeleta_correlativos):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
