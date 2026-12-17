// Maestro de correlativos de papeletas y vales (desde qué número se empieza por ámbito y año).
// admin: todos los ámbitos; administrativo: solo el suyo; el resto no tiene acceso.
const { enTransaccion } = require('../shared/transaccion');
const { respuestaError500 } = require('../shared/errores');
const PapeletaCorrelativo = require('../models/PapeletaCorrelativo');

const ROLES = ['admin'];

const anioValido = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : null;
};

const conPermiso = (fn) => async (req, res) => {
  if (!ROLES.includes(req.user?.rol)) {
    return res.status(403).json({ error: 'Solo administración gestiona los correlativos' });
  }
  try {
    return await fn(req, res);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    return res.status(500).json(respuestaError500(error, 'Error interno del servidor', 'correlativos papeletas'));
  }
};

exports.listar = conPermiso(async (req, res) => {
  const anio = anioValido(req.query.anio || new Date().getFullYear());
  if (!anio) return res.status(400).json({ error: 'Año no válido' });
  const ambitoId = req.user.rol === 'admin' ? null : req.user.ambito_id;
  return res.json(await PapeletaCorrelativo.listar({ anio, ambitoId }));
});

exports.establecer = conPermiso(async (req, res) => {
  const { ambito_id: ambitoId, tipo } = req.body;
  const anio = anioValido(req.body.anio);
  const proximo = Number(req.body.proximo_numero);
  if (!PapeletaCorrelativo.TIPOS.includes(tipo)) return res.status(400).json({ error: 'Tipo debe ser PAPELETA o VALE' });
  if (!anio) return res.status(400).json({ error: 'Año no válido' });
  if (!Number.isInteger(proximo) || proximo < 1 || proximo > 99999) {
    return res.status(400).json({ error: 'El próximo número debe ser un entero entre 1 y 99999' });
  }
  if (req.user.rol !== 'admin' && Number(ambitoId) !== req.user.ambito_id) {
    return res.status(403).json({ error: 'Solo puede configurar los correlativos de su ámbito' });
  }
  const numero = await enTransaccion((conn) =>
    PapeletaCorrelativo.establecer(conn, { ambitoId: Number(ambitoId), tipo, anio, proximo }, req.user.id)
  );
  return res.json({ success: true, proximo: numero });
});
