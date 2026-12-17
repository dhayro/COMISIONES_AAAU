import React, { useState, useEffect } from 'react';
import {
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Card,
  IconButton,
  Tooltip,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import Swal from 'sweetalert2';
import MDBox from 'components/MDBox';
import MDButton from 'components/MDButton';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import DashboardLayout from 'examples/LayoutContainers/DashboardLayout';
import DashboardNavbar from 'examples/Navbars/DashboardNavbar';
import Footer from 'examples/Footer';
import DataTable from 'examples/Tables/DataTable';
import api from 'services/api';

function GestionFuentesFinanciamiento() {
  const [fuentes, setFuentes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    nombre: '',
    codigo: '',
    abreviatura: '',
    descripcion: '',
  });

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    setLoading(true);
    try {
      const response = await api.obtenerFuentesFinanciamiento();
      setFuentes(response);
    } catch (error) {
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Error al cargar las fuentes de financiamiento',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 4000,
        didOpen: (toast) => {
          toast.style.zIndex = 9999;
        },
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (fuente = null) => {
    if (fuente) {
      setEditingId(fuente.id);
      setFormData({
        nombre: fuente.nombre,
        abreviatura: fuente.abreviatura,
        codigo: fuente.codigo || '',
        descripcion: fuente.descripcion || '',
      });
    } else {
      setEditingId(null);
      setFormData({
        nombre: '',
        codigo: '',
        abreviatura: '',
        descripcion: '',
      });
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setFormData({
      nombre: '',
      codigo: '',
      abreviatura: '',
      descripcion: '',
    });
    setEditingId(null);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleGuardar = async () => {
    if (!formData.nombre.trim()) {
      Swal.fire({
        icon: 'warning',
        title: 'Campos requeridos',
        text: 'El nombre es requerido',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 3000,
        didOpen: (toast) => {
          toast.style.zIndex = 9999;
        },
      });
      return;
    }
    if (!formData.abreviatura.trim()) {
      Swal.fire({
        icon: 'warning',
        title: 'Campos requeridos',
        text: 'La abreviatura es requerida',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 3000,
        didOpen: (toast) => {
          toast.style.zIndex = 9999;
        },
      });
      return;
    }

    try {
      if (editingId) {
        // Actualizar
        await api.actualizarFuenteFinanciamiento(editingId, formData);
        Swal.fire({
          icon: 'success',
          title: 'Fuente actualizada',
          text: 'La fuente de financiamiento ha sido actualizada correctamente.',
          toast: true,
          position: 'top-end',
          showConfirmButton: false,
          timer: 3000,
          didOpen: (toast) => {
            toast.style.zIndex = 9999;
          },
        });
      } else {
        // Crear
        await api.crearFuenteFinanciamiento(formData);
        Swal.fire({
          icon: 'success',
          title: 'Fuente creada',
          text: 'La fuente de financiamiento ha sido creada correctamente.',
          toast: true,
          position: 'top-end',
          showConfirmButton: false,
          timer: 3000,
          didOpen: (toast) => {
            toast.style.zIndex = 9999;
          },
        });
      }

      handleCloseDialog();
      cargarDatos();
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: err.message || 'Error al guardar la fuente de financiamiento',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 4000,
        didOpen: (toast) => {
          toast.style.zIndex = 9999;
        },
      });
    }
  };

  const handleEliminar = (id) => {
    Swal.fire({
      title: '¿Eliminar fuente?',
      text: 'Esta acción no se puede deshacer',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await api.eliminarFuenteFinanciamiento(id);
          Swal.fire({
            icon: 'success',
            title: 'Fuente eliminada',
            text: 'La fuente de financiamiento ha sido eliminada correctamente.',
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 3000,
            didOpen: (toast) => {
              toast.style.zIndex = 9999;
            },
          });
          cargarDatos();
        } catch (err) {
          Swal.fire({
            title: 'Error',
            text: err.message || 'Error al eliminar la fuente de financiamiento',
            icon: 'error',
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 4000,
            didOpen: (toast) => {
              toast.style.zIndex = 9999;
            },
          });
        }
      }
    });
  };

  // Preparar datos para la tabla
  const rows = fuentes.map((fuente) => ({
    id: fuente.id,
    nombre: fuente.nombre,
    codigo: fuente.codigo || '-',
    abreviatura: fuente.abreviatura,
    descripcion: fuente.descripcion || '-',
    acciones: (
      <MDBox display="flex" gap={1}>
        <Tooltip title="Editar">
          <IconButton size="small" color="info" onClick={() => handleOpenDialog(fuente)}
      sx={{ backgroundColor: '#e3f2fd', '&:hover': { backgroundColor: '#bbdefb' } }}
    >
            <EditIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Eliminar">
          <IconButton size="small" color="error" onClick={() => handleEliminar(fuente.id)}
      sx={{ backgroundColor: '#ffebee', '&:hover': { backgroundColor: '#ffcdd2' } }}
    >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </MDBox>
    ),
  }));

  const columns = [
    {
      Header: 'Item',
      accessor: 'item',
      disableSortBy: true,
      width: '5%',
      Cell: ({ row }) => row.index + 1,
    },
    { Header: 'Nombre', accessor: 'nombre', width: '29%' },
    { Header: 'Código', accessor: 'codigo', width: '9%' },
    { Header: 'Abreviatura', accessor: 'abreviatura', width: '15%' },
    { Header: 'Descripción', accessor: 'descripcion', width: '32%' },
    { Header: 'Acciones', accessor: 'acciones', disableSortBy: true, align: 'center', width: '10%' },
  ];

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
                Gestión de Fuentes de Financiamiento
              </MDTypography>
              <MDTypography variant="button" color="white" opacity={0.8}>
                Administre las fuentes de financiamiento disponibles.
              </MDTypography>
            </MDBox>
            <MDButton
              variant="contained"
              color="info"
              startIcon={<AddIcon />}
              onClick={() => handleOpenDialog()}
              sx={{ ml: 2 }}
            >
              Nueva Fuente
            </MDButton>
          </MDBox>

          <MDBox pt={3} px={2} pb={2}>
            {loading ? (
              <CircularProgress />
            ) : (
              <DataTable
                table={{ columns, rows }}
                isSorted={true}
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

      {/* Dialog para crear/editar */}
      <Dialog fullScreen={pantallaPequena} open={openDialog} onClose={(evento, motivo) => motivo !== 'backdropClick' && (handleCloseDialog)()} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editingId ? 'Editar Fuente de Financiamiento' : 'Nueva Fuente de Financiamiento'}
        </DialogTitle>
        <DialogContent sx={{ pt: 4, pb: 2 }}>
          <TextField
            fullWidth
            label="Nombre"
            name="nombre"
            value={formData.nombre}
            onChange={handleInputChange}
            variant="outlined"
            size="small"
            autoFocus
            placeholder="Ej: Recursos Ordinarios"
            sx={{
              mt: 1,
              mb: 2,
              '& .MuiInputLabel-root': {
                zIndex: 10,
                top: '-2px',
              },
            }}
          />
          <TextField
            fullWidth
            label="Código"
            name="codigo"
            value={formData.codigo}
            onChange={handleInputChange}
            variant="outlined"
            size="small"
            inputProps={{ maxLength: 2 }}
            helperText="09 = Recursos Directamente Recaudados · 00 = Recursos Ordinarios"
            sx={{
              mb: 2,
              '& .MuiInputLabel-root': {
                zIndex: 10,
                top: '-2px',
              },
            }}
          />
          <TextField
            fullWidth
            label="Abreviatura"
            name="abreviatura"
            value={formData.abreviatura}
            onChange={handleInputChange}
            variant="outlined"
            size="small"
            placeholder="Ej: R.O"
            sx={{
              mb: 2,
              '& .MuiInputLabel-root': {
                zIndex: 10,
                top: '-2px',
              },
            }}
          />
          <TextField
            fullWidth
            label="Descripción"
            name="descripcion"
            value={formData.descripcion}
            onChange={handleInputChange}
            variant="outlined"
            size="small"
            multiline
            rows={3}
            placeholder="Descripción de la fuente de financiamiento"
            sx={{
              '& .MuiInputLabel-root': {
                zIndex: 10,
                top: '-2px',
              },
            }}
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <AppButton variante="secundario" onClick={handleCloseDialog}>
            Cancelar
          </AppButton>
          <AppButton variante="primario" onClick={handleGuardar}>
            Guardar
          </AppButton>
        </DialogActions>
      </Dialog>

      <Footer />
    </DashboardLayout>
  );
}

export default GestionFuentesFinanciamiento;
