import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: { include: ["test/*.test.{js,jsx}"] },
  build: { rollupOptions: { output: { manualChunks(id) {
    if (/node_modules[\/](leaflet|react-leaflet|@react-leaflet)[\/]/.test(id)) return 'maps';
  } } } },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true
      }
    }
  }
});
