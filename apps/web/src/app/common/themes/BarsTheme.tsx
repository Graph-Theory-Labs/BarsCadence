'use strict';

import createTheme from "@mui/material/styles/createTheme";

export const BarsBaseTheme = createTheme({
    typography: {
        fontFamily: [
            'Roobert'
        ].join(','),

    },
    components: {
        // Name of the component ⚛️
        MuiButtonBase: {
            defaultProps: {
                // The props to apply
                disableRipple: true, // No more ripple, on the whole application 💣!
            },
        },
        MuiModal: {
            styleOverrides: {
                backdrop: {
                    background: 'rgba(33, 33, 33, 0.90)',
                    backdropFilter: 'blur(5px)'
                },
                root: {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                },
            }
        }
    },
    /* transitions: {
        // So we have `transition: none;` everywhere
        create: () => 'none',
    }, */
});
