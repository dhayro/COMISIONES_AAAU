// Migración 029: cada tramo de la rendición por día lleva su propio kilometraje (salida y llegada),
// porque el parte diario se detalla por tramo. El km del día pasa a ser el del primer y último tramo.
// Tramos ya guardados: el primero toma el km de salida del día y el último el de retorno.
const { pool } = require('../config/database');

const existeColumna = async (columna) => {
  const [r] = await pool.query(
    `SELECT 1 FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'papeleta_dia_rutas' AND COLUMN_NAME = ?`,
    [columna]
  );
  return r.length > 0;
};

const migration = async () => {
  try {
    if (!(await existeColumna('km_salida'))) {
      await pool.query('ALTER TABLE papeleta_dia_rutas ADD COLUMN km_salida INT NULL AFTER hora_salida');
    }
    if (!(await existeColumna('km_llegada'))) {
      await pool.query('ALTER TABLE papeleta_dia_rutas ADD COLUMN km_llegada INT NULL AFTER hora_llegada');
    }
    const [a] = await pool.query(
      `UPDATE papeleta_dia_rutas r
         JOIN papeleta_detalles_dia d ON d.id = r.detalle_dia_id
          SET r.km_salida = d.km_salida
        WHERE r.km_salida IS NULL
          AND r.orden = (SELECT MIN(orden) FROM (SELECT detalle_dia_id, orden FROM papeleta_dia_rutas) x WHERE x.detalle_dia_id = r.detalle_dia_id)`
    );
    const [b] = await pool.query(
      `UPDATE papeleta_dia_rutas r
         JOIN papeleta_detalles_dia d ON d.id = r.detalle_dia_id
          SET r.km_llegada = d.km_retorno
        WHERE r.km_llegada IS NULL
          AND r.orden = (SELECT MAX(orden) FROM (SELECT detalle_dia_id, orden FROM papeleta_dia_rutas) x WHERE x.detalle_dia_id = r.detalle_dia_id)`
    );
    console.log(`✅ papeleta_dia_rutas con km por tramo (completados: ${a.affectedRows} salidas, ${b.affectedRows} llegadas)`);
  } catch (error) {
    console.error('❌ Error en migración 029 (km por tramo):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
