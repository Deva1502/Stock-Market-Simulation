import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, CssBaseline } from '@mui/material';
import App from './App.tsx';
import { theme } from './theme.ts';
import { TradingProvider } from './context/TradingContext.tsx';
import './main.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <TradingProvider>
        <App />
      </TradingProvider>
    </ThemeProvider>
  </StrictMode>,
);
