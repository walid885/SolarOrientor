import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { isNativeApp } from './data/projects';
import './styles.css';

// Web: precache the app so it opens and works with no internet connection.
// Native app: the files are already inside the APK, so no service worker is needed.
if (!isNativeApp()) registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
