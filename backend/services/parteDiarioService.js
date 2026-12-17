// Datos del Parte diario y del consumo de combustible (equivalente a spPartediario_L … L5 de SISAD).
// Opción B: galones y montos salen del vale (vale_combustible_detalles) una vez registrado el consumo,
// y de la rendición por día en comisiones de varios días.
const { pool } = require('../config/database');

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

const combustiblePorClase = (clase = '') => {
  const c = clase.toUpperCase();
  if (c.includes('CAMIO')) return 'DIESEL B5';
  if (c.includes('MOTOCIC')) return 'GASOLINA 90 OCT';
  return 'OTROS';
};

const tituloConsumo = (desde, hasta) => {
  const [a1, m1, d1] = desde.split('-');
  const [a2, m2, d2] = hasta.split('-');
  if (a1 === a2 && m1 === m2) return `CONSUMO DE COMBUSTIBLE DEL MES DE ${MESES[Number(m1) - 1]}`;
  return `CONSUMO DE COMBUSTIBLE DEL ${d1}/${m1} AL ${d2}/${m2} DEL ${a2}`;
};

// Viajes del rango: papeletas de un día (con su movimiento) + días rendidos de comisiones de varios días.
const obtenerViajes = async (desde, hasta, ambitoId) => {
  const [filas] = await pool.query(
    `SELECT * FROM (
       SELECT p.id AS papeleta_id, p.numero, DATE_FORMAT(p.fecha_salida, '%Y-%m-%d') AS fecha,
              TIME_FORMAT(p.hora_salida_real, '%H:%i') AS salida, TIME_FORMAT(p.hora_retorno_real, '%H:%i') AS retorno,
              p.km_salida, p.km_retorno, p.destino, uc.nombre AS comisionado, p.personal_adicional,
              p.asignacion_id, vc.id AS vale_id, NULL AS comprobante_dia, NULL AS galones_dia, NULL AS monto_dia,
              NULL AS combustible_dia, 0 AS orden_tramo
         FROM papeletas_salida p
         JOIN users uc ON uc.id = p.comisionado_id
         LEFT JOIN vales_combustible vc ON vc.papeleta_id = p.id AND vc.estado = 'VIGENTE'
        WHERE p.estado = 'VIGENTE' AND p.ambito_id = ?
          AND DATE(p.fecha_salida) BETWEEN ? AND ?
          AND DATEDIFF(DATE(p.fecha_retorno), DATE(p.fecha_salida)) < 1
       UNION ALL
       -- Una fila por tramo del día (con su hora y km); el combustible y el vale van en el primer tramo.
       SELECT p.id, p.numero, DATE_FORMAT(d.fecha, '%Y-%m-%d'),
              TIME_FORMAT(IF(rt.id IS NULL, d.hora_salida, rt.hora_salida), '%H:%i'),
              TIME_FORMAT(IF(rt.id IS NULL, d.hora_retorno, rt.hora_llegada), '%H:%i'),
              IF(rt.id IS NULL, d.km_salida, rt.km_salida), IF(rt.id IS NULL, d.km_retorno, rt.km_llegada),
              IF(rt.id IS NULL, d.destino, CONCAT(rt.origen, ' → ', rt.destino)), uc.nombre, p.personal_adicional,
              p.asignacion_id, IF(d.dia = 1 AND COALESCE(rt.orden, 1) = 1, vc.id, NULL),
              IF(COALESCE(rt.orden, 1) = 1, COALESCE(cb.comprobantes, d.comprobante), NULL),
              IF(COALESCE(rt.orden, 1) = 1, COALESCE(cb.galones, d.galones), NULL),
              IF(COALESCE(rt.orden, 1) = 1, COALESCE(cb.monto, d.monto), NULL),
              IF(COALESCE(rt.orden, 1) = 1, cb.combustibles, NULL),
              COALESCE(rt.orden, 0)
         FROM papeleta_detalles_dia d
         JOIN papeletas_salida p ON p.id = d.papeleta_id
         LEFT JOIN papeleta_dia_rutas rt ON rt.detalle_dia_id = d.id
         JOIN users uc ON uc.id = p.comisionado_id
         LEFT JOIN vales_combustible vc ON vc.papeleta_id = p.id AND vc.estado = 'VIGENTE'
         -- Combustible del día: comprobantes de la rendición de formatos enlazados (monto de la rendición).
         LEFT JOIN (
           SELECT pc.detalle_dia_id,
                  GROUP_CONCAT(r.numero_comprobante ORDER BY r.id SEPARATOR ', ') AS comprobantes,
                  SUM(pc.galones) AS galones, SUM(r.monto) AS monto,
                  GROUP_CONCAT(DISTINCT c.nombre ORDER BY c.nombre SEPARATOR ' / ') AS combustibles
             FROM papeleta_dia_combustibles pc
             JOIN rendiciones r ON r.id = pc.rendicion_id
             JOIN combustibles c ON c.id = pc.combustible_id
            GROUP BY pc.detalle_dia_id
         ) cb ON cb.detalle_dia_id = d.id
        WHERE p.estado = 'VIGENTE' AND p.ambito_id = ?
          AND DATE(p.fecha_salida) BETWEEN ? AND ?
          AND DATEDIFF(DATE(p.fecha_retorno), DATE(p.fecha_salida)) > 0
     ) t
     ORDER BY fecha, asignacion_id, numero, orden_tramo`,
    [ambitoId, desde, hasta, ambitoId, desde, hasta]
  );
  return filas;
};

const obtenerAsignaciones = async (ids) => {
  if (!ids.length) return new Map();
  const [filas] = await pool.query(
    `SELECT va.id, u.nombre AS chofer, v.placa, v.clase, cv.nombre AS combustible,
            CONCAT_WS(' ', CONCAT(v.clase, ' -'), v.marca, v.modelo) AS vehiculo
       FROM vehiculo_asignaciones va
       JOIN vehiculos v ON v.id = va.vehiculo_id
       LEFT JOIN combustibles cv ON cv.id = v.combustible_id
       JOIN users u ON u.id = va.chofer_id
      WHERE va.id IN (?)`,
    [ids]
  );
  return new Map(filas.map((f) => [f.id, f]));
};

// Consumo de cada vale (opción B): los galones salen del vale desde que se emite; el monto, solo cuando
// se registra el consumo (comprobante y precio). Hasta entonces el monto es 0.
// Solo cuentan las filas de COMBUSTIBLE: los lubricantes del vale no son galones de combustible (ni entran en km/gl).
const obtenerConsumoVales = async (ids) => {
  if (!ids.length) return new Map();
  const [filas] = await pool.query(
    `SELECT vc.id, vc.numero, vc.comprobante_numero,
            SUM(IF(c.tipo = 'COMBUSTIBLE', d.cantidad, 0)) AS galones, SUM(IF(c.tipo = 'COMBUSTIBLE', d.sub_total, 0)) AS monto,
            GROUP_CONCAT(DISTINCT IF(c.tipo = 'COMBUSTIBLE', c.nombre, NULL) ORDER BY c.nombre SEPARATOR ' / ') AS combustibles
       FROM vales_combustible vc
       JOIN vale_combustible_detalles d ON d.vale_id = vc.id
       JOIN combustibles c ON c.id = d.combustible_id
      WHERE vc.id IN (?)
      GROUP BY vc.id`,
    [ids]
  );
  return new Map(
    filas.map((f) => {
      const registrado = Boolean(f.comprobante_numero);
      return [f.id, {
        numero: f.numero,
        comprobante: f.comprobante_numero,
        registrado,
        galones: Number(f.galones || 0),
        monto: registrado ? Number(f.monto || 0) : 0,
        combustible: f.combustibles, // el tipo se conoce aunque el consumo aún no esté registrado
      }];
    })
  );
};

const generarDatos = async ({ desde, hasta, ambitoId }) => {
  const [ambitos] = await pool.query('SELECT * FROM ambitos WHERE id = ?', [ambitoId]);
  const ambito = ambitos[0];
  const viajes = await obtenerViajes(desde, hasta, ambitoId);
  const asignaciones = await obtenerAsignaciones([...new Set(viajes.map((v) => v.asignacion_id))]);
  const vales = await obtenerConsumoVales([...new Set(viajes.map((v) => v.vale_id).filter(Boolean))]);

  // Sección 1: una hoja por día y asignación (vehículo + chofer).
  const hojasMap = new Map();
  for (const v of viajes) {
    const clave = `${v.fecha}|${v.asignacion_id}`;
    if (!hojasMap.has(clave)) {
      hojasMap.set(clave, { fecha: v.fecha, asignacion: asignaciones.get(v.asignacion_id), viajes: [], valeIds: new Set(), dias: [] });
    }
    const hoja = hojasMap.get(clave);
    hoja.viajes.push(v);
    if (v.vale_id) hoja.valeIds.add(v.vale_id);
    if (v.comprobante_dia || v.galones_dia || v.monto_dia) hoja.dias.push(v);
  }

  const consumoDeHoja = (hoja) => {
    let galones = 0;
    let monto = 0;
    const comprobantes = [];
    const combustibles = new Set();
    let numeroVale = null;
    for (const id of hoja.valeIds) {
      const c = vales.get(id);
      if (!c) continue;
      numeroVale = numeroVale || c.numero;
      galones += c.galones;
      monto += c.monto;
      if (c.comprobante) comprobantes.push(c.comprobante);
      if (c.combustible) combustibles.add(c.combustible);
    }
    for (const d of hoja.dias) {
      galones += Number(d.galones_dia || 0);
      monto += Number(d.monto_dia || 0);
      if (d.comprobante_dia) comprobantes.push(d.combustible_dia ? d.comprobante_dia : `Otro - ${d.comprobante_dia}`);
      if (d.combustible_dia) combustibles.add(d.combustible_dia);
    }
    // Tipo: el de los vales/comprobantes; si no lo indican, el combustible definido en el vehículo.
    let tipo = '';
    if (combustibles.size) tipo = [...combustibles].join(' / ');
    else if (hoja.valeIds.size || hoja.dias.length) tipo = hoja.asignacion?.combustible || combustiblePorClase(hoja.asignacion?.clase);
    return { galones, monto, comprobante: comprobantes.join(', '), numeroVale, tipo };
  };

  const hojas = [...hojasMap.values()].map((h) => ({ ...h, consumo: consumoDeHoja(h) }));

  // Sección 2: una fila por día y placa (spPartediario_L2: MIN km salida, MAX km retorno).
  const filasMap = new Map();
  for (const h of hojas) {
    const placa = h.asignacion?.placa || '';
    const clave = `${h.fecha}|${placa}`;
    const kms = h.viajes.map((v) => v.km_salida).filter((k) => k != null);
    const kmr = h.viajes.map((v) => v.km_retorno).filter((k) => k != null);
    if (!filasMap.has(clave)) {
      filasMap.set(clave, {
        fecha: h.fecha, placa, clase: h.asignacion?.clase || '', chofer: h.asignacion?.chofer || '',
        combustibleVehiculo: h.asignacion?.combustible || '',
        numeroVale: '', tipo: '', monto: 0, galones: 0, kmSalida: null, kmRetorno: null,
      });
    }
    const f = filasMap.get(clave);
    f.numeroVale = f.numeroVale || h.consumo.numeroVale || h.consumo.comprobante || '';
    f.tipo = f.tipo || h.consumo.tipo;
    f.monto += h.consumo.monto;
    f.galones += h.consumo.galones;
    if (kms.length) f.kmSalida = f.kmSalida == null ? Math.min(...kms) : Math.min(f.kmSalida, ...kms);
    if (kmr.length) f.kmRetorno = f.kmRetorno == null ? Math.max(...kmr) : Math.max(f.kmRetorno, ...kmr);
  }
  const consumo = [...filasMap.values()].map((f) => ({ ...f, precio: f.galones > 0 ? f.monto / f.galones : 0 }));

  // Subtotales por tipo de combustible (L3) y totales.
  const subtotalesMap = new Map();
  for (const f of consumo) {
    const t = f.tipo || 'SIN VALE';
    const s = subtotalesMap.get(t) || { tipo: t, monto: 0, galones: 0 };
    s.monto += f.monto;
    s.galones += f.galones;
    subtotalesMap.set(t, s);
  }
  const subtotales = [...subtotalesMap.values()];
  const totales = {
    vales: consumo.filter((f) => f.numeroVale).length,
    monto: consumo.reduce((a, f) => a + f.monto, 0),
    galones: consumo.reduce((a, f) => a + f.galones, 0),
  };

  // Resumen mensual por vehículo (L5): placa + chofer + combustible.
  const resumenMap = new Map();
  for (const f of consumo) {
    const combustible = f.tipo && f.tipo !== 'OTROS' ? f.tipo : f.combustibleVehiculo || combustiblePorClase(f.clase);
    const clave = `${f.placa}|${f.chofer}|${combustible}`;
    const r = resumenMap.get(clave) || { placa: f.placa, chofer: f.chofer, combustible, monto: 0, galones: 0, inicio: null, fin: null };
    r.monto += f.monto;
    r.galones += f.galones;
    if (f.kmSalida != null) r.inicio = r.inicio == null ? f.kmSalida : Math.min(r.inicio, f.kmSalida);
    if (f.kmRetorno != null) r.fin = r.fin == null ? f.kmRetorno : Math.max(r.fin, f.kmRetorno);
    resumenMap.set(clave, r);
  }
  const porPlaca = new Map();
  for (const r of resumenMap.values()) {
    r.km = r.inicio != null && r.fin != null ? r.fin - r.inicio : 0;
    r.kmPorGalon = r.galones > 0 ? r.km / r.galones : 0;
    if (!porPlaca.has(r.placa)) porPlaca.set(r.placa, { placa: r.placa, filas: [], monto: 0, galones: 0, km: 0 });
    const p = porPlaca.get(r.placa);
    p.filas.push(r);
    p.monto += r.monto;
    p.galones += r.galones;
    p.km += r.km;
  }
  const resumen = [...porPlaca.values()];
  const totalGeneral = resumen.reduce(
    (a, p) => ({ monto: a.monto + p.monto, galones: a.galones + p.galones, km: a.km + p.km }),
    { monto: 0, galones: 0, km: 0 }
  );

  return { ambito, desde, hasta, titulo: tituloConsumo(desde, hasta), hojas, consumo, subtotales, totales, resumen, totalGeneral };
};

module.exports = { generarDatos, combustiblePorClase, tituloConsumo };
