// Migración 023: datos iniciales del módulo Papeletas (ESCRIBE DATOS).
// - Asigna ambitos.codigo solo donde está vacío (102 = AAA UCAYALI, etc.).
// - Carga el catálogo de combustibles (INSERT IGNORE: no duplica).
const { pool } = require('../config/database');

const CODIGOS_AMBITO = [
  ['AAA UCAYALI', '102'],
  ['ALA PUCALLPA', '017'],
  ['ALA PERENE', '026'],
  ['ALA TARMA', '044'],
  ['ALA ATALAYA', '037'],
];

const COMBUSTIBLES = ['DIESEL B5', 'GASOLINA 90 OCT', 'GASOLINA 95 OCT', 'GASOHOL 90', 'ACEITE MOTOR'];

const migration = async () => {
  try {
    for (const [nombreCorto, codigo] of CODIGOS_AMBITO) {
      const [r] = await pool.query(
        `UPDATE ambitos SET codigo = ?
         WHERE codigo IS NULL AND REPLACE(UPPER(nombre_corto), 'É', 'E') = ?`,
        [codigo, nombreCorto]
      );
      console.log(`${r.affectedRows ? '✅' : '⚠️ '} ${nombreCorto} → ${codigo} (${r.affectedRows} fila)`);
    }

    for (const nombre of COMBUSTIBLES) {
      await pool.query('INSERT IGNORE INTO combustibles (nombre) VALUES (?)', [nombre]);
    }
    console.log(`✅ Catálogo de combustibles listo (${COMBUSTIBLES.length})`);
  } catch (error) {
    console.error('❌ Error en migración 023 (datos papeletas):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
