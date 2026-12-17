// Panel de inicio por rol. Muestra lo que cada perfil debe atender, con accesos directos
// a las pantallas que ese rol tiene en el menú. Los números respetan el ámbito de trabajo.
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Card, CircularProgress, Chip, Grid, Icon } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import MDBox from 'components/MDBox';
import MDButton from 'components/MDButton';
import MDTypography from 'components/MDTypography';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import api from 'services/api';
import { useAuth } from 'context/AuthContext';
import { calcularVencimientoRendicion, diasHabilesRespectoHoy } from 'utils/vencimientoRendicion';

const ESTADOS_PENDIENTES_RENDICION = ['EMITIDO', 'ENVIADO', 'PAGADO', 'RINDIENDO'];
const ESTADOS_SIN_SIAF = ['EMITIDO', 'ENVIADO'];
const ROLES = { admin: 'Administrador', jefe: 'Jefe', administrativo: 'Administrativo', usuario: 'Usuario' };

const RUTA_EMISION = '/gestion/emision-formatos';
const RUTA_VENCIMIENTOS = '/seguimiento/vencimientos';
const RUTA_VALIDAR = '/gestion/validar-comprobante';
const RUTA_CONTROL = '/reportes/control-viaticos';
const soles = (n) => Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Accesos directos por rol (solo pantallas que ese rol tiene en el menú)
const TODOS_LOS_ACCESOS = {
  comisiones: { titulo: 'Comisiones', icono: 'assignment', ruta: '/gestion/comisiones' },
  certificaciones: { titulo: 'Certificaciones de crédito', icono: 'verified_user', ruta: '/gestion/certificaciones-credito' },
  emision: { titulo: 'Emisión de formatos', icono: 'description', ruta: RUTA_EMISION },
  validar: { titulo: 'Validar comprobantes', icono: 'fact_check', ruta: RUTA_VALIDAR },
  aprobaciones: { titulo: 'Aprobaciones', icono: 'how_to_reg', ruta: '/aprobaciones' },
  vencimientos: { titulo: 'Vencimientos de rendición', icono: 'schedule', ruta: RUTA_VENCIMIENTOS },
  presupuestosAsignados: { titulo: 'Presupuestos asignados', icono: 'assessment', ruta: '/reportes/presupuestos' },
  presupuestosPendientes: { titulo: 'Presupuestos pendientes', icono: 'pending_actions', ruta: '/reportes/presupuestos-pendientes' },
  control: { titulo: 'Control de viáticos', icono: 'rule', ruta: RUTA_CONTROL },
  transparencia: { titulo: 'Transparencia viáticos', icono: 'account_balance', ruta: '/reportes/transparencia-viaticos' },
  emisionesViaticos: { titulo: 'Emisiones de viáticos', icono: 'receipt_long', ruta: '/reportes/emisiones-viaticos' },
  certificacionesAdmin: { titulo: 'Certificaciones (admin)', icono: 'verified', ruta: '/gestion/certificaciones-formatos' },
  tiposComprobante: { titulo: 'Tipos de comprobante', icono: 'receipt', ruta: '/gestion/tipo-comprobante' },
  proveedores: { titulo: 'Proveedores', icono: 'local_shipping', ruta: '/gestion/proveedores' },
  feriados: { titulo: 'Feriados', icono: 'event_busy', ruta: '/gestion/feriados' },
  usuarios: { titulo: 'Usuarios', icono: 'group', ruta: '/gestion/usuarios' },
  ambitos: { titulo: 'Ámbitos', icono: 'location_on', ruta: '/gestion/ambitos' },
  metas: { titulo: 'Metas', icono: 'flag', ruta: '/gestion/metas' },
  clasificadores: { titulo: 'Clasificadores', icono: 'category', ruta: '/gestion/clasificadores' },
  papeletas: { titulo: 'Papeletas de salida', icono: 'directions_car', ruta: '/vehiculos/papeletas' },
  combustibles: { titulo: 'Combustibles', icono: 'local_gas_station', ruta: '/vehiculos/combustibles' },
  calendario: { titulo: 'Calendario', icono: 'event', ruta: '/calendario' },
};

const ACCESOS_POR_ROL = {
  admin: ['comisiones', 'certificaciones', 'emision', 'validar', 'control', 'vencimientos', 'presupuestosAsignados', 'presupuestosPendientes', 'transparencia', 'emisionesViaticos', 'usuarios', 'ambitos', 'metas', 'clasificadores', 'feriados', 'papeletas', 'combustibles'],
  jefe: ['comisiones', 'certificaciones', 'emision', 'validar', 'aprobaciones', 'vencimientos', 'presupuestosAsignados', 'presupuestosPendientes', 'transparencia', 'emisionesViaticos', 'papeletas', 'combustibles'],
  administrativo: ['comisiones', 'certificaciones', 'emision', 'validar', 'control', 'certificacionesAdmin', 'tiposComprobante', 'proveedores', 'feriados', 'vencimientos', 'presupuestosAsignados', 'presupuestosPendientes', 'transparencia', 'emisionesViaticos', 'papeletas', 'combustibles'],
  usuario: ['comisiones', 'emision', 'validar', 'papeletas', 'calendario'],
};

const FILA_SX = { cursor: 'pointer', borderRadius: 1, '&:hover': { backgroundColor: 'grey.100' } };

const fechaIso = (fecha) => fecha.toLocaleDateString('en-CA');
const fechaDMY = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '');

function TarjetaCifra({ titulo, valor, detalle, icono, color, onClick }) {
  return (
    <Card
      onClick={onClick}
      sx={{
        p: { xs: 1.5, md: 2.5 },
        height: '100%',
        cursor: onClick ? 'pointer' : 'default',
        borderLeft: `4px solid`,
        borderLeftColor: `${color}.main`,
        transition: 'transform .15s, box-shadow .15s',
        '&:hover': onClick ? { transform: 'translateY(-2px)', boxShadow: 6 } : {},
      }}
    >
      <MDBox display="flex" justifyContent="space-between" alignItems="flex-start">
        <MDBox>
          <MDTypography variant="button" color="text" fontWeight="medium">{titulo}</MDTypography>
          <MDTypography variant="h3" fontWeight="bold" color={color} sx={{ fontSize: { xs: '1.5rem', md: '1.875rem' } }}>{valor}</MDTypography>
          <MDTypography variant="caption" color="text">{detalle}</MDTypography>
        </MDBox>
        <Icon sx={{ fontSize: { xs: 26, md: 36 }, color: `${color}.main`, opacity: 0.6 }}>{icono}</Icon>
      </MDBox>
    </Card>
  );
}

function FilaPendiente({ formato, etiqueta, color, onClick }) {
  return (
    <MDBox
      onClick={onClick}
      display="flex"
      flexDirection={{ xs: 'column', sm: 'row' }}
      justifyContent="space-between"
      alignItems={{ xs: 'flex-start', sm: 'center' }}
      gap={1}
      py={1}
      px={1.5}
      sx={FILA_SX}
    >
      <MDBox sx={{ flex: 1, minWidth: 0 }}>
        <MDTypography variant="button" fontWeight="medium">{formato.numero_documento || `Formato ${formato.id}`}</MDTypography>
        <MDTypography variant="caption" color="text" display="block">
          {formato.usuario_nombre || '—'} · retorno {fechaDMY(formato.fecha_retorno)}
        </MDTypography>
      </MDBox>
      <Chip size="small" color={color} label={etiqueta} sx={{ maxWidth: '100%' }} />
    </MDBox>
  );
}

function DashboardRol() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const rol = usuario?.rol || 'usuario';
  const esUsuario = rol === 'usuario';
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [formatos, setFormatos] = useState([]);
  const [feriados, setFeriados] = useState(new Set());
  const [porValidar, setPorValidar] = useState(0);
  const [control, setControl] = useState(null);
  const [observadas, setObservadas] = useState([]);
  const esControl = rol === 'admin' || rol === 'administrativo';

  useEffect(() => {
    // Control de viáticos del mes (admin y administrativo). Si falla, el resto del panel sigue cargando.
    const cargarControl = async () => {
      if (!esControl) return null;
      const hoy = fechaIso(new Date());
      const desde = `${hoy.slice(0, 8)}01`;
      const [c, o] = await Promise.all([
        api.obtenerControlViaticos(new URLSearchParams({ desde, hasta: hoy }).toString()),
        api.obtenerObservacionesControl(new URLSearchParams({ desde, hasta: hoy, estado: 'pendientes' }).toString()),
      ]);
      return { ...c, pendientesObs: o.total || 0 };
    };
    const cargar = async () => {
      try {
        const [formatosRes, feriadosRes, validarRes, controlRes, observadasRes] = await Promise.all([
          api.obtenerFormatosEmisiones({}),
          api.request('/feriados'),
          esUsuario ? Promise.resolve({ total: 0 }) : api.request('/alertas/comprobantes-por-validar'),
          cargarControl().catch(() => null),
          api.obtenerRendicionesObservadas().catch(() => ({ filas: [] })),
        ]);
        setControl(controlRes);
        setObservadas(observadasRes.filas || []);
        setFormatos(Array.isArray(formatosRes) ? formatosRes : formatosRes.formatos || []);
        setFeriados(new Set((feriadosRes.feriados || []).map((f) => f.fecha)));
        setPorValidar(validarRes.total || 0);
      } catch (e) {
        setError(`No se pudieron cargar algunos datos: ${e.message}`);
      } finally {
        setCargando(false);
      }
    };
    cargar();
  }, [esUsuario, esControl]);

  const resumen = useMemo(() => {
    const hoy = fechaIso(new Date());
    const mes = hoy.slice(0, 7);
    const sinSiaf = formatos.filter((f) => !f.numero_siaf && ESTADOS_SIN_SIAF.includes(f.estado_emision));
    const vencidos = formatos
      .filter(
        (f) =>
          ESTADOS_PENDIENTES_RENDICION.includes(f.estado_emision) &&
          f.fecha_retorno &&
          String(f.fecha_retorno).slice(0, 10) <= hoy
      )
      .map((f) => ({ ...f, dias: diasHabilesRespectoHoy(calcularVencimientoRendicion(f.fecha_retorno, feriados), feriados) }))
      .filter((f) => f.dias < 0)
      .sort((a, b) => a.dias - b.dias);
    const emitidosEsteMes = formatos.filter((f) => String(f.fecha_emision || '').slice(0, 7) === mes).length;
    const borradores = formatos.filter((f) => f.estado_emision === 'BORRADOR').length;
    return { sinSiaf, vencidos, emitidosEsteMes, borradores, total: formatos.length };
  }, [formatos, feriados]);

  const accesos = (ACCESOS_POR_ROL[rol] || ACCESOS_POR_ROL.usuario).map((k) => TODOS_LOS_ACCESOS[k]);
  const ambitoActivo = (usuario?.ambitos || []).find((a) => a.id === usuario?.ambito_id);
  const nombre = (usuario?.nombre || usuario?.username || '').split(' ').slice(0, 2).join(' ');

  const tarjetas = esUsuario
    ? [
        { titulo: 'Comprobantes por corregir', valor: observadas.length, detalle: 'Observados o con día de noche pendiente', icono: 'rule', color: observadas.length ? 'warning' : 'success', ruta: RUTA_EMISION },
        { titulo: 'Mis formatos sin SIAF', valor: resumen.sinSiaf.length, detalle: 'Esperando número SIAF', icono: 'pending_actions', color: 'warning', ruta: RUTA_EMISION },
        { titulo: 'Mis rendiciones vencidas', valor: resumen.vencidos.length, detalle: 'Ya pasó el plazo de rendir', icono: 'schedule', color: 'error', ruta: RUTA_EMISION },
        { titulo: 'Mis borradores', valor: resumen.borradores, detalle: 'Formatos sin terminar', icono: 'edit_note', color: 'info', ruta: RUTA_EMISION },
        { titulo: 'Mis formatos', valor: resumen.total, detalle: `${resumen.emitidosEsteMes} emitido(s) este mes`, icono: 'description', color: 'success', ruta: RUTA_EMISION },
      ]
    : [
        { titulo: 'Formatos sin SIAF', valor: resumen.sinSiaf.length, detalle: 'Con CCP, sin número SIAF', icono: 'pending_actions', color: 'warning', ruta: RUTA_EMISION },
        { titulo: 'Rendiciones vencidas', valor: resumen.vencidos.length, detalle: 'Fuera de plazo (10 días hábiles)', icono: 'schedule', color: 'error', ruta: RUTA_VENCIMIENTOS },
        { titulo: 'Comprobantes por validar', valor: porValidar, detalle: 'Rendiciones pendientes de revisión', icono: 'fact_check', color: 'info', ruta: RUTA_VALIDAR },
        { titulo: 'Formatos este mes', valor: resumen.emitidosEsteMes, detalle: `De ${resumen.total} en total`, icono: 'description', color: 'success', ruta: RUTA_EMISION },
      ];

  const sobreTope = control ? control.filas.filter((f) => f.dias_exceden > 0) : [];
  const porValidarMes = control ? control.filas.reduce((suma, f) => suma + Number(f.por_validar || 0), 0) : 0;

  const sinNada = !cargando && resumen.sinSiaf.length === 0 && resumen.vencidos.length === 0 && observadas.length === 0;

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <MDBox py={3}>
        {error && <Alert severity="warning" sx={{ mb: 2 }}>{error}</Alert>}

        <MDBox mb={3} display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
          <MDBox>
            <MDTypography variant="h4" fontWeight="bold">
              Hola{nombre ? `, ${nombre}` : ''}
            </MDTypography>
            <MDTypography variant="button" color="text">
              {ROLES[rol] || rol}{ambitoActivo ? ` · ${ambitoActivo.nombre_largo || ambitoActivo.nombre_corto}` : ''}
            </MDTypography>
          </MDBox>
          <MDBox display="flex" gap={1} alignItems="center">
            {ambitoActivo && <Chip label={`Ámbito: ${ambitoActivo.nombre_corto}`} color="info" variant="outlined" />}
            <Chip
              label={esUsuario ? 'Solo tus formatos' : rol === 'admin' ? 'Todos los ámbitos' : 'Solo tu ámbito'}
              variant="outlined"
            />
          </MDBox>
        </MDBox>

        {cargando ? (
          <MDBox display="flex" justifyContent="center" py={8}><CircularProgress /></MDBox>
        ) : (
          <>
            <Grid container spacing={2} mb={3}>
              {tarjetas.map((t) => (
                <Grid item xs={12} sm={6} md={3} key={t.titulo}>
                  <TarjetaCifra
                    titulo={t.titulo}
                    valor={t.valor}
                    detalle={t.detalle}
                    icono={t.icono}
                    color={t.color}
                    onClick={() => navigate(t.ruta)}
                  />
                </Grid>
              ))}
            </Grid>

            {control && (
              <Card sx={{ p: 2.5, mb: 3 }}>
                <MDBox display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={2}>
                  <MDBox>
                    <MDTypography variant="h6" fontWeight="bold">Control de viáticos · este mes</MDTypography>
                    <MDTypography variant="caption" color="text">
                      Formatos creados del {fechaDMY(control.desde)} al {fechaDMY(control.hasta)}
                    </MDTypography>
                  </MDBox>
                  <MDButton variant="gradient" color="info" size="small" onClick={() => navigate(RUTA_CONTROL)}>
                    Abrir control
                  </MDButton>
                </MDBox>
                <Grid container spacing={2} mb={sobreTope.length ? 2 : 0}>
                  <Grid item xs={12} sm={6} md={3}>
                    <TarjetaCifra titulo="Formatos" valor={control.total_formatos} detalle={`S/ ${soles(control.total_monto)} en viáticos`} icono="description" color="info" onClick={() => navigate(RUTA_CONTROL)} />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <TarjetaCifra
                      titulo="Con días sobre el tope"
                      valor={control.formatos_que_exceden}
                      detalle={`Tope S/ ${soles(control.tope_diario)} por día`}
                      icono="warning"
                      color={control.formatos_que_exceden > 0 ? 'error' : 'success'}
                      onClick={() => navigate(RUTA_CONTROL)}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <TarjetaCifra titulo="Por validar" valor={`S/ ${soles(porValidarMes)}`} detalle="Sin DJ ni otros documentos" icono="fact_check" color="warning" onClick={() => navigate(RUTA_CONTROL)} />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <TarjetaCifra
                      titulo="Observaciones pendientes"
                      valor={control.pendientesObs}
                      detalle="Esperando respuesta del usuario"
                      icono="rule"
                      color={control.pendientesObs > 0 ? 'warning' : 'success'}
                      onClick={() => navigate(RUTA_CONTROL)}
                    />
                  </Grid>
                </Grid>
                {sobreTope.length > 0 && (
                  <>
                    <MDTypography variant="button" fontWeight="medium">Formatos con días sobre el tope</MDTypography>
                    {sobreTope.slice(0, 5).map((f) => (
                      <FilaPendiente
                        key={`t-${f.formato_id}`}
                        formato={{ id: f.formato_id, numero_documento: f.numero_documento, usuario_nombre: f.comisionado, fecha_retorno: f.fecha_retorno }}
                        etiqueta={`${f.dias_exceden} día(s) sobre el tope`}
                        color="error"
                        onClick={() => navigate(RUTA_CONTROL)}
                      />
                    ))}
                    {sobreTope.length > 5 && (
                      <MDTypography variant="caption" color="text" display="block" mt={1}>
                        Hay {sobreTope.length - 5} formato(s) más en el control.
                      </MDTypography>
                    )}
                  </>
                )}
              </Card>
            )}

            <Grid container spacing={3}>
              <Grid item xs={12} md={7}>
                <Card sx={{ p: 2.5, height: '100%' }}>
                  <MDTypography variant="h6" fontWeight="bold" mb={1}>Atender primero</MDTypography>
                  {sinNada && (
                    <MDTypography variant="button" color="text">No tienes pendientes urgentes.</MDTypography>
                  )}
                  {!esUsuario && !cargando && porValidar > 0 && (
                    <MDTypography variant="button" color="text" display="block" mt={sinNada ? 1 : 0}>
                      Quedan {porValidar} comprobante(s) por validar.{' '}
                      <MDTypography component="span" variant="button" color="info" fontWeight="medium" sx={{ cursor: 'pointer' }} onClick={() => navigate(RUTA_VALIDAR)}>
                        Ir a validar
                      </MDTypography>
                    </MDTypography>
                  )}
                  {observadas.slice(0, 6).map((o) => (
                    <MDBox
                      key={`o-${o.id}`}
                      onClick={() => navigate(`/gestion/emision-formatos?rendir=${o.formato_id}&comprobante=${o.id}`)}
                      display="flex"
                      flexDirection={{ xs: 'column', sm: 'row' }}
                      justifyContent="space-between"
                      alignItems={{ xs: 'flex-start', sm: 'center' }}
                      gap={1}
                      py={1}
                      px={1.5}
                      sx={FILA_SX}
                    >
                      <MDBox sx={{ flex: 1, minWidth: 0 }}>
                        <MDTypography variant="button" fontWeight="medium">
                          {o.numero_comprobante} · S/ {Number(o.monto || 0).toFixed(2)}
                        </MDTypography>
                        <MDTypography variant="caption" color="text" display="block">
                          {o.motivo || 'Comprobante observado'}
                        </MDTypography>
                      </MDBox>
                      <Chip size="small" color="warning" label="Por corregir" />
                    </MDBox>
                  ))}
                  {resumen.vencidos.slice(0, 6).map((f) => (
                    <FilaPendiente
                      key={`v-${f.id}`}
                      formato={f}
                      etiqueta={`Vencida ${Math.abs(f.dias)} día(s) hábil(es)`}
                      color="error"
                      onClick={() => navigate(RUTA_VENCIMIENTOS)}
                    />
                  ))}
                  {resumen.sinSiaf.slice(0, 6).map((f) => (
                    <FilaPendiente
                      key={`s-${f.id}`}
                      formato={f}
                      etiqueta="Sin SIAF"
                      color="warning"
                      onClick={() => navigate(RUTA_EMISION)}
                    />
                  ))}
                  {(resumen.vencidos.length > 6 || resumen.sinSiaf.length > 6 || observadas.length > 6) && (
                    <MDTypography variant="caption" color="text" display="block" mt={1}>
                      Hay más pendientes; búscalos en Emisión de formatos o Vencimientos.
                    </MDTypography>
                  )}
                </Card>
              </Grid>

              <Grid item xs={12} md={5}>
                <Card sx={{ p: 2.5, height: '100%' }}>
                  <MDTypography variant="h6" fontWeight="bold" mb={1.5}>Accesos rápidos</MDTypography>
                  <Grid container spacing={1.5}>
                    {accesos.map((a) => (
                      <Grid item xs={12} sm={6} key={a.ruta}>
                        <MDButton
                          fullWidth
                          variant="outlined"
                          color="info"
                          onClick={() => navigate(a.ruta)}
                          sx={{ justifyContent: 'flex-start', textAlign: 'left', py: 1 }}
                        >
                          <Icon sx={{ mr: 1 }}>{a.icono}</Icon>
                          {a.titulo}
                        </MDButton>
                      </Grid>
                    ))}
                  </Grid>
                </Card>
              </Grid>
            </Grid>
          </>
        )}
      </MDBox>
      <Footer />
    </DashboardLayout>
  );
}

export default DashboardRol;
