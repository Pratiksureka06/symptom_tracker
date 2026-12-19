import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

/* Earlier versions kept accounts, history and medicines in localStorage.
   Remove whatever is left so no health data lingers in this browser. */
try {
  Object.keys(localStorage)
    .filter((key) => key.startsWith('mediscan_'))
    .forEach((key) => localStorage.removeItem(key));
} catch {
  /* storage unavailable */
}

// Register PWA Service Worker for offline resilience
if ('serviceWorker' in navigator && (import.meta as any).env?.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        console.log('MediScan service worker registered:', reg.scope);
      })
      .catch((err) => {
        console.warn('MediScan service worker failed to register:', err);
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
