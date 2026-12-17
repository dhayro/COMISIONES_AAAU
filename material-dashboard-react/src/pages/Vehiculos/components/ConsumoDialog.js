import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  InputAdornment,
  TextField,
} from '@mui/material';
import LocalGasStationIcon from '@mui/icons-material/LocalGasStation';
import OpacityIcon from '@mui/icons-material/Opacity';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import MDBox from 'components/MDBox';
import AppButton from 'components/AppButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import MDTypography from 'components/MDTypography';
import api from 'services/api';
import { dmy, errorAlerta, mayus } from './comunes';

const decimal = (v) => v.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
const redondear = (n, d) => String(Math.round(n * 10 ** d) / 10 ** d);

// Vale de crédito del grifo (opción B, sin PECOSA): el chofer o administración registran el N° y la fecha
// del vale de crédito y, por producto, los galones despachados y el precio unitario o el monto total
// (lo que se escriba primero calcula lo otro). Con esto salen los Anexos 7 y 8 y la relación de vales.
function ConsumoDialog({ abierto, papeletaId, onCerrar, onGuardado }) {
  const [papeleta, setPapeleta] = useState(null);
  const [credito, setCredito] = useState({ numero: '', fecha: '' });
  const [filas, setFilas] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [intento, setIntento] = useState(false);

  useEffect(() => {
    if (!abierto || !papeletaId) return undefined;
    let vigente = true;
    setPapeleta(null);
    setIntento(false);
    api
      .obtenerPapeleta(papeletaId)
      .then((p) => {
        if (!vigente) return;
        setPapeleta(p);
        setCredito({ numero: p.vale.comprobante_numero || '', fecha: p.vale.comprobante_fecha || p.vale.fecha });
        setFilas(
          p.vale.detalles.map((d) => ({
            ...d,
            cantidad: String(Number(d.cantidad)),
            precio: d.precio_unitario != null ? String(Number(d.precio_unitario)) : '',
            monto: d.sub_total != null ? Number(d.sub_total).toFixed(2) : '',
            base: d.sub_total != null ? 'monto' : 'precio', // qué escribió el usuario (el otro se calcula)
          }))
        );
      })
      .catch((e) => vigente && errorAlerta(e));
    return () => {
      vigente = false;
    };
  }, [abierto, papeletaId]);

  // Al cambiar un campo se recalcula el otro con la cantidad vigente.
  const cambiar = (i, campo, valor) =>
    setFilas((fs) =>
      fs.map((f, j) => {
        if (j !== i) return f;
        const n = { ...f, [campo]: decimal(valor) };
        if (campo === 'precio') n.base = 'precio';
        if (campo === 'monto') n.base = 'monto';
        const cant = Number(n.cantidad);
        if (n.base === 'precio') n.monto = n.precio !== '' && cant > 0 ? (cant * Number(n.precio)).toFixed(2) : '';
        else n.precio = n.monto !== '' && cant > 0 ? redondear(Number(n.monto) / cant, 4) : '';
        return n;
      })
    );

  const filaMal = (f) => !(Number(f.cantidad) > 0) || (f.base === 'monto' ? f.monto === '' : f.precio === '');
  const faltaCredito = !credito.numero.trim() || !credito.fecha;
  const total = filas.reduce((a, f) => a + (Number(f.monto) || 0), 0);

  const guardar = async () => {
    setIntento(true);
    if (faltaCredito || filas.some(filaMal)) return;
    setGuardando(true);
    try {
      const r = await api.registrarConsumoVale(papeletaId, {
        comprobante_numero: credito.numero.trim(),
        comprobante_fecha: credito.fecha,
        detalles: filas.map((f) =>
          f.base === 'monto'
            ? { id: f.id, cantidad: Number(f.cantidad), monto: Number(f.monto) }
            : { id: f.id, cantidad: Number(f.cantidad), precio_unitario: Number(f.precio) }
        ),
      });
      onGuardado(papeletaId, r.mensaje === 'Consumo registrado' ? 'Vale de crédito registrado' : r.mensaje);
    } catch (error) {
      errorAlerta(error);
    } finally {
      setGuardando(false);
    }
  };

  const vale = papeleta?.vale;

  const pantallaPequena = useMediaQuery('(max-width:600px)');
  return (
    <Dialog fullScreen={pantallaPequena} open={abierto} onClose={(e, motivo) => motivo !== 'backdropClick' && onCerrar()} maxWidth="md" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>
        <MDBox display="flex" alignItems="center" gap={1.5}>
          <MDBox display="flex" alignItems="center" justifyContent="center" width={42} height={42} borderRadius="lg" sx={{ bgcolor: '#f3e5f5', color: '#8e24aa' }}>
            <ReceiptLongIcon />
          </MDBox>
          <MDBox>
            <MDTypography variant="h6" lineHeight={1.2}>
              Vale de crédito del grifo
            </MDTypography>
            {vale && (
              <MDTypography variant="caption" color="text">
                Vale de suministro {vale.numero} · {dmy(vale.fecha)} · {papeleta.placa} · {papeleta.chofer_nombre}
              </MDTypography>
            )}
          </MDBox>
        </MDBox>
      </DialogTitle>
      <DialogContent>
        {!vale ? (
          <CircularProgress sx={{ m: 3 }} />
        ) : (
          <Grid container spacing={2} sx={{ pt: 1 }}>
            <Grid item xs={12}>
              <MDTypography variant="caption" color="text">
                Copie los datos del vale de crédito que entregó el grifo ({vale.proveedor_nombre}). En cada producto escriba el{' '}
                <b>precio por unidad</b> o el <b>monto total en soles</b>: el otro se calcula solo.
              </MDTypography>
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="N° del vale de crédito"
                required
                autoFocus
                value={credito.numero}
                onChange={(e) => setCredito({ ...credito, numero: e.target.value })}
                onBlur={(e) => setCredito({ ...credito, numero: mayus(e.target.value) })}
                error={intento && !credito.numero.trim()}
                helperText={intento && !credito.numero.trim() ? 'Indique el número impreso en el vale del grifo' : 'El número impreso en el vale del grifo'}
                fullWidth
                size="small"
              />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField
                label="Fecha del vale de crédito"
                required
                type="date"
                value={credito.fecha}
                onChange={(e) => setCredito({ ...credito, fecha: e.target.value })}
                error={intento && !credito.fecha}
                InputLabelProps={{ shrink: true }}
                fullWidth
                size="small"
              />
            </Grid>

            <Grid item xs={12}>
              {filas.map((f, i) => {
                const lub = f.tipo === 'LUBRICANTE' || /ACEITE|GRASA|REFRIGER|HIDRAUL|FRENO/i.test(f.combustible_nombre);
                const unidad = (f.unidad_medida || '').toLowerCase();
                const mal = intento && filaMal(f);
                return (
                  <MDBox
                    key={f.id}
                    display="flex"
                    flexWrap="wrap"
                    alignItems="center"
                    gap={1.5}
                    p={1.5}
                    mb={1}
                    borderRadius="lg"
                    sx={{ border: `1px solid ${mal ? '#f44335' : '#e3e6ea'}` }}
                  >
                    <MDBox
                      display="flex"
                      alignItems="center"
                      justifyContent="center"
                      width={38}
                      height={38}
                      borderRadius="50%"
                      sx={{ bgcolor: lub ? '#fff3e0' : '#e3f2fd', color: lub ? '#ef6c00' : '#1976d2', flexShrink: 0 }}
                    >
                      {lub ? <OpacityIcon fontSize="small" /> : <LocalGasStationIcon fontSize="small" />}
                    </MDBox>
                    <MDBox flex="1 1 150px" minWidth={140}>
                      <MDTypography variant="button" fontWeight="bold" display="block" lineHeight={1.2}>
                        {f.combustible_nombre}
                      </MDTypography>
                      {f.detalle && (
                        <MDTypography variant="caption" color="text">
                          {f.detalle}
                        </MDTypography>
                      )}
                    </MDBox>
                    <TextField
                      label="Cantidad"
                      value={f.cantidad}
                      onChange={(e) => cambiar(i, 'cantidad', e.target.value)}
                      error={intento && !(Number(f.cantidad) > 0)}
                      size="small"
                      inputProps={{ inputMode: 'decimal', style: { textAlign: 'right' } }}
                      InputProps={{ endAdornment: <InputAdornment position="end">{unidad}</InputAdornment> }}
                      sx={{ width: 140 }}
                    />
                    <TextField
                      label={`Precio por ${unidad || 'unidad'}`}
                      value={f.precio}
                      onChange={(e) => cambiar(i, 'precio', e.target.value)}
                      error={mal && f.base === 'precio'}
                      size="small"
                      inputProps={{ inputMode: 'decimal', style: { textAlign: 'right' } }}
                      InputProps={{ startAdornment: <InputAdornment position="start">S/</InputAdornment> }}
                      sx={{ width: 150, '& input': { fontWeight: f.base === 'precio' ? 600 : 400 } }}
                      helperText={f.base === 'monto' && f.precio !== '' ? 'calculado' : ' '}
                    />
                    <TextField
                      label="Monto total"
                      value={f.monto}
                      onChange={(e) => cambiar(i, 'monto', e.target.value)}
                      error={mal && f.base === 'monto'}
                      size="small"
                      inputProps={{ inputMode: 'decimal', style: { textAlign: 'right' } }}
                      InputProps={{ startAdornment: <InputAdornment position="start">S/</InputAdornment> }}
                      sx={{ width: 150, '& input': { fontWeight: f.base === 'monto' ? 600 : 400 } }}
                      helperText={f.base === 'precio' && f.monto !== '' ? 'calculado' : ' '}
                    />
                  </MDBox>
                );
              })}
              <MDBox display="flex" justifyContent="flex-end" alignItems="center" gap={1} mt={1}>
                {vale.comprobante_numero && <Chip size="small" color="success" variant="outlined" label="Ya registrado: puede corregirlo" />}
                <MDTypography variant="button" fontWeight="bold">
                  Total del vale de crédito: S/ {total.toFixed(2)}
                </MDTypography>
              </MDBox>
              {intento && filas.some(filaMal) && (
                <MDTypography variant="caption" color="error" display="block" textAlign="right">
                  Cada producto necesita su cantidad y el precio o el monto.
                </MDTypography>
              )}
            </Grid>
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        <AppButton variante="fantasma" onClick={onCerrar} disabled={guardando}>
          Regresar
        </AppButton>
        <AppButton variante="primario" onClick={guardar} disabled={guardando || !vale}>
          Guardar vale de crédito
        </AppButton>
      </DialogActions>
    </Dialog>
  );
}

ConsumoDialog.propTypes = {
  abierto: PropTypes.bool.isRequired,
  papeletaId: PropTypes.number,
  onCerrar: PropTypes.func.isRequired,
  onGuardado: PropTypes.func.isRequired,
};

ConsumoDialog.defaultProps = { papeletaId: null };

export default ConsumoDialog;
