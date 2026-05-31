import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/kit.css';
import App from './App';

// Sentry error monitoring — active only when VITE_SENTRY_DSN is set.
// Configure in .env for production builds; leave unset in development and test.
import * as Sentry from '@sentry/react';
if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({ dsn: import.meta.env.VITE_SENTRY_DSN, tracesSampleRate: 0.1 });
}

const savedTheme = localStorage.getItem('cw-theme') || 'dark';
if (savedTheme === 'light') {
  document.documentElement.dataset.theme = 'light';
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
