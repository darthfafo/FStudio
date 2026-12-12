import { defineConfig } from 'vite';

// base relativa: el sitio armado (dist/) funciona en cualquier carpeta o dominio, incluso GitHub Pages.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
});
