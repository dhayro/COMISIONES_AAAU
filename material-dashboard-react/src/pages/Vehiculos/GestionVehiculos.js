import React, { useEffect, useMemo, useState } from 'react';
import {
  Autocomplete,
  Badge,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  TextField,
  Tooltip,
} from '@mui/material';
import Swal from 'sweetalert2';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import GroupsIcon from '@mui/icons-material/Groups';
import LocalGasStationIcon from '@mui/icons-material/LocalGasStation';
import OpacityIcon from '@mui/icons-material/Opacity';
import MDBox from 'components/MDBox';
import MDButton from 'components/MDButton';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import DataTable from 'examples/Tables/DataTable';
import api from 'services/api';
import { useAuth } from 'context/AuthContext';
import { errorAlerta, toast } from './components/comunes';
import ChoferesVehiculoDialog from './components/ChoferesVehiculoDialog';

// Sin campo de estado: se crea activo, eliminar lo da de baja y crear de nuevo la misma placa lo reactiva.
const VEHICULO_VACIO = { placa: '', clase: '', marca: '', modelo: '', condicion: 'BUENA', ambito_id: '', combustible_id: null, lubricantes: [] };
const CLASES = ['CAMIONETA', 'CAMION', 'AUTOMOVIL', 'MOTOCICLETA', 'DESLIZADOR', 'MOTOR FUERA DE BORDA'];
const CONDICIONES = ['BUENA', 'REGULAR', 'MALA', 'INOPERATIVA'];
const COLOR_CONDICION = { BUENA: 'success', REGULAR: 'warning', MALA: 'error', INOPERATIVA: 'default' };

const idsDe = (texto) => (texto ? String(texto).split(',').map(Number) : []);

// Catálogo de vehículos del módulo Papeletas. Cada vehículo tiene su combustible, los lubricantes que
// puede pedir en sus vales y sus choferes (se gestionan desde el botón "Choferes" de cada fila).
function GestionVehiculos() {
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === 'admin';
  const [cargando, setCargando] = useState(false);
  const [vehiculos, setVehiculos] = useState([]);
  const [ambitos, setAmbitos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [productos, setProductos] = useState([]);
  const [form, setForm] = useState(null);
  const [choferesDe, setChoferesDe] = useState(null);

  const cargar = async ({ silencioso = false } = {}) => {
    if (!silencioso) setCargando(true);
    try {
      setVehiculos(await api.obtenerVehiculos());
    } catch (error) {
      errorAlerta(error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
    api.obtenerAmbitos().then((a) => setAmbitos(a.filter((x) => x.codigo))).catch(() => setAmbitos([]));
    api.obtenerCatalogosPapeleta(new Date().getFullYear()).then((c) => setUsuarios(c.comisionados)).catch(() => setUsuarios([]));
    api.obtenerCombustibles().then(setProductos).catch(() => setProductos([]));
  }, []);

  const combustibles = productos.filter((p) => p.tipo !== 'LUBRICANTE');
  const lubricantes = productos.filter((p) => p.tipo === 'LUBRICANTE');
  const clases = useMemo(() => [...new Set([...CLASES, ...vehiculos.map((v) => v.clase)])].sort(), [vehiculos]);

  // Un producto dado de baja que el vehículo ya tenía se sigue mostrando en su formulario.
  const conPropio = (lista, id, nombre) => (id && !lista.some((p) => p.id === id) ? [...lista, { id, nombre: nombre || 'Dado de baja' }] : lista);

  const abrirEdicion = (v) => {
    const nombresLub = (v.lubricantes_nombres || '').split(', ');
    setForm({
      ...v,
      combustible_id: v.combustible_id || null,
      lubricantes: idsDe(v.lubricantes_ids).map((id, i) => lubricantes.find((l) => l.id === id) || { id, nombre: nombresLub[i] }),
    });
  };

  const guardar = async () => {
    try {
      if (!form.placa.trim() || !form.clase.trim() || (esAdmin && !form.ambito_id)) {
        throw new Error(`Placa, clase${esAdmin ? ' y ámbito' : ''} son obligatorios`);
      }
      const datos = { ...form, lubricantes: form.lubricantes.map((l) => l.id) };
      if (form.id) {
        await api.actualizarVehiculo(form.id, datos);
        toast('success', 'Vehículo actualizado');
      } else {
        const r = await api.crearVehiculo(datos);
        toast('success', r?.reactivado ? 'Vehículo reactivado' : 'Vehículo registrado', r?.reactivado ? `${form.placa} estaba eliminado y se volvió a activar con estos datos` : undefined);
      }
      setForm(null);
      cargar();
    } catch (error) {
      errorAlerta(error);
    }
  };

  const eliminarVehiculo = async (v) => {
    const r = await Swal.fire({
      icon: 'warning',
      title: `¿Eliminar el vehículo ${v.placa}?`,
      text: 'Deja de aparecer para nuevas papeletas; las papeletas ya emitidas lo conservan. Si vuelve a crear la misma placa, se reactiva.',
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#d33',
    });
    if (!r.isConfirmed) return;
    try {
      await api.eliminarVehiculo(v.id);
      toast('success', 'Vehículo eliminado');
      cargar();
    } catch (error) {
      errorAlerta(error);
    }
  };

  const columnas = [
    { Header: 'Placa', accessor: 'placa', width: '10%' },
    { Header: 'Vehículo', accessor: 'vehiculo', width: '20%' },
    { Header: 'Combustible', accessor: 'combustible', width: '13%' },
    { Header: 'Lubricantes', accessor: 'lubricantes', width: '20%' },
    { Header: 'Condición', accessor: 'condicion', width: '9%' },
    { Header: 'Ámbito', accessor: 'ambito', width: '10%' },
    { Header: 'Acciones', accessor: 'acciones', disableSortBy: true, width: '18%' },
  ];

  const filas = vehiculos.map((v) => {
    const lubs = (v.lubricantes_nombres || '').split(', ').filter(Boolean);
    return {
      placa: (
        <MDTypography variant="button" fontWeight="bold">
          {v.placa}
        </MDTypography>
      ),
      vehiculo: (
        <MDBox lineHeight={1.2}>
          <MDTypography variant="button" display="block">
            {v.clase}
          </MDTypography>
          <MDTypography variant="caption" color="text">
            {`${v.marca || ''} ${v.modelo || ''}`.trim()}
          </MDTypography>
        </MDBox>
      ),
      combustible: v.combustible_nombre ? (
        <Chip size="small" icon={<LocalGasStationIcon />} label={v.combustible_nombre} color="info" variant="outlined" />
      ) : (
        <Chip size="small" label="Sin definir" variant="outlined" />
      ),
      lubricantes: lubs.length ? (
        <Tooltip title={lubs.join(', ')}>
          <MDBox display="flex" flexWrap="wrap" gap={0.5}>
            {lubs.slice(0, 2).map((l) => (
              <Chip key={l} size="small" icon={<OpacityIcon />} label={l} variant="outlined" sx={{ maxWidth: 170 }} />
            ))}
            {lubs.length > 2 && <Chip size="small" label={`+${lubs.length - 2}`} />}
          </MDBox>
        </Tooltip>
      ) : (
        <MDTypography variant="caption" color="text">
          Cualquiera
        </MDTypography>
      ),
      condicion: v.condicion ? <Chip size="small" label={v.condicion} color={COLOR_CONDICION[v.condicion] || 'default'} /> : '',
      ambito: v.ambito_nombre,
      acciones: (
        <MDBox display="flex" alignItems="center" gap={0.5}>
          <Tooltip title="Choferes del vehículo">
            <Button
              size="small"
              variant="outlined"
              onClick={() => setChoferesDe(v)}
              startIcon={
                <Badge badgeContent={v.choferes} color="info" max={99} showZero sx={{ mr: 1 }}>
                  <GroupsIcon fontSize="small" />
                </Badge>
              }
              sx={{ textTransform: 'none', color: '#1976d2', borderColor: '#90caf9', px: 1.25, minWidth: 0 }}
            >
              Choferes
            </Button>
          </Tooltip>
          <Tooltip title="Editar">
            <IconButton size="small" color="info" onClick={() => abrirEdicion(v)}>
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Eliminar">
            <IconButton size="small" color="error" onClick={() => eliminarVehiculo(v)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </MDBox>
      ),
    };
  });

  const ambito = ambitos.find((a) => a.id === form?.ambito_id) || null;
  const opcionesCombustible = form ? conPropio(combustibles, form.combustible_id, form.combustible_nombre) : [];
  const combustible = opcionesCombustible.find((c) => c.id === form?.combustible_id) || null;

  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <MDBox pt={6} pb={3}>
        <Card>
          <MDBox
            mx={2}
            mt={-3}
            py={3}
            px={2}
            variant="gradient"
            bgColor="info"
            borderRadius="lg"
            coloredShadow="info"
            display="flex"
            justifyContent="space-between"
            alignItems="center"
          >
            <MDBox>
              <MDTypography variant="h6" color="white" sx={{ textTransform: 'uppercase' }}>
                Gestión de vehículos
              </MDTypography>
              <MDTypography variant="button" color="white" opacity={0.8}>
                Vehículos, su combustible, lubricantes y choferes para las papeletas de salida.
              </MDTypography>
            </MDBox>
            <MDButton variant="contained" color="white" startIcon={<AddIcon />} onClick={() => setForm({ ...VEHICULO_VACIO, ambito_id: esAdmin ? '' : usuario?.ambito_id })}>
              Nuevo vehículo
            </MDButton>
          </MDBox>
          <MDBox pt={3} px={2} pb={2}>
            {cargando ? (
              <CircularProgress />
            ) : (
              <DataTable
                table={{ columns: columnas, rows: filas }}
                isSorted={false}
                canSearch
                entriesPerPage={{ defaultValue: 10, entries: [5, 10, 15, 20] }}
                showTotalEntries
                noEndBorder
                vistaMovil
              />
            )}
          </MDBox>
        </Card>
      </MDBox>

      <Dialog fullScreen={pantallaPequena} open={Boolean(form)} onClose={(e, motivo) => motivo !== 'backdropClick' && setForm(null)} maxWidth="sm" fullWidth>
        <DialogTitle>{form?.id ? `Editar vehículo ${form.placa}` : 'Nuevo vehículo'}</DialogTitle>
        <DialogContent>
          {form && (
            <Grid container spacing={2} sx={{ pt: 1 }}>
              <Grid item xs={12}>
                <MDTypography variant="caption" fontWeight="bold" color="text" textTransform="uppercase">
                  Datos del vehículo
                </MDTypography>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  label="Placa"
                  required
                  value={form.placa}
                  onChange={(e) => setForm({ ...form, placa: e.target.value.toUpperCase() })}
                  fullWidth
                  size="small"
                  autoFocus
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  freeSolo
                  autoSelect
                  options={clases}
                  value={form.clase || null}
                  onChange={(e, v) => setForm({ ...form, clase: (v || '').toUpperCase() })}
                  // eslint-disable-next-line react/jsx-props-no-spreading
                  renderInput={(p) => <TextField {...p} label="Clase" required size="small" helperText="Elija o escriba una nueva" />}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField label="Marca" value={form.marca || ''} onChange={(e) => setForm({ ...form, marca: e.target.value.toUpperCase() })} fullWidth size="small" />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField label="Modelo" value={form.modelo || ''} onChange={(e) => setForm({ ...form, modelo: e.target.value.toUpperCase() })} fullWidth size="small" />
              </Grid>
              <Grid item xs={12} md={esAdmin ? 6 : 12}>
                <Autocomplete
                  options={CONDICIONES}
                  value={form.condicion || null}
                  onChange={(e, v) => setForm({ ...form, condicion: v || '' })}
                  renderOption={(props, o) => (
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    <li {...props} key={o}>
                      <Chip size="small" label={o} color={COLOR_CONDICION[o]} />
                    </li>
                  )}
                  // eslint-disable-next-line react/jsx-props-no-spreading
                  renderInput={(p) => <TextField {...p} label="Condición" size="small" />}
                />
              </Grid>
              {esAdmin && (
                <Grid item xs={12} md={6}>
                  <Autocomplete
                    options={ambitos}
                    value={ambito}
                    onChange={(e, v) => setForm({ ...form, ambito_id: v?.id || '' })}
                    getOptionLabel={(a) => `${a.codigo} - ${a.nombre_corto}`}
                    isOptionEqualToValue={(o, v) => o.id === v.id}
                    noOptionsText="Sin coincidencias"
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    renderInput={(p) => <TextField {...p} label="Ámbito" required size="small" />}
                  />
                </Grid>
              )}

              <Grid item xs={12} sx={{ mt: 1 }}>
                <MDTypography variant="caption" fontWeight="bold" color="text" textTransform="uppercase">
                  Combustible y lubricantes (lo que podrá pedir en el vale)
                </MDTypography>
              </Grid>
              <Grid item xs={12}>
                <Autocomplete
                  options={opcionesCombustible}
                  value={combustible}
                  onChange={(e, v) => setForm({ ...form, combustible_id: v?.id || null })}
                  getOptionLabel={(o) => o.nombre}
                  isOptionEqualToValue={(o, v) => o.id === v.id}
                  noOptionsText="Sin coincidencias"
                  renderInput={(p) => (
                    <TextField
                      // eslint-disable-next-line react/jsx-props-no-spreading
                      {...p}
                      label="Combustible que usa"
                      size="small"
                      helperText="En el vale aparece fijo: solo se indican los galones"
                      InputProps={{ ...p.InputProps, startAdornment: <LocalGasStationIcon fontSize="small" sx={{ color: '#1976d2', mr: 0.5 }} /> }}
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12}>
                <Autocomplete
                  multiple
                  disableCloseOnSelect
                  filterSelectedOptions
                  options={lubricantes}
                  value={form.lubricantes}
                  onChange={(e, v) => setForm({ ...form, lubricantes: v })}
                  getOptionLabel={(o) => o.nombre}
                  isOptionEqualToValue={(o, v) => o.id === v.id}
                  noOptionsText="Sin coincidencias"
                  renderTags={(valor, getTagProps) =>
                    valor.map((o, i) => (
                      // eslint-disable-next-line react/jsx-props-no-spreading
                      <Chip {...getTagProps({ index: i })} key={o.id} size="small" icon={<OpacityIcon />} label={o.nombre} />
                    ))
                  }
                  renderInput={(p) => (
                    <TextField
                      // eslint-disable-next-line react/jsx-props-no-spreading
                      {...p}
                      label="Lubricantes que puede pedir"
                      placeholder={form.lubricantes.length ? '' : 'Buscar lubricante…'}
                      size="small"
                      helperText="Si no elige ninguno, el vale permite cualquier lubricante"
                    />
                  )}
                />
              </Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <AppButton variante="fantasma" onClick={() => setForm(null)}>Cancelar</AppButton>
          <AppButton variante="primario" onClick={guardar}>
            Guardar
          </AppButton>
        </DialogActions>
      </Dialog>

      <ChoferesVehiculoDialog
        vehiculo={choferesDe}
        usuarios={usuarios}
        onCerrar={() => setChoferesDe(null)}
        onCambio={() => cargar({ silencioso: true })}
      />
      <Footer />
    </DashboardLayout>
  );
}

export default GestionVehiculos;
