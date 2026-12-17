// Reporte de viáticos para el Portal de Transparencia (solo viáticos).
const transparencia = require('../services/transparenciaViaticosService');
const emisionesViaticos = require('../services/emisionesViaticosService');
const { pool } = require('../config/database');

const ROLES_ELIGEN_AMBITO = ['admin', 'jefe'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Admin y jefe pueden elegir ámbito; los demás ven solo el suyo.
const ambitoDeTrabajo = (req) => {
  const pedido = Number(req.query.ambito_id);
  if (ROLES_ELIGEN_AMBITO.includes(req.user.rol) && pedido) return pedido;
  return req.user.ambito_id;
};

// Ámbitos incluidos en la consulta. Si admin/jefe elige una dependencia (p. ej. AAA UCAYALI), entran también
// sus ámbitos hijos. Administrativo y usuario solo ven su ámbito activo.
const ambitosDeConsulta = async (req) => {
  const seleccionado = ambitoDeTrabajo(req);
  const pedido = Number(req.query.ambito_id);
  if (!(ROLES_ELIGEN_AMBITO.includes(req.user.rol) && pedido)) return [seleccionado];
  const [hijos] = await pool.query('SELECT id FROM ambitos WHERE dependencia_id = ? AND activo = 1', [seleccionado]);
  return [seleccionado, ...hijos.map((h) => h.id)];
};

const rangoValido = (req, res) => {
  const { desde, hasta } = req.query;
  if (!FECHA.test(desde || '') || !FECHA.test(hasta || '')) {
    res.status(400).json({ error: 'Indique el rango con fecha de inicio y fin (AAAA-MM-DD)' });
    return null;
  }
  if (desde > hasta) {
    res.status(400).json({ error: 'La fecha de inicio no puede ser posterior a la fecha de fin' });
    return null;
  }
  return { desde, hasta };
};

exports.listarViaticos = async (req, res) => {
  try {
    const rango = rangoValido(req, res);
    if (!rango) return;
    const ambitoId = ambitoDeTrabajo(req);
    const datos = await transparencia.generarDatos({ ...rango, ambitoId, ambitoIds: await ambitosDeConsulta(req), conSiaf: true });
    res.json(datos);
  } catch (error) {
    console.error('Error en reporte de transparencia (viáticos):', error);
    res.status(500).json({ error: 'Error al generar el reporte de transparencia' });
  }
};

exports.excelViaticos = async (req, res) => {
  try {
    const rango = rangoValido(req, res);
    if (!rango) return;
    const ambitoId = ambitoDeTrabajo(req);
    const soloPendientes = req.query.soloPendientes === '1';
    const datos = await transparencia.generarDatos({ ...rango, ambitoId, ambitoIds: await ambitosDeConsulta(req), conSiaf: true, soloPendientes });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="VC_VIATICOS_${rango.desde}_${rango.hasta}.xlsx"`);
    res.send(Buffer.from(await transparencia.excelViaticos(datos)));
  } catch (error) {
    console.error('Error en Excel de transparencia (viáticos):', error);
    res.status(500).json({ error: 'Error al generar el Excel' });
  }
};

exports.excelControlPosterior = async (req, res) => {
  try {
    const rango = rangoValido(req, res);
    if (!rango) return;
    const ambitoId = ambitoDeTrabajo(req);
    const datos = await transparencia.generarDatos({ ...rango, ambitoId, ambitoIds: await ambitosDeConsulta(req), conSiaf: false });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="CONTROL_VIATICOS_SIN_SIAF_${rango.desde}_${rango.hasta}.xlsx"`);
    res.send(Buffer.from(await transparencia.excelControlPosterior(datos)));
  } catch (error) {
    console.error('Error en Excel de control posterior (viáticos):', error);
    res.status(500).json({ error: 'Error al generar el Excel de control' });
  }
};

exports.marcarEnviados = async (req, res) => {
  try {
    const { formato_ids, enviado } = req.body;
    if (!Array.isArray(formato_ids) || formato_ids.length === 0) {
      return res.status(400).json({ error: 'Indique los formatos' });
    }
    const afectados = await transparencia.marcarEnviados(formato_ids, enviado !== false, req.user.id);
    res.json({ success: true, afectados });
  } catch (error) {
    console.error('Error al marcar envíos de transparencia:', error);
    res.status(500).json({ error: 'Error al registrar el envío' });
  }
};

exports.listarEmisionesViaticos = async (req, res) => {
  try {
    const rango = rangoValido(req, res);
    if (!rango) return;
    const ambitoId = ambitoDeTrabajo(req);
    const datos = await emisionesViaticos.listarEmisionesViaticos({ ...rango, ambitoId, ambitoIds: await ambitosDeConsulta(req) });
    res.json(datos);
  } catch (error) {
    console.error('Error en listado de emisiones de viáticos:', error);
    res.status(500).json({ error: 'Error al generar el listado de emisiones de viáticos' });
  }
};
