// Select con buscador (Autocomplete de MUI) para reemplazar los TextField select del sistema.
// options: arreglo de { value, label } o de valores simples (números o textos).
// onChange recibe directamente el valor elegido ('' cuando se limpia).
import { useMemo } from 'react';
import PropTypes from 'prop-types';
import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';

const normalizar = (o) => (o !== null && typeof o === 'object' ? o : { value: o, label: String(o) });

function SelectBuscador({ label, value, onChange, options, disableClearable, disabled, size, fullWidth, sx, noOptionsText, ...textFieldProps }) {
  const opciones = useMemo(() => options.map(normalizar), [options]);
  const seleccionada = opciones.find((o) => String(o.value) === String(value ?? '') && value !== '' && value != null) || null;
  return (
    <Autocomplete
      options={opciones}
      value={seleccionada}
      onChange={(_, o) => onChange(o ? o.value : '')}
      getOptionLabel={(o) => o.label ?? ''}
      isOptionEqualToValue={(o, v) => String(o.value) === String(v.value)}
      disableClearable={disableClearable}
      disabled={disabled}
      size={size}
      fullWidth={fullWidth}
      sx={sx}
      noOptionsText={noOptionsText}
      renderInput={(params) => <TextField {...params} label={label} {...textFieldProps} />}
    />
  );
}

SelectBuscador.propTypes = {
  label: PropTypes.node,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func.isRequired,
  options: PropTypes.arrayOf(
    PropTypes.oneOfType([
      PropTypes.string,
      PropTypes.number,
      PropTypes.shape({ value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]), label: PropTypes.string }),
    ])
  ).isRequired,
  disableClearable: PropTypes.bool,
  disabled: PropTypes.bool,
  size: PropTypes.string,
  fullWidth: PropTypes.bool,
  sx: PropTypes.oneOfType([PropTypes.object, PropTypes.array, PropTypes.func]),
  noOptionsText: PropTypes.node,
};

SelectBuscador.defaultProps = {
  label: undefined,
  value: '',
  disableClearable: false,
  disabled: false,
  size: undefined,
  fullWidth: false,
  sx: undefined,
  noOptionsText: 'Sin coincidencias',
};

export default SelectBuscador;
