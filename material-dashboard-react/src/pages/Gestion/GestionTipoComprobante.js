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

function GestionTipoComprobante() {
  const [tiposComprobante, setTiposComprobante] = useState([]);
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    nombre: '',
    descripcion: '',
  });

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    setLoading(true);
    try {
      const response = await api.obtenerTiposComprobante();
      const datos = Array.isArray(response) ? response : response?.tipo_comprobantes || [];
      setTiposComprobante(datos);
    } catch (error) {
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Error al cargar los tipos de comprobante',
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

  const handleOpenDialog = (tipo = null) => {
    if (tipo) {
      setEditingId(tipo.id);
      setFormData({
        nombre: tipo.nombre,
        descripcion: tipo.descripcion || '',
      });
    } else {
      setEditingId(null);
      setFormData({
        nombre: '',
        descripcion: '',
      });
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setFormData({
      nombre: '',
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
        text: 'El nombre del tipo de comprobante es requerido',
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
      // 🆕 Convertir a mayúscula para uniformizar
      const datosNormalizados = {
        ...formData,
        nombre: formData.nombre.trim().toUpperCase(),
        descripcion: formData.descripcion.trim().toUpperCase(),
      };

      if (editingId) {
        // Actualizar
        await api.actualizarTipoComprobante(editingId, datosNormalizados);
        Swal.fire({
          icon: 'success',
          title: 'Tipo de comprobante actualizado',
          text: 'El tipo de comprobante ha sido actualizado correctamente.',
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
        await api.crearTipoComprobante(datosNormalizados);
        Swal.fire({
          icon: 'success',
          title: 'Tipo de comprobante creado',
          text: 'El tipo de comprobante ha sido creado correctamente.',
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
        text: err.message || 'Error al guardar el tipo de comprobante',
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
      title: '¿Eliminar tipo de comprobante?',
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
          await api.eliminarTipoComprobante(id);
          Swal.fire({
            icon: 'success',
            title: 'Tipo de comprobante eliminado',
            text: 'El tipo de comprobante ha sido eliminado correctamente.',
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
            text: err.message || 'Error al eliminar el tipo de comprobante',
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
  const rows = tiposComprobante.map((tipo) => ({
    id: tipo.id,
    nombre: tipo.nombre,
    descripcion: tipo.descripcion,
    acciones: (
      <MDBox display="flex" gap={1}>
        <Tooltip title="Editar">
          <IconButton size="small" color="info" onClick={() => handleOpenDialog(tipo)}
      sx={{ backgroundColor: '#e3f2fd', '&:hover': { backgroundColor: '#bbdefb' } }}
    >
            <EditIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Eliminar">
          <IconButton size="small" color="error" onClick={() => handleEliminar(tipo.id)}
      sx={{ backgroundColor: '#ffebee', '&:hover': { backgroundColor: '#ffcdd2' } }}
    >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </MDBox>
    ),
  }));

  const columns = [
    { Header: 'Nombre', accessor: 'nombre', width: '50%' },
    { Header: 'Descripción', accessor: 'descripcion', width: '30%' },
    { Header: 'Acciones', accessor: 'acciones', disableSortBy: true, align: 'center', width: '20%' },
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
                Gestión de Tipos de Comprobante
              </MDTypography>
              <MDTypography variant="button" color="white" opacity={0.8}>
                Administre los tipos de comprobante aceptados en las rendiciones.
              </MDTypography>
            </MDBox>
            <MDButton
              variant="contained"
              color="info"
              startIcon={<AddIcon />}
              onClick={() => handleOpenDialog()}
              sx={{ ml: 2 }}
            >
              Nuevo Tipo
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
        <DialogTitle>{editingId ? 'Editar Tipo de Comprobante' : 'Nuevo Tipo de Comprobante'}</DialogTitle>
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
            placeholder="Ej: Factura"
            sx={{
              mt: 1,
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
            placeholder="Descripción del tipo de comprobante"
            sx={{
              mt: 2,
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

export default GestionTipoComprobante;
