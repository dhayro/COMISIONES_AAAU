import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Box, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import MDBox from 'components/MDBox';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import api from 'services/api';

// Vista previa de un PDF protegido dentro de una ventana (mismo diseño que la de Emisión de Formatos).
// Desde el visor del navegador se imprime o descarga; "Abrir PDF" sirve en celulares donde no se ve.
function VistaPdfDialog({ open, titulo, endpoint, onClose }) {
  const [url, setUrl] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !endpoint) return undefined;
    let vigente = true;
    let generado = null;
    setUrl(null);
    setError(null);
    setCargando(true);
    api
      .descargarArchivo(endpoint)
      .then((u) => {
        generado = u;
        if (vigente) setUrl(u);
        else URL.revokeObjectURL(u);
      })
      .catch((e) => vigente && setError(e.message || 'No se pudo generar el PDF'))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
      if (generado) URL.revokeObjectURL(generado);
    };
  }, [open, endpoint]);

  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <Dialog fullScreen={pantallaPequena}
      open={open}
      onClose={(e, motivo) => motivo !== 'backdropClick' && onClose()}
      maxWidth="lg"
      fullWidth
      sx={{ '& .MuiDialog-paper': { height: '95vh', maxHeight: '95vh', width: '92vw' } }}
    >
      <DialogTitle>{titulo}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', p: 2, flex: 1, overflow: 'auto' }}>
        {cargando && (
          <MDBox display="flex" flexDirection="column" justifyContent="center" alignItems="center" minHeight="300px">
            <CircularProgress />
            <MDTypography variant="body2" mt={2}>
              Generando vista previa del PDF...
            </MDTypography>
          </MDBox>
        )}
        {!cargando && error && (
          <MDBox display="flex" justifyContent="center" alignItems="center" minHeight="300px">
            <MDTypography variant="body2" color="error">
              {error}
            </MDTypography>
          </MDBox>
        )}
        {!cargando && url && (
          <Box
            component="iframe"
            src={url}
            title={titulo}
            sx={{ width: '100%', flex: 1, minHeight: '600px', border: '1px solid #ddd', borderRadius: '4px' }}
          />
        )}
      </DialogContent>
      <DialogActions>
        {/* En algunos celulares la vista previa no se muestra dentro de la ventana */}
        {url && !cargando && (
          <AppButton variante="secundario" onClick={() => window.open(url, '_blank')}>
            Abrir PDF
          </AppButton>
        )}
        <AppButton variante="fantasma"  onClick={onClose}>
          Cerrar
        </AppButton>
      </DialogActions>
    </Dialog>
  );
}

VistaPdfDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  titulo: PropTypes.string.isRequired,
  endpoint: PropTypes.string,
  onClose: PropTypes.func.isRequired,
};

VistaPdfDialog.defaultProps = { endpoint: null };

export default VistaPdfDialog;
