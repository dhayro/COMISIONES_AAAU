// Vales de combustible: cada papeleta tiene a lo sumo un vale, con su propia numeración (tipo VALE).
// Las filas de combustible llegan en la misma petición (sin tabla temporal: corrección 6).
// Opción B: el consumo real (precio, subtotal y comprobante) se registra en el propio vale.
const { pool } = require('../config/database');
const Papeleta = require('./Papeleta');

const { errorNegocio } = Papeleta;

const ValeCombustible = {
  async obtenerPorPapeleta(papeletaId) {
    const [vales] = await pool.query(
      `SELECT vc.id, vc.papeleta_id, vc.numero, vc.anio, vc.ambito_id, DATE_FORMAT(vc.fecha, '%Y-%m-%d') AS fecha,
              vc.proveedor_id, pr.razon_social AS proveedor_nombre, pr.ruc_dni AS proveedor_ruc,
              vc.justificacion, vc.observacion, vc.comprobante_numero,
              DATE_FORMAT(vc.comprobante_fecha, '%Y-%m-%d') AS comprobante_fecha, vc.estado
         FROM vales_combustible vc
         JOIN proveedores pr ON pr.id = vc.proveedor_id
        WHERE vc.papeleta_id = ? AND vc.estado = 'VIGENTE'`,
      [papeletaId]
    );
    if (!vales.length) return null;
    const vale = vales[0];
    const [detalles] = await pool.query(
      `SELECT d.id, d.combustible_id, c.nombre AS combustible_nombre, c.tipo, c.unidad_medida, d.detalle,
              d.cantidad, d.precio_unitario, d.sub_total
         FROM vale_combustible_detalles d
         JOIN combustibles c ON c.id = d.combustible_id
        WHERE d.vale_id = ? ORDER BY d.id`,
      [vale.id]
    );
    vale.detalles = detalles;
    return vale;
  },

  async validar(conn, datos, papeleta) {
    if (papeleta.estado !== 'VIGENTE') throw errorNegocio('La papeleta está anulada', 409);
    if (papeleta.hora_salida_real) throw errorNegocio('El vale solo se registra o modifica antes de la salida', 409);
    const faltan = ['fecha', 'proveedor_id', 'justificacion'].filter((c) => !datos[c] || !String(datos[c]).trim());
    if (faltan.length) throw errorNegocio(`Campos obligatorios: ${faltan.join(', ')}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha)) throw errorNegocio('fecha debe ser YYYY-MM-DD');
    if (datos.fecha < papeleta.fecha_documento) {
      throw errorNegocio('La fecha del vale no puede ser anterior a la de la papeleta');
    }

    // Grifo activo, o el mismo proveedor que ya tiene el vale de esta papeleta (si luego se desmarcó).
    const [prov] = await conn.query(
      `SELECT id FROM proveedores pr
        WHERE pr.id = ? AND pr.activo = 1 AND (pr.es_grifo = 1 OR EXISTS (
          SELECT 1 FROM vales_combustible v WHERE v.proveedor_id = pr.id AND v.papeleta_id = ?))`,
      [datos.proveedor_id, papeleta.id]
    );
    if (!prov.length) throw errorNegocio('El proveedor no existe, está inactivo o no está marcado como grifo');

    const filas = Array.isArray(datos.detalles) ? datos.detalles : [];
    if (!filas.length) throw errorNegocio('Agregue al menos un combustible');
    // El formato impreso del vale tiene 6 filas.
    if (filas.length > 6) throw errorNegocio('El vale admite como máximo 6 filas');
    // Vehículo con combustible definido: a lo más una fila de ese combustible, y el resto lubricantes
    // (los del vehículo si tiene lista; si no, cualquier lubricante).
    const propio = papeleta.vehiculo_combustible_id;
    const lubricantesVeh = papeleta.vehiculo_lubricantes ? String(papeleta.vehiculo_lubricantes).split(',').map(Number) : [];
    if (propio && filas.filter((f) => Number(f.combustible_id) === propio).length > 1) {
      throw errorNegocio(`El combustible ${papeleta.vehiculo_combustible_nombre} va en una sola fila`);
    }
    for (const [i, f] of filas.entries()) {
      if (!(Number(f.cantidad) > 0)) throw errorNegocio(`Fila ${i + 1}: la cantidad debe ser mayor que 0`);
      // Vigente, o ya presente en el vale de esta papeleta (si luego se dio de baja, editar no falla).
      const [c] = await conn.query(
        `SELECT id FROM combustibles c
          WHERE c.id = ? AND (c.activo = 1 OR EXISTS (
            SELECT 1 FROM vale_combustible_detalles d JOIN vales_combustible v ON v.id = d.vale_id
             WHERE d.combustible_id = c.id AND v.papeleta_id = ?))`,
        [f.combustible_id, papeleta.id]
      );
      if (!c.length) throw errorNegocio(`Fila ${i + 1}: combustible no válido`);
      if (propio && Number(f.combustible_id) !== propio) {
        const [[prod]] = await conn.query('SELECT nombre, tipo FROM combustibles WHERE id = ?', [f.combustible_id]);
        if (prod.tipo !== 'LUBRICANTE') {
          throw errorNegocio(`El vehículo ${papeleta.placa} usa ${papeleta.vehiculo_combustible_nombre}: no se admite ${prod.nombre}`);
        }
        if (lubricantesVeh.length && !lubricantesVeh.includes(Number(f.combustible_id))) {
          const [ya] = await conn.query(
            `SELECT 1 FROM vale_combustible_detalles d JOIN vales_combustible v ON v.id = d.vale_id
              WHERE d.combustible_id = ? AND v.papeleta_id = ?`,
            [f.combustible_id, papeleta.id]
          );
          if (!ya.length) throw errorNegocio(`${prod.nombre} no está entre los lubricantes del vehículo ${papeleta.placa}`);
        }
      }
    }
    return filas;
  },

  async insertarDetalles(conn, valeId, filas) {
    for (const f of filas) {
      await conn.query(
        'INSERT INTO vale_combustible_detalles (vale_id, combustible_id, detalle, cantidad) VALUES (?, ?, ?, ?)',
        [valeId, f.combustible_id, f.detalle ? String(f.detalle).trim() : null, Number(f.cantidad)]
      );
    }
  },

  async crear(conn, papeleta, datos, usuarioId) {
    const filas = await this.validar(conn, datos, papeleta);
    const [existe] = await conn.query(
      "SELECT id FROM vales_combustible WHERE papeleta_id = ? AND estado = 'VIGENTE' FOR UPDATE",
      [papeleta.id]
    );
    if (existe.length) throw errorNegocio('La papeleta ya tiene un vale', 409);

    const anio = Number(datos.fecha.slice(0, 4));
    await Papeleta.validarFechaCronologica(conn, 'VALE', { ambitoId: papeleta.ambito_id, anio, fecha: datos.fecha });
    const numero = await Papeleta.reservarNumero(conn, papeleta.ambito_id, 'VALE', anio);

    const [r] = await conn.query(
      `INSERT INTO vales_combustible
         (papeleta_id, numero, anio, ambito_id, fecha, proveedor_id, justificacion, observacion, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        papeleta.id, numero, anio, papeleta.ambito_id, datos.fecha, datos.proveedor_id,
        String(datos.justificacion).trim(), datos.observacion ? String(datos.observacion).trim() : null, usuarioId,
      ]
    );
    await this.insertarDetalles(conn, r.insertId, filas);
    return { id: r.insertId, numero };
  },

  async actualizar(conn, papeleta, datos) {
    const filas = await this.validar(conn, datos, papeleta);
    const [vales] = await conn.query(
      "SELECT * FROM vales_combustible WHERE papeleta_id = ? AND estado = 'VIGENTE' FOR UPDATE",
      [papeleta.id]
    );
    const vale = vales[0];
    if (!vale) throw errorNegocio('La papeleta no tiene vale', 404);
    if (Number(datos.fecha.slice(0, 4)) !== vale.anio) {
      throw errorNegocio(`La fecha del vale debe ser del año ${vale.anio} (año del número ${vale.numero})`);
    }
    await Papeleta.validarFechaCronologica(conn, 'VALE', {
      ambitoId: vale.ambito_id, anio: vale.anio, fecha: datos.fecha, idActual: vale.id,
    });

    await conn.query(
      'UPDATE vales_combustible SET fecha = ?, proveedor_id = ?, justificacion = ?, observacion = ? WHERE id = ?',
      [datos.fecha, datos.proveedor_id, String(datos.justificacion).trim(), datos.observacion ? String(datos.observacion).trim() : null, vale.id]
    );
    await conn.query('DELETE FROM vale_combustible_detalles WHERE vale_id = ?', [vale.id]);
    await this.insertarDetalles(conn, vale.id, filas);
    return { id: vale.id, numero: vale.numero };
  },

  // Opción B: vale de crédito del grifo (N° y fecha) y lo realmente despachado. Por cada fila se envía el
  // precio unitario o el monto total: el que falte se calcula (el monto queda tal cual lo cobró el grifo).
  async registrarConsumo(conn, papeletaId, { comprobante_numero, comprobante_fecha, detalles }) {
    const [vales] = await conn.query(
      "SELECT id FROM vales_combustible WHERE papeleta_id = ? AND estado = 'VIGENTE' FOR UPDATE",
      [papeletaId]
    );
    if (!vales.length) throw errorNegocio('La papeleta no tiene vale', 404);
    const valeId = vales[0].id;
    if (!comprobante_numero || !String(comprobante_numero).trim()) throw errorNegocio('Indique el N° del vale de crédito del grifo');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(comprobante_fecha || '')) throw errorNegocio('Indique la fecha del vale de crédito (YYYY-MM-DD)');
    if (!Array.isArray(detalles) || !detalles.length) throw errorNegocio('Envíe las filas del vale con su precio o monto');

    for (const d of detalles) {
      const cantidad = Number(d.cantidad);
      const conMonto = d.monto !== undefined && d.monto !== null && d.monto !== '';
      const monto = conMonto ? Math.round(Number(d.monto) * 100) / 100 : null;
      const precioEnviado = Number(d.precio_unitario);
      if (!(cantidad > 0)) throw errorNegocio('La cantidad de cada producto debe ser mayor que 0');
      if (conMonto ? !(monto >= 0) : !(precioEnviado >= 0) || d.precio_unitario === '' || d.precio_unitario == null) {
        throw errorNegocio('Indique el precio unitario o el monto total de cada producto');
      }
      const precio = conMonto ? Math.round((monto / cantidad) * 10000) / 10000 : precioEnviado;
      const subTotal = conMonto ? monto : Math.round(cantidad * precio * 100) / 100;
      const [r] = await conn.query(
        `UPDATE vale_combustible_detalles SET cantidad = ?, precio_unitario = ?, sub_total = ?
          WHERE id = ? AND vale_id = ?`,
        [cantidad, precio, subTotal, d.id, valeId]
      );
      if (r.affectedRows === 0) throw errorNegocio(`La fila ${d.id} no pertenece a este vale`);
    }
    await conn.query(
      'UPDATE vales_combustible SET comprobante_numero = ?, comprobante_fecha = ? WHERE id = ?',
      [String(comprobante_numero).trim(), comprobante_fecha, valeId]
    );
  },
};

module.exports = ValeCombustible;
