// Reporte para el Portal de Transparencia: solo VIÁTICOS (formato VC_VIATICOS_*).
// Una fila por comisionado y formato de emisión (rendido) cuya fecha de emisión cae en el rango.
// Pasajes = partida 23.2.1.2.1 (PASAJES Y GASTOS DE TRANSPORTE); viáticos = partida 23.2.1.2.2.
// Solo cuentan las rendiciones no rechazadas. El autorizador es el vigente en la fecha de emisión (historial del ámbito de la comisión).
const { pool } = require('../config/database');

const RUC_ENTIDAD = '20520711865';
const TIPO_VIATICO = '1';
const RESOLUCION = 'SIN RESOLUCIÓN';
const PARTIDA_PASAJES = '23. 2 1. 2 1';
const PARTIDA_VIATICOS = '23. 2 1. 2 2';

// Modo de viaje codificado para el portal (1 AEREO, 2 TERRESTRE, ...).
const MODO_VIAJE = {
  AEREO: '1',
  TERRESTRE: '2',
  FLUVIAL: '3',
  'AEREO-TERRESTRE': '4',
  'AEREO-FLUVIAL': '5',
  'TERRESTRE-FLUVIAL': '6',
  'AEREO-TERRESTRE-FLUVIAL': '7',
};

// Nombres de columna exactos del formato de carga (igual que el archivo de ejemplo).
const COLUMNAS = [
  'FK_FUE_FINANCIAMIENTO',
  'VC_RUC_ENTIDAD',
  'CH_VIATICOS_TIPO',
  'CH_VIATICOS_RUTA',
  'VC_VIATICOS_ANNO',
  'VC_VIATICOS_MES',
  'VC_VIATICOS_AREA',
  'VC_VIATICOS_USUARIOS',
  'DT_VIATICOS_FECHAS',
  'DT_VIATICOS_FECHAS_RETORNO',
  'VC_VIATICOS_RUTA',
  'VC_VIATICOS_AUTORIZACION',
  'DC_VIATICOS_COSTO_PASAJES_N',
  'DC_VIATICOS_VIA_N',
  'DC_VIATICOS_TOTAL_N',
  'VC_VIATICOS_RESOLUCION',
  'VC_VIATICOS_SIAF',
];

const dmy = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '');
const monto = (n) => Number(n || 0).toFixed(2);

const obtenerAmbito = async (ambitoId) => {
  const [[ambito]] = await pool.query('SELECT id, nombre_corto, nombre_largo FROM ambitos WHERE id = ?', [ambitoId]);
  return ambito || null;
};

const obtenerFilas = async (desde, hasta, ambitoSeleccionado, ambitoIds, conSiaf) => {
  // Portal: solo formatos con SIAF asignado. Control posterior: los que aún no lo tienen.
  const filtroSiaf = conSiaf
    ? "AND TRIM(COALESCE(fe.numero_siaf, '')) <> ''"
    : "AND TRIM(COALESCE(fe.numero_siaf, '')) = ''";
  const [filas] = await pool.query(
    `SELECT fe.id AS formato_id,
            DATE_FORMAT(fe.fecha_emision, '%Y-%m-%d') AS fecha_emision,
            DATE_FORMAT(fe.fecha_salida, '%Y-%m-%d') AS fecha_salida,
            DATE_FORMAT(fe.fecha_retorno, '%Y-%m-%d') AS fecha_retorno,
            fe.ruta, fe.modalidad_viaje, fe.numero_siaf, fe.numero_documento, fe.estado_emision,
            env.fecha_envio AS enviado_fecha,
            cc.numero_documento AS ccp_numero,
            fuente.codigo AS fuente_codigo,
            (SELECT ua.nombre FROM ambito_autorizadores aa JOIN users ua ON ua.id = aa.user_id
              WHERE aa.ambito_id = ? AND DATE(fe.fecha_emision) BETWEEN aa.fecha_inicio AND COALESCE(aa.fecha_fin, '9999-12-31')
              ORDER BY aa.fecha_inicio DESC LIMIT 1) AS autorizador,
            a.nombre_largo AS area, u.nombre AS comisionado,
            COALESCE(SUM(CASE WHEN cl.partida = ? THEN r.monto END), 0) AS pasajes,
            COALESCE(SUM(CASE WHEN cl.partida = ? THEN r.monto END), 0) AS viaticos
       FROM formato_emisiones fe
       LEFT JOIN comisiones c ON c.id = fe.comision_id
       JOIN ambitos a ON a.id = COALESCE(c.ambito_id, fe.ambito_id)
       JOIN users u ON u.id = fe.usuario_id
       JOIN formato_emisiones_detalles fed ON fed.formato_emision_id = fe.id
       JOIN clasificadores cl ON cl.id = fed.clasificador_id AND cl.partida IN (?, ?)
       LEFT JOIN rendiciones r ON r.formato_emisiones_detalles_id = fed.id AND r.estado_rendicion <> 'RECHAZADO'
       LEFT JOIN certificaciones_credito cc ON cc.id = fe.certificacion_id
       LEFT JOIN fuentes_financiamiento fuente ON fuente.id = COALESCE(cc.fuente_financiamiento_id, fe.fuente_financiamiento_id)
       LEFT JOIN transparencia_envios env ON env.formato_emision_id = fe.id
      WHERE EXISTS (SELECT 1 FROM meta_ambitos ma WHERE ma.meta_id = COALESCE(cc.meta_id, fe.meta_id, c.meta_id) AND ma.ambito_id IN (?))
        AND fe.estado_emision NOT IN ('BORRADOR', 'ANULADO', 'CANCELADO')
        AND DATE(fe.fecha_emision) BETWEEN ? AND ?
        ${filtroSiaf}
      GROUP BY fe.id, u.id, env.fecha_envio, cc.numero_documento
     HAVING pasajes + viaticos > 0
      ORDER BY fe.fecha_salida, u.nombre`,
    [ambitoSeleccionado, PARTIDA_PASAJES, PARTIDA_VIATICOS, PARTIDA_PASAJES, PARTIDA_VIATICOS, ambitoIds, desde, hasta]
  );
  return filas;
};

// Devuelve las filas ya en las 17 columnas del formato, más los avisos que debe ver el usuario.
// ambitoIds: ámbitos cuyos formatos entran (el seleccionado y, si es dependencia, sus ámbitos hijos).
const generarDatos = async ({ desde, hasta, ambitoId, ambitoIds, conSiaf = true, soloPendientes = false }) => {
  const ambito = await obtenerAmbito(ambitoId);
  // El autorizador es el vigente del ámbito consultado en la fecha de emisión
  const origen = await obtenerFilas(desde, hasta, ambitoId, ambitoIds || [ambitoId], conSiaf);
  // Cada comisión sale con el autorizador vigente en su fecha de emisión; sin uno vigente no se publica.
  const conAutorizador = origen.filter((f) => f.autorizador);
  // Solo pendientes: se omiten los formatos ya enviados al portal
  const aExportar = soloPendientes ? conAutorizador.filter((f) => !f.enviado_fecha) : conAutorizador;

  const filas = aExportar.map((f) => {
    const pasajes = Number(f.pasajes);
    const viaticos = Number(f.viaticos);
    return {
      FK_FUE_FINANCIAMIENTO: f.fuente_codigo || '',
      VC_RUC_ENTIDAD: RUC_ENTIDAD,
      CH_VIATICOS_TIPO: TIPO_VIATICO,
      CH_VIATICOS_RUTA: MODO_VIAJE[f.modalidad_viaje] || '',
      VC_VIATICOS_ANNO: f.fecha_emision.slice(0, 4),
      VC_VIATICOS_MES: f.fecha_emision.slice(5, 7),
      VC_VIATICOS_AREA: f.area,
      VC_VIATICOS_USUARIOS: f.comisionado,
      DT_VIATICOS_FECHAS: dmy(f.fecha_salida),
      DT_VIATICOS_FECHAS_RETORNO: dmy(f.fecha_retorno),
      VC_VIATICOS_RUTA: f.ruta || '',
      VC_VIATICOS_AUTORIZACION: f.autorizador,
      DC_VIATICOS_COSTO_PASAJES_N: monto(pasajes),
      DC_VIATICOS_VIA_N: monto(viaticos),
      DC_VIATICOS_TOTAL_N: monto(pasajes + viaticos),
      VC_VIATICOS_RESOLUCION: RESOLUCION,
      VC_VIATICOS_SIAF: f.numero_siaf || '',
      // Datos de control (no van al Excel del portal)
      _formato_id: f.formato_id,
      _numero_documento: f.numero_documento,
      _estado_emision: f.estado_emision,
      _enviado_fecha: f.enviado_fecha,
      _ccp: f.ccp_numero || '',
      _fecha_emision: f.fecha_emision,
    };
  });

  return {
    ambito,
    desde,
    hasta,
    periodo: `${dmy(desde)} al ${dmy(hasta)}`,
    sinAutorizador: origen.length - conAutorizador.length,
    sinFuente: filas.filter((f) => !f.FK_FUE_FINANCIAMIENTO).length,
    filas,
  };
};


// Excel (HTML con extensión .xls, como el resto de exportaciones): mismas 17 columnas, en el mismo orden.
// Excel real (.xlsx): cabecera en negrita con fondo amarillo, montos como número, códigos como texto.
const excelViaticos = async (d) => {
  const ExcelJS = require('exceljs');
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('VC_VIATICOS');
  hoja.columns = COLUMNAS.map((c) => ({
    header: c,
    key: c,
    width: Math.max(14, c.length + 2),
    style: { numFmt: '@' },
  }));
  const cabecera = hoja.getRow(1);
  cabecera.font = { bold: true };
  cabecera.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cabecera.eachCell((celda) => {
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
    celda.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });
  cabecera.height = 32;
  d.filas.forEach((f) => {
    const fila = { ...f };
    ['DC_VIATICOS_COSTO_PASAJES_N', 'DC_VIATICOS_VIA_N', 'DC_VIATICOS_TOTAL_N'].forEach((k) => {
      fila[k] = Number(f[k]);
    });
    hoja.addRow(fila);
  });
  ['DC_VIATICOS_COSTO_PASAJES_N', 'DC_VIATICOS_VIA_N', 'DC_VIATICOS_TOTAL_N'].forEach((k) => {
    hoja.getColumn(k).numFmt = '#,##0.00';
  });
  return libro.xlsx.writeBuffer();
};

// Excel de control posterior: viáticos del período que aún no tienen SIAF (informativo, no va al portal).
const COLUMNAS_CONTROL = [
  'NUMERO_DOCUMENTO', 'FECHA_EMISION', 'ESTADO_EMISION', 'COMISIONADO', 'AREA', 'CCP', 'FUENTE',
  'MODALIDAD', 'FECHA_SALIDA', 'FECHA_RETORNO', 'RUTA', 'AUTORIZADOR', 'PASAJES', 'VIATICOS', 'TOTAL', 'ENVIADO_AL_PORTAL',
];

const excelControlPosterior = async (d) => {
  const ExcelJS = require('exceljs');
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('CONTROL_SIN_SIAF');
  hoja.columns = COLUMNAS_CONTROL.map((c) => ({ header: c, key: c, width: Math.max(14, c.length + 2) }));
  const cabecera = hoja.getRow(1);
  cabecera.font = { bold: true };
  cabecera.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cabecera.eachCell((celda) => {
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
    celda.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });
  cabecera.height = 32;
  d.filas.forEach((f) => {
    hoja.addRow({
      NUMERO_DOCUMENTO: f._numero_documento || '',
      FECHA_EMISION: f._fecha_emision || '',
      ESTADO_EMISION: f._estado_emision || '',
      COMISIONADO: f.VC_VIATICOS_USUARIOS,
      AREA: f.VC_VIATICOS_AREA,
      CCP: f._ccp,
      FUENTE: f.FK_FUE_FINANCIAMIENTO,
      MODALIDAD: f.CH_VIATICOS_RUTA,
      FECHA_SALIDA: f.DT_VIATICOS_FECHAS,
      FECHA_RETORNO: f.DT_VIATICOS_FECHAS_RETORNO,
      RUTA: f.VC_VIATICOS_RUTA,
      AUTORIZADOR: f.VC_VIATICOS_AUTORIZACION,
      PASAJES: Number(f.DC_VIATICOS_COSTO_PASAJES_N),
      VIATICOS: Number(f.DC_VIATICOS_VIA_N),
      TOTAL: Number(f.DC_VIATICOS_TOTAL_N),
      ENVIADO_AL_PORTAL: f._enviado_fecha ? 'SI' : 'NO',
    });
  });
  ['PASAJES', 'VIATICOS', 'TOTAL'].forEach((k) => { hoja.getColumn(k).numFmt = '#,##0.00'; });
  return libro.xlsx.writeBuffer();
};

// Marca (o desmarca) formatos como enviados al Portal de Transparencia.
const marcarEnviados = async (formatoIds, enviado, usuarioId) => {
  const ids = [...new Set(formatoIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (ids.length === 0) return 0;
  if (enviado) {
    const [r] = await pool.query(
      'INSERT IGNORE INTO transparencia_envios (formato_emision_id, enviado_por) VALUES ?',
      [ids.map((id) => [id, usuarioId || null])]
    );
    return r.affectedRows;
  }
  const [r] = await pool.query('DELETE FROM transparencia_envios WHERE formato_emision_id IN (?)', [ids]);
  return r.affectedRows;
};

module.exports = { generarDatos, excelViaticos, excelControlPosterior, marcarEnviados, COLUMNAS, MODO_VIAJE };
