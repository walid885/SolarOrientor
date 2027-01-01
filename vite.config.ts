import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

// The whole app (engine included) is precached by the service worker, so after
// the first visit it runs with no internet connection at all.
// `--mode demo` serves over HTTPS (self-signed) so phones on the LAN get GPS and compass access.
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode === 'demo' ? [basicSsl()] : []),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'SolarOrientor',
        short_name: 'SolarOrientor',
        description: 'Find the best orientation for solar panels — works offline.',
        theme_color: '#f47230',
        background_color: '#f9f9f9',
        display: 'standalone',
        start_url: '.',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'] },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));
