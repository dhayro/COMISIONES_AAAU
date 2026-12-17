// Metas presupuestales. Una meta puede asignarse a varios ámbitos (tabla meta_ambitos, migración 037).
// metas.ambito_id guarda el ámbito principal (primero de la lista) por compatibilidad.
const { pool } = require('../config/database');
const { enTransaccion } = require('../shared/transaccion');

const normalizarAmbitos = (datos) => {
  const lista = Array.isArray(datos.ambitos)
    ? datos.ambitos
    : (datos.ambito_id ? [datos.ambito_id] : []);
  return [...new Set(lista.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
};

const SELECT_META = `
  SELECT
    m.id,
    m.nombre,
    m.numero_meta,
    m.periodo,
    m.ambito_id,
    a.nombre_corto AS ambito_nombre,
    (SELECT GROUP_CONCAT(ma.ambito_id ORDER BY ma.ambito_id)
       FROM meta_ambitos ma WHERE ma.meta_id = m.id) AS ambitos_ids,
    (SELECT GROUP_CONCAT(x.nombre_corto ORDER BY x.nombre_corto SEPARATOR ', ')
       FROM meta_ambitos ma JOIN ambitos x ON x.id = ma.ambito_id WHERE ma.meta_id = m.id) AS ambitos_nombres,
    m.activo
  FROM metas m
  LEFT JOIN ambitos a ON m.ambito_id = a.id`;

class Meta {
  static async listar() {
    try {
      const [metas] = await pool.query(`${SELECT_META} WHERE m.activo = 1 ORDER BY m.nombre`);
      return metas;
    } catch (error) {
      throw new Error(`Error al listar metas: ${error.message}`);
    }
  }

  // Metas asignadas al ámbito (aunque el ámbito no sea el principal de la meta)
  static async listarPorAmbito(ambitoId) {
    try {
      const [metas] = await pool.query(
        `${SELECT_META}
         WHERE m.activo = 1
           AND m.id IN (SELECT meta_id FROM meta_ambitos WHERE ambito_id = ?)
         ORDER BY m.nombre`,
        [ambitoId]
      );
      return metas;
    } catch (error) {
      throw new Error(`Error al listar metas por ámbito: ${error.message}`);
    }
  }

  static async obtenerPorId(id) {
    try {
      const [metas] = await pool.query(`${SELECT_META} WHERE m.id = ?`, [id]);
      return metas.length > 0 ? metas[0] : null;
    } catch (error) {
      throw new Error(`Error al obtener meta: ${error.message}`);
    }
  }

  static async reemplazarAmbitos(conn, metaId, ambitoIds) {
    await conn.query('DELETE FROM meta_ambitos WHERE meta_id = ?', [metaId]);
    for (const ambitoId of ambitoIds) {
      await conn.query('INSERT INTO meta_ambitos (meta_id, ambito_id) VALUES (?, ?)', [metaId, ambitoId]);
    }
    await conn.query('UPDATE metas SET ambito_id = ? WHERE id = ?', [ambitoIds[0] || null, metaId]);
  }

  static async crear(datos) {
    try {
      const { nombre, numero_meta, periodo } = datos;
      const ambitos = normalizarAmbitos(datos);

      return await enTransaccion(async (conn) => {
        const [result] = await conn.query(
          'INSERT INTO metas (nombre, numero_meta, periodo, ambito_id, activo) VALUES (?, ?, ?, ?, 1)',
          [nombre, numero_meta, periodo, ambitos[0] || null]
        );
        await this.reemplazarAmbitos(conn, result.insertId, ambitos);
        return result.insertId;
      });
    } catch (error) {
      throw new Error(`Error al crear meta: ${error.message}`);
    }
  }

  static async actualizar(id, datos) {
    try {
      const { nombre, numero_meta, periodo } = datos;
      const updates = [];
      const values = [];

      if (nombre !== undefined) {
        updates.push('nombre = ?');
        values.push(nombre);
      }
      if (numero_meta !== undefined) {
        updates.push('numero_meta = ?');
        values.push(numero_meta);
      }
      if (periodo !== undefined) {
        updates.push('periodo = ?');
        values.push(periodo);
      }

      const cambiaAmbitos = datos.ambitos !== undefined || datos.ambito_id !== undefined;
      if (updates.length === 0 && !cambiaAmbitos) return null;

      await enTransaccion(async (conn) => {
        if (updates.length > 0) {
          await conn.query(`UPDATE metas SET ${updates.join(', ')} WHERE id = ?`, [...values, id]);
        }
        if (cambiaAmbitos) {
          await this.reemplazarAmbitos(conn, id, normalizarAmbitos(datos));
        }
      });

      return await this.obtenerPorId(id);
    } catch (error) {
      throw new Error(`Error al actualizar meta: ${error.message}`);
    }
  }

  static async eliminar(id) {
    try {
      const [result] = await pool.query(
        'UPDATE metas SET activo = 0 WHERE id = ?',
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      throw new Error(`Error al eliminar meta: ${error.message}`);
    }
  }
}

module.exports = Meta;
