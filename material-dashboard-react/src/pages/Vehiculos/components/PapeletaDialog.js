import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Autocomplete,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  TextField,
} from '@mui/material';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import api from 'services/api';
import { aApiFechaHora, aInputFechaHora, errorAlerta, hoyISO, mayus } from './comunes';
import SelectBuscador from 'components/SelectBuscador';

const VACIO = {
  fecha_documento: hoyISO(),
  comisionado_id: null,
  asignacion_id: null,
  personal_adicional: '',
  fecha_salida: '',
  fecha_retorno: '',
  destino: '',
  motivo: '',
};

// Campos obligatorios en el orden del formulario: [campo, etiqueta, mensaje].
const CAMPOS = [
  ['fecha_documento', 'Fecha del documento', 'Ingrese la fecha del documento'],
  ['comisionado_id', 'Comisionado', 'Seleccione el comisionado'],
  ['asignacion_id', 'Chofer asignado (vehículo)', 'Seleccione el vehículo y chofer'],
  ['fecha_salida', 'Fecha y hora de salida', 'Ingrese la fecha y hora de salida'],
  ['fecha_retorno', 'Fecha y hora de retorno', 'Ingrese la fecha y hora de retorno'],
  ['destino', 'Destino', 'Ingrese el destino'],
  ['motivo', 'Motivo de la comisión', 'Ingrese el motivo'],
];

// Formulario de papeleta (alta y edición). Equivale a newpapeleta.php.
function PapeletaDialog({ abierto, papeleta, anio, onCerrar, onGuardado }) {
  const [datos, setDatos] = useState(VACIO);
  const [catalogos, setCatalogos] = useState(null);
  const [ambitoId, setAmbitoId] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [intento, setIntento] = useState(false);
  const [textoPersonal, setTextoPersonal] = useState('');
  const esEdicion = Boolean(papeleta);

  useEffect(() => {
    if (!abierto) return;
    setTextoPersonal('');
    setDatos(
      papeleta
        ? {
            fecha_documento: papeleta.fecha_documento,
            comisionado_id: papeleta.comisionado_id,
            asignacion_id: papeleta.asignacion_id,
            personal_adicional: papeleta.personal_adicional || '',
            fecha_salida: aInputFechaHora(papeleta.fecha_salida),
            fecha_retorno: aInputFechaHora(papeleta.fecha_retorno),
            destino: papeleta.destino,
            motivo: papeleta.motivo,
          }
        : { ...VACIO, fecha_documento: hoyISO() }
    );
    setAmbitoId(papeleta?.ambito_id || null);
    setIntento(false);
  }, [abierto, papeleta]);

  useEffect(() => {
    if (!abierto) return undefined;
    let vigente = true;
    setCatalogos(null);
    api
      .obtenerCatalogosPapeleta(papeleta?.anio || anio, ambitoId)
      .then((c) => {
        if (!vigente) return;
        setCatalogos(c);
        if (!ambitoId) setAmbitoId(c.ambito_id);
      })
      .catch((e) => vigente && errorAlerta(e));
    return () => {
      vigente = false;
    };
  }, [abierto, ambitoId]);

  const cambiar = (campo, valor) => setDatos((d) => ({ ...d, [campo]: valor }));

  // Errores por campo; se muestran en rojo bajo cada campo después del primer intento de grabar.
  const errores = {};
  CAMPOS.forEach(([campo, , mensaje]) => {
    const v = datos[campo];
    if (v === null || v === undefined || String(v).trim() === '') errores[campo] = mensaje;
  });
  if (datos.fecha_salida && datos.fecha_retorno && datos.fecha_retorno < datos.fecha_salida) {
    errores.fecha_retorno = 'No puede ser anterior a la salida';
  }
  const err = (campo) => (intento ? errores[campo] : undefined);
  const faltantes = CAMPOS.filter(([campo]) => errores[campo]).map(([, etiqueta]) => etiqueta);
  const marca = (campo) => ({ required: true, error: Boolean(err(campo)), helperText: err(campo) });

  const guardar = async () => {
    setIntento(true);
    const primero = CAMPOS.find(([campo]) => errores[campo]);
    if (primero) {
      document.getElementById(`papeleta-${primero[0]}`)?.focus();
      return;
    }
    const cuerpo = {
      ...datos,
      ambito_id: ambitoId,
      fecha_salida: aApiFechaHora(datos.fecha_salida),
      fecha_retorno: aApiFechaHora(datos.fecha_retorno),
    };
    setGuardando(true);
    try {
      const r = esEdicion ? await api.actualizarPapeleta(papeleta.id, cuerpo) : await api.crearPapeleta(cuerpo);
      onGuardado(esEdicion ? papeleta.id : r.id, r.mensaje);
    } catch (error) {
      errorAlerta(error);
    } finally {
      setGuardando(false);
    }
  };

  const comisionado = catalogos?.comisionados.find((c) => c.id === datos.comisionado_id) || null;
  const asignacion = catalogos?.asignaciones.find((a) => a.id === datos.asignacion_id) || null;

  // Personal adicional: un solo selector con etiquetas. Cada etiqueta es un usuario de la lista o un nombre
  // escrito a mano (Tab, Enter o coma lo agrega). Se guarda como texto: "NOMBRE 1, NOMBRE 2".
  const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const nombreDe = (v) => norm(typeof v === 'string' ? v : v.nombre);
  const personalElegido = String(datos.personal_adicional || '')
    .split(',')
    .map(norm)
    .filter(Boolean)
    .map((p) => (catalogos?.comisionados || []).find((c) => norm(c.nombre) === p) || p);
  const cambiarPersonal = (valores) => {
    const nombres = [];
    valores.map(nombreDe).filter(Boolean).forEach((n) => !nombres.includes(n) && nombres.push(n));
    cambiar('personal_adicional', nombres.join(', '));
  };
  const agregarEscrito = (texto) => {
    const n = norm(String(texto).replace(/,/g, ' '));
    if (!n) return false;
    const usuario = (catalogos?.comisionados || []).find((c) => norm(c.nombre) === n);
    cambiarPersonal([...personalElegido, usuario || n]);
    setTextoPersonal('');
    return true;
  };
  // No se ofrece a quien ya figura en la papeleta (comisionado y chofer).
  const opcionesPersonal = (catalogos?.comisionados || []).filter(
    (c) => c.id !== datos.comisionado_id && norm(c.nombre) !== norm(asignacion?.chofer_nombre)
  );

  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <Dialog fullScreen={pantallaPequena} open={abierto} onClose={(e, motivo) => motivo !== 'backdropClick' && onCerrar()} maxWidth="md" fullWidth>
      <DialogTitle>{esEdicion ? `Modificar papeleta ${papeleta.numero}` : 'Nueva papeleta de salida'}</DialogTitle>
      <DialogContent>
        {!catalogos ? (
          <CircularProgress sx={{ m: 3 }} />
        ) : (
          <Grid container spacing={2} sx={{ pt: 1 }}>
            <Grid item xs={12} md={4}>
              <TextField label="Tipo de documento" value="PAPELETA DE SALIDA DE VEHÍCULOS" fullWidth size="small" disabled />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                label="Número"
                value={esEdicion ? papeleta.numero : catalogos.numero_propuesto || 'Ámbito sin código'}
                helperText={esEdicion ? '' : 'Propuesto: se confirma al grabar'}
                fullWidth
                size="small"
                disabled
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                label="Fecha del documento"
                id="papeleta-fecha_documento"
                {...marca('fecha_documento')}
                type="date"
                value={datos.fecha_documento}
                onChange={(e) => cambiar('fecha_documento', e.target.value)}
                InputLabelProps={{ shrink: true }}
                fullWidth
                size="small"
              />
            </Grid>
            {catalogos.elige_ambito && !esEdicion && (
              <Grid item xs={12}>
                <SelectBuscador
                  label="Ámbito (prefijo del número)"
                  value={ambitoId || ''}
                  onChange={(v) => {
                    if (!v) return;
                    setAmbitoId(Number(v));
                    cambiar('asignacion_id', null);
                  }}
                  options={catalogos.ambitos.map((a) => ({ value: a.id, label: `${a.codigo} - ${a.nombre_corto}` }))}
                  disableClearable
                  fullWidth
                  size="small"
                />
              </Grid>
            )}
            <Grid item xs={12} md={6}>
              <Autocomplete
                id="papeleta-comisionado_id"
                options={catalogos.comisionados}
                value={comisionado}
                getOptionLabel={(o) => o.nombre}
                isOptionEqualToValue={(o, v) => o.id === v.id}
                onChange={(e, v) => cambiar('comisionado_id', v?.id || null)}
                renderInput={(p) => <TextField {...p} label="Comisionado" size="small" {...marca('comisionado_id')} />}
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <Autocomplete
                id="papeleta-asignacion_id"
                options={catalogos.asignaciones}
                value={asignacion}
                getOptionLabel={(o) => `${o.placa} - ${o.clase} ${o.marca || ''} · ${o.chofer_nombre}`}
                isOptionEqualToValue={(o, v) => o.id === v.id}
                onChange={(e, v) => cambiar('asignacion_id', v?.id || null)}
                noOptionsText="No hay vehículos con chofer asignado en este ámbito"
                renderInput={(p) => <TextField {...p} label="Chofer asignado (vehículo)" size="small" {...marca('asignacion_id')} />}
              />
            </Grid>
            <Grid item xs={12}>
              <Autocomplete
                multiple
                freeSolo
                autoHighlight
                filterSelectedOptions
                options={opcionesPersonal}
                value={personalElegido}
                inputValue={textoPersonal}
                onInputChange={(e, v, motivo) => motivo !== 'reset' && setTextoPersonal(v)}
                getOptionLabel={(o) => (typeof o === 'string' ? o : o.nombre)}
                isOptionEqualToValue={(o, v) => typeof v !== 'string' && o.id === v.id}
                onChange={(e, v) => {
                  cambiarPersonal(v);
                  setTextoPersonal('');
                }}
                onBlur={() => agregarEscrito(textoPersonal)}
                ChipProps={{ size: 'small' }}
                renderOption={(props, o) => (
                  <li {...props} key={o.id}>
                    {o.nombre}
                    {o.ambito_nombre && (
                      <MDTypography component="span" variant="caption" color="text" ml={1}>
                        · {o.ambito_nombre}
                      </MDTypography>
                    )}
                  </li>
                )}
                renderInput={(p) => (
                  <TextField
                    {...p}
                    label="Personal adicional"
                    placeholder={personalElegido.length ? 'Agregar otra persona…' : 'Busque en la lista o escriba un nombre y presione Tab'}
                    helperText="Elija de la lista o escriba un nombre que no esté registrado y presione Tab, Enter o coma para agregarlo."
                    size="small"
                    onKeyDown={(e) => {
                      // Tab o coma agregan lo escrito (si no hay nada escrito, Tab pasa al siguiente campo).
                      if ((e.key === 'Tab' || e.key === ',') && textoPersonal.trim()) {
                        e.preventDefault();
                        agregarEscrito(textoPersonal);
                      }
                    }}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="Fecha y hora de salida"
                id="papeleta-fecha_salida"
                {...marca('fecha_salida')}
                type="datetime-local"
                value={datos.fecha_salida}
                onChange={(e) => cambiar('fecha_salida', e.target.value)}
                InputLabelProps={{ shrink: true }}
                fullWidth
                size="small"
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="Fecha y hora de retorno"
                id="papeleta-fecha_retorno"
                {...marca('fecha_retorno')}
                type="datetime-local"
                value={datos.fecha_retorno}
                onChange={(e) => cambiar('fecha_retorno', e.target.value)}
                InputLabelProps={{ shrink: true }}
                fullWidth
                size="small"
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Destino (entidades)"
                id="papeleta-destino"
                {...marca('destino')}
                value={datos.destino}
                onChange={(e) => cambiar('destino', e.target.value)}
                onBlur={(e) => cambiar('destino', mayus(e.target.value))}
                fullWidth
                multiline
                minRows={2}
                size="small"
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Motivo de la comisión"
                id="papeleta-motivo"
                {...marca('motivo')}
                value={datos.motivo}
                onChange={(e) => cambiar('motivo', e.target.value)}
                onBlur={(e) => cambiar('motivo', mayus(e.target.value))}
                fullWidth
                multiline
                minRows={2}
                size="small"
              />
            </Grid>
            {!catalogos.asignaciones.length && (
              <Grid item xs={12}>
                <MDTypography variant="caption" color="error">
                  No hay vehículos con chofer asignado en este ámbito. Regístrelos en Vehículos → Gestión de vehículos.
                </MDTypography>
              </Grid>
            )}
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        {intento && faltantes.length > 0 && (
          <MDTypography variant="caption" color="error" sx={{ mr: 'auto', pl: 2 }}>
            {errores.fecha_retorno && datos.fecha_retorno
              ? 'Revise los campos marcados en rojo'
              : `Falta completar: ${faltantes.join(', ')}`}
          </MDTypography>
        )}
        <AppButton variante="fantasma" onClick={onCerrar} disabled={guardando}>
          Regresar
        </AppButton>
        <AppButton variante="primario" onClick={guardar} disabled={guardando || !catalogos}>
          {esEdicion ? 'Actualizar' : 'Grabar'}
        </AppButton>
      </DialogActions>
    </Dialog>
  );
}

PapeletaDialog.propTypes = {
  abierto: PropTypes.bool.isRequired,
  papeleta: PropTypes.object,
  anio: PropTypes.number.isRequired,
  onCerrar: PropTypes.func.isRequired,
  onGuardado: PropTypes.func.isRequired,
};

PapeletaDialog.defaultProps = { papeleta: null };

export default PapeletaDialog;
