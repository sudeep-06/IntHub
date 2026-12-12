import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createHmac } from 'node:crypto';
import { createTestContext, drainQueue, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';
import { WEB_SHELL_CSP } from '../src/middleware/security';

// P10 regression: the API-wide helmet CSP (default-src 'none') must not be
// served on the web shell — it blocked every same-origin API fetch in a real
// browser ("Failed to fetch"). server.ts overrides non-/api responses with
// WEB_SHELL_CSP, which must allow connect-src 'self'.
describe('web shell CSP (P10)', () => {
  it('allows same-origin API connections while keeping object-src closed', () => {
    expect(WEB_SHELL_CSP).toContain("connect-src 'self'");
    expect(WEB_SHELL_CSP).toContain("script-src 'self'");
    expect(WEB_SHELL_CSP).toContain("object-src 'none'");
    expect(WEB_SHELL_CSP).toContain("frame-ancestors 'none'");
    expect(WEB_SHELL_CSP).not.toContain("default-src 'none'");
  });
});

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

suite('security hardening (P5)', () => {
  let ctx: TestContext;
  let alice: Agent;
  let mallory: Agent;
  let recruiter: Agent;
  let otherRecruiter: Agent;
  let resumeId: string;
  let jobId: string;
  let companyId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    alice = request.agent(ctx.created.app);
    await alice
      .post('/api/v1/auth/register')
      .send({ name: 'Alice Owner', email: 'alice@example.com', password: 'alice-pass-123' })
      .expect(201);
    mallory = request.agent(ctx.created.app);
    await mallory
      .post('/api/v1/auth/register')
      .send({ name: 'Mallory Other', email: 'mallory@example.com', password: 'mallory-pass-123' })
      .expect(201);
    const rec = await registerRecruiter(ctx, 'hr@sec.example', 'Hank HR');
    recruiter = rec.agent;
    const other = await registerRecruiter(ctx, 'hr@sec2.example', 'Olly Other');
    otherRecruiter = other.agent;
    const company = await recruiter.post('/api/v1/companies').send({ name: 'SecCo' }).expect(201);
    companyId = company.body.company.id as string;
    const job = await recruiter
      .post('/api/v1/jobs')
      .send({ companyId, title: 'Security Probe Role', description: 'Probe role', tags: ['Go'] })
      .expect(201);
    jobId = job.body.job.id as string;
    await recruiter.post(`/api/v1/jobs/${jobId}/publish`).expect(200);

    const uploaded = await alice
      .post('/api/v1/resumes/file')
      .attach('file', Buffer.from('%PDF-1.4 secret-cv'), { filename: 'cv.pdf', contentType: 'application/pdf' })
      .expect(201);
    resumeId = uploaded.body.resume.id as string;
    await drainQueue(ctx);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('enforces the strengthened password policy on register', async () => {
    await request(ctx.created.app)
      .post('/api/v1/auth/register')
      .send({ name: 'Short', email: 'short@example.com', password: 'abc123' })
      .expect(400);
    await request(ctx.created.app)
      .post('/api/v1/auth/register')
      .send({ name: 'NoDigit', email: 'nodigit@example.com', password: 'onlylettersx' })
      .expect(400);
    await request(ctx.created.app)
      .post('/api/v1/auth/register')
      .send({ name: 'Ok Policy', email: 'okpolicy@example.com', password: 'abcd123456' })
      .expect(201);
  });

  it('rejects cross-origin mutations (CSRF origin guard) but allows same-origin', async () => {
    const evil = await alice
      .post('/api/v1/applications')
      .set('Origin', 'https://evil.example')
      .send({ jobId })
      .expect(403);
    expect(evil.body.error.code).toBe('FORBIDDEN');
    await alice.post('/api/v1/applications').send({ jobId, resumeId }).expect(201);
  });

  it('IDOR: another candidate cannot obtain or use a download token for a private resume', async () => {
    await mallory.post(`/api/v1/resumes/${resumeId}/download-token`).send({}).expect(403);
    await mallory.get(`/api/v1/resumes/${resumeId}/file`).expect(403);
  });

  it('signed download tokens expire and tampering is rejected', async () => {
    const issued = await alice.post(`/api/v1/resumes/${resumeId}/download-token`).send({}).expect(200);
    const token = issued.body.token as string;
    const ok = await request(ctx.created.app).get(`/api/v1/resumes/${resumeId}/file?token=${token}`);
    expect(ok.status).toBe(200);
    // Tampered signature.
    const tampered = token.slice(0, -2) + (token.endsWith('a') ? 'bb' : 'aa');
    await request(ctx.created.app).get(`/api/v1/resumes/${resumeId}/file?token=${tampered}`).expect(401);
    // Expired (correctly signed with past expiry, same secret as the app under test).
    const secret = ctx.created.env.authSecret;
    const payload = Buffer.from(JSON.stringify({ resumeId, exp: Math.floor(Date.now() / 1000) - 60 })).toString('base64url');
    const sig = createHmac('sha256', secret).update(payload).digest('base64url');
    await request(ctx.created.app).get(`/api/v1/resumes/${resumeId}/file?token=${payload}.${sig}`).expect(401);
  });

  it('recruiters download resumes only for their own applicants', async () => {
    // Alice applied above with resumeId attached. Related recruiter: OK.
    const ok = await recruiter.post(`/api/v1/resumes/${resumeId}/download-token`).send({}).expect(200);
    expect(ok.body.url).toContain('/resumes/');
    // Unrelated recruiter: denied.
    await otherRecruiter.post(`/api/v1/resumes/${resumeId}/download-token`).send({}).expect(403);
  });

  it('candidates cannot write recruiter internal notes on their own application', async () => {
    const apps = await alice.get('/api/v1/applications').expect(200);
    const appId = apps.body.applications[0].id as string;
    await alice.patch(`/api/v1/applications/${appId}`).send({ internalNotes: 'self-promotion' }).expect(403);
  });

  it('non-members cannot upload a company logo', async () => {
    await otherRecruiter
      .post(`/api/v1/companies/${companyId}/logo`)
      .attach('file', Buffer.from([0x89, 0x50]), { filename: 'x.png', contentType: 'image/png' })
      .expect(403);
  });

  it('upload validation rejects wrong types and oversize files honestly', async () => {
    await alice
      .post('/api/v1/resumes/file')
      .attach('file', Buffer.from('MZ exe'), { filename: 'cv.exe', contentType: 'application/x-msdownload' })
      .expect(400);
    const big = Buffer.alloc(3 * 1024 * 1024, 1);
    const res = await alice
      .post('/api/v1/candidates/me/photo')
      .attach('file', big, { filename: 'big.png', contentType: 'image/png' });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('injection probes are treated as data, not SQL', async () => {
    const search = await request(ctx.created.app).get(`/api/v1/jobs?q=${encodeURIComponent("' OR 1=1 --")}`).expect(200);
    expect(Array.isArray(search.body.jobs)).toBe(true);
    // Malformed email is rejected by Zod validation before any SQL runs.
    const login = await request(ctx.created.app)
      .post('/api/v1/auth/login')
      .send({ email: "' OR 1=1 --", password: 'whatever-123' })
      .expect(400);
    expect(login.body.error.code).toBe('VALIDATION_FAILED');
    // A well-formed but nonexistent account gets the generic 401.
    const ghost = await request(ctx.created.app)
      .post('/api/v1/auth/login')
      .send({ email: 'or1@example.com', password: 'whatever-123' })
      .expect(401);
    expect(ghost.body.error.code).toBe('UNAUTHORIZED');
  });

  it('stored markup in job fields round-trips as inert data (frontend renders text nodes)', async () => {
    const created = await recruiter
      .post('/api/v1/jobs')
      .send({
        companyId,
        title: '<script>alert(1)</script> Engineer',
        description: '<img src=x onerror=alert(1)> Role',
        tags: ['Go'],
      })
      .expect(201);
    const fetched = await request(ctx.created.app).get(`/api/v1/jobs/${created.body.job.id}`);
    // Draft: anonymous sees 404; the owner view returns the literal string as JSON data.
    expect(fetched.status).toBe(404);
    const ownerView = await recruiter.get(`/api/v1/jobs/${created.body.job.id}`).expect(200);
    expect(ownerView.body.job.title).toContain('<script>');
    expect(ownerView.headers['content-type']).toContain('application/json');
  });
});
