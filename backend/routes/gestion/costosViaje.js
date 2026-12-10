// Rutas de Costos de viaje. Las registra routes/comisiones.js, que ya aplica la autenticación.
const costoViajeController = require('../../controllers/costoViajeController');

module.exports = (router) => {
  // ========== COSTOS DE VIAJE ==========
  /**
   * @swagger
   * /costos-viaje:
   *   get:
   *     summary: Listar todos los costos de viaje
   *     tags: [Costos de Viaje]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de costos de viaje
   */
  router.get('/costos-viaje', costoViajeController.listar);

  /**
   * @swagger
   * /costos-viaje/{id}:
   *   get:
   *     summary: Obtener un costo de viaje por ID
   *     tags: [Costos de Viaje]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         schema:
   *           type: integer
   *         required: true
   *         description: ID del costo de viaje
   *     responses:
   *       200:
   *         description: Detalles del costo de viaje
   *       404:
   *         description: Costo de viaje no encontrado
   */
  router.get('/costos-viaje/:id', costoViajeController.obtener);

  /**
   * @swagger
   * /costos-viaje:
   *   post:
   *     summary: Crear un nuevo costo de viaje
   *     tags: [Costos de Viaje]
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
   *               - costo
   *             properties:
   *               nombre:
   *                 type: string
   *                 example: "Dentro del ámbito"
   *               costo:
   *                 type: number
   *                 example: 220.00
   *     responses:
   *       201:
   *         description: Costo de viaje creado exitosamente
   *       400:
   *         description: Nombre y costo son requeridos
   */
  router.post('/costos-viaje', costoViajeController.crear);

  /**
   * @swagger
   * /costos-viaje/{id}:
   *   put:
   *     summary: Actualizar un costo de viaje
   *     tags: [Costos de Viaje]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         schema:
   *           type: integer
   *         required: true
   *         description: ID del costo de viaje
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - nombre
   *               - costo
   *             properties:
   *               nombre:
   *                 type: string
   *                 example: "Dentro del ámbito"
   *               costo:
   *                 type: number
   *                 example: 220.00
   *     responses:
   *       200:
   *         description: Costo de viaje actualizado exitosamente
   *       400:
   *         description: Nombre y costo son requeridos
   *       404:
   *         description: Costo de viaje no encontrado
   */
  router.put('/costos-viaje/:id', costoViajeController.actualizar);

  /**
   * @swagger
   * /costos-viaje/{id}:
   *   delete:
   *     summary: Eliminar un costo de viaje
   *     tags: [Costos de Viaje]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         schema:
   *           type: integer
   *         required: true
   *         description: ID del costo de viaje
   *     responses:
   *       200:
   *         description: Costo de viaje eliminado exitosamente
   */
  router.delete('/costos-viaje/:id', costoViajeController.eliminar);
};
