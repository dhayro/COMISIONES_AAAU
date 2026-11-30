const { pool } = require('../config/database');

// Un formato con CCP asignado descuenta del presupuesto desde BORRADOR (se le asignó el CCP).
// Solo no descuentan los formatos ANULADO o CANCELADO.
const ESTADOS_NO_AFECTAN = ['ANULADO', 'CANCELADO'];

const recalcularDetalles = async (detalleIds, conn = pool) => {
  const ids = [...new Set((detalleIds || []).filter((id) => id !== null && id !== undefined))];
  for (const id of ids) {
    await conn.query(
      `UPDATE detalles_certificacion_credito dcc
       SET dcc.monto_utilizado = (
         SELECT COALESCE(SUM(fed.monto), 0)
         FROM formato_emisiones_detalles fed
         JOIN formato_emisiones fe ON fe.id = fed.formato_emision_id
         WHERE fed.detalles_certificacion_credito_id = dcc.id
           AND fe.estado_emision NOT IN (?)
       )
       WHERE dcc.id = ?`,
      [ESTADOS_NO_AFECTAN, id]
    );
  }
};

const detallesDeFormato = async (formatoId, conn = pool) => {
  const [filas] = await conn.query(
    'SELECT detalles_certificacion_credito_id AS id FROM formato_emisiones_detalles WHERE formato_emision_id = ? AND detalles_certificacion_credito_id IS NOT NULL',
    [formatoId]
  );
  return filas.map((f) => f.id);
};

module.exports = { ESTADOS_NO_AFECTAN, recalcularDetalles, detallesDeFormato };
