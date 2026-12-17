// Estados de rendición de comprobantes: etiqueta y color del chip. Mismo mapa en todas las pantallas.
// Colores acordados: validado verde, pendiente ámbar, rechazado rojo, en proceso azul.
export const ESTADOS_RENDICION = {
  VALIDADO: { etiqueta: 'Validado', color: 'success' },
  MANUAL: { etiqueta: 'Validado (manual)', color: 'success' },
  PENDIENTE: { etiqueta: 'Pendiente', color: 'warning' },
  RECHAZADO: { etiqueta: 'Rechazado', color: 'error' },
  RINDIENDO: { etiqueta: 'En proceso', color: 'info' },
};

// Devuelve { etiqueta, color } para un estado; si no está en el mapa, muestra el texto tal cual.
export const chipEstado = (estado) => ESTADOS_RENDICION[estado] || { etiqueta: estado || '—', color: 'secondary' };
