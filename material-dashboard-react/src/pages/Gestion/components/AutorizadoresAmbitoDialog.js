import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, TextField, Tooltip } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import MDBox from 'components/MDBox';
import MDTypography from 'components/MDTypography';
import SelectBuscador from 'components/SelectBuscador';
import api from 'services/api';
import Swal from 'sweetalert2';

const dmy = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '');
const hoyISO = () => new Date().toLocaleDateString('en-CA');

// Historial de autorizadores de viáticos de un ámbito. Cada uno vale desde su fecha de inicio;
// al registrar uno nuevo, el anterior termina el día anterior y el nuevo queda abierto.
function AutorizadoresAmbitoDialog({ open, ambito, onClose, onCambio }) {
  const [lista, setLista] = useState([]);
  const [personal, setPersonal] = useState([]);
  const [userId, setUserId] = useState('');
  const [desde, setDesde] = useState(hoyISO());
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const cargar = async () => {
    if (!ambito?.id) return;
    try {
      setLista(await api.obtenerAutorizadoresAmbito(ambito.id));
      setPersonal(await api.obtenerPersonalDeAmbito(ambito.id));
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (open) {
      setError('');
      setUserId('');
      setDesde(hoyISO());
      cargar();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ambito?.id]);

  const registrar = async () => {
    if (!userId || !desde) return setError('Elija la persona y la fecha desde la que vale');
    setCargando(true);
    setError('');
    try {
      await api.agregarAutorizadorAmbito(ambito.id, { user_id: Number(userId), fecha_inicio: desde });
      setUserId('');
      await cargar();
      onCambio?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  };

  const quitarUltimo = async (fila) => {
    const r = await Swal.fire({
      title: '¿Quitar este autorizador?',
      text: 'El anterior volverá a quedar vigente.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, quitar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        Swal.getContainer().style.zIndex = 2000;
      },
    });
    if (!r.isConfirmed) return;
    try {
      await api.quitarAutorizadorAmbito(ambito.id, fila.id);
      await cargar();
      onCambio?.();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Autorizadores de viáticos — {ambito?.nombre_corto}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <MDTypography variant="button" fontWeight="bold" display="block" mb={1}>
          Registrar nuevo autorizador
        </MDTypography>
        <Grid container spacing={2} alignItems="center" mb={2}>
          <Grid item xs={12} sm={7}>
            <SelectBuscador
              fullWidth
              size="small"
              label="Persona del ámbito"
              value={userId}
              onChange={setUserId}
              options={personal.map((p) => ({ value: p.id, label: p.nombre }))}
              disableClearable
            />
          </Grid>
          <Grid item xs={8} sm={3}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Desde"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={4} sm={2}>
            <Button variant="contained" color="info" fullWidth onClick={registrar} disabled={cargando}>
              Agregar
            </Button>
          </Grid>
        </Grid>
        <MDTypography variant="caption" color="text" display="block" mb={2}>
          El autorizador anterior termina el día anterior a la fecha que indique.
        </MDTypography>

        <MDTypography variant="button" fontWeight="bold" display="block" mb={1}>
          Historial
        </MDTypography>
        {lista.length === 0 && (
          <MDTypography variant="caption" color="text">Aún no hay autorizadores registrados.</MDTypography>
        )}
        {lista.map((fila, i) => (
          <MDBox
            key={fila.id}
            display="flex"
            alignItems="center"
            justifyContent="space-between"
            py={1}
            px={1.5}
            mb={1}
            sx={{ border: '1px solid #e0e0e0', borderRadius: 1, backgroundColor: i === 0 ? '#f4f9ff' : 'transparent' }}
          >
            <MDBox>
              <MDTypography variant="button" fontWeight="bold" display="block">{fila.nombre}</MDTypography>
              <MDTypography variant="caption" color="text">
                Desde {dmy(fila.fecha_inicio)} · {fila.fecha_fin ? `hasta ${dmy(fila.fecha_fin)}` : 'vigente (sin fecha fin)'}
              </MDTypography>
            </MDBox>
            {i === 0 && (
              <Tooltip title="Quitar el más reciente">
                <IconButton size="small" color="error" onClick={() => quitarUltimo(fila)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </MDBox>
        ))}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}

AutorizadoresAmbitoDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  ambito: PropTypes.shape({ id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]), nombre_corto: PropTypes.string }),
  onClose: PropTypes.func.isRequired,
  onCambio: PropTypes.func,
};

export default AutorizadoresAmbitoDialog;
