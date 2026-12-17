import Autocomplete from '@mui/material/Autocomplete';
import PropTypes from 'prop-types';
import MDInput from 'components/MDInput';

// Selector único del sistema: con búsqueda y el mismo aspecto en todas las pantallas.
// Solo presenta las opciones. Quién recibe el valor y qué se guarda lo decide cada pantalla.
function AppSelect({
  label,
  options,
  value,
  onChange,
  getOptionLabel,
  isOptionEqualToValue,
  placeholder,
  disabled = false,
  error = false,
  helperText,
  noOptionsText = 'Sin resultados',
  fullWidth = true,
  ...rest
}) {
  return (
    <Autocomplete
      options={options}
      value={value}
      onChange={(_evento, nuevo) => onChange && onChange(nuevo)}
      getOptionLabel={getOptionLabel}
      isOptionEqualToValue={isOptionEqualToValue}
      disabled={disabled}
      fullWidth={fullWidth}
      noOptionsText={noOptionsText}
      renderInput={(params) => (
        <MDInput
          {...params}
          label={label}
          placeholder={placeholder}
          error={error}
          helperText={helperText}
          size="small"
          fullWidth
        />
      )}
      {...rest}
    />
  );
}

AppSelect.propTypes = {
  label: PropTypes.string,
  options: PropTypes.array.isRequired,
  value: PropTypes.any,
  onChange: PropTypes.func,
  getOptionLabel: PropTypes.func,
  isOptionEqualToValue: PropTypes.func,
  placeholder: PropTypes.string,
  disabled: PropTypes.bool,
  error: PropTypes.bool,
  helperText: PropTypes.string,
  noOptionsText: PropTypes.string,
  fullWidth: PropTypes.bool,
};

export default AppSelect;
