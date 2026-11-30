// Historial (antecedentes) y actualización por ampliación de certificaciones de crédito
const logger = require('../shared/logger');

// Busca o crea el clasificador de una partida extraída del PDF
async function resolverClasificador(conn, detalle) {
  const [rows] = await conn.query(
    'SELECT id FROM clasificadores WHERE partida = ? AND activo = 1 LIMIT 1',
    [detalle.partida_db]
  );
  if (rows.length > 0) return rows[0].id;

  const [ins] = await conn.query(
    'INSERT INTO clasificadores (partida, nombre, descripcion, activo) VALUES (?, ?, ?, 1)',
    [detalle.partida_db, detalle.descripcion.substring(0, 100), detalle.descripcion]
  );
  logger.info(`✓ Clasificador creado: ${detalle.partida_db}`);
  return ins.insertId;
}

// Guarda en el historial el estado actual de la certificación (antes de reemplazarlo)
async function archivarVersion(conn, cert, usuarioId) {
  const [dets] = await conn.query(
    `SELECT dcc.clasificador_id, cl.partida, cl.nombre AS clasificador_nombre, dcc.monto, dcc.monto_utilizado
     FROM detalles_certificacion_credito dcc
     LEFT JOIN clasificadores cl ON cl.id = dcc.clasificador_id
     WHERE dcc.certificacion_credito_id = ?`,
    [cert.id]
  );
  const [[{ siguiente }]] = await conn.query(
    'SELECT COALESCE(MAX(numero_version), 0) + 1 AS siguiente FROM certificaciones_credito_versiones WHERE certificacion_credito_id = ?',
    [cert.id]
  );
  const [r] = await conn.query(
    `INSERT INTO certificaciones_credito_versiones
      (certificacion_credito_id, numero_version, nota, mes, fecha_aprobacion, fecha_documento,
       estado_certificacion, tipo_documento, numero_documento, justificacion, meta_id,
       fuente_financiamiento_id, monto_certificado, ruta_archivo_pdf, nombre_archivo_pdf,
       detalles_json, reemplazada_por_usuario_id)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      cert.id, siguiente, cert.nota, cert.mes, cert.fecha_aprobacion, cert.fecha_documento,
      cert.estado_certificacion, cert.tipo_documento, cert.numero_documento, cert.justificacion,
      cert.meta_id, cert.fuente_financiamiento_id, cert.monto_certificado, cert.ruta_archivo_pdf,
      cert.nombre_archivo_pdf, JSON.stringify(dets), usuarioId,
    ]
  );
  logger.info(`📚 Antecedente #${siguiente} guardado para certificación ${cert.id}`);
  return { id: r.insertId, numero_version: siguiente };
}

// Suma/actualiza las partidas de la ampliación. Las partidas que no vienen en el PDF no se tocan.
async function guardarDetallesAmpliacion(conn, certificacionId, detalles) {
  let guardados = 0;
  for (const d of detalles) {
    const clasificadorId = await resolverClasificador(conn, d);
    await conn.query(
      `INSERT INTO detalles_certificacion_credito (certificacion_credito_id, clasificador_id, monto, monto_utilizado)
       VALUES (?, ?, ?, 0)
       ON DUPLICATE KEY UPDATE monto = VALUES(monto)`,
      [certificacionId, clasificadorId, d.monto || 0]
    );
    guardados++;
  }
  return guardados;
}

module.exports = { archivarVersion, guardarDetallesAmpliacion };
