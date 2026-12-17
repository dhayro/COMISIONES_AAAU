const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');

// Todas las rutas requieren autenticación
router.use(authMiddleware);

// Cada grupo de rutas vive en routes/gestion/ y se registra en el mismo orden que antes.
require('./gestion/ambitos')(router);
require('./gestion/clasificadores')(router);
require('./gestion/costosViaje')(router);
require('./gestion/usuarios')(router);
require('./gestion/comisiones')(router);
require('./gestion/reportes')(router);
require('./gestion/metas')(router);
require('./gestion/fuentesFinanciamiento')(router);
require('./gestion/cargos')(router);
require('./gestion/certificacionesCredito')(router);
require('./gestion/formatosEmisiones')(router);
require('./gestion/feriados')(router);
require('./gestion/papeletas')(router);

module.exports = router;
