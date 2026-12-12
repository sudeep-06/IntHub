import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createApp } from './app';
import { WEB_SHELL_CSP } from './middleware/security';
import { loadEnv, requireDatabaseUrl } from './config/env';

const env = loadEnv();
requireDatabaseUrl(env);

const { app, log, close } = createApp({ env });

// One process serves the API and the built web app, so the platform runs as a normal web server.
const webDist = resolve(import.meta.dirname, '../../web/dist');
if (existsSync(webDist)) {
  // Web-shell responses need a browser-viable CSP (same-origin API fetches);
  // /api keeps the strict JSON helmet policy from securityHeaders().
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api')) res.setHeader('Content-Security-Policy', WEB_SHELL_CSP);
    next();
  });
  app.use(express.static(webDist, { index: 'index.html' }));
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(resolve(webDist, 'index.html'));
  });
} else {
  app.get('/', (_req: Request, res: Response) => {
    res.type('text/plain').send('IntHub API is running. Build the web app with pnpm build to serve it here.');
  });
}

const server = app.listen(env.port, env.host, () => {
  log.info({ port: env.port, host: env.host }, `IntHub API listening on http://${env.host}:${env.port}`);
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.close(async () => {
      await close();
      process.exit(0);
    });
  });
}
