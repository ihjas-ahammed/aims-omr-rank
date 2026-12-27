import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { clearAiSettings } from './utils/clearAiSettings';

clearAiSettings();

// After an update, a tab that was already open asks for page files that are gone. Reload it once.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('aims_update_reload') || 0);
  if (Date.now() - last < 30000) return;
  event.preventDefault();
  sessionStorage.setItem('aims_update_reload', String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
