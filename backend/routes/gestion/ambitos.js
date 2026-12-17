// Rutas de Ámbitos. Las registra routes/comisiones.js, que ya aplica la autenticación.
const ambitoController = require('../../controllers/ambitoController');

module.exports = (router) => {
  // ========== AMBITOS ==========
  /**
   * @swagger
   * /ambitos:
   *   get:
   *     summary: Listar todos los ámbitos activos
   *     tags: [Ámbitos]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de ámbitos
   */
  router.get('/ambitos', ambitoController.listar);
  router.get('/ambitos/:id/personal', ambitoController.personal);
  router.get('/ambitos/:id/autorizadores', ambitoController.listarAutorizadores);
  router.post('/ambitos/:id/autorizadores', ambitoController.agregarAutorizador);
  router.delete('/ambitos/:id/autorizadores/:autorizadorId', ambitoController.quitarAutorizador);

  /**
   * @swagger
   * /ambitos/{id}:
   *   get:
   *     summary: Obtener ámbito por ID
   *     tags: [Ámbitos]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID del ámbito a obtener
   *     responses:
   *       200:
   *         description: Datos del ámbito encontrado
   *       404:
   *         description: Ámbito no encontrado
   */
  router.get('/ambitos/:id', ambitoController.obtener);

  /**
   * @swagger
   * /ambitos:
   *   post:
   *     summary: Crear nuevo ámbito (AAA o ALA)
   *     tags: [Ámbitos]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - nombre_corto
   *               - nombre_largo
   *             properties:
   *               nombre_corto:
   *                 type: string
   *                 example: "AAA UCAYALI"
   *               nombre_largo:
   *                 type: string
   *                 example: "Autoridad Administrativa del Agua Ucayali"
   *               dependencia_id:
   *                 type: integer
   *                 nullable: true
   *                 example: null
   *                 description: "ID de la AAA padre (NULL para AAAs, requerido para ALAs)"
   *     responses:
   *       201:
   *         description: Ámbito creado exitosamente
   *       400:
   *         description: Campos requeridos faltantes
   */
  router.post('/ambitos', ambitoController.crear);

  /**
   * @swagger
   * /ambitos/{id}:
   *   put:
   *     summary: Actualizar ámbito (AAA o ALA)
   *     tags: [Ámbitos]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID del ámbito a actualizar
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required:
   *               - nombre_corto
   *               - nombre_largo
   *             properties:
   *               nombre_corto:
   *                 type: string
   *                 example: "AAA UCAYALI"
   *               nombre_largo:
   *                 type: string
   *                 example: "Autoridad Administrativa del Agua Ucayali Actualizada"
   *               dependencia_id:
   *                 type: integer
   *                 nullable: true
   *                 description: "ID de la AAA padre (NULL para AAAs, requerido para ALAs)"
   *     responses:
   *       200:
   *         description: Ámbito actualizado exitosamente
   *       400:
   *         description: Campos requeridos faltantes
   *       404:
   *         description: Ámbito no encontrado
   */
  router.put('/ambitos/:id', ambitoController.actualizar);

  /**
   * @swagger
   * /ambitos/{id}:
   *   delete:
   *     summary: Eliminar ámbito
   *     tags: [Ámbitos]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID del ámbito a eliminar
   *     responses:
   *       200:
   *         description: Ámbito eliminado exitosamente
   *       404:
   *         description: Ámbito no encontrado
   */
  router.delete('/ambitos/:id', ambitoController.eliminar);

  /**
   * @swagger
   * /ambitos/aaas:
   *   get:
   *     summary: Listar todas las Autoridades Administrativas (AAAs)
   *     tags: [Ámbitos]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de AAAs
   */
  router.get('/ambitos/aaas', ambitoController.listarAAAs);

  /**
   * @swagger
   * /ambitos/aaa/{aaa_id}/alas:
   *   get:
   *     summary: Listar Autoridades Locales (ALAs) de una AAA específica
   *     tags: [Ámbitos]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: aaa_id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID de la Autoridad Administrativa (AAA)
   *     responses:
   *       200:
   *         description: Lista de ALAs dependientes de la AAA
   *       404:
   *         description: AAA no encontrada
   */
  router.get('/ambitos/aaa/:aaa_id/alas', ambitoController.listarALAsPorAAA);
};
