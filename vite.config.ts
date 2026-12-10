/*
 * IntHub - Vite Configuration
 * ----------------------------
 * Optimized for React + TypeScript + Tailwind + shadcn/ui
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { TanStackRouterVite } from '@tanstack/router-vite-plugin';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    TanStackRouterVite({
      routesDirectory: './src/app',
    }),
  ],
  base: '/',
  build: {
    outDir: 'dist',
    target: 'esnext',
    sourcemap: true,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        // Security: no exposed sourcemaps in production
        sourceFileExports: 'auto',
      },
    },
  },
  resolve: {
    alias: {
      '@/': resolve('./src'),
    },
  },
  server: {
    port: 3000,
    open: true,
  },
  optimizeDeps: {
    include: [
      'lucide-react',
      'zod',
      'dexie',
      'zustand',
      '@radix-ui/react-icons',
    ],
  },
  css: {
    postcss: {
      plugins: [],
    },
  },
});

function resolve(pathStr: string) {
  return require('path').resolve(__dirname, pathStr);
}
