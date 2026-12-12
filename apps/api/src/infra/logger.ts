import pino, { type Logger } from 'pino';

export type { Logger };

/** Structured JSON logger. Never log passwords, tokens, resume text, or full request bodies. */
export function createLogger(level = 'info'): Logger {
  return pino({
    level,
    base: { service: 'inthub-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash', '*.token'],
  });
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      log?: Logger;
      requestId?: string;
    }
  }
}
