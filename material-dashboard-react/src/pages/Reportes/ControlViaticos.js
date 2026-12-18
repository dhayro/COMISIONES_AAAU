import React, { useEffect, useMemo, useState } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import AppButton from 'components/AppButton';
import {
  Alert,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
} from '@mui/material';
import Icon from '@mui/material/Icon';
import MDBox from 'components/MDBox';
import MDTypography from 'components/MDTypography';
import SelectBuscador from 'components/SelectBuscador';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import DataTable from 'examples/Tables/DataTable';
import api from 'services/api';
import RepartoViatico from 'components/RepartoViatico';
import Swal from 'sweetalert2';
import { useAuth } from 'context/AuthContext';

const soles = (n) => Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fechaDMY = (f) => (f ? f.split('-').reverse().join('/') : '');
const primerDiaDelMes = () => {
  const hoy = new Date();
  return new Date(hoy.getFullYear(), hoy.getMonth(), 1).toLocaleDateString('en-CA');
};
const hoyISO = () => new Date().toLocaleDateString('en-CA');
const fechaHora = (v) => (v ? new Date(v).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : '');
const ETIQUETA_TIPO = { RECHAZO: 'Observado', REPARTO: 'Día de cada noche' };
const textoBreve = (t, n = 60) => (t && t.length > n ? `${t.slice(0, n)}…` : t || '');

const ESTADO = {
  PENDIENTE: { texto: 'Por validar', color: 'warning' },
  'EN_REVISIÓN': { texto: 'Por validar', color: 'warning' },
  APROBADO: { texto: 'Por validar', color: 'info' },
  VALIDADO: { texto: 'Validado', color: 'success' },
  MANUAL: { texto: 'Validado (manual)', color: 'success' },
};

function DetalleFormato({ formato, comprobantes, tope, onCerrar, onDefinir, onSolicitar }) {
  const dias = formato?.dias || [];
  const celda = { py: 0.75, px: 1, fontSize: '0.8rem', borderBottom: '1px solid #eee' };
  const cabecera = { ...celda, fontWeight: 'bold', fontSize: '0.7rem', textTransform: 'uppercase', color: '#67748e' };
  const ESTADO_TXT = (c) => {
    if (c.es_dj) return { texto: 'DJ', color: 'info' };
    return ESTADO[c.estado_rendicion] || { texto: c.estado_rendicion, color: 'default' };
  };
  const textoCorto = (t, n = 48) => (t && t.length > n ? `${t.slice(0, n)}…` : t || '');

  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <Dialog open onClose={onCerrar} maxWidth="md" fullWidth fullScreen={pantallaPequena}>
      <DialogTitle sx={{ pb: 1 }}>
        <MDTypography variant="h6">{formato.numero_documento}</MDTypography>
        <MDTypography variant="button" color="text" display="block">
          {formato.comisionado} · {formato.lugar}
        </MDTypography>
        <MDTypography variant="caption" color="text" display="block">
          Comisión del {fechaDMY(formato.fecha_salida)} al {fechaDMY(formato.fecha_retorno)} · Total S/ {soles(formato.total)}
          {formato.dj > 0 ? ` · DJ S/ ${soles(formato.dj)} (no se validan)` : ''}
        </MDTypography>
      </DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        <Table size="small" sx={{ tableLayout: 'fixed' }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...cabecera, width: '14%' }}>Tipo</TableCell>
              <TableCell sx={{ ...cabecera, width: '38%' }}>Comprobante</TableCell>
              <TableCell sx={{ ...cabecera, width: '14%' }}>Fecha</TableCell>
              <TableCell sx={{ ...cabecera, width: '14%' }} align="right">Monto</TableCell>
              <TableCell sx={{ ...cabecera, width: '20%' }}>Estado</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {dias.map((d) => (
              <React.Fragment key={d.dia}>
                <TableRow sx={{ bgcolor: d.excede ? '#fdecea' : '#f5f7fb' }}>
                  <TableCell colSpan={3} sx={{ ...celda, fontWeight: 'bold' }}>
                    {fechaDMY(d.dia)} · {d.comprobantes} comprobante(s) · Suma S/ {soles(d.total)}
                  </TableCell>
                  <TableCell colSpan={2} sx={celda}>
                    {d.excede ? (
                      <Chip size="small" color="error" label={`Excede S/ ${soles(d.exceso)} (tope ${soles(tope)})`} />
                    ) : (
                      <Chip size="small" color="success" variant="outlined" label={`Dentro del tope ${soles(tope)}`} />
                    )}
                  </TableCell>
                </TableRow>
                {comprobantes
                  .filter((c) => c.dia === d.dia)
                  .map((c) => {
                    const est = ESTADO_TXT(c);
                    return (
                      <TableRow key={c.id}>
                        <TableCell sx={celda}>
                          {(c.tipo_viatico || '').replace('_', ' ').toLowerCase()}
                        </TableCell>
                        <TableCell sx={celda}>
                          <Tooltip title={`${c.tipo_comprobante || ''} ${c.numero_comprobante || ''}`}>
                            <span>
                              {c.es_dj ? 'Declaración jurada' : c.tipo_comprobante || ''}
                              {' · '}
                              {textoCorto(c.numero_comprobante, c.es_dj ? 28 : 40)}
                            </span>
                          </Tooltip>
                          {c.consumo_distinto && (
                            <Chip size="small" color="warning" sx={{ ml: 1 }} label={`consumo ${fechaDMY(c.fecha_consumo)}`} />
                          )}
                        </TableCell>
                        <TableCell sx={celda}>{fechaDMY(c.fecha_comprobante)}</TableCell>
                        <TableCell sx={{ ...celda, textAlign: 'right', fontWeight: 'medium' }}>{soles(c.monto)}</TableCell>
                        <TableCell sx={celda}>
                          <Chip size="small" color={est.color} variant="outlined" label={est.texto} />
                          {c.tipo_viatico === 'HOSPEDAJE' && !c.es_dj && (
                            <>
                              <Tooltip title="Definir de qué día es cada noche">
                                <IconButton size="small" color="info" onClick={() => onDefinir(c)}>
                                  <Icon fontSize="small">edit_calendar</Icon>
                                </IconButton>
                              </Tooltip>
                              {!c.repartido && (
                                <Tooltip title="Pedir al usuario que indique el día de cada noche">
                                  <IconButton size="small" color="warning" onClick={() => onSolicitar(c)}>
                                    <Icon fontSize="small">schedule_send</Icon>
                                  </IconButton>
                                </Tooltip>
                              )}
                            </>
                          )}
                          {c.reparto_solicitado && !c.repartido && (
                            <Chip size="small" color="warning" sx={{ ml: 0.5 }} label="pedido al usuario" />
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
              </React.Fragment>
            ))}
          </TableBody>
        </Table>
      </DialogContent>
      <DialogActions>
        <AppButton variante="fantasma" onClick={onCerrar}>Cerrar</AppButton>
      </DialogActions>
    </Dialog>
  );
}

function ControlViaticos() {
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === 'admin';

  const [desde, setDesde] = useState(primerDiaDelMes());
  const [hasta, setHasta] = useState(hoyISO());
  const [ambitoId, setAmbitoId] = useState('');
  const [ambitos, setAmbitos] = useState([]);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [formato, setFormato] = useState(null);
  const [editandoReparto, setEditandoReparto] = useState(null); // { comprobante, valor }
  const [filtroObs, setFiltroObs] = useState('todas');
  const [observaciones, setObservaciones] = useState(null);
  const [detalleObs, setDetalleObs] = useState(null);
  const [filtroTabla, setFiltroTabla] = useState('todos');

  const cargarObservaciones = async (estado = filtroObs) => {
    const q = new URLSearchParams({ desde, hasta, estado });
    if (esAdmin && ambitoId) q.set('ambito_id', ambitoId);
    setObservaciones(await api.obtenerObservacionesControl(q.toString()));
  };

  useEffect(() => {
    if (!esAdmin) return;
    api.obtenerAmbitos().then(setAmbitos).catch(() => setAmbitos([]));
  }, [esAdmin]);

  const buscar = async () => {
    if (!desde || !hasta) return setError('Indique la fecha de inicio y de fin');
    if (desde > hasta) return setError('La fecha de inicio no puede ser posterior a la fecha de fin');
    setCargando(true);
    setError('');
    try {
      const q = new URLSearchParams({ desde, hasta });
      if (esAdmin && ambitoId) q.set('ambito_id', ambitoId);
      setDatos(await api.obtenerControlViaticos(q.toString()));
      await cargarObservaciones().catch(() => setObservaciones(null));
    } catch (e) {
      setDatos(null);
      setError(e.message);
    } finally {
      setCargando(false);
    }
  };

  const tope = datos?.tope_diario || 320;

  const abrirReparto = (c) => {
    const partes = (datos?.detalle || []).filter((x) => x.id === c.id).map((x) => ({ dia: x.dia, monto: x.monto }));
    setEditandoReparto({ comprobante: c, valor: partes, desde: '', hasta: '' });
  };

  const guardarReparto = async () => {
    try {
      await api.definirRepartoControl(editandoReparto.comprobante.id, editandoReparto.valor);
      setEditandoReparto(null);
      Swal.fire({ icon: 'success', title: 'Día guardado', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
      buscar();
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'No se pudo guardar', text: e.message });
    }
  };

  const solicitar = async (c) => {
    try {
      await api.solicitarRepartoControl(c.id);
      Swal.fire({ icon: 'success', title: 'Pedido al usuario', text: 'El usuario verá el aviso en su campana para indicar el día de cada noche.', toast: true, position: 'top-end', showConfirmButton: false, timer: 3000 });
      buscar();
    } catch (e) {
      Swal.fire({ icon: 'error', title: 'No se pudo pedir', text: e.message });
    }
  };

  // Indicadores del periodo (sobre todas las filas) y filas que muestra la tabla según el indicador elegido
  const indicadores = useMemo(() => {
    const filas = datos?.filas || [];
    return {
      formatos: filas.length,
      monto: filas.reduce((s2, f) => s2 + Number(f.total || 0), 0),
      sobreTope: filas.filter((f) => f.dias_exceden > 0).length,
      dentro: filas.filter((f) => f.dias_exceden === 0).length,
      porValidar: filas.reduce((s2, f) => s2 + Number(f.por_validar || 0), 0),
    };
  }, [datos]);

  const filasTabla = useMemo(() => {
    const filas = datos?.filas || [];
    if (filtroTabla === 'sobre_tope') return filas.filter((f) => f.dias_exceden > 0);
    if (filtroTabla === 'dentro') return filas.filter((f) => f.dias_exceden === 0);
    if (filtroTabla === 'por_validar') return filas.filter((f) => Number(f.por_validar || 0) > 0);
    return filas;
  }, [datos, filtroTabla]);

  const ETIQUETA_FILTRO = { sobre_tope: 'Sobre el tope', dentro: 'Dentro del tope', por_validar: 'Con monto por validar' };

  const irAObservaciones = () => document.getElementById('seccion-observaciones')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const columnasObs = useMemo(
    () => [
      { Header: 'Observada', accessor: (r) => fechaHora(r.fecha_observacion) || 'Antes del historial' },
      { Header: 'Respondida', accessor: (r) => fechaHora(r.fecha_respuesta) || 'Pendiente' },
      { Header: 'Formato', accessor: 'numero_documento' },
      { Header: 'Comisionado', accessor: 'comisionado' },
      { Header: 'Comprobante', accessor: (r) => `${r.antes?.tipo_comprobante || ''} ${r.antes?.numero_comprobante || ''}`.trim() },
      { Header: 'Viático', accessor: (r) => r.antes?.tipo_viatico || '' },
      {
        Header: 'Observación',
        accessor: 'motivo',
        Cell: ({ row }) => (
          <MDBox>
            <Chip size="small" variant="outlined" color={row.original.tipo === 'RECHAZO' ? 'error' : 'warning'} label={ETIQUETA_TIPO[row.original.tipo]} />
            <MDTypography variant="caption" display="block">{textoBreve(row.original.motivo)}</MDTypography>
          </MDBox>
        ),
      },
      {
        Header: 'Qué cambió al responder',
        accessor: (r) => (r.cambios || []).join(' · '),
        Cell: ({ row }) => {
          const o = row.original;
          if (o.estado === 'PENDIENTE') return <Chip size="small" color="warning" label="Sin responder" />;
          if (!o.cambios.length) return <Chip size="small" color="error" variant="outlined" label="Sin cambios en el comprobante" />;
          return <MDTypography variant="caption">{o.cambios.join(' · ')}</MDTypography>;
        },
      },
      {
        Header: 'Estado',
        accessor: 'estado',
        Cell: ({ row }) =>
          row.original.estado === 'PENDIENTE' ? (
            <Chip size="small" color="warning" label="Pendiente" />
          ) : (
            <Chip size="small" color="success" label="Respondida" />
          ),
      },
      { Header: 'Respondió', accessor: (r) => r.respondido_por || (r.fecha_respuesta ? 'Control de viáticos' : '') },
      {
        Header: 'Ver',
        accessor: 'id',
        disableSortBy: true,
        Cell: ({ row }) => (
          <Tooltip title="Ver antes y después">
            <IconButton size="small" color="info" onClick={() => setDetalleObs(row.original)}>
              <Icon>visibility</Icon>
            </IconButton>
          </Tooltip>
        ),
      },
    ],
    []
  );

  const comprobantesPorFormato = useMemo(() => {
    const mapa = {};
    (datos?.detalle || []).forEach((c) => {
      (mapa[c.formato_id] = mapa[c.formato_id] || []).push(c);
    });
    return mapa;
  }, [datos]);

  const columnas = useMemo(
    () => [
      { Header: 'Formato', accessor: 'numero_documento' },
      { Header: 'Comisionado', accessor: 'comisionado' },
      { Header: 'Lugar', accessor: 'lugar' },
      { Header: 'Comisión', accessor: (r) => `${fechaDMY(r.fecha_salida)} al ${fechaDMY(r.fecha_retorno)}` },
      { Header: 'Creado', accessor: (r) => fechaDMY(r.fecha_creacion) },
      { Header: 'Total', accessor: (r) => soles(r.total) },
      { Header: 'Validado', accessor: (r) => soles(r.validado) },
      { Header: 'Por validar', accessor: (r) => soles(r.por_validar) },
      { Header: 'DJ', accessor: (r) => soles(r.dj) },
      {
        Header: 'Control',
        accessor: (r) => (r.dias_exceden > 0 ? `${r.dias_exceden} día(s) sobre el tope` : 'Dentro del tope'),
        Cell: ({ row }) =>
          row.original.dias_exceden > 0 ? (
            <Chip size="small" color="error" label={`${row.original.dias_exceden} día(s) sobre el tope`} />
          ) : (
            <Chip size="small" color="success" variant="outlined" label="Dentro del tope" />
          ),
      },
      {
        Header: 'Ver',
        accessor: 'formato_id',
        disableSortBy: true,
        Cell: ({ row }) => (
          <Tooltip title="Ver días y comprobantes">
            <IconButton size="small" color="info" onClick={() => setFormato(row.original)}>
              <Icon>visibility</Icon>
            </IconButton>
          </Tooltip>
        ),
      },
    ],
    []
  );

  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <MDBox py={3}>
        <Card>
          <MDBox mx={2} mt={-3} py={3} px={2} variant="gradient" bgColor="info" borderRadius="lg" coloredShadow="info">
            <MDTypography variant="h6" color="white" fontWeight="medium" sx={{ textTransform: 'uppercase' }}>
              Control de viáticos
            </MDTypography>
            <MDTypography variant="button" color="white" opacity={0.8}>
              Un formato por fila, según su fecha de creación. Con el ojo se ve el detalle: la suma de cada día frente al tope
              de S/ {soles(tope)} y los comprobantes de ese día.
            </MDTypography>
          </MDBox>

          <MDBox px={3} pt={3} pb={2}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={6} md={2.5}>
                <TextField fullWidth size="small" type="date" label="Creado desde" value={desde} onChange={(e) => setDesde(e.target.value)} InputLabelProps={{ shrink: true }} />
              </Grid>
              <Grid item xs={6} md={2.5}>
                <TextField fullWidth size="small" type="date" label="Creado hasta" value={hasta} onChange={(e) => setHasta(e.target.value)} InputLabelProps={{ shrink: true }} />
              </Grid>
              {esAdmin && (
                <Grid item xs={12} md={3.5}>
                  <SelectBuscador
                    label="Ámbito"
                    placeholder="Todos los ámbitos"
                    value={ambitoId}
                    onChange={setAmbitoId}
                    options={ambitos.map((a) => ({ value: a.id, label: a.nombre_corto }))}
                    size="small"
                    fullWidth
                  />
                </Grid>
              )}
              <Grid item xs={12} md="auto">
                <AppButton variante="primario" onClick={buscar} disabled={cargando}>
                  {cargando ? 'Buscando…' : 'Buscar'}
                </AppButton>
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
                {datos.total_formatos} formato(s) · Total S/ {soles(datos.total_monto)} · {datos.formatos_que_exceden} formato(s) con algún día sobre el tope · Período {fechaDMY(datos.desde)} al {fechaDMY(datos.hasta)}
              </MDTypography>
            </MDBox>
          )}

          {datos && (
            <MDBox px={3} pb={2}>
              <MDBox display="grid" gridTemplateColumns={{ xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }} gap={2}>
                {[
                  { id: 'todos', etiqueta: 'Formatos', valor: indicadores.formatos, detalle: `S/ ${soles(indicadores.monto)} en viáticos`, color: '#344767' },
                  { id: 'sobre_tope', etiqueta: 'Sobre el tope', valor: indicadores.sobreTope, detalle: `Tope S/ ${soles(tope)} por día`, color: '#ea0606' },
                  { id: 'dentro', etiqueta: 'Dentro del tope', valor: indicadores.dentro, detalle: 'Ningún día supera el tope', color: '#4caf50' },
                  { id: 'por_validar', etiqueta: 'Por validar', valor: `S/ ${soles(indicadores.porValidar)}`, detalle: 'Sin DJ ni otros documentos', color: '#fb8c00' },
                  { id: 'obs', etiqueta: 'Observaciones pendientes', valor: observaciones?.pendientes ?? 0, detalle: 'Ir a la sección de respuestas', color: '#1a73e8', accion: irAObservaciones },
                ].map((t) => {
                  const activo = filtroTabla === t.id;
                  return (
                    <MDBox
                      key={t.id}
                      onClick={() => (t.accion ? t.accion() : setFiltroTabla(t.id))}
                      p={2}
                      sx={{
                        cursor: 'pointer',
                        borderRadius: '8px',
                        backgroundColor: activo ? `${t.color}11` : '#fff',
                        border: activo ? `2px solid ${t.color}` : '1px solid #e8eaed',
                        borderLeft: `4px solid ${t.color}`,
                        transition: 'box-shadow .15s',
                        '&:hover': { boxShadow: 3 },
                      }}
                    >
                      <MDTypography variant="caption" color="secondary" fontWeight="bold" display="block">{t.etiqueta}</MDTypography>
                      <MDTypography variant="h5" fontWeight="bold" sx={{ color: t.color }}>{t.valor}</MDTypography>
                      <MDTypography variant="caption" color="text" display="block">{t.detalle}</MDTypography>
                    </MDBox>
                  );
                })}
              </MDBox>

              <MDBox display="flex" alignItems="center" gap={1} flexWrap="wrap" mt={2}>
                <MDTypography variant="button" color="text">
                  Mostrando {filasTabla.length} de {datos.filas?.length || 0} formato(s)
                </MDTypography>
                {filtroTabla !== 'todos' && (
                  <Chip size="small" color="info" label={`Filtro: ${ETIQUETA_FILTRO[filtroTabla]}`} onDelete={() => setFiltroTabla('todos')} />
                )}
              </MDBox>
            </MDBox>
          )}

          {datos && (
            <MDBox pt={1} px={2} pb={2}>
              <DataTable
                table={{ columns: columnas, rows: filasTabla }}
                entriesPerPage={{ defaultValue: 10, entries: [10, 25, 50] }}
                canSearch
                showTotalEntries
                isSorted
                noEndBorder
              />
            </MDBox>
          )}
        </Card>
      </MDBox>

      {observaciones && (
        <Card id="seccion-observaciones" sx={{ mt: 3 }}>
          <MDBox p={3} pb={1}>
            <MDTypography variant="h5">Respuestas a observaciones</MDTypography>
            <MDTypography variant="button" color="text">
              Lo que el control pidió corregir y la respuesta del usuario. “Qué cambió” compara el comprobante al momento de la
              observación con el actual; si dice “Sin cambios”, la observación se respondió sin corregir el comprobante.
            </MDTypography>
          </MDBox>
          <MDBox px={3} pb={2}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={3}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Mostrar"
                  value={filtroObs}
                  onChange={(e) => {
                    setFiltroObs(e.target.value);
                    cargarObservaciones(e.target.value);
                  }}
                >
                  <MenuItem value="todas">Todas</MenuItem>
                  <MenuItem value="respondidas">Respondidas</MenuItem>
                  <MenuItem value="pendientes">Pendientes</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} md="auto">
                <MDTypography variant="button" color="text">
                  {observaciones.respondidas} respondida(s) · {observaciones.pendientes} pendiente(s)
                </MDTypography>
              </Grid>
            </Grid>
          </MDBox>
          <MDBox pt={1} px={2} pb={2}>
            <DataTable
              table={{ columns: columnasObs, rows: observaciones.filas || [] }}
              entriesPerPage={{ defaultValue: 10, entries: [10, 25, 50] }}
              canSearch
              showTotalEntries
              isSorted
              noEndBorder
            />
          </MDBox>
        </Card>
      )}

      {detalleObs && <DetalleObservacion obs={detalleObs} onCerrar={() => setDetalleObs(null)} />}

      {formato && (
        <DetalleFormato
          formato={formato}
          comprobantes={comprobantesPorFormato[formato.formato_id] || []}
          tope={tope}
          onCerrar={() => setFormato(null)}
          onDefinir={abrirReparto}
          onSolicitar={solicitar}
        />
      )}

      {editandoReparto && (
        <Dialog open onClose={() => setEditandoReparto(null)} maxWidth="sm" fullWidth fullScreen={pantallaPequena}>
          <DialogTitle>
            Día de cada noche · {editandoReparto.comprobante.tipo_comprobante} {editandoReparto.comprobante.numero_comprobante}
            <MDTypography variant="button" color="text" display="block">
              Monto total S/ {soles(editandoReparto.comprobante.monto_total)}. Ajuste los días y montos; la suma debe ser el total.
            </MDTypography>
          </DialogTitle>
          <DialogContent dividers>
            <RepartoViatico
              monto={Number(editandoReparto.comprobante.monto_total) || 0}
              valor={editandoReparto.valor}
              onChange={(valor) => setEditandoReparto((prev) => ({ ...prev, valor }))}
              desde={editandoReparto.desde || ''}
              hasta={editandoReparto.hasta || ''}
              onFechas={({ desde, hasta }) => setEditandoReparto((prev) => ({ ...prev, desde, hasta }))}
              titulo="Reparto por día"
            />
          </DialogContent>
          <DialogActions>
            <AppButton variante="fantasma" onClick={() => setEditandoReparto(null)}>Cancelar</AppButton>
            <AppButton variante="primario" onClick={guardarReparto}>Guardar</AppButton>
          </DialogActions>
        </Dialog>
      )}
      <Footer />
    </DashboardLayout>
  );
}

// Antes y después de una observación, campo por campo
function DetalleObservacion({ obs, onCerrar }) {
  const campos = [
    ['Número', (f) => f.numero_comprobante || '—'],
    ['Fecha del comprobante', (f) => (f.fecha_comprobante ? fechaDMY(f.fecha_comprobante) : '—')],
    ['Tipo de comprobante', (f) => f.tipo_comprobante || '—'],
    ['Viático', (f) => f.tipo_viatico || '—'],
    ['Monto', (f) => `S/ ${soles(f.monto)}`],
    ['Fecha de consumo', (f) => (f.consumo_distinto ? fechaDMY(f.fecha_consumo) : 'Igual al comprobante')],
    ['Día de cada noche', (f) => (f.dias && f.dias.length ? f.dias.map((d) => `${fechaDMY(d.dia)}: S/ ${soles(d.monto)}`).join(' · ') : 'Sin reparto')],
    ['Estado del comprobante', (f) => f.estado_rendicion || '—'],
  ];
  const respondida = obs.estado === 'RESPONDIDA';
  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <Dialog open onClose={onCerrar} maxWidth="sm" fullWidth fullScreen={pantallaPequena}>
      <DialogTitle>
        {obs.numero_documento} · {obs.comisionado}
        <MDTypography variant="button" color="text" display="block">
          {ETIQUETA_TIPO[obs.tipo]}: {obs.motivo}
        </MDTypography>
        <MDTypography variant="caption" color="text" display="block">
          Observada por {obs.observado_por || 'sistema'} {obs.fecha_observacion ? `el ${fechaHora(obs.fecha_observacion)}` : '(antes del historial)'}
          {respondida && ` · Respondida por ${obs.respondido_por || 'Control de viáticos'} el ${fechaHora(obs.fecha_respuesta)}`}
        </MDTypography>
      </DialogTitle>
      <DialogContent dividers>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Campo</TableCell>
              <TableCell>Cuando se observó</TableCell>
              <TableCell>{respondida ? 'Después de responder' : 'Ahora (sin responder)'}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {campos.map(([etiqueta, valor]) => {
              const antes = valor(obs.antes || {});
              const despues = respondida ? valor(obs.despues || {}) : antes;
              const cambio = antes !== despues;
              return (
                <TableRow key={etiqueta}>
                  <TableCell>{etiqueta}</TableCell>
                  <TableCell>{antes}</TableCell>
                  <TableCell sx={{ fontWeight: cambio ? 700 : 400, color: cambio ? 'success.main' : 'inherit' }}>{despues}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </DialogContent>
      <DialogActions>
        <AppButton variante="fantasma" onClick={onCerrar}>Cerrar</AppButton>
      </DialogActions>
    </Dialog>
  );
}

export default ControlViaticos;
