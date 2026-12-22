import React, { useEffect, useState } from 'react';
import { Alert, Card, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDBox from 'components/MDBox';
import MDTypography from 'components/MDTypography';
import AppButton from 'components/AppButton';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import DataTable from 'examples/Tables/DataTable';
import api from 'services/api';

const soles = (n) => Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fechaDMY = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '');
const FORM_VACIO = { presupuesto_documento: '', presupuesto_numero_cut: '', presupuesto_fecha: '' };

function AutorizarPresupuesto() {
  const pantallaPequena = useMediaQuery('(max-width:600px)');
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [seleccionada, setSeleccionada] = useState(null);
  const [form, setForm] = useState(FORM_VACIO);
  const [guardando, setGuardando] = useState(false);

  const cargar = async () => {
    setCargando(true);
    setError('');
    try {
      setFilas(await api.request('/comisiones/pendientes-presupuesto'));
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
  }, []);

  const abrir = (comision) => {
    setSeleccionada(comision);
    setForm(FORM_VACIO);
  };

  const cerrar = () => {
    if (!guardando) setSeleccionada(null);
  };

  const autorizar = async () => {
    if (!form.presupuesto_documento || !form.presupuesto_numero_cut || !form.presupuesto_fecha) {
      setError('Complete el número de documento, el CUT y la fecha del documento');
      return;
    }
    setGuardando(true);
    setError('');
    try {
      await api.request(`/comisiones/${seleccionada.id}/autorizar-presupuesto`, {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      setSeleccionada(null);
      await cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  const columnas = [
    // eslint-disable-next-line react/prop-types
    { Header: 'Comisión', accessor: (r) => `${r.lugar || ''}${r.ruta ? ` · ${r.ruta}` : ''}` },
    { Header: 'Ámbito', accessor: 'ambito_nombre' },
    { Header: 'Salida', accessor: (r) => fechaDMY(r.fecha_salida) },
    { Header: 'Retorno', accessor: (r) => fechaDMY(r.fecha_retorno) },
    { Header: 'Días', accessor: 'num_dias' },
    { Header: 'Comisionados', accessor: 'num_comisionados' },
    { Header: 'Monto', accessor: (r) => `S/ ${soles(r.monto_total)}` },
    {
      Header: 'Acción',
      accessor: 'id',
      // eslint-disable-next-line react/prop-types
      Cell: ({ row }) => (
        <AppButton variante="primario" tamano="sm" onClick={() => abrir(row.original)}>
          Autorizar
        </AppButton>
      ),
    },
  ];

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <MDBox py={3}>
        <Card>
          <MDBox mx={2} mt={-3} py={3} px={2} variant="gradient" bgColor="info" borderRadius="lg" coloredShadow="info">
            <MDTypography variant="h6" color="white" fontWeight="medium" sx={{ textTransform: 'uppercase' }}>
              Presupuestos por autorizar
            </MDTypography>
            <MDTypography variant="button" color="white" opacity={0.8}>
              Comisiones aprobadas de sus ámbitos que aún no tienen presupuesto asignado.
            </MDTypography>
          </MDBox>

          <MDBox p={3}>
            {error && !seleccionada && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            {cargando ? (
              <MDBox display="flex" justifyContent="center" py={6}>
                <CircularProgress />
              </MDBox>
            ) : filas.length === 0 ? (
              <MDTypography variant="button" color="text">
                No hay comisiones pendientes de presupuesto en sus ámbitos.
              </MDTypography>
            ) : (
              <DataTable
                table={{ columns: columnas, rows: filas }}
                canSearch
                entriesPerPage={{ defaultValue: 10, entries: [10, 25, 50] }}
                showTotalEntries
                isSorted={false}
                noEndBorder
              />
            )}
          </MDBox>
        </Card>
      </MDBox>

      <Dialog open={!!seleccionada} onClose={cerrar} fullWidth maxWidth="sm" fullScreen={pantallaPequena}>
        <DialogTitle>Autorizar presupuesto</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
          {seleccionada && (
            <MDTypography variant="button" color="text">
              {seleccionada.lugar} · {seleccionada.ambito_nombre} · S/ {soles(seleccionada.monto_total)}
            </MDTypography>
          )}
          {error && seleccionada && <Alert severity="error">{error}</Alert>}
          <TextField
            fullWidth
            label="Número de documento"
            value={form.presupuesto_documento}
            onChange={(e) => setForm({ ...form, presupuesto_documento: e.target.value })}
            size="small"
          />
          <TextField
            fullWidth
            label="Número de CUT"
            value={form.presupuesto_numero_cut}
            onChange={(e) => setForm({ ...form, presupuesto_numero_cut: e.target.value })}
            size="small"
          />
          <TextField
            fullWidth
            type="date"
            label="Fecha del documento"
            value={form.presupuesto_fecha}
            onChange={(e) => setForm({ ...form, presupuesto_fecha: e.target.value })}
            InputLabelProps={{ shrink: true }}
            size="small"
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <AppButton variante="fantasma" onClick={cerrar} disabled={guardando}>
            Cancelar
          </AppButton>
          <AppButton variante="primario" onClick={autorizar} disabled={guardando}>
            {guardando ? 'Autorizando…' : 'Autorizar presupuesto'}
          </AppButton>
        </DialogActions>
      </Dialog>
      <Footer />
    </DashboardLayout>
  );
}

export default AutorizarPresupuesto;
