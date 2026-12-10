// Rutas de Feriados. Las registra routes/comisiones.js, que ya aplica la autenticación.
const feriadoController = require('../../controllers/feriadoController');

module.exports = (router) => {
  router.get('/feriados', feriadoController.listar);
  router.post('/feriados', feriadoController.crear);
  router.delete('/feriados/:fecha', feriadoController.eliminar);
};
