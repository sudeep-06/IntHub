import type { NextFunction, Request, Response } from 'express';
import type { MetricsRegistry } from '../infra/metrics';

/** Records latency/status per route pattern on response finish. No bodies or headers are captured. */
export function metricsMiddleware(registry: MetricsRegistry) {
  return (req: Request, res: Response, next: NextFunction) => {
    const started = performance.now();
    res.on('finish', () => {
      const pattern = (req.route as { path?: string } | undefined)?.path;
      const key = pattern ? `${req.method} ${pattern}` : `${req.method} unmatched`;
      registry.record(key, res.statusCode, performance.now() - started);
    });
    next();
  };
}
