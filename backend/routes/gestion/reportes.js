// Rutas de Reportes y sincronización de costos. Las registra routes/comisiones.js, que ya aplica la autenticación.
const comisionController = require('../../controllers/comisionController');

module.exports = (router) => {
  // ========== REPORTES ==========
  /**
   * @swagger
   * /reportes/presupuestos:
   *   get:
   *     summary: Obtener reporte de presupuestos asignados en un rango de fechas
   *     tags: [Reportes]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: fechaInicio
   *         required: true
   *         schema:
   *           type: string
   *           format: date
   *         description: Fecha inicio (YYYY-MM-DD)
   *       - in: query
   *         name: fechaFin
   *         required: true
   *         schema:
   *           type: string
   *           format: date
   *         description: Fecha fin (YYYY-MM-DD)
   *     responses:
   *       200:
   *         description: Lista de comisiones con presupuesto asignado
   */
  router.get('/reportes/presupuestos', comisionController.obtenerReportePresupuestos);

  /**
   * @route GET /reportes/presupuestos-pendientes
   * @description Obtener reporte de presupuestos PENDIENTES
   * @query {string} fechaInicio - Fecha inicio (YYYY-MM-DD)
   * @query {string} fechaFin - Fecha fin (YYYY-MM-DD)
   * @returns {Object} Reporte con comisiones sin presupuesto asignado
   */
  router.get('/reportes/presupuestos-pendientes', comisionController.obtenerReportePresupuestosPendientes);

  /**
   * @route GET /reportes/presupuestos-asignados
   * @description Obtener reporte de comisiones CON PRESUPUESTO ASIGNADO
   * @query {string} fechaInicio - Fecha inicio (YYYY-MM-DD)
   * @query {string} fechaFin - Fecha fin (YYYY-MM-DD)
   * @returns {Object} Reporte con comisiones con presupuesto asignado
   */
  router.get('/reportes/presupuestos-asignados', comisionController.obtenerReportePresupuestosAsignados);

  /**
   * @route POST /admin/sincronizar-costos
   * @description Sincronizar costos totales de todas las comisiones
   * @security bearerAuth
   * @returns {Object} Resumen de sincronización
   */
  router.post('/admin/sincronizar-costos', comisionController.sincronizarCostosTotales);
};
