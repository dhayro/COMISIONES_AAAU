// Migración 027: marca de "proveedor de grifo" en proveedores.
// El vale de combustible solo ofrece los proveedores marcados. Los que ya se usaron en algún
// vale se marcan de inicio para no perderlos en el listado del vale.
const { pool } = require('../config/database');

const migration = async () => {
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'proveedores' AND COLUMN_NAME = 'es_grifo'`
    );
    if (!cols.length) {
      await pool.query('ALTER TABLE proveedores ADD COLUMN es_grifo TINYINT(1) NOT NULL DEFAULT 0 AFTER contacto_nombre');
      const [r] = await pool.query(
        'UPDATE proveedores SET es_grifo = 1 WHERE id IN (SELECT DISTINCT proveedor_id FROM vales_combustible)'
      );
      console.log(`✅ proveedores.es_grifo creado; ${r.affectedRows} proveedor(es) ya usados en vales marcados como grifo`);
    } else {
      console.log('✅ proveedores.es_grifo ya existe');
    }
  } catch (error) {
    console.error('❌ Error en migración 027 (proveedores.es_grifo):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
