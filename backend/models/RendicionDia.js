// Reparto de un comprobante por día (tabla rendicion_dias, migración 040).
// Un comprobante sin filas aquí se controla en su única fecha (consumo o comprobante).
const { pool } = require('../config/database');

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const errorConEstado = (status, message) => Object.assign(new Error(message), { status });

// Valida y normaliza un reparto: días válidos, sin repetir, montos > 0 y suma igual al monto del comprobante.
const validarReparto = (monto, dias) => {
  if (!Array.isArray(dias)) throw errorConEstado(400, 'El reparto debe ser una lista de días y montos');
  const normal = dias.map((d) => ({ dia: String(d.dia || '').slice(0, 10), monto: Number(d.monto) }));
  for (const d of normal) {
    if (!FECHA.test(d.dia)) throw errorConEstado(400, 'Cada día del reparto debe tener fecha válida');
    if (!(d.monto > 0)) throw errorConEstado(400, 'Cada día del reparto debe tener un monto mayor a 0');
  }
  if (new Set(normal.map((d) => d.dia)).size !== normal.length) {
    throw errorConEstado(400, 'Hay días repetidos en el reparto');
  }
  const suma = normal.reduce((s, d) => s + d.monto, 0);
  if (Math.abs(suma - Number(monto)) > 0.005) {
    throw errorConEstado(400, `El reparto suma S/ ${suma.toFixed(2)} y el comprobante es S/ ${Number(monto).toFixed(2)}`);
  }
  return normal.sort((a, b) => (a.dia < b.dia ? -1 : 1));
};

// Reemplaza el reparto de una rendición (conn: conexión de transacción). Lista vacía = quitar reparto.
const guardar = async (conn, rendicionId, dias) => {
  await conn.query('DELETE FROM rendicion_dias WHERE rendicion_id = ?', [rendicionId]);
  for (const d of dias) {
    await conn.query('INSERT INTO rendicion_dias (rendicion_id, dia, monto) VALUES (?, ?, ?)', [rendicionId, d.dia, d.monto]);
  }
};

const listarPorRendicion = async (rendicionId, conn = pool) => {
  const [filas] = await conn.query(
    `SELECT DATE_FORMAT(dia, '%Y-%m-%d') AS dia, monto FROM rendicion_dias WHERE rendicion_id = ? ORDER BY dia`,
    [rendicionId]
  );
  return filas.map((f) => ({ dia: f.dia, monto: Number(f.monto) }));
};

// Mapa rendicion_id -> [{dia, monto}] para varias rendiciones a la vez
const listarPorRendiciones = async (ids) => {
  const mapa = new Map();
  if (!ids || ids.length === 0) return mapa;
  const [filas] = await pool.query(
    `SELECT rendicion_id, DATE_FORMAT(dia, '%Y-%m-%d') AS dia, monto FROM rendicion_dias WHERE rendicion_id IN (?) ORDER BY dia`,
    [ids]
  );
  for (const f of filas) {
    if (!mapa.has(f.rendicion_id)) mapa.set(f.rendicion_id, []);
    mapa.get(f.rendicion_id).push({ dia: f.dia, monto: Number(f.monto) });
  }
  return mapa;
};

module.exports = { validarReparto, guardar, listarPorRendicion, listarPorRendiciones };
