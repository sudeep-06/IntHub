/**
 * Staging smoke test (P6.2) — real HTTP flows against the deployed stack.
 * Env: SMOKE_BASE_URL (default http://127.0.0.1:4000), SMOKE_ADMIN_EMAIL.
 * Uses unique accounts per run (timestamp suffix) so reruns are safe on a
 * persistent database. Writes the last presigned URL to smoke-presigned.txt
 * next to this script's cwd for the in-container fetch check.
 * Exit 0 = all pass; 1 = failures.
 */
import { writeFileSync } from 'node:fs';

const BASE = (process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:4000') + '/api/v1';
const suffix = Date.now().toString(36);
let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
  if (!cond) failures += 1;
};

async function call(method, path, { body, cookie, form } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* ignore */ }
  return { status: res.status, data, cookie: (res.headers.getSetCookie?.() ?? []).join('; ').split(';')[0] };
}

const ready = await call('GET', '/health/ready');
check('readiness', ready.status === 200 && ready.data.db === 'up');

const candEmail = `smoke-cand-${suffix}@staging.example`;
const cand = await call('POST', '/auth/register', { body: { name: 'Smoke Candidate', email: candEmail, password: 'smoke-pass-12345' } });
check('candidate register', cand.status === 201);
const candCookie = cand.cookie;

const profile = await call('PUT', '/candidates/me', { cookie: candCookie, body: { headline: 'Smoke Engineer', summary: 'P6.2 smoke profile', phone: '+49 170 000000' } });
check('candidate profile update', profile.status === 200 && profile.data.user.headline === 'Smoke Engineer');

const form = new FormData();
form.append('file', new Blob(['%PDF-1.4 smoke-cv'], { type: 'application/pdf' }), 'cv.pdf');
const upload = await call('POST', '/resumes/file', { cookie: candCookie, form });
check('resume upload (S3/MinIO)', upload.status === 201, `status=${upload.status}`);
const resumeId = upload.data?.resume?.id;

const tokenRes = await call('POST', `/resumes/${resumeId}/download-token`, { cookie: candCookie });
check('download token/presigned URL issued', tokenRes.status === 200 && Boolean(tokenRes.data.url), tokenRes.data?.url?.slice(0, 80));
if (tokenRes.data?.url) writeFileSync('smoke-presigned.txt', tokenRes.data.url);

const recEmail = `smoke-rec-${suffix}@staging.example`;
const rec = await call('POST', '/auth/register', { body: { name: 'Smoke Recruiter', email: recEmail, password: 'smoke-pass-12345', role: 'recruiter' } });
check('recruiter register', rec.status === 201 && rec.data.user.role === 'recruiter');
const recCookie = rec.cookie;

const company = await call('POST', '/companies', { cookie: recCookie, body: { name: `SmokeCo ${suffix}` } });
check('company create', company.status === 201);
const companyId = company.data.company.id;

const job = await call('POST', '/jobs', { cookie: recCookie, body: { companyId, title: `Smoke Engineer ${suffix}`, description: 'Smoke role description', tags: ['TypeScript'] } });
check('job draft create', job.status === 201 && job.data.job.status === 'draft');
const published = await call('POST', `/jobs/${job.data.job.id}/publish`, { cookie: recCookie });
check('job publish', published.status === 200);

const search = await call('GET', `/jobs?q=${encodeURIComponent('Smoke Engineer ' + suffix)}`);
check('public job discovery (FTS)', search.status === 200 && search.data.jobs.some((j) => j.id === job.data.job.id));

const saved = await call('POST', `/jobs/${job.data.job.id}/save`, { cookie: candCookie });
check('save job', saved.status === 201);
const savedList = await call('GET', '/saved?page=1&limit=5', { cookie: candCookie });
check('saved jobs list', savedList.data.jobs.some((j) => j.id === job.data.job.id));

const applied = await call('POST', '/applications', { cookie: candCookie, body: { jobId: job.data.job.id, resumeId } });
check('apply for job', applied.status === 201);
const appId = applied.data.application.id;

const dup = await call('POST', '/applications', { cookie: candCookie, body: { jobId: job.data.job.id } });
check('duplicate application prevented', dup.status === 200 && dup.data.application.id === appId);

const staged = await call('PATCH', `/applications/${appId}`, { cookie: recCookie, body: { stage: 'under_review' } });
check('recruiter advances stage', staged.status === 200 && staged.data.application.stage === 'under_review');

const timeline = await call('GET', `/applications/${appId}/timeline`, { cookie: candCookie });
check('application timeline recorded', timeline.data.timeline.length === 2);

// Worker processing: poll for the stage-change notification (in-app).
let notified = false;
for (let i = 0; i < 10 && !notified; i += 1) {
  await new Promise((r) => setTimeout(r, 1000));
  const notifs = await call('GET', '/notifications', { cookie: candCookie });
  notified = (notifs.data?.notifications ?? []).some((n) => n.type === 'application.status_changed');
}
check('worker delivered status notification', notified);

// RBAC: candidate cannot hit admin endpoint.
const forbidden = await call('GET', '/admin/integrations/health', { cookie: candCookie });
check('admin endpoint denied to candidate (403)', forbidden.status === 403);

// Session revocation: logout then reuse cookie.
const logoutAgent = await call('POST', '/auth/logout', { cookie: candCookie });
const afterLogout = await call('GET', '/auth/me', { cookie: candCookie });
check('logout revokes session', logoutAgent.status === 200 && afterLogout.data.user === null);

console.log(failures === 0 ? 'STAGING SMOKE: ALL PASS' : `STAGING SMOKE: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
