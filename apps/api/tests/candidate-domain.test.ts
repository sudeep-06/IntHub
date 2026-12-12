import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, hasTestDb, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

suite('candidate domain (P2)', () => {
  let ctx: TestContext;
  let ada: Agent;
  let bob: Agent;
  let adaId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    ada = request.agent(ctx.created.app);
    const res = await ada
      .post('/api/v1/auth/register')
      .send({ name: 'Ada Lovelace', email: 'ada@example.com', password: 'candidate-pass-123' })
      .expect(201);
    adaId = res.body.user.id as string;
    bob = request.agent(ctx.created.app);
    await bob
      .post('/api/v1/auth/register')
      .send({ name: 'Bob Other', email: 'bob@example.com', password: 'candidate-pass-123' })
      .expect(201);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('updates extended profile fields and reports completion', async () => {
    const updated = await ada
      .put('/api/v1/candidates/me')
      .send({
        headline: 'Senior Frontend Engineer',
        designation: 'Senior Engineer',
        phone: '+49 170 123456',
        expectedSalary: '€80k',
        noticePeriod: '1 month',
        summary: 'Five years building design systems.',
        location: 'Berlin',
        linkedin: 'https://linkedin.example/ada',
      })
      .expect(200);
    expect(updated.body.user.designation).toBe('Senior Engineer');
    expect(updated.body.user.phone).toContain('+49');
    expect(updated.body.user.profileCompletion).toBeGreaterThan(30);
  });

  it('manages education, experience, and certifications with ownership checks', async () => {
    const edu = await ada
      .post('/api/v1/candidates/me/education')
      .send({ school: 'TU Berlin', degree: 'BSc', fieldOfStudy: 'CS', startYear: 2018, endYear: 2022 })
      .expect(201);
    const exp = await ada
      .post('/api/v1/candidates/me/experience')
      .send({ title: 'Frontend Engineer', company: 'Acme', isCurrent: true, startDate: '2022-01' })
      .expect(201);
    const cert = await ada
      .post('/api/v1/candidates/me/certifications')
      .send({ name: 'AWS SA', issuer: 'Amazon', issueYear: 2024 })
      .expect(201);

    // Bob cannot delete Ada's education entry.
    await bob.delete(`/api/v1/candidates/me/education/${edu.body.education.id}`).expect(404);

    const view = await ada.get(`/api/v1/candidates/${adaId}`).expect(200);
    expect(view.body.candidate.education).toHaveLength(1);
    expect(view.body.candidate.experience[0].title).toBe('Frontend Engineer');
    expect(view.body.candidate.certifications[0].name).toBe('AWS SA');
    void exp;
    void cert;
  });

  it('rejects invalid education year ranges', async () => {
    await ada
      .post('/api/v1/candidates/me/education')
      .send({ school: 'Nowhere', startYear: 2020, endYear: 2019 })
      .expect(400);
  });

  it('enforces profile privacy visibility', async () => {
    await ada.put('/api/v1/candidates/me').send({ profileVisibility: 'private' }).expect(200);
    await bob.get(`/api/v1/candidates/${adaId}`).expect(403);

    await ada.put('/api/v1/candidates/me').send({ profileVisibility: 'public' }).expect(200);
    const pub = await bob.get(`/api/v1/candidates/${adaId}`).expect(200);
    expect(pub.body.candidate.email).toBeUndefined();
    expect(pub.body.candidate.phone).toBeUndefined();
  });

  it('uploads a photo and serves it only to authorized viewers', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    await ada
      .post('/api/v1/candidates/me/photo')
      .attach('file', png, { filename: 'ada.png', contentType: 'image/png' })
      .expect(200);

    await ada.put('/api/v1/candidates/me').send({ profileVisibility: 'private' }).expect(200);
    await bob.get(`/api/v1/candidates/${adaId}/photo`).expect(403);
    const own = await ada.get(`/api/v1/candidates/${adaId}/photo`).expect(200);
    expect(own.headers['content-type']).toContain('image/png');
  });
});
