// Respaldo de la BD en JSON (solo lectura) para crear la BD de prueba.
// Uso: node tests/respaldar-bd.js [carpeta-destino]
// Por cada tabla escribe <tabla>.create.sql y <tabla>.json; por cada vista, <vista>.view.sql.
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const ahora = new Date();
const marca = `${ahora.getFullYear()}${String(ahora.getMonth() + 1).padStart(2, '0')}${String(ahora.getDate()).padStart(2, '0')}_${String(
  ahora.getHours()
).padStart(2, '0')}${String(ahora.getMinutes()).padStart(2, '0')}`;
const DIR = process.argv[2] || path.join(process.env.USERPROFILE || '.', 'backups_comisiones', marca);

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    port: process.env.DB_PORT || 3306,
    database: process.env.DB_NAME,
    dateStrings: true, // fechas como texto: se restauran sin desplazamiento de zona horaria
  });
  fs.mkdirSync(DIR, { recursive: true });

  const [objetos] = await c.query(
    'SELECT TABLE_NAME AS nombre, TABLE_TYPE AS tipo FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME'
  );
  let tablas = 0;
  let filasTotal = 0;
  for (const { nombre, tipo } of objetos) {
    if (tipo === 'VIEW') {
      const [[v]] = await c.query(`SHOW CREATE VIEW \`${nombre}\``);
      fs.writeFileSync(path.join(DIR, `${nombre}.view.sql`), v['Create View']);
      continue;
    }
    const [[t]] = await c.query(`SHOW CREATE TABLE \`${nombre}\``);
    const [filas] = await c.query(`SELECT * FROM \`${nombre}\``);
    fs.writeFileSync(path.join(DIR, `${nombre}.create.sql`), t['Create Table']);
    fs.writeFileSync(path.join(DIR, `${nombre}.json`), JSON.stringify(filas));
    tablas++;
    filasTotal += filas.length;
  }
  console.log(`Respaldo en ${DIR}: ${tablas} tablas, ${filasTotal} filas, ${objetos.length - tablas} vistas`);
  await c.end();
})().catch((e) => {
  console.error('ERROR', e.message);
  process.exit(1);
});
