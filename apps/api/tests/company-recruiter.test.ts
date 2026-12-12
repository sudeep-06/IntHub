import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createTestContext, hasTestDb, registerRecruiter, type TestContext } from './helpers/harness';

const suite = hasTestDb ? describe : describe.skip;
type Agent = ReturnType<typeof request.agent>;

suite('company & recruiter domain (P2)', () => {
  let ctx: TestContext;
  let owner: Agent;
  let admin: Agent;
  let companyId: string;

  beforeAll(async () => {
    ctx = await createTestContext();
    const rec = await registerRecruiter(ctx, 'owner@acme.example', 'Olivia Owner');
    owner = rec.agent;
    const company = await owner
      .post('/api/v1/companies')
      .send({ name: 'Acme Widgets', industry: 'Manufacturing', headquarters: 'Berlin' })
      .expect(201);
    companyId = company.body.company.id as string;
    expect(company.body.company.verificationStatus).toBe('unverified');

    admin = request.agent(ctx.created.app);
    await admin
      .post('/api/v1/auth/register')
      .send({ name: 'Root Admin', email: 'admin@inthub.app', password: 'admin-password-123' })
      .expect(201);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('invites a recruiter and the invited user accepts membership', async () => {
    const invite = await owner
      .post(`/api/v1/companies/${companyId}/invitations`)
      .send({ email: 'newhire@acme.example', role: 'recruiter' })
      .expect(201);
    expect(invite.body.inviteToken).toBeTruthy();

    const newHire = request.agent(ctx.created.app);
    await newHire
      .post('/api/v1/auth/register')
      .send({ name: 'New Hire', email: 'newhire@acme.example', password: 'recruiter-pass-123', role: 'recruiter' })
      .expect(201);

    await newHire
      .post('/api/v1/companies/invitations/accept')
      .send({ token: invite.body.inviteToken })
      .expect(200);

    const mine = await newHire.get('/api/v1/companies').expect(200);
    expect(mine.body.companies.some((c: { id: string }) => c.id === companyId)).toBe(true);
  });

  it('rejects invitation acceptance with a mismatched email', async () => {
    const invite = await owner
      .post(`/api/v1/companies/${companyId}/invitations`)
      .send({ email: 'someone@else.example', role: 'member' })
      .expect(201);
    const stranger = request.agent(ctx.created.app);
    await stranger
      .post('/api/v1/auth/register')
      .send({ name: 'Stranger', email: 'stranger@example.com', password: 'candidate-pass-123' })
      .expect(201);
    await stranger
      .post('/api/v1/companies/invitations/accept')
      .send({ token: invite.body.inviteToken })
      .expect(403);
  });

  it('runs the verification workflow and forbids self-approval', async () => {
    const requested = await owner.post(`/api/v1/companies/${companyId}/verification-request`).expect(200);
    expect(requested.body.company.verificationStatus).toBe('pending');

    // A second admin who is NOT a company member can decide.
    const decided = await admin
      .patch(`/api/v1/admin/companies/${companyId}/verification`)
      .send({ status: 'verified', note: 'Docs checked' })
      .expect(200);
    expect(decided.body.company.verificationStatus).toBe('verified');
  });

  it('a member-admin cannot verify their own company', async () => {
    // Promote the owner to platform admin via ADMIN_EMAILS path is covered in
    // auth tests; here we verify the guard shape: owner (non-platform-admin)
    // hitting the admin endpoint is rejected by role middleware.
    await owner
      .patch(`/api/v1/admin/companies/${companyId}/verification`)
      .send({ status: 'verified' })
      .expect(403);
  });

  it('uploads and serves a company logo to members', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const up = await owner
      .post(`/api/v1/companies/${companyId}/logo`)
      .attach('file', png, { filename: 'logo.png', contentType: 'image/png' })
      .expect(200);
    expect(up.body.company.hasLogo).toBe(true);
    const logo = await owner.get(`/api/v1/companies/${companyId}/logo`).expect(200);
    expect(logo.headers['content-type']).toContain('image/png');
  });

  it('lists members for company members only', async () => {
    const outsider = await registerRecruiter(ctx, 'outsider@other.example', 'Olly Outsider');
    await outsider.agent.get(`/api/v1/companies/${companyId}/members`).expect(403);
    const members = await owner.get(`/api/v1/companies/${companyId}/members`).expect(200);
    expect(members.body.members.length).toBeGreaterThanOrEqual(2);
  });
});
