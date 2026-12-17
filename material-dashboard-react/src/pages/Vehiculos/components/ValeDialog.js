import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Autocomplete,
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
import RemoveIcon from '@mui/icons-material/Remove';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import LocalGasStationIcon from '@mui/icons-material/LocalGasStation';
import OpacityIcon from '@mui/icons-material/Opacity';
import SearchIcon from '@mui/icons-material/Search';
import MDBox from 'components/MDBox';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import api from 'services/api';
import { dmy, errorAlerta, mayus } from './comunes';

const MAX_FILAS = 6; // filas del formato impreso
const MAX_CHIPS_SIN_BUSCADOR = 8; // con más productos en el maestro aparece el buscador

// Icono según el tipo de producto (aceites/lubricantes vs. combustibles).
const esLubricante = (nombre = '') => /ACEITE|LUBRIC|GRASA|REFRIGER|HIDRAUL/i.test(nombre || '');
const iconoProducto = (nombre) =>
  esLubricante(nombre) ? <OpacityIcon fontSize="small" /> : <LocalGasStationIcon fontSize="small" />;

// Vale de combustible (alta y edición). Equivale a newvale.php. Las filas viajan en la misma petición.
function ValeDialog({ abierto, papeletaId, onCerrar, onGuardado }) {
  const [papeleta, setPapeleta] = useState(null);
  const [catalogos, setCatalogos] = useState(null);
  const [datos, setDatos] = useState({ fecha: '', proveedor_id: null, justificacion: '', observacion: '' });
  const [filas, setFilas] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [intento, setIntento] = useState(false);

  useEffect(() => {
    if (!abierto || !papeletaId) return undefined;
    let vigente = true;
    setPapeleta(null);
    setCatalogos(null);
    setIntento(false);
    (async () => {
      try {
        const p = await api.obtenerPapeleta(papeletaId);
        const c = await api.obtenerCatalogosPapeleta(p.anio, p.ambito_id);
        if (!vigente) return;
        setPapeleta(p);
        // Vehículo con combustible definido: la primera fila es siempre ese combustible (aunque luego se diera
        // de baja) y debajo se agregan lubricantes.
        const fijo = p.vehiculo_combustible_id;
        if (fijo && !c.combustibles.some((x) => x.id === fijo)) {
          c.combustibles = [...c.combustibles, { id: fijo, nombre: p.vehiculo_combustible_nombre, unidad_medida: p.vehiculo_combustible_unidad }];
        }
        // Un combustible dado de baja después de emitir el vale sigue apareciendo en ese vale.
        const enVale = (p.vale?.detalles || [])
          .filter((d) => !c.combustibles.some((x) => x.id === d.combustible_id))
          .map((d) => ({ id: d.combustible_id, nombre: d.combustible_nombre, unidad_medida: d.unidad_medida }));
        // Igual con el proveedor del vale si después se desmarcó como grifo.
        const proveedores =
          p.vale && !c.proveedores.some((x) => x.id === p.vale.proveedor_id)
            ? [...c.proveedores, { id: p.vale.proveedor_id, razon_social: p.vale.proveedor_nombre, ruc_dni: p.vale.proveedor_ruc }]
            : c.proveedores;
        setCatalogos({
          ...c,
          proveedores,
          combustibles: [...c.combustibles, ...enVale.filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i)],
        });
        if (p.vale) {
          setDatos({
            fecha: p.vale.fecha,
            proveedor_id: p.vale.proveedor_id,
            justificacion: p.vale.justificacion,
            observacion: p.vale.observacion || '',
          });
          const previas = p.vale.detalles.map((d) => ({ combustible_id: d.combustible_id, detalle: d.detalle || '', cantidad: String(Number(d.cantidad)) }));
          setFilas(
            fijo
              ? [previas.find((f) => f.combustible_id === fijo) || { combustible_id: fijo, detalle: '', cantidad: '' }, ...previas.filter((f) => f.combustible_id !== fijo)]
              : previas
          );
        } else {
          setDatos({ fecha: p.fecha_documento, proveedor_id: null, justificacion: '', observacion: '' });
          setFilas(fijo ? [{ combustible_id: fijo, detalle: '', cantidad: '' }] : []);
        }
      } catch (error) {
        if (vigente) errorAlerta(error);
      }
    })();
    return () => {
      vigente = false;
    };
  }, [abierto, papeletaId]);

  const cambiarFila = (i, campo, valor) => setFilas((fs) => fs.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)));

  const agregar = (combustibleId) => {
    if (filas.length >= MAX_FILAS) return;
    setFilas((fs) => [...fs, { combustible_id: combustibleId, detalle: '', cantidad: '' }]);
  };

  // −/+ de a 1 (sin bajar de 1); respeta decimales ya escritos.
  const paso = (i, delta) =>
    setFilas((fs) =>
      fs.map((f, j) => {
        if (j !== i) return f;
        const n = Math.max(1, (Number(f.cantidad) || 0) + delta);
        return { ...f, cantidad: String(Math.round(n * 100) / 100) };
      })
    );

  const errores = {
    fecha: !datos.fecha ? 'Ingrese la fecha del vale' : null,
    proveedor_id: !datos.proveedor_id ? 'Seleccione el proveedor (grifo)' : null,
    justificacion: !datos.justificacion.trim() ? 'Ingrese la justificación' : null,
  };
  const err = (campo) => (intento ? errores[campo] : null);
  const marca = (campo) => ({ required: true, error: Boolean(err(campo)), helperText: err(campo) || undefined });

  const fijo = Boolean(papeleta?.vehiculo_combustible_id);
  // Con combustible fijo, su fila puede quedar vacía si el vale es solo de lubricantes.
  const opcional = (f, i) => fijo && i === 0 && filas.length > 1 && !String(f.cantidad).trim();
  const filaMal = (f, i) => !opcional(f, i) && !(Number(f.cantidad) > 0);

  const guardar = async () => {
    setIntento(true);
    const faltaCabecera = Object.values(errores).some(Boolean);
    const filasMal = !filas.length || filas.some((f, i) => !f.combustible_id || filaMal(f, i));
    if (faltaCabecera || filasMal) return;
    setGuardando(true);
    try {
      const r = await api.guardarValePapeleta(
        papeletaId,
        { ...datos, detalles: filas.filter((f, i) => !opcional(f, i)).map((f) => ({ ...f, cantidad: Number(f.cantidad) })) },
        !papeleta.vale
      );
      onGuardado(papeletaId, r.mensaje);
    } catch (error) {
      errorAlerta(error);
    } finally {
      setGuardando(false);
    }
  };

  // Lubricantes que se pueden agregar: los del vehículo (o todos si no tiene lista), sin repetir.
  const idsLubVeh = papeleta?.vehiculo_lubricantes ? String(papeleta.vehiculo_lubricantes).split(',').map(Number) : [];
  const lubricantesVale = (catalogos?.combustibles || []).filter(
    (c) => c.tipo === 'LUBRICANTE' && (!idsLubVeh.length || idsLubVeh.includes(c.id)) && !filas.some((f) => f.combustible_id === c.id)
  );
  const proveedor = catalogos?.proveedores.find((p) => p.id === datos.proveedor_id) || null;

  // Pocos productos: todos como botones. Muchos: los 6 más usados del ámbito (completando por
  // orden alfabético) como botones, y el resto se busca en el buscador.
  const todos = catalogos?.combustibles || [];
  const hayBuscador = todos.length > MAX_CHIPS_SIN_BUSCADOR;
  const rapidos = !hayBuscador
    ? todos
    : [
        ...(catalogos.combustibles_frecuentes || []).map((id) => todos.find((c) => c.id === id)).filter(Boolean),
        ...todos,
      ]
        .filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i)
        .slice(0, 6);

  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <Dialog fullScreen={pantallaPequena} open={abierto} onClose={(e, motivo) => motivo !== 'backdropClick' && onCerrar()} maxWidth="md" fullWidth>
      <DialogTitle>{papeleta?.vale ? `Modificar vale ${papeleta.vale.numero}` : 'Registrar vale de combustible'}</DialogTitle>
      <DialogContent>
        {!papeleta || !catalogos ? (
          <CircularProgress sx={{ m: 3 }} />
        ) : (
          <Grid container spacing={2} sx={{ pt: 1 }}>
            <Grid item xs={12} md={4}>
              <TextField label="Documento origen" value={`Papeleta ${papeleta.numero}`} fullWidth size="small" disabled />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField label="Fecha del documento origen" value={dmy(papeleta.fecha_documento)} fullWidth size="small" disabled />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                label="Número del vale"
                value={papeleta.vale ? papeleta.vale.numero : catalogos.numero_vale_propuesto || ''}
                helperText={papeleta.vale ? '' : 'Propuesto: se confirma al grabar'}
                fullWidth
                size="small"
                disabled
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField
                label="Fecha del vale"
                {...marca('fecha')}
                type="date"
                value={datos.fecha}
                inputProps={{ min: papeleta.fecha_documento }}
                onChange={(e) => setDatos({ ...datos, fecha: e.target.value })}
                InputLabelProps={{ shrink: true }}
                fullWidth
                size="small"
              />
            </Grid>
            <Grid item xs={12} md={8}>
              <Autocomplete
                options={catalogos.proveedores}
                value={proveedor}
                getOptionLabel={(o) => `${o.razon_social}${o.ruc_dni ? ` (${o.ruc_dni})` : ''}`}
                isOptionEqualToValue={(o, v) => o.id === v.id}
                onChange={(e, v) => setDatos({ ...datos, proveedor_id: v?.id || null })}
                noOptionsText="No hay proveedores marcados como grifo. Márquelos en Gestión → Proveedores."
                renderInput={(p) => <TextField {...p} label="Proveedor (grifo)" size="small" {...marca('proveedor_id')} />}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Chofer asignado"
                value={`${papeleta.chofer_nombre} · ${papeleta.placa}`}
                fullWidth
                size="small"
                disabled
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Justificación"
                {...marca('justificacion')}
                value={datos.justificacion}
                onChange={(e) => setDatos({ ...datos, justificacion: e.target.value })}
                onBlur={(e) => setDatos({ ...datos, justificacion: mayus(e.target.value) })}
                fullWidth
                multiline
                minRows={2}
                size="small"
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Observaciones"
                value={datos.observacion}
                onChange={(e) => setDatos({ ...datos, observacion: e.target.value })}
                fullWidth
                size="small"
              />
            </Grid>
            <Grid item xs={12}>
              <MDBox display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                <MDTypography variant="button" fontWeight="medium">
                  {fijo ? 'Combustible y lubricantes del vehículo *' : 'Combustibles y/o lubricantes *'}
                </MDTypography>
                <MDTypography variant="caption" color={filas.length >= MAX_FILAS ? 'warning' : 'text'}>
                  {filas.length} de {MAX_FILAS} productos
                </MDTypography>
              </MDBox>
              {fijo && (
                <MDTypography variant="caption" color="text" display="block" mb={1}>
                  El combustible de {papeleta.placa} está definido en Gestión de vehículos: solo indique los galones. Si el vale es solo
                  de lubricantes, déjelo vacío.
                </MDTypography>
              )}

              {/* Agregar con un clic (los más usados) + buscador para todo el maestro */}
              <MDBox display={fijo ? 'none' : 'flex'} flexWrap="wrap" alignItems="center" gap={1} mb={1.5}>
                {rapidos.map((c) => (
                  <Chip
                    key={c.id}
                    icon={iconoProducto(c.nombre)}
                    label={c.nombre}
                    variant="outlined"
                    color="info"
                    onClick={() => agregar(c.id)}
                    disabled={filas.length >= MAX_FILAS}
                    sx={{ fontWeight: 500, '& .MuiChip-icon': { fontSize: 18 } }}
                  />
                ))}
                {hayBuscador && (
                  <Autocomplete
                    key={filas.length} // se limpia después de cada agregado
                    options={catalogos.combustibles}
                    getOptionLabel={(o) => `${o.nombre} (${(o.unidad_medida || '').toLowerCase()})`}
                    renderOption={(props, o) => (
                      <li {...props} key={o.id}>
                        <MDBox display="flex" alignItems="center" gap={1} sx={{ color: '#1976d2' }}>
                          {iconoProducto(o.nombre)}
                          <MDTypography variant="button">{o.nombre}</MDTypography>
                          <MDTypography variant="caption" color="text">
                            {(o.unidad_medida || '').toLowerCase()}
                          </MDTypography>
                        </MDBox>
                      </li>
                    )}
                    onChange={(e, v) => v && agregar(v.id)}
                    disabled={filas.length >= MAX_FILAS}
                    noOptionsText="Sin coincidencias"
                    size="small"
                    sx={{ flex: '1 1 220px', minWidth: 220 }}
                    renderInput={(p) => (
                      <TextField
                        {...p}
                        placeholder={`Buscar otro producto… (${catalogos.combustibles.length})`}
                        InputProps={{
                          ...p.InputProps,
                          startAdornment: <SearchIcon fontSize="small" sx={{ color: '#90a4ae', mr: 0.5 }} />,
                        }}
                      />
                    )}
                  />
                )}
              </MDBox>

              {filas.length === 0 ? (
                <MDBox
                  py={3}
                  textAlign="center"
                  borderRadius="lg"
                  sx={{ border: `1px dashed ${intento ? '#f44335' : '#c7ccd0'}`, bgcolor: '#fafbfc' }}
                >
                  <LocalGasStationIcon sx={{ fontSize: 32, color: '#b0bec5' }} />
                  <MDTypography variant="button" color={intento ? 'error' : 'text'} display="block">
                    {hayBuscador
                      ? 'Pulse un producto de arriba o búsquelo para agregarlo al vale'
                      : 'Pulse un producto de arriba para agregarlo al vale'}
                  </MDTypography>
                </MDBox>
              ) : (
                filas.map((f, i) => {
                  const c = catalogos.combustibles.find((x) => x.id === f.combustible_id);
                  const errCant = intento && filaMal(f, i);
                  const esFijo = fijo && i === 0;
                  return (
                    <MDBox
                      // eslint-disable-next-line react/no-array-index-key
                      key={i}
                      display="flex"
                      alignItems="center"
                      flexWrap="wrap"
                      gap={1.5}
                      p={1.5}
                      mb={1}
                      borderRadius="lg"
                      sx={{ border: '1px solid #e3e6ea', bgcolor: '#fff', '&:hover': { borderColor: '#90caf9' } }}
                    >
                      <MDBox
                        display="flex"
                        alignItems="center"
                        justifyContent="center"
                        width={38}
                        height={38}
                        borderRadius="50%"
                        sx={{ bgcolor: '#e3f2fd', color: '#1976d2', flexShrink: 0 }}
                      >
                        {iconoProducto(c?.nombre)}
                      </MDBox>
                      <MDBox flex="1 1 180px" minWidth={160}>
                        <MDTypography variant="button" fontWeight="bold" display="block" lineHeight={1.2}>
                          {c?.nombre || 'Producto'}
                        </MDTypography>
                        {!esFijo && (
                        <TextField
                          value={f.detalle}
                          onChange={(e) => cambiarFila(i, 'detalle', e.target.value)}
                          onBlur={(e) => cambiarFila(i, 'detalle', mayus(e.target.value))}
                          placeholder={esLubricante(c?.nombre) ? 'Detalle (opcional) · ej. 15W40' : 'Detalle (opcional)'}
                          variant="standard"
                          size="small"
                          fullWidth
                          InputProps={{ disableUnderline: !f.detalle, sx: { fontSize: '0.8rem' } }}
                        />
                        )}
                      </MDBox>
                      <MDBox display="flex" alignItems="center" gap={0.5}>
                        <IconButton size="small" onClick={() => paso(i, -1)} disabled={!(Number(f.cantidad) > 1)}>
                          <RemoveIcon fontSize="small" />
                        </IconButton>
                        <TextField
                          value={f.cantidad}
                          onChange={(e) => cambiarFila(i, 'cantidad', e.target.value.replace(/[^\d.]/g, ''))}
                          autoFocus={esFijo}
                          placeholder="0"
                          size="small"
                          error={errCant}
                          inputProps={{ inputMode: 'decimal', style: { textAlign: 'center', fontWeight: 600 } }}
                          InputProps={{
                            endAdornment: (
                              <InputAdornment position="end">
                                <MDTypography variant="caption" color="text">
                                  {(c?.unidad_medida || '').toLowerCase()}
                                </MDTypography>
                              </InputAdornment>
                            ),
                          }}
                          sx={{ width: 130 }}
                        />
                        <IconButton size="small" onClick={() => paso(i, 1)}>
                          <AddIcon fontSize="small" />
                        </IconButton>
                      </MDBox>
                      {!esFijo && (
                        <Tooltip title="Quitar producto">
                          <IconButton size="small" color="error" onClick={() => setFilas(filas.filter((x, j) => j !== i))}>
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </MDBox>
                  );
                })
              )}
              {fijo && filas.length < MAX_FILAS && (
                <Autocomplete
                  key={filas.length} // se limpia después de cada agregado
                  options={lubricantesVale}
                  getOptionLabel={(o) => `${o.nombre} (${(o.unidad_medida || '').toLowerCase()})`}
                  renderOption={(props, o) => (
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    <li {...props} key={o.id}>
                      <MDBox display="flex" alignItems="center" gap={1} sx={{ color: '#ef6c00' }}>
                        <OpacityIcon fontSize="small" />
                        <MDTypography variant="button">{o.nombre}</MDTypography>
                        <MDTypography variant="caption" color="text">
                          {(o.unidad_medida || '').toLowerCase()}
                        </MDTypography>
                      </MDBox>
                    </li>
                  )}
                  onChange={(e, v) => v && agregar(v.id)}
                  noOptionsText={idsLubVeh.length ? 'No quedan lubricantes del vehículo por agregar' : 'Sin coincidencias'}
                  size="small"
                  sx={{ mt: 0.5 }}
                  renderInput={(p) => (
                    <TextField
                      // eslint-disable-next-line react/jsx-props-no-spreading
                      {...p}
                      placeholder={`Agregar lubricante… (${lubricantesVale.length} disponibles)`}
                      InputProps={{
                        ...p.InputProps,
                        startAdornment: <SearchIcon fontSize="small" sx={{ color: '#90a4ae', mr: 0.5 }} />,
                      }}
                    />
                  )}
                />
              )}
              {filas.length >= MAX_FILAS && (
                <MDTypography variant="caption" color="warning" display="block">
                  Llegó al máximo de {MAX_FILAS} productos que admite el formato impreso del vale.
                </MDTypography>
              )}
              {intento && filas.some(filaMal) && (
                <MDTypography variant="caption" color="error">
                  Indique una cantidad mayor que 0 en los productos marcados.
                </MDTypography>
              )}
            </Grid>
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        <AppButton variante="fantasma" onClick={onCerrar} disabled={guardando}>
          Regresar
        </AppButton>
        <AppButton variante="primario" onClick={guardar} disabled={guardando || !papeleta}>
          {papeleta?.vale ? 'Actualizar' : 'Grabar'}
        </AppButton>
      </DialogActions>
    </Dialog>
  );
}

ValeDialog.propTypes = {
  abierto: PropTypes.bool.isRequired,
  papeletaId: PropTypes.number,
  onCerrar: PropTypes.func.isRequired,
  onGuardado: PropTypes.func.isRequired,
};

ValeDialog.defaultProps = { papeletaId: null };

export default ValeDialog;
