import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv, transformWithOxc } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, ['VITE_', 'DISABLE_HMR']);
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5000';
  const disableHmr = env.DISABLE_HMR === 'true';

  return {
    root: __dirname,
    publicDir: path.resolve(__dirname, 'public'),
    plugins: [
      {
        name: 'jsx-in-js',
        enforce: 'pre',
        async transform(code, id) {
          const cleanId = id.split('?')[0];
          if (/\/frontend\/src\/.*\.js$/.test(cleanId) && /<[A-Za-z>!]/.test(code)) {
            return transformWithOxc(code, cleanId, {
              lang: 'jsx',
              jsx: { runtime: 'automatic' },
            });
          }
          return null;
        },
      },
      react({ include: /\.(js|jsx)$/ }),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Phidim Cinema Hall',
          short_name: 'PhidimCinema',
          description:
            'Phidim Cinema Hall, Panchthar — interactive 3D cinema seat selection and Nepali movie ticket booking.',
          theme_color: '#07080D',
          background_color: '#07080D',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'three'],
    },
    resolve: {
      dedupe: ['react', 'react-dom', 'three'],
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    build: {
      outDir: path.resolve(__dirname, 'dist'),
      emptyOutDir: true,
    },
    server: {
      hmr: !disableHmr,
      watch: disableHmr ? null : {},
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
        '/socket.io': {
          target: apiProxyTarget,
          ws: true,
          changeOrigin: true,
        },
      },
    },
  };
});
