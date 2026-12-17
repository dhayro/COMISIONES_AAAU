// Contadores de la campana de la barra superior. Cada campana es independiente.
import { useCallback, useEffect, useState } from 'react';
import api from 'services/api';
import { calcularVencimientoRendicion, diasHabilesRespectoHoy } from 'utils/vencimientoRendicion';

// Mismos estados que la pantalla de Vencimientos (formatos con comisión terminada que deben rendirse)
const ESTADOS_PENDIENTES_RENDICION = ['EMITIDO', 'ENVIADO', 'PAGADO', 'RINDIENDO'];
const ESTADOS_SIN_SIAF = ['EMITIDO', 'ENVIADO'];
const INTERVALO_MS = 5 * 60 * 1000;

const hoyIso = () => new Date().toLocaleDateString('en-CA');

export default function useAlertas() {
  const [contadores, setContadores] = useState({ sinSiaf: 0, vencidos: 0, porValidar: 0, observadas: 0 });
  const [detalles, setDetalles] = useState({ observadas: [] });

  const cargar = useCallback(async () => {
    try {
      const [formatosRes, feriadosRes, porValidarRes, observadasRes] = await Promise.all([
        api.obtenerFormatosEmisiones({}),
        api.request('/feriados'),
        api.request('/alertas/comprobantes-por-validar'),
        api.obtenerRendicionesObservadas(),
      ]);
      const formatos = Array.isArray(formatosRes) ? formatosRes : formatosRes.formatos || [];
      const feriados = new Set((feriadosRes.feriados || []).map((f) => f.fecha));
      const hoy = hoyIso();

      const sinSiaf = formatos.filter((f) => !f.numero_siaf && ESTADOS_SIN_SIAF.includes(f.estado_emision)).length;
      const vencidos = formatos.filter(
        (f) =>
          ESTADOS_PENDIENTES_RENDICION.includes(f.estado_emision) &&
          f.fecha_retorno &&
          String(f.fecha_retorno).slice(0, 10) <= hoy &&
          diasHabilesRespectoHoy(calcularVencimientoRendicion(f.fecha_retorno, feriados), feriados) < 0
      ).length;

      setContadores({ sinSiaf, vencidos, porValidar: porValidarRes.total || 0, observadas: observadasRes.total || 0 });
      setDetalles({
        observadas: (observadasRes.filas || []).map(
          (f) => ({
            texto: `${f.numero_comprobante} · S/ ${Number(f.monto || 0).toFixed(2)} · ${f.motivo || f.observacion_rechazo || 'Por corregir'}`,
            ruta: `/gestion/emision-formatos?rendir=${f.formato_id}&comprobante=${f.id}`,
          })
        ),
      });
    } catch (e) {
      // Si falla la consulta, la campana queda con los últimos valores
    }
  }, []);

  useEffect(() => {
    cargar();
    const id = setInterval(cargar, INTERVALO_MS);
    // Otras pantallas (p. ej. al corregir un comprobante observado) avisan para refrescar sin esperar el intervalo
    window.addEventListener('alertas:refrescar', cargar);
    return () => {
      clearInterval(id);
      window.removeEventListener('alertas:refrescar', cargar);
    };
  }, [cargar]);

  return { ...contadores, detalles };
}
