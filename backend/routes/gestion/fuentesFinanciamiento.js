// Rutas de Fuentes de financiamiento. Las registra routes/comisiones.js, que ya aplica la autenticación.
const fuenteFinanciamientoController = require('../../controllers/fuenteFinanciamientoController');

module.exports = (router) => {
  // ========== FUENTES DE FINANCIAMIENTO ==========
  /**
   * @swagger
   * /fuentes-financiamiento:
   *   get:
   *     summary: Listar todas las fuentes de financiamiento
   *     tags: [Fuentes de Financiamiento]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de fuentes de financiamiento
   */
  router.get('/fuentes-financiamiento', fuenteFinanciamientoController.obtenerFuentes);

  /**
   * @swagger
   * /fuentes-financiamiento/{id}:
   *   get:
   *     summary: Obtener una fuente de financiamiento por ID
   *     tags: [Fuentes de Financiamiento]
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
   *         description: Fuente de financiamiento encontrada
   *       404:
   *         description: Fuente no encontrada
   */
  router.get('/fuentes-financiamiento/:id', fuenteFinanciamientoController.obtenerFuentePorId);

  /**
   * @swagger
   * /fuentes-financiamiento:
   *   post:
   *     summary: Crear nueva fuente de financiamiento
   *     tags: [Fuentes de Financiamiento]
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
   *                 example: "Recursos Ordinarios"
   *               abreviatura:
   *                 type: string
   *                 example: "R.O"
   *               descripcion:
   *                 type: string
   *                 example: "Ingresos ordinarios del estado"
   *     responses:
   *       201:
   *         description: Fuente de financiamiento creada exitosamente
   *       400:
   *         description: Datos inválidos
   */
  router.post('/fuentes-financiamiento', fuenteFinanciamientoController.crearFuente);

  /**
   * @swagger
   * /fuentes-financiamiento/{id}:
   *   put:
   *     summary: Actualizar fuente de financiamiento
   *     tags: [Fuentes de Financiamiento]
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
   *               abreviatura:
   *                 type: string
   *               descripcion:
   *                 type: string
   *               activo:
   *                 type: boolean
   *     responses:
   *       200:
   *         description: Fuente de financiamiento actualizada
   *       404:
   *         description: Fuente no encontrada
   */
  router.put('/fuentes-financiamiento/:id', fuenteFinanciamientoController.actualizarFuente);

  /**
   * @swagger
   * /fuentes-financiamiento/{id}:
   *   delete:
   *     summary: Eliminar fuente de financiamiento
   *     tags: [Fuentes de Financiamiento]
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
   *         description: Fuente de financiamiento eliminada exitosamente
   *       404:
   *         description: Fuente no encontrada
   */
  router.delete('/fuentes-financiamiento/:id', fuenteFinanciamientoController.eliminarFuente);
};
