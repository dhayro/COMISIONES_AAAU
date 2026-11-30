const Rendicion = require('../models/Rendicion');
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

const actualizarComprobante = (id, datos, formatoId) =>
  enTransaccion(async (conn) => {
    await verificarComprobanteUnico(conn, datos, id, new Set());
    await Rendicion.actualizar(id, { ...datos, estado_rendicion: 'PENDIENTE', validacion_mensaje: null, validacion_fecha: null }, conn);
    await FormatoEmision.marcarRindiendo(formatoId, conn);
  });

const eliminarComprobante = (id, formatoId) =>
  enTransaccion(async (conn) => {
    await Rendicion.eliminar(id, conn);
    if (formatoId) {
      await FormatoEmision.marcarRindiendo(formatoId, conn);
    }
  });

const comprobanteDesde = (formatoId, comprobante) => ({
  formato_emision_id: formatoId,
  formato_emisiones_detalles_id: comprobante.formato_emision_detalle_id,
  tipo_comprobante_id: comprobante.tipo_comprobante_id || null,
  proveedor_id: comprobante.proveedor_id || null,
  numero_comprobante: comprobante.numero_comprobante || null,
  fecha_comprobante: comprobante.fecha_comprobante || null,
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

const crearRendicion = async (body) => {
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
          await Rendicion.actualizar(comprobante.id, {
            tipo_comprobante_id: comprobante.tipo_comprobante_id || null,
            proveedor_id: comprobante.proveedor_id || null,
            numero_comprobante: comprobante.numero_comprobante || null,
            fecha_comprobante: comprobante.fecha_comprobante || null,
            monto: parseFloat(comprobante.monto) || 0,
            tipo_viatitico: comprobante.tipo_viatico || null,
            observacion_rechazo: comprobante.observaciones || null,
            orden: comprobante.orden || null,
          }, conn);
          comprobantesGuardados.push(comprobante);
          totalMonto += parseFloat(comprobante.monto) || 0;
        }
      }

      if (Array.isArray(comprobantes_nuevos) && comprobantes_nuevos.length > 0) {
        for (const comprobante of comprobantes_nuevos) {
          await verificarComprobanteUnico(conn, comprobante, null, enLote);
          const guardado = await Rendicion.crear(comprobanteDesde(formato_emision_id, comprobante), conn);
          comprobantesGuardados.push(guardado);
          totalMonto += parseFloat(comprobante.monto) || 0;
        }
      }

      await FormatoEmision.actualizar(formato_emision_id, { estado_emision: estadoRendicion, fecha_rendicion: fechaFinal }, conn);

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
        const guardado = await Rendicion.crear(comprobanteDesde(formato_emision_id, comprobante), conn);
        comprobantesGuardados.push(guardado);
        totalMonto += parseFloat(comprobante.monto) || 0;
      }

      await FormatoEmision.actualizar(formato_emision_id, { estado_emision: estadoRendicion, fecha_rendicion: fechaFinal }, conn);

      if (Array.isArray(rutas) && rutas.length > 0) {
        await guardarRutas(formato_emision_id, rutas, conn);
      }
    }

    return { modo, formato_emision_id, comprobantesGuardados, totalMonto };
  });
};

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

module.exports = { actualizarComprobante, eliminarComprobante, crearRendicion, verificarComprobanteDuplicado };
