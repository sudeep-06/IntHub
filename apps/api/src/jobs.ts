import { scoreJob, stripHtml } from './matching';
import { db, type JobRow } from './db';
import { env } from './env';

export interface NormalizedJob {
  id: string;
  source: string;
  sourceId: string;
  title: string;
  company: string;
  companyLogo: string;
  location: string;
  remote: boolean;
  employmentType: string;
  salary: string;
  description: string;
  tags: string[];
  url: string;
  postedAt: string;
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((tag) => (typeof tag === 'string' ? tag.trim() : ''))
    .filter((tag) => tag.length > 0 && tag.length <= 40)
    .slice(0, 12);
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: 'application/json', 'user-agent': 'IntHub/0.1 (+https://github.com/inthub)' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.json();
}

/** Remotive: GET /api/remote-jobs, CORS open, limit parameter is ignored by the provider. */
async function remotiveJobs(): Promise<NormalizedJob[]> {
  const payload = (await fetchJson('https://remotive.com/api/remote-jobs')) as { jobs?: unknown[] };
  const rows = Array.isArray(payload.jobs) ? payload.jobs : [];
  const out: NormalizedJob[] = [];
  for (const raw of rows) {
    const job = raw as Record<string, unknown>;
    const sourceId = String(job.id ?? '');
    const title = asText(job.title);
    if (!sourceId || !title) continue;
    out.push({
      id: `remotive:${sourceId}`,
      source: 'Remotive',
      sourceId,
      title,
      company: asText(job.company_name) || 'Unnamed company',
      companyLogo: asText(job.company_logo),
      location: asText(job.candidate_required_location) || 'Remote',
      remote: true,
      employmentType: asText(job.job_type).replace(/_/g, ' '),
      salary: asText(job.salary),
      description: stripHtml(asText(job.description)).slice(0, 1200),
      tags: asTags(job.tags),
      url: asText(job.url),
      postedAt: asText(job.publication_date),
    });
  }
  return out;
}

/** Arbeitnow: GET /api/job-board-api, page 1 = 300 rows, HTML entities escaped, no salary field. */
async function arbeitnowJobs(): Promise<NormalizedJob[]> {
  const payload = (await fetchJson('https://www.arbeitnow.com/api/job-board-api')) as { data?: unknown[] };
  const rows = Array.isArray(payload.data) ? payload.data : [];
  const out: NormalizedJob[] = [];
  for (const raw of rows) {
    const job = raw as Record<string, unknown>;
    const sourceId = asText(job.slug);
    const title = asText(job.title);
    if (!sourceId || !title) continue;
    out.push({
      id: `arbeitnow:${sourceId}`,
      source: 'Arbeitnow',
      sourceId,
      title,
      company: asText(job.company_name) || 'Unnamed company',
      companyLogo: '',
      location: asText(job.location) || 'Not stated',
      remote: job.remote === true,
      employmentType: asTags(job.job_types).join(', '),
      salary: '',
      description: stripHtml(asText(job.description)).slice(0, 1200),
      tags: asTags(job.tags),
      url: asText(job.url),
      postedAt: job.created_at ? new Date(Number(job.created_at) * 1000).toISOString() : '',
    });
  }
  return out;
}

const upsert = db.prepare(`
  INSERT INTO jobs (id, source, source_id, title, company, company_logo, location, remote,
                    employment_type, salary, description, tags, url, posted_at, fetched_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    title = excluded.title, company = excluded.company, company_logo = excluded.company_logo,
    location = excluded.location, remote = excluded.remote, employment_type = excluded.employment_type,
    salary = excluded.salary, description = excluded.description, tags = excluded.tags,
    url = excluded.url, posted_at = excluded.posted_at, fetched_at = excluded.fetched_at
`);

export interface RefreshResult {
  inserted: number;
  available: number;
  sources: string[];
  fetchedAt: string;
  errors: string[];
}

export async function refreshJobs(): Promise<RefreshResult> {
  const fetchedAt = new Date().toISOString();
  const results = await Promise.allSettled([remotiveJobs(), arbeitnowJobs()]);
  const jobs: NormalizedJob[] = [];
  const errors: string[] = [];
  const sources: string[] = [];
  results.forEach((result, index) => {
    const label = index === 0 ? 'Remotive' : 'Arbeitnow';
    if (result.status === 'fulfilled') {
      jobs.push(...result.value);
      if (result.value.length > 0) sources.push(label);
    } else {
      errors.push(`${label}: ${result.reason instanceof Error ? result.reason.message : 'request failed'}`);
    }
  });

  if (jobs.length > 0) {
    db.exec('BEGIN');
    try {
      for (const job of jobs) {
        upsert.run(
          job.id,
          job.source,
          job.sourceId,
          job.title,
          job.company,
          job.companyLogo,
          job.location,
          job.remote ? 1 : 0,
          job.employmentType,
          job.salary,
          job.description,
          JSON.stringify(job.tags),
          job.url,
          job.postedAt,
          fetchedAt,
        );
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return { inserted: jobs.length, available: countJobs(), sources, fetchedAt, errors };
}

export function cacheFetchedAt(): string | null {
  const row = db.prepare('SELECT MAX(fetched_at) AS at FROM jobs').get() as { at: string | null } | undefined;
  return row?.at ?? null;
}

export function countJobs(): number {
  const row = db.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number };
  return row.n;
}

let refreshing: Promise<RefreshResult> | null = null;

/** Refresh when the cache is empty or old. Concurrent callers share one request. */
export async function ensureJobs(): Promise<void> {
  const at = cacheFetchedAt();
  const stale = !at || Date.now() - new Date(at).getTime() > env.jobCacheMs;
  if (!stale) return;
  if (!refreshing) {
    refreshing = refreshJobs().finally(() => {
      refreshing = null;
    });
  }
  await refreshing;
}

export interface JobJson {
  id: string;
  source: string;
  title: string;
  company: string;
  companyLogo: string;
  location: string;
  remote: boolean;
  employmentType: string;
  salary: string;
  description: string;
  tags: string[];
  url: string;
  postedAt: string;
  score: number | null;
  matchedSkills: string[];
  missingSkills: string[];
}

export function jobToJson(row: JobRow, skills: string[]): JobJson {
  const tags = JSON.parse(row.tags) as string[];
  return {
    id: row.id,
    source: row.source,
    title: row.title,
    company: row.company,
    companyLogo: row.company_logo,
    location: row.location,
    remote: row.remote === 1,
    employmentType: row.employment_type,
    salary: row.salary,
    description: row.description,
    tags,
    url: row.url,
    postedAt: row.posted_at,
    ...scoreJob(tags, row.title, skills),
  };
}

export function getJob(id: string): JobRow | undefined {
  return db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as unknown as JobRow | undefined;
}

export interface ListOptions {
  q?: string;
  remoteOnly?: boolean;
  minScore?: number;
  limit?: number;
}

export function listJobs(options: ListOptions, skills: string[]): JobJson[] {
  const rows = db.prepare('SELECT * FROM jobs').all() as unknown as JobRow[];
  const query = options.q?.trim().toLowerCase() ?? '';
  let items = rows.map((row) => jobToJson(row, skills));
  if (query) {
    items = items.filter((job) =>
      [job.title, job.company, job.location, job.tags.join(' ')].join(' ').toLowerCase().includes(query),
    );
  }
  if (options.remoteOnly) items = items.filter((job) => job.remote);
  if (typeof options.minScore === 'number') items = items.filter((job) => (job.score ?? 0) >= options.minScore!);
  items.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.postedAt.localeCompare(a.postedAt));
  return items.slice(0, options.limit ?? 50);
}
