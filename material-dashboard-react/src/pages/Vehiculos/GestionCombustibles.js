import React, { useEffect, useState } from 'react';
import {
  Autocomplete,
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
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import LocalGasStationIcon from '@mui/icons-material/LocalGasStation';
import OpacityIcon from '@mui/icons-material/Opacity';
import Swal from 'sweetalert2';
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
import { errorAlerta, toast } from './components/comunes';

const VACIO = { nombre: '', tipo: 'COMBUSTIBLE', unidad_medida: 'GALON' };
const TIPOS = [
  { id: 'COMBUSTIBLE', nombre: 'Combustible', icono: <LocalGasStationIcon fontSize="small" />, color: 'info' },
  { id: 'LUBRICANTE', nombre: 'Lubricante', icono: <OpacityIcon fontSize="small" />, color: 'warning' },
];
const UNIDADES = ['GALON', 'LITRO', 'KILO', 'UNIDAD'];
const chipTipo = (tipo) => {
  const t = TIPOS.find((x) => x.id === tipo) || TIPOS[0];
  return <Chip size="small" icon={t.icono} label={t.nombre} color={t.color} variant="outlined" />;
};

const columnas = [
  { Header: 'Nombre', accessor: 'nombre', width: '45%' },
  { Header: 'Tipo', accessor: 'tipo', width: '20%' },
  { Header: 'Unidad', accessor: 'unidad', width: '15%' },
  { Header: 'Acciones', accessor: 'acciones', disableSortBy: true, width: '20%' },
];

// Maestro de combustibles de los vales. Solo muestra los vigentes: eliminar los da de baja
// (los vales que ya los usan los conservan) y crear un nombre dado de baja lo reactiva.
function GestionCombustibles() {
  const [combustibles, setCombustibles] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [form, setForm] = useState(null);

  const cargar = async () => {
    setCargando(true);
    try {
      setCombustibles(await api.obtenerCombustibles());
    } catch (error) {
      errorAlerta(error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
  }, []);

  const guardar = async () => {
    try {
      if (!form.nombre.trim()) throw new Error('El nombre es obligatorio');
      const datos = { nombre: form.nombre, tipo: form.tipo, unidad_medida: form.unidad_medida };
      if (form.id) {
        await api.actualizarCombustible(form.id, datos);
        toast('success', 'Producto actualizado');
      } else {
        const r = await api.crearCombustible(datos);
        toast('success', r.reactivado ? 'El producto ya existía y se volvió a habilitar' : 'Producto registrado');
      }
      setForm(null);
      cargar();
    } catch (error) {
      errorAlerta(error);
    }
  };

  const eliminar = async (c) => {
    const r = await Swal.fire({
      icon: 'warning',
      title: '¿Eliminar producto?',
      text: `${c.nombre} dejará de aparecer para nuevos vales. Los vales que ya lo usan no cambian.`,
      showCancelButton: true,
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#d33',
    });
    if (!r.isConfirmed) return;
    try {
      await api.eliminarCombustible(c.id);
      toast('success', 'Producto eliminado');
      cargar();
    } catch (error) {
      errorAlerta(error);
    }
  };

  const filas = combustibles.map((c) => ({
    nombre: c.nombre,
    tipo: chipTipo(c.tipo),
    unidad: c.unidad_medida,
    acciones: (
      <MDBox display="flex" justifyContent="center">
        <Tooltip title="Editar">
          <IconButton size="small" color="info" onClick={() => setForm({ id: c.id, nombre: c.nombre, tipo: c.tipo || 'COMBUSTIBLE', unidad_medida: c.unidad_medida })}>
            <EditIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Eliminar">
          <IconButton size="small" color="error" onClick={() => eliminar(c)}>
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </MDBox>
    ),
  }));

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
                Combustibles y lubricantes
              </MDTypography>
              <MDTypography variant="button" color="white" opacity={0.8}>
                Productos que se piden en los vales de las papeletas de salida.
              </MDTypography>
            </MDBox>
            <MDButton variant="contained" color="white" startIcon={<AddIcon />} onClick={() => setForm({ ...VACIO })}>
              Nuevo producto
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

      <Dialog fullScreen={pantallaPequena} open={Boolean(form)} onClose={(e, motivo) => motivo !== 'backdropClick' && setForm(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{form?.id ? 'Editar producto' : 'Nuevo producto'}</DialogTitle>
        <DialogContent>
          {form && (
            <Grid container spacing={2} sx={{ pt: 1 }}>
              <Grid item xs={12}>
                <TextField
                  label="Nombre"
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value.toUpperCase() })}
                  fullWidth
                  size="small"
                  autoFocus
                />
              </Grid>
              <Grid item xs={12}>
                <Autocomplete
                  options={TIPOS}
                  value={TIPOS.find((t) => t.id === form.tipo) || null}
                  onChange={(e, v) => setForm({ ...form, tipo: v?.id || 'COMBUSTIBLE' })}
                  getOptionLabel={(o) => o.nombre}
                  isOptionEqualToValue={(o, v) => o.id === v.id}
                  disableClearable
                  renderOption={(props, o) => (
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    <li {...props} key={o.id}>
                      {chipTipo(o.id)}
                    </li>
                  )}
                  renderInput={(p) => (
                    // eslint-disable-next-line react/jsx-props-no-spreading
                    <TextField {...p} label="Tipo" size="small" helperText="El combustible se fija en cada vehículo; los lubricantes se agregan aparte en el vale" />
                  )}
                />
              </Grid>
              <Grid item xs={12}>
                <Autocomplete
                  freeSolo
                  autoSelect
                  options={UNIDADES}
                  value={form.unidad_medida || null}
                  onChange={(e, v) => setForm({ ...form, unidad_medida: (v || '').toUpperCase() })}
                  // eslint-disable-next-line react/jsx-props-no-spreading
                  renderInput={(p) => <TextField {...p} label="Unidad de medida" size="small" helperText="Elija o escriba otra" />}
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
      <Footer />
    </DashboardLayout>
  );
}

export default GestionCombustibles;
