// Vehículos, asignaciones (vehículo + chofer) y catálogo de combustibles del módulo Papeletas.
const { pool } = require('../config/database');

const Vehiculo = {
  // ===== VEHÍCULOS =====
  async listar({ ambitoId = null, soloActivos = false } = {}) {
    const condiciones = [];
    const valores = [];
    if (ambitoId) {
      condiciones.push('v.ambito_id = ?');
      valores.push(ambitoId);
    }
    if (soloActivos) condiciones.push('v.activo = 1');
    const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const [filas] = await pool.query(
      `SELECT v.*, a.nombre_corto AS ambito_nombre, c.nombre AS combustible_nombre,
              (SELECT GROUP_CONCAT(vl.combustible_id ORDER BY l.nombre) FROM vehiculo_lubricantes vl
                 JOIN combustibles l ON l.id = vl.combustible_id WHERE vl.vehiculo_id = v.id) AS lubricantes_ids,
              (SELECT GROUP_CONCAT(l.nombre ORDER BY l.nombre SEPARATOR ', ') FROM vehiculo_lubricantes vl
                 JOIN combustibles l ON l.id = vl.combustible_id WHERE vl.vehiculo_id = v.id) AS lubricantes_nombres,
              (SELECT COUNT(*) FROM vehiculo_asignaciones va WHERE va.vehiculo_id = v.id AND va.activo = 1) AS choferes
         FROM vehiculos v
         JOIN ambitos a ON a.id = v.ambito_id
         LEFT JOIN combustibles c ON c.id = v.combustible_id
         ${where}
        ORDER BY v.activo DESC, v.placa`,
      valores
    );
    return filas;
  },

  async obtener(id) {
    const [filas] = await pool.query('SELECT * FROM vehiculos WHERE id = ?', [id]);
    return filas[0] || null;
  },

  // La placa es única por ámbito, esté activa o dada de baja.
  async obtenerPorPlaca(placa, ambitoId) {
    const [filas] = await pool.query('SELECT id, placa, activo FROM vehiculos WHERE placa = ? AND ambito_id = ?', [placa, ambitoId]);
    return filas[0] || null;
  },

  async crear({ placa, clase, marca, modelo, condicion, ambito_id, combustible_id }) {
    const [r] = await pool.query(
      `INSERT INTO vehiculos (placa, clase, marca, modelo, condicion, combustible_id, ambito_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [placa, clase, marca || null, modelo || null, condicion || null, combustible_id || null, ambito_id]
    );
    return r.insertId;
  },

  // Al editar o reactivar, el vehículo queda activo (el estado solo cambia al eliminar).
  async actualizar(id, { placa, clase, marca, modelo, condicion, ambito_id, combustible_id }) {
    const [r] = await pool.query(
      `UPDATE vehiculos
          SET placa = ?, clase = ?, marca = ?, modelo = ?, condicion = ?, combustible_id = ?, ambito_id = ?, activo = 1
        WHERE id = ?`,
      [placa, clase, marca || null, modelo || null, condicion || null, combustible_id || null, ambito_id, id]
    );
    return r.affectedRows > 0;
  },

  // Reemplaza la lista de lubricantes que el vehículo puede pedir en sus vales.
  async guardarLubricantes(id, ids) {
    await pool.query('DELETE FROM vehiculo_lubricantes WHERE vehiculo_id = ?', [id]);
    if (ids.length) {
      await pool.query('INSERT INTO vehiculo_lubricantes (vehiculo_id, combustible_id) VALUES ?', [ids.map((c) => [id, c])]);
    }
  },

  async lubricantesDe(id) {
    const [filas] = await pool.query('SELECT combustible_id FROM vehiculo_lubricantes WHERE vehiculo_id = ?', [id]);
    return filas.map((f) => f.combustible_id);
  },

  // Eliminar es una baja lógica: las papeletas que ya lo usan lo conservan.
  async darDeBaja(id) {
    const [r] = await pool.query('UPDATE vehiculos SET activo = 0 WHERE id = ? AND activo = 1', [id]);
    return r.affectedRows > 0;
  },

  // ===== ASIGNACIONES =====
  async listarAsignaciones({ ambitoId = null, soloActivas = false, vehiculoId = null } = {}) {
    const condiciones = [];
    const valores = [];
    if (ambitoId) {
      condiciones.push('v.ambito_id = ?');
      valores.push(ambitoId);
    }
    if (vehiculoId) {
      condiciones.push('va.vehiculo_id = ?');
      valores.push(vehiculoId);
    }
    if (soloActivas) condiciones.push('va.activo = 1 AND v.activo = 1');
    const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const [filas] = await pool.query(
      `SELECT va.id, va.vehiculo_id, va.chofer_id, DATE_FORMAT(va.fecha_asignacion, '%Y-%m-%d') AS fecha_asignacion,
              va.activo, v.placa, v.clase, v.marca, v.modelo, v.ambito_id, v.combustible_id,
              u.nombre AS chofer_nombre, u.username AS chofer_usuario, a.nombre_corto AS ambito_nombre,
              (SELECT COUNT(*) FROM papeletas_salida p WHERE p.asignacion_id = va.id) AS papeletas
         FROM vehiculo_asignaciones va
         JOIN vehiculos v ON v.id = va.vehiculo_id
         JOIN users u ON u.id = va.chofer_id
         JOIN ambitos a ON a.id = v.ambito_id
         ${where}
        ORDER BY va.activo DESC, v.placa, u.nombre`,
      valores
    );
    return filas;
  },

  async obtenerAsignacion(id) {
    const [filas] = await pool.query(
      `SELECT va.*, v.placa, v.clase, v.marca, v.modelo, v.ambito_id, u.nombre AS chofer_nombre
         FROM vehiculo_asignaciones va
         JOIN vehiculos v ON v.id = va.vehiculo_id
         JOIN users u ON u.id = va.chofer_id
        WHERE va.id = ?`,
      [id]
    );
    return filas[0] || null;
  },

  async crearAsignacion({ vehiculo_id, chofer_id, fecha_asignacion }, creadoPor) {
    const [r] = await pool.query(
      `INSERT INTO vehiculo_asignaciones (vehiculo_id, chofer_id, fecha_asignacion, creado_por)
       VALUES (?, ?, ?, ?)`,
      [vehiculo_id, chofer_id, fecha_asignacion, creadoPor]
    );
    return r.insertId;
  },

  async obtenerAsignacionDeChofer(vehiculoId, choferId) {
    const [filas] = await pool.query(
      'SELECT id, activo FROM vehiculo_asignaciones WHERE vehiculo_id = ? AND chofer_id = ? ORDER BY activo DESC, id DESC LIMIT 1',
      [vehiculoId, choferId]
    );
    return filas[0] || null;
  },

  async reactivarAsignacion(id, fecha) {
    await pool.query('UPDATE vehiculo_asignaciones SET activo = 1, fecha_asignacion = ? WHERE id = ?', [fecha, id]);
  },

  // Quitar un chofer: si ya tiene papeletas se da de baja (las papeletas lo conservan); si no, se borra.
  async quitarAsignacion(id) {
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM papeletas_salida WHERE asignacion_id = ?', [id]);
    if (n) {
      await pool.query('UPDATE vehiculo_asignaciones SET activo = 0 WHERE id = ?', [id]);
      return 'baja';
    }
    await pool.query('DELETE FROM vehiculo_asignaciones WHERE id = ?', [id]);
    return 'eliminada';
  },

  async cambiarEstadoAsignacion(id, activo) {
    const [r] = await pool.query('UPDATE vehiculo_asignaciones SET activo = ? WHERE id = ?', [activo ? 1 : 0, id]);
    return r.affectedRows > 0;
  },

  // ===== COMBUSTIBLES =====
  async listarCombustibles({ soloActivos = false } = {}) {
    const [filas] = await pool.query(
      `SELECT * FROM combustibles ${soloActivos ? 'WHERE activo = 1' : ''} ORDER BY nombre`
    );
    return filas;
  },

  async crearCombustible({ nombre, tipo, unidad_medida }) {
    const [r] = await pool.query('INSERT INTO combustibles (nombre, tipo, unidad_medida) VALUES (?, ?, ?)', [
      nombre,
      tipo || 'COMBUSTIBLE',
      unidad_medida || 'GALON',
    ]);
    return r.insertId;
  },

  async cambiarEstadoCombustible(id, activo) {
    const [r] = await pool.query('UPDATE combustibles SET activo = ? WHERE id = ?', [activo ? 1 : 0, id]);
    return r.affectedRows > 0;
  },

  async actualizarCombustible(id, { nombre, tipo, unidad_medida, activo }, { soloActivos = false } = {}) {
    const [r] = await pool.query(
      `UPDATE combustibles SET nombre = ?, tipo = COALESCE(?, tipo), unidad_medida = ?, activo = ? WHERE id = ? ${soloActivos ? 'AND activo = 1' : ''}`,
      [nombre, tipo || null, unidad_medida || 'GALON', activo ? 1 : 0, id]
    );
    return r.affectedRows > 0;
  },

  // El nombre es único (sin distinguir mayúsculas), esté vigente o dado de baja.
  async obtenerCombustiblePorNombre(nombre) {
    const [filas] = await pool.query('SELECT id, nombre, activo FROM combustibles WHERE nombre = ?', [nombre]);
    return filas[0] || null;
  },
};

module.exports = Vehiculo;
