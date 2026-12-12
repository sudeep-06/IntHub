import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;

type Agent = ReturnType<typeof request.agent>;

suite('RBAC and cross-user data isolation', () => {
  let ctx: TestContext;
  let adaAgent: Agent;
  let bobAgent: Agent;
  let adaId: string;
  let bobId: string;
  let bobsSkillId: string;
  let bobsApplicationId: string;
  let recruiterAgent: Agent;
  let otherRecruiterAgent: Agent;
  let adminAgent: Agent;

  beforeAll(async () => {
    ctx = await createTestContext();

    adaAgent = request.agent(ctx.created.app);
    const ada = await adaAgent
      .post('/api/v1/auth/register')
      .send({ name: 'Ada', email: 'ada@example.com', password: 'ada-password-123' })
      .expect(201);
    adaId = ada.body.user.id as string;

    bobAgent = request.agent(ctx.created.app);
    const bob = await bobAgent
      .post('/api/v1/auth/register')
      .send({ name: 'Bob', email: 'bob@example.com', password: 'bob-password-123' })
      .expect(201);
    bobId = bob.body.user.id as string;

    const skill = await bobAgent.post('/api/v1/skills').send({ name: 'TypeScript' }).expect(201);
    bobsSkillId = skill.body.skill.id as string;

    const rec = await registerRecruiter(ctx, 'recruiter@acme.example', 'Ruth Recruiter');
    recruiterAgent = rec.agent;
    const other = await registerRecruiter(ctx, 'recruiter@other.example', 'Ollie Other');
    otherRecruiterAgent = other.agent;

    const company = await recruiterAgent
      .post('/api/v1/companies')
      .send({ name: 'Acme Corp', website: 'https://acme.example' })
      .expect(201);
    const job = await recruiterAgent
      .post('/api/v1/jobs')
      .send({ companyId: company.body.company.id, title: 'Frontend Engineer', tags: ['TypeScript', 'React'], description: 'Frontend role' })
      .expect(201);
    await recruiterAgent.post(`/api/v1/jobs/${job.body.job.id as string}/publish`).expect(200);

    const application = await bobAgent
      .post('/api/v1/applications')
      .send({ jobId: job.body.job.id })
      .expect(201);
    bobsApplicationId = application.body.application.id as string;

    adminAgent = request.agent(ctx.created.app);
    const admin = await adminAgent
      .post('/api/v1/auth/register')
      .send({ name: 'Root Admin', email: 'admin@inthub.app', password: 'admin-password-123' })
      .expect(201);
    expect(admin.body.user.role).toBe('admin');
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('a candidate cannot read another candidate profile', async () => {
    const res = await bobAgent.get(`/api/v1/candidates/${adaId}`).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('a candidate cannot update or delete another candidate application', async () => {
    await adaAgent.patch(`/api/v1/applications/${bobsApplicationId}`).send({ stage: 'offered' }).expect(403);
    await adaAgent.delete(`/api/v1/applications/${bobsApplicationId}`).expect(403);
  });

  it('deleting a skill only affects the owner', async () => {
    await adaAgent.delete(`/api/v1/skills/${bobsSkillId}`).expect(200);
    const skills = await bobAgent.get('/api/v1/skills').expect(200);
    expect(skills.body.skills).toHaveLength(1);
  });

  it('candidates cannot use admin endpoints; admins can', async () => {
    await bobAgent.get('/api/v1/admin/users').expect(403);
    await bobAgent.get('/api/v1/admin/stats').expect(403);
    const list = await adminAgent.get('/api/v1/admin/users?page=1&limit=50').expect(200);
    expect(list.body.users.length).toBeGreaterThanOrEqual(4);
    expect(list.body.meta.total).toBeGreaterThanOrEqual(4);
  });

  it('admins cannot demote the last administrator (themselves)', async () => {
    const me = await adminAgent.get('/api/v1/auth/me').expect(200);
    const res = await adminAgent
      .patch(`/api/v1/admin/users/${me.body.user.id as string}`)
      .send({ role: 'candidate' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('a related recruiter sees the applicant; an unrelated recruiter does not', async () => {
    const related = await recruiterAgent.get(`/api/v1/recruiters/candidates/${bobId}`).expect(200);
    expect(related.body.candidate.email).toBe('bob@example.com');

    await otherRecruiterAgent.get(`/api/v1/recruiters/candidates/${bobId}`).expect(403);

    const relatedApps = await recruiterAgent.get('/api/v1/recruiters/applications').expect(200);
    expect(relatedApps.body.applications).toHaveLength(1);
    const otherApps = await otherRecruiterAgent.get('/api/v1/recruiters/applications').expect(200);
    expect(otherApps.body.applications).toHaveLength(0);
  });

  it('recruiters cannot manage companies they do not belong to', async () => {
    const companies = await recruiterAgent.get('/api/v1/companies').expect(200);
    const companyId = companies.body.companies[0].id as string;
    await otherRecruiterAgent.patch(`/api/v1/companies/${companyId}`).send({ name: 'Hijacked Inc' }).expect(403);
  });

  it('unauthenticated requests cannot access protected resources', async () => {
    await request(ctx.created.app).get('/api/v1/applications').expect(401);
    await request(ctx.created.app).get(`/api/v1/candidates/${adaId}`).expect(401);
    await request(ctx.created.app).get('/api/v1/notifications').expect(401);
  });
});
