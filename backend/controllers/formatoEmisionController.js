const logger = require('../shared/logger');
const { recalcularDetalles, detallesDeFormato } = require('../shared/presupuesto');
const FormatoEmision = require('../models/FormatoEmision');
const { respuestaError500 } = require('../shared/errores');
const { enTransaccion } = require('../shared/transaccion');

// ========== FUNCIÓN CRÍTICA: SINCRONIZAR MONTO_UTILIZADO ==========

/**
 * 🔧 Recalcula el monto_utilizado en detalles_certificacion_credito
 * basándose REALMENTE en lo que está siendo usado en formato_emisiones_detalles
 * 
 * IMPORTANTE: Ejecutar cuando:
 * 1. Se CREA un formato con certificación
 * 2. Se ACTUALIZA un formato (cambio d    // 🔍 VERIFICAR si los detalles realmente cambiaron
    const huboChangioCertificacion = certificacion_anterior !== certificacion_nueva;
    
    // 🆕 Si NO cambió certificación, comparar detalles antiguos vs nuevos
    let detallesChangieron = false;
    
    if (!huboChangioCertificacion && detalles && Array.isArray(detalles) && detalles.length > 0) {
      // Obtener detalles actuales de la BD
      const [detallesActuales] = await pool.query(
        `SELECT id, clasificador_id, monto, detalles_certificacion_credito_id 
         FROM formato_emisiones_detalles 
         WHERE formato_emision_id = ?`,
        [id]
      );
      
      // Comparar: ¿tienen el mismo cantidad y montos?
      if (detallesActuales.length !== detalles.length) {
        detallesChangieron = true;
        logger.info(`🔄 Cantidad de detalles cambió: ${detallesActuales.length} → ${detalles.length}`);
      } else {
        // Verificar si los montos son diferentes
        const montosIguales = detallesActuales.every((actual, idx) => 
          actual.monto == detalles[idx].monto && 
          actual.clasificador_id == detalles[idx].clasificador_id
        );
        
        if (!montosIguales) {
          detallesChangieron = true;
          logger.info(`🔄 Montos o clasificadores en detalles cambiaron`);
        }
      }
    } else if (detalles && Array.isArray(detalles) && detalles.length > 0) {
      // Si cambió certificación, siempre considerar que detalles cambiaron
      detallesChangieron = true;
    }

    logger.info(`\n🔍 Evaluando detalles: cambió_certificacion=${huboChangioCertificacion}, detalles_realmente_cambiaron=${detallesChangieron}`);tificación, montos, etc)
 * 3. Se ELIMINA un formato
 */
async function sincronizarMontoUtilizado(formatoId = null, conn = null) {
  const { pool: poolGeneral } = require('../config/database');
  const pool = conn || poolGeneral;

  try {
    logger.info(`\n🔄 SINCRONIZANDO MONTO_UTILIZADO ${formatoId ? '(Formato: ' + formatoId + ')' : '(TODO)'}...`);
    
    // Obtener todos los detalles de certificación que podrían estar afectados
    let query = `
      SELECT DISTINCT dcc.id
      FROM detalles_certificacion_credito dcc
    `;
    
    let params = [];
    
    if (formatoId) {
      query = `
        SELECT DISTINCT dcc.id
        FROM detalles_certificacion_credito dcc
        WHERE dcc.id IN (
          SELECT DISTINCT fed.detalles_certificacion_credito_id
          FROM formato_emisiones_detalles fed
          WHERE fed.formato_emision_id = ? AND fed.detalles_certificacion_credito_id IS NOT NULL
        )
      `;
      params = [formatoId];
    }
    
    const [detallesACertificar] = await pool.query(query, params);
    
    logger.info(`📋 Detalles encontrados para sincronizar: ${detallesACertificar.length}`);
    
    // Misma regla que el resto del sistema: no descuentan los formatos ANULADO o CANCELADO
    await recalcularDetalles(detallesACertificar.map((d) => d.id), pool);
    
    logger.info(`✅ SINCRONIZACIÓN COMPLETADA\n`);
    
  } catch (error) {
    logger.error(`❌ Error en sincronización:`, error.message);
    // No lanzar error, solo reportar
  }
}

// ========== FORMATOS DE EMISIÓN ==========

// 🆕 ENDPOINT PARA NORMALIZAR ESTADOS (Cualquier formato con certificacion_id debe estar en EMITIDO)
exports.normalizarEstados = async (req, res) => {
  try {
    const { pool } = require('../config/database');
    
    logger.info('🔧 NORMALIZANDO ESTADOS DE FORMATOS...');
    
    // 1️⃣ Formatos con certificacion_id que están en BORRADOR → EMITIDO
    const [result1] = await pool.query(
      `UPDATE formato_emisiones 
       SET estado_emision = 'EMITIDO'
       WHERE certificacion_id IS NOT NULL AND estado_emision = 'BORRADOR'`
    );
    logger.info(`✅ Formatos cambiados de BORRADOR → EMITIDO: ${result1.changedRows}`);
    
    // 2️⃣ Formatos SIN certificacion_id pero en EMITIDO → BORRADOR
    const [result2] = await pool.query(
      `UPDATE formato_emisiones 
       SET estado_emision = 'BORRADOR'
       WHERE certificacion_id IS NULL AND estado_emision = 'EMITIDO'`
    );
    logger.info(`✅ Formatos cambiados de EMITIDO → BORRADOR: ${result2.changedRows}`);
    
    // Recalcular el utilizado de TODAS las partidas: el cambio de estado afecta el presupuesto
    const [todosDetalles] = await pool.query('SELECT id FROM detalles_certificacion_credito');
    await recalcularDetalles(todosDetalles.map(d => d.id));

    res.json({
      message: 'Estados normalizados correctamente',
      cambios: {
        borrador_a_emitido: result1.changedRows,
        emitido_a_borrador: result2.changedRows
      }
    });
  } catch (error) {
    logger.error('❌ Error al normalizar estados:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

exports.crear = async (req, res) => {
  try {
    const {
      comision_id,
      usuario_id,
      costo_viaje_id,
      meta_id,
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
      numero_cut,  // 🆕 NÚMERO CUT
      codigo_cp,
      tipo_emision,
      costo_xdia,
      monto_total,
      actividad_realizar,  // 🆕 ACTIVIDAD A REALIZAR
      observacion,
      detalles  // 🆕 Recibir detalles
    } = req.body;

    const usuarioId = req.user.id;

    // Validaciones básicas
    if (!usuario_id || !numero_documento || !fecha_emision) {
      return res.status(400).json({ error: 'Faltan campos obligatorios: usuario_id, numero_documento, fecha_emision' });
    }

    // Formato DIRECTO (sin comisión): la certificación (CCP) es opcional al guardar. Sin CCP queda en BORRADOR
    // y pasa a EMITIDO cuando se le asigne la certificación (el estado se calcula en el servidor).
    if (!comision_id && (!Array.isArray(detalles) || detalles.length === 0)) {
      return res.status(400).json({
        error: 'Un formato sin comisión requiere al menos un detalle'
      });
    }

    // 🔧 VALIDACIÓN: Verificar si ya existe un formato para esta comisión + usuario
    const { pool } = require('../config/database');
    const [formatosExistentes] = comision_id ? await pool.query(
      `SELECT id FROM formato_emisiones 
       WHERE comision_id = ? AND usuario_id = ? AND estado_emision != 'ANULADO'
       LIMIT 1`,
      [comision_id, usuario_id]
    ) : [[]];

    if (formatosExistentes.length > 0) {
      return res.status(400).json({ 
        error: `Ya existe un formato para esta comisión. Usuario: ${usuarioId}, Comisión: ${comision_id}`
      });
    }

    // Cabecera, detalles y presupuesto en una sola transacción: si algo falla, no queda nada a medias
    // Ámbito del formato: el de la comisión; si es directo, el ámbito de trabajo activo (o el principal del titular)
    let ambitoFormato = null;
    if (comision_id) {
      const [[com]] = await pool.query('SELECT ambito_id FROM comisiones WHERE id = ?', [comision_id]);
      ambitoFormato = com?.ambito_id || null;
    } else {
      ambitoFormato = req.user.ambito_id || null;
      if (!ambitoFormato) {
        const [[us]] = await pool.query('SELECT ambito_id FROM users WHERE id = ?', [usuario_id]);
        ambitoFormato = us?.ambito_id || null;
      }
    }

    const formatoId = await enTransaccion(async (conn) => {
      const idCreado = await FormatoEmision.crear({
        comision_id,
        usuario_id,
        ambito_id: ambitoFormato,
        costo_viaje_id: costo_viaje_id || null,
        meta_id: meta_id || null,  // 🆕 Pasar meta_id
        certificacion_id: certificacion_id || null,  // 🆕 Pasar certificacion_id
        fuente_financiamiento_id: fuente_financiamiento_id || null,  // 🆕 Pasar fuente_financiamiento_id
        numero_documento,
        fecha_emision,
        lugar,
        ruta,
        modalidad_viaje,
        fecha_salida,
        fecha_retorno,
        num_dias,
        numero_siaf,
        numero_cut: numero_cut || null,  // 🆕 NÚMERO CUT
        codigo_cp,
        tipo_emision,
        costo_xdia,
        monto_total,
        actividad_realizar,  // 🆕 ACTIVIDAD A REALIZAR
        observacion,
        creado_por: usuarioId
      }, conn);

      // 🆕 Guardar detalles si existen
      if (detalles && Array.isArray(detalles) && detalles.length > 0) {
        for (const detalle of detalles) {
          await conn.query(
            `INSERT INTO formato_emisiones_detalles (
              formato_emision_id, 
              clasificador_id, 
              monto,
              detalles_certificacion_credito_id
            ) VALUES (?, ?, ?, ?)`,
            [
              idCreado,
              detalle.clasificador_id,
              detalle.monto || 0,
              detalle.detalles_certificacion_credito_id || null
            ]
          );
        
          // 🆕 Actualizar monto_utilizado en detalles_certificacion_credito
          if (detalle.detalles_certificacion_credito_id) {
            await recalcularDetalles([detalle.detalles_certificacion_credito_id], conn);
            logger.info(`✅ Monto utilizado actualizado para detalle ${detalle.detalles_certificacion_credito_id}: +S/. ${detalle.monto}`);
          }
        }
        logger.info(`✅ Guardados ${detalles.length} detalles para formato ${idCreado}`);
      }

      // 🆕 SINCRONIZAR MONTO_UTILIZADO
      await sincronizarMontoUtilizado(idCreado, conn);
      return idCreado;
    });

    res.status(201).json({ 
      id: formatoId, 
      numero_documento: numero_documento,
      message: 'Formato de emisión creado exitosamente',
      detalles_guardados: detalles ? detalles.length : 0
    });
  } catch (error) {
    logger.error('❌ Error al crear formato:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

exports.obtenerPorId = async (req, res) => {
  try {
    const { id } = req.params;
    const formato = await FormatoEmision.obtenerPorId(id);

    if (!formato) {
      return res.status(404).json({ error: 'Formato no encontrado' });
    }

    res.json(formato);
  } catch (error) {
    logger.error('❌ Error al obtener formato:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

exports.listar = async (req, res) => {
  try {
    const { estado_emision, comision_id, tipo_emision } = req.query;
    const usuarioId = req.user.id;
    const rol = req.user.rol;
    const userAmbitoId = req.user.ambito_id;  // 🆕 Obtener ambito_id del usuario

    const filtros = {};
    if (estado_emision) filtros.estado_emision = estado_emision;
    if (comision_id) filtros.comision_id = comision_id;
    if (tipo_emision) filtros.tipo_emision = tipo_emision;

    // 🆕 Pasar userAmbitoId para filtrar administrativos por ámbito
    const formatos = await FormatoEmision.listar(filtros, usuarioId, rol, userAmbitoId);

    res.json({
      success: true,
      total: formatos.length,
      formatos
    });
  } catch (error) {
    logger.error('❌ Error al listar formatos:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

exports.actualizar = async (req, res) => {
  const idsAfectados = [];
  try {
    const { pool } = require('../config/database');
    const { id } = req.params;
    const {
      comision_id,
      usuario_id,
      costo_viaje_id,
      meta_id,
      certificacion_id,
      fuente_financiamiento_id,
      lugar,
      ruta,
      modalidad_viaje,
      fecha_salida,
      fecha_retorno,
      num_dias,
      numero_siaf,
      numero_cut,  // 🆕 NÚMERO CUT
      codigo_cp,
      tipo_emision,
      costo_xdia,
      monto_total,
      actividad_realizar,
      observacion,
      numero_documento,
      fecha_emision,
      estado_emision,
      detalles
    } = req.body;

    logger.info(`🔄 ACTUALIZAR FORMATO ID: ${id}`);
    logger.info(`📝 certificacion_id: ${certificacion_id}, fuente_financiamiento_id: ${fuente_financiamiento_id}`);
    logger.info(`📊 detalles recibidos: ${detalles ? detalles.length : 0}`);

    // 1️⃣ VALIDACIÓN: Obtener formato anterior
    const [formatoAnterior] = await pool.query(
      `SELECT certificacion_id, meta_id FROM formato_emisiones WHERE id = ?`,
      [id]
    );

    if (!formatoAnterior || formatoAnterior.length === 0) {
      return res.status(404).json({ error: 'Formato no encontrado' });
    }

    const certificacion_anterior = formatoAnterior[0].certificacion_id;
    const meta_anterior = formatoAnterior[0].meta_id;
    const certificacion_nueva = certificacion_id !== undefined ? certificacion_id : certificacion_anterior;
    const meta_nueva = meta_id !== undefined ? meta_id : meta_anterior;

    logger.info(`🔍 Cambio de certificación: ${certificacion_anterior} → ${certificacion_nueva}`);
    logger.info(`🔍 Cambio de meta: ${meta_anterior} → ${meta_nueva}`);

    // 2️⃣ VALIDACIÓN: Si cambió de certificación, validar que pertenezca a la meta
    if (certificacion_anterior !== certificacion_nueva && certificacion_nueva !== null) {
      const [certEnMeta] = await pool.query(
        `SELECT id FROM certificaciones_credito WHERE id = ? AND meta_id = ?`,
        [certificacion_nueva, meta_nueva]
      );

      if (!certEnMeta || certEnMeta.length === 0) {
        throw new Error(`Certificación ${certificacion_nueva} NO pertenece a la meta ${meta_nueva}`);
      }
      logger.info(`✅ Validación OK: Certificación ${certificacion_nueva} pertenece a meta ${meta_nueva}`);
    }

    // 3️⃣ CONSTRUIR OBJETO DE ACTUALIZACIÓN
    const datosActualizacion = {};
    if (comision_id !== undefined) datosActualizacion.comision_id = comision_id;
    if (usuario_id !== undefined) datosActualizacion.usuario_id = usuario_id;
    if (costo_viaje_id !== undefined) datosActualizacion.costo_viaje_id = costo_viaje_id;
    if (meta_id !== undefined) datosActualizacion.meta_id = meta_id;
    if (certificacion_id !== undefined) datosActualizacion.certificacion_id = certificacion_id;
    if (fuente_financiamiento_id !== undefined) datosActualizacion.fuente_financiamiento_id = fuente_financiamiento_id;
    if (lugar !== undefined) datosActualizacion.lugar = lugar;
    if (ruta !== undefined) datosActualizacion.ruta = ruta;
    if (modalidad_viaje !== undefined) datosActualizacion.modalidad_viaje = modalidad_viaje;
    if (fecha_salida !== undefined) datosActualizacion.fecha_salida = fecha_salida;
    if (fecha_retorno !== undefined) datosActualizacion.fecha_retorno = fecha_retorno;
    if (num_dias !== undefined) datosActualizacion.num_dias = num_dias;
    if (numero_siaf !== undefined) datosActualizacion.numero_siaf = numero_siaf;
    if (numero_cut !== undefined) datosActualizacion.numero_cut = numero_cut;  // 🆕 NÚMERO CUT
    if (codigo_cp !== undefined) datosActualizacion.codigo_cp = codigo_cp;
    if (tipo_emision !== undefined) datosActualizacion.tipo_emision = tipo_emision;
    if (costo_xdia !== undefined) datosActualizacion.costo_xdia = costo_xdia;
    if (monto_total !== undefined) datosActualizacion.monto_total = monto_total;
    if (actividad_realizar !== undefined) datosActualizacion.actividad_realizar = actividad_realizar;
    if (observacion !== undefined) datosActualizacion.observacion = observacion;
    if (numero_documento !== undefined) datosActualizacion.numero_documento = numero_documento;
    if (fecha_emision !== undefined) datosActualizacion.fecha_emision = fecha_emision;

    // 🆕 NORMALIZAR ESTADO: Según numero_siaf y numero_cut
    let nuevoEstado = 'BORRADOR';
    
    // Obtener valores actuales (para si no se están actualizando)
    const [formatoActual] = await pool.query(
      `SELECT numero_siaf, numero_cut, estado_emision FROM formato_emisiones WHERE id = ?`,
      [id]
    );
    
    const siaf = numero_siaf !== undefined ? numero_siaf : (formatoActual[0]?.numero_siaf || null);
    const cut = numero_cut !== undefined ? numero_cut : (formatoActual[0]?.numero_cut || null);
    
    logger.info(`🔍 Evaluando estado: SIAF="${siaf}", CUT="${cut}"`);
    
    if (siaf && siaf.trim()) {
      // Si hay numero_siaf → PAGADO
      nuevoEstado = 'PAGADO';
      logger.info('💰 Tiene SIAF → PAGADO');
    } else if (cut && cut.trim()) {
      // Si NO hay numero_siaf pero hay numero_cut → ENVIADO
      nuevoEstado = 'ENVIADO';
      logger.info('📧 Tiene CUT (sin SIAF) → ENVIADO');
    } else if (certificacion_nueva !== null) {
      // Si NO hay CUT ni SIAF pero hay certificación → EMITIDO
      nuevoEstado = 'EMITIDO';
      logger.info('📄 Tiene CERTIFICACIÓN (sin CUT/SIAF) → EMITIDO');
    } else {
      // Sin nada → BORRADOR
      nuevoEstado = 'BORRADOR';
      logger.info('⚪ Sin certificación/CUT/SIAF → BORRADOR');
    }
    
    if (['RENDIDO', 'RINDIENDO', 'DEVUELTO'].includes(formatoActual[0]?.estado_emision)) {
      nuevoEstado = formatoActual[0].estado_emision;
    }
    datosActualizacion.estado_emision = nuevoEstado;
    logger.info(`📌 Estado calculado: ${datosActualizacion.estado_emision}`);

    // 4️⃣ y 5️⃣ Formato, detalles y presupuesto en una sola transacción: si algo falla, no queda nada a medias
    const resultadoTx = await enTransaccion(async (conn) => {
      // 4️⃣ ACTUALIZAR EL FORMATO PRINCIPAL
      const actualizado = await FormatoEmision.actualizar(id, datosActualizacion, conn);
      if (!actualizado) {
        return null;
      }
      logger.info(`✅ Formato ${id} actualizado`);

      // 5️⃣ PROCESAR DETALLES - SOLO SI HAY CAMBIOS
      let detallesActualizados = 0;

      // 🔍 VERIFICAR si los detalles realmente cambiaron
      const detallesChangieron = detalles && Array.isArray(detalles) && detalles.length > 0;
      const huboChangioCertificacion = certificacion_anterior !== certificacion_nueva;

      logger.info(`\n� Evaluando detalles: cambió_certificacion=${huboChangioCertificacion}, hay_detalles_en_request=${detallesChangieron}`);

      // Las partidas anteriores se recalculan siempre que cambian los detalles o el CCP
      if (huboChangioCertificacion || detallesChangieron) {
        logger.info(`\n🔴 CAMBIO DE CERTIFICACIÓN DETECTADO: ${certificacion_anterior} → ${certificacion_nueva}`);
      
        // Obtener detalles ANTIGUOS que tenían certificación (para RESTAR)
        const [detallesAntiguosConCert] = await conn.query(
          `SELECT detalles_certificacion_credito_id, monto 
           FROM formato_emisiones_detalles 
           WHERE formato_emision_id = ? AND detalles_certificacion_credito_id IS NOT NULL`,
          [id]
        );
      
        logger.info(`📋 Detalles antiguos encontrados: ${detallesAntiguosConCert.length}`);
      
        // RESTAR monto_utilizado de cada detalle ANTIGUO
        for (const { detalles_certificacion_credito_id, monto } of detallesAntiguosConCert) {
          idsAfectados.push(detalles_certificacion_credito_id);
          logger.info(`  ✅ RESTAR de Detalle ${detalles_certificacion_credito_id}: -S/. ${monto}`);
        }
      
        logger.info(`✅ Montos restados de detalles antiguos\n`);
      }

      // 🆕 SOLO procesar detalles si: (1) cambió certificación O (2) hay detalles nuevos en request
      if (huboChangioCertificacion || detallesChangieron) {
        logger.info(`\n📝 PROCESANDO DETALLES (Cambio de certificación: ${huboChangioCertificacion}, Detalles en request: ${detallesChangieron})`);

        if (detallesChangieron) {
          logger.info(`📋 Procesando ${detalles.length} detalles...`);

          // Eliminar todos los detalles antiguos
          const [deleteResult] = await conn.query(
            `DELETE FROM formato_emisiones_detalles WHERE formato_emision_id = ?`,
            [id]
          );
          logger.info(`🗑️ Eliminados ${deleteResult.affectedRows} detalles antiguos`);

          // Insertar detalles nuevos
          for (const detalle of detalles) {
            let detallesCertId = detalle.detalles_certificacion_credito_id || null;

            // Si no hay detalles_certificacion_credito_id pero sí certificación y clasificador, buscar automáticamente
            if (detallesCertId === null && certificacion_nueva !== null && detalle.clasificador_id) {
              const [detallesCert] = await conn.query(
                `SELECT id FROM detalles_certificacion_credito 
                 WHERE certificacion_credito_id = ? AND clasificador_id = ?
                 LIMIT 1`,
                [certificacion_nueva, detalle.clasificador_id]
              );

              if (detallesCert && detallesCert.length > 0) {
                detallesCertId = detallesCert[0].id;
                logger.info(`  ✅ Auto-mapeo: clasificador ${detalle.clasificador_id} → detalles_cert_id ${detallesCertId}`);
              }
            }

            // Si certificación es NULL, limpiar detalles_certificacion_credito_id
            if (certificacion_nueva === null) {
              detallesCertId = null;
            }

            await conn.query(
              `INSERT INTO formato_emisiones_detalles (
                formato_emision_id, 
                clasificador_id, 
                monto,
                detalles_certificacion_credito_id
              ) VALUES (?, ?, ?, ?)`,
              [id, detalle.clasificador_id, detalle.monto || 0, detallesCertId]
            );

            // 🆕 SUMAR monto_utilizado a detalles NUEVOS (si existe referencia)
            if (detallesCertId !== null && certificacion_nueva !== null) {
              idsAfectados.push(detallesCertId);
              logger.info(`  ✅ SUMAR a Detalle ${detallesCertId}: +S/. ${detalle.monto}`);
            }

            detallesActualizados++;
          }
          logger.info(`✅ ${detallesActualizados} detalles insertados\n`);
        } else {
          // Si cambió certificación pero NO hay detalles nuevos en request
          logger.info(`⚠️ Certificación cambió pero sin detalles en request - no procesando detalles`);
        }
      } else {
        // Si NO cambió certificación y NO hay detalles nuevos, no hacer nada con detalles
        logger.info(`ℹ️ Sin cambios en certificación ni detalles - no procesando`);
      }

      await recalcularDetalles([...idsAfectados, ...(await detallesDeFormato(id, conn))], conn);
      return { detallesActualizados };
    });
    if (resultadoTx === null) {
      return res.status(404).json({ error: 'Formato no encontrado o sin cambios' });
    }
    const { detallesActualizados } = resultadoTx;
    // 6️⃣ YA NO NECESITAMOS SINCRONIZAR (ya lo hicimos manualmente arriba)
    logger.info(`✅ Detalles procesados correctamente - SINCRONIZACIÓN NO NECESARIA`);

    res.json({
      message: 'Formato actualizado exitosamente',
      detalles_actualizados: detallesActualizados
    });
  } catch (error) {
    logger.error('❌ Error al actualizar formato:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

exports.eliminar = async (req, res) => {
  try {
    const { id } = req.params;
    const eliminado = await FormatoEmision.eliminar(id);

    if (!eliminado) {
      return res.status(404).json({ error: 'Formato no encontrado' });
    }

    res.json({ message: 'Formato eliminado exitosamente' });
  } catch (error) {
    logger.error('❌ Error al eliminar formato:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

// ========== DETALLES DEL FORMATO ==========

// 🆕 Obtener detalles de un formato
exports.obtenerDetalles = async (req, res) => {
  try {
    const { formato_id } = req.params;

    if (!formato_id) {
      return res.status(400).json({ error: 'formato_id es requerido' });
    }

    const pool = require('../config/database').pool;

    // Obtener detalles con información del clasificador Y partida
    const [detalles] = await pool.query(`
      SELECT 
        fed.id,
        fed.formato_emision_id,
        fed.clasificador_id,
        c.nombre as clasificador_nombre,
        c.partida,
        fed.monto as monto_total,
        fed.descripcion,
        fed.observacion,
        fed.detalles_certificacion_credito_id
      FROM formato_emisiones_detalles fed
      LEFT JOIN clasificadores c ON fed.clasificador_id = c.id
      WHERE fed.formato_emision_id = ?
      ORDER BY fed.id ASC
    `, [formato_id]);

    res.json({ 
      detalles: detalles || [],
      total: detalles?.length || 0
    });
  } catch (error) {
    logger.error('❌ Error al obtener detalles del formato:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

exports.agregarDetalle = async (req, res) => {
  try {
    const { formato_id } = req.params;
    const {
      clasificador_id,
      dias,
      monto,
      descripcion,
      observacion,
      detalles_certificacion_credito_id
    } = req.body;

    if (!clasificador_id || !dias || !monto) {
      return res.status(400).json({ 
        error: 'Faltan campos obligatorios: clasificador_id, dias, monto' 
      });
    }

    // Detalle y presupuesto de su partida en una sola transacción
    const detalleId = await enTransaccion(async (conn) => {
      const idDetalle = await FormatoEmision.agregarDetalle(formato_id, {
        clasificador_id,
        dias,
        monto,
        descripcion,
        observacion,
        detalles_certificacion_credito_id
      }, conn);
      if (detalles_certificacion_credito_id) {
        await recalcularDetalles([detalles_certificacion_credito_id], conn);
      }
      return idDetalle;
    });

    res.status(201).json({ 
      id: detalleId, 
      message: 'Detalle agregado exitosamente' 
    });
  } catch (error) {
    logger.error('❌ Error al agregar detalle:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

// ========== UTILIDADES ==========

// 🔧 REPARACIÓN: Recalcular todos los monto_utilizado basado en detalles reales
exports.repararMontosUtilizados = async (req, res) => {
  try {
    const { pool } = require('../config/database');
    
    logger.info('\n🔧 INICIANDO REPARACIÓN DE MONTOS UTILIZADOS...\n');
    
    // 1️⃣ Primero, resetear todos los monto_utilizado a 0
    logger.info('📊 Paso 1: Reseteando todos los monto_utilizado a 0');
    await pool.query(`UPDATE detalles_certificacion_credito SET monto_utilizado = 0`);
    logger.info('✅ Todos los monto_utilizado reseteados a 0');
    
    // 2️⃣ Recalcular basado en detalles reales
    logger.info('\n📊 Paso 2: Recalculando monto_utilizado desde formato_emisiones_detalles');
    const [detallesConMonto] = await pool.query(`
      SELECT 
        dcc.id as detalles_cert_id,
        SUM(fed.monto) as monto_total
      FROM formato_emisiones_detalles fed
      JOIN detalles_certificacion_credito dcc ON fed.detalles_certificacion_credito_id = dcc.id
      WHERE fed.detalles_certificacion_credito_id IS NOT NULL
      GROUP BY dcc.id
    `);
    
    logger.info(`📋 Encontrados ${detallesConMonto.length} detalles de certificación con montos`);
    
    let totalActualizado = 0;
    for (const item of detallesConMonto) {
      await pool.query(
        `UPDATE detalles_certificacion_credito 
         SET monto_utilizado = ?
         WHERE id = ?`,
        [item.monto_total || 0, item.detalles_cert_id]
      );
      logger.info(`✅ Detalle ${item.detalles_cert_id}: monto_utilizado = S/. ${item.monto_total}`);
      totalActualizado++;
    }
    
    logger.info(`\n✅ REPARACIÓN COMPLETADA`);
    logger.info(`📊 Total detalles actualizados: ${totalActualizado}`);
    
    res.json({
      success: true,
      message: 'Montos utilizados reparados exitosamente',
      detalles_actualizados: totalActualizado
    });
  } catch (error) {
    logger.error('❌ Error en reparación:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

// 🔍 DIAGNÓSTICO: Ver estado actual de montos
exports.diagnosticoMontos = async (req, res) => {
  try {
    const { pool } = require('../config/database');
    
    logger.info('\n🔍 DIAGNÓSTICO DE MONTOS\n');
    
    // Obtener resumen de detalles_certificacion_credito
    const [resumenCerts] = await pool.query(`
      SELECT 
        dcc.id,
        dcc.certificacion_credito_id,
        dcc.clasificador_id,
        dcc.monto,
        dcc.monto_utilizado,
        (dcc.monto - dcc.monto_utilizado) as saldo_disponible,
        COUNT(fed.id) as num_formatos_asociados,
        SUM(fed.monto) as total_montos_en_formatos
      FROM detalles_certificacion_credito dcc
      LEFT JOIN formato_emisiones_detalles fed ON dcc.id = fed.detalles_certificacion_credito_id
      GROUP BY dcc.id
      ORDER BY dcc.certificacion_credito_id, dcc.id
    `);
    
    logger.info('📊 ESTADO ACTUAL DE DETALLES CERTIFICACIÓN:');
    logger.info('─'.repeat(100));
    
    let discrepancias = [];
    for (const item of resumenCerts) {
      const esperado = item.total_montos_en_formatos || 0;
      const actual = item.monto_utilizado;
      const discrepancia = Math.abs(esperado - actual);
      
      if (discrepancia > 0.01) {
        discrepancias.push({
          id: item.id,
          certificacion_id: item.certificacion_credito_id,
          clasificador_id: item.clasificador_id,
          monto_total: item.monto,
          monto_utilizado_actual: actual,
          monto_esperado: esperado,
          diferencia: (esperado - actual).toFixed(2),
          num_formatos: item.num_formatos_asociados
        });
        logger.info(`⚠️  ID: ${item.id} | Cert: ${item.certificacion_credito_id} | Clase: ${item.clasificador_id}`);
        logger.info(`   Esperado: S/. ${esperado.toFixed(2)} | Actual: S/. ${actual.toFixed(2)} | Diferencia: S/. ${(esperado - actual).toFixed(2)}`);
      } else {
        logger.info(`✅ ID: ${item.id} | Cert: ${item.certificacion_credito_id} | Clase: ${item.clasificador_id}`);
        logger.info(`   Monto: S/. ${item.monto.toFixed(2)} | Utilizado: S/. ${actual.toFixed(2)} | Saldo: S/. ${item.saldo_disponible.toFixed(2)}`);
      }
    }
    
    res.json({
      total_detalles: resumenCerts.length,
      discrepancias_encontradas: discrepancias.length,
      discrepancias: discrepancias,
      todos_los_detalles: resumenCerts
    });
  } catch (error) {
    logger.error('❌ Error en diagnóstico:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

exports.obtenerProximoNumero = async (req, res) => {
  try {
    const numeroDocumento = await FormatoEmision.obtenerProximoNumeroDocumento();
    res.json({ numero_documento: numeroDocumento });
  } catch (error) {
    logger.error('❌ Error al obtener número:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

// PATCH /api/formatos-emisiones/:id/siaf-cut
// Actualiza SIAF y CUT. RENDIDO conserva su estado; los demás se recalculan igual que en PUT.
exports.actualizarSiafCut = async (req, res) => {
  try {
    const { id } = req.params;
    const { numero_siaf, numero_cut } = req.body;

    const formato = await FormatoEmision.obtenerPorId(id);
    if (!formato) {
      return res.status(404).json({ error: 'Formato no encontrado' });
    }
    if (!formato.certificacion_id) {
      return res.status(400).json({ error: 'Primero asigne la certificación (CCP) al formato; sin CCP no se registra SIAF ni CUT' });
    }

    const digitosSiaf = String(numero_siaf || '').replace(/\D/g, '');
    const siaf = digitosSiaf ? digitosSiaf.slice(0, 10).padStart(10, '0') : null;
    const cut = String(numero_cut || '').trim() || null;

    let estado = formato.estado_emision;
    if (!['RENDIDO', 'RINDIENDO', 'DEVUELTO'].includes(estado)) {
      if (siaf) estado = 'PAGADO';
      else if (cut) estado = 'ENVIADO';
      else estado = formato.certificacion_id ? 'EMITIDO' : 'BORRADOR';
    }

    await FormatoEmision.actualizar(id, { numero_siaf: siaf, numero_cut: cut, estado_emision: estado });
    await recalcularDetalles(await detallesDeFormato(id));

    res.json({ success: true, numero_siaf: siaf, numero_cut: cut });
  } catch (error) {
    logger.error('❌ Error al actualizar SIAF/CUT:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};

// POST /api/formatos-emisiones/:id/devolucion
// Devolución total del viático: cierra el formato como DEVUELTO con motivo (no cuenta para vencimiento)
exports.registrarDevolucion = async (req, res) => {
  try {
    const { id } = req.params;
    const motivo = String(req.body?.motivo || '').trim();
    if (!motivo) {
      return res.status(400).json({ error: 'El motivo de la devolución es obligatorio' });
    }

    const formato = await FormatoEmision.obtenerPorId(id);
    if (!formato) {
      return res.status(404).json({ error: 'Formato no encontrado' });
    }
    if (!['ENVIADO', 'PAGADO'].includes(formato.estado_emision)) {
      return res.status(400).json({ error: 'Solo se puede devolver un viático en estado ENVIADO o PAGADO' });
    }

    const { pool } = require('../config/database');
    await pool.query(
      'UPDATE formato_emisiones SET estado_emision = ?, motivo_devolucion = ?, fecha_devolucion = NOW() WHERE id = ?',
      ['DEVUELTO', motivo, id]
    );
    await recalcularDetalles(await detallesDeFormato(id));

    res.json({ success: true, estado_emision: 'DEVUELTO' });
  } catch (error) {
    logger.error('❌ Error al registrar devolución:', error.message);
    res.status(500).json(respuestaError500(error));
  }
};
