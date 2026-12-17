import React, { useEffect, useState } from 'react';
import { Card, CircularProgress, Grid, IconButton, TextField, Tooltip } from '@mui/material';
import ArticleIcon from '@mui/icons-material/Article';
import AddIcon from '@mui/icons-material/Add';
import CancelIcon from '@mui/icons-material/Cancel';
import EditIcon from '@mui/icons-material/Edit';
import LocalGasStationIcon from '@mui/icons-material/LocalGasStation';
import PrintIcon from '@mui/icons-material/Print';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import EventNoteIcon from '@mui/icons-material/EventNote';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import Swal from 'sweetalert2';
import MDBox from 'components/MDBox';
import MDButton from 'components/MDButton';
import MDTypography from 'components/MDTypography';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import DataTable from 'examples/Tables/DataTable';
import api from 'services/api';
import PapeletaDialog from './components/PapeletaDialog';
import ValeDialog from './components/ValeDialog';
import MovimientoDialog from './components/MovimientoDialog';
import RendicionDialog from './components/RendicionDialog';
import ConsumoDialog from './components/ConsumoDialog';
import VistaPdfDialog from './components/VistaPdfDialog';
import { descargar, dmy, errorAlerta, hoyISO, toast } from './components/comunes';
import SelectBuscador from 'components/SelectBuscador';

// La papeleta y el vale se imprimen solo en A4: dos copias A5 en la misma hoja.
const pdfPapeleta = (p) => ({ titulo: `Papeleta de salida N° ${p.numero}`, endpoint: `/papeletas/${p.id}/pdf?formato=A4` });
const pdfVale = (p) => ({ titulo: `Vale de combustible N° ${p.vale_numero}`, endpoint: `/papeletas/${p.id}/vale/pdf?formato=A4` });

const ANIO_ACTUAL = new Date().getFullYear();
const ANIOS = Array.from({ length: ANIO_ACTUAL - 2015 + 1 }, (x, i) => ANIO_ACTUAL - i);
const primeroDelMes = () => `${hoyISO().slice(0, 8)}01`;

const boton = (titulo, color, fondo, icono, onClick) => (
  <Tooltip title={titulo} key={titulo}>
    <IconButton size="small" onClick={onClick} sx={{ color, backgroundColor: fondo, '&:hover': { backgroundColor: fondo, filter: 'brightness(0.93)' } }}>
      {icono}
    </IconButton>
  </Tooltip>
);

// Registro de Papeleta de Salida de Vehículo (RegistroPapeleta.php de SISAD).
function PapeletasSalida() {
  const [anio, setAnio] = useState(ANIO_ACTUAL);
  const [papeletas, setPapeletas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [rango, setRango] = useState({ desde: primeroDelMes(), hasta: hoyISO() });
  const [dialogo, setDialogo] = useState({ tipo: null, papeleta: null });
  const [pdf, setPdf] = useState(null);

  const cargar = async () => {
    setCargando(true);
    try {
      setPapeletas((await api.obtenerPapeletas(anio)).papeletas);
    } catch (error) {
      errorAlerta(error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
  }, [anio]);

  const abrir = (tipo, papeleta = null) => setDialogo({ tipo, papeleta });
  const cerrar = () => setDialogo({ tipo: null, papeleta: null });

  // Después de grabar la papeleta, ofrecer imprimirla (en SISAD se abría sola).
  const alGuardar = async (id, mensaje) => {
    const tipo = dialogo.tipo;
    cerrar();
    const lista = (await api.obtenerPapeletas(anio)).papeletas;
    setPapeletas(lista);
    if (tipo === 'papeleta' || tipo === 'vale') {
      const r = await Swal.fire({
        icon: 'success',
        title: mensaje || 'Guardado',
        showCancelButton: true,
        confirmButtonText: tipo === 'vale' ? 'Imprimir vale' : 'Imprimir papeleta',
        cancelButtonText: 'Cerrar',
      });
      const p = lista.find((x) => x.id === id);
      if (r.isConfirmed && p) setPdf(tipo === 'vale' ? pdfVale(p) : pdfPapeleta(p));
    } else {
      toast('success', mensaje || 'Guardado');
    }
  };

  // Actualiza la lista y el modal abierto con la papeleta recargada, sin cerrarlo (p. ej. al borrar el movimiento).
  const alActualizar = async (id, mensaje) => {
    const lista = (await api.obtenerPapeletas(anio)).papeletas;
    setPapeletas(lista);
    const p = lista.find((x) => x.id === id);
    if (p) setDialogo((d) => (d.papeleta?.id === id ? { ...d, papeleta: p } : d));
    toast('success', mensaje || 'Actualizado');
  };

  const anular = async (p) => {
    // Mismo formato que las confirmaciones del sistema (p. ej. "Devolución total del viático").
    const r = await Swal.fire({
      title: `¿Anular la papeleta ${p.numero}?`,
      text: `${p.vale_id ? `También se anulará el vale ${p.vale_numero}. ` : ''}El número queda usado y la acción no se puede deshacer.`,
      icon: 'warning',
      input: 'textarea',
      inputLabel: 'Motivo de la anulación',
      inputPlaceholder: 'Escribe el motivo...',
      inputValidator: (v) => (!v || !v.trim() ? 'El motivo es obligatorio' : null),
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Sí, anular',
      cancelButtonText: 'Cancelar',
    });
    if (!r.isConfirmed) return;
    try {
      const res = await api.anularPapeleta(p.id, r.value.trim().toUpperCase());
      toast('success', res.mensaje);
      cargar();
    } catch (error) {
      errorAlerta(error);
    }
  };

  const reporte = (tipo) => {
    if (!rango.desde || !rango.hasta || rango.hasta < rango.desde) {
      errorAlerta(new Error('Indique un rango de fechas válido'));
      return;
    }
    const q = `desde=${rango.desde}&hasta=${rango.hasta}`;
    if (tipo === 'anexos') {
      setPdf({ titulo: `Anexos N° 7 y N° 8 del ${dmy(rango.desde)} al ${dmy(rango.hasta)}`, endpoint: `/papeletas/reportes/anexos-combustible?${q}` });
    } else if (tipo === 'pdf') setPdf({ titulo: `Parte diario del ${dmy(rango.desde)} al ${dmy(rango.hasta)}`, endpoint: `/papeletas/reportes/parte-diario?${q}` });
    else descargar(`/papeletas/reportes/combustible-excel?${q}`, `combustible_${rango.desde}_${rango.hasta}.xls`);
  };

  const acciones = (p) => {
    const b = [];
    if (p.puede_anular) b.push(boton('Anular', '#e53935', '#ffebee', <CancelIcon fontSize="small" />, () => anular(p)));
    if (p.puede_modificar) b.push(boton('Modificar', '#1e88e5', '#e3f2fd', <EditIcon fontSize="small" />, () => abrir('papeleta', p)));
    if (p.puede_registrar_vale) b.push(boton('Registrar vale', '#43a047', '#e8f5e9', <LocalGasStationIcon fontSize="small" />, () => abrir('vale', p)));
    if (p.puede_modificar_vale) b.push(boton('Modificar vale', '#2e7d32', '#c8e6c9', <LocalGasStationIcon fontSize="small" />, () => abrir('vale', p)));
    b.push(boton('Imprimir papeleta (A4, 2 copias)', '#546e7a', '#eceff1', <PrintIcon fontSize="small" />, () => setPdf(pdfPapeleta(p))));
    if (p.vale_id) {
      b.push(boton('Imprimir vale (A4, 2 copias)', '#6d4c41', '#efebe9', <PrintIcon fontSize="small" />, () => setPdf(pdfVale(p))));
    }
    if (p.puede_registrar_consumo) {
      b.push(boton(p.vale_comprobante ? `Vale de crédito ${p.vale_comprobante} (corregir)` : 'Registrar vale de crédito del grifo (precio y monto)', '#8e24aa', '#f3e5f5', <ReceiptLongIcon fontSize="small" />, () => abrir('consumo', p)));
    }
    if (p.puede_movimiento) b.push(boton('Movimiento (salida / retorno)', '#00897b', '#e0f2f1', <DirectionsCarIcon fontSize="small" />, () => abrir('movimiento', p)));
    if (p.puede_rendicion) {
      const texto = p.puede_editar_rendicion ? 'Rendición por día (salida, retorno y km)' : 'Ver rendición por día';
      b.push(boton(texto, '#f4511e', '#fbe9e7', <EventNoteIcon fontSize="small" />, () => abrir('rendicion', p)));
    }
    return (
      <MDBox display="flex" flexWrap="wrap" gap={0.5} sx={{ minWidth: 150 }}>
        {b}
      </MDBox>
    );
  };

  // Estado del movimiento real: pendiente / en ruta / retornó (con km recorridos).
  const estadoMovimiento = (p) => {
    const hhmm = (h) => String(h).slice(0, 5);
    if (p.hora_retorno_real) {
      const km = p.km_retorno != null && p.km_salida != null ? ` · ${p.km_retorno - p.km_salida} km` : '';
      return { texto: `Retornó ${hhmm(p.hora_retorno_real)}${km}`, color: '#2e7d32', fondo: '#e8f5e9' };
    }
    // Varios días: la salida y el retorno salen de la rendición por día.
    if (p.dias > 0) {
      const total = p.dias + 1;
      if (p.dias_rendidos > 0) return { texto: `En ruta · ${p.dias_rendidos} de ${total} días rendidos`, color: '#ef6c00', fondo: '#fff3e0' };
      return { texto: 'Pendiente de rendición', color: '#616161', fondo: '#f5f5f5' };
    }
    if (p.hora_salida_real) return { texto: `En ruta · salió ${hhmm(p.hora_salida_real)}`, color: '#ef6c00', fondo: '#fff3e0' };
    return { texto: 'Pendiente de salida', color: '#616161', fondo: '#f5f5f5' };
  };

  // Un día: fecha + "08:00 – 12:00". Varios días: "10/12 → 14/12/2026" + horas + "5 días".
  const fechaComision = (p) => {
    const [fs, hs = ''] = (p.fecha_salida || '').split(/[ T]/);
    const [fr, hr = ''] = (p.fecha_retorno || '').split(/[ T]/);
    const mismoDia = fs === fr;
    const mismoAnio = fs.slice(0, 4) === fr.slice(0, 4);
    const corta = (ymd) => dmy(ymd).slice(0, 5);
    const est = estadoMovimiento(p);
    return (
      <MDBox lineHeight={1.25} sx={{ minWidth: 130 }}>
        <MDTypography variant="button" fontWeight="medium" display="block" sx={{ whiteSpace: 'nowrap' }}>
          {mismoDia ? dmy(fs) : `${mismoAnio ? corta(fs) : dmy(fs)} → ${dmy(fr)}`}
        </MDTypography>
        <MDTypography variant="caption" color="text" display="block" sx={{ whiteSpace: 'nowrap' }}>
          {mismoDia ? `${hs.slice(0, 5)} – ${hr.slice(0, 5)}` : `Sale ${hs.slice(0, 5)} · Vuelve ${hr.slice(0, 5)}`}
          {!mismoDia && (
            <MDBox component="span" ml={0.5} px={0.6} borderRadius="sm" sx={{ bgcolor: '#e3f2fd', color: '#1565c0', fontWeight: 600 }}>
              {p.dias + 1} días
            </MDBox>
          )}
        </MDTypography>
        <MDBox
          mt={0.5}
          px={0.8}
          py={0.1}
          borderRadius="md"
          display="inline-block"
          sx={{ bgcolor: est.fondo, color: est.color, fontSize: '0.7rem', fontWeight: 600, whiteSpace: 'nowrap' }}
        >
          {est.texto}
        </MDBox>
      </MDBox>
    );
  };

  const columnas = [
    { Header: 'Número', accessor: 'numero', width: '7%' },
    { Header: 'Fecha Doc', accessor: 'fecha_doc', width: '8%' },
    { Header: 'Vale', accessor: 'vale', width: '7%' },
    { Header: 'Fecha Vale', accessor: 'fecha_vale', width: '8%' },
    { Header: 'Chofer', accessor: 'chofer', width: '11%' },
    { Header: 'Vehículo', accessor: 'vehiculo', width: '11%' },
    { Header: 'Comisionado', accessor: 'comisionado', width: '11%' },
    { Header: 'Destino', accessor: 'destino', width: '11%' },
    { Header: 'Fecha Comisión', accessor: 'fecha_comision', width: '11%' },
    { Header: 'Acciones', accessor: 'acciones', disableSortBy: true, width: '15%' },
  ];

  const filas = papeletas.map((p) => ({
    numero: p.numero,
    fecha_doc: dmy(p.fecha_documento),
    vale: p.vale_numero ? (
      <MDBox lineHeight={1.1}>
        {p.vale_numero}
        <MDTypography display="block" variant="caption" sx={{ color: p.vale_comprobante ? '#2e7d32' : '#ef6c00', fontSize: '0.65rem', whiteSpace: 'nowrap' }}>
          {p.vale_comprobante ? `Créd. ${p.vale_comprobante}` : 'sin créd.'}
        </MDTypography>
      </MDBox>
    ) : (
      ''
    ),
    fecha_vale: dmy(p.vale_fecha),
    chofer: p.chofer_nombre,
    vehiculo: `${p.clase} - ${p.marca || ''} ${p.modelo || ''} ${p.placa}`,
    comisionado: p.comisionado_nombre,
    destino: p.destino,
    fecha_comision: fechaComision(p),
    acciones: acciones(p),
  }));

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <MDBox pt={6} pb={3}>
        <Card>
          <MDBox
            mx={2}
            mt={-3}
            py={3}
            px={2}
            variant="gradient"
            bgColor="info"
            borderRadius="lg"
            coloredShadow="info"
            display="flex"
            justifyContent="space-between"
            alignItems="center"
            flexWrap="wrap"
            gap={1}
          >
            <MDBox>
              <MDTypography variant="h6" color="white" sx={{ textTransform: 'uppercase' }}>
                Registro de papeleta de salida de vehículo
              </MDTypography>
              <MDTypography variant="button" color="white" opacity={0.8}>
                Salidas de vehículos oficiales, vales de combustible y rendición por día.
              </MDTypography>
            </MDBox>
            <MDButton variant="contained" color="white" startIcon={<AddIcon />} onClick={() => abrir('papeleta')}>
              Nueva papeleta
            </MDButton>
          </MDBox>

          <MDBox px={2} pt={3}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={2}>
                <SelectBuscador label="Año" value={anio} onChange={(v) => v && setAnio(Number(v))} options={ANIOS} disableClearable fullWidth size="small" />
              </Grid>
              <Grid item xs={12} md={2} />
              <Grid item xs={6} md={2}>
                <TextField
                  label="Fecha inicio"
                  type="date"
                  value={rango.desde}
                  onChange={(e) => setRango({ ...rango, desde: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={6} md={2}>
                <TextField
                  label="Fecha fin"
                  type="date"
                  value={rango.hasta}
                  onChange={(e) => setRango({ ...rango, hasta: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <MDBox display="flex" gap={1} flexWrap="wrap">
                  <MDButton size="small" color="warning" variant="gradient" onClick={() => reporte('pdf')}>
                    Parte diario
                  </MDButton>
                  <MDButton size="small" color="info" variant="outlined" onClick={() => reporte('excel')}>
                    Excel
                  </MDButton>
                  <Tooltip title="Anexo N° 7 (control del abastecimiento) y Anexo N° 8 (consolidado) en un solo PDF">
                    <MDButton size="small" color="success" variant="gradient" startIcon={<ArticleIcon />} onClick={() => reporte('anexos')}>
                      Anexos 7 y 8
                    </MDButton>
                  </Tooltip>
                </MDBox>
              </Grid>
            </Grid>
          </MDBox>

          <MDBox pt={2} px={2} pb={2}>
            {cargando ? (
              <CircularProgress />
            ) : (
              <DataTable
                table={{ columns: columnas, rows: filas }}
                isSorted={false}
                canSearch
                entriesPerPage={{ defaultValue: 10, entries: [5, 10, 15, 20] }}
                showTotalEntries
                noEndBorder
                vistaMovil
              />
            )}
          </MDBox>
        </Card>
      </MDBox>

      <PapeletaDialog
        abierto={dialogo.tipo === 'papeleta'}
        papeleta={dialogo.tipo === 'papeleta' ? dialogo.papeleta : null}
        anio={anio}
        onCerrar={cerrar}
        onGuardado={alGuardar}
      />
      <ValeDialog abierto={dialogo.tipo === 'vale'} papeletaId={dialogo.papeleta?.id || null} onCerrar={cerrar} onGuardado={alGuardar} />
      <MovimientoDialog abierto={dialogo.tipo === 'movimiento'} papeleta={dialogo.papeleta} onCerrar={cerrar} onGuardado={alGuardar} onActualizado={alActualizar} />
      <RendicionDialog abierto={dialogo.tipo === 'rendicion'} papeletaId={dialogo.papeleta?.id || null} onCerrar={cerrar} onGuardado={alGuardar} onActualizado={alActualizar} />
      <ConsumoDialog abierto={dialogo.tipo === 'consumo'} papeletaId={dialogo.papeleta?.id || null} onCerrar={cerrar} onGuardado={alGuardar} />
      <VistaPdfDialog open={Boolean(pdf)} titulo={pdf?.titulo || ''} endpoint={pdf?.endpoint} onClose={() => setPdf(null)} />
      <Footer />
    </DashboardLayout>
  );
}

export default PapeletasSalida;
