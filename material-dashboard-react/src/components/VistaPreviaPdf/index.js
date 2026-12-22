import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import Box from '@mui/material/Box';
import AppButton from 'components/AppButton';
import AppDialog from 'components/AppDialog';
import { exito } from 'utils/alertas';

// Muestra un PDF ya generado antes de guardarlo. Solo se descarga si el usuario pulsa "Descargar PDF".
// archivo: { blob, nombre } abre la ventana; null la cierra.
function VistaPreviaPdf({ archivo, onClose }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!archivo) return undefined;
    const nueva = URL.createObjectURL(archivo.blob);
    setUrl(nueva);
    return () => {
      setUrl(null);
      // Margen para que termine de cargar si se abrió en otra pestaña
      setTimeout(() => URL.revokeObjectURL(nueva), 60000);
    };
  }, [archivo]);

  const descargar = () => {
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = archivo.nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    exito('Reporte descargado');
  };

  return (
    <AppDialog
      open={Boolean(archivo)}
      onClose={onClose}
      titulo="Vista previa del PDF"
      subtitulo="Revise el reporte antes de descargarlo."
      tamano="lg"
      PaperProps={{ sx: { height: { xs: '100%', sm: '95vh' } } }}
      acciones={
        <>
          <AppButton variante="fantasma" onClick={onClose}>
            Cerrar
          </AppButton>
          {/* En algunos celulares el PDF no se muestra dentro de la ventana */}
          <AppButton variante="secundario" disabled={!url} onClick={() => window.open(url, '_blank')}>
            Abrir PDF
          </AppButton>
          <AppButton disabled={!url} onClick={descargar}>
            Descargar PDF
          </AppButton>
        </>
      }
    >
      {url && (
        <Box
          component="iframe"
          src={url}
          title="Vista previa del PDF"
          sx={{ display: 'block', width: '100%', height: '100%', minHeight: 300, border: '1px solid #ddd', borderRadius: '4px' }}
        />
      )}
    </AppDialog>
  );
}

VistaPreviaPdf.propTypes = {
  archivo: PropTypes.shape({
    blob: PropTypes.instanceOf(Blob).isRequired,
    nombre: PropTypes.string.isRequired,
  }),
  onClose: PropTypes.func.isRequired,
};

export default VistaPreviaPdf;
