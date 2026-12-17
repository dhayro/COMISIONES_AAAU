// Listado de emisiones de formato que son viáticos (con partida de pasajes o viáticos), por rango de fecha de emisión.
// Incluye formatos con y sin comisión. Excluye ANULADO y CANCELADO.
// El ámbito de un formato es el de su meta (tabla meta_ambitos), tomada de la certificación, o del formato o la comisión si no hay certificación.
const { pool } = require('../config/database');

const PARTIDA_PASAJES = '23. 2 1. 2 1';
const PARTIDA_VIATICOS = '23. 2 1. 2 2';

const listarEmisionesViaticos = async ({ desde, hasta, ambitoId, ambitoIds }) => {
  const [filas] = await pool.query(
    `SELECT fe.id,
            fe.numero_documento,
            DATE_FORMAT(fe.fecha_emision, '%Y-%m-%d') AS fecha_emision,
            DATE_FORMAT(fe.fecha_salida, '%Y-%m-%d') AS fecha_salida,
            DATE_FORMAT(fe.fecha_retorno, '%Y-%m-%d') AS fecha_retorno,
            fe.lugar, fe.ruta, fe.modalidad_viaje, fe.estado_emision,
            fe.numero_siaf, fe.numero_cut,
            fe.comision_id IS NOT NULL AS con_comision,
            cc.numero_documento AS ccp_numero,
            u.nombre AS comisionado,
            a.nombre_corto AS ambito,
            COALESCE(SUM(CASE WHEN cl.partida = ? THEN fed.monto END), 0) AS pasajes,
            COALESCE(SUM(CASE WHEN cl.partida = ? THEN fed.monto END), 0) AS viaticos,
            fe.monto_total
       FROM formato_emisiones fe
       LEFT JOIN comisiones c ON c.id = fe.comision_id
       JOIN ambitos a ON a.id = COALESCE(c.ambito_id, fe.ambito_id)
       JOIN users u ON u.id = fe.usuario_id
       JOIN formato_emisiones_detalles fed ON fed.formato_emision_id = fe.id
       JOIN clasificadores cl ON cl.id = fed.clasificador_id AND cl.partida IN (?, ?)
       LEFT JOIN certificaciones_credito cc ON cc.id = fe.certificacion_id
      WHERE EXISTS (SELECT 1 FROM meta_ambitos ma WHERE ma.meta_id = COALESCE(cc.meta_id, fe.meta_id, c.meta_id) AND ma.ambito_id IN (?))
        AND fe.estado_emision NOT IN ('ANULADO', 'CANCELADO')
        AND DATE(fe.fecha_emision) BETWEEN ? AND ?
      GROUP BY fe.id
      ORDER BY fe.fecha_emision, fe.id`,
    [PARTIDA_PASAJES, PARTIDA_VIATICOS, PARTIDA_PASAJES, PARTIDA_VIATICOS, ambitoIds || [ambitoId], desde, hasta]
  );

  const total = filas.reduce((s, f) => s + Number(f.pasajes) + Number(f.viaticos), 0);
  return {
    desde,
    hasta,
    total_emisiones: filas.length,
    total_viaticos: Number(total.toFixed(2)),
    filas: filas.map((f) => ({
      ...f,
      pasajes: Number(f.pasajes),
      viaticos: Number(f.viaticos),
      monto_total: Number(f.monto_total || 0),
    })),
  };
};

module.exports = { listarEmisionesViaticos };
