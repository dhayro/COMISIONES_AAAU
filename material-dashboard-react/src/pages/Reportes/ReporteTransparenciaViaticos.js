import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Card, Checkbox, FormControlLabel, Grid, TextField } from '@mui/material';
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

// Columnas del formato de carga del Portal de Transparencia (mismo orden que el Excel).
const COLUMNAS = [
  'FK_FUE_FINANCIAMIENTO', 'VC_RUC_ENTIDAD', 'CH_VIATICOS_TIPO', 'CH_VIATICOS_RUTA', 'VC_VIATICOS_ANNO',
  'VC_VIATICOS_MES', 'VC_VIATICOS_AREA', 'VC_VIATICOS_USUARIOS', 'DT_VIATICOS_FECHAS', 'DT_VIATICOS_FECHAS_RETORNO',
  'VC_VIATICOS_RUTA', 'VC_VIATICOS_AUTORIZACION', 'DC_VIATICOS_COSTO_PASAJES_N', 'DC_VIATICOS_VIA_N',
  'DC_VIATICOS_TOTAL_N', 'VC_VIATICOS_RESOLUCION', 'VC_VIATICOS_SIAF',
];
const MONTOS = ['DC_VIATICOS_COSTO_PASAJES_N', 'DC_VIATICOS_VIA_N', 'DC_VIATICOS_TOTAL_N'];
const ROLES_ELIGEN_AMBITO = ['admin', 'jefe'];

const primerDiaDelMes = () => {
  const hoy = new Date();
  return new Date(hoy.getFullYear(), hoy.getMonth(), 1).toLocaleDateString('en-CA');
};
const hoyISO = () => new Date().toLocaleDateString('en-CA');
const fechaDMY = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '');

function ReporteTransparenciaViaticos() {
  const { usuario } = useAuth();
  const eligeAmbito = ROLES_ELIGEN_AMBITO.includes(usuario?.rol);

  const [desde, setDesde] = useState(primerDiaDelMes());
  const [hasta, setHasta] = useState(hoyISO());
  const [ambitoId, setAmbitoId] = useState('');
  const [ambitos, setAmbitos] = useState([]);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [mostrarEnviados, setMostrarEnviados] = useState(true);
  const [marcando, setMarcando] = useState(false);

  useEffect(() => {
    if (!eligeAmbito) return;
    api.obtenerAmbitos().then(setAmbitos).catch(() => setAmbitos([]));
  }, [eligeAmbito]);

  const parametros = (extra = '') => {
    const q = new URLSearchParams({ desde, hasta });
    if (eligeAmbito && ambitoId) q.set('ambito_id', ambitoId);
    return `${q.toString()}${extra}`;
  };

  const buscar = async () => {
    if (!desde || !hasta) return setError('Indique la fecha de inicio y de fin');
    if (desde > hasta) return setError('La fecha de inicio no puede ser posterior a la fecha de fin');
    setCargando(true);
    setError('');
    try {
      setDatos(await api.obtenerReporteTransparenciaViaticos(parametros()));
    } catch (e) {
      setDatos(null);
      setError(e.message);
    } finally {
      setCargando(false);
    }
  };

  const descargar = async (url, nombre) => {
    try {
      const objetoUrl = await api.descargarArchivo(url);
      const enlace = document.createElement('a');
      enlace.href = objetoUrl;
      enlace.download = nombre;
      enlace.click();
      URL.revokeObjectURL(objetoUrl);
    } catch (e) {
      setError(e.message);
    }
  };

  const descargarPortal = () => descargar(`/reportes/transparencia/viaticos-excel?${parametros()}`, `VC_VIATICOS_${desde}_${hasta}.xlsx`);
  const descargarPendientes = () => descargar(`/reportes/transparencia/viaticos-excel?${parametros('&soloPendientes=1')}`, `VC_VIATICOS_PENDIENTES_${desde}_${hasta}.xlsx`);
  const descargarSinSiaf = () => descargar(`/reportes/transparencia/sin-siaf-excel?${parametros()}`, `CONTROL_VIATICOS_SIN_SIAF_${desde}_${hasta}.xlsx`);

  // Marca o desmarca un formato como enviado al portal; luego vuelve a consultar para reflejarlo.
  const marcarEnvio = async (formatoId, enviado) => {
    setMarcando(true);
    setError('');
    try {
      await api.marcarEnviadoTransparencia([formatoId], enviado);
      await buscar();
    } catch (e) {
      setError(e.message);
    } finally {
      setMarcando(false);
    }
  };

  const columnas = useMemo(
    () => [
      ...COLUMNAS.map((c) => ({
        Header: c,
        accessor: c,
        // eslint-disable-next-line react/prop-types
        Cell: ({ value }) => (
          <MDTypography variant="button" sx={{ whiteSpace: 'nowrap', textAlign: MONTOS.includes(c) ? 'right' : 'left' }}>
            {value}
          </MDTypography>
        ),
      })),
      {
        Header: 'ENVIADO',
        accessor: (r) => (r._enviado_fecha ? `Enviado ${fechaDMY(r._enviado_fecha)}` : 'Pendiente'),
        // eslint-disable-next-line react/prop-types
        Cell: ({ row }) => {
          const fila = row.original;
          return (
            <MDBox display="flex" alignItems="center" gap={1} sx={{ whiteSpace: 'nowrap' }}>
              <MDTypography variant="button" color={fila._enviado_fecha ? 'success' : 'warning'}>
                {fila._enviado_fecha ? `Enviado ${fechaDMY(fila._enviado_fecha)}` : 'Pendiente'}
              </MDTypography>
              <MDButton
                size="small"
                variant="outlined"
                color={fila._enviado_fecha ? 'secondary' : 'success'}
                disabled={marcando}
                onClick={() => marcarEnvio(fila._formato_id, !fila._enviado_fecha)}
              >
                {fila._enviado_fecha ? 'Desmarcar' : 'Marcar enviado'}
              </MDButton>
            </MDBox>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marcando, desde, hasta, ambitoId]
  );

  const todasLasFilas = datos?.filas || [];
  const filas = mostrarEnviados ? todasLasFilas : todasLasFilas.filter((f) => !f._enviado_fecha);
  const totalMonto = todasLasFilas.reduce((a, f) => a + Number(f.DC_VIATICOS_TOTAL_N || 0), 0);
  const cantEnviados = todasLasFilas.filter((f) => f._enviado_fecha).length;

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <MDBox py={3}>
        <Card>
          <MDBox mx={2} mt={-3} py={3} px={2} variant="gradient" bgColor="info" borderRadius="lg" coloredShadow="info">
            <MDTypography variant="h6" color="white" fontWeight="medium" sx={{ textTransform: 'uppercase' }}>
              Reporte para Portal de Transparencia — Viáticos
            </MDTypography>
            <MDTypography variant="button" color="white" opacity={0.8}>
              Formatos de viáticos con N° SIAF asignado, por fecha de emisión. El autorizador es el vigente del ámbito en esa fecha.
              Marque como enviados los que ya subió al portal; el Excel de pendientes solo trae los que faltan.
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

          <MDBox px={3} pb={2}>
            <Grid container spacing={1} alignItems="center">
              <Grid item xs={12} md="auto">
                <MDButton variant="outlined" color="success" onClick={descargarPortal} disabled={!datos}>
                  Excel portal (todos)
                </MDButton>
              </Grid>
              <Grid item xs={12} md="auto">
                <MDButton variant="outlined" color="success" onClick={descargarPendientes} disabled={!datos}>
                  Excel pendientes de enviar
                </MDButton>
              </Grid>
              <Grid item xs={12} md="auto">
                <MDButton variant="outlined" color="warning" onClick={descargarSinSiaf} disabled={!datos}>
                  Control: sin SIAF
                </MDButton>
              </Grid>
              {datos && (
                <Grid item xs={12} md="auto">
                  <FormControlLabel
                    control={<Checkbox checked={mostrarEnviados} onChange={(e) => setMostrarEnviados(e.target.checked)} />}
                    label="Mostrar ya enviados"
                  />
                </Grid>
              )}
            </Grid>
          </MDBox>

          <MDBox px={3}>
            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
            {datos?.sinAutorizador > 0 && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {datos.sinAutorizador} formato(s) no salen porque no tienen autorizador vigente en su fecha de emisión.
                Regístrelo en Gestión → Ámbitos → botón de verificación.
              </Alert>
            )}
            {datos && datos.sinFuente > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                {datos.sinFuente} fila(s) sin fuente de financiamiento: el campo FK_FUE_FINANCIAMIENTO saldrá vacío.
              </Alert>
            )}
          </MDBox>

          {datos && (
            <MDBox px={3} pb={3}>
              <MDTypography variant="button" color="text" display="block" mb={1}>
                {todasLasFilas.length} formato(s) · {cantEnviados} enviado(s) · {todasLasFilas.length - cantEnviados} pendiente(s) · Total S/ {totalMonto.toFixed(2)} · Período {datos.periodo}
              </MDTypography>
              <DataTable
                table={{ columns: columnas, rows: filas }}
                canSearch
                entriesPerPage={{ defaultValue: 10, entries: [10, 25, 50] }}
                showTotalEntries
                isSorted={false}
                noEndBorder
              />
            </MDBox>
          )}
        </Card>
      </MDBox>
      <Footer />
    </DashboardLayout>
  );
}

export default ReporteTransparenciaViaticos;
