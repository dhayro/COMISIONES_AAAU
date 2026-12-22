// Rutas de Comisiones, PDF de comisiones y comisionados. Las registra routes/comisiones.js, que ya aplica la autenticación.
const comisionController = require('../../controllers/comisionController');
const pdfController = require('../../controllers/pdfController');

module.exports = (router) => {
  // ========== COMISIONES ==========
  /**
   * @swagger
   * /comisiones:
   *   post:
   *     summary: Crear nueva comisión
   *     tags: [Comisiones]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - ambito_id
   *               - lugar
   *               - fecha_salida
   *               - fecha_retorno
   *               - num_dias
   *               - costo_xdia
   *             properties:
   *               ambito_id:
   *                 type: integer
   *               lugar:
   *                 type: string
   *               ruta:
   *                 type: string
   *               modalidad_viaje:
   *                 type: string
   *                 enum: [TERRESTRE, AEREO, FLUVIAL, AEREO-TERRESTRE, AEREO-FLUVIAL, TERRESTRE-FLUVIAL, AEREO-TERRESTRE-FLUVIAL]
   *               fecha_salida:
   *                 type: string
   *                 format: date-time
   *               fecha_retorno:
   *                 type: string
   *                 format: date-time
   *               num_dias:
   *                 type: integer
   *               costo_xdia:
   *                 type: number
   *               observacion:
   *                 type: string
   */
  router.post('/comisiones', comisionController.crearComision);

  /**
   * @swagger
   * /comisiones:
   *   get:
   *     summary: Listar comisiones
   *     tags: [Comisiones]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: solo_mias
   *         schema:
   *           type: boolean
   */
  // Presupuestos por autorizar (admin y administrativo, solo de sus ámbitos)
  router.get('/comisiones/pendientes-presupuesto', comisionController.listarPendientesPresupuesto);
  router.patch('/comisiones/:id/autorizar-presupuesto', comisionController.autorizarPresupuesto);

  router.get('/comisiones', comisionController.listarComisiones);

  /**
   * @swagger
   * /comisiones/{id}:
   *   get:
   *     summary: Obtener comisión por ID
   *     tags: [Comisiones]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID de la comisión a obtener
   *     responses:
   *       200:
   *         description: Datos de la comisión con sus comisionados
   *       404:
   *         description: Comisión no encontrada
   */

  /**
   * @swagger
   * /comisiones/mes/{year}/{month}:
   *   get:
   *     summary: Obtener comisiones por mes
   *     tags: [Comisiones]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: year
   *         required: true
   *         schema:
   *           type: integer
   *         description: Año (ej. 2024)
   *       - in: path
   *         name: month
   *         required: true
   *         schema:
   *           type: integer
   *         description: Mes (1-12)
   *     responses:
   *       200:
   *         description: Lista de comisiones para el mes especificado con comisionados incluidos
   *       400:
   *         description: Parámetros inválidos
   */
  router.get('/comisiones/mes/:year/:month', comisionController.obtenerComisionesPorMes);

  /**
   * @route GET /comisiones/emision-formatos
   * @description Obtener comisiones para emitir formatos (presupuesto asignado y aprobadas)
   * @returns {Array} Lista de comisiones filtradas según usuario logueado
   */
  router.get('/comisiones/emision-formatos', comisionController.obtenerComisionesParaEmisionFormatos);

  // ========== PDF COMISIONES (ANTES de rutas dinámicas) ==========
  /**
   * @swagger
   * /comisiones/pdf/emision/{comision_id}:
   *   post:
   *     summary: Generar PDF de comisión
   *     tags: [PDF]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: comision_id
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
   *               comision_data:
   *                 type: object
   *                 description: Datos completos de la comisión
   *     responses:
   *       200:
   *         description: PDF generado correctamente
   *       400:
   *         description: Datos inválidos
   */
  router.post('/comisiones/pdf/emision/:comision_id', pdfController.generarPDFComision);

  /**
   * @swagger
   * /comisiones/pdf/multiple:
   *   post:
   *     summary: Generar PDF con múltiples comisiones
   *     tags: [PDF]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               comisiones_data:
   *                 type: array
   *                 description: Array de comisiones
   *     responses:
   *       200:
   *         description: PDF generado correctamente
   *       400:
   *         description: Datos inválidos
   */
  router.post('/comisiones/pdf/multiple', pdfController.generarPDFMultipleComisiones);

  /**
   * @swagger
   * /comisiones/{id}:
   *   get:
   *     summary: Obtener comisión por ID
   *     tags: [Comisiones]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID de la comisión a obtener
   *     responses:
   *       200:
   *         description: Datos de la comisión con sus comisionados
   *       404:
   *         description: Comisión no encontrada
   */
  router.get('/comisiones/:id', comisionController.obtenerComision);

  /**
   * @swagger
   * /comisiones/{id}:
   *   put:
   *     summary: Actualizar comisión
   *     tags: [Comisiones]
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
   *               ambito_id:
   *                 type: integer
   *               lugar:
   *                 type: string
   *               ruta:
   *                 type: string
   *               modalidad_viaje:
   *                 type: string
   *               num_dias:
   *                 type: integer
   *               costo_xdia:
   *                 type: number
   *               observacion:
   *                 type: string
   *     responses:
   *       200:
   *         description: Comisión actualizada exitosamente
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 mensaje:
   *                   type: string
   *                   example: "Comisión actualizada exitosamente"
   *                 comision:
   *                   type: object
   *                   properties:
   *                     id:
   *                       type: integer
   *                       example: 1
   *                     usuario_id:
   *                       type: integer
   *                       example: 1
   *                     ambito_id:
   *                       type: integer
   *                       example: 1
   *                     lugar:
   *                       type: string
   *                       example: "Pucallpa"
   *                     ruta:
   *                       type: string
   *                       example: "Lima - Pucallpa"
   *                     modalidad_viaje:
   *                       type: string
   *                       example: "TERRESTRE"
   *                     fecha_salida:
   *                       type: string
   *                       format: date-time
   *                       example: "2026-02-15T00:00:00.000Z"
   *                     fecha_retorno:
   *                       type: string
   *                       format: date-time
   *                       example: "2026-02-20T00:00:00.000Z"
   *                     num_dias:
   *                       type: integer
   *                       example: 5
   *                     costo_xdia:
   *                       type: number
   *                       example: 150.00
   *                     total_monto:
   *                       type: number
   *                       example: 750.00
   *                     observacion:
   *                       type: string
   *                       example: "Comisión completada"
   *                     fecha_creacion:
   *                       type: string
   *                       format: date-time
   *                     fecha_actualizacion:
   *                       type: string
   *                       format: date-time
   *       400:
   *         description: Datos de entrada inválidos
   *       404:
   *         description: Comisión no encontrada
   */
  router.put('/comisiones/:id', comisionController.actualizarComision);

  /**
   * @swagger
   * /comisiones/{id}:
   *   delete:
   *     summary: Eliminar comisión
   *     tags: [Comisiones]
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
   *         description: Comisión eliminada exitosamente
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 mensaje:
   *                   type: string
   *                   example: "Comisión eliminada exitosamente"
   *                 id:
   *                   type: integer
   *                   example: 1
   *       404:
   *         description: Comisión no encontrada
   */
  router.delete('/comisiones/:id', comisionController.eliminarComision);

  // ========== COMISIONADOS ==========
  /**
   * @swagger
   * /comisiones/{comision_id}/comisionados:
   *   post:
   *     summary: Agregar comisionado a comisión
   *     tags: [Comisionados]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: comision_id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID de la comisión
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - usuario_id
   *               - clasificador_id
   *               - dias
   *               - costo_xdia
   *             properties:
   *               usuario_id:
   *                 type: integer
   *               clasificador_id:
   *                 type: integer
   *               dias:
   *                 type: integer
   *               costo_xdia:
   *                 type: number
   *               monto:
   *                 type: number
   *               descripcion:
   *                 type: string
   *               observacion:
   *                 type: string
   *     responses:
   *       201:
   *         description: Comisionado agregado exitosamente
   */
  router.post('/comisiones/:comision_id/comisionados', comisionController.agregarComisionado);

  /**
   * @swagger
   * /comisiones/{comision_id}/comisionados:
   *   get:
   *     summary: Obtener comisionados de una comisión
   *     tags: [Comisionados]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: comision_id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID de la comisión
   *     responses:
   *       200:
   *         description: Lista de comisionados de la comisión
   */
  router.get('/comisiones/:comision_id/comisionados', comisionController.obtenerComisionados);

  /**
   * @swagger
   * /comisiones/{comision_id}/comisionados/{comisionado_id}:
   *   put:
   *     summary: Actualizar comisionado en una comisión
   *     tags: [Comisionados]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: comision_id
   *         required: true
   *         schema:
   *           type: integer
   *       - in: path
   *         name: comisionado_id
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
   *               dias:
   *                 type: integer
   *               costo_xdia:
   *                 type: number
   *               monto:
   *                 type: number
   *               descripcion:
   *                 type: string
   *               observacion:
   *                 type: string
   *     responses:
   *       200:
   *         description: Comisionado actualizado exitosamente
   */
  router.put('/comisiones/:comision_id/comisionados/:comisionado_id', comisionController.actualizarComisionado);

  /**
   * @swagger
   * /comisionados/{id}:
   *   put:
   *     summary: Actualizar comisionado
   *     tags: [Comisionados]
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
   *               dias:
   *                 type: integer
   *               costo_xdia:
   *                 type: number
   *               monto:
   *                 type: number
   *               descripcion:
   *                 type: string
   *               observacion:
   *                 type: string
   *     responses:
   *       200:
   *         description: Comisionado actualizado exitosamente
   */
  router.put('/comisionados/:id', comisionController.actualizarComisionado);

  /**
   * @swagger
   * /comisionados/{id}:
   *   delete:
   *     summary: Eliminar comisionado
   *     tags: [Comisionados]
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
   *         description: Comisionado eliminado exitosamente
   */
  router.delete('/comisionados/:id', comisionController.eliminarComisionado);
};
