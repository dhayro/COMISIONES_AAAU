// Rutas de Formatos de emisión. Las registra routes/comisiones.js, que ya aplica la autenticación.
const formatoEmisionController = require('../../controllers/formatoEmisionController');

module.exports = (router) => {
  // ========== FORMATO DE EMISIONES ==========

  /**
   * @swagger
   * /formatos-emisiones:
   *   post:
   *     summary: Crear nuevo formato de emisión
   *     tags: [Formatos Emisión]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               comision_id: { type: integer }
   *               usuario_id: { type: integer }
   *               costo_viaje_id: { type: integer }
   *               numero_documento: { type: string }
   *               fecha_emision: { type: string, format: date-time }
   *               lugar: { type: string }
   *               ruta: { type: string }
   *               modalidad_viaje: { type: string }
   *               fecha_salida: { type: string, format: date-time }
   *               fecha_retorno: { type: string, format: date-time }
   *               num_dias: { type: integer }
   *               numero_siaf: { type: string }
   *               codigo_cp: { type: string }
   *               tipo_emision: { type: string, enum: ['ANTICIPO', 'REEMBOLSO'] }
   *               costo_xdia: { type: number }
   *               monto_total: { type: number }
   *               observacion: { type: string }
   *     responses:
   *       201:
   *         description: Formato creado exitosamente
   */
  router.post('/formatos-emisiones', formatoEmisionController.crear);

  /**
   * @swagger
   * /formatos-emisiones:
   *   get:
   *     summary: Listar formatos de emisión
   *     tags: [Formatos Emisión]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: estado_emision
   *         schema:
   *           type: string
   *       - in: query
   *         name: comision_id
   *         schema:
   *           type: integer
   *       - in: query
   *         name: tipo_emision
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: Lista de formatos
   */
  router.get('/formatos-emisiones', formatoEmisionController.listar);

  /**
   * @swagger
   * /formatos-emisiones/{id}:
   *   get:
   *     summary: Obtener formato de emisión por ID
   *     tags: [Formatos Emisión]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Formato encontrado
   */
  router.get('/formatos-emisiones/:id', formatoEmisionController.obtenerPorId);

  /**
   * @swagger
   * /formatos-emisiones/{id}:
   *   put:
   *     summary: Actualizar formato de emisión
   *     tags: [Formatos Emisión]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *     responses:
   *       200:
   *         description: Formato actualizado
   */
  router.put('/formatos-emisiones/:id', formatoEmisionController.actualizar);
  router.patch('/formatos-emisiones/:id/siaf-cut', formatoEmisionController.actualizarSiafCut);
  router.post('/formatos-emisiones/:id/devolucion', formatoEmisionController.registrarDevolucion);

  /**
   * @swagger
   * /formatos-emisiones/{id}:
   *   delete:
   *     summary: Eliminar formato de emisión
   *     tags: [Formatos Emisión]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Formato eliminado
   */
  router.delete('/formatos-emisiones/:id', formatoEmisionController.eliminar);

  /**
   * @swagger
   * /formatos-emisiones/{formato_id}/detalles:
   *   get:
   *     summary: Obtener detalles de un formato de emisión
   *     tags: [Formatos Emisión]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: formato_id
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Detalles del formato
   */
  router.get('/formatos-emisiones/:formato_id/detalles', formatoEmisionController.obtenerDetalles);

  /**
   * @swagger
   * /formatos-emisiones/{formato_id}/detalles:
   *   post:
   *     summary: Agregar detalle a formato de emisión
   *     tags: [Formatos Emisión]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: formato_id
   *         required: true
   *         schema:
   *           type: integer
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               clasificador_id: { type: integer }
   *               dias: { type: integer }
   *               monto: { type: number }
   *               descripcion: { type: string }
   *               observacion: { type: string }
   *               detalles_certificacion_credito_id: { type: integer }
   *     responses:
   *       201:
   *         description: Detalle agregado
   */
  router.post('/formatos-emisiones/:formato_id/detalles', formatoEmisionController.agregarDetalle);

  /**
   * @swagger
   * /formatos-emisiones/proximo-numero:
   *   get:
   *     summary: Obtener próximo número de documento
   *     tags: [Formatos Emisión]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Número de documento generado
   */
  router.get('/formatos-emisiones/proximo-numero/obtener', formatoEmisionController.obtenerProximoNumero);

  /**
   * @swagger
   * /formatos-emisiones/normalizar-estados:
   *   post:
   *     summary: Normalizar estados de formatos (con cert → EMITIDO, sin cert → BORRADOR)
   *     tags: [Formatos Emisión]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Estados normalizados
   */
  router.post('/formatos-emisiones/normalizar-estados', formatoEmisionController.normalizarEstados);

  /**
   * @swagger
   * /formatos-emisiones/reparar/montos-utilizados:
   *   post:
   *     summary: Reparar todos los montos_utilizados (recalcular desde detalles reales)
   *     tags: [Formatos Emisión - Reparación]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Montos reparados exitosamente
   */
  router.post('/formatos-emisiones/reparar/montos-utilizados', formatoEmisionController.repararMontosUtilizados);

  /**
   * @swagger
   * /formatos-emisiones/diagnostico/montos:
   *   get:
   *     summary: Diagnóstico - ver estado actual de todos los montos_utilizados
   *     tags: [Formatos Emisión - Diagnóstico]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Diagnóstico completo de montos
   */
  router.get('/formatos-emisiones/diagnostico/montos', formatoEmisionController.diagnosticoMontos);
};
