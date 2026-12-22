import React, { useEffect, useState } from 'react';
import {
  Alert,
  Card,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  IconButton,
  TextField,
  Tooltip,
} from '@mui/material';
import useMediaQuery from '@mui/material/useMediaQuery';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import PeopleIcon from '@mui/icons-material/People';
import CloseIcon from '@mui/icons-material/Close';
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

// Mismo criterio de montos que Gestión de comisiones: viáticos = días × costo por día.
const montoComisionado = (c) =>
  String(c.clasificador_nombre || '').includes('VIÁTICOS')
    ? (Number(c.dias) || 0) * (Number(c.costo_xdia) || 0)
    : Number(c.monto) || 0;

const SeccionDetalle = ({ titulo, children }) => (
  <MDBox mb={2.5}>
    <MDTypography variant="button" fontWeight="bold" color="info" display="block" sx={{ textTransform: 'uppercase', mb: 1 }}>
      {titulo}
    </MDTypography>
    {children}
  </MDBox>
);

const Dato = ({ etiqueta, children }) => (
  <MDBox mb={1}>
    <MDTypography variant="caption" fontWeight="bold" color="secondary" display="block">
      {etiqueta}
    </MDTypography>
    <MDTypography variant="button" display="block" sx={{ whiteSpace: 'pre-wrap' }}>
      {children}
    </MDTypography>
  </MDBox>
);

function AutorizarPresupuesto() {
  const pantallaPequena = useMediaQuery('(max-width:600px)');
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [seleccionada, setSeleccionada] = useState(null);
  const [form, setForm] = useState(FORM_VACIO);
  const [guardando, setGuardando] = useState(false);
  const [detalle, setDetalle] = useState(null);
  const [comisionadosVer, setComisionadosVer] = useState(null);
  const [comisionados, setComisionados] = useState([]);
  const [cargandoComisionados, setCargandoComisionados] = useState(false);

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

  const verComisionados = async (comision) => {
    setComisionadosVer(comision);
    setComisionados([]);
    setCargandoComisionados(true);
    try {
      setComisionados(await api.obtenerComisionados(comision.id));
    } catch (e) {
      setError(e.message);
    } finally {
      setCargandoComisionados(false);
    }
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
      Header: 'Acciones',
      accessor: 'id',
      // eslint-disable-next-line react/prop-types
      Cell: ({ row }) => (
        <MDBox display="flex" justifyContent="center" flexWrap="wrap" gap={0.5}>
          <Tooltip title="Ver detalle">
            <IconButton size="small" color="info" onClick={() => setDetalle(row.original)} sx={{ backgroundColor: '#e3f2fd' }}>
              <InfoOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Ver comisionados">
            <IconButton size="small" color="info" onClick={() => verComisionados(row.original)} sx={{ backgroundColor: '#e3f2fd' }}>
              <PeopleIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <AppButton variante="primario" tamano="sm" onClick={() => abrir(row.original)}>
            Autorizar
          </AppButton>
        </MDBox>
      ),
    },
  ];

  const lugares = (c) =>
    String(c.lugar || '')
      .split(/,\s*|\s+Y\s+/)
      .map((p) => p.trim())
      .filter(Boolean);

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
              Comisiones aprobadas que aún no tienen presupuesto asignado.
            </MDTypography>
          </MDBox>

          <MDBox p={3}>
            {error && !seleccionada && !comisionadosVer && (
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
                No hay comisiones pendientes de presupuesto.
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

      {/* Detalle de la comisión (panel lateral, mismas secciones que en Gestión de comisiones) */}
      <Drawer anchor="right" open={Boolean(detalle)} onClose={() => setDetalle(null)} PaperProps={{ sx: { width: { xs: '100%', sm: 440 } } }}>
        <MDBox px={3} py={2} display="flex" justifyContent="space-between" alignItems="center" sx={{ backgroundColor: '#1A73E8' }}>
          <MDTypography variant="h6" color="white" sx={{ textTransform: 'uppercase' }}>
            Detalle de la comisión
          </MDTypography>
          <IconButton size="small" onClick={() => setDetalle(null)} sx={{ color: '#fff' }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </MDBox>
        {detalle && (
          <MDBox p={3}>
            <SeccionDetalle titulo="Información general">
              <Dato etiqueta="Ámbito">{detalle.ambito_nombre || '-'}</Dato>
              <Dato etiqueta="Modalidad">{detalle.modalidad_viaje || '-'}</Dato>
              <Dato etiqueta="Periodo">{`${fechaDMY(detalle.fecha_salida)} – ${fechaDMY(detalle.fecha_retorno)}`}</Dato>
              <Dato etiqueta="Días">{detalle.num_dias ?? '-'}</Dato>
            </SeccionDetalle>
            <SeccionDetalle titulo="Lugares de la comisión">
              {lugares(detalle).length ? (
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {lugares(detalle).map((l, i) => (
                    <li key={i}>
                      <MDTypography variant="button">{l}</MDTypography>
                    </li>
                  ))}
                </ul>
              ) : (
                <MDTypography variant="button">-</MDTypography>
              )}
            </SeccionDetalle>
            <SeccionDetalle titulo="Costos">
              <Dato etiqueta="Costo por día">{soles(detalle.costo_xdia)}</Dato>
              <Dato etiqueta="Costo total">{soles(detalle.costo_total_comision)}</Dato>
            </SeccionDetalle>
            <SeccionDetalle titulo="Aprobación">
              <Dato etiqueta="Estado">{detalle.aprobacion_estado || '-'}</Dato>
              <Dato etiqueta="Observación de aprobación">{detalle.observacion_aprobacion || '-'}</Dato>
            </SeccionDetalle>
            <SeccionDetalle titulo="Observación">
              <Dato etiqueta="Observación">{detalle.observacion || '-'}</Dato>
            </SeccionDetalle>
            <SeccionDetalle titulo="Presupuesto">
              <Dato etiqueta="Estado presupuestal">{detalle.presupuesto_estado || '-'}</Dato>
            </SeccionDetalle>
          </MDBox>
        )}
      </Drawer>

      {/* Comisionados de la comisión */}
      <Dialog open={Boolean(comisionadosVer)} onClose={() => setComisionadosVer(null)} maxWidth="md" fullWidth fullScreen={pantallaPequena}>
        <DialogTitle>
          Comisionados
          {comisionadosVer && (
            <MDTypography variant="caption" color="text" display="block">
              {comisionadosVer.lugar} · {comisionadosVer.ambito_nombre}
            </MDTypography>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {cargandoComisionados ? (
            <MDBox display="flex" justifyContent="center" py={4}>
              <CircularProgress />
            </MDBox>
          ) : comisionados.length === 0 ? (
            <MDTypography variant="button" color="text">
              No hay comisionados para esta comisión.
            </MDTypography>
          ) : (
            <MDBox sx={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    {['Comisionado', 'Cargo', 'Clasificador', 'Días', 'Costo/día', 'Monto'].map((h) => (
                      <th key={h} style={{ textAlign: 'left', padding: 6, borderBottom: '1px solid #e0e0e0' }}>
                        <MDTypography variant="caption" fontWeight="bold">{h}</MDTypography>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comisionados.map((c, i) => (
                    <tr key={`${c.usuario_id}-${c.clasificador_id}-${i}`}>
                      <td style={{ padding: 6 }}><MDTypography variant="button">{c.usuario_nombre}</MDTypography></td>
                      <td style={{ padding: 6 }}><MDTypography variant="button">{c.cargo_nombre || '-'}</MDTypography></td>
                      <td style={{ padding: 6 }}><MDTypography variant="button">{c.clasificador_nombre || '-'}</MDTypography></td>
                      <td style={{ padding: 6 }}><MDTypography variant="button">{c.dias ?? '-'}</MDTypography></td>
                      <td style={{ padding: 6 }}><MDTypography variant="button">{soles(c.costo_xdia)}</MDTypography></td>
                      <td style={{ padding: 6 }}><MDTypography variant="button">{soles(montoComisionado(c))}</MDTypography></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </MDBox>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <AppButton variante="fantasma" onClick={() => setComisionadosVer(null)}>
            Cerrar
          </AppButton>
        </DialogActions>
      </Dialog>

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
