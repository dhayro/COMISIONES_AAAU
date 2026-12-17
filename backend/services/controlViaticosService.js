// Control de viáticos POR FORMATO. Filtro: fecha de creación del documento (fe.fecha_emision).
// Partida 23.2.1.2.2 (alimentación, hospedaje, movilidad local). El tope de S/ 320 se controla por día dentro de cada formato.
// Cada comprobante cuenta en su día: si tiene reparto por día (rendicion_dias), cada parte va a su día; si no, todo el monto
// va a la fecha de consumo o a la fecha del comprobante. Las DJ cuentan para el tope, pero no se validan.
// Alcance: el ámbito de un formato es el de su meta (o CCP). Admin ve todo; administrativo, su ámbito.
const { pool } = require('../config/database');

const PARTIDA_VIATICO = '23. 2 1. 2 2';
const TOPE_DIARIO = 320;
const TIPOS = ['ALIMENTACIÓN', 'HOSPEDAJE', 'MOVILIDAD_LOCAL'];
const VALIDADOS = ['VALIDADO', 'MANUAL'];
const ES_DJ = "COALESCE(tc.nombre, '') IN ('DECLARACION JURADA', 'DECLARACIÓN JURADA')";
const lista = (arr) => arr.map((e) => `'${e}'`).join(',');

// Una fila por comprobante, o por cada día de su reparto (LEFT JOIN a rendicion_dias)
const BASE = `
  SELECT r.id AS rid, fe.id AS formato_id, fe.numero_documento, fe.fecha_emision, fe.fecha_salida, fe.fecha_retorno, fe.lugar,
         fe.usuario_id, u.nombre AS comisionado,
         COALESCE(cc.meta_id, fe.meta_id, c.meta_id) AS meta_efectiva,
         r.estado_rendicion, r.tipo_viatitico AS tipo_viatico, tc.nombre AS tipo_comprobante, r.numero_comprobante,
         r.monto AS monto_total,
         DATE_FORMAT(r.fecha_comprobante, '%Y-%m-%d') AS fecha_comprobante,
         r.consumo_distinto, DATE_FORMAT(r.fecha_consumo, '%Y-%m-%d') AS fecha_consumo,
         r.reparto_solicitado,
         ${ES_DJ} AS es_dj,
         rd.dia AS dia_reparto, rd.monto AS monto_reparto
    FROM rendiciones r
    JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
    JOIN formato_emisiones_detalles fed ON fed.id = r.formato_emisiones_detalles_id
    JOIN clasificadores cl ON cl.id = fed.clasificador_id
    LEFT JOIN tipo_comprobante tc ON tc.id = r.tipo_comprobante_id
    LEFT JOIN comisiones c ON c.id = fe.comision_id
    LEFT JOIN certificaciones_credito cc ON cc.id = fe.certificacion_id
    JOIN users u ON u.id = fe.usuario_id
    LEFT JOIN rendicion_dias rd ON rd.rendicion_id = r.id
   WHERE cl.partida = ?
     AND r.tipo_viatitico IN (?)
     AND r.estado_rendicion <> 'RECHAZADO'
     AND fe.estado_emision NOT IN ('ANULADO', 'CANCELADO')
`;

// Partes por día: dia = día del reparto o día de consumo/comprobante; monto_parte = monto de esa parte
const PARTES = `(
  SELECT b.*,
         DATE_FORMAT(COALESCE(b.dia_reparto, DATE(CASE WHEN b.consumo_distinto = 1 THEN b.fecha_consumo ELSE b.fecha_comprobante END)), '%Y-%m-%d') AS dia,
         COALESCE(b.monto_reparto, b.monto_total) AS monto_parte,
         (b.dia_reparto IS NOT NULL) AS repartido
    FROM (${BASE}) b
)`;

// Filtro de alcance (ámbito de la meta) y de fecha de creación del formato, sobre la tabla de partes v
const filtros = ({ desde, hasta, ambitoIds }) => {
  let clausula = '';
  const params = [];
  if (ambitoIds) {
    clausula = 'AND EXISTS (SELECT 1 FROM meta_ambitos ma WHERE ma.meta_id = v.meta_efectiva AND ma.ambito_id IN (?))';
    params.push(ambitoIds);
  }
  params.push(desde, hasta);
  return { sql: `${clausula} AND DATE(v.fecha_emision) BETWEEN ? AND ?`, params };
};

const paramsBase = () => [PARTIDA_VIATICO, TIPOS];

exports.generar = async ({ desde, hasta, ambitoIds }) => {
  const f = filtros({ desde, hasta, ambitoIds });
  const validado = `CASE WHEN v.estado_rendicion IN (${lista(VALIDADOS)}) AND NOT v.es_dj THEN v.monto_parte ELSE 0 END`;
  const porValidar = `CASE WHEN v.estado_rendicion NOT IN (${lista(VALIDADOS)}) AND NOT v.es_dj THEN v.monto_parte ELSE 0 END`;
  const dj = 'CASE WHEN v.es_dj THEN v.monto_parte ELSE 0 END';

  const [formatos] = await pool.query(
    `SELECT v.formato_id, v.numero_documento,
            DATE_FORMAT(v.fecha_emision, '%Y-%m-%d') AS fecha_creacion,
            DATE_FORMAT(v.fecha_salida, '%Y-%m-%d') AS fecha_salida,
            DATE_FORMAT(v.fecha_retorno, '%Y-%m-%d') AS fecha_retorno,
            v.lugar, v.usuario_id, v.comisionado,
            COALESCE(SUM(v.monto_parte), 0) AS total,
            COALESCE(SUM(${validado}), 0) AS validado,
            COALESCE(SUM(${porValidar}), 0) AS por_validar,
            COALESCE(SUM(${dj}), 0) AS dj,
            COUNT(DISTINCT v.rid) AS cantidad,
            MAX(v.fecha_emision) AS orden_fecha
       FROM ${PARTES} v
      WHERE 1=1 ${f.sql.replace(/^AND /, 'AND ')}
      GROUP BY v.formato_id, v.numero_documento, v.fecha_emision, v.fecha_salida, v.fecha_retorno, v.lugar, v.usuario_id, v.comisionado
      ORDER BY v.fecha_emision DESC, v.formato_id DESC`,
    [...paramsBase(), ...f.params]
  );

  const [detalle] = await pool.query(
    `SELECT v.rid AS id, v.formato_id, v.dia, v.tipo_viatico, v.tipo_comprobante, v.numero_comprobante,
            v.monto_parte AS monto, v.monto_total, v.repartido, v.fecha_comprobante,
            v.consumo_distinto, v.fecha_consumo, v.estado_rendicion, v.es_dj, v.reparto_solicitado
       FROM ${PARTES} v
      WHERE 1=1 ${f.sql}
      ORDER BY v.formato_id, v.dia, v.rid`,
    [...paramsBase(), ...f.params]
  );

  // Totales por día dentro de cada formato
  const diasPorFormato = new Map();
  for (const r of detalle) {
    if (!diasPorFormato.has(r.formato_id)) diasPorFormato.set(r.formato_id, new Map());
    const dias = diasPorFormato.get(r.formato_id);
    const d = dias.get(r.dia) || { dia: r.dia, total: 0, comprobantes: 0 };
    d.total += Number(r.monto);
    d.comprobantes += 1;
    dias.set(r.dia, d);
  }

  const filas = formatos.map((f2) => {
    const dias = [...(diasPorFormato.get(f2.formato_id)?.values() || [])]
      .sort((a, b) => (a.dia < b.dia ? 1 : -1))
      .map((d) => ({
        ...d,
        total: Number(d.total.toFixed(2)),
        excede: d.total > TOPE_DIARIO + 0.001,
        exceso: Math.max(0, d.total - TOPE_DIARIO),
      }));
    return {
      formato_id: f2.formato_id,
      numero_documento: f2.numero_documento,
      fecha_creacion: f2.fecha_creacion,
      fecha_salida: f2.fecha_salida,
      fecha_retorno: f2.fecha_retorno,
      lugar: f2.lugar || '',
      usuario_id: f2.usuario_id,
      comisionado: f2.comisionado,
      cantidad: Number(f2.cantidad),
      total: Number(f2.total),
      validado: Number(f2.validado),
      por_validar: Number(f2.por_validar),
      dj: Number(f2.dj),
      dias,
      dias_exceden: dias.filter((d) => d.excede).length,
    };
  });

  const comprobantesUnicos = new Set(detalle.map((r) => r.id));
  return {
    desde,
    hasta,
    tope_diario: TOPE_DIARIO,
    total_formatos: filas.length,
    total_comprobantes: comprobantesUnicos.size,
    total_monto: filas.reduce((s, f2) => s + f2.total, 0),
    formatos_que_exceden: filas.filter((f2) => f2.dias_exceden > 0).length,
    filas,
    detalle: detalle.map((r) => ({
      ...r,
      monto: Number(r.monto),
      monto_total: Number(r.monto_total),
      repartido: !!r.repartido,
      consumo_distinto: !!r.consumo_distinto,
      es_dj: !!r.es_dj,
      reparto_solicitado: !!r.reparto_solicitado,
    })),
  };
};

// ¿La rendición está dentro del alcance del usuario? Admin: sí. Administrativo: si su ámbito activo es de la meta.
exports.rendicionEnAlcance = async (rendicionId, usuario) => {
  if (usuario.rol === 'admin') return true;
  if (!usuario.ambito_id) return false;
  const [[fila]] = await pool.query(
    `SELECT COUNT(*) AS n
       FROM rendiciones r
       JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
       LEFT JOIN comisiones c ON c.id = fe.comision_id
       LEFT JOIN certificaciones_credito cc ON cc.id = fe.certificacion_id
      WHERE r.id = ?
        AND EXISTS (SELECT 1 FROM meta_ambitos ma WHERE ma.meta_id = COALESCE(cc.meta_id, fe.meta_id, c.meta_id) AND ma.ambito_id = ?)`,
    [rendicionId, usuario.ambito_id]
  );
  return Number(fila.n) > 0;
};
