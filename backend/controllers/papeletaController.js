// Módulo Papeletas de Salida de Vehículos (adaptación de SISAD Ser/sPapeleta.php).
// La "sesión" de SISAD (sección 6) se arma con el usuario del JWT: id, rol y ambito_id.
const { pool } = require('../config/database');
const { enTransaccion } = require('../shared/transaccion');
const { respuestaError500 } = require('../shared/errores');
const Papeleta = require('../models/Papeleta');
const ValeCombustible = require('../models/ValeCombustible');
const Vehiculo = require('../models/Vehiculo');
const parteDiario = require('../services/parteDiarioService');
const anexosCombustible = require('../services/anexosCombustibleService');
const pdf = require('../services/papeletaPdfService');

const ROLES_GESTION = ['admin', 'jefe', 'administrativo'];
const ROLES_ELIGEN_AMBITO = ['admin', 'jefe'];
const ROLES_CONSUMO = ['admin', 'administrativo'];

const contexto = (req) => ({ id: req.user.id, rol: req.user.rol, ambito_id: req.user.ambito_id });

const responderError = (res, error, contextoLog) => {
  if (error.status) return res.status(error.status).json({ error: error.message });
  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ error: 'Uno de los datos referenciados no existe (comisión, usuario, proveedor o combustible)' });
  }
  return res.status(500).json(respuestaError500(error, 'Error interno del servidor', contextoLog));
};

const puedeGestionar = (p, ctx) => ROLES_GESTION.includes(ctx.rol) || p.creado_por === ctx.id;
// Involucrados: gestores, el creador, el chofer del vehículo y el comisionado de la papeleta.
// Pueden modificar la papeleta (antes de la salida) y registrar/corregir el movimiento.
const esInvolucrado = (p, ctx) => puedeGestionar(p, ctx) || p.chofer_id === ctx.id || p.comisionado_id === ctx.id;
const puedeMovimiento = esInvolucrado;
// Anular: solo quien creó el documento.
const esCreador = (p, ctx) => p.creado_por === ctx.id;
// Rendición por día: solo el chofer (es quien carga combustible y rinde sus comprobantes).
const esChofer = (p, ctx) => p.chofer_id === ctx.id;

// Acciones disponibles por fila (sección 12.3): modificar, anular y vale solo antes de registrar la salida.
// Papeletas de varios días: la salida y el retorno se registran en la rendición por día, no en "Movimiento".
const acciones = (p, ctx) => {
  const sinSalida = !p.hora_salida_real;
  const variosDias = p.dias > 0;
  const puedeMov = puedeMovimiento(p, ctx) && !variosDias;
  return {
    puede_modificar: esInvolucrado(p, ctx) && sinSalida,
    puede_anular: esCreador(p, ctx) && sinSalida,
    puede_registrar_vale: esInvolucrado(p, ctx) && sinSalida && !p.vale_id,
    puede_modificar_vale: esInvolucrado(p, ctx) && sinSalida && Boolean(p.vale_id),
    // Vale de crédito del grifo (N°, precio o monto): lo registra administración o el chofer que abasteció.
    puede_registrar_consumo: (ROLES_CONSUMO.includes(ctx.rol) || esChofer(p, ctx)) && Boolean(p.vale_id),
    puede_movimiento: puedeMov,
    puede_salida: puedeMov && sinSalida,
    puede_retorno: puedeMov && !sinSalida && !p.hora_retorno_real,
    puede_corregir_movimiento: puedeMov && !sinSalida,
    // El chofer la registra; los demás involucrados pueden verla.
    puede_rendicion: variosDias && esInvolucrado(p, ctx),
    puede_editar_rendicion: variosDias && esChofer(p, ctx),
  };
};

const ambitoDeTrabajo = (req, ctx) => {
  const pedido = Number(req.query.ambito_id || req.body?.ambito_id);
  if (ROLES_ELIGEN_AMBITO.includes(ctx.rol) && pedido) return pedido;
  return ctx.ambito_id;
};

const cargarVisible = async (req) => {
  const ctx = contexto(req);
  const p = await Papeleta.obtener(Number(req.params.id), ctx);
  if (!p) throw Papeleta.errorNegocio('Papeleta no encontrada', 404);
  return { ctx, p };
};

const exigir = (condicion, mensaje = 'No tiene permiso para esta acción') => {
  if (!condicion) throw Papeleta.errorNegocio(mensaje, 403);
};

// ===================== LISTADO Y CATÁLOGOS =====================
exports.listar = async (req, res) => {
  try {
    const ctx = contexto(req);
    const anio = Number(req.query.anio) || new Date().getFullYear();
    const filas = await Papeleta.listar(ctx, anio);
    res.json({ anio, papeletas: filas.map((p) => ({ ...p, ...acciones(p, ctx) })) });
  } catch (error) {
    responderError(res, error, 'papeletas.listar');
  }
};

exports.catalogos = async (req, res) => {
  try {
    const ctx = contexto(req);
    const ambitoId = ambitoDeTrabajo(req, ctx);
    const anio = Number(req.query.anio) || new Date().getFullYear();
    const eligeAmbito = ROLES_ELIGEN_AMBITO.includes(ctx.rol);

    const [ambitos] = await pool.query(
      'SELECT id, nombre_corto, nombre_largo, codigo FROM ambitos WHERE activo = 1 AND codigo IS NOT NULL ORDER BY codigo'
    );
    const [comisionados] = await pool.query(
      `SELECT u.id, u.nombre, u.dni, a.nombre_corto AS ambito_nombre
         FROM users u LEFT JOIN ambitos a ON a.id = u.ambito_id
        WHERE u.activo = 1 ${ctx.rol === 'admin' ? '' : 'AND u.ambito_id = ?'}
        ORDER BY u.nombre`,
      ctx.rol === 'admin' ? [] : [ambitoId]
    );
    const [proveedores] = await pool.query(
      // El vale solo ofrece proveedores marcados como grifo.
      'SELECT id, razon_social, ruc_dni FROM proveedores WHERE activo = 1 AND es_grifo = 1 ORDER BY razon_social'
    );
    // Los 6 combustibles más usados en los vales del ámbito (últimos 12 meses): accesos rápidos del vale.
    const [frecuentes] = ambitoId
      ? await pool.query(
          `SELECT d.combustible_id, COUNT(*) AS usos
             FROM vale_combustible_detalles d JOIN vales_combustible v ON v.id = d.vale_id
            WHERE v.ambito_id = ? AND v.estado = 'VIGENTE' AND v.fecha >= CURDATE() - INTERVAL 12 MONTH
            GROUP BY d.combustible_id ORDER BY usos DESC LIMIT 6`,
          [ambitoId]
        )
      : [[]];
    res.json({
      combustibles_frecuentes: frecuentes.map((f) => f.combustible_id),
      ambito_id: ambitoId,
      elige_ambito: eligeAmbito,
      ambitos: eligeAmbito ? ambitos : ambitos.filter((a) => a.id === ambitoId),
      comisionados,
      asignaciones: ambitoId ? await Vehiculo.listarAsignaciones({ ambitoId, soloActivas: true }) : [],
      proveedores,
      combustibles: await Vehiculo.listarCombustibles({ soloActivos: true }),
      numero_propuesto: ambitoId ? await Papeleta.proximoNumero(ambitoId, 'PAPELETA', anio) : null,
      numero_vale_propuesto: ambitoId ? await Papeleta.proximoNumero(ambitoId, 'VALE', anio) : null,
    });
  } catch (error) {
    responderError(res, error, 'papeletas.catalogos');
  }
};

exports.obtener = async (req, res) => {
  try {
    const { ctx, p } = await cargarVisible(req);
    const vale = p.vale_id ? await ValeCombustible.obtenerPorPapeleta(p.id) : null;
    res.json({ ...p, ...acciones(p, ctx), vale });
  } catch (error) {
    responderError(res, error, 'papeletas.obtener');
  }
};

// ===================== PAPELETA =====================
// Corrección 2: todo el alta va en una transacción; si algo falla no queda nada a medias.
exports.crear = async (req, res) => {
  try {
    const ctx = contexto(req);
    const ambitoId = ambitoDeTrabajo(req, ctx);
    if (!ambitoId) return res.status(400).json({ error: 'Su usuario no tiene ámbito asignado' });
    const resultado = await enTransaccion((conn) => Papeleta.crear(conn, req.body, ambitoId, ctx.id));
    res.status(201).json({ success: true, ...resultado, mensaje: `Papeleta ${resultado.numero} registrada` });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'El número ya existe; intente de nuevo' });
    responderError(res, error, 'papeletas.crear');
  }
};

exports.actualizar = async (req, res) => {
  try {
    const { ctx, p } = await cargarVisible(req);
    exigir(esInvolucrado(p, ctx));
    await enTransaccion((conn) => Papeleta.actualizar(conn, p.id, req.body));
    res.json({ success: true, mensaje: `Papeleta ${p.numero} actualizada` });
  } catch (error) {
    responderError(res, error, 'papeletas.actualizar');
  }
};

exports.anular = async (req, res) => {
  try {
    const { ctx, p } = await cargarVisible(req);
    exigir(esCreador(p, ctx), 'Solo quien creó la papeleta puede anularla');
    await enTransaccion((conn) => Papeleta.anular(conn, p.id, req.body.motivo, ctx.id));
    res.json({ success: true, mensaje: `Papeleta ${p.numero} anulada` });
  } catch (error) {
    responderError(res, error, 'papeletas.anular');
  }
};

exports.movimiento = async (req, res) => {
  try {
    const { ctx, p } = await cargarVisible(req);
    exigir(puedeMovimiento(p, ctx));
    const mensaje = await enTransaccion((conn) => Papeleta.registrarMovimiento(conn, p.id, req.body));
    res.json({ success: true, mensaje });
  } catch (error) {
    responderError(res, error, 'papeletas.movimiento');
  }
};

// Km heredado de la papeleta anterior del vehículo (para fijar la salida en el modal).
exports.kmContinuidad = async (req, res) => {
  try {
    const { p } = await cargarVisible(req);
    const [[fila]] = await pool.query(
      "SELECT id, asignacion_id, DATE_FORMAT(fecha_salida, '%Y-%m-%d %H:%i:%s') AS fecha_salida FROM papeletas_salida WHERE id = ?",
      [p.id]
    );
    const { anterior, siguiente } = await Papeleta.continuidadKm(pool, fila);
    res.json({ anterior, siguiente });
  } catch (error) {
    responderError(res, error, 'papeletas.kmContinuidad');
  }
};

// ===================== RENDICIÓN =====================
exports.obtenerRendicion = async (req, res) => {
  try {
    const { ctx, p } = await cargarVisible(req);
    const dias = await Papeleta.obtenerRendicion(p);
    const orden = await Papeleta.ordenRendicion(pool, p);
    // Combustibles activos + los ya enlazados aunque luego se hayan dado de baja.
    const enlazados = dias.flatMap((d) => d.combustibles.map((c) => c.combustible_id));
    const [combustibles] = await pool.query(
      `SELECT id, nombre, unidad_medida FROM combustibles WHERE activo = 1 ${enlazados.length ? 'OR id IN (?)' : ''} ORDER BY nombre`,
      enlazados.length ? [enlazados] : []
    );
    res.json({
      papeleta_id: p.id,
      numero: p.numero,
      placa: p.placa,
      chofer_nombre: p.chofer_nombre,
      km_salida: p.km_salida,
      km_retorno: p.km_retorno,
      puede_editar: esChofer(p, ctx) && p.estado === 'VIGENTE',
      // Orden del odómetro del vehículo.
      km_inicio: orden.km_inicio,
      papeleta_anterior: orden.anterior ? orden.anterior.numero : null,
      anterior_pendiente: orden.anterior_pendiente,
      km_fin_fijo: orden.km_fin_fijo,
      siguiente_numero: orden.siguiente_numero,
      combustibles,
      dias,
    });
  } catch (error) {
    responderError(res, error, 'papeletas.rendicion');
  }
};

exports.guardarRendicion = async (req, res) => {
  try {
    const { ctx, p } = await cargarVisible(req);
    exigir(esChofer(p, ctx), 'Solo el chofer de la papeleta registra la rendición por día');
    if (p.estado !== 'VIGENTE') throw Papeleta.errorNegocio('La papeleta está anulada', 409);
    if (req.body.borrar_dia !== undefined) {
      const mensaje = await enTransaccion((conn) => Papeleta.borrarDiaRendicion(conn, p, req.body.borrar_dia));
      return res.json({ success: true, mensaje });
    }
    await enTransaccion((conn) => Papeleta.guardarRendicion(conn, p, req.body.dias));
    res.json({ success: true, mensaje: 'Rendición guardada' });
  } catch (error) {
    responderError(res, error, 'papeletas.guardarRendicion');
  }
};

// ===================== VALE =====================
exports.crearVale = async (req, res) => {
  try {
    const { ctx, p } = await cargarVisible(req);
    exigir(esInvolucrado(p, ctx));
    const r = await enTransaccion((conn) => ValeCombustible.crear(conn, p, req.body, ctx.id));
    res.status(201).json({ success: true, ...r, mensaje: `Vale ${r.numero} registrado` });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'La papeleta ya tiene vale o el número ya existe' });
    responderError(res, error, 'papeletas.crearVale');
  }
};

exports.actualizarVale = async (req, res) => {
  try {
    const { ctx, p } = await cargarVisible(req);
    exigir(esInvolucrado(p, ctx));
    const r = await enTransaccion((conn) => ValeCombustible.actualizar(conn, p, req.body));
    res.json({ success: true, ...r, mensaje: `Vale ${r.numero} actualizado` });
  } catch (error) {
    responderError(res, error, 'papeletas.actualizarVale');
  }
};

exports.registrarConsumo = async (req, res) => {
  try {
    const { ctx, p } = await cargarVisible(req);
    exigir(ROLES_CONSUMO.includes(ctx.rol) || esChofer(p, ctx), 'Solo administración o el chofer registran el vale de crédito');
    if (p.estado !== 'VIGENTE') throw Papeleta.errorNegocio('La papeleta está anulada', 409);
    await enTransaccion((conn) => ValeCombustible.registrarConsumo(conn, p.id, req.body));
    res.json({ success: true, mensaje: 'Consumo registrado' });
  } catch (error) {
    responderError(res, error, 'papeletas.registrarConsumo');
  }
};

// ===================== PDF Y EXCEL =====================
const datosPdf = (p) => ({ ...p, ambitoNumero: { nombre_corto: p.ambito_nombre, nombre_largo: p.ambito_nombre_largo } });
const formatoPdf = (req) => (String(req.query.formato).toUpperCase() === 'A4' ? 'A4' : 'A5');

const enviarPdf = (res, buffer, nombre) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${nombre}"`);
  res.send(buffer);
};

exports.pdfPapeleta = async (req, res) => {
  try {
    const { p } = await cargarVisible(req);
    const formato = formatoPdf(req);
    enviarPdf(res, await pdf.pdfPapeleta(datosPdf(p), formato), `papeleta_${p.numero}_${formato}.pdf`);
  } catch (error) {
    responderError(res, error, 'papeletas.pdf');
  }
};

exports.pdfVale = async (req, res) => {
  try {
    const { p } = await cargarVisible(req);
    const vale = await ValeCombustible.obtenerPorPapeleta(p.id);
    if (!vale) throw Papeleta.errorNegocio('La papeleta no tiene vale', 404);
    const formato = formatoPdf(req);
    enviarPdf(res, await pdf.pdfVale(datosPdf(p), vale, formato), `vale_${vale.numero}_${formato}.pdf`);
  } catch (error) {
    responderError(res, error, 'papeletas.pdfVale');
  }
};

const datosReporte = async (req, servicio = parteDiario) => {
  const ctx = contexto(req);
  const { desde, hasta } = req.query;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde || '') || !/^\d{4}-\d{2}-\d{2}$/.test(hasta || '')) {
    throw Papeleta.errorNegocio('desde y hasta son obligatorios (YYYY-MM-DD)');
  }
  if (hasta < desde) throw Papeleta.errorNegocio('La fecha fin no puede ser anterior a la fecha inicio');
  if ((new Date(hasta) - new Date(desde)) / 86400000 > 92) throw Papeleta.errorNegocio('El rango máximo es de 3 meses');
  const ambitoId = ambitoDeTrabajo(req, ctx);
  if (!ambitoId) throw Papeleta.errorNegocio('Su usuario no tiene ámbito asignado');
  return servicio.generarDatos({ desde, hasta, ambitoId });
};

exports.parteDiario = async (req, res) => {
  try {
    const d = await datosReporte(req);
    enviarPdf(res, await pdf.pdfParteDiario(d), `parte_diario_${d.desde}_${d.hasta}.pdf`);
  } catch (error) {
    responderError(res, error, 'papeletas.parteDiario');
  }
};

// Anexos de combustible de la directiva: N° 7 y N° 8 en un solo PDF.
exports.anexosCombustible = async (req, res) => {
  try {
    const d = await datosReporte(req, anexosCombustible);
    enviarPdf(res, await pdf.pdfAnexosCombustible(d), `anexos_7_8_combustible_${d.desde}_${d.hasta}.pdf`);
  } catch (error) {
    responderError(res, error, 'papeletas.anexosCombustible');
  }
};

exports.excelCombustible = async (req, res) => {
  try {
    const d = await datosReporte(req);
    res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="combustible_${d.desde}_${d.hasta}.xls"`);
    res.send(pdf.excelCombustible(d));
  } catch (error) {
    responderError(res, error, 'papeletas.excel');
  }
};
