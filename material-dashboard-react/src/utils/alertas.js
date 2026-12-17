import Swal from 'sweetalert2';
import { marca } from 'assets/theme/base/tokens';

// Criterio único de mensajes. Solo cambia cómo se ven; cada pantalla decide cuándo mostrar cada uno.
//   exito      -> toast breve arriba a la derecha (se cierra solo)
//   error      -> modal que el usuario debe leer
//   confirmar  -> confirmación antes de una acción. destructiva=true usa rojo y advertencia.

export const exito = (titulo, texto = '') =>
  Swal.fire({
    icon: 'success',
    title: titulo,
    text: texto || undefined,
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 2000,
  });

export const error = (titulo, texto = '') =>
  Swal.fire({
    icon: 'error',
    title: titulo,
    text: texto || undefined,
    confirmButtonColor: marca.primario,
  });

export const confirmar = async ({ titulo, texto = '', textoConfirmar = 'Confirmar', textoCancelar = 'Cancelar', destructiva = false }) => {
  const resultado = await Swal.fire({
    icon: destructiva ? 'warning' : 'question',
    title: titulo,
    text: texto || undefined,
    showCancelButton: true,
    confirmButtonText: textoConfirmar,
    cancelButtonText: textoCancelar,
    confirmButtonColor: destructiva ? marca.peligro : marca.primario,
    cancelButtonColor: marca.neutro,
    reverseButtons: true,
  });
  return resultado.isConfirmed;
};
