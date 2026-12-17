// Pertenencia de usuarios a ámbitos (un usuario puede estar en varios).
// users.ambito_id es el ámbito principal; user_ambitos lista todos, incluido el principal.
const { pool } = require('../config/database');

const UserAmbito = {
  // Ámbitos a los que pertenece un usuario (principal primero).
  async deUsuario(userId, conn = pool) {
    const [filas] = await conn.query(
      `SELECT a.id, a.nombre_corto, a.nombre_largo, (u.ambito_id = a.id) AS principal
         FROM user_ambitos ua
         JOIN ambitos a ON a.id = ua.ambito_id AND a.activo = 1
         JOIN users u ON u.id = ua.user_id
        WHERE ua.user_id = ?
        ORDER BY principal DESC, a.nombre_corto`,
      [userId]
    );
    return filas.map((f) => ({ id: f.id, nombre_corto: f.nombre_corto, nombre_largo: f.nombre_largo, principal: Boolean(f.principal) }));
  },

  async pertenece(userId, ambitoId, conn = pool) {
    const [[fila]] = await conn.query('SELECT 1 AS ok FROM user_ambitos WHERE user_id = ? AND ambito_id = ?', [userId, ambitoId]);
    return Boolean(fila);
  },

  // Personal activo de un ámbito (para elegir autorizador, etc.).
  async personalDeAmbito(ambitoId, conn = pool) {
    const [filas] = await conn.query(
      `SELECT u.id, u.nombre, u.rol
         FROM user_ambitos ua
         JOIN users u ON u.id = ua.user_id AND u.activo = 1
        WHERE ua.ambito_id = ?
        ORDER BY u.nombre`,
      [ambitoId]
    );
    return filas;
  },

  // Reemplaza las pertenencias de un usuario. El principal siempre queda incluido.
  async reemplazar(conn, userId, ambitoIds, principalId) {
    const ids = [...new Set([...(ambitoIds || []), ...(principalId ? [principalId] : [])].map(Number).filter(Boolean))];
    await conn.query('DELETE FROM user_ambitos WHERE user_id = ?', [userId]);
    if (ids.length) {
      await conn.query('INSERT INTO user_ambitos (user_id, ambito_id) VALUES ?', [ids.map((a) => [userId, a])]);
    }
    return ids;
  },

  // Asegura la pertenencia al ámbito principal (alta o cambio de principal).
  async asegurar(conn, userId, ambitoId) {
    if (!ambitoId) return;
    await conn.query('INSERT IGNORE INTO user_ambitos (user_id, ambito_id) VALUES (?, ?)', [userId, ambitoId]);
  },
};

module.exports = UserAmbito;
