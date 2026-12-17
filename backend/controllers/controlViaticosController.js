const { pool } = require('../config/database');
const controlViaticos = require('../services/controlViaticosService');
const rendicionService = require('../services/rendicionService');
const observaciones = require('../services/observacionesService');

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const ROLES = ['admin', 'administrativo'];

exports.controlViaticos = async (req, res) => {
  try {
    if (!ROLES.includes(req.user.rol)) return res.status(403).json({ error: 'Sin permiso para el control de viáticos' });
    const { desde, hasta } = req.query;
    if (!FECHA.test(desde || '') || !FECHA.test(hasta || '') || desde > hasta) {
      return res.status(400).json({ error: 'Indique un rango válido (AAAA-MM-DD)' });
    }

    let ambitoIds = null;
    if (req.user.rol === 'admin') {
      const pedido = Number(req.query.ambito_id);
      if (pedido) {
        const [hijos] = await pool.query('SELECT id FROM ambitos WHERE dependencia_id = ? AND activo = 1', [pedido]);
        ambitoIds = [pedido, ...hijos.map((h) => h.id)];
      }
    } else {
      if (!req.user.ambito_id) return res.json(await controlViaticos.generar({ desde, hasta, ambitoIds: [0] }));
      ambitoIds = [req.user.ambito_id];
    }

    res.json(await controlViaticos.generar({ desde, hasta, ambitoIds }));
  } catch (error) {
    console.error('Error en control de viáticos:', error);
    res.status(500).json({ error: 'Error al generar el control de viáticos' });
  }
};

// Historial de observaciones: lo que se pidió corregir (RECHAZADO o día de cada noche), la respuesta y lo que cambió
exports.observaciones = async (req, res) => {
  try {
    if (!ROLES.includes(req.user.rol)) return res.status(403).json({ error: 'Sin permiso para el control de viáticos' });
    const { desde, hasta, estado } = req.query;
    if (!FECHA.test(desde || '') || !FECHA.test(hasta || '') || desde > hasta) {
      return res.status(400).json({ error: 'Indique un rango válido (AAAA-MM-DD)' });
    }
    let ambitoIds = null;
    if (req.user.rol === 'admin') {
      const pedido = Number(req.query.ambito_id);
      if (pedido) {
        const [hijos] = await pool.query('SELECT id FROM ambitos WHERE dependencia_id = ? AND activo = 1', [pedido]);
        ambitoIds = [pedido, ...hijos.map((h) => h.id)];
      }
    } else {
      ambitoIds = [req.user.ambito_id || 0];
    }
    res.json(await observaciones.listar({ desde, hasta, ambitoIds, estado: estado || 'todas' }));
  } catch (error) {
    console.error('Error en observaciones del control:', error);
    res.status(500).json({ error: 'Error al listar las observaciones' });
  }
};

// El control define el día de cada parte de un comprobante (reparto). Lista vacía = quitar reparto.
exports.definirReparto = async (req, res) => {
  try {
    if (!ROLES.includes(req.user.rol)) return res.status(403).json({ error: 'Sin permiso para el control de viáticos' });
    const id = Number(req.params.id);
    if (!(await controlViaticos.rendicionEnAlcance(id, req.user))) {
      return res.status(403).json({ error: 'Este comprobante está fuera de su ámbito' });
    }
    const resultado = await rendicionService.definirRepartoControl(id, req.body?.reparto || []);
    res.json({ success: true, ...resultado });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Error al definir reparto:', error);
    res.status(500).json({ error: 'Error al guardar el reparto' });
  }
};

// El control pide al usuario que indique el día de cada noche (aparece en la campana del usuario)
exports.solicitarReparto = async (req, res) => {
  try {
    if (!ROLES.includes(req.user.rol)) return res.status(403).json({ error: 'Sin permiso para el control de viáticos' });
    const id = Number(req.params.id);
    if (!(await controlViaticos.rendicionEnAlcance(id, req.user))) {
      return res.status(403).json({ error: 'Este comprobante está fuera de su ámbito' });
    }
    await pool.query('UPDATE rendiciones SET reparto_solicitado = 1 WHERE id = ?', [id]);
    await observaciones.abrirSiCorresponde(pool, id, { observadoPor: req.user.id, fecha: new Date() });
    res.json({ success: true });
  } catch (error) {
    console.error('Error al solicitar reparto:', error);
    res.status(500).json({ error: 'Error al solicitar el reparto' });
  }
};
