import React, { useEffect } from 'react';
import { Alert, Chip, IconButton, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip } from '@mui/material';
import Icon from '@mui/material/Icon';
import MDBox from 'components/MDBox';
import MDButton from 'components/MDButton';
import MDTypography from 'components/MDTypography';

const soles = (n) => Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sumar = (filas) => filas.reduce((s, f) => s + (Number(f.monto) || 0), 0);

// Días entre desde y hasta, ambos incluidos (p. ej. 26 al 27 = 2 días). Sin hasta válido, es 1 día.
const diasEntre = (desde, hasta) => {
  if (!desde) return [];
  if (!hasta || hasta < desde) return [desde];
  const dias = [];
  const d = new Date(`${desde}T00:00:00Z`);
  const fin = new Date(`${hasta}T00:00:00Z`);
  while (d <= fin) {
    dias.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dias;
};

// Reparto automático: el monto se divide por igual entre los días; el último día absorbe el redondeo.
export const repartirPorNoches = (monto, desde, hasta) => {
  const dias = diasEntre(desde, hasta);
  const total = Number(monto) || 0;
  if (dias.length === 0 || total <= 0) return [];
  const parte = Math.floor((total / dias.length) * 100) / 100;
  return dias.map((dia, i) => ({
    dia,
    monto: i === dias.length - 1 ? Number((total - parte * (dias.length - 1)).toFixed(2)) : parte,
  }));
};

// Reparto por día de un comprobante (hospedaje). Se calcula solo desde las fechas de hospedaje; también se puede escribir a mano.
// Props: monto, valor (lista {dia, monto}), onChange(lista), desde, hasta, onFechas({desde, hasta}), titulo
function RepartoViatico({ monto, valor = [], onChange, desde = '', hasta = '', onFechas, titulo = 'Reparto por día (hospedaje)' }) {
  const total = Number(monto) || 0;
  const suma = sumar(valor);
  const cuadra = valor.length === 0 || Math.abs(suma - total) < 0.005;

  // Al cambiar monto o fechas, recalcular por noches si hay fechas
  useEffect(() => {
    if (!desde) return;
    onChange(repartirPorNoches(total, desde, hasta));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, desde, hasta]);

  const actualizarFila = (i, cambios) => onChange(valor.map((f, j) => (j === i ? { ...f, ...cambios } : f)));
  const quitarFila = (i) => onChange(valor.filter((_, j) => j !== i));
  const agregarFila = () => {
    const ultimo = valor[valor.length - 1]?.dia || desde || '';
    onChange([...valor, { dia: ultimo, monto: 0 }]);
  };

  return (
    <MDBox sx={{ border: '1px solid #dfe3ea', borderRadius: 2, p: 1.5, bgcolor: '#fafbfd' }}>
      <MDTypography variant="button" fontWeight="bold">{titulo}</MDTypography>
      <MDTypography variant="caption" color="text" display="block" mb={1}>
        Ponga la fecha de inicio y fin del hospedaje: el monto se reparte por igual entre esos días (ambos cuentan). Puede cambiar el monto de cada día; la suma debe igualar el total.
      </MDTypography>

      {onFechas && (
        <MDBox display="flex" gap={1} mb={1} flexWrap="wrap">
          <TextField size="small" type="date" label="Check-in (desde)" value={desde} InputLabelProps={{ shrink: true }}
            onChange={(e) => onFechas({ desde: e.target.value, hasta })} />
          <TextField size="small" type="date" label="Check-out (hasta)" value={hasta} InputLabelProps={{ shrink: true }}
            onChange={(e) => onFechas({ desde, hasta: e.target.value })} />
          {desde && valor.length > 0 && (
            <MDTypography variant="caption" color="text" sx={{ alignSelf: 'center' }}>
              {valor.length} día(s): S/ {soles(valor[0].monto)} por día por defecto (se recalcula al cambiar las fechas)
            </MDTypography>
          )}
        </MDBox>
      )}

      {valor.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Día</TableCell>
              <TableCell align="right">Monto</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {valor.map((f, i) => (
              <TableRow key={i}>
                <TableCell>
                  <TextField size="small" type="date" value={f.dia || ''} InputLabelProps={{ shrink: true }}
                    onChange={(e) => actualizarFila(i, { dia: e.target.value })} />
                </TableCell>
                <TableCell align="right">
                  <TextField size="small" type="number" value={f.monto ?? ''} inputProps={{ step: '0.01', min: '0', style: { textAlign: 'right' } }}
                    onChange={(e) => actualizarFila(i, { monto: e.target.value === '' ? '' : Number(e.target.value) })} sx={{ width: 120 }} />
                </TableCell>
                <TableCell>
                  <Tooltip title="Quitar día">
                    <IconButton size="small" onClick={() => quitarFila(i)}><Icon fontSize="small">close</Icon></IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <MDBox display="flex" justifyContent="space-between" alignItems="center" mt={1} flexWrap="wrap" gap={1}>
        <MDButton size="small" variant="text" color="info" onClick={agregarFila}>+ Agregar día</MDButton>
        {valor.length === 0 ? (
          <Chip size="small" variant="outlined" label="Sin reparto: se usa la fecha del comprobante" />
        ) : (
          <Chip size="small" color={cuadra ? 'success' : 'error'} label={`Suma S/ ${soles(suma)} de S/ ${soles(total)}`} />
        )}
      </MDBox>
      {!cuadra && valor.length > 0 && (
        <Alert severity="error" sx={{ mt: 1 }}>La suma de los días debe ser igual al monto del comprobante.</Alert>
      )}
    </MDBox>
  );
}

export const repartoCuadra = (monto, valor) => !valor || valor.length === 0 || Math.abs(sumar(valor) - (Number(monto) || 0)) < 0.005;

export default RepartoViatico;
