// Papeletas de salida de vehículos: numeración, alta/edición, listado, movimiento, anulación y rendición por día.
// Todas las consultas usan parámetros (?): ningún valor del usuario se concatena al SQL.
const { pool } = require('../config/database');

const ROLES_VEN_TODO = ['admin', 'jefe'];
// Clasificador de gasto "COMBUSTIBLES Y CARBURANTES" (23. 1 3. 1 1), comparado sin espacios.
const PARTIDA_COMBUSTIBLE = '23.13.11';

const errorNegocio = (mensaje, status = 400) => Object.assign(new Error(mensaje), { status });

// Tablas con numeración propia. El nombre de tabla/columna sale de esta lista fija, nunca del usuario.
const NUMERADAS = {
  PAPELETA: { tabla: 'papeletas_salida', fecha: 'fecha_documento', estadoVigente: 'VIGENTE' },
  VALE: { tabla: 'vales_combustible', fecha: 'fecha', estadoVigente: 'VIGENTE' },
};

const formatearNumero = (codigo, n) => `${codigo}-${n < 1000 ? String(n).padStart(3, '0') : n}`;
const correlativoDe = "CAST(SUBSTRING_INDEX(numero, '-', -1) AS UNSIGNED)";

// Condición de visibilidad según el rol (sección 14 del análisis, adaptada a los roles del sistema).
const filtroVisibilidad = (ctx) => {
  if (ROLES_VEN_TODO.includes(ctx.rol)) return { sql: '1 = 1', valores: [] };
  if (ctx.rol === 'administrativo') return { sql: 'p.ambito_id = ?', valores: [ctx.ambito_id] };
  return {
    sql: 'p.ambito_id = ? AND (p.creado_por = ? OR va.chofer_id = ? OR p.comisionado_id = ?)',
    valores: [ctx.ambito_id, ctx.id, ctx.id, ctx.id],
  };
};

const SELECT_PAPELETA = `
  SELECT p.id, p.numero, p.anio, p.ambito_id, DATE_FORMAT(p.fecha_documento, '%Y-%m-%d') AS fecha_documento,
         p.comisionado_id, p.asignacion_id, p.comision_id, p.personal_adicional, p.destino, p.motivo,
         DATE_FORMAT(p.fecha_salida, '%Y-%m-%d %H:%i') AS fecha_salida,
         DATE_FORMAT(p.fecha_retorno, '%Y-%m-%d %H:%i') AS fecha_retorno,
         TIME_FORMAT(p.hora_salida_real, '%H:%i') AS hora_salida_real, p.km_salida,
         TIME_FORMAT(p.hora_retorno_real, '%H:%i') AS hora_retorno_real, p.km_retorno,
         p.estado, p.motivo_anulacion, p.creado_por,
         DATEDIFF(DATE(p.fecha_retorno), DATE(p.fecha_salida)) AS dias,
         a.nombre_corto AS ambito_nombre, a.nombre_largo AS ambito_nombre_largo, a.codigo AS ambito_codigo,
         uc.nombre AS comisionado_nombre, ac.nombre_largo AS comisionado_ambito,
         va.chofer_id, uch.nombre AS chofer_nombre, ach.nombre_largo AS chofer_ambito,
         v.id AS vehiculo_id, v.placa, v.clase, v.marca, v.modelo,
         v.combustible_id AS vehiculo_combustible_id, cv.nombre AS vehiculo_combustible_nombre,
         cv.unidad_medida AS vehiculo_combustible_unidad,
         (SELECT GROUP_CONCAT(vl.combustible_id) FROM vehiculo_lubricantes vl WHERE vl.vehiculo_id = v.id) AS vehiculo_lubricantes,
         CONCAT_WS(' ', CONCAT(v.clase, ' -'), v.marca, v.modelo) AS vehiculo_descripcion,
         vc.id AS vale_id, vc.numero AS vale_numero, DATE_FORMAT(vc.fecha, '%Y-%m-%d') AS vale_fecha,
         vc.comprobante_numero AS vale_comprobante,
         (SELECT COUNT(*) FROM papeleta_detalles_dia d WHERE d.papeleta_id = p.id) AS dias_rendidos
    FROM papeletas_salida p
    JOIN ambitos a ON a.id = p.ambito_id
    JOIN users uc ON uc.id = p.comisionado_id
    LEFT JOIN ambitos ac ON ac.id = uc.ambito_id
    JOIN vehiculo_asignaciones va ON va.id = p.asignacion_id
    JOIN vehiculos v ON v.id = va.vehiculo_id
    LEFT JOIN combustibles cv ON cv.id = v.combustible_id
    JOIN users uch ON uch.id = va.chofer_id
    LEFT JOIN ambitos ach ON ach.id = uch.ambito_id
    LEFT JOIN vales_combustible vc ON vc.papeleta_id = p.id AND vc.estado = 'VIGENTE'`;

const Papeleta = {
  errorNegocio,
  formatearNumero,

  async obtenerAmbito(ambitoId, conn = pool) {
    const [filas] = await conn.query('SELECT * FROM ambitos WHERE id = ? AND activo = 1', [ambitoId]);
    return filas[0] || null;
  },

  // Número que se asignaría (no lo reserva).
  async proximoNumero(ambitoId, tipo, anio) {
    const ambito = await this.obtenerAmbito(ambitoId);
    if (!ambito || !ambito.codigo) return null;
    const [filas] = await pool.query(
      'SELECT ultimo_numero FROM papeleta_correlativos WHERE ambito_id = ? AND tipo = ? AND anio = ?',
      [ambitoId, tipo, anio]
    );
    return formatearNumero(ambito.codigo, (filas[0]?.ultimo_numero || 0) + 1);
  },

  // Reserva el siguiente número dentro de la transacción (bloquea la fila del correlativo).
  async reservarNumero(conn, ambitoId, tipo, anio) {
    const ambito = await this.obtenerAmbito(ambitoId, conn);
    if (!ambito) throw errorNegocio('Ámbito no encontrado');
    if (!ambito.codigo) throw errorNegocio(`El ámbito ${ambito.nombre_corto} no tiene código asignado (ej. 102)`);

    const [filas] = await conn.query(
      'SELECT id, ultimo_numero FROM papeleta_correlativos WHERE ambito_id = ? AND tipo = ? AND anio = ? FOR UPDATE',
      [ambitoId, tipo, anio]
    );
    let siguiente;
    if (filas.length === 0) {
      siguiente = 1;
      await conn.query(
        'INSERT INTO papeleta_correlativos (ambito_id, tipo, anio, ultimo_numero) VALUES (?, ?, ?, 1)',
        [ambitoId, tipo, anio]
      );
    } else {
      siguiente = filas[0].ultimo_numero + 1;
      await conn.query('UPDATE papeleta_correlativos SET ultimo_numero = ? WHERE id = ?', [siguiente, filas[0].id]);
    }
    return formatearNumero(ambito.codigo, siguiente);
  },

  // Regla de orden cronológico (sección 8.4): la fecha no puede ser anterior a la del número
  // vigente anterior ni, al modificar, posterior a la del número vigente siguiente.
  async validarFechaCronologica(conn, tipo, { ambitoId, anio, fecha, idActual = null }) {
    const { tabla, fecha: colFecha, estadoVigente } = NUMERADAS[tipo];
    let anterior;
    let siguiente;
    if (!idActual) {
      const [r] = await conn.query(
        `SELECT DATE_FORMAT(MAX(${colFecha}), '%Y-%m-%d') AS f FROM ${tabla}
          WHERE ambito_id = ? AND anio = ? AND estado = ?`,
        [ambitoId, anio, estadoVigente]
      );
      anterior = r[0].f;
    } else {
      const [actual] = await conn.query(`SELECT numero FROM ${tabla} WHERE id = ?`, [idActual]);
      const n = Number(String(actual[0].numero).split('-').pop());
      const [r1] = await conn.query(
        `SELECT DATE_FORMAT(${colFecha}, '%Y-%m-%d') AS f FROM ${tabla}
          WHERE ambito_id = ? AND anio = ? AND estado = ? AND ${correlativoDe} < ?
          ORDER BY ${correlativoDe} DESC LIMIT 1`,
        [ambitoId, anio, estadoVigente, n]
      );
      const [r2] = await conn.query(
        `SELECT DATE_FORMAT(${colFecha}, '%Y-%m-%d') AS f FROM ${tabla}
          WHERE ambito_id = ? AND anio = ? AND estado = ? AND ${correlativoDe} > ?
          ORDER BY ${correlativoDe} ASC LIMIT 1`,
        [ambitoId, anio, estadoVigente, n]
      );
      anterior = r1[0]?.f;
      siguiente = r2[0]?.f;
    }
    if (anterior && fecha < anterior) {
      throw errorNegocio(`La fecha debe ser igual o posterior a ${anterior.split('-').reverse().join('/')} (número anterior)`);
    }
    if (siguiente && fecha > siguiente) {
      throw errorNegocio(`La fecha debe ser igual o anterior a ${siguiente.split('-').reverse().join('/')} (número siguiente)`);
    }
  },

  async listar(ctx, anio) {
    const vis = filtroVisibilidad(ctx);
    const [filas] = await pool.query(
      `${SELECT_PAPELETA}
        WHERE p.anio = ? AND p.estado = 'VIGENTE' AND ${vis.sql}
        ORDER BY p.fecha_documento DESC, ${correlativoDe.replace('numero', 'p.numero')} DESC`,
      [anio, ...vis.valores]
    );
    return filas;
  },

  async obtener(id, ctx = null) {
    const vis = ctx ? filtroVisibilidad(ctx) : { sql: '1 = 1', valores: [] };
    const [filas] = await pool.query(`${SELECT_PAPELETA} WHERE p.id = ? AND ${vis.sql}`, [id, ...vis.valores]);
    return filas[0] || null;
  },

  async validarDatos(conn, datos, ambitoId) {
    const obligatorios = ['fecha_documento', 'comisionado_id', 'asignacion_id', 'destino', 'motivo', 'fecha_salida', 'fecha_retorno'];
    const faltan = obligatorios.filter((c) => datos[c] === undefined || datos[c] === null || String(datos[c]).trim() === '');
    if (faltan.length) throw errorNegocio(`Campos obligatorios: ${faltan.join(', ')}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha_documento)) throw errorNegocio('fecha_documento debe ser YYYY-MM-DD');
    if (new Date(datos.fecha_retorno) < new Date(datos.fecha_salida)) {
      throw errorNegocio('La fecha de retorno no puede ser anterior a la de salida');
    }

    const [asig] = await conn.query(
      `SELECT va.id FROM vehiculo_asignaciones va JOIN vehiculos v ON v.id = va.vehiculo_id
        WHERE va.id = ? AND va.activo = 1 AND v.activo = 1 AND v.ambito_id = ?`,
      [datos.asignacion_id, ambitoId]
    );
    if (!asig.length) throw errorNegocio('La asignación (vehículo + chofer) no está activa o no pertenece al ámbito');

    const [com] = await conn.query('SELECT id FROM users WHERE id = ? AND activo = 1', [datos.comisionado_id]);
    if (!com.length) throw errorNegocio('El comisionado no existe o está inactivo');
  },

  // Un vehículo físico (misma placa, aunque esté registrado en varios ámbitos por préstamo) no puede
  // estar en dos papeletas vigentes con rangos de fecha que se crucen. Los extremos que solo se tocan
  // (retorno 12:00 y siguiente salida 12:00) sí se permiten.
  async validarCruceVehiculo(conn, { asignacionId, fechaSalida, fechaRetorno, idActual = null }) {
    const normalizar = "UPPER(REPLACE(REPLACE(v.placa, '-', ''), ' ', ''))";
    const [[veh]] = await conn.query(
      `SELECT v.placa, ${normalizar} AS placa_norm
         FROM vehiculo_asignaciones va JOIN vehiculos v ON v.id = va.vehiculo_id WHERE va.id = ?`,
      [asignacionId]
    );
    if (!veh) return;
    // Bloquea los registros del vehículo en todos los ámbitos: dos altas simultáneas se serializan.
    await conn.query(`SELECT v.id FROM vehiculos v WHERE ${normalizar} = ? FOR UPDATE`, [veh.placa_norm]);
    const [cruces] = await conn.query(
      `SELECT p.numero, a.nombre_corto AS ambito,
              DATE_FORMAT(p.fecha_salida, '%d/%m/%Y %H:%i') AS desde,
              DATE_FORMAT(p.fecha_retorno, '%d/%m/%Y %H:%i') AS hasta
         FROM papeletas_salida p
         JOIN vehiculo_asignaciones va ON va.id = p.asignacion_id
         JOIN vehiculos v ON v.id = va.vehiculo_id
         LEFT JOIN ambitos a ON a.id = p.ambito_id
        WHERE p.estado = 'VIGENTE' AND ${normalizar} = ?
          AND p.fecha_salida < ? AND p.fecha_retorno > ?
          AND (? IS NULL OR p.id <> ?)
        ORDER BY p.fecha_salida LIMIT 3`,
      [veh.placa_norm, fechaRetorno, fechaSalida, idActual, idActual]
    );
    if (cruces.length) {
      const lista = cruces.map((c) => `${c.numero} (${c.ambito || 'sin ámbito'}) del ${c.desde} al ${c.hasta}`).join('; ');
      throw errorNegocio(`El vehículo ${veh.placa} ya está programado en ese rango de fechas: papeleta ${lista}`, 409);
    }
  },

  async crear(conn, datos, ambitoId, usuarioId) {
    await this.validarDatos(conn, datos, ambitoId);
    const anio = Number(datos.fecha_documento.slice(0, 4));
    await this.validarFechaCronologica(conn, 'PAPELETA', { ambitoId, anio, fecha: datos.fecha_documento });
    await this.validarCruceVehiculo(conn, {
      asignacionId: datos.asignacion_id, fechaSalida: datos.fecha_salida, fechaRetorno: datos.fecha_retorno,
    });
    const numero = await this.reservarNumero(conn, ambitoId, 'PAPELETA', anio);

    const [r] = await conn.query(
      `INSERT INTO papeletas_salida
         (numero, anio, ambito_id, fecha_documento, comisionado_id, asignacion_id, comision_id,
          personal_adicional, destino, motivo, fecha_salida, fecha_retorno, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        numero, anio, ambitoId, datos.fecha_documento, datos.comisionado_id, datos.asignacion_id,
        datos.comision_id || null, datos.personal_adicional || null, datos.destino.trim(), datos.motivo.trim(),
        datos.fecha_salida, datos.fecha_retorno, usuarioId,
      ]
    );
    return { id: r.insertId, numero };
  },

  async actualizar(conn, id, datos) {
    const [filas] = await conn.query('SELECT * FROM papeletas_salida WHERE id = ? FOR UPDATE', [id]);
    const actual = filas[0];
    if (!actual) throw errorNegocio('Papeleta no encontrada', 404);
    if (actual.estado !== 'VIGENTE') throw errorNegocio('La papeleta está anulada', 409);
    if (actual.hora_salida_real) throw errorNegocio('No se puede modificar: ya registró la salida', 409);

    await this.validarDatos(conn, datos, actual.ambito_id);
    if (Number(datos.fecha_documento.slice(0, 4)) !== actual.anio) {
      throw errorNegocio(`La fecha del documento debe ser del año ${actual.anio} (año del número ${actual.numero})`);
    }
    await this.validarFechaCronologica(conn, 'PAPELETA', {
      ambitoId: actual.ambito_id, anio: actual.anio, fecha: datos.fecha_documento, idActual: id,
    });
    await this.validarCruceVehiculo(conn, {
      asignacionId: datos.asignacion_id, fechaSalida: datos.fecha_salida, fechaRetorno: datos.fecha_retorno, idActual: id,
    });

    await conn.query(
      `UPDATE papeletas_salida
          SET fecha_documento = ?, comisionado_id = ?, asignacion_id = ?, comision_id = ?,
              personal_adicional = ?, destino = ?, motivo = ?, fecha_salida = ?, fecha_retorno = ?
        WHERE id = ?`,
      [
        datos.fecha_documento, datos.comisionado_id, datos.asignacion_id, datos.comision_id || null,
        datos.personal_adicional || null, datos.destino.trim(), datos.motivo.trim(),
        datos.fecha_salida, datos.fecha_retorno, id,
      ]
    );
  },

  // Orden del odómetro por vehículo físico (misma placa, en cualquier ámbito), según la fecha programada
  // de salida. Las papeletas se crean libremente (incluso atrasadas, para regularizar), pero los
  // kilometrajes se registran en orden:
  //  - anterior: la papeleta vigente inmediatamente anterior (tenga o no km). Si aún no registra su
  //    retorno, esta no puede registrar km; si lo registró, esta sale con ese km.
  //  - siguiente: la siguiente papeleta vigente que ya salió; su km de salida fija el retorno de esta.
  async continuidadKm(conn, p) {
    const normalizar = "UPPER(REPLACE(REPLACE(v.placa, '-', ''), ' ', ''))";
    const base = `
      SELECT p.id, p.numero, p.km_salida, p.km_retorno,
             TIME_FORMAT(p.hora_salida_real, '%H:%i') AS hora_salida_real,
             TIME_FORMAT(p.hora_retorno_real, '%H:%i') AS hora_retorno_real,
             DATE_FORMAT(p.fecha_salida, '%Y-%m-%d %H:%i') AS fecha_salida
        FROM papeletas_salida p
        JOIN vehiculo_asignaciones va ON va.id = p.asignacion_id
        JOIN vehiculos v ON v.id = va.vehiculo_id
       WHERE p.estado = 'VIGENTE' AND p.id <> ?
         AND ${normalizar} = (SELECT ${normalizar} FROM vehiculo_asignaciones va2
                                JOIN vehiculos v ON v.id = va2.vehiculo_id WHERE va2.id = ?)`;
    const [ant] = await conn.query(
      `${base} AND (p.fecha_salida < ? OR (p.fecha_salida = ? AND p.id < ?))
        ORDER BY p.fecha_salida DESC, p.id DESC LIMIT 1`,
      [p.id, p.asignacion_id, p.fecha_salida, p.fecha_salida, p.id]
    );
    const [sig] = await conn.query(
      `${base} AND p.hora_salida_real IS NOT NULL AND (p.fecha_salida > ? OR (p.fecha_salida = ? AND p.id > ?))
        ORDER BY p.fecha_salida ASC, p.id ASC LIMIT 1`,
      [p.id, p.asignacion_id, p.fecha_salida, p.fecha_salida, p.id]
    );
    return { anterior: ant[0] || null, siguiente: sig[0] || null };
  },

  // Mensaje cuando la papeleta anterior del vehículo aún no completa sus kilometrajes.
  mensajeAnteriorPendiente(anterior) {
    const f = anterior.fecha_salida ? ` (${anterior.fecha_salida.slice(0, 10).split('-').reverse().join('/')})` : '';
    return `Los kilometrajes se registran en orden: primero complete la papeleta ${anterior.numero}${f} de este vehículo, que aún no registra su retorno`;
  },

  // Papeletas de varios días: la salida y el retorno salen de la rendición por día.
  async esVariosDias(conn, id) {
    const [[f]] = await conn.query(
      'SELECT DATEDIFF(DATE(fecha_retorno), DATE(fecha_salida)) AS d FROM papeletas_salida WHERE id = ?',
      [id]
    );
    return Boolean(f && f.d > 0);
  },

  // Corrección 4: la salida y el retorno solo se registran una vez (condición en el UPDATE).
  // Salida y/o retorno real. Acepta { salida: {hora, km}, retorno: {hora, km} } (uno o ambos,
  // en la misma transacción) o el formato anterior { tipo: 'S'|'R', hora, km }.
  // Cada uno se registra una sola vez: la fila se bloquea y los UPDATE son condicionales.
  // Borrar lo registrado por error: 'retorno' o 'salida' (la salida arrastra el retorno).
  // No se borra si la siguiente papeleta del vehículo ya salió (rompería la continuidad del odómetro).
  async borrarMovimiento(conn, id, que) {
    if (!['salida', 'retorno'].includes(que)) throw errorNegocio("Indique qué borrar: 'salida' o 'retorno'");
    const [filas] = await conn.query('SELECT * FROM papeletas_salida WHERE id = ? FOR UPDATE', [id]);
    const p = filas[0];
    if (!p) throw errorNegocio('Papeleta no encontrada', 404);
    if (p.estado !== 'VIGENTE') throw errorNegocio('La papeleta está anulada', 409);
    if (que === 'retorno' && !p.hora_retorno_real) throw errorNegocio('No hay retorno registrado', 409);
    if (que === 'salida' && !p.hora_salida_real) throw errorNegocio('No hay salida registrada', 409);
    const { siguiente } = await this.continuidadKm(conn, p);
    if (siguiente) {
      throw errorNegocio(`No se puede borrar: la papeleta ${siguiente.numero} de este vehículo ya salió con ${siguiente.km_salida} km`, 409);
    }
    if (que === 'retorno') {
      await conn.query('UPDATE papeletas_salida SET hora_retorno_real = NULL, km_retorno = NULL WHERE id = ?', [id]);
      return 'Retorno borrado';
    }
    await conn.query(
      'UPDATE papeletas_salida SET hora_salida_real = NULL, km_salida = NULL, hora_retorno_real = NULL, km_retorno = NULL WHERE id = ?',
      [id]
    );
    return p.hora_retorno_real ? 'Salida y retorno borrados' : 'Salida borrada';
  },

  async registrarMovimiento(conn, id, cuerpo) {
    if (await this.esVariosDias(conn, id)) {
      throw errorNegocio('Papeleta de varios días: la salida y el retorno se registran en la Rendición por día', 409);
    }
    if (cuerpo.borrar) return this.borrarMovimiento(conn, id, cuerpo.borrar);
    let { salida, retorno } = cuerpo;
    if (cuerpo.tipo !== undefined) {
      if (!['S', 'R'].includes(cuerpo.tipo)) throw errorNegocio("tipo debe ser 'S' (salida) o 'R' (retorno)");
      if (cuerpo.tipo === 'S') salida = { hora: cuerpo.hora, km: cuerpo.km };
      else retorno = { hora: cuerpo.hora, km: cuerpo.km };
    }
    if (!salida && !retorno) throw errorNegocio('Indique la salida o el retorno');
    const validar = (m, nombre) => {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(m.hora || '')) throw errorNegocio(`La hora de ${nombre} debe tener el formato HH:MM`);
      const km = Number(m.km);
      if (m.km === '' || m.km === null || !Number.isInteger(km) || km < 0) {
        throw errorNegocio(`El kilometraje de ${nombre} debe ser un número entero`);
      }
      return { hora: m.hora, km };
    };
    if (salida) salida = validar(salida, 'salida');
    if (retorno) retorno = validar(retorno, 'retorno');

    const [filas] = await conn.query('SELECT * FROM papeletas_salida WHERE id = ? FOR UPDATE', [id]);
    const p = filas[0];
    if (!p) throw errorNegocio('Papeleta no encontrada', 404);
    if (p.estado !== 'VIGENTE') throw errorNegocio('La papeleta está anulada', 409);

    // Continuidad del odómetro: la salida = retorno de la papeleta anterior del vehículo, y el
    // retorno no se cambia si la siguiente ya salió con ese km.
    const { anterior, siguiente } = await this.continuidadKm(conn, p);
    const exigirKmSalida = (km) => {
      if (!anterior) return;
      if (!anterior.hora_retorno_real) throw errorNegocio(this.mensajeAnteriorPendiente(anterior), 409);
      if (km !== anterior.km_retorno) {
        throw errorNegocio(`El km de salida debe ser ${anterior.km_retorno}: es el km con que retornó el vehículo en la papeleta ${anterior.numero}`);
      }
    };
    const exigirKmRetorno = (km) => {
      if (siguiente && km !== siguiente.km_salida) {
        throw errorNegocio(`No se puede cambiar el km de retorno: la papeleta ${siguiente.numero} ya salió con ${siguiente.km_salida} km`, 409);
      }
    };

    // Corrección (solo gestores, lo exige el controlador): sobrescribe lo ya registrado.
    if (cuerpo.corregir) {
      if (!p.hora_salida_real && !salida) throw errorNegocio('No hay salida registrada para corregir', 409);
      if (salida && salida.km !== p.km_salida) exigirKmSalida(salida.km);
      if (retorno && retorno.km !== p.km_retorno) exigirKmRetorno(retorno.km);
      const s = salida || { hora: p.hora_salida_real, km: p.km_salida };
      const tieneRetorno = Boolean(retorno || p.hora_retorno_real);
      const kmRet = retorno ? retorno.km : p.km_retorno;
      if (tieneRetorno && kmRet <= s.km) throw errorNegocio(`El km de retorno debe ser mayor que el de salida (${s.km})`);
      await conn.query(
        `UPDATE papeletas_salida SET hora_salida_real = ?, km_salida = ?
           ${retorno ? ', hora_retorno_real = ?, km_retorno = ?' : ''} WHERE id = ?`,
        retorno ? [s.hora, s.km, retorno.hora, retorno.km, id] : [s.hora, s.km, id]
      );
      return 'Movimiento corregido';
    }

    if (salida) {
      if (p.hora_salida_real) throw errorNegocio('La salida ya fue registrada', 409);
      exigirKmSalida(salida.km);
      const [r] = await conn.query(
        `UPDATE papeletas_salida SET hora_salida_real = ?, km_salida = ?
          WHERE id = ? AND estado = 'VIGENTE' AND hora_salida_real IS NULL`,
        [salida.hora, salida.km, id]
      );
      if (r.affectedRows === 0) throw errorNegocio('La salida ya fue registrada', 409);
    }

    if (retorno) {
      const kmSalida = salida ? salida.km : p.km_salida;
      if (!salida && !p.hora_salida_real) throw errorNegocio('Primero registre la salida', 409);
      if (p.hora_retorno_real) throw errorNegocio('El retorno ya fue registrado', 409);
      if (retorno.km <= kmSalida) throw errorNegocio(`El km de retorno debe ser mayor que el de salida (${kmSalida})`);
      exigirKmRetorno(retorno.km);
      const [r] = await conn.query(
        `UPDATE papeletas_salida SET hora_retorno_real = ?, km_retorno = ?
          WHERE id = ? AND estado = 'VIGENTE' AND hora_salida_real IS NOT NULL AND hora_retorno_real IS NULL`,
        [retorno.hora, retorno.km, id]
      );
      if (r.affectedRows === 0) throw errorNegocio('El retorno ya fue registrado', 409);
    }
    if (salida && retorno) return 'Salida y retorno registrados';
    return salida ? 'Salida registrada' : 'Retorno registrado';
  },

  async anular(conn, id, motivo, usuarioId) {
    if (!motivo || !motivo.trim()) throw errorNegocio('Indique el motivo de la anulación');
    const [r] = await conn.query(
      `UPDATE papeletas_salida
          SET estado = 'ANULADA', motivo_anulacion = ?, fecha_anulacion = NOW(), anulado_por = ?
        WHERE id = ? AND estado = 'VIGENTE' AND hora_salida_real IS NULL`,
      [motivo.trim().toUpperCase().slice(0, 255), usuarioId, id]
    );
    if (r.affectedRows === 0) throw errorNegocio('Solo se anulan papeletas vigentes que aún no registran salida', 409);
    await conn.query("UPDATE vales_combustible SET estado = 'ANULADO' WHERE papeleta_id = ? AND estado = 'VIGENTE'", [id]);
  },

  // ===== RENDICIÓN POR DÍA =====
  // Un día por cada fecha entre la salida y el retorno (inclusive), solo si la comisión dura más de un día.
  diasDeComision(papeleta) {
    const inicio = new Date(`${papeleta.fecha_salida.slice(0, 10)}T00:00:00Z`);
    const fin = new Date(`${papeleta.fecha_retorno.slice(0, 10)}T00:00:00Z`);
    const dias = [];
    for (let d = new Date(inicio), n = 1; d <= fin; d.setUTCDate(d.getUTCDate() + 1), n += 1) {
      dias.push({ dia: n, fecha: d.toISOString().slice(0, 10) });
    }
    return dias.length > 1 ? dias : [];
  },

  // Comprobantes de combustible (partida 23.1.3.1.1) de las rendiciones de formatos del chofer,
  // con la fecha indicada, libres o ya enlazados a esta papeleta.
  async comprobantesCombustible(db, { choferId, fechas, papeletaId }) {
    if (!fechas.length) return [];
    const [filas] = await db.query(
      `SELECT r.id AS rendicion_id, r.numero_comprobante, DATE_FORMAT(r.fecha_comprobante, '%Y-%m-%d') AS fecha,
              r.monto, pr.razon_social AS proveedor, tc.nombre AS tipo_comprobante, fe.numero_documento AS formato,
              pdc.id AS enlace_id, dd.papeleta_id AS enlazado_papeleta_id
         FROM rendiciones r
         JOIN formato_emisiones_detalles fd ON fd.id = r.formato_emisiones_detalles_id
         JOIN clasificadores cl ON cl.id = fd.clasificador_id
         JOIN formato_emisiones fe ON fe.id = fd.formato_emision_id
         LEFT JOIN proveedores pr ON pr.id = r.proveedor_id
         LEFT JOIN tipo_comprobante tc ON tc.id = r.tipo_comprobante_id
         LEFT JOIN papeleta_dia_combustibles pdc ON pdc.rendicion_id = r.id
         LEFT JOIN papeleta_detalles_dia dd ON dd.id = pdc.detalle_dia_id
        WHERE REPLACE(cl.partida, ' ', '') = ? AND fe.usuario_id = ?
          AND fe.estado_emision NOT IN ('ANULADO', 'CANCELADO')
          AND r.fecha_comprobante IN (?)
          AND (pdc.id IS NULL OR dd.papeleta_id = ?)
        ORDER BY r.fecha_comprobante, r.id`,
      [PARTIDA_COMBUSTIBLE, choferId, fechas, papeletaId]
    );
    return filas.map((f) => ({ ...f, monto: Number(f.monto) }));
  },

  async obtenerRendicion(papeleta) {
    const [guardados] = await pool.query(
      `SELECT id, dia, km_salida, km_retorno, observaciones, destino AS destino_texto
         FROM papeleta_detalles_dia WHERE papeleta_id = ? ORDER BY dia`,
      [papeleta.id]
    );
    const ids = guardados.map((g) => g.id);
    const [rutas] = ids.length
      ? await pool.query(
          `SELECT detalle_dia_id, origen, TIME_FORMAT(hora_salida, '%H:%i') AS hora_salida, km_salida,
                  destino, TIME_FORMAT(hora_llegada, '%H:%i') AS hora_llegada, km_llegada
             FROM papeleta_dia_rutas WHERE detalle_dia_id IN (?) ORDER BY detalle_dia_id, orden`,
          [ids]
        )
      : [[]];
    const [enlaces] = ids.length
      ? await pool.query(
          'SELECT detalle_dia_id, rendicion_id, combustible_id, galones FROM papeleta_dia_combustibles WHERE detalle_dia_id IN (?)',
          [ids]
        )
      : [[]];
    const dias = this.diasDeComision(papeleta);
    const disponibles = await this.comprobantesCombustible(pool, {
      choferId: papeleta.chofer_id, fechas: dias.map((d) => d.fecha), papeletaId: papeleta.id,
    });
    const porDia = new Map(guardados.map((g) => [g.dia, g]));
    return dias.map((d) => {
      const g = porDia.get(d.dia);
      return {
        ...d,
        guardado: Boolean(g),
        km_salida: g ? g.km_salida : null,
        km_retorno: g ? g.km_retorno : null,
        observaciones: g?.observaciones || '',
        rutas: g ? rutas.filter((r) => r.detalle_dia_id === g.id).map(({ detalle_dia_id: x, ...r }) => r) : [],
        combustibles: g
          ? enlaces.filter((e) => e.detalle_dia_id === g.id).map((e) => ({ ...e, detalle_dia_id: undefined, galones: Number(e.galones) }))
          : [],
        comprobantes: disponibles.filter((c) => c.fecha === d.fecha),
      };
    });
  },

  // Contexto de orden para la rendición: km con que debe arrancar el día 1, si la papeleta anterior
  // del vehículo está pendiente y el km fijo de retorno si la siguiente ya salió.
  async ordenRendicion(conn, papeleta) {
    const { anterior, siguiente } = await this.continuidadKm(conn, papeleta);
    return {
      anterior,
      siguiente,
      km_inicio: anterior && anterior.hora_retorno_real ? anterior.km_retorno : null,
      anterior_pendiente: anterior && !anterior.hora_retorno_real
        ? { numero: anterior.numero, fecha_salida: anterior.fecha_salida, mensaje: this.mensajeAnteriorPendiente(anterior) }
        : null,
      km_fin_fijo: siguiente ? siguiente.km_salida : null,
      siguiente_numero: siguiente ? siguiente.numero : null,
    };
  },

  // La salida y el retorno de una papeleta de varios días se toman de su rendición:
  // salida = primer tramo y km del día 1; retorno = último tramo y km del último día (si ya se rindió).
  async sincronizarMovimientoDesdeRendicion(conn, papeleta) {
    const ultimoDia = this.diasDeComision(papeleta).length;
    const [filas] = await conn.query(
      `SELECT dia, TIME_FORMAT(hora_salida, '%H:%i') AS hs, km_salida, TIME_FORMAT(hora_retorno, '%H:%i') AS hr, km_retorno
         FROM papeleta_detalles_dia WHERE papeleta_id = ? ORDER BY dia`,
      [papeleta.id]
    );
    const d1 = filas.find((f) => f.dia === 1);
    const fin = filas.find((f) => f.dia === ultimoDia);
    await conn.query(
      `UPDATE papeletas_salida SET hora_salida_real = ?, km_salida = ?, hora_retorno_real = ?, km_retorno = ? WHERE id = ?`,
      [d1 ? d1.hs : null, d1 ? d1.km_salida : null, d1 && fin ? fin.hr : null, d1 && fin ? fin.km_retorno : null, papeleta.id]
    );
  },

  // Quita el último día rendido (los días se borran en orden inverso, igual que se registran).
  async borrarDiaRendicion(conn, papeleta, dia) {
    await conn.query('SELECT id FROM papeletas_salida WHERE id = ? FOR UPDATE', [papeleta.id]);
    const [guardados] = await conn.query('SELECT dia FROM papeleta_detalles_dia WHERE papeleta_id = ? ORDER BY dia', [papeleta.id]);
    if (!guardados.length) throw errorNegocio('No hay días rendidos', 409);
    const ultimo = guardados[guardados.length - 1].dia;
    if (Number(dia) !== ultimo) throw errorNegocio(`Solo se puede borrar el último día rendido (día ${ultimo})`, 409);
    const { siguiente } = await this.continuidadKm(conn, papeleta);
    if (siguiente) {
      throw errorNegocio(`No se puede borrar: la papeleta ${siguiente.numero} de este vehículo ya salió con ${siguiente.km_salida} km`, 409);
    }
    await conn.query('DELETE FROM papeleta_detalles_dia WHERE papeleta_id = ? AND dia = ?', [papeleta.id, ultimo]);
    await this.sincronizarMovimientoDesdeRendicion(conn, papeleta);
    return `Día ${ultimo} borrado`;
  },

  // Un solo "Guardar" que crea o actualiza cada día: tramos, km y combustible enlazado.
  // Orden del odómetro: el día 1 sale con el retorno de la papeleta anterior del vehículo (que debe
  // estar completa), cada día sale con el retorno del anterior, no se saltan días y, si la siguiente
  // papeleta ya salió, el último día retorna con ese km. Al final la papeleta toma su salida y retorno.
  async guardarRendicion(conn, papeleta, dias) {
    const validos = new Map(this.diasDeComision(papeleta).map((d) => [d.dia, d.fecha]));
    if (!validos.size) throw errorNegocio('La comisión dura un solo día: no requiere rendición por día');
    if (!Array.isArray(dias) || !dias.length) throw errorNegocio('Envíe al menos un día');
    const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
    // El km del día se toma de sus tramos: salida del primero y llegada del último.
    const ordenados = [...dias]
      .map((d) => {
        const rutas = Array.isArray(d.rutas) ? d.rutas : [];
        return { ...d, rutas, km_salida: rutas[0]?.km_salida, km_retorno: rutas[rutas.length - 1]?.km_llegada };
      })
      .sort((a, b) => Number(a.dia) - Number(b.dia));
    const ultimoDia = Math.max(...validos.keys());

    await conn.query('SELECT id FROM papeletas_salida WHERE id = ? FOR UPDATE', [papeleta.id]);
    const orden = await this.ordenRendicion(conn, papeleta);
    if (orden.anterior_pendiente) throw errorNegocio(orden.anterior_pendiente.mensaje, 409);

    const [guardados] = await conn.query('SELECT dia, km_retorno FROM papeleta_detalles_dia WHERE papeleta_id = ? FOR UPDATE', [papeleta.id]);
    const kmRetornoGuardado = new Map(guardados.map((g) => [g.dia, g.km_retorno]));
    const kmRetornoEnviado = new Map(ordenados.map((d) => [Number(d.dia), Number(d.km_retorno)]));
    const presentes = new Set([...kmRetornoGuardado.keys(), ...kmRetornoEnviado.keys()]);

    for (const d of ordenados) {
      const dia = Number(d.dia);
      const fecha = validos.get(dia);
      if (!fecha) throw errorNegocio(`Día ${d.dia} fuera del rango de la comisión`);
      const etiqueta = `Día ${dia} (${fecha.split('-').reverse().join('/')})`;
      if (dia > 1 && !presentes.has(dia - 1)) {
        throw errorNegocio(`${etiqueta}: registre los días en orden; primero complete el día ${dia - 1}`);
      }

      const rutas = Array.isArray(d.rutas) ? d.rutas : [];
      if (!rutas.length) throw errorNegocio(`${etiqueta}: agregue al menos un tramo (origen y destino)`);
      rutas.forEach((r, i) => {
        const t = `${etiqueta}, tramo ${i + 1}`;
        if (!String(r.origen || '').trim() || !String(r.destino || '').trim()) throw errorNegocio(`${t}: origen y destino son obligatorios`);
        if (!HORA.test(r.hora_salida || '') || !HORA.test(r.hora_llegada || '')) throw errorNegocio(`${t}: horas de salida y llegada (HH:MM)`);
        if (r.hora_llegada < r.hora_salida) throw errorNegocio(`${t}: la llegada no puede ser antes de la salida`);
        if (i > 0 && r.hora_salida < rutas[i - 1].hora_llegada) {
          throw errorNegocio(`${t}: no puede salir antes de la llegada del tramo ${i} (${rutas[i - 1].hora_llegada})`);
        }
        // Km del tramo: enteros, la llegada no menor que la salida y encadenado con el tramo anterior.
        const ks = Number(r.km_salida);
        const kl = Number(r.km_llegada);
        if (r.km_salida === '' || r.km_salida == null || r.km_llegada === '' || r.km_llegada == null
          || !Number.isInteger(ks) || !Number.isInteger(kl) || ks < 0) {
          throw errorNegocio(`${t}: km de salida y de llegada (enteros) obligatorios`);
        }
        if (kl < ks) throw errorNegocio(`${t}: el km de llegada no puede ser menor que el de salida (${ks})`);
        if (i > 0 && ks !== Number(rutas[i - 1].km_llegada)) {
          throw errorNegocio(`${t}: el km de salida debe ser ${rutas[i - 1].km_llegada} (llegada del tramo ${i})`);
        }
      });

      const kms = Number(d.km_salida);
      const kmr = Number(d.km_retorno);
      const kmEsperado = dia === 1 ? orden.km_inicio : (kmRetornoEnviado.get(dia - 1) ?? kmRetornoGuardado.get(dia - 1));
      if (kmEsperado != null && kms !== Number(kmEsperado)) {
        throw errorNegocio(
          `${etiqueta}, tramo 1: el km de salida debe ser ${kmEsperado} (${dia === 1 ? `retorno de la papeleta ${orden.anterior.numero}` : `llegada del último tramo del día ${dia - 1}`})`
        );
      }
      if (dia === ultimoDia && orden.km_fin_fijo != null && kmr !== Number(orden.km_fin_fijo)) {
        throw errorNegocio(`${etiqueta}: el km de llegada del último tramo debe ser ${orden.km_fin_fijo} (la papeleta ${orden.siguiente_numero} ya salió con ese km)`);
      }

      const combustibles = Array.isArray(d.combustibles) ? d.combustibles : [];
      if (combustibles.length) {
        const permitidos = await this.comprobantesCombustible(conn, { choferId: papeleta.chofer_id, fechas: [fecha], papeletaId: papeleta.id });
        const vistos = new Set();
        for (const c of combustibles) {
          const comp = permitidos.find((x) => x.rendicion_id === Number(c.rendicion_id));
          if (!comp) throw errorNegocio(`${etiqueta}: el comprobante no es de combustible del chofer en esa fecha o ya está enlazado a otra papeleta`);
          if (vistos.has(comp.rendicion_id)) throw errorNegocio(`${etiqueta}: el comprobante ${comp.numero_comprobante} está repetido`);
          vistos.add(comp.rendicion_id);
          if (!(Number(c.galones) > 0)) throw errorNegocio(`${etiqueta}: indique los galones del comprobante ${comp.numero_comprobante}`);
          const [ok] = await conn.query(
            `SELECT id FROM combustibles WHERE id = ? AND (activo = 1 OR EXISTS (
               SELECT 1 FROM papeleta_dia_combustibles WHERE combustible_id = ? AND rendicion_id = ?))`,
            [c.combustible_id, c.combustible_id, comp.rendicion_id]
          );
          if (!ok.length) throw errorNegocio(`${etiqueta}: seleccione el tipo de combustible del comprobante ${comp.numero_comprobante}`);
        }
      }

      const destinoTexto = [rutas[0].origen, ...rutas.map((r) => r.destino)].map((x) => String(x).trim().toUpperCase()).join(' → ');
      await conn.query(
        `INSERT INTO papeleta_detalles_dia
           (papeleta_id, dia, fecha, destino, hora_salida, km_salida, hora_retorno, km_retorno,
            comprobante, galones, monto, observaciones)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)
         ON DUPLICATE KEY UPDATE destino = VALUES(destino), hora_salida = VALUES(hora_salida),
           km_salida = VALUES(km_salida), hora_retorno = VALUES(hora_retorno), km_retorno = VALUES(km_retorno),
           comprobante = NULL, galones = NULL, monto = NULL, observaciones = VALUES(observaciones)`,
        [
          papeleta.id, dia, fecha, destinoTexto, rutas[0].hora_salida, kms, rutas[rutas.length - 1].hora_llegada, kmr,
          d.observaciones ? String(d.observaciones).trim() : null,
        ]
      );
      const [[{ id: detalleId }]] = await conn.query('SELECT id FROM papeleta_detalles_dia WHERE papeleta_id = ? AND dia = ?', [papeleta.id, dia]);
      await conn.query('DELETE FROM papeleta_dia_rutas WHERE detalle_dia_id = ?', [detalleId]);
      await conn.query('DELETE FROM papeleta_dia_combustibles WHERE detalle_dia_id = ?', [detalleId]);
      for (const [i, r] of rutas.entries()) {
        await conn.query(
          `INSERT INTO papeleta_dia_rutas (detalle_dia_id, orden, origen, hora_salida, km_salida, destino, hora_llegada, km_llegada)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            detalleId, i + 1, String(r.origen).trim().toUpperCase(), r.hora_salida, Number(r.km_salida),
            String(r.destino).trim().toUpperCase(), r.hora_llegada, Number(r.km_llegada),
          ]
        );
      }
      for (const c of combustibles) {
        await conn.query(
          'INSERT INTO papeleta_dia_combustibles (detalle_dia_id, rendicion_id, combustible_id, galones) VALUES (?, ?, ?, ?)',
          [detalleId, Number(c.rendicion_id), Number(c.combustible_id), Number(c.galones)]
        );
      }
    }

    // Toda la cadena guardada debe seguir encadenada (p. ej. si se cambió el retorno de un día intermedio).
    const [cadena] = await conn.query('SELECT dia, km_salida, km_retorno FROM papeleta_detalles_dia WHERE papeleta_id = ? ORDER BY dia', [papeleta.id]);
    cadena.forEach((c, i) => {
      if (c.dia !== i + 1) throw errorNegocio(`Registre los días en orden: falta el día ${i + 1}`);
      if (i > 0 && c.km_salida !== cadena[i - 1].km_retorno) {
        throw errorNegocio(`Día ${c.dia}: su km de salida (${c.km_salida}) debe ser el retorno del día ${c.dia - 1} (${cadena[i - 1].km_retorno})`);
      }
    });
    await this.sincronizarMovimientoDesdeRendicion(conn, papeleta);
  },
};

module.exports = Papeleta;
