// Historial de observaciones de comprobantes.
// Una observación existe cuando el comprobante está RECHAZADO o el control pidió el día de cada noche (reparto_solicitado).
// Antes de cada cambio se abre la observación (si corresponde y aún no está abierta) con el estado previo; después del
// cambio, si el comprobante ya no está observado, se cierra con el estado posterior y quién respondió.
const { pool } = require('../config/database');
const RendicionDia = require('../models/RendicionDia');

const TEXTO_REPARTO = 'Pidió indicar el día de cada noche (reparto por día)';

const estaObservada = (f) => f.estado_rendicion === 'RECHAZADO' || !!f.reparto_solicitado;

// Foto del comprobante tal como está en la base (lo que se muestra como "antes" y "después")
const fotoRendicion = async (conn, id) => {
  const [[r]] = await conn.query(
    `SELECT r.estado_rendicion, r.reparto_solicitado, r.observacion_rechazo, r.numero_comprobante, r.monto,
            DATE_FORMAT(r.fecha_comprobante, '%Y-%m-%d') AS fecha_comprobante,
            tc.nombre AS tipo_comprobante, r.tipo_viatitico AS tipo_viatico,
            r.consumo_distinto, DATE_FORMAT(r.fecha_consumo, '%Y-%m-%d') AS fecha_consumo
       FROM rendiciones r
       LEFT JOIN tipo_comprobante tc ON tc.id = r.tipo_comprobante_id
      WHERE r.id = ?`,
    [id]
  );
  if (!r) return null;
  const dias = await RendicionDia.listarPorRendicion(id, conn);
  return {
    estado_rendicion: r.estado_rendicion,
    reparto_solicitado: !!r.reparto_solicitado,
    motivo: r.observacion_rechazo || null,
    numero_comprobante: r.numero_comprobante,
    monto: Number(r.monto || 0),
    fecha_comprobante: r.fecha_comprobante,
    tipo_comprobante: r.tipo_comprobante || '',
    tipo_viatico: r.tipo_viatico || '',
    consumo_distinto: !!r.consumo_distinto,
    fecha_consumo: r.fecha_consumo,
    dias,
  };
};

// Antes de cambiar la rendición: si está observada y no hay una observación abierta, la abre con el estado actual
const abrirSiCorresponde = async (conn, id, { observadoPor = null, fecha = null } = {}) => {
  const foto = await fotoRendicion(conn, id);
  if (!foto || !estaObservada(foto)) return;
  const [[abierta]] = await conn.query(
    'SELECT id FROM rendicion_observaciones WHERE rendicion_id = ? AND fecha_respuesta IS NULL LIMIT 1',
    [id]
  );
  if (abierta) return;
  const tipo = foto.estado_rendicion === 'RECHAZADO' ? 'RECHAZO' : 'REPARTO';
  const motivo = tipo === 'RECHAZO' ? foto.motivo || 'Comprobante observado' : TEXTO_REPARTO;
  await conn.query(
    `INSERT INTO rendicion_observaciones (rendicion_id, tipo, motivo, observado_por, fecha_observacion, antes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, tipo, motivo, observadoPor, fecha, JSON.stringify(foto)]
  );
};

// Después de cambiar la rendición: si ya no está observada, cierra sus observaciones abiertas
const cerrarSiResuelta = async (conn, id, { respondidoPor = null } = {}) => {
  const foto = await fotoRendicion(conn, id);
  if (!foto || estaObservada(foto)) return;
  await conn.query(
    `UPDATE rendicion_observaciones
        SET fecha_respuesta = NOW(), respondido_por = ?, despues = ?
      WHERE rendicion_id = ? AND fecha_respuesta IS NULL`,
    [respondidoPor, JSON.stringify(foto), id]
  );
};

// Observaciones vigentes que aún no tienen registro (p. ej. RECHAZADO cargado fuera de la app)
const sincronizarAbiertas = async () => {
  const [pendientes] = await pool.query(
    `SELECT r.id FROM rendiciones r
      WHERE (r.estado_rendicion = 'RECHAZADO' OR r.reparto_solicitado = 1)
        AND NOT EXISTS (SELECT 1 FROM rendicion_observaciones o WHERE o.rendicion_id = r.id AND o.fecha_respuesta IS NULL)`
  );
  for (const p of pendientes) await abrirSiCorresponde(pool, p.id);
};

const leerJson = (t) => {
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch (e) {
    return null;
  }
};

const dinero = (n) => Number(n || 0).toFixed(2);

// Lista de campos que cambiaron entre el antes y el después
const diferencias = (antes, despues) => {
  if (!antes || !despues) return [];
  const cambios = [];
  if (dinero(antes.monto) !== dinero(despues.monto)) cambios.push(`Monto: S/ ${dinero(antes.monto)} → S/ ${dinero(despues.monto)}`);
  if (String(antes.numero_comprobante || '') !== String(despues.numero_comprobante || '')) {
    cambios.push(`Número: ${antes.numero_comprobante || '—'} → ${despues.numero_comprobante || '—'}`);
  }
  if (String(antes.fecha_comprobante || '') !== String(despues.fecha_comprobante || '')) {
    cambios.push(`Fecha: ${antes.fecha_comprobante || '—'} → ${despues.fecha_comprobante || '—'}`);
  }
  if (String(antes.tipo_comprobante || '') !== String(despues.tipo_comprobante || '')) {
    cambios.push(`Tipo: ${antes.tipo_comprobante || '—'} → ${despues.tipo_comprobante || '—'}`);
  }
  if (String(antes.tipo_viatico || '') !== String(despues.tipo_viatico || '')) {
    cambios.push(`Viático: ${antes.tipo_viatico || '—'} → ${despues.tipo_viatico || '—'}`);
  }
  if (!!antes.consumo_distinto !== !!despues.consumo_distinto || String(antes.fecha_consumo || '') !== String(despues.fecha_consumo || '')) {
    cambios.push(`Fecha de consumo: ${despues.consumo_distinto ? despues.fecha_consumo || '—' : 'igual al comprobante'}`);
  }
  if (JSON.stringify(antes.dias || []) !== JSON.stringify(despues.dias || [])) {
    cambios.push(despues.dias && despues.dias.length ? `Día de cada noche: ${despues.dias.length} día(s) indicados` : 'Día de cada noche: sin reparto');
  }
  return cambios;
};

// Lista para el control: observaciones con su formato, comprobante antes/después y quién respondió
const listar = async ({ desde, hasta, ambitoIds, estado = 'todas' }) => {
  await sincronizarAbiertas();
  const filtroAmbito = ambitoIds
    ? 'AND EXISTS (SELECT 1 FROM meta_ambitos ma WHERE ma.meta_id = COALESCE(cc.meta_id, fe.meta_id, c.meta_id) AND ma.ambito_id IN (?))'
    : '';
  const params = [];
  if (ambitoIds) params.push(ambitoIds);

  let filtroEstado = '';
  if (estado === 'pendientes') filtroEstado = 'AND o.fecha_respuesta IS NULL';
  else if (estado === 'respondidas') filtroEstado = 'AND o.fecha_respuesta IS NOT NULL';

  // Las pendientes se muestran siempre (sin fecha); las respondidas, según la fecha de respuesta
  params.push(desde, hasta);
  const [filas] = await pool.query(
    `SELECT o.id, o.rendicion_id, o.tipo, o.motivo, o.antes, o.despues,
            o.fecha_observacion, o.fecha_respuesta,
            uo.nombre AS observado_por_nombre, ur.nombre AS respondido_por_nombre,
            fe.id AS formato_id, fe.numero_documento, fe.lugar, fe.fecha_salida, fe.fecha_retorno,
            u.nombre AS comisionado,
            r.estado_rendicion AS estado_actual, r.numero_comprobante AS numero_actual
       FROM rendicion_observaciones o
       JOIN rendiciones r ON r.id = o.rendicion_id
       JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
       JOIN users u ON u.id = fe.usuario_id
       LEFT JOIN users uo ON uo.id = o.observado_por
       LEFT JOIN users ur ON ur.id = o.respondido_por
       LEFT JOIN comisiones c ON c.id = fe.comision_id
       LEFT JOIN certificaciones_credito cc ON cc.id = fe.certificacion_id
      WHERE 1=1 ${filtroAmbito} ${filtroEstado}
        AND (o.fecha_respuesta IS NULL OR DATE(o.fecha_respuesta) BETWEEN ? AND ?)
      ORDER BY (o.fecha_respuesta IS NULL) DESC, COALESCE(o.fecha_respuesta, o.fecha_observacion) DESC, o.id DESC`,
    params
  );

  const filasSalida = filas.map((f) => {
    const antes = leerJson(f.antes);
    const despues = leerJson(f.despues);
    return {
      id: f.id,
      rendicion_id: f.rendicion_id,
      tipo: f.tipo,
      motivo: f.motivo || '',
      formato_id: f.formato_id,
      numero_documento: f.numero_documento,
      lugar: f.lugar || '',
      fecha_salida: f.fecha_salida,
      fecha_retorno: f.fecha_retorno,
      comisionado: f.comisionado,
      observado_por: f.observado_por_nombre || null,
      fecha_observacion: f.fecha_observacion,
      fecha_respuesta: f.fecha_respuesta,
      respondido_por: f.respondido_por_nombre || null,
      estado: f.fecha_respuesta ? 'RESPONDIDA' : 'PENDIENTE',
      antes,
      despues,
      cambios: despues ? diferencias(antes, despues) : [],
      estado_actual: f.estado_actual,
      numero_actual: f.numero_actual,
    };
  });

  return {
    total: filasSalida.length,
    pendientes: filasSalida.filter((f) => f.estado === 'PENDIENTE').length,
    respondidas: filasSalida.filter((f) => f.estado === 'RESPONDIDA').length,
    filas: filasSalida,
  };
};

module.exports = { abrirSiCorresponde, cerrarSiResuelta, sincronizarAbiertas, listar, fotoRendicion };
