import Swal from 'sweetalert2';
import api from 'services/api';

export const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const dmy = (ymd) => (ymd ? ymd.slice(0, 10).split('-').reverse().join('/') : '');

// 'YYYY-MM-DD HH:mm' (API) <-> 'YYYY-MM-DDTHH:mm' (input datetime-local)
export const aInputFechaHora = (valor) => (valor ? valor.replace(' ', 'T').slice(0, 16) : '');
export const aApiFechaHora = (valor) => (valor ? valor.replace('T', ' ').slice(0, 16) : '');

export const mayus = (valor) => (valor || '').toUpperCase();

export const toast = (icon, title, text) =>
  Swal.fire({
    icon,
    title,
    text,
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 3500,
    didOpen: (t) => {
      t.style.zIndex = 9999;
      // Por encima de un modal de MUI abierto (z-index 1300).
      Swal.getContainer().style.zIndex = 2000;
    },
  });

// z-index por encima de los Dialog de MUI (1300) para que el mensaje no quede detrás del modal.
export const errorAlerta = (error) =>
  Swal.fire({
    icon: 'error',
    title: 'No se pudo completar',
    text: error.message || String(error),
    didOpen: () => {
      Swal.getContainer().style.zIndex = 2000;
    },
  });

export const descargar = async (endpoint, nombre) => {
  try {
    const url = await api.descargarArchivo(endpoint);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (error) {
    errorAlerta(error);
  }
};
