import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Button,
  Checkbox,
  Chip,
  CircularProgress,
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
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import LocalGasStationIcon from '@mui/icons-material/LocalGasStation';
import LockIcon from '@mui/icons-material/Lock';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import MDBox from 'components/MDBox';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import api from 'services/api';
import Swal from 'sweetalert2';
import { dmy, errorAlerta, mayus } from './comunes';
import SelectBuscador from 'components/SelectBuscador';

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const diaSemana = (ymd) => DIAS_SEMANA[new Date(`${ymd}T12:00:00`).getDay()];
const soles = (n) => Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TRAMO_VACIO = { origen: '', hora_salida: '', km_salida: '', destino: '', hora_llegada: '', km_llegada: '' };
const vacio = (v) => v === '' || v === null || v === undefined;
const miles = (n) => Number(n).toLocaleString('es-PE');

// Check en verde (el tema solo pinta el check del color primario).
const sxCheck = {
  '&.Mui-checked .MuiSvgIcon-root': {
    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 -1 22 22'%3e%3cpath fill='none' stroke='%23fff' stroke-linecap='round' stroke-linejoin='round' stroke-width='2.5' d='M6 10l3 3l6-6'/%3e%3c/svg%3e"), linear-gradient(#43a047, #43a047)`,
    borderColor: '#43a047',
  },
};

const tocado = (d) =>
  d.guardado || d.rutas.some((r) => r.origen || r.destino || r.hora_salida || r.hora_llegada || !vacio(r.km_salida) || !vacio(r.km_llegada));

// Errores de un día. kms(t) = { salida, llegada } efectivos del tramo t (con los encadenados ya aplicados).
const erroresDia = (d, kms) => {
  const e = { rutas: d.rutas.map(() => ({})), combustibles: {} };
  if (!d.rutas.length) e.general = 'Agregue al menos un tramo';
  d.rutas.forEach((r, i) => {
    const k = kms(i);
    if (!r.origen.trim()) e.rutas[i].origen = 'Obligatorio';
    if (!r.destino.trim()) e.rutas[i].destino = 'Obligatorio';
    if (!HORA.test(r.hora_salida)) e.rutas[i].hora_salida = 'Obligatorio';
    else if (i > 0 && HORA.test(d.rutas[i - 1].hora_llegada) && r.hora_salida < d.rutas[i - 1].hora_llegada) {
      e.rutas[i].hora_salida = 'Antes de la llegada anterior';
    }
    if (!HORA.test(r.hora_llegada)) e.rutas[i].hora_llegada = 'Obligatorio';
    else if (HORA.test(r.hora_salida) && r.hora_llegada < r.hora_salida) e.rutas[i].hora_llegada = 'Antes de la salida';
    if (vacio(k.salida)) e.rutas[i].km_salida = 'Obligatorio';
    if (vacio(k.llegada)) e.rutas[i].km_llegada = 'Obligatorio';
    else if (!vacio(k.salida) && Number(k.llegada) < Number(k.salida)) e.rutas[i].km_llegada = `Menor que la salida (${miles(k.salida)})`;
  });
  Object.entries(d.enlaces).forEach(([id, en]) => {
    if (!en.activo) return;
    if (!en.combustible_id) e.combustibles[id] = 'Seleccione el combustible';
    else if (!(Number(en.galones) > 0)) e.combustibles[id] = 'Indique los galones';
  });
  const hay = e.general || e.rutas.some((r) => Object.keys(r).length) || Object.keys(e.combustibles).length;
  return hay ? e : null;
};

// Rendición por día (solo el chofer): tramos del día como "Rutas del Viaje" de formatos, kilometraje
// encadenado (cada día sale con el retorno del anterior) y combustible enlazado a los comprobantes de la
// partida 23.1.3.1.1 de sus rendiciones de formatos (monto y número vienen de ahí; aquí solo tipo y galones).
// La salida y el retorno de la papeleta se toman de aquí: día 1 = salida, último día = retorno.
// Los km van en orden: el día 1 sale con el retorno de la papeleta anterior del vehículo y no se saltan días.
function RendicionDialog({ abierto, papeletaId, onCerrar, onGuardado, onActualizado }) {
  const [info, setInfo] = useState(null);
  const [dias, setDias] = useState([]);
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    if (!abierto || !papeletaId) return undefined;
    let vigente = true;
    setInfo(null);
    setIntento(false);
    api
      .obtenerRendicionPapeleta(papeletaId)
      .then((r) => {
        if (!vigente) return;
        setInfo(r);
        setDias(
          r.dias.map((d) => ({
            ...d,
            observaciones: d.observaciones || '',
            rutas: d.rutas.length
              ? d.rutas.map((r) => ({ ...r, km_salida: r.km_salida ?? '', km_llegada: r.km_llegada ?? '' }))
              : [{ ...TRAMO_VACIO }],
            // Por comprobante disponible: si está enlazado, con su tipo y galones.
            enlaces: Object.fromEntries(
              d.comprobantes.map((c) => {
                const e = d.combustibles.find((x) => x.rendicion_id === c.rendicion_id);
                return [c.rendicion_id, { activo: Boolean(e), combustible_id: e?.combustible_id || '', galones: e ? String(e.galones) : '' }];
              })
            ),
          }))
        );
      })
      .catch((e) => vigente && errorAlerta(e));
    return () => {
      vigente = false;
    };
  }, [abierto, papeletaId, recarga]);

  const pendienteAnterior = info?.anterior_pendiente || null;
  const editable = Boolean(info?.puede_editar) && !pendienteAnterior;
  const ultimo = dias.length ? dias[dias.length - 1].dia : null;
  const ultimoGuardado = [...dias].reverse().find((d) => d.guardado)?.dia ?? null;

  // Km encadenados: cada tramo sale con la llegada del anterior; el primer tramo del día sale con la llegada
  // del último tramo del día anterior (día 1: retorno de la papeleta anterior del vehículo).
  // Si la siguiente papeleta ya salió, el último tramo del último día llega con ese km.
  const llegadaFija = (i, t) =>
    i === dias.length - 1 && t === dias[i].rutas.length - 1 && info?.km_fin_fijo != null ? info.km_fin_fijo : null;
  const kmLlegada = (i, t) => llegadaFija(i, t) ?? dias[i].rutas[t].km_llegada;
  const kmFinDia = (i) => {
    const v = kmLlegada(i, dias[i].rutas.length - 1);
    return vacio(v) ? null : Number(v);
  };
  const kmInicioDia = (i) => (i === 0 ? info?.km_inicio ?? null : kmFinDia(i - 1));
  const salidaFija = (i, t) => (t === 0 ? kmInicioDia(i) : null);
  const kmSalida = (i, t) => {
    if (t > 0) return kmLlegada(i, t - 1);
    return salidaFija(i, 0) ?? dias[i].rutas[0].km_salida;
  };
  const kmsDia = (i) => (t) => ({ salida: kmSalida(i, t), llegada: kmLlegada(i, t) });
  // Orden: un día se habilita cuando todos los anteriores están completos y sin errores.
  const habilitado = (i) => {
    for (let j = 0; j < i; j += 1) if (erroresDia(dias[j], kmsDia(j))) return false;
    return true;
  };

  const borrarDia = async (dia) => {
    const c = await Swal.fire({
      title: `¿Borrar el día ${dia}?`,
      text: dia === ultimo
        ? 'Se quitan sus tramos, km y combustible, y la papeleta queda sin retorno.'
        : 'Se quitan sus tramos, km y combustible.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, borrar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#e53935',
      didOpen: () => {
        Swal.getContainer().style.zIndex = 2000;
      },
    });
    if (!c.isConfirmed) return;
    setGuardando(true);
    try {
      const r = await api.borrarDiaRendicionPapeleta(papeletaId, dia);
      setRecarga((n) => n + 1);
      if (onActualizado) await onActualizado(papeletaId, r.mensaje);
    } catch (error) {
      errorAlerta(error);
    } finally {
      setGuardando(false);
    }
  };

  const cambiarDia = (i, cambios) => setDias((ds) => ds.map((d, j) => (j === i ? { ...d, ...cambios } : d)));
  const soloDigitos = (v) => v.replace(/\D/g, '');
  const cambiarTramo = (i, t, campo, valor) =>
    setDias((ds) => ds.map((d, j) => (j === i ? { ...d, rutas: d.rutas.map((r, k) => (k === t ? { ...r, [campo]: valor } : r)) } : d)));
  const agregarTramo = (i) =>
    setDias((ds) =>
      ds.map((d, j) => {
        if (j !== i) return d;
        const prev = d.rutas[d.rutas.length - 1];
        return { ...d, rutas: [...d.rutas, { ...TRAMO_VACIO, origen: prev?.destino || '', hora_salida: prev?.hora_llegada || '' }] };
      })
    );
  const quitarTramo = (i, t) => setDias((ds) => ds.map((d, j) => (j === i ? { ...d, rutas: d.rutas.filter((x, k) => k !== t) } : d)));
  const cambiarEnlace = (i, id, cambios) =>
    setDias((ds) => ds.map((d, j) => (j === i ? { ...d, enlaces: { ...d.enlaces, [id]: { ...d.enlaces[id], ...cambios } } } : d)));

  const aGuardar = dias.map((d, i) => ({ d, i })).filter(({ d }) => tocado(d));
  const errores = new Map(aGuardar.map(({ d, i }) => [d.dia, erroresDia(d, kmsDia(i))]).filter(([, e]) => e));

  const guardar = async () => {
    setIntento(true);
    if (!aGuardar.length) {
      errorAlerta(new Error('Complete al menos un día'));
      return;
    }
    if (errores.size) return;
    const cuerpo = aGuardar.map(({ d, i }) => ({
      dia: d.dia,
      observaciones: d.observaciones,
      rutas: d.rutas.map((r, t) => ({ ...r, km_salida: Number(kmSalida(i, t)), km_llegada: Number(kmLlegada(i, t)) })),
      combustibles: Object.entries(d.enlaces)
        .filter(([, e]) => e.activo)
        .map(([id, e]) => ({ rendicion_id: Number(id), combustible_id: Number(e.combustible_id), galones: Number(e.galones) })),
    }));
    setGuardando(true);
    try {
      const r = await api.guardarRendicionPapeleta(papeletaId, cuerpo);
      // Se queda abierto para seguir con el día siguiente (la lista de fondo se actualiza).
      if (onActualizado) {
        setRecarga((n) => n + 1);
        await onActualizado(papeletaId, r.mensaje);
      } else {
        onGuardado(papeletaId, r.mensaje);
      }
    } catch (error) {
      errorAlerta(error);
    } finally {
      setGuardando(false);
    }
  };

  const tarjetaDia = (d, i) => {
    const e = intento ? errores.get(d.dia) : null;
    const kmS = kmSalida(i, 0);
    const kmR = kmLlegada(i, d.rutas.length - 1);
    const hayKms = !vacio(kmS) && !vacio(kmR);
    // El recorrido del día solo se muestra si todos los tramos tienen km coherentes.
    const tramoMal = d.rutas.some((r, t) => {
      const a = kmSalida(i, t);
      const b = kmLlegada(i, t);
      return !vacio(a) && !vacio(b) && Number(b) < Number(a);
    });
    const recorrido = hayKms && !tramoMal && Number(kmR) >= Number(kmS) ? Number(kmR) - Number(kmS) : null;
    const completo = d.guardado && !errores.get(d.dia);
    const activo = habilitado(i);
    const rol = [i === 0 && 'Salida de la papeleta', d.dia === ultimo && 'Retorno de la papeleta'].filter(Boolean).join(' · ');
    return (
      <MDBox key={d.dia} mb={2} borderRadius="lg" sx={{ border: `1px solid ${e ? '#f44335' : '#e3e6ea'}`, overflow: 'hidden', opacity: activo ? 1 : 0.6 }}>
        <MDBox px={2} py={1.2} display="flex" alignItems="center" gap={1} sx={{ bgcolor: '#f5f7fa' }}>
          <MDTypography variant="button" fontWeight="bold">
            Día {d.dia} · {diaSemana(d.fecha)} {dmy(d.fecha)}
          </MDTypography>
          {rol && (
            <MDTypography variant="caption" color="text">
              ({rol})
            </MDTypography>
          )}
          <MDBox ml="auto" display="flex" alignItems="center" gap={0.5}>
            {editable && d.dia === ultimoGuardado && (
              <Tooltip title="Borrar este día (los días se borran del último hacia atrás)">
                <IconButton size="small" color="error" onClick={() => borrarDia(d.dia)} disabled={guardando}>
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {completo ? (
              <Chip size="small" color="success" icon={<CheckCircleIcon />} label="Registrado" />
            ) : (
              <Chip size="small" variant="outlined" label="Pendiente" />
            )}
          </MDBox>
        </MDBox>
        {!activo ? (
          <MDBox px={2} py={1.2}>
            <MDTypography variant="caption" color="text" sx={{ fontStyle: 'italic' }}>
              <LockIcon sx={{ fontSize: 14, verticalAlign: 'middle', mr: 0.5 }} />
              Complete primero el día {d.dia - 1} (tramos, horas y km correctos): los kilometrajes se registran en orden.
            </MDTypography>
          </MDBox>
        ) : (
        <MDBox p={2}>
          {/* Rutas del día */}
          <MDTypography variant="caption" fontWeight="bold" color="text" textTransform="uppercase">
            🛣️ Rutas del día
          </MDTypography>
          {d.rutas.map((r, t) => {
            const er = e?.rutas?.[t] || {};
            const sFija = t > 0 ? kmLlegada(i, t - 1) : salidaFija(i, 0);
            const lFija = llegadaFija(i, t);
            const ks = kmSalida(i, t);
            const kl = kmLlegada(i, t);
            // Aviso al instante (sin esperar a "Guardar") si la llegada queda por debajo de la salida.
            const llegadaMenor = !vacio(ks) && !vacio(kl) && Number(kl) < Number(ks) ? `Menor que la salida (${miles(ks)})` : null;
            let ayudaSalida = ' ';
            if (t > 0) ayudaSalida = `Llegada del tramo ${t}`;
            else if (sFija !== null) ayudaSalida = i === 0 ? `Retorno de la ${info.papeleta_anterior}` : `Llegada del día ${d.dia - 1}`;
            else if (i === 0) ayudaSalida = info.papeleta_anterior ? `Será el retorno de la ${info.papeleta_anterior}` : 'Odómetro al salir';
            const candado = <InputAdornment position="end"><LockIcon fontSize="small" sx={{ color: '#90a4ae' }} /></InputAdornment>;
            return (
              // eslint-disable-next-line react/no-array-index-key
              <Grid container spacing={1} key={t} alignItems="flex-start" sx={{ mt: 0.5 }}>
                <Grid item xs={12} md={2.1}>
                  <TextField
                    label="Origen *"
                    placeholder="Ej: Pucallpa"
                    value={r.origen}
                    onChange={(ev) => cambiarTramo(i, t, 'origen', ev.target.value)}
                    onBlur={(ev) => cambiarTramo(i, t, 'origen', mayus(ev.target.value))}
                    error={Boolean(er.origen)}
                    helperText={er.origen}
                    disabled={!editable}
                    size="small"
                    fullWidth
                  />
                </Grid>
                <Grid item xs={6} md={1.7}>
                  <TextField
                    label="Hora salida *"
                    type="time"
                    value={r.hora_salida}
                    onChange={(ev) => cambiarTramo(i, t, 'hora_salida', ev.target.value)}
                    InputLabelProps={{ shrink: true }}
                    error={Boolean(er.hora_salida)}
                    helperText={er.hora_salida}
                    disabled={!editable}
                    size="small"
                    fullWidth
                  />
                </Grid>
                <Grid item xs={6} md={1.4}>
                  <TextField
                    label="Km salida *"
                    value={ks ?? ''}
                    onChange={(ev) => cambiarTramo(i, t, 'km_salida', soloDigitos(ev.target.value))}
                    disabled={!editable || sFija !== null}
                    error={Boolean(er.km_salida)}
                    helperText={er.km_salida || ayudaSalida}
                    InputProps={{ endAdornment: sFija !== null && candado }}
                    inputProps={{ inputMode: 'numeric' }}
                    size="small"
                    fullWidth
                  />
                </Grid>
                <Grid item xs={12} md={2.1}>
                  <TextField
                    label="Destino *"
                    placeholder="Ej: Atalaya"
                    value={r.destino}
                    onChange={(ev) => cambiarTramo(i, t, 'destino', ev.target.value)}
                    onBlur={(ev) => cambiarTramo(i, t, 'destino', mayus(ev.target.value))}
                    error={Boolean(er.destino)}
                    helperText={er.destino}
                    disabled={!editable}
                    size="small"
                    fullWidth
                  />
                </Grid>
                <Grid item xs={6} md={1.7}>
                  <TextField
                    label="Hora llegada *"
                    type="time"
                    value={r.hora_llegada}
                    onChange={(ev) => cambiarTramo(i, t, 'hora_llegada', ev.target.value)}
                    InputLabelProps={{ shrink: true }}
                    error={Boolean(er.hora_llegada)}
                    helperText={er.hora_llegada}
                    disabled={!editable}
                    size="small"
                    fullWidth
                  />
                </Grid>
                <Grid item xs={5} md={2.2}>
                  <TextField
                    label="Km llegada *"
                    value={kl ?? ''}
                    onChange={(ev) => cambiarTramo(i, t, 'km_llegada', soloDigitos(ev.target.value))}
                    disabled={!editable || lFija !== null}
                    error={Boolean(llegadaMenor || er.km_llegada)}
                    helperText={llegadaMenor || er.km_llegada || (lFija !== null ? `La ${info.siguiente_numero} ya salió con este km` : ' ')}
                    InputProps={{ endAdornment: lFija !== null && candado }}
                    inputProps={{ inputMode: 'numeric' }}
                    size="small"
                    fullWidth
                  />
                </Grid>
                <Grid item xs={1} md={0.8} sx={{ textAlign: 'center' }}>
                  {editable && d.rutas.length > 1 && (
                    <Tooltip title="Quitar tramo">
                      <IconButton size="small" color="error" onClick={() => quitarTramo(i, t)}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </Grid>
              </Grid>
            );
          })}
          {e?.general && (
            <MDTypography variant="caption" color="error" display="block">
              {e.general}
            </MDTypography>
          )}
          {editable && (
            <Button size="small" startIcon={<AddIcon />} onClick={() => agregarTramo(i)} sx={{ mt: 0.5 }}>
              Agregar tramo
            </Button>
          )}

          {/* Kilometraje del día: sale de los tramos (salida del primero y llegada del último). */}
          <MDBox mt={1} px={1.5} py={0.8} borderRadius="md" display="inline-flex" gap={2} flexWrap="wrap" sx={{ bgcolor: '#f5f7fa' }}>
            <MDTypography variant="caption" color="text">
              Km del día: <b>{vacio(kmS) ? '—' : miles(kmS)}</b> → <b>{vacio(kmR) ? '—' : miles(kmR)}</b>
            </MDTypography>
            {recorrido !== null && (
              <MDTypography variant="caption" fontWeight="bold" color="dark">
                Recorrido: {miles(recorrido)} km
              </MDTypography>
            )}
          </MDBox>

          {/* Combustible enlazado */}
          <MDTypography variant="caption" fontWeight="bold" color="text" textTransform="uppercase" display="block" mt={1}>
            ⛽ Combustible del día (comprobantes de su rendición)
          </MDTypography>
          {!d.comprobantes.length ? (
            <MDTypography variant="caption" color="text" display="block" sx={{ fontStyle: 'italic' }}>
              No hay comprobantes de combustible del {dmy(d.fecha)} en sus rendiciones de formatos. Cuando los registre allí podrá
              enlazarlos aquí (opcional).
            </MDTypography>
          ) : (
            d.comprobantes.map((c) => {
              const en = d.enlaces[c.rendicion_id] || {};
              const err = e?.combustibles?.[c.rendicion_id];
              const precio = en.activo && Number(en.galones) > 0 ? c.monto / Number(en.galones) : null;
              return (
                <MDBox
                  key={c.rendicion_id}
                  mt={0.8}
                  p={1}
                  borderRadius="md"
                  display="flex"
                  alignItems="center"
                  flexWrap="wrap"
                  gap={1.5}
                  sx={{
                    border: `1px solid ${err ? '#f44335' : en.activo ? '#81c784' : '#e3e6ea'}`,
                    bgcolor: en.activo ? '#f1f8e9' : '#fff',
                  }}
                >
                  <Checkbox
                    checked={Boolean(en.activo)}
                    onChange={(ev) => cambiarEnlace(i, c.rendicion_id, { activo: ev.target.checked })}
                    disabled={!editable}
                    sx={sxCheck}
                  />
                  <LocalGasStationIcon sx={{ color: en.activo ? '#43a047' : '#90a4ae' }} />
                  <MDBox flex="1 1 220px" minWidth={200}>
                    <MDTypography variant="button" fontWeight="bold" display="block" lineHeight={1.2}>
                      {c.numero_comprobante} · S/ {soles(c.monto)}
                    </MDTypography>
                    <MDTypography variant="caption" color="text">
                      {c.proveedor || 'Sin proveedor'} · {c.tipo_comprobante || 'Comprobante'} · Formato {c.formato}
                    </MDTypography>
                  </MDBox>
                  {en.activo && (
                    <>
                      <SelectBuscador
                        label="Combustible *"
                        value={en.combustible_id}
                        onChange={(v) => cambiarEnlace(i, c.rendicion_id, { combustible_id: v })}
                        options={info.combustibles.map((x) => ({ value: x.id, label: x.nombre }))}
                        disabled={!editable}
                        error={Boolean(err) && !en.combustible_id}
                        size="small"
                        sx={{ minWidth: 190 }}
                      />
                      <TextField
                        label="Galones *"
                        value={en.galones}
                        onChange={(ev) => cambiarEnlace(i, c.rendicion_id, { galones: ev.target.value.replace(/[^\d.]/g, '') })}
                        disabled={!editable}
                        error={Boolean(err) && Boolean(en.combustible_id)}
                        inputProps={{ inputMode: 'decimal' }}
                        size="small"
                        sx={{ width: 110 }}
                      />
                      <MDTypography variant="caption" color="text" sx={{ minWidth: 90 }}>
                        {precio !== null ? `S/ ${soles(precio)} x gal.` : ''}
                      </MDTypography>
                    </>
                  )}
                  {err && (
                    <MDTypography variant="caption" color="error" sx={{ width: '100%', pl: 6 }}>
                      {err}
                    </MDTypography>
                  )}
                </MDBox>
              );
            })
          )}

          <TextField
            label="Observaciones"
            value={d.observaciones}
            onChange={(ev) => cambiarDia(i, { observaciones: ev.target.value })}
            disabled={!editable}
            size="small"
            fullWidth
            sx={{ mt: 1.5 }}
          />
        </MDBox>
        )}
      </MDBox>
    );
  };

  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <Dialog fullScreen={pantallaPequena} open={abierto} onClose={(e, motivo) => motivo !== 'backdropClick' && onCerrar()} maxWidth="lg" fullWidth>
      <DialogTitle>Rendición por día {info ? `· Papeleta ${info.numero}` : ''}</DialogTitle>
      <DialogContent>
        {!info ? (
          <CircularProgress sx={{ m: 3 }} />
        ) : (
          <>
            <MDBox mb={1.5}>
              <MDTypography variant="button" color="text">
                {info.placa} · {info.chofer_nombre}
              </MDTypography>
              <MDTypography variant="caption" color="text" display="block">
                Complete los tramos y el kilometraje de cada día, en orden. Aquí se registran la salida (día 1) y el retorno (último día)
                de la papeleta: cada día sale con el km de retorno del anterior. El combustible se enlaza a los comprobantes de su
                rendición de formatos (partida 23.1.3.1.1): solo indique el tipo y los galones.
              </MDTypography>
              {pendienteAnterior && (
                <MDBox mt={1} p={1.2} borderRadius="md" sx={{ bgcolor: '#fff3e0', border: '1px solid #ffb74d' }}>
                  <MDTypography variant="caption" fontWeight="medium" sx={{ color: '#e65100' }}>
                    ⚠️ {pendienteAnterior.mensaje}.
                  </MDTypography>
                </MDBox>
              )}
              {!info.puede_editar && (
                <MDTypography variant="caption" color="warning" display="block" fontWeight="medium">
                  Solo el chofer de la papeleta puede registrar la rendición por día.
                </MDTypography>
              )}
            </MDBox>
            {dias.map(tarjetaDia)}
            {intento && errores.size > 0 && (
              <MDTypography variant="caption" color="error">
                Revise los campos marcados en rojo (días {[...errores.keys()].join(', ')}).
              </MDTypography>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <AppButton variante="fantasma" onClick={onCerrar} disabled={guardando}>
          Regresar
        </AppButton>
        {editable && (
          <AppButton variante="primario" onClick={guardar} disabled={guardando || !info}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </AppButton>
        )}
      </DialogActions>
    </Dialog>
  );
}

RendicionDialog.propTypes = {
  abierto: PropTypes.bool.isRequired,
  papeletaId: PropTypes.number,
  onCerrar: PropTypes.func.isRequired,
  onGuardado: PropTypes.func.isRequired,
  onActualizado: PropTypes.func,
};

RendicionDialog.defaultProps = { papeletaId: null, onActualizado: null };

export default RendicionDialog;
