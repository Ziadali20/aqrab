import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './i18n';
import './index.css';

// Never a blank screen: if the app cannot start, say what broke.
const root = document.getElementById('root')!;
try {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
} catch (err) {
  root.textContent = `Something went wrong: ${err instanceof Error ? err.message : String(err)}`;
}

// The service worker. For now sw.js is the kill switch that removes the old
// caching worker; R9 (offline) brings a real one back.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
