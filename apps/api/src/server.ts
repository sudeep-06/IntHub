import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express from 'express';
import { createApp } from './app';
import { env } from './env';

const app = createApp();

// One process serves the API and the built web app, so the platform runs as a normal web server.
const webDist = resolve(import.meta.dirname, '../../web/dist');
if (existsSync(webDist)) {
  app.use(express.static(webDist, { index: 'index.html' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(resolve(webDist, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.type('text/plain').send('IntHub API is running. Build the web app with pnpm build to serve it here.');
  });
}

app.listen(env.port, env.host, () => {
  process.stdout.write(`IntHub API on http://${env.host}:${env.port} (db ${env.dbPath})\n`);
});
