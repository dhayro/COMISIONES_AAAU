// Pruebas del módulo Papeletas contra la BD de prueba comisiones_test (nunca producción).
// Levanta un servidor temporal en el puerto 5098, recorre el flujo completo y limpia los datos del módulo.
// Uso: node tests/papeletas.js [carpeta-para-guardar-pdf]
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const BD = 'comisiones_test';
const PUERTO = '5098';
const API = `http://127.0.0.1:${PUERTO}/api`;
const SALIDA = process.argv[2];
const raiz = path.join(__dirname, '..');

let ok = 0;
let fallos = 0;
const check = (nombre, condicion, detalle = '') => {
  if (condicion) ok += 1;
  else fallos += 1;
  console.log(`${condicion ? '✅' : '❌'} ${nombre}${!condicion && detalle ? `  → ${detalle}` : ''}`);
};

const token = (u) => jwt.sign({ id: u.id, username: u.username, rol: u.rol, ambito_id: u.ambito_id }, process.env.JWT_SECRET, { expiresIn: '1h' });

const llamar = async (usuario, metodo, ruta, cuerpo) => {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token(usuario)}`, 'Content-Type': 'application/json' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const tipo = r.headers.get('content-type') || '';
  const datos = tipo.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
  return { status: r.status, datos, tipo };
};

const textoPdf = async (buffer) => {
  const modulo = require('pdf-parse');
  if (modulo.PDFParse) {
    const parser = new modulo.PDFParse({ data: buffer });
    return (await parser.getText()).text;
  }
  return (await modulo(buffer)).text;
};

const limpiar = async (c) => {
  // Formatos de prueba con comprobantes de combustible (sus detalles y rendiciones caen en cascada).
  await c.query("DELETE r FROM rendiciones r JOIN formato_emisiones fe ON fe.id = r.formato_emision_id WHERE fe.numero_documento LIKE 'PRUEBA-PAP-%'");
  await c.query("DELETE fd FROM formato_emisiones_detalles fd JOIN formato_emisiones fe ON fe.id = fd.formato_emision_id WHERE fe.numero_documento LIKE 'PRUEBA-PAP-%'");
  await c.query("DELETE FROM formato_emisiones WHERE numero_documento LIKE 'PRUEBA-PAP-%'");
  for (const t of ['vale_combustible_detalles', 'vales_combustible', 'papeleta_detalles_dia', 'papeletas_salida',
    'papeleta_correlativos', 'vehiculo_asignaciones', 'vehiculo_lubricantes', 'vehiculos']) {
    await c.query(`DELETE FROM ${t}`);
  }
};

const esperarServidor = async () => {
  for (let i = 0; i < 30; i += 1) {
    try {
      if ((await fetch(`${API}/health`)).ok) return true;
    } catch (e) {
      // aún no responde
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
};

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost', user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '', port: process.env.DB_PORT || 3306, database: BD,
  });
  const [[{ db }]] = await c.query('SELECT DATABASE() AS db');
  if (db !== BD) throw new Error('Protección: no es la BD de prueba');
  await limpiar(c);

  const [usuarios] = await c.query('SELECT id, username, rol, ambito_id FROM users WHERE id IN (1, 3, 4, 14, 27)');
  const U = Object.fromEntries(usuarios.map((u) => [u.username, u]));
  const admin = U.admin; const dkong = U.dkong; const carcos = U.carcos; const rflores = U.rflores; const lrios = U.lrios;
  const [[proveedor]] = await c.query('SELECT id FROM proveedores WHERE activo = 1 ORDER BY id LIMIT 1');
  const [[noGrifo]] = await c.query('SELECT id FROM proveedores WHERE activo = 1 AND id <> ? ORDER BY id LIMIT 1', [proveedor.id]);
  await c.query('UPDATE proveedores SET es_grifo = (id = ?) WHERE id IN (?, ?)', [proveedor.id, proveedor.id, noGrifo.id]);

  const servidor = spawn(process.execPath, ['server.js'], { cwd: raiz, env: { ...process.env, DB_NAME: BD, PORT: PUERTO }, stdio: 'ignore' });
  const terminar = async (codigo) => {
    servidor.kill();
    await limpiar(c);
    await c.end();
    process.exit(codigo);
  };
  if (!(await esperarServidor())) {
    console.error('El servidor de prueba no respondió');
    await terminar(2);
  }

  try {
    // ---------- Catálogos de vehículos ----------
    let r = await llamar(dkong, 'POST', '/vehiculos', { placa: 'x', clase: 'y' });
    check('usuario no puede crear vehículos (403)', r.status === 403, r.status);
    r = await llamar(admin, 'POST', '/vehiculos', { placa: 'eaj-785', clase: 'Camioneta', marca: 'Toyota', modelo: 'Hilux 4x4', ambito_id: 1 });
    check('admin crea vehículo', r.status === 201, JSON.stringify(r.datos));
    const vehiculoId = r.datos.id;
    r = await llamar(admin, 'POST', '/vehiculos/asignaciones', { vehiculo_id: vehiculoId, chofer_id: carcos.id, fecha_asignacion: '2026-01-02' });
    check('admin asigna chofer al vehículo', r.status === 201, JSON.stringify(r.datos));
    const asignacionId = r.datos.id;
    r = await llamar(lrios, 'POST', '/vehiculos/asignaciones', { vehiculo_id: vehiculoId, chofer_id: 4, fecha_asignacion: '2026-01-02' });
    check('administrativo de otro ámbito no asigna ese vehículo (403)', r.status === 403, r.status);

    // ---------- Vehículo: combustible, eliminar (baja lógica) y reactivar al crearlo de nuevo ----------
    r = await llamar(admin, 'POST', '/vehiculos', { placa: 'zz-999', clase: 'moto', combustible_id: 999, ambito_id: 1 });
    check('vehículo con combustible inexistente (400)', r.status === 400, `${r.status} ${r.datos.error}`);
    r = await llamar(admin, 'POST', '/vehiculos', { placa: 'zz-999', clase: 'moto', combustible_id: 2, ambito_id: 1, activo: false });
    const vehBaja = r.datos.id;
    let lv = (await llamar(admin, 'GET', '/vehiculos')).datos.find((v) => v.id === vehBaja);
    check('crea vehículo activo con su combustible (ignora "activo" del cuerpo)', r.status === 201 && lv?.activo === 1 && lv.combustible_nombre === 'GASOLINA 90 OCT', JSON.stringify(lv));
    r = await llamar(admin, 'POST', '/vehiculos', { placa: 'ZZ-999', clase: 'MOTO', ambito_id: 1 });
    check('misma placa activa en el ámbito (409)', r.status === 409, `${r.status} ${r.datos.error}`);
    r = await llamar(dkong, 'DELETE', `/vehiculos/${vehBaja}`);
    check('usuario no elimina vehículos (403)', r.status === 403, r.status);
    r = await llamar(admin, 'DELETE', `/vehiculos/${vehBaja}`);
    lv = (await llamar(admin, 'GET', '/vehiculos')).datos;
    const [[enBd]] = await c.query('SELECT activo FROM vehiculos WHERE id = ?', [vehBaja]);
    check('eliminar da de baja (no borra) y deja de listarse', r.status === 200 && enBd.activo === 0 && !lv.some((v) => v.id === vehBaja), `${r.status} ${enBd.activo}`);
    r = await llamar(admin, 'PUT', `/vehiculos/${vehBaja}`, { placa: 'ZZ-999', clase: 'MOTO', ambito_id: 1 });
    check('no se edita un vehículo eliminado (404)', r.status === 404, r.status);
    r = await llamar(admin, 'PUT', `/vehiculos/${vehiculoId}`, { placa: 'ZZ-999', clase: 'CAMIONETA', ambito_id: 1 });
    check('editar a una placa eliminada del ámbito (409, sugiere crearla)', r.status === 409 && r.datos.error.includes('reactivarlo'), `${r.status} ${r.datos.error}`);
    r = await llamar(admin, 'POST', '/vehiculos', { placa: 'zz-999', clase: 'motocicleta', combustible_id: 1, ambito_id: 1 });
    const [[reac]] = await c.query('SELECT activo, clase, combustible_id FROM vehiculos WHERE id = ?', [vehBaja]);
    check('crear la placa eliminada la reactiva con los datos nuevos (mismo id)',
      r.status === 200 && r.datos.reactivado === true && r.datos.id === vehBaja && reac.activo === 1 && reac.clase === 'MOTOCICLETA' && reac.combustible_id === 1,
      `${JSON.stringify(r.datos)} ${JSON.stringify(reac)}`);

    r = await llamar(dkong, 'GET', '/papeletas/catalogos?anio=2026');
    check('catálogos: número propuesto 102-001', r.datos.numero_propuesto === '102-001', r.datos.numero_propuesto);
    check('catálogos: asignación activa visible', r.datos.asignaciones.some((a) => a.id === asignacionId));

    // ---------- Alta con comillas, saltos de línea y barras ----------
    const destinoRaro = 'SEDE \'LA PAZ\' "NORTE"\nCOORD. 9\'070,159 N \\ C:\\ruta';
    const base = {
      fecha_documento: '2026-12-10', comisionado_id: dkong.id, asignacion_id: asignacionId,
      destino: destinoRaro, motivo: 'INSPECCIÓN DE CAMPO', fecha_salida: '2026-12-10 08:00', fecha_retorno: '2026-12-10 17:00',
    };
    r = await llamar(dkong, 'POST', '/papeletas', base);
    check('crea papeleta con comillas en el texto (102-001)', r.status === 201 && r.datos.numero === '102-001', JSON.stringify(r.datos));
    const p1 = r.datos.id;

    // ---------- Fallo forzado: nada queda a medias ----------
    r = await llamar(admin, 'POST', '/papeletas', { ...base, comision_id: 999999, fecha_salida: '2026-12-20 08:00', fecha_retorno: '2026-12-20 17:00' });
    const [[corr]] = await c.query("SELECT ultimo_numero FROM papeleta_correlativos WHERE tipo = 'PAPELETA'");
    const [[{ n: cuenta }]] = await c.query('SELECT COUNT(*) AS n FROM papeletas_salida');
    check('fallo al grabar responde 400', r.status === 400, `${r.status} ${JSON.stringify(r.datos)}`);
    check('fallo al grabar: correlativo no avanza y no queda papeleta', corr.ultimo_numero === 1 && cuenta === 1, `${corr.ultimo_numero}/${cuenta}`);

    r = await llamar(dkong, 'POST', '/papeletas', { ...base, fecha_documento: '2026-12-09' });
    check('regla cronológica: fecha anterior al número previo (400)', r.status === 400, r.datos.error);
    r = await llamar(dkong, 'POST', '/papeletas', { ...base, destino: '' });
    check('campos obligatorios (400)', r.status === 400);

    // ---------- Comisión de varios días ----------
    r = await llamar(rflores, 'POST', '/papeletas', {
      ...base, comisionado_id: carcos.id, destino: 'ATALAYA', fecha_documento: '2026-12-11',
      fecha_salida: '2026-12-11 08:00', fecha_retorno: '2026-12-13 18:00',
    });
    check('administrativo crea papeleta de 3 días (102-002)', r.status === 201 && r.datos.numero === '102-002', JSON.stringify(r.datos));
    const p2 = r.datos.id;

    // ---------- Un vehículo no puede estar en dos papeletas con fechas cruzadas ----------
    const cruce = { ...base, fecha_documento: '2026-12-11', fecha_salida: '2026-12-12 10:00', fecha_retorno: '2026-12-12 14:00' };
    r = await llamar(rflores, 'POST', '/papeletas', cruce);
    check('vehículo ya programado en ese rango (409, indica la papeleta)', r.status === 409 && r.datos.error.includes('102-002'), `${r.status} ${r.datos.error}`);
    r = await llamar(rflores, 'POST', '/papeletas', { ...cruce, fecha_salida: '2026-12-10 06:00', fecha_retorno: '2026-12-14 06:00' });
    check('rango que envuelve otras papeletas (409)', r.status === 409 && r.datos.error.includes('102-001'), `${r.status} ${r.datos.error}`);
    const p2Datos = { ...base, comisionado_id: carcos.id, destino: 'ATALAYA', fecha_documento: '2026-12-11', fecha_retorno: '2026-12-13 18:00' };
    r = await llamar(rflores, 'PUT', `/papeletas/${p2}`, { ...p2Datos, fecha_salida: '2026-12-10 16:59' });
    check('modificar cruzando con otra papeleta (409)', r.status === 409, `${r.status} ${r.datos.error}`);
    r = await llamar(rflores, 'PUT', `/papeletas/${p2}`, { ...p2Datos, fecha_salida: '2026-12-10 17:00' });
    check('salida justo cuando retorna la anterior: se permite', r.status === 200, `${r.status} ${r.datos.error}`);
    r = await llamar(rflores, 'PUT', `/papeletas/${p2}`, { ...p2Datos, fecha_salida: '2026-12-11 08:00' });
    check('modificar la misma papeleta sin cruces (no choca consigo misma)', r.status === 200, `${r.status} ${r.datos.error}`);
    // ---------- Quién modifica: creador, chofer y comisionado ----------
    r = await llamar(carcos, 'GET', `/papeletas/${p1}`);
    check('el chofer (no creador ni comisionado) ve puede_modificar', r.datos.puede_modificar === true, JSON.stringify(r.datos.puede_modificar));
    r = await llamar(carcos, 'PUT', `/papeletas/${p1}`, base);
    check('el chofer modifica la papeleta antes de la salida', r.status === 200, `${r.status} ${r.datos.error}`);
    r = await llamar(carcos, 'GET', `/papeletas/${p2}`);
    check('chofer/comisionado: puede registrar el vale pero no anular (no es el creador)',
      r.datos.puede_registrar_vale === true && r.datos.puede_anular === false, JSON.stringify([r.datos.puede_registrar_vale, r.datos.puede_anular]));
    r = await llamar(carcos, 'POST', `/papeletas/${p2}/anular`, { motivo: 'x' });
    check('el chofer no anula (403)', r.status === 403, r.status);
    r = await llamar(admin, 'POST', `/papeletas/${p2}/anular`, { motivo: 'x' });
    check('ni el admin anula si no es el creador (403)', r.status === 403, r.status);
    r = await llamar(rflores, 'PUT', `/papeletas/${p2}`, { ...p2Datos, comisionado_id: dkong.id, fecha_salida: '2026-12-11 08:00' });
    r = await llamar(dkong, 'PUT', `/papeletas/${p2}`, { ...p2Datos, comisionado_id: dkong.id, fecha_salida: '2026-12-11 08:00', destino: 'ATALAYA (EDITADO POR COMISIONADO)' });
    check('el comisionado (no creador ni chofer) modifica la papeleta', r.status === 200, `${r.status} ${r.datos.error}`);
    r = await llamar(rflores, 'PUT', `/papeletas/${p2}`, { ...p2Datos, fecha_salida: '2026-12-11 08:00' });
    r = await llamar(dkong, 'PUT', `/papeletas/${p2}`, { ...p2Datos, fecha_salida: '2026-12-11 08:00' });
    check('quien ya no es comisionado ni creador no la modifica (404: no la ve)', r.status === 404, r.status);

    // La misma placa registrada en otro ámbito (vehículo prestado) cuenta como el mismo vehículo.
    r = await llamar(admin, 'POST', '/vehiculos', { placa: 'EAJ 785', clase: 'Camioneta', ambito_id: lrios.ambito_id });
    const vehPrestado = r.datos.id;
    r = await llamar(admin, 'POST', '/vehiculos/asignaciones', { vehiculo_id: vehPrestado, chofer_id: lrios.id, fecha_asignacion: '2026-01-02' });
    r = await llamar(lrios, 'POST', '/papeletas', {
      ...cruce, comisionado_id: lrios.id, asignacion_id: r.datos.id,
    });
    check('mismo vehículo prestado a otro ámbito con fechas cruzadas (409)', r.status === 409 && r.datos.error.includes('102-002'), `${r.status} ${r.datos.error}`);

    // ---------- Listado y permisos ----------
    r = await llamar(dkong, 'GET', '/papeletas?anio=2026');
    check('usuario ve solo lo suyo', r.datos.papeletas.length === 1 && r.datos.papeletas[0].id === p1, r.datos.papeletas?.map((p) => p.numero));
    check('JSON del listado conserva comillas y saltos de línea', r.datos.papeletas[0].destino === destinoRaro);
    r = await llamar(carcos, 'GET', '/papeletas?anio=2026');
    check('chofer ve las papeletas donde maneja', r.datos.papeletas.length === 2);
    r = await llamar(lrios, 'GET', '/papeletas?anio=2026');
    check('administrativo de otro ámbito no ve nada', r.datos.papeletas.length === 0);
    r = await llamar(dkong, 'GET', `/papeletas/${p2}`);
    check('usuario no abre papeleta ajena (404)', r.status === 404);

    // ---------- Vale ----------
    r = await llamar(dkong, 'GET', '/papeletas/catalogos?anio=2026');
    check('catálogo del vale: solo proveedores de grifo', r.datos.proveedores.some((x) => x.id === proveedor.id) && !r.datos.proveedores.some((x) => x.id === noGrifo.id));
    r = await llamar(dkong, 'POST', `/papeletas/${p1}/vale`, {
      fecha: '2026-12-10', proveedor_id: noGrifo.id, justificacion: 'X', detalles: [{ combustible_id: 1, cantidad: 1 }],
    });
    check('vale con proveedor que no es grifo (400)', r.status === 400, `${r.status} ${r.datos.error}`);
    r = await llamar(dkong, 'POST', `/papeletas/${p1}/vale`, {
      fecha: '2026-12-10', proveedor_id: proveedor.id, justificacion: 'COMBUSTIBLE PARA COMISIÓN', detalles: [{ combustible_id: 1, cantidad: 10 }],
    });
    check('crea vale 102-001', r.status === 201 && r.datos.numero === '102-001', JSON.stringify(r.datos));
    r = await llamar(dkong, 'POST', `/papeletas/${p1}/vale`, {
      fecha: '2026-12-10', proveedor_id: proveedor.id, justificacion: 'X', detalles: [{ combustible_id: 1, cantidad: 1 }],
    });
    check('segundo vale para la misma papeleta (409)', r.status === 409, r.status);
    r = await llamar(dkong, 'GET', '/papeletas/catalogos?anio=2026');
    check('catálogo: combustibles más usados del ámbito (incluye el del vale)', r.datos.combustibles_frecuentes?.[0] === 1, JSON.stringify(r.datos.combustibles_frecuentes));
    r = await llamar(dkong, 'PUT', `/papeletas/${p1}/vale`, {
      fecha: '2026-12-10', proveedor_id: proveedor.id, justificacion: 'COMBUSTIBLE PARA COMISIÓN',
      detalles: [{ combustible_id: 1, cantidad: 8 }, { combustible_id: 5, cantidad: 1, detalle: 'ACEITE 15W40' }],
    });
    const [det] = await c.query('SELECT cantidad FROM vale_combustible_detalles ORDER BY id');
    check('editar vale reemplaza sus filas (2 filas: 8 y 1)', r.status === 200 && det.length === 2 && Number(det[0].cantidad) === 8, JSON.stringify(det));

    r = await llamar(dkong, 'GET', `/papeletas/${p1}`);
    const filasVale = r.datos.vale.detalles;
    r = await llamar(dkong, 'PUT', `/papeletas/${p1}/vale/consumo`, { comprobante_numero: 'F001-1', comprobante_fecha: '2026-12-10', detalles: [] });
    check('usuario no registra consumo (403)', r.status === 403);
    r = await llamar(rflores, 'PUT', `/papeletas/${p1}/vale/consumo`, {
      comprobante_numero: 'F001-000123', comprobante_fecha: '2026-12-10',
      detalles: filasVale.map((f) => ({ id: f.id, cantidad: f.cantidad, precio_unitario: f.combustible_id === 1 ? 15.5 : 40 })),
    });
    const [[sub]] = await c.query('SELECT SUM(sub_total) AS s FROM vale_combustible_detalles');
    check('administrativo registra consumo (8×15.50 + 1×40 = 164.00)', r.status === 200 && Number(sub.s) === 164, `${r.status} ${sub.s}`);

    // ---------- Vehículo con combustible definido: el vale solo admite ese combustible ----------
    const datosVeh = { placa: 'EAJ-785', clase: 'CAMIONETA', marca: 'TOYOTA', modelo: 'HILUX 4X4', ambito_id: 1 };
    r = await llamar(admin, 'PUT', `/vehiculos/${vehiculoId}`, { ...datosVeh, combustible_id: 1 });
    check('admin define el combustible del vehículo', r.status === 200, `${r.status} ${r.datos.error}`);
    r = await llamar(rflores, 'GET', `/papeletas/${p2}`);
    check('la papeleta informa el combustible del vehículo', r.datos.vehiculo_combustible_id === 1 && r.datos.vehiculo_combustible_nombre === 'DIESEL B5', JSON.stringify([r.datos.vehiculo_combustible_id, r.datos.vehiculo_combustible_nombre]));
    const valeP2 = { fecha: '2026-12-11', proveedor_id: proveedor.id, justificacion: 'X' };
    r = await llamar(rflores, 'POST', `/papeletas/${p2}/vale`, { ...valeP2, detalles: [{ combustible_id: 4, cantidad: 5 }] });
    check('vale con otro combustible que el del vehículo (400)', r.status === 400 && r.datos.error.includes('DIESEL B5'), `${r.status} ${r.datos.error}`);
    r = await llamar(rflores, 'POST', `/papeletas/${p2}/vale`, { ...valeP2, detalles: [{ combustible_id: 1, cantidad: 5 }, { combustible_id: 1, cantidad: 1 }] });
    check('el combustible del vehículo en dos filas (400)', r.status === 400, `${r.status} ${r.datos.error}`);
    const [[dosT]] = await c.query("SELECT id FROM combustibles WHERE nombre = 'ACEITE 2 TIEMPOS'");
    r = await llamar(admin, 'PUT', `/vehiculos/${vehiculoId}`, { ...datosVeh, combustible_id: dosT.id });
    check('un lubricante no puede ser el combustible del vehículo (400)', r.status === 400, `${r.status} ${r.datos.error}`);
    r = await llamar(admin, 'PUT', `/vehiculos/${vehiculoId}`, { ...datosVeh, combustible_id: 1, lubricantes: [4] });
    check('un combustible no puede ir como lubricante del vehículo (400)', r.status === 400, `${r.status} ${r.datos.error}`);
    r = await llamar(admin, 'PUT', `/vehiculos/${vehiculoId}`, { ...datosVeh, combustible_id: 1, lubricantes: [dosT.id] });
    lv = (await llamar(admin, 'GET', '/vehiculos')).datos.find((v) => v.id === vehiculoId);
    check('el vehículo guarda sus lubricantes', r.status === 200 && lv.lubricantes_nombres === 'ACEITE 2 TIEMPOS', JSON.stringify(lv));
    r = await llamar(rflores, 'POST', `/papeletas/${p2}/vale`, { ...valeP2, detalles: [{ combustible_id: 1, cantidad: 5 }, { combustible_id: 5, cantidad: 1 }] });
    check('lubricante que no es del vehículo (400)', r.status === 400 && r.datos.error.includes('ACEITE MOTOR'), `${r.status} ${r.datos.error}`);
    const [[{ vales }]] = await c.query('SELECT COUNT(*) AS vales FROM vales_combustible');
    check('los vales rechazados no consumen número ni quedan grabados', Number(vales) === 1, vales);
    r = await llamar(rflores, 'POST', `/papeletas/${p2}/vale`, { ...valeP2, detalles: [{ combustible_id: 1, cantidad: 5 }, { combustible_id: dosT.id, cantidad: 1 }] });
    check('vale con el combustible del vehículo más su lubricante (201)', r.status === 201, `${r.status} ${r.datos.error}`);
    r = await llamar(rflores, 'PUT', `/papeletas/${p2}/vale`, { ...valeP2, detalles: [{ combustible_id: dosT.id, cantidad: 2 }] });
    check('vale solo con lubricante del vehículo (200)', r.status === 200, `${r.status} ${r.datos.error}`);

    // ---------- Vale de crédito del grifo: lo registra el chofer, con monto total (el precio se calcula) ----------
    r = await llamar(carcos, 'GET', `/papeletas/${p2}`);
    check('el chofer puede registrar el vale de crédito', r.datos.puede_registrar_consumo === true, JSON.stringify(r.datos.puede_registrar_consumo));
    const filaP2 = r.datos.vale.detalles[0];
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/vale/consumo`, {
      comprobante_numero: 'CRED-555', comprobante_fecha: '2026-12-11', detalles: [{ id: filaP2.id, cantidad: 3 }],
    });
    check('vale de crédito sin precio ni monto (400)', r.status === 400, `${r.status} ${r.datos.error}`);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/vale/consumo`, {
      comprobante_numero: 'CRED-555', comprobante_fecha: '2026-12-11', detalles: [{ id: filaP2.id, cantidad: 3, monto: 50 }],
    });
    const [[credP2]] = await c.query('SELECT precio_unitario, sub_total FROM vale_combustible_detalles WHERE id = ?', [filaP2.id]);
    check('con monto total: S/ 50.00 queda exacto y el precio es 16.6667', r.status === 200 && Number(credP2.sub_total) === 50 && Number(credP2.precio_unitario) === 16.6667,
      `${r.status} ${r.datos.error || JSON.stringify(credP2)}`);
    r = await llamar(admin, 'PUT', `/vehiculos/${vehiculoId}`, datosVeh);
    check('quitar el combustible del vehículo vuelve a la selección libre', r.status === 200);

    // ---------- Choferes de un vehículo: agregar, quitar (borra o da de baja) y reactivar ----------
    r = await llamar(admin, 'GET', `/vehiculos/${vehiculoId}/choferes`);
    check('lista los choferes del vehículo con sus papeletas', r.status === 200 && r.datos.length === 1 && r.datos[0].papeletas === 2, JSON.stringify(r.datos));
    r = await llamar(admin, 'POST', '/vehiculos/asignaciones', { vehiculo_id: vehiculoId, chofer_id: carcos.id, fecha_asignacion: '2026-01-02' });
    check('el mismo chofer dos veces en el vehículo (409)', r.status === 409, r.status);
    r = await llamar(admin, 'POST', '/vehiculos/asignaciones', { vehiculo_id: vehiculoId, chofer_id: rflores.id, fecha_asignacion: '2026-01-05' });
    const asigSinUso = r.datos.id;
    r = await llamar(admin, 'DELETE', `/vehiculos/asignaciones/${asigSinUso}`);
    const [sinUso] = await c.query('SELECT id FROM vehiculo_asignaciones WHERE id = ?', [asigSinUso]);
    check('quitar un chofer sin papeletas lo borra', r.status === 200 && r.datos.accion === 'eliminada' && !sinUso.length, JSON.stringify(r.datos));
    r = await llamar(admin, 'DELETE', `/vehiculos/asignaciones/${asignacionId}`);
    const lista1 = (await llamar(admin, 'GET', `/vehiculos/${vehiculoId}/choferes`)).datos;
    check('quitar un chofer con papeletas lo da de baja y deja de listarse', r.status === 200 && r.datos.accion === 'baja' && lista1.length === 0, JSON.stringify(r.datos));
    r = await llamar(admin, 'POST', '/vehiculos/asignaciones', { vehiculo_id: vehiculoId, chofer_id: carcos.id, fecha_asignacion: '2026-01-02' });
    check('volver a agregar el chofer reactiva la misma asignación', r.status === 200 && r.datos.reactivado && r.datos.id === asignacionId, JSON.stringify(r.datos));

    // ---------- Catálogo de combustibles ----------
    await c.query("DELETE FROM combustibles WHERE nombre LIKE 'PRUEBA KEROSENE%'");
    r = await llamar(dkong, 'POST', '/combustibles', { nombre: 'X' });
    check('usuario no crea combustibles (403)', r.status === 403);
    r = await llamar(admin, 'POST', '/combustibles', { nombre: 'prueba kerosene', unidad_medida: 'galon' });
    const combPrueba = r.datos.id;
    check('crea combustible', r.status === 201 && combPrueba);
    r = await llamar(admin, 'POST', '/combustibles', { nombre: 'Prueba Kerosene' });
    check('nombre repetido vigente (409)', r.status === 409, r.status);
    r = await llamar(rflores, 'PUT', `/combustibles/${combPrueba}`, { nombre: 'prueba kerosene 2', unidad_medida: 'litro', activo: false });
    const [[cEd]] = await c.query('SELECT nombre, unidad_medida, activo FROM combustibles WHERE id = ?', [combPrueba]);
    check('edita combustible (mayúsculas; el estado no se toca)', r.status === 200 && cEd.nombre === 'PRUEBA KEROSENE 2' && cEd.unidad_medida === 'LITRO' && cEd.activo, JSON.stringify(cEd));
    r = await llamar(admin, 'DELETE', '/combustibles/5');
    const lista = (await llamar(admin, 'GET', '/combustibles')).datos;
    const [[aceite]] = await c.query('SELECT nombre, activo FROM combustibles WHERE id = 5');
    check('eliminar da de baja aunque esté en un vale y deja de listarse', r.status === 200 && !aceite.activo && !lista.some((x) => x.id === 5), JSON.stringify(aceite));
    const [[{ filasAceite }]] = await c.query('SELECT COUNT(*) AS filasAceite FROM vale_combustible_detalles WHERE combustible_id = 5');
    check('el vale conserva su fila del combustible dado de baja', Number(filasAceite) === 1);
    r = await llamar(admin, 'PUT', `/combustibles/${combPrueba}`, { nombre: aceite.nombre });
    check('renombrar a un nombre dado de baja (409)', r.status === 409, r.datos.error);
    r = await llamar(admin, 'POST', '/combustibles', { nombre: aceite.nombre.toLowerCase(), unidad_medida: 'litro' });
    const [[aceite2]] = await c.query('SELECT activo, unidad_medida FROM combustibles WHERE id = 5');
    check('crear un nombre dado de baja lo reactiva (mismo registro, sin duplicar)', r.status === 200 && r.datos.reactivado && r.datos.id === 5 && aceite2.activo && aceite2.unidad_medida === 'LITRO', JSON.stringify(r.datos));
    await c.query("UPDATE combustibles SET unidad_medida = 'GALON' WHERE id = 5");
    r = await llamar(admin, 'DELETE', `/combustibles/${combPrueba}`);
    check('elimina (da de baja) combustible sin uso', r.status === 200);

    // ---------- Movimiento ----------
    r = await llamar(dkong, 'POST', `/papeletas/${p1}/movimiento`, { tipo: 'R', hora: '16:40', km: 1080 });
    check('retorno antes de la salida (409)', r.status === 409);
    r = await llamar(carcos, 'POST', `/papeletas/${p1}/movimiento`, { tipo: 'S', hora: '08:15', km: 1000 });
    check('chofer registra la salida', r.status === 200, JSON.stringify(r.datos));
    r = await llamar(dkong, 'POST', `/papeletas/${p1}/movimiento`, { tipo: 'S', hora: '09:00', km: 1200 });
    const [[mov]] = await c.query('SELECT TIME_FORMAT(hora_salida_real, "%H:%i") h, km_salida k FROM papeletas_salida WHERE id = ?', [p1]);
    check('segunda salida bloqueada y no sobrescribe (409, 08:15/1000)', r.status === 409 && mov.h === '08:15' && mov.k === 1000, `${r.status} ${mov.h} ${mov.k}`);
    r = await llamar(dkong, 'POST', `/papeletas/${p1}/movimiento`, { tipo: 'R', hora: '16:40', km: 900 });
    check('km de retorno menor que el de salida (400)', r.status === 400);
    r = await llamar(rflores, 'POST', `/papeletas/${p2}/movimiento`, { salida: { hora: '07:00', km: 1000 } });
    check('papeleta de varios días: no usa Movimiento, va por la rendición (409)',
      r.status === 409 && r.datos.error.includes('Rendición por día'), `${r.status} ${r.datos.error}`);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, {
      dias: [{ dia: 1, km_salida: 1000, km_retorno: 1100, rutas: [{ origen: 'A', hora_salida: '07:00', destino: 'B', hora_llegada: '08:00' }] }],
    });
    check('orden: la rendición no registra km si la papeleta anterior no registra retorno (409)',
      r.status === 409 && r.datos.error.includes('102-001'), `${r.status} ${r.datos.error}`);
    r = await llamar(carcos, 'GET', `/papeletas/${p2}/rendicion`);
    check('rendición informa la papeleta anterior pendiente', r.datos.anterior_pendiente?.numero === '102-001', JSON.stringify(r.datos.anterior_pendiente));
    r = await llamar(dkong, 'POST', `/papeletas/${p1}/movimiento`, { tipo: 'R', hora: '16:40', km: 1080 });
    check('registra el retorno', r.status === 200);
    r = await llamar(dkong, 'POST', `/papeletas/${p1}/movimiento`, { tipo: 'R', hora: '17:00', km: 1100 });
    check('segundo retorno bloqueado (409)', r.status === 409);

    r = await llamar(dkong, 'PUT', `/papeletas/${p1}`, base);
    check('no se modifica después de la salida (409)', r.status === 409);
    r = await llamar(dkong, 'POST', `/papeletas/${p1}/anular`, { motivo: 'x' });
    check('no se anula después de la salida (409)', r.status === 409);
    r = await llamar(dkong, 'PUT', `/papeletas/${p1}/vale`, { fecha: '2026-12-10', proveedor_id: proveedor.id, justificacion: 'X', detalles: [{ combustible_id: 1, cantidad: 1 }] });
    check('no se modifica el vale después de la salida (409)', r.status === 409);

    // ---------- Modificación con regla cronológica ----------
    r = await llamar(rflores, 'PUT', `/papeletas/${p2}`, {
      ...base, comisionado_id: carcos.id, destino: 'ATALAYA - SEPAHUA', fecha_documento: '2026-12-09',
      fecha_salida: '2026-12-11 08:00', fecha_retorno: '2026-12-13 18:00',
    });
    check('modificar con fecha anterior al número previo (400)', r.status === 400, r.datos.error);
    r = await llamar(rflores, 'PUT', `/papeletas/${p2}`, {
      ...base, comisionado_id: carcos.id, destino: 'ATALAYA - SEPAHUA', fecha_documento: '2026-12-11',
      fecha_salida: '2026-12-11 08:00', fecha_retorno: '2026-12-13 18:00',
    });
    check('modifica papeleta antes de la salida', r.status === 200, JSON.stringify(r.datos));

    // ---------- Rendición por día ----------
    // Comprobantes de combustible en la rendición de formatos: uno del chofer (carcos) del 11/12 y uno de otra persona.
    const crearComprobante = async (usuarioId, numDoc, numero, fecha, monto) => {
      const [fe] = await c.query(
        `INSERT INTO formato_emisiones (usuario_id, numero_documento, fecha_emision, lugar, fecha_salida, fecha_retorno, num_dias, costo_xdia, creado_por, estado_emision)
         VALUES (?, ?, NOW(), 'PUCALLPA', '2026-12-11 08:00', '2026-12-13 18:00', 3, 0, ?, 'RINDIENDO')`, [usuarioId, numDoc, usuarioId]);
      const [fd] = await c.query('INSERT INTO formato_emisiones_detalles (formato_emision_id, clasificador_id, monto) VALUES (?, 3, ?)', [fe.insertId, monto]);
      const [rr] = await c.query(
        'INSERT INTO rendiciones (formato_emision_id, formato_emisiones_detalles_id, proveedor_id, numero_comprobante, fecha_comprobante, monto) VALUES (?, ?, ?, ?, ?, ?)',
        [fe.insertId, fd.insertId, proveedor.id, numero, fecha, monto]);
      return rr.insertId;
    };
    const compChofer = await crearComprobante(carcos.id, 'PRUEBA-PAP-1', 'F001-777', '2026-12-11', 150);
    const compOtro = await crearComprobante(dkong.id, 'PRUEBA-PAP-2', 'F001-888', '2026-12-11', 99);

    r = await llamar(carcos, 'GET', `/papeletas/${p2}/rendicion`);
    const d1 = r.datos.dias?.[0];
    check('rendición: 3 días (11, 12 y 13/12), destino en blanco y sin tramos', r.datos.dias?.length === 3 && r.datos.dias[2].fecha === '2026-12-13' && d1.rutas.length === 0, JSON.stringify(r.datos.dias?.map((d) => d.fecha)));
    check('rendición: el día 11/12 ofrece solo el comprobante de combustible del chofer', d1.comprobantes.length === 1 && d1.comprobantes[0].rendicion_id === compChofer && d1.comprobantes[0].monto === 150, JSON.stringify(d1.comprobantes));
    check('rendición: el día 12/12 no tiene comprobantes (otra fecha)', r.datos.dias[1].comprobantes.length === 0);
    check('rendición: solo el chofer puede editar', r.datos.puede_editar === true && (await llamar(rflores, 'GET', `/papeletas/${p2}/rendicion`)).datos.puede_editar === false);

    // Cada tramo con su hora y km de salida y de llegada (el parte diario se detalla por tramo).
    const tramo = (o, hs, ks, de, hl, kl) => ({ origen: o, hora_salida: hs, km_salida: ks, destino: de, hora_llegada: hl, km_llegada: kl });
    const dias = [
      { dia: 1, rutas: [tramo('pucallpa', '07:30', 1080, 'atalaya', '12:00', 1130), tramo('atalaya', '13:00', 1130, 'sepahua', '18:00', 1180)],
        combustibles: [{ rendicion_id: compChofer, combustible_id: 1, galones: 9.5 }] },
      { dia: 2, rutas: [tramo('sepahua', '08:00', 1180, 'sepahua', '17:00', 1230)], combustibles: [] },
      { dia: 3, rutas: [tramo('sepahua', '07:00', 1230, 'pucallpa', '18:00', 1380)], combustibles: [] },
    ];
    const leerP2 = async () => (await c.query(
      'SELECT TIME_FORMAT(hora_salida_real, "%H:%i") hs, km_salida ks, TIME_FORMAT(hora_retorno_real, "%H:%i") hr, km_retorno kr FROM papeletas_salida WHERE id = ?', [p2]
    ))[0][0];
    r = await llamar(carcos, 'GET', `/papeletas/${p2}/rendicion`);
    check('rendición: el día 1 arranca con el retorno de la papeleta anterior (1080)', r.datos.km_inicio === 1080 && r.datos.anterior_pendiente === null, JSON.stringify(r.datos.km_inicio));
    r = await llamar(rflores, 'PUT', `/papeletas/${p2}/rendicion`, { dias });
    check('solo el chofer guarda la rendición (403 para el administrativo)', r.status === 403, r.status);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[0], rutas: [] }] });
    check('día sin tramos (400)', r.status === 400, r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[0], rutas: [tramo('a', '07:00', 2000, 'b', '09:00', 2100)] }] });
    check('orden: el día 1 sale con el retorno de la papeleta anterior (400, indica 1080 y 102-001)',
      r.status === 400 && r.datos.error.includes('1080') && r.datos.error.includes('102-001'), r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [dias[2]] });
    check('orden: no se salta días (400)', r.status === 400 && r.datos.error.includes('en orden'), r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [dias[0], { ...dias[1], rutas: [tramo('sepahua', '08:00', 1190, 'sepahua', '17:00', 1230)] }] });
    check('continuidad: el día 2 sale con la llegada del último tramo del día 1 (400)', r.status === 400 && r.datos.error.includes('1180'), r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, {
      dias: [{ ...dias[0], rutas: [tramo('pucallpa', '07:30', 1080, 'atalaya', '12:00', 1130), tramo('atalaya', '13:00', 1140, 'sepahua', '18:00', 1180)] }],
    });
    check('tramos: el tramo 2 sale con el km de llegada del tramo 1 (400)', r.status === 400 && r.datos.error.includes('tramo 2') && r.datos.error.includes('1130'), r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[0], rutas: [tramo('pucallpa', '07:30', 1080, 'atalaya', '12:00', 1070)] }] });
    check('tramos: km de llegada menor que el de salida (400)', r.status === 400 && r.datos.error.includes('menor'), r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, {
      dias: [{ ...dias[0], rutas: [tramo('pucallpa', '07:30', 1080, 'atalaya', '12:00', 1130), tramo('atalaya', '11:00', 1130, 'sepahua', '18:00', 1180)] }],
    });
    check('tramos: no sale antes de la llegada del tramo anterior (400)', r.status === 400 && r.datos.error.includes('12:00'), r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[0], rutas: [{ ...dias[0].rutas[0], km_llegada: '' }] }] });
    check('tramos: km obligatorios (400)', r.status === 400 && r.datos.error.includes('obligatorios'), r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[0], combustibles: [] }] });
    let m2 = await leerP2();
    check('rendir el día 1 registra la salida de la papeleta (07:30, 1080) sin retorno',
      r.status === 200 && m2.hs === '07:30' && m2.ks === 1080 && m2.hr === null && m2.kr === null, `${r.status} ${JSON.stringify(m2)} ${r.datos.error || ''}`);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[0], combustibles: [{ rendicion_id: compOtro, combustible_id: 1, galones: 3 }] }] });
    check('no se enlaza un comprobante de otra persona (400)', r.status === 400, r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[0], combustibles: [{ rendicion_id: compChofer, combustible_id: 1, galones: 0 }] }] });
    check('comprobante enlazado sin galones (400)', r.status === 400, r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias });
    check('el chofer guarda la rendición de 3 días con tramos y combustible enlazado', r.status === 200, JSON.stringify(r.datos));
    m2 = await leerP2();
    check('rendir el último día registra el retorno de la papeleta (18:00, 1380)',
      m2.hs === '07:30' && m2.ks === 1080 && m2.hr === '18:00' && m2.kr === 1380, JSON.stringify(m2));
    const [tramosD1] = await c.query(
      `SELECT r.km_salida, r.km_llegada FROM papeleta_dia_rutas r JOIN papeleta_detalles_dia d ON d.id = r.detalle_dia_id
        WHERE d.papeleta_id = ? AND d.dia = 1 ORDER BY r.orden`, [p2]);
    check('cada tramo guarda su km (1080→1130, 1130→1180)', tramosD1.length === 2 && tramosD1[0].km_llegada === 1130 && tramosD1[1].km_salida === 1130 && tramosD1[1].km_llegada === 1180, JSON.stringify(tramosD1));
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[1], rutas: [tramo('sepahua', '08:00', 1180, 'sepahua', '17:00', 1250)] }] });
    check('cadena: cambiar el retorno del día 2 sin ajustar el día 3 (400)', r.status === 400 && r.datos.error.includes('Día 3'), r.datos.error);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { borrar_dia: 2 });
    check('borrar día: solo el último rendido (409)', r.status === 409 && r.datos.error.includes('día 3'), `${r.status} ${r.datos.error}`);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { borrar_dia: 3 });
    m2 = await leerP2();
    check('borrar el último día quita el retorno de la papeleta y conserva la salida',
      r.status === 200 && m2.hr === null && m2.kr === null && m2.ks === 1080, `${r.status} ${JSON.stringify(m2)}`);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [dias[0], dias[1], dias[2]] });
    m2 = await leerP2();
    check('se vuelve a rendir el día 3', r.status === 200 && m2.kr === 1380, `${r.status} ${JSON.stringify(m2)}`);
    const [rend] = await c.query('SELECT dia, destino, TIME_FORMAT(hora_salida, "%H:%i") hs, TIME_FORMAT(hora_retorno, "%H:%i") hr FROM papeleta_detalles_dia ORDER BY dia');
    check('el destino del día se arma con los tramos y las horas salen del primero/último', rend.length === 3 && rend[0].destino === 'PUCALLPA → ATALAYA → SEPAHUA' && rend[0].hs === '07:30' && rend[0].hr === '18:00', JSON.stringify(rend[0]));
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[1], rutas: [tramo('sepahua', '08:00', 1180, 'bufeo pozo', '17:00', 1230)] }] });
    r = await llamar(carcos, 'GET', `/papeletas/${p2}/rendicion`);
    check('volver a guardar un día lo actualiza sin duplicar y conserva el enlace del día 1',
      r.datos.dias[1].rutas[0].destino === 'BUFEO POZO' && r.datos.dias[0].combustibles.length === 1 && r.datos.dias[0].combustibles[0].galones === 9.5, JSON.stringify(r.datos.dias[0].combustibles));
    // Dos abastecimientos el mismo día: dos comprobantes enlazados al día 1.
    const compChofer2 = await crearComprobante(carcos.id, 'PRUEBA-PAP-3', 'F001-779', '2026-12-11', 60);
    r = await llamar(carcos, 'GET', `/papeletas/${p2}/rendicion`);
    check('el día 11/12 ofrece los dos comprobantes del chofer', r.datos.dias[0].comprobantes.length === 2, JSON.stringify(r.datos.dias[0].comprobantes.map((x) => x.numero_comprobante)));
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, {
      dias: [{ ...dias[0], combustibles: [...dias[0].combustibles, { rendicion_id: compChofer2, combustible_id: 5, galones: 1 }] }],
    });
    const [[dosComp]] = await c.query(
      `SELECT COUNT(*) n, SUM(pc.galones) gal, SUM(r.monto) monto FROM papeleta_dia_combustibles pc
         JOIN rendiciones r ON r.id = pc.rendicion_id JOIN papeleta_detalles_dia d ON d.id = pc.detalle_dia_id WHERE d.papeleta_id = ? AND d.dia = 1`, [p2]);
    check('dos comprobantes enlazados el mismo día (9.5 + 1 gal; S/ 150 + 60)', r.status === 200 && Number(dosComp.n) === 2 && Number(dosComp.gal) === 10.5 && Number(dosComp.monto) === 210, `${r.status} ${JSON.stringify(dosComp)} ${r.datos.error || ''}`);
    r = await llamar(dkong, 'GET', `/papeletas/${p1}/rendicion`);
    check('papeleta de un día no tiene rendición', r.datos.dias?.length === 0);
    r = await llamar(carcos, 'GET', `/papeletas/${p2}`);
    check('el chofer registra la rendición y no ve Movimiento en la papeleta de varios días',
      r.datos.puede_rendicion === true && r.datos.puede_editar_rendicion === true && r.datos.puede_movimiento === false, JSON.stringify(r.datos.puede_rendicion));
    r = await llamar(rflores, 'GET', `/papeletas/${p2}`);
    check('el administrativo (no chofer) ve la rendición pero no la edita', r.datos.puede_rendicion === true && r.datos.puede_editar_rendicion === false, JSON.stringify(r.datos.puede_rendicion));

    // ---------- Papeleta de un día: salida y retorno en un solo envío ----------
    r = await llamar(rflores, 'POST', '/papeletas', {
      ...base, comisionado_id: carcos.id, fecha_documento: '2026-12-12', fecha_salida: '2026-12-16 08:00', fecha_retorno: '2026-12-16 17:00',
    });
    const p4 = r.datos.id;
    check('crea papeleta de un día posterior (102-003)', r.status === 201 && r.datos.numero === '102-003', JSON.stringify(r.datos));
    const movP4 = (cuerpo) => llamar(rflores, 'POST', `/papeletas/${p4}/movimiento`, cuerpo);
    const leerP4 = async () => (await c.query(
      'SELECT TIME_FORMAT(hora_salida_real, "%H:%i") hs, km_salida ks, TIME_FORMAT(hora_retorno_real, "%H:%i") hr, km_retorno kr FROM papeletas_salida WHERE id = ?', [p4]
    ))[0][0];
    r = await movP4({});
    check('movimiento vacío (400)', r.status === 400);
    r = await movP4({ salida: { hora: '07:00', km: 1380 }, retorno: { hora: '18:00', km: 900 } });
    let m4 = await leerP4();
    check('combinado con km de retorno menor: no guarda nada (400, transacción)', r.status === 400 && m4.hs === null && m4.hr === null, `${r.status} ${JSON.stringify(m4)}`);
    r = await movP4({ salida: { hora: '7:00', km: 1380 } });
    check('hora de salida inválida (400)', r.status === 400);
    r = await llamar(rflores, 'GET', `/papeletas/${p4}/km-continuidad`);
    check('km-continuidad: la anterior es 102-002 con retorno 1380 (de su rendición)', r.datos.anterior?.numero === '102-002' && r.datos.anterior.km_retorno === 1380, JSON.stringify(r.datos));
    r = await movP4({ salida: { hora: '07:00', km: 1500 } });
    check('continuidad: km de salida distinto al retorno anterior (400, indica 1380)', r.status === 400 && r.datos.error.includes('1380'), `${r.status} ${r.datos.error}`);
    r = await movP4({ salida: { hora: '07:00', km: 1380 }, retorno: { hora: '16:00', km: 1450 } });
    m4 = await leerP4();
    check('registra salida (heredando 1380) y retorno juntos', r.status === 200 && r.datos.mensaje === 'Salida y retorno registrados'
      && m4.hs === '07:00' && m4.ks === 1380 && m4.hr === '16:00' && m4.kr === 1450, `${r.status} ${JSON.stringify(m4)}`);
    r = await movP4({ retorno: { hora: '19:00', km: 1500 } });
    check('retorno ya registrado (409)', r.status === 409);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { borrar_dia: 3 });
    check('borrar día: no si la siguiente papeleta ya salió con ese km (409)', r.status === 409 && r.datos.error.includes('102-003'), `${r.status} ${r.datos.error}`);
    r = await llamar(carcos, 'PUT', `/papeletas/${p2}/rendicion`, { dias: [{ ...dias[2], rutas: [tramo('sepahua', '07:00', 1230, 'pucallpa', '18:00', 1400)] }] });
    check('rendición: el último día no cambia su retorno si la siguiente ya salió (400)', r.status === 400 && r.datos.error.includes('102-003'), r.datos.error);
    r = await llamar(carcos, 'POST', `/papeletas/${p1}/movimiento`, { corregir: true, salida: { hora: '08:15', km: 1000 } });
    check('el chofer de la papeleta corrige su movimiento', r.status === 200, JSON.stringify(r.datos));
    r = await llamar(carcos, 'POST', `/papeletas/${p1}/movimiento`, { corregir: true, retorno: { hora: '16:40', km: 1090 } });
    check('continuidad: no se cambia el retorno si la siguiente ya salió con ese km (409)', r.status === 409 && r.datos.error.includes('102-002'), `${r.status} ${r.datos.error}`);
    r = await llamar(carcos, 'GET', `/papeletas/${p4}`);
    check('el comisionado ve el botón de corregir', r.datos.puede_corregir_movimiento === true, JSON.stringify(r.datos.puede_corregir_movimiento));
    r = await llamar(carcos, 'POST', `/papeletas/${p4}/movimiento`, { corregir: true, salida: { hora: '07:05', km: 1380 } });
    m4 = await leerP4();
    check('el comisionado corrige el movimiento', r.status === 200 && m4.hs === '07:05', `${r.status} ${JSON.stringify(m4)}`);
    r = await movP4({ corregir: true, salida: { hora: '07:10', km: 1300 } });
    check('corrección: el km de salida heredado no se cambia (400)', r.status === 400, r.datos.error);
    r = await movP4({ corregir: true, salida: { hora: '07:10', km: 1380 }, retorno: { hora: '16:20', km: 1460 } });
    m4 = await leerP4();
    check('administrativo corrige hora y retorno', r.status === 200 && m4.hs === '07:10' && m4.ks === 1380 && m4.hr === '16:20' && m4.kr === 1460, `${r.status} ${JSON.stringify(m4)}`);
    r = await llamar(rflores, 'GET', `/papeletas/${p4}`);
    check('flag puede_corregir_movimiento para administrativo', r.datos.puede_corregir_movimiento === true);

    // ---------- Borrar movimiento registrado por error ----------
    r = await llamar(carcos, 'POST', `/papeletas/${p1}/movimiento`, { borrar: 'retorno' });
    check('borrar: no se borra si la siguiente papeleta ya salió (409)', r.status === 409 && r.datos.error.includes('102-002'), `${r.status} ${r.datos.error}`);
    r = await movP4({ borrar: 'retorno' });
    m4 = await leerP4();
    check('borrar retorno: queda la salida', r.status === 200 && m4.hr === null && m4.kr === null && m4.ks === 1380, `${r.status} ${JSON.stringify(m4)}`);
    r = await movP4({ borrar: 'retorno' });
    check('borrar retorno sin retorno registrado (409)', r.status === 409);
    r = await movP4({ borrar: 'salida' });
    m4 = await leerP4();
    r = await llamar(rflores, 'GET', `/papeletas/${p4}`);
    check('borrar salida: la papeleta vuelve a pendiente (se puede modificar)', m4.hs === null && m4.ks === null && r.datos.puede_modificar === true, JSON.stringify(m4));
    r = await movP4({ salida: { hora: '07:10', km: 1380 }, retorno: { hora: '16:20', km: 1460 } });
    check('se vuelve a registrar el movimiento después de borrarlo', r.status === 200, `${r.status} ${r.datos.error}`);

    // ---------- Anulación ----------
    r = await llamar(admin, 'POST', '/papeletas', { ...base, fecha_documento: '2026-12-12', fecha_salida: '2026-12-15 08:00', fecha_retorno: '2026-12-15 12:00' });
    const p3 = r.datos.id;
    r = await llamar(admin, 'POST', `/papeletas/${p3}/anular`, { motivo: '' });
    check('anular sin motivo (400)', r.status === 400);
    r = await llamar(admin, 'POST', `/papeletas/${p3}/anular`, { motivo: 'error de registro' });
    const [[anul]] = await c.query('SELECT estado, motivo_anulacion FROM papeletas_salida WHERE id = ?', [p3]);
    check('anula con motivo en mayúsculas', r.status === 200 && anul.estado === 'ANULADA' && anul.motivo_anulacion === 'ERROR DE REGISTRO', JSON.stringify(anul));
    r = await llamar(admin, 'GET', '/papeletas?anio=2026');
    check('la anulada no aparece en el listado', !r.datos.papeletas.some((p) => p.id === p3) && r.datos.papeletas.length === 3);

    // ---------- Maestro de correlativos ----------
    r = await llamar(dkong, 'GET', '/papeletas/correlativos?anio=2026');
    check('usuario no ve el maestro de correlativos (403)', r.status === 403);
    r = await llamar(admin, 'GET', '/papeletas/correlativos?anio=2026');
    const fila102 = r.datos.find((x) => x.ambito_codigo === '102' && x.tipo === 'PAPELETA');
    check('maestro: 102 papeleta emitidas 4, último 102-004 (anulada incluida), próximo 102-005',
      fila102?.emitidos === 4 && fila102.ultimo_emitido === '102-004' && fila102.proximo === '102-005', JSON.stringify(fila102));
    r = await llamar(lrios, 'GET', '/papeletas/correlativos?anio=2026');
    check('administrativo ve solo su ámbito en el maestro', r.datos.length === 2 && r.datos.every((x) => x.ambito_id === lrios.ambito_id));
    const fijarCorr = (u, datos) => llamar(u, 'PUT', '/papeletas/correlativos', { anio: 2026, tipo: 'PAPELETA', ambito_id: 1, ...datos });
    r = await fijarCorr(admin, { proximo_numero: 3 });
    check('no se puede fijar un número ya emitido (400)', r.status === 400, r.datos.error);
    r = await fijarCorr(admin, { tipo: 'OTRO', proximo_numero: 60 });
    check('tipo no válido (400)', r.status === 400);
    r = await fijarCorr(lrios, { proximo_numero: 60 });
    check('administrativo no cambia correlativos de otro ámbito (403)', r.status === 403);
    r = await fijarCorr(admin, { proximo_numero: 50 });
    const [[c102]] = await c.query("SELECT numero_inicial, ultimo_numero FROM papeleta_correlativos WHERE ambito_id = 1 AND tipo = 'PAPELETA' AND anio = 2026");
    check('admin fija el próximo en 50 (el inicial sigue en 1)', r.status === 200 && r.datos.proximo === '102-050' && c102.ultimo_numero === 49 && c102.numero_inicial === 1, JSON.stringify(c102));
    r = await llamar(admin, 'GET', '/papeletas/catalogos?anio=2026');
    check('el número propuesto pasa a 102-050', r.datos.numero_propuesto === '102-050', r.datos.numero_propuesto);
    r = await llamar(admin, 'POST', '/papeletas', { ...base, fecha_documento: '2026-12-14', fecha_salida: '2026-12-14 08:00', fecha_retorno: '2026-12-14 12:00' });
    check('la siguiente papeleta sale con 102-050', r.status === 201 && r.datos.numero === '102-050', JSON.stringify(r.datos));
    await llamar(admin, 'POST', `/papeletas/${r.datos.id}/anular`, { motivo: 'prueba de correlativo' });
    r = await llamar(lrios, 'PUT', '/papeletas/correlativos', { anio: 2027, tipo: 'VALE', ambito_id: lrios.ambito_id, proximo_numero: 20 });
    const vale2027 = (await llamar(lrios, 'GET', '/papeletas/correlativos?anio=2027')).datos.find((x) => x.tipo === 'VALE');
    check('año futuro sin emitir: inicia en 20 y el próximo es 037-020', r.status === 200 && vale2027.numero_inicial === 20 && vale2027.proximo === '037-020', JSON.stringify(vale2027));

    // ---------- PDF y Excel ----------
    await c.query(
      `UPDATE papeletas_salida SET personal_adicional = 'JUAN PEREZ, MARIA LOPEZ',
              motivo = 'INSPECCIÓN DE CAMPO EN LAS FAJAS MARGINALES DEL RÍO UCAYALI Y AFOROS EN LAS ESTACIONES HIDROLÓGICAS DEL SECTOR, CON TRASLADO DE EQUIPOS DE MEDICIÓN'
        WHERE id = ?`, [p1]);
    const pdfs = [
      ['papeleta_A5', `/papeletas/${p1}/pdf?formato=A5`, ['PAPELETA DE SALIDA DE VEHÍCULOS OFICIALES', 'N° 102-001', 'JUAN PEREZ, MARIA LOPEZ', 'HORA DE SALIDA', '08:15', '1080', 'Jueves, 10 de Diciembre del 2026', 'DIRECTOR DE AAA']],
      ['papeleta_A4', `/papeletas/${p1}/pdf?formato=A4`, ['PAPELETA DE SALIDA DE VEHÍCULOS OFICIALES']],
      ['vale_A5', `/papeletas/${p1}/vale/pdf?formato=A5`, ['VALE DE SUMINISTRO DE COMBUSTIBLE Y/O LUBRICANTE', 'N° 102-001', 'DIESEL B5', 'Sirvase atender a', 'Logistica']],
      ['vale_A4', `/papeletas/${p1}/vale/pdf?formato=A4`, ['VALE DE SUMINISTRO DE COMBUSTIBLE Y/O LUBRICANTE']],
      ['parte_diario', '/papeletas/reportes/parte-diario?desde=2026-12-01&hasta=2026-12-31', ['PARTE DIARIO DEL CONDUCTOR', 'CONSUMO DE COMBUSTIBLE DEL MES DE DICIEMBRE', 'RESUMEN MENSUAL POR VEHICULOS', 'TOTAL GENERAL', '124.00', 'F001-777', 'F001-779', 'PUCALLPA → ATALAYA', 'ATALAYA → SEPAHUA', '1130']],
      ['anexos_7_8', '/papeletas/reportes/anexos-combustible?desde=2026-12-01&hasta=2026-12-31', ['Anexo Nº 7', 'CONTROL DEL ABASTECIMIENTO DE COMBUSTIBLE', 'DIESEL B5', 'DICIEMBRE - 2026', '102-001', 'Créd. F001-000123', '124.00', '15.50', 'F001-777', 'Comprobante', 'CONSUMO MENSUAL POR VEHÍCULO', 'Anexo Nº 8', 'CONSOLIDADO']],
    ];
    for (const [nombre, ruta, textos] of pdfs) {
      r = await llamar(rflores, 'GET', ruta);
      const esPdf = r.status === 200 && r.tipo.includes('pdf') && r.datos.slice(0, 4).toString() === '%PDF';
      let faltan = textos;
      if (esPdf) {
        const texto = await textoPdf(r.datos);
        faltan = textos.filter((t) => !texto.includes(t));
        if (SALIDA) fs.writeFileSync(path.join(SALIDA, `${nombre}.pdf`), r.datos);
      }
      check(`PDF ${nombre}`, esPdf && faltan.length === 0, esPdf ? `faltan: ${faltan.join(' | ')}` : `${r.status} ${r.tipo}`);
    }
    r = await llamar(rflores, 'GET', '/papeletas/reportes/combustible-excel?desde=2026-12-01&hasta=2026-12-31');
    const xls = Buffer.isBuffer(r.datos) ? r.datos.toString('utf8') : '';
    if (SALIDA && xls) fs.writeFileSync(path.join(SALIDA, 'excel_combustible.xls'), xls);
    check('Excel de combustible', r.status === 200 && xls.includes('CONSUMO DE COMBUSTIBLE DEL MES DE DICIEMBRE') && xls.includes('TOTAL S/.') && xls.includes('124.00') && !xls.includes('164.00'), r.status);
    r = await llamar(rflores, 'GET', '/papeletas/reportes/parte-diario?desde=2026-12-31&hasta=2026-12-01');
    check('Parte diario con rango invertido (400)', r.status === 400);
  } catch (error) {
    fallos += 1;
    console.error('❌ Error inesperado:', error);
  }

  console.log(`\nResultado: ${ok} correctas, ${fallos} fallidas`);
  await terminar(fallos ? 1 : 0);
})();
