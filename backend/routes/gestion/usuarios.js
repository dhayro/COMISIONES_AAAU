// Rutas de Usuarios. Las registra routes/comisiones.js, que ya aplica la autenticación.
const userController = require('../../controllers/userController');

module.exports = (router) => {
  // ========== USUARIOS ==========
  /**
   * @swagger
   * /usuarios/activos:
   *   get:
   *     summary: Listar todos los usuarios activos
   *     tags: [Usuarios]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de usuarios activos del sistema
   */
  router.get('/usuarios/activos', userController.listarActivos);

  /**
   * @swagger
   * /usuarios:
   *   get:
   *     summary: Listar todos los usuarios
   *     tags: [Usuarios]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Lista de todos los usuarios
   */
  router.get('/usuarios', userController.listar);

  /**
   * @swagger
   * /usuarios:
   *   post:
   *     summary: Crear nuevo usuario
   *     tags: [Usuarios]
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
   *               correo:
   *                 type: string
   *               rol:
   *                 type: string
   *     responses:
   *       201:
   *         description: Usuario creado exitosamente
   *       400:
   *         description: Faltan campos requeridos
   */
  router.post('/usuarios', userController.crear);

  /**
   * @swagger
   * /usuarios/{id}:
   *   put:
   *     summary: Actualizar usuario
   *     tags: [Usuarios]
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
   *               correo:
   *                 type: string
   *               rol:
   *                 type: string
   *     responses:
   *       200:
   *         description: Usuario actualizado exitosamente
   *       404:
   *         description: Usuario no encontrado
   */
  router.put('/usuarios/:id', userController.actualizar);

  /**
   * @swagger
   * /usuarios/{id}/toggle:
   *   patch:
   *     summary: Activar o desactivar usuario
   *     tags: [Usuarios]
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
   *               activo:
   *                 type: boolean
   *     responses:
   *       200:
   *         description: Estado del usuario actualizado
   *       404:
   *         description: Usuario no encontrado
   */
  router.patch('/usuarios/:id/toggle', userController.activarDesactivar);

  /**
   * @swagger
   * /usuarios/{id}:
   *   delete:
   *     summary: Eliminar usuario
   *     tags: [Usuarios]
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
   *         description: Usuario eliminado exitosamente
   *       404:
   *         description: Usuario no encontrado
   */
  router.delete('/usuarios/:id', userController.eliminar);

  /**
   * @swagger
   * /usuarios/{id}/resetear-password:
   *   post:
   *     summary: Resetear contraseña del usuario a Autoridad1
   *     tags: [Usuarios]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID del usuario
   *     responses:
   *       200:
   *         description: Contraseña reseteada exitosamente
   *       404:
   *         description: Usuario no encontrado
   */
  router.post('/usuarios/:id/resetear-password', userController.resetearPassword);

  /**
   * @swagger
   * /usuarios/{id}:
   *   get:
   *     summary: Obtener usuario por ID
   *     tags: [Usuarios]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: integer
   *         description: ID del usuario a obtener
   *     responses:
   *       200:
   *         description: Datos del usuario
   *       404:
   *         description: Usuario no encontrado
   */
  router.get('/usuarios/:id', userController.obtener);
};
