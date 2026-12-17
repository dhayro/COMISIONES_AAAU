// Gestión de vehículos, asignaciones (vehículo + chofer) y combustibles para el módulo Papeletas.
const { respuestaError500 } = require('../shared/errores');
const Vehiculo = require('../models/Vehiculo');

const ROLES = ['admin', 'administrativo'];

// admin ve y gestiona todos los ámbitos; administrativo solo el suyo.
const ambitoFiltro = (req) => (req.user.rol === 'admin' ? null : req.user.ambito_id);

const conPermiso = (fn) => async (req, res) => {
  if (!ROLES.includes(req.user?.rol)) {
    return res.status(403).json({ error: 'Solo administración gestiona vehículos' });
  }
  try {
    return await fn(req, res);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ya existe un registro con esos datos' });
    if (error.status) return res.status(error.status).json({ error: error.message });
    return res.status(500).json(respuestaError500(error, 'Error interno del servidor', 'vehiculos'));
  }
};

const validarVehiculo = (req) => {
  const { placa, clase } = req.body;
  if (!placa || !String(placa).trim() || !clase || !String(clase).trim()) {
    throw Object.assign(new Error('Placa y clase son obligatorias'), { status: 400 });
  }
  const ambitoId = req.user.rol === 'admin' ? Number(req.body.ambito_id) : req.user.ambito_id;
  if (!ambitoId) throw Object.assign(new Error('Indique el ámbito del vehículo'), { status: 400 });
  return {
    ...req.body,
    placa: String(placa).trim().toUpperCase(),
    clase: String(clase).trim().toUpperCase(),
    marca: req.body.marca ? String(req.body.marca).trim().toUpperCase() : null,
    modelo: req.body.modelo ? String(req.body.modelo).trim().toUpperCase() : null,
    combustible_id: req.body.combustible_id ? Number(req.body.combustible_id) : null,
    lubricantes: [...new Set((Array.isArray(req.body.lubricantes) ? req.body.lubricantes : []).map(Number).filter(Boolean))],
    condicion: req.body.condicion ? String(req.body.condicion).trim().toUpperCase() : null,
    ambito_id: ambitoId,
  };
};

// El combustible del vehículo debe ser un COMBUSTIBLE vigente y sus lubricantes, LUBRICANTES vigentes
// (se aceptan los que ya tenía aunque luego se dieran de baja).
const validarProductosVehiculo = async (datos, actual = null) => {
  const vigentes = await Vehiculo.listarCombustibles({ soloActivos: true });
  const tipoDe = (id) => vigentes.find((c) => c.id === id)?.tipo;
  if (datos.combustible_id && datos.combustible_id !== actual?.combustible_id && tipoDe(datos.combustible_id) !== 'COMBUSTIBLE') {
    throw Object.assign(new Error('El combustible seleccionado no existe, fue dado de baja o es un lubricante'), { status: 400 });
  }
  const previos = actual ? await Vehiculo.lubricantesDe(actual.id) : [];
  if (datos.lubricantes.some((id) => !previos.includes(id) && tipoDe(id) !== 'LUBRICANTE')) {
    throw Object.assign(new Error('Algún lubricante seleccionado no existe, fue dado de baja o no es lubricante'), { status: 400 });
  }
};

const verificarAmbito = async (req, vehiculoId) => {
  const v = await Vehiculo.obtener(vehiculoId);
  if (!v) throw Object.assign(new Error('Vehículo no encontrado'), { status: 404 });
  if (req.user.rol !== 'admin' && v.ambito_id !== req.user.ambito_id) {
    throw Object.assign(new Error('El vehículo es de otro ámbito'), { status: 403 });
  }
  return v;
};

// Solo se listan los vehículos vigentes; eliminar es una baja lógica y crear la misma placa en el
// mismo ámbito reactiva el registro dado de baja (con los datos nuevos).
exports.listar = conPermiso(async (req, res) => {
  res.json(await Vehiculo.listar({ ambitoId: ambitoFiltro(req), soloActivos: true }));
});

exports.crear = conPermiso(async (req, res) => {
  const datos = validarVehiculo(req);
  const existente = await Vehiculo.obtenerPorPlaca(datos.placa, datos.ambito_id);
  if (existente?.activo) return res.status(409).json({ error: `Ya existe el vehículo ${existente.placa} en ese ámbito` });
  await validarProductosVehiculo(datos, existente ? await Vehiculo.obtener(existente.id) : null);
  if (existente) {
    await Vehiculo.actualizar(existente.id, datos);
    await Vehiculo.guardarLubricantes(existente.id, datos.lubricantes);
    return res.json({ success: true, id: existente.id, reactivado: true });
  }
  const id = await Vehiculo.crear(datos);
  await Vehiculo.guardarLubricantes(id, datos.lubricantes);
  return res.status(201).json({ success: true, id });
});

exports.actualizar = conPermiso(async (req, res) => {
  const id = Number(req.params.id);
  const actual = await verificarAmbito(req, id);
  if (!actual.activo) return res.status(404).json({ error: 'Vehículo no encontrado' });
  const datos = validarVehiculo(req);
  await validarProductosVehiculo(datos, actual);
  const existente = await Vehiculo.obtenerPorPlaca(datos.placa, datos.ambito_id);
  if (existente && existente.id !== id) {
    return res.status(409).json({
      error: existente.activo
        ? `Ya existe el vehículo ${existente.placa} en ese ámbito`
        : `${existente.placa} fue eliminado antes en ese ámbito: créelo con "Nuevo" para reactivarlo`,
    });
  }
  await Vehiculo.actualizar(id, datos);
  await Vehiculo.guardarLubricantes(id, datos.lubricantes);
  return res.json({ success: true });
});

exports.eliminar = conPermiso(async (req, res) => {
  const id = Number(req.params.id);
  await verificarAmbito(req, id);
  if (!(await Vehiculo.darDeBaja(id))) return res.status(404).json({ error: 'Vehículo no encontrado' });
  return res.json({ success: true });
});

exports.listarAsignaciones = conPermiso(async (req, res) => {
  res.json(await Vehiculo.listarAsignaciones({ ambitoId: ambitoFiltro(req) }));
});

// Choferes vigentes de un vehículo (con cuántas papeletas tiene cada uno).
exports.listarChoferesVehiculo = conPermiso(async (req, res) => {
  const vehiculoId = Number(req.params.id);
  await verificarAmbito(req, vehiculoId);
  res.json(await Vehiculo.listarAsignaciones({ vehiculoId, soloActivas: true }));
});

// Agregar un chofer: si ya estuvo asignado y se dio de baja, se reactiva esa misma asignación.
exports.crearAsignacion = conPermiso(async (req, res) => {
  const { vehiculo_id, chofer_id, fecha_asignacion } = req.body;
  if (!vehiculo_id || !chofer_id || !/^\d{4}-\d{2}-\d{2}$/.test(fecha_asignacion || '')) {
    return res.status(400).json({ error: 'Vehículo, chofer y fecha (YYYY-MM-DD) son obligatorios' });
  }
  const v = await verificarAmbito(req, Number(vehiculo_id));
  if (!v.activo) return res.status(404).json({ error: 'Vehículo no encontrado' });
  const previa = await Vehiculo.obtenerAsignacionDeChofer(Number(vehiculo_id), Number(chofer_id));
  if (previa?.activo) return res.status(409).json({ error: 'Ese chofer ya está asignado a este vehículo' });
  if (previa) {
    await Vehiculo.reactivarAsignacion(previa.id, fecha_asignacion);
    return res.json({ success: true, id: previa.id, reactivado: true });
  }
  const id = await Vehiculo.crearAsignacion({ vehiculo_id, chofer_id, fecha_asignacion }, req.user.id);
  return res.status(201).json({ success: true, id });
});

exports.quitarAsignacion = conPermiso(async (req, res) => {
  const asig = await Vehiculo.obtenerAsignacion(Number(req.params.id));
  if (!asig || !asig.activo) return res.status(404).json({ error: 'Asignación no encontrada' });
  await verificarAmbito(req, asig.vehiculo_id);
  const accion = await Vehiculo.quitarAsignacion(asig.id);
  return res.json({ success: true, accion });
});

exports.cambiarEstadoAsignacion = conPermiso(async (req, res) => {
  const asig = await Vehiculo.obtenerAsignacion(Number(req.params.id));
  if (!asig) return res.status(404).json({ error: 'Asignación no encontrada' });
  await verificarAmbito(req, asig.vehiculo_id);
  await Vehiculo.cambiarEstadoAsignacion(asig.id, Boolean(req.body.activo));
  return res.json({ success: true });
});

// Combustibles es un maestro: solo se listan los vigentes, eliminar es una baja lógica
// (los vales que ya lo usan lo conservan) y crear un nombre dado de baja lo reactiva.
exports.listarCombustibles = async (req, res) => {
  try {
    res.json(await Vehiculo.listarCombustibles({ soloActivos: true }));
  } catch (error) {
    res.status(500).json(respuestaError500(error, 'Error interno del servidor', 'combustibles'));
  }
};

const tipoPorNombre = (nombre) => (/ACEITE|LUBRIC|GRASA|REFRIGER|HIDRAUL|FRENO|VALVULINA/.test(nombre) ? 'LUBRICANTE' : 'COMBUSTIBLE');

const validarCombustible = (req) => {
  const nombre = String(req.body.nombre || '').trim().toUpperCase();
  if (!nombre) throw Object.assign(new Error('El nombre es obligatorio'), { status: 400 });
  // Sin tipo: al editar se conserva el que tenía; al crear se deduce del nombre (aceites, grasas… son lubricantes).
  const tipo = req.body.tipo ? String(req.body.tipo).toUpperCase() : null;
  if (tipo && !['COMBUSTIBLE', 'LUBRICANTE'].includes(tipo)) throw Object.assign(new Error('El tipo debe ser COMBUSTIBLE o LUBRICANTE'), { status: 400 });
  return { nombre, tipo, unidad_medida: String(req.body.unidad_medida || 'GALON').trim().toUpperCase() || 'GALON' };
};

exports.crearCombustible = conPermiso(async (req, res) => {
  const datos = validarCombustible(req);
  const existente = await Vehiculo.obtenerCombustiblePorNombre(datos.nombre);
  if (existente?.activo) return res.status(409).json({ error: `Ya existe el combustible ${existente.nombre}` });
  if (existente) {
    await Vehiculo.actualizarCombustible(existente.id, { ...datos, activo: true });
    return res.json({ success: true, id: existente.id, reactivado: true });
  }
  const id = await Vehiculo.crearCombustible({ ...datos, tipo: datos.tipo || tipoPorNombre(datos.nombre) });
  return res.status(201).json({ success: true, id });
});

exports.actualizarCombustible = conPermiso(async (req, res) => {
  const id = Number(req.params.id);
  const datos = validarCombustible(req);
  const existente = await Vehiculo.obtenerCombustiblePorNombre(datos.nombre);
  if (existente && existente.id !== id) {
    return res.status(409).json({
      error: existente.activo
        ? `Ya existe el combustible ${existente.nombre}`
        : `${existente.nombre} fue eliminado antes: créelo con "Nuevo combustible" para reactivarlo`,
    });
  }
  const ok = await Vehiculo.actualizarCombustible(id, { ...datos, activo: true }, { soloActivos: true });
  if (!ok) return res.status(404).json({ error: 'Combustible no encontrado' });
  return res.json({ success: true });
});

exports.eliminarCombustible = conPermiso(async (req, res) => {
  if (!(await Vehiculo.cambiarEstadoCombustible(Number(req.params.id), false))) {
    return res.status(404).json({ error: 'Combustible no encontrado' });
  }
  return res.json({ success: true });
});
