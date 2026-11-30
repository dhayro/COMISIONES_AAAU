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

// Material Dashboard 2 React helper functions
import pxToRem from 'assets/theme/functions/pxToRem';

const dialogActions = {
  styleOverrides: {
    root: {
      padding: `${pxToRem(16)} ${pxToRem(24)}`,
      borderTop: '1px solid #e0e0e0',
      gap: pxToRem(8),
      backgroundColor: '#fafafa',
      '& > :only-child': { marginLeft: 'auto' },
      '& > :not(:only-child):first-of-type': { marginRight: 'auto' },
    },
  },
};

export default dialogActions;
