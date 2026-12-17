// Rutas del módulo Papeletas de Salida de Vehículos. Las registra routes/comisiones.js,
// que ya aplica la autenticación.
const papeleta = require('../../controllers/papeletaController');
const vehiculo = require('../../controllers/vehiculoController');
const correlativo = require('../../controllers/papeletaCorrelativoController');

module.exports = (router) => {
  // Catálogos de gestión
  router.get('/vehiculos', vehiculo.listar);
  router.post('/vehiculos', vehiculo.crear);
  router.get('/vehiculos/asignaciones', vehiculo.listarAsignaciones);
  router.post('/vehiculos/asignaciones', vehiculo.crearAsignacion);
  router.patch('/vehiculos/asignaciones/:id/estado', vehiculo.cambiarEstadoAsignacion);
  router.delete('/vehiculos/asignaciones/:id', vehiculo.quitarAsignacion);
  router.get('/vehiculos/:id/choferes', vehiculo.listarChoferesVehiculo);
  router.put('/vehiculos/:id', vehiculo.actualizar);
  router.delete('/vehiculos/:id', vehiculo.eliminar);
  router.get('/combustibles', vehiculo.listarCombustibles);
  router.post('/combustibles', vehiculo.crearCombustible);
  router.put('/combustibles/:id', vehiculo.actualizarCombustible);
  router.delete('/combustibles/:id', vehiculo.eliminarCombustible);

  // Papeletas (las rutas fijas van antes de /papeletas/:id)
  router.get('/papeletas', papeleta.listar);
  router.get('/papeletas/catalogos', papeleta.catalogos);
  router.get('/papeletas/correlativos', correlativo.listar);
  router.put('/papeletas/correlativos', correlativo.establecer);
  router.get('/papeletas/reportes/parte-diario', papeleta.parteDiario);
  router.get('/papeletas/reportes/anexos-combustible', papeleta.anexosCombustible);
  router.get('/papeletas/reportes/combustible-excel', papeleta.excelCombustible);
  router.post('/papeletas', papeleta.crear);
  router.get('/papeletas/:id', papeleta.obtener);
  router.put('/papeletas/:id', papeleta.actualizar);
  router.post('/papeletas/:id/anular', papeleta.anular);
  router.post('/papeletas/:id/movimiento', papeleta.movimiento);
  router.get('/papeletas/:id/km-continuidad', papeleta.kmContinuidad);
  router.get('/papeletas/:id/rendicion', papeleta.obtenerRendicion);
  router.put('/papeletas/:id/rendicion', papeleta.guardarRendicion);
  router.post('/papeletas/:id/vale', papeleta.crearVale);
  router.put('/papeletas/:id/vale', papeleta.actualizarVale);
  router.put('/papeletas/:id/vale/consumo', papeleta.registrarConsumo);
  router.get('/papeletas/:id/pdf', papeleta.pdfPapeleta);
  router.get('/papeletas/:id/vale/pdf', papeleta.pdfVale);
};
