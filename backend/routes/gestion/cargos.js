// Rutas de Cargos. Las registra routes/comisiones.js, que ya aplica la autenticación.
const cargoController = require('../../controllers/cargoController');

module.exports = (router) => {
  // ========== CARGOS ==========
  /**
   * @swagger
   * /cargos:
   *   get:
   *     summary: Listar todos los cargos
   *     tags: [Cargos]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de cargos
   */
  router.get('/cargos', cargoController.obtenerCargos);

  /**
   * @swagger
   * /cargos/{id}:
   *   get:
   *     summary: Obtener un cargo por ID
   *     tags: [Cargos]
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
   *         description: Cargo encontrado
   *       404:
   *         description: Cargo no encontrado
   */
  router.get('/cargos/:id', cargoController.obtenerCargoPorId);

  /**
   * @swagger
   * /cargos:
   *   post:
   *     summary: Crear nuevo cargo
   *     tags: [Cargos]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               nombre:
   *                 type: string
   *                 example: "Gerente"
   *     responses:
   *       201:
   *         description: Cargo creado exitosamente
   *       400:
   *         description: Datos inválidos
   */
  router.post('/cargos', cargoController.crearCargo);

  /**
   * @swagger
   * /cargos/{id}:
   *   put:
   *     summary: Actualizar cargo
   *     tags: [Cargos]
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
   *               activo:
   *                 type: boolean
   *     responses:
   *       200:
   *         description: Cargo actualizado
   *       404:
   *         description: Cargo no encontrado
   */
  router.put('/cargos/:id', cargoController.actualizarCargo);

  /**
   * @swagger
   * /cargos/{id}:
   *   delete:
   *     summary: Eliminar cargo
   *     tags: [Cargos]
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
   *         description: Cargo eliminado exitosamente
   *       404:
   *         description: Cargo no encontrado
   */
  router.delete('/cargos/:id', cargoController.eliminarCargo);
};
