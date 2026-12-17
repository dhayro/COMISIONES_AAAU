// Importa el personal (personal_SISAD_20261210.csv) y los vehículos con sus choferes de SISAD.
//
//   node scripts/importar_personal_vehiculos_sisad.js --base=comisiones_test            (simulación)
//   node scripts/importar_personal_vehiculos_sisad.js --base=comisiones_test --aplicar  (escribe)
//
// Reglas acordadas:
// - Usuarios nuevos: username en minúsculas sin tildes, contraseña inicial = DNI y obligados a
//   cambiarla; los INACTIVOS de SISAD se crean inactivos; rol 'usuario'.
// - Usuarios existentes: se completa el DNI si falta y se pone el cargo de SISAD. No se cambia
//   nombre, ámbito, correo ni estado.
// - Cargos: se crean los cargos de SISAD que no existan.
// - Correo: el de SISAD si es válido y nadie más lo usa; si no, <usuario>@sincorreo.local.
// - Vehículos: uno por placa y ámbito (como SISAD). Asignación activa si el chofer está activo.
// Todo va en una transacción: si algo falla no queda nada a medias. Se puede ejecutar de nuevo:
// lo que ya existe se omite.
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const BASE = arg('base');
const APLICAR = process.argv.includes('--aplicar');
const CSV = arg('csv') || path.join(__dirname, '..', '..', 'papeleta_replica', 'personal_SISAD_20261210.csv');
const FECHA_ASIGNACION = '2026-12-10';
const CREADO_POR = 1; // admin

const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const limpiarCargo = (s) => String(s || '').replace(/\t/g, ' ').replace(/Ì/g, 'Í').replace(/Ò/g, 'Ó').replace(/\s+/g, ' ').trim().toUpperCase();
const iniciales = (nombre) => nombre.split(/\s+/).filter(Boolean).map((p) => p.charAt(0).toUpperCase()).join('').substring(0, 10);
const correoValido = (c) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(c) && !/^a+@ana\.gob\.pe$/i.test(c);

const AMBITO_CSV = {
  'AUTORIDAD ADMINISTRATIVA DEL AGUA UCAYALI': '102',
  'ADMINISTRACION LOCAL DE AGUA PUCALLPA': '017',
  'ADMINISTRACION LOCAL DE AGUA PERENE': '026',
  'ADMINISTRACION LOCAL DE AGUA TARMA': '044',
  'ADMINISTRACION LOCAL DE AGUA ATALAYA': '037',
};
const OMITIR = new Set(['', 'PRUEBA']); // fila de prueba y fila sin usuario (duplicado de JSIESQUEN)

// [código ámbito, clase, marca, modelo, placa, choferes]
const VEHICULOS = [
  ['102', 'CAMIONETA', 'NISSAN', 'FRONTIER', 'EAB-632', 'MOYOLA NSEIJAS OFLORES'],
  ['102', 'CAMIONETA', 'FORD', 'RANGER 4X4', 'EAJ-785', 'MOYOLA NSEIJAS OFLORES'],
  ['102', 'CAMIONETA', 'MITSUBISHI', 'L-200', 'EGC-568', 'JCASOC MOYOLA NSEIJAS OFLORES'],
  ['102', 'CAMIONETA', 'TOYOTA', 'HILUX', 'EGS-484', 'EALIAGA MOYOLA NSEIJAS OFLORES'],
  ['102', 'CAMIONETA', 'MITSUBISHI', 'L-200', 'EGZ-802', 'NSEIJAS OFLORES'],
  ['102', 'DESLIZADOR', 'PIALZE', 'FLUVIAL 590', 'IQ-67706-BF', 'EALIAGA'],
  ['017', 'MOTOCICLETA', 'HONDA', 'XL 200', 'EA-3152', 'JFLORES'],
  ['017', 'MOTOCICLETA', 'HONDA', 'XL 200', 'EA-5836', 'LVALDIVIEZO'],
  ['017', 'MOTOCICLETA', 'HONDA', 'XL 200', 'EW-4628', 'PCRUZ'],
  ['017', 'CAMIONETA', 'MITSUBISHI', 'L-200', 'EGC-568', 'AVILCHEZV OFLORES TPEREA'],
  ['017', 'CAMIONETA', 'TOYOTA', 'HILUX', 'EGS-484', 'OFLORES TPEREA'],
  ['017', 'CAMIONETA', 'MITSUBISHI', 'L-200', 'EGZ-802', 'AVILCHEZV CAREVALO NSEIJAS OFLORES TPEREA'],
  ['026', 'MOTOCICLETA', 'HONDA', 'XL 200', 'EA-3006', 'EREATEGUI WSANCHEZ'],
  ['026', 'MOTOCICLETA', 'HONDA', 'XL 200', 'EA-3013', 'EREATEGUI VCAVANILLAS'],
  ['026', 'MOTOCICLETA', 'HONDA', 'XL 200', 'EB-9054', 'EREATEGUI VCAVANILLAS'],
  ['026', 'MOTOCICLETA', 'YAMAHA', 'XTZ 250', 'EB-8340', 'AESPINOZA EREATEGUI FMARTEL LARAUJO RRODRIGUEZ VCAVANILLAS'],
  ['026', 'CAMIONETA', 'NISSAN', 'FRONTIER', 'EAB-632',
    'AESPINOZA CCUEVA EREATEGUI FMARTEL JESPINOZA JROMERO LARAUJO MHERNANDEZ MCASAS NSEIJAS RURETA RCHANCA RRODRIGUEZ SMAYTA WSANCHEZ'],
  ['026', 'CAMIONETA', 'FORD', 'RANGER', 'EAJ-801', 'EREATEGUI FMARTEL MCASAS RURETA WSANCHEZ'],
  ['026', 'CAMIONETA', 'MITSUBISHI', 'L-200', 'EGC-575',
    'AESPINOZA EREATEGUI FMARTEL JROMERO LARAUJO MHERNANDEZ OFLORES RCHANCA RRODRIGUEZ SMAYTA WSANCHEZ'],
  ['026', 'CAMIONETA', 'TOYOTA', 'HILUX', 'EGS-484', 'NSEIJAS'],
  ['044', 'MOTOCICLETA', 'HONDA', 'XL 200', 'EA-3037', 'JPOMA VCARMEN'],
  ['044', 'MOTOCICLETA', 'HONDA', 'XL 200', 'EW-4712', 'JPOMA VCARMEN'],
  ['044', 'MOTOCICLETA', 'YAMAHA', 'XTZ 250', 'EB-8314', 'JMORALES JPOMA VCARMEN WCALIXTO'],
  ['044', 'CAMIONETA', 'TOYOTA', 'HILUX', 'EAE-228', 'JMORALES MCUADROS RARIAS RQUISPE'],
  ['044', 'CAMIONETA', 'MITSUBISHI', 'L-200', 'EGC-569', 'RARIAS RQUISPE VCARMEN WQUISPE'],
  ['037', 'MOTOR FUERA DE BORDA', 'YAMAHA', '40 HP', '40 HP', 'DSALAZAR ECHAVEZ JQUISPE JAMADO'],
  ['037', 'MOTOCICLETA', 'HONDA', 'XL 200', 'EA-2970', 'JAMADO'],
  ['037', 'MOTOCICLETA', 'HONDA', 'XL 200', 'NI-34480', 'JAMADO'],
  ['037', 'MOTOCICLETA', 'YAMAHA', 'XTZ 250', 'EB-8374', 'AMOZOMBITE EPAREDES JAMADO'],
  ['037', 'CAMIONETA', 'TOYOTA', 'HILUX', 'EAP-593', 'AMOZOMBITE DSALAZAR JQUISPE JAMADO'],
];

const leerCsv = () => {
  const lineas = fs.readFileSync(CSV, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter(Boolean);
  const cab = lineas[0].split(';');
  return lineas.slice(1).map((l) => Object.fromEntries(l.split(';').map((v, i) => [cab[i], v.trim()])));
};

(async () => {
  if (!BASE) {
    console.error('Indique la base: --base=comisiones_test o --base=comisiones_db');
    process.exit(1);
  }
  const c = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: BASE,
  });
  console.log(`Base: ${BASE} — ${APLICAR ? 'APLICANDO CAMBIOS' : 'SIMULACIÓN (no escribe; use --aplicar)'}\n`);
  const r = { cargosNuevos: 0, usuariosNuevos: 0, nuevosInactivos: 0, actualizados: 0, sinCorreo: [], vehiculos: 0, asignaciones: 0, asignacionesInactivas: 0, avisos: [] };

  await c.beginTransaction();
  try {
    const filas = leerCsv().filter((f) => !OMITIR.has(f.usuario.toUpperCase()));
    const [ambitos] = await c.query('SELECT id, codigo FROM ambitos WHERE codigo IS NOT NULL');
    const ambitoId = (codigo) => ambitos.find((a) => a.codigo === codigo)?.id;

    // ---- Cargos ----
    const [cargos] = await c.query('SELECT id, nombre FROM cargos');
    const cargoId = new Map(cargos.map((x) => [sinTildes(x.nombre), x.id]));
    for (const nombre of [...new Set(filas.map((f) => limpiarCargo(f.cargo)).filter(Boolean))]) {
      if (cargoId.has(sinTildes(nombre))) continue;
      const [ins] = await c.query('INSERT INTO cargos (nombre, activo) VALUES (?, 1)', [nombre]);
      cargoId.set(sinTildes(nombre), ins.insertId);
      r.cargosNuevos += 1;
    }

    // ---- Usuarios ----
    const [users] = await c.query('SELECT id, username, nombre, dni, email FROM users');
    const correosUsados = new Set(users.map((u) => u.email.toLowerCase()));
    const correosCsv = {};
    filas.forEach((f) => { const k = f.correo.toLowerCase(); correosCsv[k] = (correosCsv[k] || 0) + 1; });
    const idPorUsuario = new Map(); // USUARIO SISAD (mayúsculas) -> {id, activo}

    for (const f of filas) {
      const usuarioSisad = f.usuario.toUpperCase();
      const nombre = `${f.nombres} ${f.apellido_paterno} ${f.apellido_materno}`.replace(/\s+/g, ' ').trim().toUpperCase();
      const username = sinTildes(f.usuario).toLowerCase();
      const activo = f.estado === 'ACTIVO';
      const cargo = cargoId.get(sinTildes(limpiarCargo(f.cargo))) || null;
      const existente = users.find((u) => u.username.toLowerCase() === username)
        || users.find((u) => f.numero_documento && u.dni === f.numero_documento)
        || users.find((u) => sinTildes(u.nombre) === sinTildes(nombre));

      if (existente) {
        const dni = existente.dni && existente.dni.trim() ? existente.dni : f.numero_documento || null;
        await c.query('UPDATE users SET dni = ?, cargo_id = COALESCE(?, cargo_id) WHERE id = ?', [dni, cargo, existente.id]);
        r.actualizados += 1;
        idPorUsuario.set(usuarioSisad, { id: existente.id, activo: true });
        continue;
      }

      const ambito = ambitoId(AMBITO_CSV[sinTildes(f.ambito)]);
      if (!ambito) throw new Error(`Ámbito no reconocido para ${f.usuario}: ${f.ambito}`);
      if (!f.numero_documento) throw new Error(`${f.usuario} no tiene DNI para la contraseña inicial`);
      let email = f.correo.toLowerCase();
      if (!correoValido(email) || correosCsv[email] > 1 || correosUsados.has(email)) {
        email = `${username}@sincorreo.local`;
        r.sinCorreo.push(username);
      }
      correosUsados.add(email);
      const hash = await bcrypt.hash(f.numero_documento, 10);
      const [ins] = await c.query(
        `INSERT INTO users (nombre, username, email, password, dni, rol, ambito_id, cargo_id, activo, debe_cambiar_password, iniciales)
         VALUES (?, ?, ?, ?, ?, 'usuario', ?, ?, ?, 1, ?)`,
        [nombre, username, email, hash, f.numero_documento, ambito, cargo, activo ? 1 : 0, iniciales(nombre)]
      );
      users.push({ id: ins.insertId, username, nombre, dni: f.numero_documento, email });
      idPorUsuario.set(usuarioSisad, { id: ins.insertId, activo });
      r.usuariosNuevos += 1;
      if (!activo) r.nuevosInactivos += 1;
    }

    // Estado real de los usuarios existentes (para la asignación).
    const [estados] = await c.query('SELECT id, activo FROM users');
    const activoDe = new Map(estados.map((e) => [e.id, Boolean(e.activo)]));

    // ---- Vehículos y asignaciones ----
    for (const [codigo, clase, marca, modelo, placa, choferes] of VEHICULOS) {
      const amb = ambitoId(codigo);
      let [[v]] = await c.query('SELECT id FROM vehiculos WHERE placa = ? AND ambito_id = ?', [placa, amb]);
      if (!v) {
        const [ins] = await c.query(
          'INSERT INTO vehiculos (placa, clase, marca, modelo, ambito_id) VALUES (?, ?, ?, ?, ?)',
          [placa, clase, marca, modelo, amb]
        );
        v = { id: ins.insertId };
        r.vehiculos += 1;
      }
      for (const ch of choferes.split(' ')) {
        const u = idPorUsuario.get(ch);
        if (!u) { r.avisos.push(`${placa} (${codigo}): chofer ${ch} no encontrado`); continue; }
        const [[ya]] = await c.query('SELECT id FROM vehiculo_asignaciones WHERE vehiculo_id = ? AND chofer_id = ?', [v.id, u.id]);
        if (ya) continue;
        const activa = activoDe.get(u.id);
        await c.query(
          'INSERT INTO vehiculo_asignaciones (vehiculo_id, chofer_id, fecha_asignacion, activo, creado_por) VALUES (?, ?, ?, ?, ?)',
          [v.id, u.id, FECHA_ASIGNACION, activa ? 1 : 0, CREADO_POR]
        );
        r.asignaciones += 1;
        if (!activa) r.asignacionesInactivas += 1;
      }
    }

    if (APLICAR) await c.commit();
    else await c.rollback();
  } catch (error) {
    await c.rollback();
    console.error('❌ Error, no se aplicó nada:', error.message);
    process.exitCode = 1;
    await c.end();
    return;
  }
  await c.end();

  console.log(`Cargos nuevos:            ${r.cargosNuevos}`);
  console.log(`Usuarios nuevos:          ${r.usuariosNuevos} (inactivos: ${r.nuevosInactivos})`);
  console.log(`Usuarios actualizados:    ${r.actualizados} (DNI si faltaba + cargo SISAD)`);
  console.log(`Con correo provisional:   ${r.sinCorreo.length} (<usuario>@sincorreo.local)`);
  console.log(`Vehículos nuevos:         ${r.vehiculos}`);
  console.log(`Asignaciones nuevas:      ${r.asignaciones} (inactivas por chofer inactivo: ${r.asignacionesInactivas})`);
  if (r.avisos.length) console.log(`Avisos:\n  ${r.avisos.join('\n  ')}`);
  console.log(APLICAR ? '\n✅ Cambios aplicados' : '\nℹ️  Simulación: no se guardó nada');
})();
