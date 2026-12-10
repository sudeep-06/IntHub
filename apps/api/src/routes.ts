import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  clearSessionCookie,
  createSession,
  destroySession,
  hashPassword,
  publicUser,
  requireUser,
  setSessionCookie,
  verifyPassword,
} from './auth';
import { db, type ApplicationRow, type JobRow, type ResumeRow, type UserRow } from './db';
import { countJobs, ensureJobs, getJob, jobToJson, listJobs, refreshJobs } from './jobs';

export const api = Router();

function fail(res: Response, status: number, error: string, details?: unknown): void {
  res.status(status).json({ error, details });
}

function param(req: Request, name: string): string {
  return req.params[name] ?? '';
}

function userSkills(userId: string): string[] {
  const rows = db.prepare('SELECT name FROM skills WHERE user_id = ? ORDER BY created_at').all(userId) as unknown as {
    name: string;
  }[];
  return rows.map((row) => row.name);
}

function userApplications(userId: string): ApplicationRow[] {
  return db
    .prepare('SELECT * FROM applications WHERE user_id = ? ORDER BY updated_at DESC')
    .all(userId) as unknown as ApplicationRow[];
}

/* ------------------------------------------------------------------ auth */

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8).max(200),
});

api.post('/auth/register', (req, res) => {
  const parsed = credentials
    .extend({ name: z.string().trim().min(1).max(80) })
    .safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, 'Enter a name, a valid email and a password of at least 8 characters.', parsed.error.flatten());
    return;
  }
  const { email, password, name } = parsed.data;
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as unknown as { id: string } | undefined;
  if (existing) {
    fail(res, 409, 'An account with this email already exists. Sign in instead.');
    return;
  }
  const id = randomUUID();
  db.prepare(
    `INSERT INTO users (id, email, password_hash, name, created_at) VALUES (?, ?, ?, ?, ?)`,
  ).run(id, email, hashPassword(password), name, new Date().toISOString());
  setSessionCookie(res, createSession(id));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow;
  res.status(201).json({ user: publicUser(user) });
});

api.post('/auth/login', (req, res) => {
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, 'Enter your email and password.');
    return;
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(parsed.data.email) as unknown as UserRow | undefined;
  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    fail(res, 401, 'Email or password is not correct.');
    return;
  }
  setSessionCookie(res, createSession(user.id));
  res.json({ user: publicUser(user) });
});

api.post('/auth/logout', (req, res) => {
  destroySession(req.sessionToken);
  clearSessionCookie(res);
  res.json({ ok: true });
});

api.get('/auth/me', (req, res) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  res.json({ user: publicUser(req.user) });
});

api.delete('/auth/me', requireUser, (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user!.id);
  clearSessionCookie(res);
  res.json({ ok: true });
});

const DEMO_EMAIL = 'demo@inthub.app';
const DEMO_PASSWORD = 'demo-career-2026';
const DEMO_SKILLS = ['TypeScript', 'React', 'Node.js', 'CSS', 'SQL', 'Testing'];

/** A real account with real rows, so a reviewer can try the platform in one click. */
api.post('/auth/demo', async (_req, res) => {
  let user = db.prepare('SELECT * FROM users WHERE email = ?').get(DEMO_EMAIL) as unknown as UserRow | undefined;
  if (!user) {
    const id = randomUUID();
    db.prepare(
      `INSERT INTO users (id, email, password_hash, name, headline, location, github, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      DEMO_EMAIL,
      hashPassword(DEMO_PASSWORD),
      'Demo Candidate',
      'Frontend developer, early career',
      'Berlin, Germany',
      'https://github.com/demo',
      new Date().toISOString(),
    );
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow;
    const stamp = new Date().toISOString();
    for (const name of DEMO_SKILLS) {
      db.prepare('INSERT INTO skills (id, user_id, name, created_at) VALUES (?, ?, ?, ?)').run(
        randomUUID(),
        id,
        name,
        stamp,
      );
    }
  }
  setSessionCookie(res, createSession(user.id));
  res.json({ user: publicUser(user) });
});

/* ------------------------------------------------------------------ jobs */

api.get('/jobs', async (req, res) => {
  try {
    await ensureJobs();
  } catch {
    // The cached rows (if any) still answer the request.
  }
  const query = z
    .object({
      q: z.string().trim().max(120).optional(),
      remote: z.enum(['1', '0']).optional(),
      minScore: z.coerce.number().min(0).max(100).optional(),
      limit: z.coerce.number().min(1).max(100).optional(),
    })
    .safeParse(req.query);
  if (!query.success) {
    fail(res, 400, 'Check the filter values.');
    return;
  }
  const skills = req.user ? userSkills(req.user.id) : [];
  const items = listJobs(
    {
      q: query.data.q,
      remoteOnly: query.data.remote === '1',
      minScore: query.data.minScore,
      limit: query.data.limit,
    },
    skills,
  );
  res.json({ jobs: items, total: countJobs(), skillsUsed: skills.length });
});

api.post('/jobs/refresh', async (_req, res) => {
  try {
    const result = await refreshJobs();
    res.json(result);
  } catch (error) {
    fail(res, 502, error instanceof Error ? error.message : 'Job refresh failed.');
  }
});

api.get('/jobs/:id', async (req, res) => {
  try {
    await ensureJobs();
  } catch {
    /* cached data is fine */
  }
  const row = getJob(param(req, 'id'));
  if (!row) {
    fail(res, 404, 'This listing is no longer in the feed.');
    return;
  }
  const saved = req.user
    ? Boolean(
        db
          .prepare('SELECT 1 FROM saved_jobs WHERE user_id = ? AND job_id = ?')
          .get(req.user.id, row.id),
      )
    : false;
  res.json({ job: jobToJson(row, req.user ? userSkills(req.user.id) : []), saved });
});

/* ------------------------------------------------------------------ saved jobs */

api.get('/saved', requireUser, (req, res) => {
  const rows = db
    .prepare(
      `SELECT j.* FROM saved_jobs s JOIN jobs j ON j.id = s.job_id
       WHERE s.user_id = ? ORDER BY s.created_at DESC`,
    )
    .all(req.user!.id) as unknown as JobRow[];
  res.json({ jobs: rows.map((row) => jobToJson(row, userSkills(req.user!.id))) });
});

api.post('/jobs/:id/save', requireUser, (req, res) => {
  if (!getJob(param(req, 'id'))) {
    fail(res, 404, 'This listing is no longer in the feed.');
    return;
  }
  db.prepare('INSERT OR IGNORE INTO saved_jobs (user_id, job_id, created_at) VALUES (?, ?, ?)').run(
    req.user!.id,
    req.params.id ?? '',
    new Date().toISOString(),
  );
  res.status(201).json({ saved: true });
});

api.delete('/jobs/:id/save', requireUser, (req, res) => {
  db.prepare('DELETE FROM saved_jobs WHERE user_id = ? AND job_id = ?').run(
    req.user!.id,
    req.params.id ?? '',
  );
  res.json({ saved: false });
});

/* ------------------------------------------------------------------ applications */

const STAGES = ['saved', 'applied', 'interviewing', 'offer', 'rejected'] as const;

function applicationJson(row: ApplicationRow) {
  return {
    id: row.id,
    jobId: row.job_id,
    title: row.title,
    company: row.company,
    url: row.url,
    location: row.location,
    stage: row.stage,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

api.get('/applications', requireUser, (req, res) => {
  res.json({ applications: userApplications(req.user!.id).map(applicationJson) });
});

api.post('/applications', requireUser, (req, res) => {
  const parsed = z
    .object({ jobId: z.string().min(1).max(200), stage: z.enum(STAGES).optional() })
    .safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, 'Send a job id.');
    return;
  }
  const job = getJob(parsed.data.jobId);
  if (!job) {
    fail(res, 404, 'This listing is no longer in the feed.');
    return;
  }
  const existing = db
    .prepare('SELECT * FROM applications WHERE user_id = ? AND job_id = ?')
    .get(req.user!.id, job.id) as ApplicationRow | undefined;
  if (existing) {
    res.json({ application: applicationJson(existing), created: false });
    return;
  }
  const now = new Date().toISOString();
  const id = randomUUID();
  db.prepare(
    `INSERT INTO applications (id, user_id, job_id, title, company, url, location, stage, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    req.user!.id,
    job.id,
    job.title,
    job.company,
    job.url,
    job.location,
    parsed.data.stage ?? 'saved',
    now,
    now,
  );
  db.prepare('INSERT OR IGNORE INTO saved_jobs (user_id, job_id, created_at) VALUES (?, ?, ?)').run(
    req.user!.id,
    job.id,
    now,
  );
  const row = db.prepare('SELECT * FROM applications WHERE id = ?').get(id) as unknown as ApplicationRow;
  res.status(201).json({ application: applicationJson(row), created: true });
});

api.patch('/applications/:id', requireUser, (req, res) => {
  const parsed = z
    .object({
      stage: z.enum(STAGES).optional(),
      notes: z.string().max(4000).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, 'Check the stage and the notes.');
    return;
  }
  const row = db
    .prepare('SELECT * FROM applications WHERE id = ? AND user_id = ?')
    .get(req.params.id ?? '', req.user!.id) as unknown as ApplicationRow | undefined;
  if (!row) {
    fail(res, 404, 'Application not found.');
    return;
  }
  const nextStage = parsed.data.stage ?? row.stage;
  const nextNotes = parsed.data.notes ?? row.notes;
  db.prepare('UPDATE applications SET stage = ?, notes = ?, updated_at = ? WHERE id = ?').run(
    nextStage,
    nextNotes,
    new Date().toISOString(),
    row.id,
  );
  const updated = db.prepare('SELECT * FROM applications WHERE id = ?').get(row.id) as unknown as ApplicationRow;
  res.json({ application: applicationJson(updated) });
});

api.delete('/applications/:id', requireUser, (req, res) => {
  db.prepare('DELETE FROM applications WHERE id = ? AND user_id = ?').run(
    req.params.id ?? '',
    req.user!.id,
  );
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ profile and skills */

api.put('/profile', requireUser, (req, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(1).max(80),
      headline: z.string().trim().max(120).optional(),
      location: z.string().trim().max(120).optional(),
      github: z.string().trim().max(200).optional(),
      linkedin: z.string().trim().max(200).optional(),
      website: z.string().trim().max(200).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, 'Enter a name. Other fields are optional.', parsed.error.flatten());
    return;
  }
  const current = req.user!;
  db.prepare(
    `UPDATE users SET name = ?, headline = ?, location = ?, github = ?, linkedin = ?, website = ? WHERE id = ?`,
  ).run(
    parsed.data.name,
    parsed.data.headline ?? current.headline,
    parsed.data.location ?? current.location,
    parsed.data.github ?? current.github,
    parsed.data.linkedin ?? current.linkedin,
    parsed.data.website ?? current.website,
    current.id,
  );
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(current.id) as unknown as UserRow;
  res.json({ user: publicUser(user) });
});

api.get('/skills', requireUser, (req, res) => {
  const rows = db
    .prepare('SELECT id, name, verified, created_at FROM skills WHERE user_id = ? ORDER BY created_at')
    .all(req.user!.id) as unknown as { id: string; name: string; verified: number; created_at: string }[];
  res.json({
    skills: rows.map((row) => ({ id: row.id, name: row.name, verified: row.verified === 1, createdAt: row.created_at })),
  });
});

api.post('/skills', requireUser, (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(1).max(40) }).safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, 'Enter a skill name of 40 characters or fewer.');
    return;
  }
  const duplicate = db
    .prepare('SELECT id FROM skills WHERE user_id = ? AND lower(name) = lower(?)')
    .get(req.user!.id, parsed.data.name) as unknown as { id: string } | undefined;
  if (duplicate) {
    fail(res, 409, 'That skill is already on your profile.');
    return;
  }
  const id = randomUUID();
  db.prepare('INSERT INTO skills (id, user_id, name, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    req.user!.id,
    parsed.data.name,
    new Date().toISOString(),
  );
  res.status(201).json({ skill: { id, name: parsed.data.name, verified: false } });
});

api.delete('/skills/:id', requireUser, (req, res) => {
  db.prepare('DELETE FROM skills WHERE id = ? AND user_id = ?').run(req.params.id ?? '', req.user!.id);
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ dashboard and analytics */

api.get('/dashboard', requireUser, async (req, res) => {
  try {
    await ensureJobs();
  } catch {
    /* serve what is cached */
  }
  const skills = userSkills(req.user!.id);
  const applications = userApplications(req.user!.id);
  const saved = db
    .prepare('SELECT COUNT(*) AS n FROM saved_jobs WHERE user_id = ?')
    .get(req.user!.id) as { n: number };
  const count = (stage: string) => applications.filter((row) => row.stage === stage).length;
  const applied = applications.filter((row) => row.stage !== 'saved').length;
  const interviews = count('interviewing') + count('offer');
  res.json({
    kpis: {
      matches: skills.length > 0 ? listJobs({ minScore: req.user!.match_threshold, limit: 1000 }, skills).length : 0,
      saved: saved.n,
      applied,
      interviewRate: applied === 0 ? null : Math.round((interviews / applied) * 100),
    },
    topJobs: listJobs({ limit: 5 }, skills),
    applications: applications.slice(0, 5).map(applicationJson),
    skillsUsed: skills.length,
    threshold: req.user!.match_threshold,
  });
});

api.get('/analytics', requireUser, (req, res) => {
  const applications = userApplications(req.user!.id);
  const countStage = (stage: string) => applications.filter((row) => row.stage === stage).length;
  const counts = {
    saved: countStage('saved'),
    applied: countStage('applied'),
    interviewing: countStage('interviewing'),
    offer: countStage('offer'),
    rejected: countStage('rejected'),
  };
  const buckets: { week: string; applied: number }[] = [];
  for (let index = 7; index >= 0; index -= 1) {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    end.setDate(end.getDate() - index * 7);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    const applied = applications.filter((row) => {
      const at = new Date(row.created_at).getTime();
      return at >= start.getTime() && at <= end.getTime();
    }).length;
    buckets.push({ week: start.toISOString().slice(0, 10), applied });
  }
  const total = applications.length;
  const reached = counts.applied + counts.interviewing + counts.offer;
  res.json({
    counts,
    total,
    funnel: [
      { stage: 'Saved', value: total },
      { stage: 'Applied', value: reached },
      { stage: 'Interviewing', value: counts.interviewing + counts.offer },
      { stage: 'Offer', value: counts.offer },
    ],
    weekly: buckets,
    skillsUsed: userSkills(req.user!.id).length,
  });
});

/* ------------------------------------------------------------------ settings, resume */

api.put('/settings', requireUser, (req, res) => {
  const parsed = z
    .object({
      matchThreshold: z.number().int().min(0).max(100).optional(),
      alertsEnabled: z.boolean().optional(),
      roleTypes: z.array(z.enum(['Internship', 'Full-time', 'Part-time', 'Contract'])).max(4).optional(),
      workModes: z.array(z.enum(['Remote', 'Hybrid', 'On-site'])).max(3).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, 'Check the settings values.');
    return;
  }
  const user = req.user!;
  db.prepare(
    'UPDATE users SET match_threshold = ?, alerts_enabled = ?, role_types = ?, work_modes = ? WHERE id = ?',
  ).run(
    parsed.data.matchThreshold ?? user.match_threshold,
    (parsed.data.alertsEnabled ?? user.alerts_enabled === 1) ? 1 : 0,
    JSON.stringify(parsed.data.roleTypes ?? JSON.parse(user.role_types)),
    JSON.stringify(parsed.data.workModes ?? JSON.parse(user.work_modes)),
    user.id,
  );
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
  res.json({ user: publicUser(updated) });
});

api.get('/resume', requireUser, (req, res) => {
  const row = db.prepare('SELECT * FROM resumes WHERE user_id = ?').get(req.user!.id) as unknown as ResumeRow | undefined;
  res.json({
    resume: row
      ? { title: row.title, summary: row.summary, bullets: row.bullets, updatedAt: row.updated_at }
      : { title: '', summary: '', bullets: '', updatedAt: null },
  });
});

api.put('/resume', requireUser, (req, res) => {
  const parsed = z
    .object({
      title: z.string().max(120),
      summary: z.string().max(2000),
      bullets: z.string().max(8000),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, 'The resume fields are too long.');
    return;
  }
  const updatedAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO resumes (user_id, title, summary, bullets, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET title = excluded.title, summary = excluded.summary,
       bullets = excluded.bullets, updated_at = excluded.updated_at`,
  ).run(req.user!.id, parsed.data.title, parsed.data.summary, parsed.data.bullets, updatedAt);
  res.json({ resume: { ...parsed.data, updatedAt } });
});

api.get('/export', requireUser, (req, res) => {
  const id = req.user!.id;
  res.setHeader('Content-Disposition', 'attachment; filename="inthub-export.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    profile: publicUser(req.user!),
    skills: db.prepare('SELECT name, verified FROM skills WHERE user_id = ?').all(id),
    saved: db.prepare('SELECT job_id, created_at FROM saved_jobs WHERE user_id = ?').all(id),
    applications: userApplications(id),
    resume: db.prepare('SELECT title, summary, bullets FROM resumes WHERE user_id = ?').get(id) ?? null,
  });
});

export function health(_req: Request, res: Response): void {
  res.json({ ok: true, jobs: countJobs() });
}
