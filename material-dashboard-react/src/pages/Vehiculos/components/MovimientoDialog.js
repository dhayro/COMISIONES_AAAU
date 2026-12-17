import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  TextField,
  Tooltip,
} from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EditIcon from '@mui/icons-material/Edit';
import LockIcon from '@mui/icons-material/Lock';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import Swal from 'sweetalert2';
import MDBox from 'components/MDBox';
import MDButton from 'components/MDButton';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import api from 'services/api';
import { errorAlerta } from './comunes';

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const VACIO = { hora: '', km: '' };

const horaActual = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const aHHMM = (h) => (h ? String(h).slice(0, 5) : '');
const enBlanco = (v) => v.hora === '' && v.km === '';

// Errores por campo de un bloque. Un bloque vacío no se valida (no se registra).
const erroresBloque = (v, kmMinimo) => {
  if (enBlanco(v)) return {};
  const e = {};
  if (!HORA.test(v.hora)) e.hora = 'Ingrese la hora';
  if (v.km === '') e.km = 'Ingrese el kilometraje';
  else if (kmMinimo !== null && Number(v.km) <= kmMinimo) e.km = `Debe ser mayor que ${kmMinimo}`;
  return e;
};

// Salida y retorno real del vehículo en un solo formulario: se puede llenar solo la salida
// o ambas a la vez, y se guarda con un único botón. Lo ya registrado queda bloqueado.
function MovimientoDialog({ abierto, papeleta, onCerrar, onGuardado, onActualizado }) {
  const pantallaPequena = useMediaQuery('(max-width:600px)');
  const [salida, setSalida] = useState(VACIO);
  const [retorno, setRetorno] = useState(VACIO);
  const [intento, setIntento] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  // Papeletas vecinas del mismo vehículo: el km de salida se hereda del retorno anterior.
  const [cont, setCont] = useState({ anterior: null, siguiente: null });
  const kmSalidaRef = useRef(null);
  const kmRetornoRef = useRef(null);

  useEffect(() => {
    if (!abierto || !papeleta) return undefined;
    setSalida({ hora: aHHMM(papeleta.hora_salida_real), km: papeleta.km_salida ?? '' });
    setRetorno({ hora: aHHMM(papeleta.hora_retorno_real), km: papeleta.km_retorno ?? '' });
    setIntento(false);
    setCorrigiendo(false);
    setCont({ anterior: null, siguiente: null });
    let vigente = true;
    api
      .obtenerKmContinuidadPapeleta(papeleta.id)
      .then((c) => {
        if (!vigente) return;
        setCont(c);
        const km = c.anterior?.hora_retorno_real ? c.anterior.km_retorno : null;
        if (km !== null && !papeleta.hora_salida_real) setSalida((s) => ({ ...s, km: String(km) }));
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [abierto, papeleta]);

  if (!papeleta) return null;
  const salidaRegistrada = Boolean(papeleta.hora_salida_real);
  const retornoRegistrado = Boolean(papeleta.hora_retorno_real);
  const puedeCorregir = Boolean(papeleta.puede_corregir_movimiento);
  const { anterior, siguiente } = cont;
  const kmSalidaFijo = anterior?.hora_retorno_real ? anterior.km_retorno : null;
  const anteriorPendiente = Boolean(anterior && !anterior.hora_retorno_real);
  const kmRetornoFijo = siguiente ? siguiente.km_salida : null;
  const salidaEditable =
    corrigiendo || (!salidaRegistrada && !anteriorPendiente && Boolean(papeleta.puede_salida));
  // Sin salida registrada, el retorno se puede llenar junto con ella (mismo permiso).
  const retornoEditable =
    corrigiendo || (!retornoRegistrado && (salidaRegistrada ? Boolean(papeleta.puede_retorno) : salidaEditable));

  const kmSalidaNum = salida.km === '' ? null : Number(salida.km);
  const errSalida = salidaEditable ? erroresBloque(salida, null) : {};
  if (corrigiendo && enBlanco(salida)) errSalida.hora = 'Ingrese la hora';
  const errRetorno = retornoEditable ? erroresBloque(retorno, kmSalidaNum) : {};
  if (retornoEditable && !enBlanco(retorno) && !salidaRegistrada && enBlanco(salida)) {
    errRetorno.km = errRetorno.km || 'Complete primero la salida';
  }
  if (corrigiendo && retornoRegistrado && enBlanco(retorno)) errRetorno.hora = 'Ingrese la hora';
  const enviaSalida = salidaEditable && !enBlanco(salida);
  const enviaRetorno = retornoEditable && !enBlanco(retorno);
  const hayErrores = Object.keys(errSalida).length > 0 || Object.keys(errRetorno).length > 0;
  const recorrido = kmSalidaNum !== null && retorno.km !== '' && Number(retorno.km) > kmSalidaNum ? Number(retorno.km) - kmSalidaNum : null;

  const cancelarCorreccion = () => {
    setSalida({ hora: aHHMM(papeleta.hora_salida_real), km: papeleta.km_salida ?? '' });
    setRetorno({ hora: aHHMM(papeleta.hora_retorno_real), km: papeleta.km_retorno ?? '' });
    setIntento(false);
    setCorrigiendo(false);
  };

  const textoBoton = () => {
    if (corrigiendo) return 'Guardar corrección';
    if (enviaSalida && enviaRetorno) return 'Guardar salida y retorno';
    if (enviaSalida) return 'Guardar salida';
    if (enviaRetorno) return 'Guardar retorno';
    return 'Guardar';
  };

  const guardar = async () => {
    setIntento(true);
    if (hayErrores || (!enviaSalida && !enviaRetorno)) return;
    const cuerpo = corrigiendo ? { corregir: true } : {};
    if (enviaSalida) cuerpo.salida = { hora: salida.hora, km: Number(salida.km) };
    if (enviaRetorno) cuerpo.retorno = { hora: retorno.hora, km: Number(retorno.km) };
    setGuardando(true);
    try {
      const r = await api.registrarMovimientoPapeleta(papeleta.id, cuerpo);
      onGuardado(papeleta.id, r.mensaje);
    } catch (error) {
      errorAlerta(error);
    } finally {
      setGuardando(false);
    }
  };

  // Borra lo registrado por error (con confirmación, mismo formato que las demás del sistema).
  const borrar = async (que) => {
    const esSalida = que === 'salida';
    const { isConfirmed } = await Swal.fire({
      title: esSalida ? '¿Borrar la salida?' : '¿Borrar el retorno?',
      text: esSalida
        ? `Se borrarán la salida${retornoRegistrado ? ' y el retorno' : ''} de la papeleta ${papeleta.numero}. Volverá a quedar pendiente de salida.`
        : `Se borrará el retorno de la papeleta ${papeleta.numero}. La salida se mantiene.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Sí, borrar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        Swal.getContainer().style.zIndex = 2000;
      },
    });
    if (!isConfirmed) return;
    setGuardando(true);
    try {
      const r = await api.registrarMovimientoPapeleta(papeleta.id, { borrar: que });
      // El modal sigue abierto y se refresca con la papeleta actualizada (listo para registrar de nuevo).
      await onActualizado(papeleta.id, r.mensaje);
    } catch (error) {
      errorAlerta(error);
    } finally {
      setGuardando(false);
    }
  };

  const alPresionarEnter = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      guardar();
    }
  };

  const bloque = ({ titulo, valores, setValores, editable, registrado, errores, kmRef, kmFijo = null, notaKm = '' }) => {
    const mostrar = (campo) => (intento || valores[campo] !== '') && errores[campo];
    return (
      <Grid item xs={12} md={6}>
        <MDBox p={2} border="1px solid #e0e0e0" borderRadius="lg" bgColor={registrado && !editable ? 'grey-100' : 'white'} height="100%">
          <MDBox display="flex" alignItems="center" justifyContent="space-between" mb={1.5}>
            <MDTypography variant="h6">{titulo}</MDTypography>
            {registrado && !corrigiendo && <Chip size="small" color="success" icon={<CheckCircleIcon />} label="Registrado" />}
            {registrado && corrigiendo && (
              <MDBox display="flex" alignItems="center" gap={0.5}>
                <Chip size="small" color="warning" icon={<EditIcon />} label="Corrigiendo" />
                <Tooltip
                  title={
                    siguiente
                      ? `No se puede borrar: la papeleta ${siguiente.numero} ya salió con este vehículo`
                      : `Borrar ${titulo === 'Salida' ? 'la salida (y el retorno)' : 'el retorno'} registrado por error`
                  }
                >
                  <span>
                    <IconButton size="small" color="error" disabled={Boolean(siguiente) || guardando} onClick={() => borrar(titulo === 'Salida' ? 'salida' : 'retorno')}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </MDBox>
            )}
          </MDBox>
          <TextField
            label="Hora"
            type="time"
            value={valores.hora}
            onChange={(e) => setValores({ ...valores, hora: e.target.value })}
            onKeyDown={alPresionarEnter}
            InputLabelProps={{ shrink: true }}
            disabled={!editable}
            error={Boolean(mostrar('hora'))}
            helperText={mostrar('hora') || ' '}
            fullWidth
            size="small"
            InputProps={{
              endAdornment: editable && (
                <InputAdornment position="end">
                  <Tooltip title="Usar la hora actual">
                    <IconButton
                      size="small"
                      edge="end"
                      onClick={() => {
                        setValores({ ...valores, hora: horaActual() });
                        kmRef.current?.focus();
                      }}
                    >
                      <AccessTimeIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </InputAdornment>
              ),
            }}
          />
          <TextField
            label="Kilometraje"
            value={valores.km}
            inputRef={kmRef}
            inputProps={{ inputMode: 'numeric' }}
            onChange={(e) => setValores({ ...valores, km: e.target.value.replace(/\D/g, '') })}
            onKeyDown={alPresionarEnter}
            disabled={!editable || (kmFijo !== null && editable)}
            error={Boolean(mostrar('km'))}
            helperText={mostrar('km') || (editable && kmFijo !== null ? notaKm : ' ')}
            FormHelperTextProps={{ sx: { color: !mostrar('km') && editable && kmFijo !== null ? '#1565c0' : undefined } }}
            InputProps={{
              endAdornment: editable && kmFijo !== null && (
                <InputAdornment position="end">
                  <Tooltip title={notaKm}>
                    <LockIcon fontSize="small" sx={{ color: '#90a4ae' }} />
                  </Tooltip>
                </InputAdornment>
              ),
            }}
            fullWidth
            size="small"
            sx={{ mt: 1 }}
          />
        </MDBox>
      </Grid>
    );
  };

  const sinPermiso = !salidaEditable && !retornoEditable && !(salidaRegistrada && retornoRegistrado);
  const mostrarCorregir = puedeCorregir && !corrigiendo && salidaRegistrada;

  return (
    <Dialog fullScreen={pantallaPequena} open={abierto} onClose={(e, motivo) => motivo !== 'backdropClick' && onCerrar()} maxWidth="sm" fullWidth>
      <DialogTitle>Reportar salida y retorno del vehículo · {papeleta.numero}</DialogTitle>
      <DialogContent>
        <MDTypography variant="button" color="text">
          {papeleta.placa} · {papeleta.chofer_nombre}
        </MDTypography>
        {anteriorPendiente && !salidaRegistrada && (
          <MDBox mt={1} px={1.5} py={1} borderRadius="md" sx={{ bgcolor: '#fff3e0', border: '1px solid #ffb74d' }}>
            <MDTypography variant="caption" fontWeight="medium" sx={{ color: '#e65100' }}>
              La papeleta {anterior.numero} de este vehículo salió y aún no registra su retorno. Registre primero ese
              retorno: su kilometraje será el de salida de esta papeleta.
            </MDTypography>
          </MDBox>
        )}
        {!salidaRegistrada && salidaEditable && (
          <MDTypography variant="caption" color="text" display="block" mt={0.5}>
            Puede guardar solo la salida ahora y el retorno después, o llenar ambos y guardar una sola vez.
          </MDTypography>
        )}
        <Grid container spacing={2} sx={{ pt: 1.5 }}>
          {bloque({
            titulo: 'Salida',
            valores: salida,
            setValores: setSalida,
            editable: salidaEditable,
            registrado: salidaRegistrada,
            errores: errSalida,
            kmRef: kmSalidaRef,
            kmFijo: kmSalidaFijo,
            notaKm: anterior ? `Km de retorno de la papeleta ${anterior.numero} (no editable)` : '',
          })}
          {bloque({
            titulo: 'Retorno',
            valores: retorno,
            setValores: setRetorno,
            editable: retornoEditable,
            registrado: retornoRegistrado,
            errores: errRetorno,
            kmRef: kmRetornoRef,
            kmFijo: corrigiendo ? kmRetornoFijo : null,
            notaKm: siguiente ? `La papeleta ${siguiente.numero} ya salió con este km (no editable)` : '',
          })}
        </Grid>
        <MDBox mt={1.5} minHeight={24}>
          {recorrido !== null && (
            <MDTypography variant="button" fontWeight="medium">
              Recorrido: {recorrido.toLocaleString('es-PE')} km
            </MDTypography>
          )}
          {mostrarCorregir && (
            <MDTypography variant="caption" color="text" display="block">
              Los datos ya registrados están bloqueados. Para modificarlos pulse «Corregir horas / km».
            </MDTypography>
          )}
          {sinPermiso && (
            <MDTypography variant="button" color="error">
              No tiene permiso para registrar el movimiento de esta papeleta.
            </MDTypography>
          )}
        </MDBox>
      </DialogContent>
      <DialogActions>
        {mostrarCorregir && (
          <MDButton variant="gradient" color="warning" startIcon={<EditIcon />} onClick={() => {
              if (kmSalidaFijo !== null) setSalida((s) => ({ ...s, km: String(kmSalidaFijo) }));
              if (kmRetornoFijo !== null) setRetorno((r) => ({ ...r, km: String(kmRetornoFijo) }));
              setCorrigiendo(true);
            }} sx={{ mr: 'auto' }}>
            Corregir horas / km
          </MDButton>
        )}
        {corrigiendo && (
          <AppButton variante="fantasma" onClick={cancelarCorreccion} sx={{ mr: 'auto' }}>
            Cancelar corrección
          </AppButton>
        )}
        <AppButton variante="fantasma" onClick={onCerrar}>Cerrar</AppButton>
        {(salidaEditable || retornoEditable) && (
          <AppButton variante="primario" onClick={guardar} disabled={guardando || (!enviaSalida && !enviaRetorno)}>
            {guardando ? 'Guardando…' : textoBoton()}
          </AppButton>
        )}
      </DialogActions>
    </Dialog>
  );
}

MovimientoDialog.propTypes = {
  abierto: PropTypes.bool.isRequired,
  papeleta: PropTypes.object,
  onCerrar: PropTypes.func.isRequired,
  onGuardado: PropTypes.func.isRequired,
  onActualizado: PropTypes.func,
};

MovimientoDialog.defaultProps = { papeleta: null, onActualizado: async () => {} };

export default MovimientoDialog;
