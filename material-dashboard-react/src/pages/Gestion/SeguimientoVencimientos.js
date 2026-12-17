import React, { useState, useEffect, useMemo } from 'react';
import { Autocomplete, Card, Checkbox, CircularProgress, InputAdornment, TextField, Dialog, DialogTitle, DialogContent, DialogActions, IconButton, Tooltip } from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import MDBox from 'components/MDBox';
import MDBadge from 'components/MDBadge';
import MDTypography from 'components/MDTypography';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import DataTable from 'examples/Tables/DataTable';
import api from 'services/api';
import {
  calcularVencimientoRendicion,
  diasHabilesRespectoHoy,
} from 'utils/vencimientoRendicion';

// Formatos cuya comisión ya terminó y que todavía deben rendirse
const ESTADOS_PENDIENTES_RENDICION = ['EMITIDO', 'ENVIADO', 'PAGADO', 'RINDIENDO'];

// Colores de las etiquetas de CCP, asignados en orden a cada CCP distinto
const COLORES_CCP = ['info', 'success', 'warning', 'secondary', 'primary', 'error', 'dark'];

// Mismo tamaño de texto que las demás columnas de la tabla
const estiloBadge = { '& .MuiBadge-badge': { fontSize: '0.8rem' } };

const formatearFecha = (fecha) => fecha.toLocaleDateString('es-PE');

const fechaIsoHoy = () => {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
};

const colorEstado = (estado) => {
  const colores = {
    EMITIDO: 'info',
    ENVIADO: 'warning',
    PAGADO: 'primary',
    RINDIENDO: 'secondary',
  };
  return colores[estado] || 'light';
};

const situacionDe = (dias) => {
  if (dias < 0) {
    const n = Math.abs(dias);
    return { texto: `Vencido hace ${n} día${n === 1 ? '' : 's'} hábil${n === 1 ? '' : 'es'}`, color: 'error' };
  }
  if (dias === 0) return { texto: 'Vence hoy', color: 'error' };
  if (dias <= 3) return { texto: `Vence en ${dias} día${dias === 1 ? '' : 's'} hábil${dias === 1 ? '' : 'es'}`, color: 'warning' };
  return { texto: `En plazo: ${dias} días hábiles`, color: 'success' };
};

function SeguimientoVencimientos() {
  const [formatos, setFormatos] = useState([]);
  const [feriadosSet, setFeriadosSet] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtroCcp, setFiltroCcp] = useState([]);
  const [filtroSituacion, setFiltroSituacion] = useState('');
  const [detallesVisible, setDetallesVisible] = useState(false);
  const [formatoSeleccionado, setFormatoSeleccionado] = useState(null);
  const [detallesFormato, setDetallesFormato] = useState([]);

  useEffect(() => {
    const cargar = async () => {
      setLoading(true);
      try {
        const [formatosRes, feriadosRes] = await Promise.all([
          api.obtenerFormatosEmisiones({}),
          api.request('/feriados'),
        ]);
        setFormatos(formatosRes.formatos || []);
        setFeriadosSet(new Set((feriadosRes.feriados || []).map((f) => f.fecha)));
      } catch (err) {
        setError(`Error al cargar formatos: ${err.message}`);
      } finally {
        setLoading(false);
      }
    };
    cargar();
  }, []);

  const filas = useMemo(() => {
    const hoyIso = fechaIsoHoy();
    return formatos
      .filter((f) => ESTADOS_PENDIENTES_RENDICION.includes(f.estado_emision))
      .filter((f) => f.fecha_retorno && String(f.fecha_retorno).slice(0, 10) <= hoyIso)
      .map((f) => {
        const vencimiento = calcularVencimientoRendicion(f.fecha_retorno, feriadosSet);
        const dias = diasHabilesRespectoHoy(vencimiento, feriadosSet);
        return { ...f, vencimiento, dias };
      })
      .sort((a, b) => a.dias - b.dias);
  }, [formatos, feriadosSet]);

  const ccpsDisponibles = useMemo(
    () => [...new Set(filas.map((f) => f.certificacion_nota).filter(Boolean))].sort(),
    [filas]
  );

  const colorCcp = (nota) => {
    const indice = ccpsDisponibles.indexOf(nota);
    return indice < 0 ? 'light' : COLORES_CCP[indice % COLORES_CCP.length];
  };

  const filasVisibles = useMemo(() => {
    const condicionSituacion = {
      vencidos: (f) => f.dias < 0,
      pronto: (f) => f.dias >= 0 && f.dias <= 3,
      plazo: (f) => f.dias > 3,
    };
    return filas.filter(
      (f) =>
        (filtroCcp.length === 0 || filtroCcp.includes(f.certificacion_nota)) &&
        (!filtroSituacion || condicionSituacion[filtroSituacion](f))
    );
  }, [filas, filtroCcp, filtroSituacion]);

  const resumen = useMemo(() => ({
    vencidos: filas.filter((f) => f.dias < 0).length,
    venceHoyOPronto: filas.filter((f) => f.dias >= 0 && f.dias <= 3).length,
    enPlazo: filas.filter((f) => f.dias > 3).length,
  }), [filas]);

  const verDetalles = async (formato) => {
    try {
      const detalles = await api.obtenerFormatoEmisionPorId(formato.id);
      setFormatoSeleccionado(formato);
      setDetallesFormato(detalles.detalles || []);
      setDetallesVisible(true);
    } catch (err) {
      console.error('Error al cargar detalles:', err);
    }
  };

  /* eslint-disable react/prop-types, react/display-name */
  const columnas = [
    { Header: 'N° Formato', accessor: 'numero_documento', width: '11%', align: 'center' },
    { Header: 'Solicitado por', accessor: 'usuario_nombre', width: '13%', align: 'center' },
    { Header: 'Comisión', accessor: 'comision_lugar', width: '10%', align: 'center' },
    {
      Header: 'CCP',
      accessor: 'certificacion_nota',
      width: '15%',
      align: 'center',
      Cell: ({ value }) =>
        value ? (
          <MDBadge badgeContent={value} color={colorCcp(value)} variant="gradient" size="sm" sx={estiloBadge} max={Number.MAX_SAFE_INTEGER} />
        ) : (
          '-'
        ),
    },
    {
      Header: 'Monto Total',
      accessor: 'monto_total',
      width: '9%',
      align: 'center',
      Cell: ({ value }) => (value != null ? parseFloat(value).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'),
    },
    {
      Header: 'Estado',
      accessor: 'estado_emision',
      width: '9%',
      align: 'center',
      Cell: ({ value }) => (
        <MDBadge badgeContent={value} color={colorEstado(value)} variant="gradient" size="sm" sx={estiloBadge} />
      ),
    },
    {
      Header: 'Fecha retorno',
      accessor: 'fecha_retorno',
      width: '9%',
      align: 'center',
      Cell: ({ value }) => (value ? formatearFecha(new Date(String(value).slice(0, 10) + 'T00:00:00')) : '-'),
    },
    {
      Header: 'Vence rendición',
      accessor: 'vencimiento',
      width: '10%',
      align: 'center',
      Cell: ({ value }) => (value ? formatearFecha(value) : '-'),
    },
    {
      Header: 'Situación',
      accessor: 'dias',
      width: '11%',
      align: 'center',
      Cell: ({ value }) => {
        const { texto, color } = situacionDe(value);
        return <MDBadge badgeContent={texto} color={color} variant="gradient" size="sm" sx={estiloBadge} />;
      },
    },
    {
      Header: 'Acciones',
      id: 'acciones',
      width: '8%',
      align: 'center',
      Cell: ({ row }) => (
        <Tooltip title="Ver detalles">
          <IconButton
            size="small"
            onClick={() => verDetalles(row.original)}
            sx={{ color: '#1A73E8' }}
          >
            <InfoOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ),
    },
  ];
  /* eslint-enable react/prop-types, react/display-name */

  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <MDBox pt={6} pb={3}>
        <Card>
          <MDBox mx={2} mt={-3} py={3} px={2} variant="gradient" bgColor="info" borderRadius="lg" coloredShadow="info">
            <MDTypography variant="h6" color="white" sx={{ textTransform: 'uppercase' }}>
              Seguimiento de vencimientos de rendición
            </MDTypography>
            <MDTypography variant="button" color="white" opacity={0.8}>
              Formatos emitidos cuya comisión ya terminó y aún no están rendidos. Ordenados por días hábiles, del vencido más antiguo al que vence después.
            </MDTypography>
          </MDBox>

          <MDBox pt={3} px={3} display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={2}>
            <MDBox display="flex" gap={2} flexWrap="wrap">
              <MDBadge badgeContent={`Vencidos: ${resumen.vencidos}`} color="error" variant="gradient" size="sm" sx={{ ...estiloBadge, cursor: 'pointer', opacity: filtroSituacion && filtroSituacion !== 'vencidos' ? 0.45 : 1 }} onClick={() => setFiltroSituacion(filtroSituacion === 'vencidos' ? '' : 'vencidos')} />
              <MDBadge badgeContent={`Vencen pronto: ${resumen.venceHoyOPronto}`} color="warning" variant="gradient" size="sm" sx={{ ...estiloBadge, cursor: 'pointer', opacity: filtroSituacion && filtroSituacion !== 'pronto' ? 0.45 : 1 }} onClick={() => setFiltroSituacion(filtroSituacion === 'pronto' ? '' : 'pronto')} />
              <MDBadge badgeContent={`En plazo: ${resumen.enPlazo}`} color="success" variant="gradient" size="sm" sx={{ ...estiloBadge, cursor: 'pointer', opacity: filtroSituacion && filtroSituacion !== 'plazo' ? 0.45 : 1 }} onClick={() => setFiltroSituacion(filtroSituacion === 'plazo' ? '' : 'plazo')} />
            </MDBox>

            <MDBox display="flex" alignItems="center" gap={2} flexWrap="wrap">
              {filtroCcp.length > 0 && (
                <MDTypography variant="button" color="text">
                  {filasVisibles.length} formato{filasVisibles.length === 1 ? '' : 's'} en {filtroCcp.length === 1 ? 'este CCP' : `${filtroCcp.length} CCP`}
                </MDTypography>
              )}
              <Autocomplete
                multiple
                disableCloseOnSelect
                limitTags={2}
                size="small"
                options={ccpsDisponibles}
                value={filtroCcp}
                onChange={(event, nuevos) => setFiltroCcp(nuevos)}
                sx={{
                  minWidth: 300,
                  '& .MuiInputBase-root, & .MuiInputBase-input, & .MuiInputLabel-root': { fontSize: '0.875rem' },
                  '& .MuiChip-label': { fontSize: '0.75rem' },
                }}
                renderOption={(props, option, { selected }) => (
                  <li {...props} key={option} style={{ fontSize: '0.875rem' }}>
                    <Checkbox checked={selected} size="small" sx={{ mr: 1, p: 0.5 }} />
                    {option}
                  </li>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Filtrar por CCP"
                    placeholder={filtroCcp.length === 0 ? 'Todos los CCP' : ''}
                    InputProps={{
                      ...params.InputProps,
                      startAdornment: (
                        <>
                          <InputAdornment position="start">
                            <FilterListIcon sx={{ color: '#1A73E8' }} />
                          </InputAdornment>
                          {params.InputProps.startAdornment}
                        </>
                      ),
                    }}
                    sx={{
                      backgroundColor: '#fff',
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                        '& fieldset': { borderColor: '#1A73E8', borderWidth: '2px' },
                        '&:hover fieldset': { borderColor: '#1557b0' },
                        '&.Mui-focused fieldset': { borderColor: '#1557b0' },
                      },
                      '& .MuiInputLabel-root': { color: '#1A73E8', fontWeight: 600 },
                      '& .MuiInputLabel-root.Mui-focused': { color: '#1557b0' },
                    }}
                  />
                )}
              />
            </MDBox>
          </MDBox>

          <MDBox pt={2} pb={3} px={3}>
            {loading ? (
              <MDBox display="flex" justifyContent="center" py={4}>
                <CircularProgress />
              </MDBox>
            ) : error ? (
              <MDTypography variant="body2" color="error">{error}</MDTypography>
            ) : filas.length === 0 ? (
              <MDTypography variant="body2" color="text">No hay formatos pendientes de rendición con comisión terminada.</MDTypography>
            ) : (
              <MDBox
                sx={{
                  '& th, & th *': { color: '#000 !important', fontSize: '0.875rem !important' },
                  '& .MuiInputBase-input': { fontSize: '0.875rem !important' },
                  '& .MuiTypography-caption': { fontSize: '0.875rem !important' },
                }}
              >
                <DataTable
                  table={{ columns: columnas, rows: filasVisibles }}
                  canSearch
                  isSorted={true}
                  entriesPerPage={{ defaultValue: 10, entries: [5, 10, 15, 20] }}
                  showTotalEntries
                  noEndBorder
                  vistaMovil
                />
              </MDBox>
            )}
          </MDBox>
        </Card>
      </MDBox>

      <Dialog
        open={detallesVisible}
        onClose={(e, motivo) => motivo !== 'backdropClick' && setDetallesVisible(false)}
        maxWidth="sm"
        fullWidth
        fullScreen={pantallaPequena}
      >
        <DialogTitle>Detalles de la Comisión</DialogTitle>
        <DialogContent sx={{ maxHeight: '70vh', overflowY: 'auto' }}>
          {formatoSeleccionado && (
            <MDBox sx={{ mt: 2 }}>
              <MDTypography variant="caption" fontWeight="bold" color="info" sx={{ textTransform: 'uppercase' }}>
                01 · Información del documento
              </MDTypography>
              <MDBox sx={{ mt: 1, mb: 2, p: 2, border: '1px solid #e8eaed', borderRadius: '8px', backgroundColor: '#fafbfc' }}>
                <MDBox mb={1}>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">N° de documento</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.numero_documento || '-'}</MDTypography>
                </MDBox>
                <MDBox mb={1}>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Estado del formato</MDTypography>
                  <MDBox sx={{ mt: 0.5 }}>
                    <MDBadge badgeContent={formatoSeleccionado.estado_emision} color={colorEstado(formatoSeleccionado.estado_emision)} variant="gradient" size="sm" sx={estiloBadge} />
                  </MDBox>
                </MDBox>
                <MDBox mb={1}>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Tipo de emisión</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.tipo_emision || '-'}</MDTypography>
                </MDBox>
                <MDBox mb={1}>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">SIAF</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.numero_siaf || '-'}</MDTypography>
                </MDBox>
                <MDBox>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">CUT</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.numero_cut || '-'}</MDTypography>
                </MDBox>
              </MDBox>

              <MDTypography variant="caption" fontWeight="bold" color="info" sx={{ textTransform: 'uppercase' }}>
                02 · Información del comisionado
              </MDTypography>
              <MDBox sx={{ mt: 1, mb: 2, p: 2, border: '1px solid #e8eaed', borderRadius: '8px', backgroundColor: '#fafbfc' }}>
                <MDBox>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Comisionado</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.usuario_nombre || '-'}</MDTypography>
                </MDBox>
              </MDBox>

              <MDTypography variant="caption" fontWeight="bold" color="info" sx={{ textTransform: 'uppercase' }}>
                03 · Ámbito y destinos
              </MDTypography>
              <MDBox sx={{ mt: 1, mb: 2, p: 2, border: '1px solid #e8eaed', borderRadius: '8px', backgroundColor: '#fafbfc' }}>
                <MDBox mb={1}>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Ámbito</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.ambito_nombre || '-'}</MDTypography>
                </MDBox>
                <MDBox>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Destinos</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.lugar || '-'}</MDTypography>
                </MDBox>
              </MDBox>

              <MDTypography variant="caption" fontWeight="bold" color="info" sx={{ textTransform: 'uppercase' }}>
                04 · Período de la comisión
              </MDTypography>
              <MDBox sx={{ mt: 1, mb: 2, p: 2, border: '1px solid #e8eaed', borderRadius: '8px', backgroundColor: '#fafbfc' }}>
                <MDBox mb={1}>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Fecha de salida</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.fecha_salida ? new Date(String(formatoSeleccionado.fecha_salida).slice(0, 10) + 'T00:00:00').toLocaleDateString('es-PE') : '-'}</MDTypography>
                </MDBox>
                <MDBox>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Fecha de retorno</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.fecha_retorno ? new Date(String(formatoSeleccionado.fecha_retorno).slice(0, 10) + 'T00:00:00').toLocaleDateString('es-PE') : '-'}</MDTypography>
                </MDBox>
              </MDBox>

              <MDTypography variant="caption" fontWeight="bold" color="info" sx={{ textTransform: 'uppercase' }}>
                05 · Modalidad de viaje
              </MDTypography>
              <MDBox sx={{ mt: 1, mb: 2, p: 2, border: '1px solid #e8eaed', borderRadius: '8px', backgroundColor: '#fafbfc' }}>
                <MDBox>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Modalidad</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.modalidad_viaje || '-'}</MDTypography>
                </MDBox>
              </MDBox>

              <MDTypography variant="caption" fontWeight="bold" color="info" sx={{ textTransform: 'uppercase' }}>
                06 · Información presupuestal
              </MDTypography>
              <MDBox sx={{ mt: 1, mb: 2, p: 2, border: '1px solid #e8eaed', borderRadius: '8px', backgroundColor: '#fafbfc' }}>
                <MDBox mb={1}>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">CCP (certificación)</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.certificacion_nota ? (
                    <MDBadge badgeContent={formatoSeleccionado.certificacion_nota} color={colorCcp(formatoSeleccionado.certificacion_nota)} variant="gradient" size="sm" sx={estiloBadge} max={Number.MAX_SAFE_INTEGER} />
                  ) : '-'}</MDTypography>
                </MDBox>
                <MDBox>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Monto de la comisión</MDTypography>
                  <MDTypography variant="body2">
                    {formatoSeleccionado.monto_total != null
                      ? parseFloat(formatoSeleccionado.monto_total).toLocaleString('es-PE', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : '-'}
                  </MDTypography>
                </MDBox>
              </MDBox>

              <MDTypography variant="caption" fontWeight="bold" color="info" sx={{ textTransform: 'uppercase' }}>
                07 · Control de rendición
              </MDTypography>
              <MDBox sx={{ mt: 1, mb: 2, p: 2, border: '1px solid #e8eaed', borderRadius: '8px', backgroundColor: '#fafbfc' }}>
                <MDBox mb={1}>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Estado de rendición</MDTypography>
                  <MDBox sx={{ mt: 0.5 }}>
                    {formatoSeleccionado.dias !== undefined && (
                      <MDBadge
                        badgeContent={situacionDe(formatoSeleccionado.dias).texto}
                        color={situacionDe(formatoSeleccionado.dias).color}
                        variant="gradient"
                        size="sm"
                        sx={estiloBadge}
                      />
                    )}
                  </MDBox>
                </MDBox>
                <MDBox mb={1}>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Fecha de vencimiento</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.vencimiento ? formatoSeleccionado.vencimiento.toLocaleDateString('es-PE') : '-'}</MDTypography>
                </MDBox>
                <MDBox>
                  <MDTypography variant="caption" fontWeight="bold" color="secondary">Comprobantes</MDTypography>
                  <MDTypography variant="body2">{formatoSeleccionado.comprobantes_count || 0}</MDTypography>
                </MDBox>
              </MDBox>

              <MDTypography variant="caption" fontWeight="bold" color="info" sx={{ textTransform: 'uppercase' }}>
                08 · Partidas del formato
              </MDTypography>
              <MDBox sx={{ mt: 1, mb: 2, p: 2, border: '1px solid #e8eaed', borderRadius: '8px', backgroundColor: '#fafbfc' }}>
                {detallesFormato.length > 0 ? (
                  <MDBox sx={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f5f5f5', borderBottom: '1px solid #ddd' }}>
                          <th style={{ padding: '8px', textAlign: 'left', fontWeight: 'bold' }}>Clasificador</th>
                          <th style={{ padding: '8px', textAlign: 'right', fontWeight: 'bold' }}>Monto (S/.)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detallesFormato.map((detalle, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #eee' }}>
                            <td style={{ padding: '8px', textAlign: 'left' }}>{detalle.clasificador_nombre}</td>
                            <td style={{ padding: '8px', textAlign: 'right' }}>
                              {parseFloat(detalle.monto).toLocaleString('es-PE', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                          </tr>
                        ))}
                        <tr style={{ backgroundColor: '#f9f9f9', fontWeight: 'bold', borderTop: '2px solid #ddd' }}>
                          <td style={{ padding: '8px', textAlign: 'left' }}>Total</td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>
                            {parseFloat(detallesFormato.reduce((sum, d) => sum + parseFloat(d.monto || 0), 0)).toLocaleString('es-PE', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </MDBox>
                ) : (
                  <MDTypography variant="body2" color="text">
                    No hay partidas
                  </MDTypography>
                )}
              </MDBox>
            </MDBox>
          )}
        </DialogContent>
        <DialogActions>
          <AppButton variante="fantasma" onClick={() => setDetallesVisible(false)}>
            Cerrar
          </AppButton>
        </DialogActions>
      </Dialog>

      <Footer />
    </DashboardLayout>
  );
}

export default SeguimientoVencimientos;
