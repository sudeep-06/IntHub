import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MetricsRegistry } from '../src/infra/metrics';
import { createTestContext, hasTestDb, type TestContext } from './helpers/harness';

describe('MetricsRegistry (unit)', () => {
  it('aggregates counts, status classes, and latency percentiles', () => {
    const registry = new MetricsRegistry();
    registry.record('GET /jobs', 200, 10);
    registry.record('GET /jobs', 200, 20);
    registry.record('GET /jobs', 500, 300);
    registry.record('POST /auth/login', 401, 5);
    const snap = registry.snapshot({ totalCount: 3, idleCount: 2, waitingCount: 0 });
    expect(snap.totalRequests).toBe(4);
    expect(snap.byStatusClass).toEqual({ '2xx': 2, '4xx': 1, '5xx': 1 });
    expect(snap.routes['GET /jobs']).toMatchObject({ count: 3, errors: 1 });
    expect(snap.routes['GET /jobs']!.p95Ms).toBeGreaterThanOrEqual(20);
    expect(snap.pool).toEqual({ totalCount: 3, idleCount: 2, waitingCount: 0 });
    expect(snap.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('bounds per-route samples (cardinality guard)', () => {
    const registry = new MetricsRegistry();
    for (let i = 0; i < 250; i += 1) registry.record('GET /x', 200, i);
    const snap = registry.snapshot();
    expect(snap.routes['GET /x']!.count).toBe(250);
    expect(snap.latencyMs.max).toBeLessThanOrEqual(249);
  });
});

const suite = hasTestDb ? describe : describe.skip;

suite('metrics endpoint (P6.5)', () => {
  let ctx: TestContext;
  let admin: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    ctx = await createTestContext();
    admin = request.agent(ctx.created.app);
    await admin
      .post('/api/v1/auth/register')
      .send({ name: 'Metrics Admin', email: 'admin@inthub.app', password: 'admin-pass-12345' })
      .expect(201);
    // Generate some traffic for the registry.
    await request(ctx.created.app).get('/api/v1/health/ready').expect(200);
    await request(ctx.created.app).get('/api/v1/jobs?limit=5').expect(200);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('admin can read metrics with pool stats and route shapes (no secrets/PII labels)', async () => {
    const res = await admin.get('/api/v1/admin/metrics').expect(200);
    expect(res.body.totalRequests).toBeGreaterThanOrEqual(3);
    expect(res.body.pool).toMatchObject({ totalCount: expect.any(Number), idleCount: expect.any(Number) });
    expect(res.body.latencyMs.p95).toBeGreaterThanOrEqual(0);
    const routeKeys = Object.keys(res.body.routes);
    expect(routeKeys.some((k: string) => k.includes('/jobs') || k.includes('/health'))).toBe(true);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('admin@inthub.app');
    expect(serialized).not.toContain('password');
  });

  it('candidates are denied metrics (403)', async () => {
    const candidate = request.agent(ctx.created.app);
    await candidate
      .post('/api/v1/auth/register')
      .send({ name: 'Cand', email: 'cand-metrics@example.com', password: 'cand-pass-12345' })
      .expect(201);
    await candidate.get('/api/v1/admin/metrics').expect(403);
  });
});
