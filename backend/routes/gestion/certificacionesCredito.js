// Rutas de Certificaciones de crédito y sus detalles. Las registra routes/comisiones.js, que ya aplica la autenticación.
const certificacionCreditoController = require('../../controllers/certificacionCreditoController');

module.exports = (router) => {
  // ========== CERTIFICACIONES DE CRÉDITO PRESUPUESTARIO ==========

  /**
   * @swagger
   * /certificaciones-credito:
   *   get:
   *     summary: Listar todas las certificaciones de crédito
   *     tags: [Certificaciones de Crédito]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: meta_id
   *         schema:
   *           type: integer
   *       - in: query
   *         name: fuente_financiamiento_id
   *         schema:
   *           type: integer
   *       - in: query
   *         name: estado_certificacion
   *         schema:
   *           type: string
   *       - in: query
   *         name: mes
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: Lista de certificaciones
   */
  router.get('/certificaciones-credito', certificacionCreditoController.listar);

  /**
   * @swagger
   * /certificaciones-credito:
   *   post:
   *     summary: Crear nueva certificación de crédito
   *     tags: [Certificaciones de Crédito]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - nota
   *               - mes
   *               - tipo_documento
   *               - numero_documento
   *             properties:
   *               nota:
   *                 type: string
   *               mes:
   *                 type: string
   *               fecha_aprobacion:
   *                 type: string
   *                 format: date
   *               fecha_documento:
   *                 type: string
   *                 format: date
   *               estado_certificacion:
   *                 type: string
   *               tipo_documento:
   *                 type: string
   *               numero_documento:
   *                 type: string
   *               justificacion:
   *                 type: string
   *               meta_id:
   *                 type: integer
   *               fuente_financiamiento_id:
   *                 type: integer
   *     responses:
   *       201:
   *         description: Certificación creada exitosamente
   */
  router.post('/certificaciones-credito', certificacionCreditoController.crear);

  /**
   * @swagger
   * /certificaciones-credito/{id}:
   *   get:
   *     summary: Obtener certificación por ID
   *     tags: [Certificaciones de Crédito]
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
   *         description: Certificación encontrada
   *       404:
   *         description: Certificación no encontrada
   */
  router.get('/certificaciones-credito/:id/versiones', certificacionCreditoController.listarVersiones);
  router.get('/certificaciones-credito/versiones/:versionId/pdf', certificacionCreditoController.descargarVersionPdf);
  router.get('/certificaciones-credito/:id', certificacionCreditoController.obtenerPorId);

  /**
   * @swagger
   * /certificaciones-credito/{id}:
   *   put:
   *     summary: Actualizar certificación
   *     tags: [Certificaciones de Crédito]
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
   *             properties:
   *               nota:
   *                 type: string
   *               mes:
   *                 type: string
   *               fecha_aprobacion:
   *                 type: string
   *                 format: date
   *               fecha_documento:
   *                 type: string
   *                 format: date
   *               estado_certificacion:
   *                 type: string
   *               tipo_documento:
   *                 type: string
   *               numero_documento:
   *                 type: string
   *               justificacion:
   *                 type: string
   *               meta_id:
   *                 type: integer
   *               fuente_financiamiento_id:
   *                 type: integer
   *     responses:
   *       200:
   *         description: Certificación actualizada exitosamente
   *       404:
   *         description: Certificación no encontrada
   */
  router.put('/certificaciones-credito/:id', certificacionCreditoController.actualizar);

  /**
   * @swagger
   * /certificaciones-credito/{id}:
   *   delete:
   *     summary: Eliminar certificación
   *     tags: [Certificaciones de Crédito]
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
   *         description: Certificación eliminada exitosamente
   *       404:
   *         description: Certificación no encontrada
   */
  router.delete('/certificaciones-credito/:id', certificacionCreditoController.eliminar);

  // ========== DETALLES DE CERTIFICACIÓN ==========

  /**
   * @swagger
   * /certificaciones-credito/{certificacion_credito_id}/detalles:
   *   get:
   *     summary: Listar detalles de una certificación
   *     tags: [Detalles Certificación]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: certificacion_credito_id
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Lista de detalles
   */
  router.get('/certificaciones-credito/:certificacion_credito_id/detalles', certificacionCreditoController.listarDetalles);

  /**
   * @swagger
   * /certificaciones-credito/{certificacion_credito_id}/formatos:
   *   get:
   *     summary: Listar formatos asignados a una certificación con su detalle por partida
   *     tags: [Detalles Certificación]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: certificacion_credito_id
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Lista de formatos con detalle
   */
  router.get('/certificaciones-credito/:certificacion_credito_id/formatos', certificacionCreditoController.listarFormatos);

  /**
   * @swagger
   * /detalles-certificacion:
   *   post:
   *     summary: Crear detalle de certificación
   *     tags: [Detalles Certificación]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - certificacion_credito_id
   *               - clasificador_id
   *               - monto
   *             properties:
   *               certificacion_credito_id:
   *                 type: integer
   *               clasificador_id:
   *                 type: integer
   *               monto:
   *                 type: number
   *     responses:
   *       201:
   *         description: Detalle creado exitosamente
   */
  router.post('/detalles-certificacion', certificacionCreditoController.crearDetalle);

  /**
   * @swagger
   * /detalles-certificacion/{id}:
   *   get:
   *     summary: Obtener detalle por ID
   *     tags: [Detalles Certificación]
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
   *         description: Detalle encontrado
   *       404:
   *         description: Detalle no encontrado
   */
  router.get('/detalles-certificacion/:id', certificacionCreditoController.obtenerDetallePorId);

  /**
   * @swagger
   * /detalles-certificacion/{id}:
   *   put:
   *     summary: Actualizar detalle de certificación
   *     tags: [Detalles Certificación]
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
   *             properties:
   *               clasificador_id:
   *                 type: integer
   *               monto:
   *                 type: number
   *     responses:
   *       200:
   *         description: Detalle actualizado exitosamente
   *       404:
   *         description: Detalle no encontrado
   */
  router.put('/detalles-certificacion/:id', certificacionCreditoController.actualizarDetalle);

  /**
   * @swagger
   * /detalles-certificacion/{id}:
   *   delete:
   *     summary: Eliminar detalle de certificación
   *     tags: [Detalles Certificación]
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
   *         description: Detalle eliminado exitosamente
   *       404:
   *         description: Detalle no encontrado
   */
  router.delete('/detalles-certificacion/:id', certificacionCreditoController.eliminarDetalle);

  /**
   * @swagger
   * /certificaciones-credito/{certificacion_credito_id}/total:
   *   get:
   *     summary: Obtener total de montos de una certificación
   *     tags: [Detalles Certificación]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: certificacion_credito_id
   *         required: true
   *         schema:
   *           type: integer
   *     responses:
   *       200:
   *         description: Total calculado
   */
  router.get('/certificaciones-credito/:certificacion_credito_id/total', certificacionCreditoController.obtenerTotalMonto);
};
