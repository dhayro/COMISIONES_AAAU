const Ambito = require('../models/Ambito');
const UserAmbito = require('../models/UserAmbito');
const AmbitoAutorizador = require('../models/AmbitoAutorizador');
const { respuestaError500 } = require('../shared/errores');

exports.listar = async (req, res) => {
  try {
    const ambitos = await Ambito.listar();
    res.json(ambitos);
  } catch (error) {
    res.status(500).json(respuestaError500(error));
  }
};

exports.obtener = async (req, res) => {
  try {
    const { id } = req.params;
    const ambito = await Ambito.obtenerPorId(id);

    if (!ambito) {
      return res.status(404).json({ error: 'Ámbito no encontrado' });
    }

    res.json(ambito);
  } catch (error) {
    res.status(500).json(respuestaError500(error));
  }
};

exports.listarAAAs = async (req, res) => {
  try {
    const aaas = await Ambito.listarAAAs();
    res.json(aaas);
  } catch (error) {
    res.status(500).json(respuestaError500(error));
  }
};

exports.listarALAsPorAAA = async (req, res) => {
  try {
    const { aaa_id } = req.params;
    const alas = await Ambito.listarALAsPorAAA(aaa_id);
    res.json(alas);
  } catch (error) {
    res.status(500).json(respuestaError500(error));
  }
};

exports.crear = async (req, res) => {
  try {
    const { nombre_corto, nombre_largo, dependencia_id, codigo, direccion, telefono } = req.body;

    if (!nombre_corto || !nombre_largo) {
      return res.status(400).json({ error: 'Nombre corto y nombre largo son requeridos' });
    }
    if (codigo && !/^\d{3}$/.test(codigo)) {
      return res.status(400).json({ error: 'El código debe tener 3 dígitos (ej. 102)' });
    }
    const id = await Ambito.crear({
      nombre_corto,
      nombre_largo,
      dependencia_id,
      codigo,
      direccion,
      telefono
    });
    
    res.status(201).json({
      mensaje: 'Ámbito creado exitosamente',
      id,
      nombre_corto,
      nombre_largo,
      dependencia_id
    });
  } catch (error) {
    res.status(500).json(respuestaError500(error));
  }
};

exports.actualizar = async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre_corto, nombre_largo, dependencia_id, codigo, direccion, telefono } = req.body;

    if (!nombre_corto || !nombre_largo) {
      return res.status(400).json({ error: 'Nombre corto y nombre largo son requeridos' });
    }
    if (codigo && !/^\d{3}$/.test(codigo)) {
      return res.status(400).json({ error: 'El código debe tener 3 dígitos (ej. 102)' });
    }

    const ambitoExistente = await Ambito.obtenerPorId(id);
    if (!ambitoExistente) {
      return res.status(404).json({ error: 'Ámbito no encontrado' });
    }

    await Ambito.actualizar(id, {
      nombre_corto,
      nombre_largo,
      dependencia_id,
      codigo,
      direccion,
      telefono,
    });

    res.json({
      mensaje: 'Ámbito actualizado exitosamente',
      id,
      nombre_corto,
      nombre_largo,
      dependencia_id
    });
  } catch (error) {
    res.status(500).json(respuestaError500(error));
  }
};

exports.eliminar = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Verificar si el ámbito existe
    const ambitoExistente = await Ambito.obtenerPorId(id);
    if (!ambitoExistente) {
      return res.status(404).json({ error: 'Ámbito no encontrado' });
    }

    // Verificar si tiene ALAs dependientes
    const countALAs = await Ambito.verificarDependencias(id);
    if (countALAs > 0) {
      return res.status(400).json({ 
        error: `No se puede eliminar este ámbito porque tiene ${countALAs} ALA(s) asociada(s). Primero debe eliminar o reasignar las ALAs.`
      });
    }

    const eliminado = await Ambito.eliminar(id);

    if (!eliminado) {
      return res.status(404).json({ error: 'Ámbito no encontrado' });
    }

    res.json({ mensaje: 'Ámbito eliminado exitosamente' });
  } catch (error) {
    res.status(500).json(respuestaError500(error));
  }
};

// Personal de un ámbito (usuarios que pertenecen a él), para elegir el autorizador.
exports.personal = async (req, res) => {
  try {
    res.json(await UserAmbito.personalDeAmbito(req.params.id));
  } catch (error) {
    res.status(500).json({ error: 'Error al listar el personal del ámbito' });
  }
};

// Historial de autorizadores de viáticos del ámbito
exports.listarAutorizadores = async (req, res) => {
  try {
    res.json(await AmbitoAutorizador.listar(req.params.id));
  } catch (error) {
    res.status(500).json({ error: 'Error al listar autorizadores' });
  }
};

exports.agregarAutorizador = async (req, res) => {
  try {
    const { user_id, fecha_inicio } = req.body || {};
    if (!user_id || !/^\d{4}-\d{2}-\d{2}$/.test(fecha_inicio || '')) {
      return res.status(400).json({ error: 'Indique la persona y la fecha de inicio (AAAA-MM-DD)' });
    }
    const id = await AmbitoAutorizador.agregar(req.params.id, Number(user_id), fecha_inicio);
    res.status(201).json({ mensaje: 'Autorizador registrado', id });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    res.status(500).json({ error: 'Error al registrar el autorizador' });
  }
};

exports.quitarAutorizador = async (req, res) => {
  try {
    await AmbitoAutorizador.quitarUltimo(req.params.id, req.params.autorizadorId);
    res.json({ mensaje: 'Autorizador quitado; el anterior vuelve a quedar vigente' });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    res.status(500).json({ error: 'Error al quitar el autorizador' });
  }
};
