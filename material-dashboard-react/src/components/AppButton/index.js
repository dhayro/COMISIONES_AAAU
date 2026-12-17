import { forwardRef } from 'react';
import PropTypes from 'prop-types';
import MDButton from 'components/MDButton';
import { focoVisible } from 'assets/theme/base/tokens';

// Botón único del sistema. Cuatro variantes, tres tamaños y el mismo foco visible en todas las pantallas.
//   primario   -> acción principal (guardar, buscar, emitir)
//   secundario -> acción alternativa (ver, volver, exportar)
//   peligro    -> eliminar o acciones que no se pueden deshacer
//   fantasma   -> acción discreta dentro de una tarjeta o tabla (cancelar, cerrar)
const VARIANTES = {
  primario: { variant: 'gradient', color: 'info' },
  secundario: { variant: 'outlined', color: 'secondary' },
  peligro: { variant: 'gradient', color: 'error' },
  fantasma: { variant: 'text', color: 'dark' },
};

const TAMANOS = { sm: 'small', md: 'medium', lg: 'large' };

const AppButton = forwardRef(({ variante = 'primario', tamano = 'md', sx, children, ...rest }, ref) => {
  const { variant, color } = VARIANTES[variante] || VARIANTES.primario;
  return (
    <MDButton
      ref={ref}
      variant={variant}
      color={color}
      size={TAMANOS[tamano] || 'medium'}
      sx={{ '&:focus-visible': { outline: focoVisible, outlineOffset: 2 }, ...sx }}
      {...rest}
    >
      {children}
    </MDButton>
  );
});

AppButton.propTypes = {
  variante: PropTypes.oneOf(Object.keys(VARIANTES)),
  tamano: PropTypes.oneOf(Object.keys(TAMANOS)),
  sx: PropTypes.object,
  children: PropTypes.node.isRequired,
};

export default AppButton;
