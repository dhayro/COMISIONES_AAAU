import React, { useEffect, useState } from 'react';
import {
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Tooltip,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import MDBox from 'components/MDBox';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import DataTable from 'examples/Tables/DataTable';
import api from 'services/api';
import { errorAlerta, toast } from './components/comunes';
import SelectBuscador from 'components/SelectBuscador';

const ANIO_ACTUAL = new Date().getFullYear();
const ANIOS = Array.from({ length: ANIO_ACTUAL + 2 - 2020 }, (_, i) => ANIO_ACTUAL + 1 - i);
const NOMBRE_TIPO = { PAPELETA: 'Papeleta de salida', VALE: 'Vale de combustible' };
const formatear = (codigo, n) => `${codigo}-${n < 1000 ? String(n).padStart(3, '0') : n}`;

const columnas = [
  { Header: 'Ámbito', accessor: 'ambito', width: '20%' },
  { Header: 'Documento', accessor: 'documento', width: '17%' },
  { Header: 'Inicia en', accessor: 'inicio', width: '10%' },
  { Header: 'Emitidos', accessor: 'emitidos', width: '9%' },
  { Header: 'Último emitido', accessor: 'ultimo', width: '12%' },
  { Header: 'Próximo número', accessor: 'proximo', width: '13%' },
  { Header: 'Actualizado', accessor: 'actualizado', width: '13%' },
  { Header: 'Acciones', accessor: 'acciones', disableSortBy: true, width: '6%' },
];

// Maestro de correlativos: desde qué número empieza cada ámbito, por tipo de documento y año.
function CorrelativosPapeletas() {
  const [anio, setAnio] = useState(ANIO_ACTUAL);
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [editando, setEditando] = useState(null);
  const [proximo, setProximo] = useState('');

  const cargar = async (a = anio) => {
    setCargando(true);
    try {
      setFilas(await api.obtenerCorrelativosPapeleta(a));
    } catch (error) {
      errorAlerta(error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar(anio);
  }, [anio]);

  const abrir = (f) => {
    setEditando(f);
    setProximo(String(f.proximo_n));
  };

  const n = Number(proximo);
  const minimo = editando ? editando.ultimo_emitido_n + 1 : 1;
  const valido = Number.isInteger(n) && n >= minimo && n <= 99999;

  const guardar = async () => {
    try {
      const r = await api.establecerCorrelativoPapeleta({
        ambito_id: editando.ambito_id,
        tipo: editando.tipo,
        anio,
        proximo_numero: n,
      });
      toast('success', `El próximo número será ${r.proximo}`);
      setEditando(null);
      cargar();
    } catch (error) {
      errorAlerta(error);
    }
  };

  const filasTabla = filas.map((f) => ({
    ambito: `${f.ambito_codigo} - ${f.ambito_nombre}`,
    documento: NOMBRE_TIPO[f.tipo],
    inicio: formatear(f.ambito_codigo, f.numero_inicial),
    emitidos: f.emitidos,
    ultimo: f.ultimo_emitido || '—',
    proximo: <Chip size="small" color="info" label={f.proximo} />,
    actualizado: f.actualizado_por ? `${f.actualizado_en} · ${f.actualizado_por}` : f.configurado ? f.actualizado_en : 'Sin configurar',
    acciones: (
      <Tooltip title="Definir el próximo número">
        <IconButton size="small" color="info" onClick={() => abrir(f)}>
          <EditIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    ),
  }));

  const pantallaPequena = useMediaQuery('(max-width:600px)');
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
          >
            <MDBox>
              <MDTypography variant="h6" color="white" sx={{ textTransform: 'uppercase' }}>
                Correlativos de papeletas y vales
              </MDTypography>
              <MDTypography variant="button" color="white" opacity={0.8}>
                Defina por ámbito y año desde qué número se emiten las papeletas y los vales.
              </MDTypography>
            </MDBox>
          </MDBox>
          <MDBox px={3} pt={3}>
            <SelectBuscador label="Año" value={anio} onChange={(v) => v && setAnio(v)} options={ANIOS} disableClearable size="small" sx={{ width: 160 }} />
          </MDBox>
          <MDBox pt={1} px={2} pb={2}>
            {cargando ? (
              <MDBox p={3}>
                <CircularProgress />
              </MDBox>
            ) : (
              <DataTable
                table={{ columns: columnas, rows: filasTabla }}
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

      <Dialog fullScreen={pantallaPequena} open={Boolean(editando)} onClose={(e, motivo) => motivo !== 'backdropClick' && setEditando(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Próximo número</DialogTitle>
        {editando && (
          <DialogContent>
            <MDTypography variant="button" display="block" mb={2}>
              {NOMBRE_TIPO[editando.tipo]} · {editando.ambito_codigo} - {editando.ambito_nombre} · {anio}
            </MDTypography>
            <MDTypography variant="caption" color="text" display="block" mb={2}>
              {editando.emitidos === 0
                ? `Aún no se emitió ningún documento en ${anio}: este número también quedará como número inicial del año.`
                : `Ya se emitió hasta el ${editando.ultimo_emitido}. El próximo número debe ser mayor (desde ${minimo}).`}
            </MDTypography>
            <TextField
              label="Próximo número"
              type="number"
              value={proximo}
              onChange={(e) => setProximo(e.target.value)}
              inputProps={{ min: minimo, max: 99999 }}
              error={proximo !== '' && !valido}
              helperText={valido ? `Se emitirá como ${formatear(editando.ambito_codigo, n)}` : `Entero entre ${minimo} y 99999`}
              fullWidth
              size="small"
              autoFocus
            />
          </DialogContent>
        )}
        <DialogActions>
          <AppButton variante="fantasma" onClick={() => setEditando(null)}>Cancelar</AppButton>
          <AppButton variante="primario" onClick={guardar} disabled={!valido}>
            Guardar
          </AppButton>
        </DialogActions>
      </Dialog>
      <Footer />
    </DashboardLayout>
  );
}

export default CorrelativosPapeletas;
