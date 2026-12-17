// Historial de autorizadores de viáticos por ámbito.
// Regla: cada autorizador vale desde su fecha de inicio. Al registrar uno nuevo, el anterior queda con
// fin = día anterior al nuevo inicio, y el nuevo queda abierto (fin NULL). Solo se puede quitar el último.
const { pool } = require('../config/database');
const UserAmbito = require('./UserAmbito');

const errorNegocio = (mensaje, status) => Object.assign(new Error(mensaje), { status });

const AmbitoAutorizador = {
  async listar(ambitoId) {
    const [filas] = await pool.query(
      `SELECT aa.id, aa.user_id, u.nombre,
              DATE_FORMAT(aa.fecha_inicio, '%Y-%m-%d') AS fecha_inicio,
              DATE_FORMAT(aa.fecha_fin, '%Y-%m-%d') AS fecha_fin
         FROM ambito_autorizadores aa
         JOIN users u ON u.id = aa.user_id
        WHERE aa.ambito_id = ?
        ORDER BY aa.fecha_inicio DESC, aa.id DESC`,
      [ambitoId]
    );
    return filas;
  },

  // Registra un nuevo autorizador desde fechaInicio (YYYY-MM-DD).
  async agregar(ambitoId, userId, fechaInicio) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      if (!(await UserAmbito.pertenece(userId, ambitoId, conn))) {
        throw errorNegocio('El autorizador debe ser personal de este ámbito', 400);
      }
      const [[ultimo]] = await conn.query(
        `SELECT id, DATE_FORMAT(fecha_inicio, '%Y-%m-%d') AS fecha_inicio FROM ambito_autorizadores
          WHERE ambito_id = ? ORDER BY fecha_inicio DESC, id DESC LIMIT 1 FOR UPDATE`,
        [ambitoId]
      );
      if (ultimo && fechaInicio <= ultimo.fecha_inicio) {
        throw errorNegocio('La fecha de inicio debe ser posterior a la del autorizador anterior', 400);
      }
      if (ultimo) {
        await conn.query(
          'UPDATE ambito_autorizadores SET fecha_fin = DATE_SUB(?, INTERVAL 1 DAY) WHERE id = ?',
          [fechaInicio, ultimo.id]
        );
      }
      const [r] = await conn.query(
        'INSERT INTO ambito_autorizadores (ambito_id, user_id, fecha_inicio, fecha_fin) VALUES (?, ?, ?, NULL)',
        [ambitoId, userId, fechaInicio]
      );
      await conn.commit();
      return r.insertId;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },

  // Quita el último autorizador; el anterior vuelve a quedar abierto.
  async quitarUltimo(ambitoId, id) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [[ultimo]] = await conn.query(
        `SELECT id FROM ambito_autorizadores WHERE ambito_id = ? ORDER BY fecha_inicio DESC, id DESC LIMIT 1 FOR UPDATE`,
        [ambitoId]
      );
      if (!ultimo || Number(ultimo.id) !== Number(id)) {
        throw errorNegocio('Solo se puede quitar el autorizador más reciente', 400);
      }
      await conn.query('DELETE FROM ambito_autorizadores WHERE id = ?', [id]);
      await conn.query(
        `UPDATE ambito_autorizadores SET fecha_fin = NULL
          WHERE ambito_id = ? AND id = (
            SELECT x.id FROM (SELECT id FROM ambito_autorizadores WHERE ambito_id = ? ORDER BY fecha_inicio DESC, id DESC LIMIT 1) x)`,
        [ambitoId, ambitoId]
      );
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  },
};

module.exports = AmbitoAutorizador;
