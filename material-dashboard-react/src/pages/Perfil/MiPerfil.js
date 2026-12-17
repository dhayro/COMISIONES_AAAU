import React, { useMemo, useState } from 'react';
import { Alert, Card, Grid, TextField } from '@mui/material';
import MDBox from 'components/MDBox';
import MDButton from 'components/MDButton';
import MDTypography from 'components/MDTypography';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import api from 'services/api';
import { useAuth } from 'context/AuthContext';

const ROLES = { admin: 'Administrador', jefe: 'Jefe', administrativo: 'Administrativo', usuario: 'Usuario' };
const filaDato = (etiqueta, valor) => (
  <MDBox key={etiqueta} mb={1.5}>
    <MDTypography variant="caption" color="text" display="block">{etiqueta}</MDTypography>
    <MDTypography variant="button" fontWeight="medium">{valor || '—'}</MDTypography>
  </MDBox>
);

function MiPerfil() {
  const { usuario } = useAuth();
  const [form, setForm] = useState({ actual: '', nueva: '', confirmar: '' });
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const ambitoActivo = useMemo(
    () => (usuario?.ambitos || []).find((a) => a.id === usuario?.ambito_id),
    [usuario]
  );

  const cambiarCampo = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const guardar = async (e) => {
    e.preventDefault();
    setMensaje(null);
    if (form.nueva.length < 8) return setMensaje({ tipo: 'error', texto: 'La nueva contraseña debe tener al menos 8 caracteres' });
    if (form.nueva !== form.confirmar) return setMensaje({ tipo: 'error', texto: 'La confirmación no coincide con la nueva contraseña' });
    setEnviando(true);
    try {
      await api.request('/auth/cambiar-password', {
        method: 'POST',
        body: JSON.stringify({ password_actual: form.actual, password_nueva: form.nueva }),
      });
      setForm({ actual: '', nueva: '', confirmar: '' });
      setMensaje({ tipo: 'success', texto: 'Contraseña actualizada correctamente' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <MDBox py={3}>
        <Grid container spacing={3}>
          <Grid item xs={12} md={5}>
            <Card>
              <MDBox p={3}>
                <MDTypography variant="h5" mb={2}>Mis datos</MDTypography>
                {filaDato('Nombre', usuario?.nombre)}
                {filaDato('Usuario', usuario?.username)}
                {filaDato('Correo', usuario?.email)}
                {filaDato('Rol', ROLES[usuario?.rol] || usuario?.rol)}
                {filaDato('Ámbito de trabajo activo', ambitoActivo ? `${ambitoActivo.nombre_corto} — ${ambitoActivo.nombre_largo}` : '')}
                {filaDato('Ámbitos asignados', (usuario?.ambitos || []).map((a) => a.nombre_corto).join(', '))}
              </MDBox>
            </Card>
          </Grid>
          <Grid item xs={12} md={7}>
            <Card>
              <MDBox p={3} component="form" onSubmit={guardar}>
                <MDTypography variant="h5" mb={2}>Cambiar contraseña</MDTypography>
                {mensaje && <Alert severity={mensaje.tipo} sx={{ mb: 2 }}>{mensaje.texto}</Alert>}
                <TextField fullWidth size="small" type="password" label="Contraseña actual" name="actual" value={form.actual} onChange={cambiarCampo} required sx={{ mb: 2 }} />
                <TextField fullWidth size="small" type="password" label="Nueva contraseña" name="nueva" value={form.nueva} onChange={cambiarCampo} helperText="Mínimo 8 caracteres" required sx={{ mb: 2 }} />
                <TextField fullWidth size="small" type="password" label="Repetir nueva contraseña" name="confirmar" value={form.confirmar} onChange={cambiarCampo} required sx={{ mb: 2 }} />
                <MDButton type="submit" variant="gradient" color="info" disabled={enviando}>
                  {enviando ? 'Guardando…' : 'Actualizar contraseña'}
                </MDButton>
              </MDBox>
            </Card>
          </Grid>
        </Grid>
      </MDBox>
      <Footer />
    </DashboardLayout>
  );
}

export default MiPerfil;
