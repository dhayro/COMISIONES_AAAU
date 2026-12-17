// Contador de comprobantes por validar para la campana de la barra superior.
// Admin ve todos; los demás, solo los formatos del ámbito de trabajo activo (ámbito de la meta asignada).
const { pool } = require('../config/database');

exports.comprobantesPorValidar = async (req, res) => {
  try {
    const rol = req.user.rol;
    const ambitoId = req.user.ambito_id;
    const params = [];
    let filtroAmbito = '';
    if (rol !== 'admin') {
      if (!ambitoId) return res.json({ total: 0 });
      filtroAmbito = `AND EXISTS (SELECT 1 FROM meta_ambitos ma WHERE ma.meta_id = COALESCE(cc.meta_id, fe.meta_id, c.meta_id) AND ma.ambito_id = ?)`;
      params.push(ambitoId);
    }
    const [[fila]] = await pool.query(
      `SELECT COUNT(*) AS total
         FROM rendiciones r
         JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
         LEFT JOIN comisiones c ON c.id = fe.comision_id
         LEFT JOIN certificaciones_credito cc ON cc.id = fe.certificacion_id
         LEFT JOIN tipo_comprobante tc ON tc.id = r.tipo_comprobante_id
        WHERE r.estado_rendicion = 'PENDIENTE'
          AND COALESCE(tc.nombre, '') NOT IN ('DECLARACION JURADA', 'DECLARACIÓN JURADA', 'OTROS DOCUMENTOS')
          ${filtroAmbito}`,
      params
    );
    res.json({ total: Number(fila.total) });
  } catch (error) {
    console.error('Error en contador de comprobantes por validar:', error);
    res.status(500).json({ error: 'Error al consultar comprobantes por validar' });
  }
};

// Campana del usuario: sus comprobantes rechazados (observados) que debe corregir o eliminar.
exports.misRendicionesObservadas = async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT r.id, r.numero_comprobante, r.monto, r.fecha_comprobante, r.observacion_rechazo,
              CASE WHEN r.estado_rendicion = 'RECHAZADO' THEN COALESCE(r.observacion_rechazo, 'Comprobante observado')
                   ELSE 'El control pide indicar el día de cada noche de este hospedaje' END AS motivo,
              r.estado_rendicion,
              fe.id AS formato_id, fe.numero_documento, cl.partida
         FROM rendiciones r
         JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
         LEFT JOIN formato_emisiones_detalles fed ON fed.id = r.formato_emisiones_detalles_id
         LEFT JOIN clasificadores cl ON cl.id = fed.clasificador_id
        WHERE fe.usuario_id = ?
          AND (r.estado_rendicion = 'RECHAZADO' OR (r.reparto_solicitado = 1 AND r.estado_rendicion <> 'RECHAZADO'))
        ORDER BY r.id DESC
        LIMIT 50`,
      [req.user.id]
    );
    res.json({
      total: filas.length,
      filas: filas.map((f) => ({ ...f, fecha_comprobante: f.fecha_comprobante ? String(f.fecha_comprobante).slice(0, 10) : null })),
    });
  } catch (error) {
    console.error('Error en comprobantes observados:', error);
    res.status(500).json({ error: 'Error al consultar comprobantes observados' });
  }
};
