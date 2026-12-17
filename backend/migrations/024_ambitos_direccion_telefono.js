// Migración 024: dirección y teléfono de los ámbitos (datos tomados de SISAD tbl_area).
// Agrega las columnas si faltan y las llena solo donde están vacías.
const { pool } = require('../config/database');

const DATOS = [
  // [codigo, direccion, telefono]
  ['102', 'JR. MARAÑÓN N° 351 CALLERIA - CORONEL PORTILLO - UCAYALI', '061571780'],
  ['017', 'Jr. MARAÑON N° 351 CALLERIA PUCALLPA', null],
  ['026', 'Av. DEL EJERCITO N° 441 - SAN RAMON - CHANCHAMAYO', null],
  ['044', 'AV. PACHECO N° 871 - TARMA', null],
  ['037', 'JR. ENE Nº 280 MZ 14 2DO PISO - ATALAYA', null],
];

const migration = async () => {
  try {
    const [cols] = await pool.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ambitos'
         AND COLUMN_NAME IN ('direccion', 'telefono')`
    );
    const existentes = cols.map((c) => c.COLUMN_NAME);
    if (!existentes.includes('direccion')) {
      await pool.query('ALTER TABLE ambitos ADD COLUMN direccion VARCHAR(255) NULL AFTER codigo');
    }
    if (!existentes.includes('telefono')) {
      await pool.query('ALTER TABLE ambitos ADD COLUMN telefono VARCHAR(30) NULL AFTER direccion');
    }
    console.log('✅ Columnas ambitos.direccion y ambitos.telefono listas');

    for (const [codigo, direccion, telefono] of DATOS) {
      const [r] = await pool.query(
        `UPDATE ambitos
            SET direccion = COALESCE(direccion, ?), telefono = COALESCE(telefono, ?)
          WHERE codigo = ?`,
        [direccion, telefono, codigo]
      );
      console.log(`${r.affectedRows ? '✅' : '⚠️ '} ámbito ${codigo} (${r.affectedRows} fila)`);
    }
  } catch (error) {
    console.error('❌ Error en migración 024 (ambitos):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
