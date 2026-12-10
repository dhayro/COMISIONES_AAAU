// Rutas de Clasificadores. Las registra routes/comisiones.js, que ya aplica la autenticación.
const clasificadorController = require('../../controllers/clasificadorController');

module.exports = (router) => {
  // ========== CLASIFICADORES ==========
  /**
   * @swagger
   * /clasificadores:
   *   get:
   *     summary: Listar todos los clasificadores activos
   *     tags: [Clasificadores]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de clasificadores con sus partidas presupuestales
   */
  router.get('/clasificadores', clasificadorController.listar);

  /**
   * @swagger
   * /clasificadores/{id}:
   *   get:
   *     summary: Obtener clasificador por ID
   *     tags: [Clasificadores]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID del clasificador a obtener
   *     responses:
   *       200:
   *         description: Datos del clasificador
   *       404:
   *         description: Clasificador no encontrado
   */
  router.get('/clasificadores/:id', clasificadorController.obtener);

  /**
   * @swagger
   * /clasificadores:
   *   post:
   *     summary: Crear nuevo clasificador
   *     tags: [Clasificadores]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - nombre
   *               - partida
   *             properties:
   *               nombre:
   *                 type: string
   *                 example: "VIÁTICOS"
   *               partida:
   *                 type: string
   *                 example: "23.2.1.2.2"
   *     responses:
   *       201:
   *         description: Clasificador creado exitosamente
   */
  router.post('/clasificadores', clasificadorController.crear);

  /**
   * @swagger
   * /clasificadores/{id}:
   *   put:
   *     summary: Actualizar clasificador
   *     tags: [Clasificadores]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID del clasificador a actualizar
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               nombre:
   *                 type: string
   *                 example: "VIÁTICOS ACTUALIZADO"
   *               partida:
   *                 type: string
   *                 example: "23.2.1.2.2"
   *               descripcion:
   *                 type: string
   *                 example: "Descripción actualizada"
   *     responses:
   *       200:
   *         description: Clasificador actualizado exitosamente
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 mensaje:
   *                   type: string
   *                   example: "Clasificador actualizado exitosamente"
   *                 clasificador:
   *                   type: object
   *                   properties:
   *                     nombre:
   *                       type: string
   *                     partida:
   *                       type: string
   *                     descripcion:
   *                       type: string
   *       400:
   *         description: Debe proporcionar al menos partida o nombre
   *       404:
   *         description: Clasificador no encontrado
   */
  router.put('/clasificadores/:id', clasificadorController.actualizar);

  /**
   * @swagger
   * /clasificadores/{id}:
   *   delete:
   *     summary: Eliminar clasificador
   *     tags: [Clasificadores]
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
   *         description: Clasificador eliminado exitosamente
   */
  router.delete('/clasificadores/:id', clasificadorController.eliminar);
};
