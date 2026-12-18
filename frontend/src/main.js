import { createRoot } from 'react-dom/client';
import App from './App.js';
import './index.css';

// Ensure any legacy dev service worker from earlier builds does not intercept dev routes
if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((reg) => {
      reg.unregister().catch(() => {});
    });
  }).catch(() => {});
}

createRoot(document.getElementById('root')).render(<App />);
