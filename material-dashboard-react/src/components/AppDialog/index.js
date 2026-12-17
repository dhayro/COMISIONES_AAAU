import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import PropTypes from 'prop-types';
import MDTypography from 'components/MDTypography';

// Modal único del sistema: mismo título, cuerpo y acciones en todas las pantallas.
// - Tamaños: sm, md, lg, xl (ancho máximo estandarizado).
// - En móvil ocupa toda la pantalla.
// - Por defecto NO se cierra al pulsar fuera, para no perder lo que se está escribiendo.
//   Pasar cerrarAlFondo solo en modales de solo lectura.
function AppDialog({ open, onClose, titulo, subtitulo, tamano = 'md', acciones, cerrarAlFondo = false, children, ...rest }) {
  const theme = useTheme();
  const movil = useMediaQuery(theme.breakpoints.down('sm'));

  const manejarCierre = (evento, motivo) => {
    if (motivo === 'backdropClick' && !cerrarAlFondo) return;
    if (onClose) onClose(evento, motivo);
  };

  return (
    <Dialog open={open} onClose={manejarCierre} maxWidth={tamano} fullWidth fullScreen={movil} {...rest}>
      {titulo && (
        <DialogTitle>
          <MDTypography variant="h6" fontWeight="bold">
            {titulo}
          </MDTypography>
          {subtitulo && (
            <MDTypography variant="button" color="text" display="block">
              {subtitulo}
            </MDTypography>
          )}
        </DialogTitle>
      )}
      <DialogContent dividers>{children}</DialogContent>
      {acciones && <DialogActions>{acciones}</DialogActions>}
    </Dialog>
  );
}

AppDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func,
  titulo: PropTypes.string,
  subtitulo: PropTypes.string,
  tamano: PropTypes.oneOf(['sm', 'md', 'lg', 'xl']),
  acciones: PropTypes.node,
  cerrarAlFondo: PropTypes.bool,
  children: PropTypes.node,
};

export default AppDialog;
