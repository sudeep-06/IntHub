import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const DEV_CSP = [
  "default-src 'self'",
  // Vite injects inline module scripts for HMR in dev only.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' ws: http://localhost:* https://qmxtumfkhlovhrsajjqy.supabase.co",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const PROD_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // Job providers are fetched server-side (P1 ingestion); the browser only talks to our API.
  "connect-src 'self' https://qmxtumfkhlovhrsajjqy.supabase.co",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "child-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "manifest-src 'self'",
  "media-src 'none'",
  "upgrade-insecure-requests",
].join('; ');

function securityHeaders() {
  const set = (res: { setHeader: (k: string, v: string) => void }, csp: string) => {
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    );
  };
  return {
    name: 'inthub-security-headers',
    configureServer(server: { middlewares: { use: (fn: (req: unknown, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((_req: unknown, res: unknown, next: () => void) => {
        const response = res as { setHeader: (k: string, v: string) => void };
        set(response, DEV_CSP);
        next();
      });
    },
    configurePreviewServer(server: { middlewares: { use: (fn: (req: unknown, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((_req: unknown, res: unknown, next: () => void) => {
        const response = res as { setHeader: (k: string, v: string) => void };
        set(response, PROD_CSP);
        next();
      });
    },
    apply: 'serve',
    enforce: 'pre',
  } as Plugin;
}

export default defineConfig({
  plugins: [react(), securityHeaders()] as never[],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // The API runs on 4000 in development; the browser talks to it through this proxy so the
  // session cookie stays first-party.
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:4000' } },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:4000' } },
  },
  build: { target: 'es2022', sourcemap: false },
});