import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig({
  plugins: [react(), basicSsl()],
  server: {
    https: true,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      '/ai':  { target: 'http://localhost:8000', changeOrigin: true, rewrite: path => path.replace(/^\/ai/, '') },
      '/uploads': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
});
