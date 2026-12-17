/**
=========================================================
* Material Dashboard 2 React - v2.2.0
=========================================================

* Product Page: https://www.creative-tim.com/product/material-dashboard-react
* Copyright 2023 Creative Tim (https://www.creative-tim.com)

Coded by www.creative-tim.com

 =========================================================

* The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
*/

import { useState, useEffect } from 'react';

// react-router components
import { useLocation, Link, useNavigate } from 'react-router-dom';

// prop-types is a library for typechecking of props.
import PropTypes from 'prop-types';

// @material-ui core components
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import Icon from '@mui/material/Icon';
import Badge from '@mui/material/Badge';
import MenuItem from '@mui/material/MenuItem';
import Divider from '@mui/material/Divider';

// Material Dashboard 2 React components
import MDBox from 'components/MDBox';

// Material Dashboard 2 React example components
import Breadcrumbs from 'examples/Breadcrumbs';
import SelectBuscador from 'components/SelectBuscador';
import { useAuth } from 'context/AuthContext';
import useAlertas from 'examples/Navbars/DashboardNavbar/useAlertas';

// Custom styles for DashboardNavbar
import {
  navbar,
  navbarContainer,
  navbarRow,
  navbarIconButton,
  navbarMobileMenu,
} from 'examples/Navbars/DashboardNavbar/styles';

// Material Dashboard 2 React context
import {
  useMaterialUIController,
  setTransparentNavbar,
  setMiniSidenav,
} from 'context';

// Campana con contador. Al abrirla muestra el pendiente y lleva a su pantalla.
function CampanaAlerta({ icono, titulo, cantidad, textoFila, onIr, onIrDetalle, iconsStyle, detalles = [] }) {
  const [ancla, setAncla] = useState(null);
  return (
    <>
      <IconButton
        size="small"
        disableRipple
        color="inherit"
        sx={navbarIconButton}
        aria-label={titulo}
        onClick={(e) => setAncla(e.currentTarget)}
      >
        <Badge badgeContent={cantidad} color={cantidad > 0 ? 'error' : 'default'} max={99}>
          <Icon sx={iconsStyle}>{icono}</Icon>
        </Badge>
      </IconButton>
      <Menu anchorEl={ancla} open={Boolean(ancla)} onClose={() => setAncla(null)} sx={{ mt: 2 }}>
        {detalles.slice(0, 5).map((d, i) => {
          const texto = typeof d === 'string' ? d : d.texto;
          const ruta = typeof d === 'string' ? null : d.ruta;
          return (
            <MenuItem
              key={i}
              disabled={!ruta}
              onClick={ruta ? () => { setAncla(null); onIrDetalle(ruta); } : undefined}
              sx={{ whiteSpace: 'normal', maxWidth: 420, fontSize: '0.8rem' }}
            >
              {texto}
            </MenuItem>
          );
        })}
        {detalles.length > 5 && (
          <MenuItem disabled sx={{ fontSize: '0.8rem' }}>
            y {detalles.length - 5} más…
          </MenuItem>
        )}
        {detalles.length > 0 && <Divider />}
        <MenuItem
          onClick={() => {
            setAncla(null);
            onIr();
          }}
        >
          {cantidad > 0 ? textoFila(cantidad) : `Sin pendientes: ${titulo.toLowerCase()}`}
        </MenuItem>
      </Menu>
    </>
  );
}

function DashboardNavbar({ absolute, light, isMini }) {
  const { usuario, cambiarAmbito } = useAuth();
  const [navbarType, setNavbarType] = useState();
  const [controller, dispatch] = useMaterialUIController();
  const { miniSidenav, transparentNavbar, fixedNavbar, darkMode } = controller;
  const navigate = useNavigate();
  const { detalles: detallesAlertas, ...contadores } = useAlertas();
  const route = useLocation().pathname.split('/').slice(1);

  useEffect(() => {
    // Setting the navbar type
    if (fixedNavbar) {
      setNavbarType('sticky');
    } else {
      setNavbarType('static');
    }

    // A function that sets the transparent state of the navbar.
    function handleTransparentNavbar() {
      setTransparentNavbar(dispatch, (fixedNavbar && window.scrollY === 0) || !fixedNavbar);
    }

    /** 
     The event listener that's calling the handleTransparentNavbar function when 
     scrolling the window.
    */
    window.addEventListener('scroll', handleTransparentNavbar);

    // Call the handleTransparentNavbar function to set the state with the initial value.
    handleTransparentNavbar();

    // Remove event listener on cleanup
    return () => window.removeEventListener('scroll', handleTransparentNavbar);
  }, [dispatch, fixedNavbar]);

  const handleMiniSidenav = () => setMiniSidenav(dispatch, !miniSidenav);

  // Una campana por pendiente: cada una lleva a su pantalla
  const campanas = [
    { clave: 'sinSiaf', icono: 'pending_actions', titulo: 'Formatos sin SIAF', ruta: '/gestion/emision-formatos', texto: (n) => `${n} formato(s) sin SIAF` },
    { clave: 'vencidos', icono: 'schedule', titulo: 'Rendiciones vencidas', ruta: '/seguimiento/vencimientos', texto: (n) => `${n} rendición(es) vencida(s)` },
    { clave: 'porValidar', icono: 'fact_check', titulo: 'Comprobantes por validar', ruta: '/gestion/validar-comprobante', texto: (n) => `${n} comprobante(s) por validar` },
    { clave: 'observadas', icono: 'report_problem', titulo: 'Comprobantes por corregir', ruta: '/gestion/emision-formatos', texto: (n) => `${n} comprobante(s) por corregir` },
  ];

  // Styles for the navbar icons
  const iconsStyle = ({ palette: { dark, white, text }, functions: { rgba } }) => ({
    color: () => {
      let colorValue = light || darkMode ? white.main : dark.main;

      if (transparentNavbar && !light) {
        colorValue = darkMode ? rgba(text.main, 0.6) : text.main;
      }

      return colorValue;
    },
  });

  return (
    <AppBar
      position={absolute ? 'absolute' : navbarType}
      color="inherit"
      sx={(theme) => navbar(theme, { transparentNavbar, absolute, light, darkMode })}
    >
      <Toolbar sx={(theme) => navbarContainer(theme)}>
        <MDBox color="inherit" mb={{ xs: 1, md: 0 }} sx={(theme) => navbarRow(theme, { isMini })}>
          <Breadcrumbs icon="home" title={route[route.length - 1]} route={route} light={light} />
        </MDBox>
        {isMini ? null : (
          <MDBox sx={(theme) => navbarRow(theme, { isMini })}>
            {usuario?.ambitos?.length > 1 && (
              <MDBox pr={1} sx={{ minWidth: 230 }}>
                <SelectBuscador
                  size="small"
                  label="Ámbito de trabajo"
                  value={usuario.ambito_id}
                  onChange={(v) => v && cambiarAmbito(v)}
                  options={usuario.ambitos.map((a) => ({ value: a.id, label: a.nombre_corto }))}
                  disableClearable
                  fullWidth
                />
              </MDBox>
            )}
            <MDBox color={light ? 'white' : 'inherit'}>
              <Link to="/perfil">
                <IconButton sx={navbarIconButton} size="small" disableRipple aria-label="Mi perfil">
                  <Icon sx={iconsStyle}>account_circle</Icon>
                </IconButton>
              </Link>
              <IconButton
                size="small"
                disableRipple
                color="inherit"
                sx={navbarMobileMenu}
                onClick={handleMiniSidenav}
              >
                <Icon sx={iconsStyle} fontSize="medium">
                  {miniSidenav ? 'menu_open' : 'menu'}
                </Icon>
              </IconButton>
              {campanas.map((c) => (
                <CampanaAlerta
                  key={c.clave}
                  icono={c.icono}
                  titulo={c.titulo}
                  cantidad={contadores[c.clave]}
                  textoFila={c.texto}
                  onIr={() => navigate(c.ruta)}
                  onIrDetalle={(ruta) => navigate(ruta)}
                  iconsStyle={iconsStyle}
                  detalles={detallesAlertas[c.clave] || []}
                />
              ))}
            </MDBox>
          </MDBox>
        )}
      </Toolbar>
    </AppBar>
  );
}

// Setting default values for the props of DashboardNavbar
DashboardNavbar.defaultProps = {
  absolute: false,
  light: false,
  isMini: false,
};

// Typechecking props for the DashboardNavbar
DashboardNavbar.propTypes = {
  absolute: PropTypes.bool,
  light: PropTypes.bool,
  isMini: PropTypes.bool,
};

export default DashboardNavbar;
