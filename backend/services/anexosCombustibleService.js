// Datos de los anexos de combustible de la directiva (Anexo N° 7 y N° 8). Dos fuentes, igual que el parte diario:
//  1. Vales de suministro del ámbito en el rango (fecha del vale); precio y monto del vale de crédito del grifo.
//  2. Comprobantes de combustible (facturas/boletas) enlazados en la rendición por día de las comisiones de
//     varios días (fecha del día rendido); el monto es el del comprobante.
// Solo cuentan los productos de tipo COMBUSTIBLE (los lubricantes no son consumo de combustible).
const { pool } = require('../config/database');

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
const NORMALIZAR = "UPPER(REPLACE(REPLACE(v.placa, '-', ''), ' ', ''))";

const nombreMes = (ym) => `${MESES[Number(ym.slice(5, 7)) - 1]} - ${ym.slice(0, 4)}`;

const periodo = (desde, hasta) => {
  if (desde.slice(0, 7) === hasta.slice(0, 7)) return nombreMes(desde.slice(0, 7));
  const d = (x) => x.split('-').reverse().join('/');
  return `DEL ${d(desde)} AL ${d(hasta)}`;
};

const obtenerFilas = async (desde, hasta, ambitoId) => {
  const [filas] = await pool.query(
    `SELECT vc.id AS vale_id, vc.numero AS vale_numero, DATE_FORMAT(vc.fecha, '%Y-%m-%d') AS fecha,
            vc.comprobante_numero AS credito, DATE_FORMAT(vc.comprobante_fecha, '%Y-%m-%d') AS credito_fecha,
            pr.razon_social AS proveedor, d.id AS detalle_id, d.cantidad, d.precio_unitario, d.sub_total, d.detalle,
            c.nombre AS producto, c.tipo, c.unidad_medida,
            p.numero AS papeleta, p.km_salida, p.km_retorno,
            v.placa, ${NORMALIZAR} AS placa_norm, v.clase, v.marca, v.modelo, v.condicion,
            av.nombre_corto AS sede, u.nombre AS chofer, ac.nombre_corto AS oficina_apoya
       FROM vales_combustible vc
       JOIN papeletas_salida p ON p.id = vc.papeleta_id
       JOIN proveedores pr ON pr.id = vc.proveedor_id
       JOIN vale_combustible_detalles d ON d.vale_id = vc.id
       JOIN combustibles c ON c.id = d.combustible_id
       JOIN vehiculo_asignaciones va ON va.id = p.asignacion_id
       JOIN vehiculos v ON v.id = va.vehiculo_id
       JOIN ambitos av ON av.id = v.ambito_id
       JOIN users u ON u.id = va.chofer_id
       JOIN users uc ON uc.id = p.comisionado_id
       LEFT JOIN ambitos ac ON ac.id = uc.ambito_id
      WHERE vc.estado = 'VIGENTE' AND p.estado = 'VIGENTE' AND vc.ambito_id = ?
        AND vc.fecha BETWEEN ? AND ?
      ORDER BY vc.fecha, vc.numero, d.id`,
    [ambitoId, desde, hasta]
  );
  return filas.map((f) => {
    const registrado = Boolean(f.credito) && f.sub_total != null;
    const vale = { origen: 'VALE' };
    return {
      ...f,
      ...vale,
      mes: f.fecha.slice(0, 7),
      cantidad: Number(f.cantidad || 0),
      registrado,
      monto: registrado ? Number(f.sub_total) : null,
      precio: registrado && f.precio_unitario != null ? Number(f.precio_unitario) : null,
    };
  });
};

// Comprobantes de combustible de la rendición por día (cada comprobante va enlazado a un solo combustible).
const obtenerComprobantes = async (desde, hasta, ambitoId) => {
  const [filas] = await pool.query(
    `SELECT r.id AS rendicion_id, r.numero_comprobante, DATE_FORMAT(d.fecha, '%Y-%m-%d') AS fecha, r.monto,
            pc.galones, c.nombre AS producto, c.tipo, c.unidad_medida, d.km_salida, d.km_retorno,
            p.numero AS papeleta, v.placa, ${NORMALIZAR} AS placa_norm, v.clase, v.marca, v.modelo, v.condicion,
            av.nombre_corto AS sede, u.nombre AS chofer, ac.nombre_corto AS oficina_apoya
       FROM papeleta_dia_combustibles pc
       JOIN rendiciones r ON r.id = pc.rendicion_id
       JOIN combustibles c ON c.id = pc.combustible_id
       JOIN papeleta_detalles_dia d ON d.id = pc.detalle_dia_id
       JOIN papeletas_salida p ON p.id = d.papeleta_id
       JOIN vehiculo_asignaciones va ON va.id = p.asignacion_id
       JOIN vehiculos v ON v.id = va.vehiculo_id
       JOIN ambitos av ON av.id = v.ambito_id
       JOIN users u ON u.id = va.chofer_id
       JOIN users uc ON uc.id = p.comisionado_id
       LEFT JOIN ambitos ac ON ac.id = uc.ambito_id
      WHERE p.estado = 'VIGENTE' AND p.ambito_id = ? AND d.fecha BETWEEN ? AND ?
      ORDER BY d.fecha, r.id`,
    [ambitoId, desde, hasta]
  );
  return filas.map((f) => {
    const cantidad = Number(f.galones || 0);
    const monto = Number(f.monto || 0);
    return {
      ...f,
      origen: 'COMPROBANTE',
      vale_id: `R${f.rendicion_id}`,
      vale_numero: f.numero_comprobante,
      credito: null,
      mes: f.fecha.slice(0, 7),
      cantidad,
      registrado: true,
      monto,
      precio: cantidad > 0 ? monto / cantidad : null,
    };
  });
};

// Lectura del odómetro por vehículo en todo el rango: papeletas de un día y días rendidos de las de varios días,
// todas las del ámbito con kilometraje (no solo las que tienen vale).
const obtenerKm = async (desde, hasta, ambitoId) => {
  const [filas] = await pool.query(
    `SELECT placa_norm, MIN(ks) AS inicio, MAX(kr) AS fin FROM (
       SELECT ${NORMALIZAR} AS placa_norm, DATE(p.fecha_salida) AS f, p.km_salida AS ks, p.km_retorno AS kr
         FROM papeletas_salida p
         JOIN vehiculo_asignaciones va ON va.id = p.asignacion_id
         JOIN vehiculos v ON v.id = va.vehiculo_id
        WHERE p.estado = 'VIGENTE' AND p.ambito_id = ? AND DATEDIFF(DATE(p.fecha_retorno), DATE(p.fecha_salida)) < 1
       UNION ALL
       SELECT ${NORMALIZAR}, d.fecha, d.km_salida, d.km_retorno
         FROM papeleta_detalles_dia d
         JOIN papeletas_salida p ON p.id = d.papeleta_id
         JOIN vehiculo_asignaciones va ON va.id = p.asignacion_id
         JOIN vehiculos v ON v.id = va.vehiculo_id
        WHERE p.estado = 'VIGENTE' AND p.ambito_id = ?
     ) t
     WHERE f BETWEEN ? AND ? AND ks IS NOT NULL
     GROUP BY placa_norm`,
    [ambitoId, ambitoId, desde, hasta]
  );
  return new Map(filas.map((f) => [f.placa_norm, f]));
};

// Consumo por vehículo (placa + tipo de combustible) en todo el rango.
const porVehiculo = (filas, kms) => {
  const mapa = new Map();
  for (const f of filas) {
    const clave = `${f.placa_norm}|${f.producto}`;
    const r = mapa.get(clave) || { placa: f.placa, placa_norm: f.placa_norm, sede: f.sede, combustible: f.producto, galones: 0, monto: 0, pendientes: 0 };
    r.galones += f.cantidad;
    if (f.registrado) r.monto += f.monto;
    else r.pendientes += 1;
    mapa.set(clave, r);
  }
  return [...mapa.values()]
    .map((r) => {
      const k = kms.get(r.placa_norm);
      const inicio = k?.inicio ?? null;
      const fin = k?.fin ?? null;
      const km = inicio != null && fin != null ? Math.max(0, fin - inicio) : null;
      return { ...r, inicio, fin, km, rendimiento: km != null && r.galones > 0 ? km / r.galones : null };
    })
    .sort((a, b) => a.placa.localeCompare(b.placa) || a.combustible.localeCompare(b.combustible));
};

const totalesDe = (lista) => ({
  galones: lista.reduce((a, x) => a + x.galones, 0),
  monto: lista.reduce((a, x) => a + (x.monto || 0), 0),
});

const generarDatos = async ({ desde, hasta, ambitoId }) => {
  const [[ambito]] = await pool.query('SELECT * FROM ambitos WHERE id = ?', [ambitoId]);
  const filas = [...(await obtenerFilas(desde, hasta, ambitoId)), ...(await obtenerComprobantes(desde, hasta, ambitoId))].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || String(a.vale_numero).localeCompare(String(b.vale_numero))
  );
  const kms = await obtenerKm(desde, hasta, ambitoId);
  const combustible = filas.filter((f) => f.tipo === 'COMBUSTIBLE');

  // Un solo Anexo 7 y un solo Anexo 8 para todo el rango consultado; la cabecera muestra el rango
  // (o el mes-año si el rango cae en un solo mes).
  const mesNombre = periodo(desde, hasta);
  const tipos = [...new Set(combustible.map((f) => f.producto))].sort();
  const vales = combustible.map((f) => ({ ...f, galones: f.cantidad }));
  const vehiculos = porVehiculo(vales, kms);
  const anexo7 = {
    mesNombre,
    tipo: tipos.join(' / '),
    vales,
    vehiculos,
    totalVales: new Set(vales.map((v) => v.vale_id)).size,
    totales: { galones: vales.reduce((a, v) => a + v.galones, 0), monto: vales.reduce((a, v) => a + (v.monto || 0), 0) },
    totalesVehiculos: totalesDe(vehiculos),
  };
  const anexo8 = { mesNombre, vehiculos, totales: totalesDe(vehiculos) };

  const pendientes = [...new Set(combustible.filter((f) => !f.registrado).map((f) => f.vale_numero))];
  return { ambito, desde, hasta, periodo: periodo(desde, hasta), hayDatos: combustible.length > 0, anexo7, anexo8, pendientes };
};

module.exports = { generarDatos, nombreMes, periodo };
