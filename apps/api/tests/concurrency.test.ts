import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, drainQueue, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

suite('concurrency & race safety (P8)', () => {
  let ctx: TestContext;
  let candidate: Agent;
  let recruiter: Agent;
  let jobId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    candidate = request.agent(ctx.created.app);
    await candidate
      .post('/api/v1/auth/register')
      .send({ name: 'Race Candidate', email: 'race-cand@example.com', password: 'race-pass-12345' })
      .expect(201);
    const rec = await registerRecruiter(ctx, 'hr@race.example', 'Rae Recruiter');
    recruiter = rec.agent;
    const company = await recruiter.post('/api/v1/companies').send({ name: 'RaceCo' }).expect(201);
    const job = await recruiter
      .post('/api/v1/jobs')
      .send({ companyId: company.body.company.id, title: 'Race Role', description: 'Concurrency probe', tags: ['Go'] })
      .expect(201);
    jobId = job.body.job.id as string;
    await recruiter.post(`/api/v1/jobs/${jobId}/publish`).expect(200);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('parallel duplicate applications collapse to exactly one row', async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, () => candidate.post('/api/v1/applications').send({ jobId })),
    );
    const ids = new Set(results.map((r) => (r.body.application as { id: string }).id));
    expect(ids.size).toBe(1);
    for (const r of results) expect([200, 201]).toContain(r.status);
    const list = await candidate.get('/api/v1/applications').expect(200);
    expect(list.body.applications).toHaveLength(1);
  });

  it('racing stage transitions: exactly one wins, timeline stays consistent', async () => {
    const apps = await candidate.get('/api/v1/applications').expect(200);
    const appId = apps.body.applications[0].id as string;
    const [a, b] = await Promise.all([
      recruiter.patch(`/api/v1/applications/${appId}`).send({ stage: 'under_review' }),
      recruiter.patch(`/api/v1/applications/${appId}`).send({ stage: 'rejected' }),
    ]);
    // Either interleaving is a valid linearization, but the recorded history
    // must form an unbroken chain ending at the current stage (no lost
    // updates, no phantom transitions): [200,409]+len2 or [200,200]+len3.
    const statuses = [a.status, b.status].sort();
    expect(statuses[0]).toBe(200);
    const after = await recruiter.get(`/api/v1/applications/${appId}`).expect(200);
    const timeline = await candidate.get(`/api/v1/applications/${appId}/timeline`).expect(200);
    const entries = timeline.body.timeline as Array<{ fromStage: string | null; toStage: string }>;
    expect(entries[0]!.fromStage).toBeNull();
    for (let i = 1; i < entries.length; i += 1) {
      expect(entries[i]!.fromStage).toBe(entries[i - 1]!.toStage);
    }
    expect(entries.at(-1)!.toStage).toBe(after.body.application.stage);
    if (statuses[1] === 409) {
      expect(entries).toHaveLength(2);
    } else {
      expect(statuses).toEqual([200, 200]);
      expect(entries).toHaveLength(3);
      expect(after.body.application.stage).toBe('rejected');
    }
  });

  it('parallel saves collapse to a single bookmark', async () => {
    await Promise.all(Array.from({ length: 6 }, () => candidate.post(`/api/v1/jobs/${jobId}/save`)));
    const list = await candidate.get('/api/v1/saved').expect(200);
    expect(list.body.jobs.filter((j: { id: string }) => j.id === jobId)).toHaveLength(1);
    expect(list.body.meta.total).toBe(1);
  });

  it('parallel saved-search creates and duplicate email enqueue stay idempotent', async () => {
    const created = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        candidate.post('/api/v1/searches').send({ name: `Race search ${i}`, params: { workplace: 'remote' } }),
      ),
    );
    expect(created.every((r) => r.status === 201)).toBe(true);
    const list = await candidate.get('/api/v1/searches').expect(200);
    expect(list.body.searches).toHaveLength(5);

    const [d1, d2] = await Promise.all([
      ctx.created.email.enqueue({
        to: 'race-dedupe@example.com', template: 'password_reset',
        data: { resetUrl: 'http://127.0.0.1/reset-password?token=x' },
        idempotencyKey: 'race-email-dedupe-1',
      }),
      ctx.created.email.enqueue({
        to: 'race-dedupe@example.com', template: 'password_reset',
        data: { resetUrl: 'http://127.0.0.1/reset-password?token=x' },
        idempotencyKey: 'race-email-dedupe-1',
      }),
    ]);
    expect(d2.id).toBe(d1.id);
    await drainQueue(ctx);
    const sent = ctx.mockEmail.sent.filter((m) => m.idempotencyKey === 'race-email-dedupe-1');
    expect(sent).toHaveLength(1);
  });
});
