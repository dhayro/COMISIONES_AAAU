// Maestro de correlativos de papeletas y vales: por ámbito + tipo + año, desde qué número
// se empieza y cuál es el próximo. Reservar números lo sigue haciendo Papeleta.reservarNumero.
const { pool } = require('../config/database');
const { errorNegocio, formatearNumero } = require('./Papeleta');

const TIPOS = {
  PAPELETA: 'papeletas_salida',
  VALE: 'vales_combustible',
};
const correlativoDe = "CAST(SUBSTRING_INDEX(numero, '-', -1) AS UNSIGNED)";

// Mayor número emitido (anulados incluidos: conservan su número) y cantidad de documentos.
const usados = async (conn, tipo, ambitoId, anio) => {
  const [[f]] = await conn.query(
    `SELECT COALESCE(MAX(${correlativoDe}), 0) AS maximo, COUNT(*) AS emitidos
       FROM ${TIPOS[tipo]} WHERE ambito_id = ? AND anio = ?`,
    [ambitoId, anio]
  );
  return { maximo: Number(f.maximo), emitidos: Number(f.emitidos) };
};

const PapeletaCorrelativo = {
  TIPOS: Object.keys(TIPOS),

  // Una fila por ámbito con código y tipo, aunque todavía no tenga correlativo creado.
  async listar({ anio, ambitoId = null }) {
    const [ambitos] = await pool.query(
      `SELECT id, codigo, nombre_corto FROM ambitos
        WHERE activo = 1 AND codigo IS NOT NULL ${ambitoId ? 'AND id = ?' : ''}
        ORDER BY codigo`,
      ambitoId ? [ambitoId] : []
    );
    const [corr] = await pool.query(
      `SELECT pc.ambito_id, pc.tipo, pc.numero_inicial, pc.ultimo_numero,
              DATE_FORMAT(pc.actualizado_en, '%Y-%m-%d %H:%i') AS actualizado_en, u.nombre AS actualizado_por
         FROM papeleta_correlativos pc LEFT JOIN users u ON u.id = pc.actualizado_por
        WHERE pc.anio = ?`,
      [anio]
    );
    const filas = [];
    for (const a of ambitos) {
      for (const tipo of this.TIPOS) {
        const c = corr.find((x) => x.ambito_id === a.id && x.tipo === tipo);
        const u = await usados(pool, tipo, a.id, anio);
        const ultimo = c ? c.ultimo_numero : 0;
        filas.push({
          ambito_id: a.id,
          ambito_codigo: a.codigo,
          ambito_nombre: a.nombre_corto,
          tipo,
          anio,
          configurado: Boolean(c),
          numero_inicial: c ? c.numero_inicial : 1,
          emitidos: u.emitidos,
          ultimo_emitido: u.maximo ? formatearNumero(a.codigo, u.maximo) : null,
          ultimo_emitido_n: u.maximo,
          proximo_n: ultimo + 1,
          proximo: formatearNumero(a.codigo, ultimo + 1),
          actualizado_en: c ? c.actualizado_en : null,
          actualizado_por: c ? c.actualizado_por : null,
        });
      }
    }
    return filas;
  },

  // Fija el próximo número. Sin documentos en el año, también queda como número inicial.
  async establecer(conn, { ambitoId, tipo, anio, proximo }, usuarioId) {
    const [[ambito]] = await conn.query('SELECT id, codigo, nombre_corto FROM ambitos WHERE id = ? AND activo = 1', [ambitoId]);
    if (!ambito) throw errorNegocio('Ámbito no encontrado', 404);
    if (!ambito.codigo) throw errorNegocio(`El ámbito ${ambito.nombre_corto} no tiene código asignado (ej. 102)`);

    const [filas] = await conn.query(
      'SELECT id FROM papeleta_correlativos WHERE ambito_id = ? AND tipo = ? AND anio = ? FOR UPDATE',
      [ambitoId, tipo, anio]
    );
    const u = await usados(conn, tipo, ambitoId, anio);
    if (proximo <= u.maximo) {
      throw errorNegocio(
        `Ya se emitió hasta el ${formatearNumero(ambito.codigo, u.maximo)} en ${anio}: el próximo número debe ser mayor que ${u.maximo}`
      );
    }
    if (filas.length === 0) {
      await conn.query(
        `INSERT INTO papeleta_correlativos (ambito_id, tipo, anio, numero_inicial, ultimo_numero, actualizado_por)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [ambitoId, tipo, anio, proximo, proximo - 1, usuarioId]
      );
    } else {
      await conn.query(
        `UPDATE papeleta_correlativos
            SET ultimo_numero = ?, actualizado_por = ?, numero_inicial = IF(?, ?, numero_inicial)
          WHERE id = ?`,
        [proximo - 1, usuarioId, u.emitidos === 0, proximo, filas[0].id]
      );
    }
    return formatearNumero(ambito.codigo, proximo);
  },
};

module.exports = PapeletaCorrelativo;
