// Migración 036: cada formato de emisión guarda el ámbito en que se emitió (formato_emisiones.ambito_id).
// Así el listado de emisión muestra solo los formatos del ámbito activo, sin depender del ámbito principal
// del creador. Backfill: formatos con comisión → ámbito de la comisión; formatos directos → ámbito principal
// del creador (users.ambito_id). Idempotente.
const { pool } = require('../config/database');

const existeColumna = async (tabla, columna) => {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabla, columna]
  );
  return rows.length > 0;
};

const migration = async () => {
  try {
    if (!(await existeColumna('formato_emisiones', 'ambito_id'))) {
      await pool.query(`ALTER TABLE formato_emisiones ADD COLUMN ambito_id INT NULL AFTER usuario_id`);
      await pool.query(`ALTER TABLE formato_emisiones ADD CONSTRAINT fk_formato_ambito FOREIGN KEY (ambito_id) REFERENCES ambitos(id) ON DELETE SET NULL`);
      console.log('✅ columna formato_emisiones.ambito_id creada');
    }

    const [c] = await pool.query(
      `UPDATE formato_emisiones fe JOIN comisiones c ON c.id = fe.comision_id
          SET fe.ambito_id = c.ambito_id
        WHERE fe.ambito_id IS NULL AND fe.comision_id IS NOT NULL`
    );
    const [d] = await pool.query(
      `UPDATE formato_emisiones fe JOIN users u ON u.id = fe.usuario_id
          SET fe.ambito_id = u.ambito_id
        WHERE fe.ambito_id IS NULL AND fe.comision_id IS NULL`
    );
    console.log(`✅ ámbito asignado: ${c.affectedRows} con comisión, ${d.affectedRows} directos`);
  } catch (error) {
    console.error('❌ Error en migración 036 (ámbito de formatos):', error.message);
    throw error;
  }
};

if (require.main === module) {
  migration().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = migration;
