import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Card, Grid, TextField } from '@mui/material';
import MDBox from 'components/MDBox';
import MDButton from 'components/MDButton';
import MDTypography from 'components/MDTypography';
import SelectBuscador from 'components/SelectBuscador';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import DataTable from 'examples/Tables/DataTable';
import api from 'services/api';
import { useAuth } from 'context/AuthContext';

const ROLES_ELIGEN_AMBITO = ['admin', 'jefe'];
const soles = (n) => Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fechaDMY = (f) => (f ? f.split('-').reverse().join('/') : '');

const primerDiaDelMes = () => {
  const hoy = new Date();
  return new Date(hoy.getFullYear(), hoy.getMonth(), 1).toLocaleDateString('en-CA');
};
const hoyISO = () => new Date().toLocaleDateString('en-CA');

function EmisionesViaticos() {
  const { usuario } = useAuth();
  const eligeAmbito = ROLES_ELIGEN_AMBITO.includes(usuario?.rol);

  const [desde, setDesde] = useState(primerDiaDelMes());
  const [hasta, setHasta] = useState(hoyISO());
  const [ambitoId, setAmbitoId] = useState('');
  const [ambitos, setAmbitos] = useState([]);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!eligeAmbito) return;
    api.obtenerAmbitos().then(setAmbitos).catch(() => setAmbitos([]));
  }, [eligeAmbito]);

  const buscar = async () => {
    if (!desde || !hasta) return setError('Indique la fecha de inicio y de fin');
    if (desde > hasta) return setError('La fecha de inicio no puede ser posterior a la fecha de fin');
    setCargando(true);
    setError('');
    try {
      const q = new URLSearchParams({ desde, hasta });
      if (eligeAmbito && ambitoId) q.set('ambito_id', ambitoId);
      setDatos(await api.obtenerEmisionesViaticos(q.toString()));
    } catch (e) {
      setDatos(null);
      setError(e.message);
    } finally {
      setCargando(false);
    }
  };

  const columnas = useMemo(
    () => [
      { Header: 'Nº documento', accessor: 'numero_documento' },
      { Header: 'Fecha emisión', accessor: (r) => fechaDMY(r.fecha_emision) },
      { Header: 'Comisionado', accessor: 'comisionado' },
      { Header: 'Ámbito', accessor: 'ambito' },
      { Header: 'Lugar', accessor: 'lugar' },
      { Header: 'Salida', accessor: (r) => fechaDMY(r.fecha_salida) },
      { Header: 'Retorno', accessor: (r) => fechaDMY(r.fecha_retorno) },
      { Header: 'Modalidad', accessor: (r) => r.modalidad_viaje || '' },
      { Header: 'CCP', accessor: (r) => r.ccp_numero || 'Sin CCP' },
      { Header: 'Estado', accessor: 'estado_emision' },
      { Header: 'Pasajes', accessor: (r) => soles(r.pasajes) },
      { Header: 'Viáticos', accessor: (r) => soles(r.viaticos) },
      { Header: 'Monto formato', accessor: (r) => soles(r.monto_total) },
    ],
    []
  );

  const filas = datos?.filas || [];

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <MDBox py={3}>
        <Card>
          <MDBox mx={2} mt={-3} py={3} px={2} variant="gradient" bgColor="info" borderRadius="lg" coloredShadow="info">
            <MDTypography variant="h6" color="white" fontWeight="medium" sx={{ textTransform: 'uppercase' }}>
              Emisiones de formato — Viáticos
            </MDTypography>
            <MDTypography variant="button" color="white" opacity={0.8}>
              Formatos de emisión con partida de pasajes o viáticos, por fecha de emisión. Incluye formatos con y sin comisión.
            </MDTypography>
          </MDBox>

          <MDBox px={3} pt={3} pb={2}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={2.5}>
                <TextField fullWidth size="small" type="date" label="Fecha inicio" value={desde} onChange={(e) => setDesde(e.target.value)} InputLabelProps={{ shrink: true }} />
              </Grid>
              <Grid item xs={12} md={2.5}>
                <TextField fullWidth size="small" type="date" label="Fecha fin" value={hasta} onChange={(e) => setHasta(e.target.value)} InputLabelProps={{ shrink: true }} />
              </Grid>
              {eligeAmbito && (
                <Grid item xs={12} md={3.5}>
                  <SelectBuscador
                    label="Ámbito"
                    placeholder="Mi ámbito"
                    value={ambitoId}
                    onChange={setAmbitoId}
                    options={ambitos.map((a) => ({ value: a.id, label: a.nombre_corto }))}
                    size="small"
                    fullWidth
                  />
                </Grid>
              )}
              <Grid item xs={12} md="auto">
                <MDButton variant="gradient" color="info" onClick={buscar} disabled={cargando}>
                  {cargando ? 'Buscando…' : 'Buscar'}
                </MDButton>
              </Grid>
            </Grid>
          </MDBox>

          {error && (
            <MDBox px={3} pb={2}>
              <Alert severity="error">{error}</Alert>
            </MDBox>
          )}

          {datos && (
            <MDBox px={3} pb={2}>
              <MDTypography variant="button" color="text">
                {datos.total_emisiones} emisión(es) · Total viáticos S/ {soles(datos.total_viaticos)} · Período {fechaDMY(datos.desde)} al {fechaDMY(datos.hasta)}
              </MDTypography>
            </MDBox>
          )}

          <MDBox pt={1} px={2} pb={2}>
            {datos && (
              <DataTable
                table={{ columns: columnas, rows: filas }}
                entriesPerPage={{ defaultValue: 10, entries: [10, 25, 50] }}
                canSearch
                showTotalEntries
                isSorted
                noEndBorder
              />
            )}
          </MDBox>
        </Card>
      </MDBox>
      <Footer />
    </DashboardLayout>
  );
}

export default EmisionesViaticos;
