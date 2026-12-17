import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import Swal from 'sweetalert2';
import {
  Autocomplete,
  Avatar,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Tooltip,
} from '@mui/material';
import PersonAddAlt1Icon from '@mui/icons-material/PersonAddAlt1';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import MDBox from 'components/MDBox';
import MDButton from 'components/MDButton';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import api from 'services/api';
import { dmy, errorAlerta, hoyISO, toast } from './comunes';

const iniciales = (nombre = '') =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('');

// Choferes de un vehículo: se agregan eligiendo el usuario y se quitan con un clic.
// Quitar borra la asignación si nunca se usó; si ya tiene papeletas, la da de baja (las papeletas la conservan).
function ChoferesVehiculoDialog({ vehiculo, usuarios, onCerrar, onCambio }) {
  const pantallaPequena = useMediaQuery('(max-width:600px)');
  const [choferes, setChoferes] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [nuevo, setNuevo] = useState(null);
  const [fecha, setFecha] = useState(hoyISO());
  const [guardando, setGuardando] = useState(false);

  const cargar = async () => {
    setCargando(true);
    try {
      setChoferes(await api.obtenerChoferesVehiculo(vehiculo.id));
    } catch (error) {
      errorAlerta(error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (!vehiculo) return;
    setNuevo(null);
    setFecha(hoyISO());
    cargar();
  }, [vehiculo?.id]);

  if (!vehiculo) return null;

  const disponibles = usuarios.filter((u) => !choferes.some((c) => c.chofer_id === u.id));

  const agregar = async () => {
    if (!nuevo) return;
    setGuardando(true);
    try {
      const r = await api.crearAsignacionVehiculo({ vehiculo_id: vehiculo.id, chofer_id: nuevo.id, fecha_asignacion: fecha });
      toast('success', r.reactivado ? 'Chofer reactivado' : 'Chofer agregado', nuevo.nombre);
      setNuevo(null);
      await cargar();
      onCambio();
    } catch (error) {
      errorAlerta(error);
    } finally {
      setGuardando(false);
    }
  };

  const quitar = async (c) => {
    const usado = c.papeletas > 0;
    const r = await Swal.fire({
      icon: 'warning',
      title: `¿Quitar a ${c.chofer_nombre}?`,
      text: usado
        ? `Tiene ${c.papeletas} papeleta(s) con este vehículo: se dará de baja y esas papeletas no cambian.`
        : 'No tiene papeletas con este vehículo: la asignación se borrará.',
      showCancelButton: true,
      confirmButtonText: usado ? 'Dar de baja' : 'Quitar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#d33',
      didOpen: () => {
        Swal.getContainer().style.zIndex = 2000;
      },
    });
    if (!r.isConfirmed) return;
    try {
      const res = await api.quitarAsignacionVehiculo(c.id);
      toast('success', res.accion === 'baja' ? 'Chofer dado de baja' : 'Chofer quitado', c.chofer_nombre);
      await cargar();
      onCambio();
    } catch (error) {
      errorAlerta(error);
    }
  };

  return (
    <Dialog fullScreen={pantallaPequena} open onClose={(e, motivo) => motivo !== 'backdropClick' && onCerrar()} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>
        <MDBox display="flex" alignItems="center" gap={1.5}>
          <MDBox
            display="flex"
            alignItems="center"
            justifyContent="center"
            width={42}
            height={42}
            borderRadius="lg"
            sx={{ bgcolor: '#e3f2fd', color: '#1976d2' }}
          >
            <DirectionsCarIcon />
          </MDBox>
          <MDBox>
            <MDTypography variant="h6" lineHeight={1.2}>
              Choferes de {vehiculo.placa}
            </MDTypography>
            <MDTypography variant="caption" color="text">
              {[vehiculo.clase, vehiculo.marca, vehiculo.modelo].filter(Boolean).join(' · ')} — {vehiculo.ambito_nombre}
            </MDTypography>
          </MDBox>
        </MDBox>
      </DialogTitle>
      <DialogContent>
        {/* Agregar */}
        <MDBox p={1.5} mb={2} borderRadius="lg" sx={{ bgcolor: '#f5f8fb', border: '1px solid #e3e9ef' }}>
          <MDTypography variant="button" fontWeight="medium" display="block" mb={1}>
            Agregar chofer
          </MDTypography>
          <MDBox display="flex" gap={1} flexWrap="wrap" alignItems="center">
            <Autocomplete
              options={disponibles}
              value={nuevo}
              onChange={(e, v) => setNuevo(v)}
              getOptionLabel={(o) => o.nombre}
              isOptionEqualToValue={(o, v) => o.id === v.id}
              renderOption={(props, o) => (
                // eslint-disable-next-line react/jsx-props-no-spreading
                <li {...props} key={o.id}>
                  <MDBox>
                    <MDTypography variant="button" display="block">
                      {o.nombre}
                    </MDTypography>
                    {o.ambito_nombre && (
                      <MDTypography variant="caption" color="text">
                        {o.ambito_nombre}
                      </MDTypography>
                    )}
                  </MDBox>
                </li>
              )}
              noOptionsText="Sin coincidencias"
              autoHighlight
              size="small"
              sx={{ flex: '1 1 240px', bgcolor: '#fff' }}
              // eslint-disable-next-line react/jsx-props-no-spreading
              renderInput={(p) => <TextField {...p} label="Buscar usuario por nombre" />}
            />
            <TextField
              label="Desde"
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              InputLabelProps={{ shrink: true }}
              size="small"
              sx={{ width: 160, bgcolor: '#fff' }}
            />
            <MDButton variant="gradient" color="info" startIcon={<PersonAddAlt1Icon />} onClick={agregar} disabled={!nuevo || !fecha || guardando}>
              Agregar
            </MDButton>
          </MDBox>
        </MDBox>

        {/* Lista */}
        <MDBox display="flex" justifyContent="space-between" alignItems="center" mb={1}>
          <MDTypography variant="button" fontWeight="medium">
            Choferes asignados
          </MDTypography>
          <Chip size="small" label={choferes.length} color="info" />
        </MDBox>
        {cargando && <CircularProgress size={24} />}
        {!cargando && choferes.length === 0 && (
          <MDBox py={3} textAlign="center" borderRadius="lg" sx={{ border: '1px dashed #c7ccd0' }}>
            <MDTypography variant="button" color="text">
              Este vehículo aún no tiene choferes. Agregue uno arriba.
            </MDTypography>
          </MDBox>
        )}
        {!cargando &&
          choferes.map((c) => (
            <MDBox
              key={c.id}
              display="flex"
              alignItems="center"
              gap={1.5}
              p={1.25}
              mb={1}
              borderRadius="lg"
              sx={{ border: '1px solid #e3e6ea', '&:hover': { borderColor: '#90caf9' } }}
            >
              <Avatar sx={{ width: 36, height: 36, fontSize: 14, bgcolor: '#1976d2' }}>{iniciales(c.chofer_nombre)}</Avatar>
              <MDBox flex={1} minWidth={0}>
                <MDTypography variant="button" fontWeight="medium" display="block" lineHeight={1.2}>
                  {c.chofer_nombre}
                </MDTypography>
                <MDTypography variant="caption" color="text">
                  Desde {dmy(c.fecha_asignacion)}
                </MDTypography>
              </MDBox>
              <Chip
                size="small"
                variant="outlined"
                label={c.papeletas ? `${c.papeletas} papeleta${c.papeletas === 1 ? '' : 's'}` : 'Sin papeletas'}
                color={c.papeletas ? 'info' : 'default'}
              />
              <Tooltip title={c.papeletas ? 'Dar de baja (tiene papeletas)' : 'Quitar'}>
                <IconButton size="small" color="error" onClick={() => quitar(c)}>
                  <PersonRemoveIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </MDBox>
          ))}
      </DialogContent>
      <DialogActions>
        <AppButton variante="fantasma" onClick={onCerrar}>Cerrar</AppButton>
      </DialogActions>
    </Dialog>
  );
}

ChoferesVehiculoDialog.propTypes = {
  vehiculo: PropTypes.shape({
    id: PropTypes.number,
    placa: PropTypes.string,
    clase: PropTypes.string,
    marca: PropTypes.string,
    modelo: PropTypes.string,
    ambito_nombre: PropTypes.string,
  }),
  usuarios: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.number, nombre: PropTypes.string })).isRequired,
  onCerrar: PropTypes.func.isRequired,
  onCambio: PropTypes.func.isRequired,
};

ChoferesVehiculoDialog.defaultProps = { vehiculo: null };

export default ChoferesVehiculoDialog;
