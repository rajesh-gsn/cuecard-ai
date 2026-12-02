import { cpSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function copyExtensionAssetsPlugin(): Plugin {
  return {
    name: 'copy-extension-assets',
    closeBundle() {
      const srcDir = path.resolve(__dirname, 'extension');
      const outDir = path.resolve(__dirname, 'dist-extension');
      if (existsSync(srcDir)) {
        mkdirSync(outDir, { recursive: true });
        cpSync(srcDir, outDir, { recursive: true });
      }
      const iconsDir = path.resolve(__dirname, 'public/icons');
      if (existsSync(iconsDir)) {
        cpSync(iconsDir, path.join(outDir, 'icons'), { recursive: true });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const isExtension = mode === 'extension';
  return {
    base: isExtension ? './' : '/',
    plugins: [react(), tailwindcss(), ...(isExtension ? [copyExtensionAssetsPlugin()] : [])],
    build: {
      outDir: isExtension ? 'dist-extension' : 'dist',
      emptyOutDir: true,
    },
    server: {
      port: 5173,
      proxy: {
        '/api': 'http://localhost:8787',
        '/health': 'http://localhost:8787',
        '/pay': 'http://localhost:8787',
      },
    },
  };
});
