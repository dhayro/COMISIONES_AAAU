// Rutas de Metas. Las registra routes/comisiones.js, que ya aplica la autenticación.
const metaController = require('../../controllers/metaController');

module.exports = (router) => {
  // ========== METAS ==========
  /**
   * @swagger
   * /metas:
   *   get:
   *     summary: Listar todas las metas activas
   *     tags: [Metas]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de metas
   */
  router.get('/metas', metaController.listar);

  // 🆕 RUTA: Obtener metas por ámbito (para administrativos)
  /**
   * @swagger
   * /metas/por-ambito/{ambitoId}:
   *   get:
   *     summary: Obtener metas de un ámbito específico
   *     tags: [Metas]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: ambitoId
   *         required: true
   *         description: ID del ámbito
   *     responses:
   *       200:
   *         description: Lista de metas del ámbito
   */
  router.get('/metas/por-ambito/:ambitoId', metaController.listarPorAmbito);

  /**
   * @swagger
   * /metas/{id}:
   *   get:
   *     summary: Obtener meta por ID
   *     tags: [Metas]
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
   *         description: Datos de la meta
   *       404:
   *         description: Meta no encontrada
   */
  router.get('/metas/:id', metaController.obtener);

  /**
   * @swagger
   * /metas:
   *   post:
   *     summary: Crear nueva meta
   *     tags: [Metas]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [nombre, numero_meta, periodo]
   *             properties:
   *               nombre:
   *                 type: string
   *               numero_meta:
   *                 type: string
   *               periodo:
   *                 type: string
   *               ambito_id:
   *                 type: integer
   *     responses:
   *       201:
   *         description: Meta creada exitosamente
   */
  router.post('/metas', metaController.crear);

  /**
   * @swagger
   * /metas/{id}:
   *   put:
   *     summary: Actualizar meta
   *     tags: [Metas]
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
   *               nombre:
   *                 type: string
   *               numero_meta:
   *                 type: string
   *               periodo:
   *                 type: string
   *               ambito_id:
   *                 type: integer
   *     responses:
   *       200:
   *         description: Meta actualizada exitosamente
   */
  router.put('/metas/:id', metaController.actualizar);

  /**
   * @swagger
   * /metas/{id}:
   *   delete:
   *     summary: Eliminar meta
   *     tags: [Metas]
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
   *         description: Meta eliminada exitosamente
   */
  router.delete('/metas/:id', metaController.eliminar);
};
