import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import Box from '@mui/material/Box';
import AppButton from 'components/AppButton';
import AppDialog from 'components/AppDialog';

// Muestra un PDF ya generado. "Abrir PDF" lo lleva a otra pestaña, donde se puede guardar o imprimir.
// archivo: { blob } abre la ventana; null la cierra.
function VistaPreviaPdf({ archivo, onClose }) {
  const [url, setUrl] = useState(null);
  const abierto = useRef(false);

  useEffect(() => {
    if (!archivo) return undefined;
    const nueva = URL.createObjectURL(archivo.blob);
    abierto.current = false;
    setUrl(nueva);
    return () => {
      setUrl(null);
      // Si se abrió en otra pestaña no se libera: allí todavía se puede guardar
      if (!abierto.current) URL.revokeObjectURL(nueva);
    };
  }, [archivo]);

  const abrir = () => {
    abierto.current = true;
    window.open(url, '_blank');
  };

  return (
    <AppDialog
      open={Boolean(archivo)}
      onClose={onClose}
      titulo="Vista previa del PDF"
      subtitulo="Para guardarlo o imprimirlo, use Abrir PDF."
      tamano="lg"
      PaperProps={{ sx: { height: { xs: '100%', sm: '95vh' } } }}
      acciones={
        <>
          <AppButton variante="fantasma" onClick={onClose}>
            Cerrar
          </AppButton>
          {/* En algunos celulares el PDF no se muestra dentro de la ventana */}
          <AppButton disabled={!url} onClick={abrir}>
            Abrir PDF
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
  }),
  onClose: PropTypes.func.isRequired,
};

export default VistaPreviaPdf;
