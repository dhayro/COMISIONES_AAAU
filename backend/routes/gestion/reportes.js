// Rutas de Reportes y sincronización de costos. Las registra routes/comisiones.js, que ya aplica la autenticación.
const comisionController = require('../../controllers/comisionController');
const transparenciaController = require('../../controllers/transparenciaController');
const alertasController = require('../../controllers/alertasController');
const controlViaticosController = require('../../controllers/controlViaticosController');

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

  // Portal de Transparencia: viáticos (JSON para la pantalla y Excel con el formato VC_VIATICOS_*)
  router.get('/reportes/transparencia/viaticos', transparenciaController.listarViaticos);
  router.get('/reportes/transparencia/viaticos-excel', transparenciaController.excelViaticos);
  router.get('/reportes/transparencia/sin-siaf-excel', transparenciaController.excelControlPosterior);
  router.post('/reportes/transparencia/enviados', transparenciaController.marcarEnviados);

  // Campana de la barra superior: comprobantes pendientes de validar (en el ámbito de trabajo)
  router.get('/alertas/comprobantes-por-validar', alertasController.comprobantesPorValidar);
  // Campana del usuario: comprobantes observados (rechazados) de sus propias rendiciones
  router.get('/alertas/mis-rendiciones-observadas', alertasController.misRendicionesObservadas);

  // Control de viáticos (admin: todo; administrativo: su ámbito). Tope diario S/ 320 en 23.2.1.2.2
  router.get('/reportes/control-viaticos', controlViaticosController.controlViaticos);
  router.put('/reportes/control-viaticos/rendicion/:id/reparto', controlViaticosController.definirReparto);
  router.post('/reportes/control-viaticos/rendicion/:id/solicitar-reparto', controlViaticosController.solicitarReparto);
  router.get('/reportes/control-viaticos/observaciones', controlViaticosController.observaciones);

  // Listado de emisiones de formato que son viáticos, por rango de fecha de emisión
  router.get('/reportes/emisiones-viaticos', transparenciaController.listarEmisionesViaticos);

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
