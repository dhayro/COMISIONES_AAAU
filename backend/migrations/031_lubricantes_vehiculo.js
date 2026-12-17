// Migración 031: el maestro de combustibles distingue COMBUSTIBLE y LUBRICANTE, y cada vehículo
// tiene los lubricantes que puede pedir en sus vales (vehiculo_lubricantes).
// Carga inicial idempotente (solo llena lo que está vacío):
//   - Lubricantes de uso común en el maestro.
//   - Combustible por clase: camionetas DIESEL B5; motos, deslizadores y motores fuera de borda GASOHOL 90.
//   - Lubricantes por clase de vehículo (solo a los que aún no tienen ninguno).
//   - Condición BUENA a los vehículos sin condición.
const { pool } = require('../config/database');

const LUBRICANTES = [
  ['ACEITE MOTOR', 'GALON'],
  ['ACEITE 2 TIEMPOS', 'GALON'],
  ['ACEITE DE TRANSMISION', 'GALON'],
  ['ACEITE HIDRAULICO', 'GALON'],
  ['REFRIGERANTE', 'GALON'],
  ['LIQUIDO DE FRENOS', 'LITRO'],
  ['GRASA', 'KILO'],
];

// clase del vehículo (expresión regular) -> [combustible, lubricantes]
const POR_CLASE = [
  [/CAMIONETA|CAMION|AUTO|STATION|VAN|BUS/, 'DIESEL B5',
    ['ACEITE MOTOR', 'ACEITE DE TRANSMISION', 'ACEITE HIDRAULICO', 'REFRIGERANTE', 'LIQUIDO DE FRENOS', 'GRASA']],
  // Antes que motos: "MOTOR FUERA DE BORDA" también contiene "MOTO".
  [/FUERA DE BORDA|DESLIZADOR|BOTE|LANCHA|PEQUE/, 'GASOHOL 90', ['ACEITE 2 TIEMPOS', 'ACEITE DE TRANSMISION', 'GRASA']],
  [/MOTOCICLETA|MOTO|TRIMOTO/, 'GASOHOL 90', ['ACEITE MOTOR', 'LIQUIDO DE FRENOS']],
];

const migration = async () => {
  try {
    const [cols] = await pool.query(
      `SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'combustibles' AND COLUMN_NAME = 'tipo'`
    );
    if (!cols.length) {
      await pool.query(
        "ALTER TABLE combustibles ADD COLUMN tipo ENUM('COMBUSTIBLE','LUBRICANTE') NOT NULL DEFAULT 'COMBUSTIBLE' AFTER nombre"
      );
      await pool.query(
        "UPDATE combustibles SET tipo = 'LUBRICANTE' WHERE nombre REGEXP 'ACEITE|LUBRIC|GRASA|REFRIGER|HIDRAUL|FRENO|VALVULINA'"
      );
    }
    await pool.query(
      `CREATE TABLE IF NOT EXISTS vehiculo_lubricantes (
         vehiculo_id INT NOT NULL,
         combustible_id INT NOT NULL,
         PRIMARY KEY (vehiculo_id, combustible_id),
         CONSTRAINT fk_vl_vehiculo FOREIGN KEY (vehiculo_id) REFERENCES vehiculos(id),
         CONSTRAINT fk_vl_combustible FOREIGN KEY (combustible_id) REFERENCES combustibles(id)
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );

    // ----- Carga inicial -----
    for (const [nombre, unidad] of LUBRICANTES) {
      const [[ex]] = await pool.query('SELECT id FROM combustibles WHERE nombre = ?', [nombre]);
      if (!ex) await pool.query("INSERT INTO combustibles (nombre, tipo, unidad_medida) VALUES (?, 'LUBRICANTE', ?)", [nombre, unidad]);
    }
    const [productos] = await pool.query('SELECT id, nombre FROM combustibles WHERE activo = 1');
    const idDe = (n) => productos.find((p) => p.nombre === n)?.id;
    const [vehiculos] = await pool.query('SELECT id, clase, combustible_id FROM vehiculos');
    let conCombustible = 0;
    let conLubricantes = 0;
    for (const v of vehiculos) {
      const regla = POR_CLASE.find(([re]) => re.test(v.clase || ''));
      if (!regla) continue;
      const [, combustible, lubricantes] = regla;
      if (!v.combustible_id && idDe(combustible)) {
        await pool.query('UPDATE vehiculos SET combustible_id = ? WHERE id = ?', [idDe(combustible), v.id]);
        conCombustible += 1;
      }
      const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM vehiculo_lubricantes WHERE vehiculo_id = ?', [v.id]);
      if (!n) {
        const ids = lubricantes.map(idDe).filter(Boolean);
        for (const id of ids) await pool.query('INSERT INTO vehiculo_lubricantes (vehiculo_id, combustible_id) VALUES (?, ?)', [v.id, id]);
        if (ids.length) conLubricantes += 1;
      }
    }
    const [r] = await pool.query("UPDATE vehiculos SET condicion = 'BUENA' WHERE condicion IS NULL OR condicion = ''");
    console.log(`✅ lubricantes listos (combustible asignado a ${conCombustible}, lubricantes a ${conLubricantes}, condición BUENA a ${r.affectedRows} vehículos)`);
  } catch (error) {
    console.error('❌ Error en migración 031 (lubricantes del vehículo):', error.message);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
};

migration();
