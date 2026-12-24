import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const buildId =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ||
    `${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}`;

  return {
    base: '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'emit-version-json',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: JSON.stringify({buildId, builtAt: Date.now()}),
          });
        },
      },
    ],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      __APP_BUILD_ID__: JSON.stringify(mode === 'development' ? 'dev' : buildId),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      proxy: {
        '/api/lg144/applications': {
          target: env.VITE_CONVEX_SITE_URL || 'https://oceanic-basilisk-216.convex.site',
          changeOrigin: true,
        },
      },
    },
  };
});
