// Tokens del sistema de diseño. Una sola fuente para colores de marca, radios, sombras y espaciado.
// Los componentes base (AppButton, AppSelect, AppDialog, DataTable) y las pantallas usan estos valores.

export const marca = {
  primario: '#1A73E8', // acción principal
  primarioHover: '#1662C4',
  peligro: '#F44335', // eliminar y acciones que no se pueden deshacer
  peligroHover: '#D32F2F',
  exito: '#4CAF50', // confirmaciones positivas
  aviso: '#FB8C00', // pendiente, atención
  neutro: '#7B809A', // cancelar y acciones secundarias
  texto: '#344767', // títulos
  textoSecundario: '#7B809A',
  borde: '#E8EAED',
  fondo: '#F0F2F5',
  superficie: '#FFFFFF',
};

export const radios = { sm: 6, md: 8, lg: 12 }; // px

export const sombras = {
  tarjeta: '0 2px 8px rgba(0, 0, 0, 0.06)',
  elevada: '0 6px 16px rgba(0, 0, 0, 0.12)',
};

export const espacio = { xs: 8, sm: 12, md: 16, lg: 24 }; // px

// Anchos de modal estandarizados (MUI maxWidth)
export const anchosDialog = ['sm', 'md', 'lg', 'xl'];

// Foco visible para navegación por teclado
export const focoVisible = `2px solid ${marca.primario}`;
