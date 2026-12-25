import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './i18n';
import './index.css';
import { markLoaded } from './lib/context';
import { useAppStore } from './store/useAppStore';

// Errors and speed (R11, 25 Dec 2026). Errors are counted with their message
// and where they came from, never with anything the user logged.
window.addEventListener('error', (e) => {
  const where = e.filename ? `${e.filename.split('/').pop()}:${e.lineno}` : 'window';
  useAppStore.getState().trackError(String(e.message || 'error'), where);
});
window.addEventListener('unhandledrejection', (e) => {
  const r: unknown = e.reason;
  useAppStore.getState().trackError(r instanceof Error ? r.message : String(r), 'promise');
});

// Never a blank screen: if the app cannot start, say what broke.
const root = document.getElementById('root')!;
try {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  // The first screen is drawn on the next frame: that is the load time.
  requestAnimationFrame(() => markLoaded(performance.now()));
} catch (err) {
  root.textContent = `Something went wrong: ${err instanceof Error ? err.message : String(err)}`;
  useAppStore.getState().trackError(err instanceof Error ? err.message : String(err), 'startup');
}

// The service worker. For now sw.js is the kill switch that removes the old
// caching worker; R9 (offline) brings a real one back.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
