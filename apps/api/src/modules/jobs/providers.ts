import { stripHtml } from '../../matching';
import { computeJobFingerprint } from '@inthub/matching-engine';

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
  fingerprint: string;
}

/** Deterministic cross-source duplicate fingerprint (P7): normalized company|title|location|description-lede. */
export { computeJobFingerprint as computeFingerprint };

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
export async function remotiveJobs(): Promise<NormalizedJob[]> {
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
      fingerprint: computeJobFingerprint(asText(job.company_name) || 'Unnamed company', title, asText(job.candidate_required_location) || 'Remote', stripHtml(asText(job.description)).slice(0, 1200)),
    });
  }
  return out;
}

/** Arbeitnow: GET /api/job-board-api, page 1 = 300 rows, HTML entities escaped, no salary field. */
export async function arbeitnowJobs(): Promise<NormalizedJob[]> {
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
      fingerprint: computeJobFingerprint(asText(job.company_name) || 'Unnamed company', title, asText(job.location) || 'Not stated', stripHtml(asText(job.description)).slice(0, 1200)),
    });
  }
  return out;
}
