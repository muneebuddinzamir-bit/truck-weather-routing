import { createTheme } from '@mui/material/styles'

const INK = '#12212c'

export const theme = createTheme({
  palette: {
    primary: { main: '#12324a' },
    text: { primary: INK, secondary: '#52616c' },
    background: { default: '#eef1f2', paper: '#ffffff' },
    divider: '#d9dfe2',
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: '"Overpass Variable", system-ui, sans-serif',
    h1: { fontSize: '1.25rem', fontWeight: 750, letterSpacing: '-0.01em' },
    h2: { fontSize: '1rem', fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 650 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: { height: '100%' },
        body: { minHeight: '100%', fontVariantNumeric: 'tabular-nums' },
        '.maplibregl-map': { font: 'inherit' },
        '.maplibregl-ctrl-top-left': { maxWidth: 'calc(100% - 52px)' }, // keeps the credits off the zoom buttons
        '.maplibregl-popup-content': { padding: '12px 14px', borderRadius: 8, color: INK },
      },
    },
    MuiButton: { defaultProps: { disableElevation: true } },
  },
})
