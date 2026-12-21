const logger = require('../shared/logger');
const { pool } = require('../config/database');
const { recalcularDetalles, detallesDeFormato } = require('../shared/presupuesto');
const { enTransaccion } = require('../shared/transaccion');

// 🆕 Función auxiliar para convertir fechas a hora de Lima (UTC-5)
const convertirAHoraLima = (fecha) => {
  if (!fecha) return fecha;
  try {
    // Si es un objeto Date, convertir a string ISO
    if (fecha instanceof Date) {
      fecha = fecha.toISOString();
    }

    // Parsear fecha ISO: "2026-05-20T01:47:00.000Z"
    if (typeof fecha === 'string' && fecha.includes('T')) {
      const fechaUTC = new Date(fecha);
      const milisegundos5Horas = 5 * 60 * 60 * 1000;
      const fechaLima = new Date(fechaUTC.getTime() - milisegundos5Horas);

      // Formatear como: "2026-05-19 20:47:00"
      const año = fechaLima.getUTCFullYear();
      const mes = String(fechaLima.getUTCMonth() + 1).padStart(2, '0');
      const día = String(fechaLima.getUTCDate()).padStart(2, '0');
      const horas = String(fechaLima.getUTCHours()).padStart(2, '0');
      const minutos = String(fechaLima.getUTCMinutes()).padStart(2, '0');
      const segundos = String(fechaLima.getUTCSeconds()).padStart(2, '0');

      return `${año}-${mes}-${día} ${horas}:${minutos}:${segundos}`;
    }
    return fecha;
  } catch (error) {
    logger.warn('⚠️ Error al convertir fecha a Lima:', error);
    return fecha;
  }
};

class FormatoEmision {
  // Crear formato de emisión
  static async crear(data, conn = pool) {
    const {
      comision_id,
      usuario_id,
      ambito_id,  // ámbito en que se emite el formato (migración 036)
      costo_viaje_id,
      meta_id,  // 🆕 META
      certificacion_id,  // 🆕 CERTIFICACIÓN
      fuente_financiamiento_id,  // 🆕 FUENTE DE FINANCIAMIENTO
      numero_documento,
      fecha_emision,
      lugar,
      ruta,
      modalidad_viaje,
      fecha_salida,
      fecha_retorno,
      num_dias,
      numero_siaf,
      numero_cut, // 🆕 NÚMERO CUT
      codigo_cp,
      tipo_emision,
      costo_xdia,
      monto_total,
      actividad_realizar,  // 🆕 ACTIVIDAD A REALIZAR
      observacion,
      creado_por
    } = data;

    try {
      const [result] = await conn.query(
        `INSERT INTO formato_emisiones (
          comision_id, usuario_id, ambito_id, costo_viaje_id, meta_id, certificacion_id, fuente_financiamiento_id, numero_documento, 
          fecha_emision, lugar, ruta, modalidad_viaje, 
          fecha_salida, fecha_retorno, num_dias, 
          numero_siaf, numero_cut, codigo_cp, tipo_emision, 
          costo_xdia, monto_total, actividad_realizar, observacion, creado_por, estado_emision
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BORRADOR')`,
        [
          comision_id, usuario_id, ambito_id || null, costo_viaje_id || null, meta_id || null, certificacion_id || null, fuente_financiamiento_id || null, numero_documento,
          fecha_emision, lugar, ruta, modalidad_viaje,
          fecha_salida, fecha_retorno, num_dias,
          numero_siaf || null, numero_cut || null, codigo_cp || null, tipo_emision || 'REEMBOLSO',
          costo_xdia, monto_total || 0, actividad_realizar || null, observacion || null, creado_por
        ]
      );
      return result.insertId;
    } catch (error) {
      throw new Error(`Error al crear formato de emisión: ${error.message}`);
    }
  }

  // Obtener formato por ID
  static async marcarRindiendo(id, conn) {
    return this.actualizar(id, { estado_emision: 'RINDIENDO', fecha_rendicion: null }, conn);
  }

  static async obtenerPorId(id) {
    try {
      const [formatos] = await pool.query(
        `SELECT fe.*, 
                u.nombre as usuario_nombre, 
                u.cuenta_bn,
                c.lugar as comision_lugar,
                cv.nombre as costo_viaje_nombre
         FROM formato_emisiones fe
         LEFT JOIN users u ON fe.usuario_id = u.id
         LEFT JOIN comisiones c ON fe.comision_id = c.id
         LEFT JOIN costos_viaje cv ON fe.costo_viaje_id = cv.id
         WHERE fe.id = ?`,
        [id]
      );

      if (formatos.length === 0) {
        return null;
      }

      const formato = formatos[0];

      // 🆕 Convertir todas las fechas a hora de Lima
      formato.fecha_emision = convertirAHoraLima(formato.fecha_emision);
      formato.fecha_salida = convertirAHoraLima(formato.fecha_salida);
      formato.fecha_retorno = convertirAHoraLima(formato.fecha_retorno);
      formato.fecha_rendicion = convertirAHoraLima(formato.fecha_rendicion);

      // Obtener detalles del formato
      const [detalles] = await pool.query(
        `SELECT fed.id, 
                fed.formato_emision_id, 
                fed.clasificador_id, 
                fed.monto,
                fed.detalles_certificacion_credito_id,
                cl.nombre as clasificador_nombre, 
                cl.partida
         FROM formato_emisiones_detalles fed
         JOIN clasificadores cl ON fed.clasificador_id = cl.id
         WHERE fed.formato_emision_id = ?
         ORDER BY fed.clasificador_id`,
        [id]
      );

      formato.detalles = detalles;
      return formato;
    } catch (error) {
      throw new Error(`Error al obtener formato: ${error.message}`);
    }
  }

  // Listar formatos con filtros
  static async listar(filtros = {}, usuarioId = null, rol = null, userAmbitoId = null) {
    try {
      let query = `
        SELECT fe.*,
               u.nombre as usuario_nombre,
               u.ambito_id,
               a.nombre_corto as ambito_nombre,
               c.lugar as comision_lugar,
               cc.nota as certificacion_nota,
               cc.monto_certificado as certificacion_monto,
               (SELECT COUNT(*) FROM rendiciones r WHERE r.formato_emision_id = fe.id) as comprobantes_count,
               (SELECT COUNT(*) FROM rendiciones r LEFT JOIN tipo_comprobante tcv ON tcv.id = r.tipo_comprobante_id WHERE r.formato_emision_id = fe.id AND COALESCE(tcv.nombre, '') NOT IN ('DECLARACION JURADA', 'OTROS DOCUMENTOS')) as comprobantes_validables,
               (SELECT COUNT(*) FROM rendiciones r LEFT JOIN tipo_comprobante tcp ON tcp.id = r.tipo_comprobante_id WHERE r.formato_emision_id = fe.id AND COALESCE(tcp.nombre, '') NOT IN ('DECLARACION JURADA', 'OTROS DOCUMENTOS') AND r.estado_rendicion NOT IN ('VALIDADO', 'MANUAL')) as comprobantes_validables_pendientes,
               COUNT(fed.id) as total_detalles
        FROM formato_emisiones fe
        LEFT JOIN users u ON fe.usuario_id = u.id
        LEFT JOIN ambitos a ON u.ambito_id = a.id
        LEFT JOIN comisiones c ON fe.comision_id = c.id
        LEFT JOIN certificaciones_credito cc ON fe.certificacion_id = cc.id
        LEFT JOIN formato_emisiones_detalles fed ON fe.id = fed.formato_emision_id
        WHERE 1=1
      `;

      // 🆕 Filtrar certificaciones: solo las que NO están TERMINADO, ELIMINADO o ANULADO
      query += ` AND (fe.certificacion_id IS NULL OR cc.estado_uso NOT IN ('TERMINADO', 'ELIMINADO', 'ANULADO'))`;


      const params = [];

      // 🆕 Filtro por rol - ACTUALIZADO CON FILTRO AMBITO
      if (rol === 'usuario' && usuarioId) {
        // USUARIO: Ver solo sus propios formatos
        query += ` AND fe.usuario_id = ?`;
        params.push(usuarioId);
        logger.info(`🔐 FILTRO: USUARIO (id=${usuarioId})`);
      }
      // Admin ve todos los formatos. Los demás solo los del ámbito de trabajo activo, según la meta
      // asignada (la de su CCP, o la del formato/comisión si no hay CCP)
      if (userAmbitoId && rol !== 'admin') {
        query += ` AND EXISTS (SELECT 1 FROM meta_ambitos ma WHERE ma.meta_id = COALESCE(cc.meta_id, fe.meta_id, c.meta_id) AND ma.ambito_id = ?)`;
        params.push(userAmbitoId);
        logger.info(`🔐 FILTRO: ámbito activo (ambito_id=${userAmbitoId})`);
      }

      // Filtro por estado
      if (filtros.estado_emision) {
        query += ` AND fe.estado_emision = ?`;
        params.push(filtros.estado_emision);
      }

      // Filtro por comisión
      if (filtros.comision_id) {
        query += ` AND fe.comision_id = ?`;
        params.push(filtros.comision_id);
      }

      // Filtro por tipo de emisión
      if (filtros.tipo_emision) {
        query += ` AND fe.tipo_emision = ?`;
        params.push(filtros.tipo_emision);
      }

      query += ` GROUP BY fe.id ORDER BY fe.fecha_emision DESC`;

      const [formatos] = await pool.query(query, params);

      // 🆕 Convertir todas las fechas a hora de Lima
      return formatos.map(formato => ({
        ...formato,
        fecha_emision: convertirAHoraLima(formato.fecha_emision),
        fecha_salida: convertirAHoraLima(formato.fecha_salida),
        fecha_retorno: convertirAHoraLima(formato.fecha_retorno),
        fecha_rendicion: convertirAHoraLima(formato.fecha_rendicion)
      }));
    } catch (error) {
      throw new Error(`Error al listar formatos: ${error.message}`);
    }
  }

  // Actualizar formato
  static async actualizar(id, data, conn) {
    const {
      comision_id,
      usuario_id,
      costo_viaje_id,
      meta_id,
      certificacion_id,  // 🆕 CERTIFICACIÓN
      fuente_financiamiento_id,  // 🆕 FUENTE DE FINANCIAMIENTO
      lugar,
      ruta,
      modalidad_viaje,
      fecha_salida,
      fecha_retorno,
      num_dias,
      numero_siaf,
      numero_cut, // 🆕 NÚMERO CUT
      codigo_cp,
      tipo_emision,
      costo_xdia,
      monto_total,
      actividad_realizar,  // 🆕 ACTIVIDAD A REALIZAR
      observacion,
      numero_documento,
      fecha_emision,
      estado_emision,
      fecha_rendicion  // 🆕 FECHA DE RENDICIÓN
    } = data;

    try {
      // 🆕 Construir UPDATE dinámico para campos que pueden ser null
      const campos = [];
      const valores = [];
      
      if (comision_id !== undefined) { campos.push('comision_id = ?'); valores.push(comision_id); }
      if (usuario_id !== undefined) { campos.push('usuario_id = ?'); valores.push(usuario_id); }
      if (costo_viaje_id !== undefined) { campos.push('costo_viaje_id = ?'); valores.push(costo_viaje_id); }
      if (meta_id !== undefined) { campos.push('meta_id = ?'); valores.push(meta_id); }
      if (certificacion_id !== undefined) { campos.push('certificacion_id = ?'); valores.push(certificacion_id); }
      if (fuente_financiamiento_id !== undefined) { campos.push('fuente_financiamiento_id = ?'); valores.push(fuente_financiamiento_id); }  // 🆕
      if (lugar !== undefined) { campos.push('lugar = ?'); valores.push(lugar); }
      if (ruta !== undefined) { campos.push('ruta = ?'); valores.push(ruta); }
      if (modalidad_viaje !== undefined) { campos.push('modalidad_viaje = ?'); valores.push(modalidad_viaje); }
      if (fecha_salida !== undefined) { campos.push('fecha_salida = ?'); valores.push(fecha_salida); }
      if (fecha_retorno !== undefined) { campos.push('fecha_retorno = ?'); valores.push(fecha_retorno); }
      if (num_dias !== undefined) { campos.push('num_dias = ?'); valores.push(num_dias); }
      if (numero_siaf !== undefined) { campos.push('numero_siaf = ?'); valores.push(numero_siaf); }
      if (numero_cut !== undefined) { campos.push('numero_cut = ?'); valores.push(numero_cut); } // 🆕 NÚMERO CUT
      if (codigo_cp !== undefined) { campos.push('codigo_cp = ?'); valores.push(codigo_cp); }
      if (tipo_emision !== undefined) { campos.push('tipo_emision = ?'); valores.push(tipo_emision); }
      if (costo_xdia !== undefined) { campos.push('costo_xdia = ?'); valores.push(costo_xdia); }
      if (monto_total !== undefined) { campos.push('monto_total = ?'); valores.push(monto_total); }
      if (actividad_realizar !== undefined) { campos.push('actividad_realizar = ?'); valores.push(actividad_realizar); }
      if (observacion !== undefined) { campos.push('observacion = ?'); valores.push(observacion); }
      if (numero_documento !== undefined) { campos.push('numero_documento = ?'); valores.push(numero_documento); }
      if (estado_emision !== undefined) { campos.push('estado_emision = ?'); valores.push(estado_emision); }
      if (fecha_rendicion !== undefined) { campos.push('fecha_rendicion = ?'); valores.push(fecha_rendicion); }  // 🆕 FECHA DE RENDICIÓN

      // 🆕 Siempre actualizar el timestamp
      campos.push('actualizado_en = CURRENT_TIMESTAMP');
      
      // 🆕 Agregar ID al final del array de valores
      valores.push(id);
      
      // 🆕 Si no hay campos a actualizar, solo actualizar el timestamp
      if (campos.length === 1) {
        // Solo timestamp
        logger.info('⚠️ Sin campos a actualizar, solo actualizando timestamp');
      }
      
      const query = `UPDATE formato_emisiones SET ${campos.join(', ')} WHERE id = ?`;
      logger.info('🔧 Query de actualización:', query);
      logger.info('📊 Valores:', valores);
      logger.info('📊 Campos:', campos);
      
      const [result] = await (conn || pool).query(query, valores);
      logger.info(`✅ Filas afectadas: ${result.affectedRows}`);
      // Cualquier cambio (estado, monto, etc.) recalcula el utilizado de las partidas del CCP
      await recalcularDetalles(await detallesDeFormato(id, conn || pool), conn || pool);
      return result.affectedRows > 0;
    } catch (error) {
      throw new Error(`Error al actualizar formato: ${error.message}`);
    }
  }

  // Eliminar formato
  static async eliminar(id) {
    const idsAfectados = [];
    try {
      // Detalles, formato y presupuesto en una sola transacción
      return await enTransaccion(async (conn) => {
      // 1️⃣ Obtener detalles del formato para restar sus montos
      const [detalles] = await conn.query(
        `SELECT detalles_certificacion_credito_id, monto 
         FROM formato_emisiones_detalles 
         WHERE formato_emision_id = ?`,
        [id]
      );
      
      logger.info(`📋 Detalles del formato ${id} a eliminar: ${detalles.length}`);
      
      // 2️⃣ Restar los montos utilizados de cada detalle
      for (const detalle of detalles) {
        if (detalle.detalles_certificacion_credito_id) {
          idsAfectados.push(detalle.detalles_certificacion_credito_id);
          logger.info(`✅ Monto utilizado actualizado (restado) para detalle ${detalle.detalles_certificacion_credito_id}: -S/. ${detalle.monto}`);
        }
      }
      
      // 3️⃣ Eliminar detalles del formato
      await conn.query(
        'DELETE FROM formato_emisiones_detalles WHERE formato_emision_id = ?',
        [id]
      );
      await recalcularDetalles(idsAfectados, conn);

      // 4️⃣ Eliminar formato
      const [result] = await conn.query(
        'DELETE FROM formato_emisiones WHERE id = ?',
        [id]
      );

      return result.affectedRows > 0;
      });
    } catch (error) {
      throw new Error(`Error al eliminar formato: ${error.message}`);
    }
  }

  // Agregar detalle al formato
  static async agregarDetalle(formatoId, data, conn = pool) {
    const {
      clasificador_id,
      monto,  // ❌ QUITADO: dias
      descripcion,
      observacion,
      detalles_certificacion_credito_id
    } = data;

    try {
      const [result] = await conn.query(
        `INSERT INTO formato_emisiones_detalles (
          formato_emision_id, clasificador_id, monto,
          descripcion, observacion, detalles_certificacion_credito_id
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          formatoId, clasificador_id, monto,
          descripcion || null, observacion || null, detalles_certificacion_credito_id || null
        ]
      );
      return result.insertId;
    } catch (error) {
      throw new Error(`Error al agregar detalle: ${error.message}`);
    }
  }

  // Obtener próximo número de documento
  static async obtenerProximoNumeroDocumento() {
    try {
      const [resultado] = await pool.query(
        `SELECT COUNT(*) as total FROM formato_emisiones`
      );

      const anio = new Date().getFullYear();
      const numero = (resultado[0].total + 1).toString().padStart(5, '0');
      return `EF-${anio}-${numero}`;
    } catch (error) {
      throw new Error(`Error al obtener número de documento: ${error.message}`);
    }
  }
}

module.exports = FormatoEmision;
