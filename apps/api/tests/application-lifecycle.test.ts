import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, drainQueue, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

suite('application lifecycle (P2)', () => {
  let ctx: TestContext;
  let candidate: Agent;
  let recruiter: Agent;
  let jobId: string;
  let draftJobId: string;
  let applicationId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    candidate = request.agent(ctx.created.app);
    await candidate
      .post('/api/v1/auth/register')
      .send({ name: 'Case Candidate', email: 'case@example.com', password: 'candidate-pass-123' })
      .expect(201);
    const rec = await registerRecruiter(ctx, 'hr@pipe.example', 'Hank HR');
    recruiter = rec.agent;
    const company = await recruiter.post('/api/v1/companies').send({ name: 'PipeCo' }).expect(201);
    const job = await recruiter
      .post('/api/v1/jobs')
      .send({ companyId: company.body.company.id, title: 'Pipeline Role', description: 'A role', tags: ['TypeScript'] })
      .expect(201);
    jobId = job.body.job.id as string;
    const draft = await recruiter
      .post('/api/v1/jobs')
      .send({ companyId: company.body.company.id, title: 'Draft Role', description: 'Hidden', tags: [] })
      .expect(201);
    draftJobId = draft.body.job.id as string;
    await recruiter.post(`/api/v1/jobs/${jobId}/publish`).expect(200);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('cannot apply to a draft job', async () => {
    await candidate.post('/api/v1/applications').send({ jobId: draftJobId }).expect(404);
  });

  it('submits with idempotency key and prevents duplicate active applications', async () => {
    const first = await candidate
      .post('/api/v1/applications')
      .set('Idempotency-Key', 'apply-key-0001')
      .send({ jobId, coverNote: 'Excited to apply' })
      .expect(201);
    applicationId = first.body.application.id as string;
    expect(first.body.application.stage).toBe('applied');

    const replay = await candidate
      .post('/api/v1/applications')
      .set('Idempotency-Key', 'apply-key-0001')
      .send({ jobId })
      .expect(200);
    expect(replay.body.application.id).toBe(applicationId);
    expect(replay.body.created).toBe(false);

    const dupe = await candidate.post('/api/v1/applications').send({ jobId }).expect(200);
    expect(dupe.body.application.id).toBe(applicationId);
  });

  it('candidates cannot move pipeline stages; invalid transitions are rejected', async () => {
    await candidate
      .patch(`/api/v1/applications/${applicationId}`)
      .send({ stage: 'under_review' })
      .expect(403);
    await recruiter
      .patch(`/api/v1/applications/${applicationId}`)
      .send({ stage: 'hired' })
      .expect(400);
  });

  it('records history and supports internal notes hidden from candidates', async () => {
    await recruiter
      .patch(`/api/v1/applications/${applicationId}`)
      .send({ stage: 'under_review', internalNotes: 'Strong CV, check references' })
      .expect(200);

    const candidateView = await candidate.get(`/api/v1/applications/${applicationId}`).expect(200);
    expect(candidateView.body.application.internalNotes).toBeUndefined();
    expect(candidateView.body.application.stage).toBe('under_review');

    const recruiterView = await recruiter.get(`/api/v1/applications/${applicationId}`).expect(200);
    expect(recruiterView.body.application.internalNotes).toContain('Strong CV');

    const timeline = await candidate.get(`/api/v1/applications/${applicationId}/timeline`).expect(200);
    expect(timeline.body.timeline).toHaveLength(2);
    expect(timeline.body.timeline[0].toStage).toBe('applied');
    expect(timeline.body.timeline[1].toStage).toBe('under_review');
  });

  it('recruiters can filter applicants by stage and search text', async () => {
    const filtered = await recruiter.get('/api/v1/recruiters/applications?stage=under_review').expect(200);
    expect(filtered.body.applications).toHaveLength(1);
    const searched = await recruiter.get('/api/v1/recruiters/applications?q=Case').expect(200);
    expect(searched.body.applications).toHaveLength(1);
    const none = await recruiter.get('/api/v1/recruiters/applications?stage=hired').expect(200);
    expect(none.body.applications).toHaveLength(0);
  });

  it('candidate can withdraw; withdrawn is terminal', async () => {
    const withdrawn = await candidate.post(`/api/v1/applications/${applicationId}/withdraw`).expect(200);
    expect(withdrawn.body.application.stage).toBe('withdrawn');
    expect(withdrawn.body.application.withdrawnAt).toBeTruthy();

    await recruiter
      .patch(`/api/v1/applications/${applicationId}`)
      .send({ stage: 'shortlisted' })
      .expect(400);

    await drainQueue(ctx);
    const notifications = await candidate.get('/api/v1/notifications').expect(200);
    expect(
      notifications.body.notifications.some((n: { type: string }) => n.type === 'application.status_changed'),
    ).toBe(true);
  });
});
