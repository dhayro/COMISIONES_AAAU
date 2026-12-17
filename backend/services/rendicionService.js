const Rendicion = require('../models/Rendicion');
const RendicionDia = require('../models/RendicionDia');
const observaciones = require('./observacionesService');
const FormatoEmision = require('../models/FormatoEmision');
const Ruta = require('../models/Ruta');
const { enTransaccion } = require('../shared/transaccion');

// Regla: cualquier cambio en una rendición deja el formato en RINDIENDO y borra su fecha de rendición.
// Solo el envío final (finalizar) lo marca como RENDIDO.

const errorConEstado = (status, mensaje) => Object.assign(new Error(mensaje), { status });

const fechaLimaActual = () => {
  const ahora = new Date();
  const diferencia = (ahora.getTimezoneOffset() - 300) * 60 * 1000;
  const fechaLima = new Date(ahora.getTime() + diferencia);
  const dos = (n) => String(n).padStart(2, '0');
  return `${fechaLima.getFullYear()}-${dos(fechaLima.getMonth() + 1)}-${dos(fechaLima.getDate())} ${dos(fechaLima.getHours())}:${dos(fechaLima.getMinutes())}:${dos(fechaLima.getSeconds())}`;
};

// Un comprobante es único por PROVEEDOR + TIPO DE COMPROBANTE + NÚMERO.
const normalizarNumero = (n) => String(n || '').trim().toUpperCase();

// Rechaza el comprobante si esa combinación ya está en otra rendición
// o si se repite dentro de la misma carga. excluirId = id de la fila que se está editando.
const verificarComprobanteUnico = async (conn, comprobante, excluirId, enLote) => {
  const proveedor = comprobante.proveedor_id;
  const tipo = comprobante.tipo_comprobante_id;
  const numero = normalizarNumero(comprobante.numero_comprobante);
  if (!proveedor || !tipo || !numero) return;

  const clave = `${proveedor}|${tipo}|${numero}`;
  if (enLote.has(clave)) {
    throw errorConEstado(409, `El comprobante N° ${numero} se repite en esta misma rendición para el mismo proveedor y tipo`);
  }
  enLote.add(clave);

  const [filas] = await conn.query(
    `SELECT r.id, fe.numero_documento, u.nombre AS usuario
       FROM rendiciones r
       LEFT JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
       LEFT JOIN users u ON u.id = fe.usuario_id
      WHERE r.proveedor_id = ?
        AND r.tipo_comprobante_id = ?
        AND UPPER(TRIM(r.numero_comprobante)) = ?
        AND (? IS NULL OR r.id <> ?)
      LIMIT 1`,
    [proveedor, tipo, numero, excluirId || null, excluirId || null]
  );
  if (filas.length > 0) {
    const f = filas[0];
    throw errorConEstado(
      409,
      `El comprobante N° ${numero} de este proveedor y tipo ya fue registrado en la rendición del formato ${f.numero_documento || f.id} (usuario: ${f.usuario || 'N/D'})`
    );
  }
};

// Tope diario de viáticos: la partida 23.2.1.2.2 suma alimentación + hospedaje + movilidad local por comisionado y
// día, y ese total no puede pasar de S/ 320. El día que cuenta es la fecha de consumo si el comprobante la declara
// distinta (consumo_distinto); si no, la fecha del comprobante. Pasajes no entran en el tope.
const TOPE_VIATICO_DIARIO = 320;
const PARTIDA_VIATICO = '23. 2 1. 2 2';
const TIPOS_TOPE_VIATICO = ['ALIMENTACIÓN', 'HOSPEDAJE', 'MOVILIDAD_LOCAL'];

const fechaDeConsumo = (c) => {
  const f = c.consumo_distinto ? c.fecha_consumo : c.fecha_comprobante;
  return f ? String(f).slice(0, 10) : null;
};

const verificarTopeViatico = async (conn, { detalleId, usuarioId, comprobante, excluirId }) => {
  if (!detalleId) return;
  const [[detalle]] = await conn.query(
    `SELECT cl.partida FROM formato_emisiones_detalles fed
       JOIN clasificadores cl ON cl.id = fed.clasificador_id
      WHERE fed.id = ?`,
    [detalleId]
  );
  if (!detalle || detalle.partida !== PARTIDA_VIATICO) return;

  const tipo = comprobante.tipo_viatico || comprobante.tipo_viatitico;
  if (!TIPOS_TOPE_VIATICO.includes(tipo)) {
    throw errorConEstado(400, 'En viáticos elija el tipo: ALIMENTACIÓN, HOSPEDAJE o MOVILIDAD_LOCAL');
  }
  if (comprobante.consumo_distinto && !comprobante.fecha_consumo) {
    throw errorConEstado(400, 'Indique la fecha de consumo que dice el comprobante');
  }

  // Partes del monto por día: el reparto si existe; si no, todo el monto en la fecha del comprobante
  const monto = Number(comprobante.monto) || 0;
  let partes;
  if (Array.isArray(comprobante.reparto) && comprobante.reparto.length > 0) {
    partes = comprobante.reparto.map((d) => ({ dia: String(d.dia).slice(0, 10), monto: Number(d.monto) || 0 }));
  } else {
    const fecha = fechaDeConsumo(comprobante);
    if (!fecha) throw errorConEstado(400, 'Falta la fecha del comprobante');
    partes = [{ dia: fecha, monto }];
  }

  for (const parte of partes) {
    const [[{ total }]] = await conn.query(
      `SELECT COALESCE(SUM(x.monto), 0) AS total
         FROM (
           SELECT r.id AS rid, r.monto AS monto,
                  DATE(CASE WHEN r.consumo_distinto = 1 THEN r.fecha_consumo ELSE r.fecha_comprobante END) AS dia,
                  fe.usuario_id, r.tipo_viatitico, r.estado_rendicion, cl.partida
             FROM rendiciones r
             JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
             JOIN formato_emisiones_detalles fed ON fed.id = r.formato_emisiones_detalles_id
             JOIN clasificadores cl ON cl.id = fed.clasificador_id
            WHERE NOT EXISTS (SELECT 1 FROM rendicion_dias rd WHERE rd.rendicion_id = r.id)
           UNION ALL
           SELECT r.id, rd.monto, rd.dia, fe.usuario_id, r.tipo_viatitico, r.estado_rendicion, cl.partida
             FROM rendicion_dias rd
             JOIN rendiciones r ON r.id = rd.rendicion_id
             JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
             JOIN formato_emisiones_detalles fed ON fed.id = r.formato_emisiones_detalles_id
             JOIN clasificadores cl ON cl.id = fed.clasificador_id
         ) x
        WHERE x.usuario_id = ?
          AND x.partida = ?
          AND x.tipo_viatitico IN (?)
          AND x.estado_rendicion <> 'RECHAZADO'
          AND x.dia = ?
          AND (? IS NULL OR x.rid <> ?)`,
      [usuarioId, PARTIDA_VIATICO, TIPOS_TOPE_VIATICO, parte.dia, excluirId || null, excluirId || null]
    );
    const acumulado = Number(total) + parte.monto;
    if (acumulado > TOPE_VIATICO_DIARIO + 0.001) {
      const disponible = Math.max(0, TOPE_VIATICO_DIARIO - Number(total));
      throw errorConEstado(
        409,
        `Tope diario de viáticos S/ ${TOPE_VIATICO_DIARIO.toFixed(2)}: el día ${parte.dia} ya suma S/ ${Number(total).toFixed(2)} ` +
          `(alimentación, hospedaje y movilidad local). Disponible: S/ ${disponible.toFixed(2)}. ` +
          'Si el comprobante dice que el consumo fue otro día, márquelo como consumo distinto y ponga esa fecha. ' +
          'Si es hospedaje de varias noches, indique el reparto por día.'
      );
    }
  }
};

// Reparto enviado con el comprobante: undefined = sin cambio; null o [] = quitar; lista = validar y reemplazar
const repartoDe = (reparto, monto) => {
  if (reparto === undefined) return undefined;
  if (reparto === null || reparto.length === 0) return [];
  return RendicionDia.validarReparto(monto, reparto);
};

// Si el monto cambia y no llega un reparto nuevo, el reparto anterior ya no cuadra: se pide de nuevo
const verificarMontoConReparto = async (conn, id, montoNuevo, repartoNuevo) => {
  if (repartoNuevo !== undefined) return;
  const [[fila]] = await conn.query(
    `SELECT r.monto, (SELECT COUNT(*) FROM rendicion_dias rd WHERE rd.rendicion_id = r.id) AS partes
       FROM rendiciones r WHERE r.id = ?`,
    [id]
  );
  if (fila && Number(fila.partes) > 0 && Math.abs(Number(fila.monto) - Number(montoNuevo)) > 0.005) {
    throw errorConEstado(400, 'Cambió el monto de un comprobante con reparto por día: indique de nuevo el reparto');
  }
};

// Guarda el reparto de una rendición. Si no llega reparto (undefined), no toca nada.
const guardarReparto = async (conn, rendicionId, reparto, montoTotal) => {
  if (reparto === undefined) return;
  const dias = reparto === null || reparto.length === 0 ? [] : RendicionDia.validarReparto(montoTotal, reparto);
  await RendicionDia.guardar(conn, rendicionId, dias);
  if (dias.length > 0) {
    await conn.query('UPDATE rendiciones SET reparto_solicitado = 0 WHERE id = ?', [rendicionId]);
  }
};

// Datos del comprobante tal como están en la base (para saber si la edición cambió algo que afecta su validación)
const snapshotRendicion = async (conn, id) => {
  const [[fila]] = await conn.query(
    `SELECT estado_rendicion, monto, numero_comprobante, DATE_FORMAT(fecha_comprobante, '%Y-%m-%d') AS fecha_comprobante,
            tipo_comprobante_id, proveedor_id, tipo_viatitico, consumo_distinto, DATE_FORMAT(fecha_consumo, '%Y-%m-%d') AS fecha_consumo
       FROM rendiciones WHERE id = ?`,
    [id]
  );
  return fila || {};
};

// ¿La edición cambia monto, número, fecha, tipo, proveedor o el día de consumo? El reparto por día no cuenta.
const cambioSustancial = (actual, nuevo) => {
  const dia = (c) => (c.consumo_distinto === true || c.consumo_distinto === 1 || c.consumo_distinto === '1') ? String(c.fecha_consumo || '').slice(0, 10) : '';
  const consumo = (c) => ((c.consumo_distinto === true || c.consumo_distinto === 1 || c.consumo_distinto === '1') ? '1' : '0');
  const comparaciones = [
    () => Number(actual.monto || 0).toFixed(2) !== Number(nuevo.monto || 0).toFixed(2),
    () => String(actual.numero_comprobante || '').trim().toUpperCase() !== String(nuevo.numero_comprobante || '').trim().toUpperCase(),
    () => String(actual.fecha_comprobante || '').slice(0, 10) !== String(nuevo.fecha_comprobante || '').slice(0, 10),
    () => String(actual.tipo_comprobante_id || '') !== String(nuevo.tipo_comprobante_id || ''),
    () => String(actual.proveedor_id || '') !== String(nuevo.proveedor_id || ''),
    () => String(actual.tipo_viatitico || '') !== String(nuevo.tipo_viatitico || ''),
    () => consumo(actual) !== consumo(nuevo),
    () => dia(actual) !== dia(nuevo),
  ];
  return comparaciones.some((f) => f());
};

// Estado del comprobante tras editarlo: una corrección (observado o pendiente) vuelve a PENDIENTE;
// un validado solo se revalida si cambió algo sustancial.
const estadoTrasEditar = (actual, sustancial) => {
  if (['VALIDADO', 'MANUAL'].includes(actual.estado_rendicion) && !sustancial) return {};
  return { estado_rendicion: 'PENDIENTE', validacion_mensaje: null, validacion_fecha: null };
};

// Un formato ya RENDIDO o DEVUELTO conserva su estado y su fecha de rendición al editar comprobantes
const formatoCerrado = (formato) => ['RENDIDO', 'DEVUELTO'].includes(formato?.estado_emision);

const estadoFormatoTrasEditar = async (formatoId, conn) => {
  const [[f]] = await conn.query('SELECT estado_emision FROM formato_emisiones WHERE id = ?', [formatoId]);
  if (formatoCerrado(f)) return;
  await FormatoEmision.marcarRindiendo(formatoId, conn);
};

const actualizarComprobante = (id, datos, formatoId, usuarioId) =>
  enTransaccion(async (conn) => {
    await verificarComprobanteUnico(conn, datos, id, new Set());
    const [[actual]] = await conn.query('SELECT formato_emisiones_detalles_id FROM rendiciones WHERE id = ?', [id]);
    const formato = formatoId ? await FormatoEmision.obtenerPorId(formatoId) : null;
    const repartoNuevo = repartoDe(datos.reparto, datos.monto);
    await verificarMontoConReparto(conn, id, datos.monto, repartoNuevo);
    const repartoVigente = repartoNuevo !== undefined ? repartoNuevo : await RendicionDia.listarPorRendicion(id, conn);
    await verificarTopeViatico(conn, {
      detalleId: actual?.formato_emisiones_detalles_id,
      usuarioId: formato?.usuario_id,
      comprobante: { ...datos, reparto: repartoVigente },
      excluirId: id,
    });
    await observaciones.abrirSiCorresponde(conn, id);
    const actualRend = await snapshotRendicion(conn, id);
    const estadoNuevo = estadoTrasEditar(actualRend, cambioSustancial(actualRend, { ...datos, tipo_viatitico: datos.tipo_viatitico ?? datos.tipo_viatitico }));
    const { reparto, ...resto } = datos;
    const cambios = { ...resto };
    if ('consumo_distinto' in datos || 'fecha_consumo' in datos) {
      cambios.consumo_distinto = datos.consumo_distinto ? 1 : 0;
      cambios.fecha_consumo = datos.consumo_distinto ? (datos.fecha_consumo || null) : null;
    }
    await Rendicion.actualizar(id, { ...cambios, ...estadoNuevo }, conn);
    await guardarReparto(conn, id, repartoNuevo, datos.monto);
    await observaciones.cerrarSiResuelta(conn, id, { respondidoPor: usuarioId });
    await estadoFormatoTrasEditar(formatoId, conn);
  });

const eliminarComprobante = (id, formatoId) =>
  enTransaccion(async (conn) => {
    await Rendicion.eliminar(id, conn);
    if (formatoId) {
      await estadoFormatoTrasEditar(formatoId, conn);
    }
  });

const comprobanteDesde = (formatoId, comprobante) => ({
  formato_emision_id: formatoId,
  formato_emisiones_detalles_id: comprobante.formato_emision_detalle_id,
  tipo_comprobante_id: comprobante.tipo_comprobante_id || null,
  proveedor_id: comprobante.proveedor_id || null,
  numero_comprobante: comprobante.numero_comprobante || null,
  fecha_comprobante: comprobante.fecha_comprobante || null,
  fecha_consumo: comprobante.consumo_distinto ? (comprobante.fecha_consumo || null) : null,
  consumo_distinto: comprobante.consumo_distinto ? 1 : 0,
  monto: parseFloat(comprobante.monto) || 0,
  tipo_viatitico: comprobante.tipo_viatico || null,
  estado_rendicion: 'PENDIENTE',
  orden: comprobante.orden || Date.now(),
});

const guardarRutas = async (formatoId, rutas, conn) => {
  for (const ruta of rutas) {
    await Ruta.crear({
      formato_emision_id: formatoId,
      origen: ruta.origen,
      fecha_salida: ruta.fecha_salida,
      destino: ruta.destino,
      fecha_llegada: ruta.fecha_llegada,
    }, conn);
  }
};

const crearRendicion = async (body, usuarioId) => {
  const {
    formato_emision_id, comprobantes, comprobantes_nuevos, comprobantes_actualizar,
    comprobantes_eliminar, modo, finalizar, fecha_rendicion, rutas,
  } = body;

  if (!formato_emision_id) throw errorConEstado(400, 'formato_emision_id es requerido');
  const formato = await FormatoEmision.obtenerPorId(formato_emision_id);
  if (!formato) throw errorConEstado(404, 'Formato no encontrado');
  const requiereSiaf = formato.tipo_emision !== 'REEMBOLSO';
  if (requiereSiaf && !String(formato.numero_siaf || '').trim()) {
    throw errorConEstado(400, 'Falta registrar el SIAF del formato antes de rendir');
  }

  const estadoRendicion = finalizar ? 'RENDIDO' : 'RINDIENDO';
  const cerrado = formatoCerrado(formato);
  const fechaFinal = finalizar ? (fecha_rendicion || fechaLimaActual()) : null;

  return enTransaccion(async (conn) => {
    const comprobantesGuardados = [];
    let totalMonto = 0;
    const enLote = new Set(); // números de proveedor ya usados en esta misma carga

    if (modo === 'actualizar') {
      if (Array.isArray(comprobantes_eliminar) && comprobantes_eliminar.length > 0) {
        for (const idRendicion of comprobantes_eliminar) {
          await Rendicion.eliminar(idRendicion, conn);
        }
      }

      if (Array.isArray(comprobantes_actualizar) && comprobantes_actualizar.length > 0) {
        for (const comprobante of comprobantes_actualizar) {
          await verificarComprobanteUnico(conn, comprobante, comprobante.id, enLote);
          const [[actual]] = await conn.query('SELECT formato_emisiones_detalles_id FROM rendiciones WHERE id = ?', [comprobante.id]);
          const repartoNuevo = repartoDe(comprobante.reparto, comprobante.monto);
          await verificarMontoConReparto(conn, comprobante.id, comprobante.monto, repartoNuevo);
          const repartoVigente = repartoNuevo !== undefined ? repartoNuevo : await RendicionDia.listarPorRendicion(comprobante.id, conn);
          await verificarTopeViatico(conn, {
            detalleId: actual?.formato_emisiones_detalles_id,
            usuarioId: formato.usuario_id,
            comprobante: { ...comprobante, reparto: repartoVigente },
            excluirId: comprobante.id,
          });
          await observaciones.abrirSiCorresponde(conn, comprobante.id);
          const actualRend = await snapshotRendicion(conn, comprobante.id);
          const estadoNuevo = estadoTrasEditar(actualRend, cambioSustancial(actualRend, { ...comprobante, tipo_viatitico: comprobante.tipo_viatico }));
          await Rendicion.actualizar(comprobante.id, {
            ...estadoNuevo,
            tipo_comprobante_id: comprobante.tipo_comprobante_id || null,
            proveedor_id: comprobante.proveedor_id || null,
            numero_comprobante: comprobante.numero_comprobante || null,
            fecha_comprobante: comprobante.fecha_comprobante || null,
            fecha_consumo: comprobante.consumo_distinto ? (comprobante.fecha_consumo || null) : null,
            consumo_distinto: comprobante.consumo_distinto ? 1 : 0,
            monto: parseFloat(comprobante.monto) || 0,
            tipo_viatitico: comprobante.tipo_viatico || null,
            observacion_rechazo: comprobante.observaciones || null,
            orden: comprobante.orden || null,
          }, conn);
          await guardarReparto(conn, comprobante.id, repartoNuevo, comprobante.monto);
          await observaciones.cerrarSiResuelta(conn, comprobante.id, { respondidoPor: usuarioId });
          comprobantesGuardados.push(comprobante);
          totalMonto += parseFloat(comprobante.monto) || 0;
        }
      }

      if (Array.isArray(comprobantes_nuevos) && comprobantes_nuevos.length > 0) {
        for (const comprobante of comprobantes_nuevos) {
          await verificarComprobanteUnico(conn, comprobante, null, enLote);
          await verificarTopeViatico(conn, {
            detalleId: comprobante.formato_emision_detalle_id,
            usuarioId: formato.usuario_id,
            comprobante,
            excluirId: null,
          });
          const guardado = await Rendicion.crear(comprobanteDesde(formato_emision_id, comprobante), conn);
          await guardarReparto(conn, guardado.id, repartoDe(comprobante.reparto, comprobante.monto), comprobante.monto);
          comprobantesGuardados.push(guardado);
          totalMonto += parseFloat(comprobante.monto) || 0;
        }
      }

      if (!cerrado) await FormatoEmision.actualizar(formato_emision_id, { estado_emision: estadoRendicion, fecha_rendicion: fechaFinal }, conn);

      if (Array.isArray(rutas) && rutas.length > 0) {
        await Ruta.eliminarPorFormato(formato_emision_id, conn);
        await guardarRutas(formato_emision_id, rutas, conn);
      }
    } else {
      if (formato.estado_emision !== 'ENVIADO' && formato.estado_emision !== 'PAGADO') {
        throw errorConEstado(400, 'Solo se pueden rendir formatos en estado ENVIADO o PAGADO');
      }

      const comprobantesACrear = comprobantes || comprobantes_nuevos || [];
      if (!Array.isArray(comprobantesACrear) || comprobantesACrear.length === 0) {
        throw errorConEstado(400, 'Se requiere al menos un comprobante');
      }

      for (const comprobante of comprobantesACrear) {
        await verificarComprobanteUnico(conn, comprobante, null, enLote);
        await verificarTopeViatico(conn, {
          detalleId: comprobante.formato_emision_detalle_id,
          usuarioId: formato.usuario_id,
          comprobante,
          excluirId: null,
        });
        const guardado = await Rendicion.crear(comprobanteDesde(formato_emision_id, comprobante), conn);
        await guardarReparto(conn, guardado.id, repartoDe(comprobante.reparto, comprobante.monto), comprobante.monto);
        comprobantesGuardados.push(guardado);
        totalMonto += parseFloat(comprobante.monto) || 0;
      }

      if (!cerrado) await FormatoEmision.actualizar(formato_emision_id, { estado_emision: estadoRendicion, fecha_rendicion: fechaFinal }, conn);

      if (Array.isArray(rutas) && rutas.length > 0) {
        await guardarRutas(formato_emision_id, rutas, conn);
      }
    }

    return { modo, formato_emision_id, comprobantesGuardados, totalMonto };
  });
};

// El control define de qué día es cada parte de un comprobante (o quita el reparto con lista vacía).
const definirRepartoControl = (id, reparto) =>
  enTransaccion(async (conn) => {
    await observaciones.abrirSiCorresponde(conn, id);
    const [[r]] = await conn.query(
      `SELECT r.id, r.monto, r.tipo_viatitico AS tipo_viatico, r.consumo_distinto,
              DATE_FORMAT(r.fecha_consumo, '%Y-%m-%d') AS fecha_consumo,
              DATE_FORMAT(r.fecha_comprobante, '%Y-%m-%d') AS fecha_comprobante,
              r.formato_emisiones_detalles_id, fe.usuario_id
         FROM rendiciones r
         JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
        WHERE r.id = ?`,
      [id]
    );
    if (!r) throw errorConEstado(404, 'Comprobante no encontrado');
    const dias = Array.isArray(reparto) && reparto.length > 0 ? RendicionDia.validarReparto(r.monto, reparto) : [];
    await verificarTopeViatico(conn, {
      detalleId: r.formato_emisiones_detalles_id,
      usuarioId: r.usuario_id,
      comprobante: { ...r, monto: r.monto, reparto: dias },
      excluirId: id,
    });
    await RendicionDia.guardar(conn, id, dias);
    await conn.query('UPDATE rendiciones SET reparto_solicitado = 0 WHERE id = ?', [id]);
    await observaciones.cerrarSiResuelta(conn, id, { respondidoPor: null });
    return { id, dias };
  });

// Consulta sin guardar: ¿ya existe proveedor + tipo + número en otra rendición?
const verificarComprobanteDuplicado = async ({ proveedor_id, tipo_comprobante_id, numero_comprobante, excluir_id }) => {
  const { pool } = require('../config/database');
  const numero = normalizarNumero(numero_comprobante);
  if (!proveedor_id || !tipo_comprobante_id || !numero) return { duplicado: false };
  const [filas] = await pool.query(
    `SELECT r.id, fe.numero_documento, u.nombre AS usuario
       FROM rendiciones r
       LEFT JOIN formato_emisiones fe ON fe.id = r.formato_emision_id
       LEFT JOIN users u ON u.id = fe.usuario_id
      WHERE r.proveedor_id = ? AND r.tipo_comprobante_id = ?
        AND UPPER(TRIM(r.numero_comprobante)) = ?
        AND (? IS NULL OR r.id <> ?)
      LIMIT 1`,
    [proveedor_id, tipo_comprobante_id, numero, excluir_id || null, excluir_id || null]
  );
  if (filas.length === 0) return { duplicado: false };
  const f = filas[0];
  return {
    duplicado: true,
    mensaje: `El comprobante N° ${numero} de este proveedor y tipo ya fue registrado en la rendición del formato ${f.numero_documento || f.id} (usuario: ${f.usuario || 'N/D'})`,
  };
};

module.exports = { actualizarComprobante, eliminarComprobante, crearRendicion, verificarComprobanteDuplicado, verificarTopeViatico, definirRepartoControl };
