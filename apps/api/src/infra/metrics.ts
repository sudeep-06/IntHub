/**
 * In-process operational metrics (P6.5). Bounded-memory ring buffers:
 * global last-1000 durations + per-route last-200 durations. Labels are
 * route patterns only (never user data, emails, or IDs) so cardinality
 * stays bounded and no PII enters the metrics surface.
 */
export interface RouteMetric {
  count: number;
  errors: number;
  p50Ms: number;
  p95Ms: number;
}

export interface MetricsSnapshot {
  uptimeSeconds: number;
  totalRequests: number;
  byStatusClass: Record<string, number>;
  latencyMs: { p50: number; p95: number; max: number };
  routes: Record<string, RouteMetric>;
  pool: { totalCount: number; idleCount: number; waitingCount: number } | null;
}

const MAX_GLOBAL_SAMPLES = 1000;
const MAX_ROUTE_SAMPLES = 200;
const MAX_ROUTES = 200;

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx] ?? 0;
}

export class MetricsRegistry {
  private startedAt = Date.now();
  private total = 0;
  private byStatus: Record<string, number> = {};
  private globalSamples: number[] = [];
  private routes = new Map<string, { count: number; errors: number; samples: number[] }>();

  record(routeKey: string, status: number, durationMs: number): void {
    this.total += 1;
    const klass = `${Math.floor(status / 100)}xx`;
    this.byStatus[klass] = (this.byStatus[klass] ?? 0) + 1;
    this.globalSamples.push(durationMs);
    if (this.globalSamples.length > MAX_GLOBAL_SAMPLES) this.globalSamples.shift();

    let entry = this.routes.get(routeKey);
    if (!entry) {
      if (this.routes.size >= MAX_ROUTES) return; // cardinality guard
      entry = { count: 0, errors: 0, samples: [] };
      this.routes.set(routeKey, entry);
    }
    entry.count += 1;
    if (status >= 500) entry.errors += 1;
    entry.samples.push(durationMs);
    if (entry.samples.length > MAX_ROUTE_SAMPLES) entry.samples.shift();
  }

  snapshot(poolStats: MetricsSnapshot['pool'] = null): MetricsSnapshot {
    const sortedGlobal = [...this.globalSamples].sort((a, b) => a - b);
    const routes: Record<string, RouteMetric> = {};
    for (const [key, entry] of this.routes) {
      const sorted = [...entry.samples].sort((a, b) => a - b);
      routes[key] = {
        count: entry.count,
        errors: entry.errors,
        p50Ms: Math.round(percentile(sorted, 50) * 10) / 10,
        p95Ms: Math.round(percentile(sorted, 95) * 10) / 10,
      };
    }
    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      totalRequests: this.total,
      byStatusClass: { ...this.byStatus },
      latencyMs: {
        p50: Math.round(percentile(sortedGlobal, 50) * 10) / 10,
        p95: Math.round(percentile(sortedGlobal, 95) * 10) / 10,
        max: Math.round((sortedGlobal.at(-1) ?? 0) * 10) / 10,
      },
      routes,
      pool: poolStats,
    };
  }
}

export function poolStats(pool: { totalCount: number; idleCount: number; waitingCount: number }): NonNullable<MetricsSnapshot['pool']> {
  return { totalCount: pool.totalCount, idleCount: pool.idleCount, waitingCount: pool.waitingCount };
}
