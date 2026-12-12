import { randomUUID } from 'node:crypto';
import type { Env } from '../../config/env';
import type { Db } from '../../infra/db/client';
import { recordAudit } from '../../infra/audit';
import type { JobQueue } from '../../infra/queue';
import type { JobRow } from '../../infra/db/schema';
import { scoreJob, type JobMatchContext, type ScoreComponents } from '../../matching';

export type { JobMatchContext };
import { badRequest, conflict, forbidden, notFound } from '../../shared/errors';
import { pageMeta, type PageMeta } from '../../shared/http';
import type { CompaniesService } from '../companies/service';
import type { EmailService } from '../notifications/email-service';
import type { UsersRepository } from '../users/repository';
import { arbeitnowJobs, remotiveJobs, type NormalizedJob } from './providers';
import { JobsRepository, type EmployerJobInput, type JobFilters, type JobSort } from './repository';

export interface JobJson {
  id: string;
  source: string;
  title: string;
  company: string;
  companyLogo: string;
  location: string;
  remote: boolean;
  workplaceType: string;
  employmentType: string;
  department: string;
  salary: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  experienceMinYears: number | null;
  experienceMaxYears: number | null;
  description: string;
  responsibilities: string;
  qualifications: string;
  benefits: string;
  educationRequirement: string;
  tags: string[];
  url: string;
  postedAt: string;
  applicationDeadline: string | null;
  vacancyCount: number;
  status: string;
  companyId: string | null;
  fingerprint: string;
  requiredSkills: string[];
  preferredSkills: string[];
  score: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  components: ScoreComponents;
}

export function jobToJson(
  row: JobRow,
  skills: string[],
  context?: JobMatchContext,
  jobSkills?: { required: string[]; preferred: string[] },
): JobJson {
  const scored = scoreJob(row.tags, row.title, skills, {
    ...context,
    requiredSkills: jobSkills?.required ?? context?.requiredSkills,
    preferredSkills: jobSkills?.preferred ?? context?.preferredSkills,
    jobExperienceMinYears: row.experienceMinYears,
    jobExperienceMaxYears: row.experienceMaxYears,
    jobWorkplaceType: row.workplaceType || (row.remote ? 'remote' : 'onsite'),
    jobRemote: row.remote,
    jobLocation: row.location,
    jobSalaryMin: row.salaryMin,
    jobSalaryMax: row.salaryMax,
  });
  return {
    id: row.id,
    source: row.source,
    title: row.title,
    company: row.companyName,
    companyLogo: row.companyLogo,
    location: row.location,
    remote: row.remote,
    workplaceType: row.workplaceType || (row.remote ? 'remote' : 'onsite'),
    employmentType: row.employmentType,
    department: row.department,
    salary: row.salary,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency,
    experienceMinYears: row.experienceMinYears,
    experienceMaxYears: row.experienceMaxYears,
    description: row.description,
    responsibilities: row.responsibilities,
    qualifications: row.qualifications,
    benefits: row.benefits,
    educationRequirement: row.educationRequirement,
    tags: row.tags,
    url: row.url,
    postedAt: row.postedAt?.toISOString() ?? '',
    applicationDeadline: row.applicationDeadline?.toISOString() ?? null,
    vacancyCount: row.vacancyCount,
    status: row.status,
    companyId: row.companyId,
    fingerprint: row.fingerprint,
    requiredSkills: jobSkills?.required ?? [],
    preferredSkills: jobSkills?.preferred ?? [],
    ...scored,
  };
}

/** Collapse cross-source duplicates (same fingerprint) keeping the first in ranked order. */
export function dedupeByFingerprint<T extends { fingerprint: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (item.fingerprint) {
      if (seen.has(item.fingerprint)) continue;
      seen.add(item.fingerprint);
    }
    out.push(item);
  }
  return out;
}

export function isEffectivelyPublished(row: JobRow, now = new Date()): boolean {
  if (row.status !== 'published') return false;
  if (row.applicationDeadline && row.applicationDeadline.getTime() <= now.getTime()) return false;
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return false;
  return true;
}

export interface RefreshResult {
  inserted: number;
  available: number;
  sources: string[];
  fetchedAt: string;
  errors: string[];
}

interface Actor {
  id: string;
  role: string;
}

export class JobsService {
  private refreshing: Promise<RefreshResult> | null = null;

  constructor(
    private readonly env: Env,
    private readonly repo: JobsRepository,
    private readonly companies: CompaniesService,
    private readonly db: Db,
    private readonly queue: JobQueue,
    private readonly email: EmailService,
    private readonly users: UsersRepository,
  ) {}

  async refresh(): Promise<RefreshResult> {
    const fetchedAt = new Date();
    const results = await Promise.allSettled([remotiveJobs(), arbeitnowJobs()]);
    const all: NormalizedJob[] = [];
    const errors: string[] = [];
    const sources: string[] = [];
    const perSource: Array<{ source: string; jobs: NormalizedJob[]; error?: string }> = [];
    results.forEach((result, index) => {
      const label = index === 0 ? 'Remotive' : 'Arbeitnow';
      if (result.status === 'fulfilled') {
        all.push(...result.value);
        if (result.value.length > 0) sources.push(label);
        perSource.push({ source: label, jobs: result.value });
      } else {
        const message = result.reason instanceof Error ? result.reason.message : 'request failed';
        errors.push(`${label}: ${message}`);
        perSource.push({ source: label, jobs: [], error: message });
      }
    });
    let written = 0;
    if (all.length > 0) {
      written = await this.repo.upsertMany(all, fetchedAt);
    }
    for (const entry of perSource) {
      await this.repo.recordIngestionRun({
        source: entry.source,
        status: entry.error ? 'failed' : 'succeeded',
        fetchedCount: entry.jobs.length,
        insertedCount: entry.jobs.length > 0 ? written : 0,
        error: entry.error ?? '',
      });
    }
    return {
      inserted: written,
      available: await this.repo.countAll(),
      sources,
      fetchedAt: fetchedAt.toISOString(),
      errors,
    };
  }

  async ensureFresh(): Promise<void> {
    const at = await this.repo.maxFetchedAt();
    const stale = !at || Date.now() - at.getTime() > this.env.jobCacheMs;
    if (!stale) return;
    if (!this.refreshing) {
      this.refreshing = this.refresh().finally(() => {
        this.refreshing = null;
      });
    }
    await this.refreshing;
  }

  /**
   * Public feed. SQL-filtered + SQL-paginated for newest/salary/relevant(FTS)
   * sorts. When a signed-in candidate has skills and asks for relevance
   * without a text query, scoring needs candidate skills: fetch a bounded
   * SQL-filtered set (500), score, sort deterministically, then paginate.
   */
  private async withSkills(rows: JobRow[], skills: string[], context?: JobMatchContext): Promise<JobJson[]> {
    const skillMap = await this.repo.listSkillsForJobs(rows.map((r) => r.id)).catch(() => new Map());
    return rows.map((row) => jobToJson(row, skills, context, skillMap.get(row.id)));
  }

  async listForUser(input: {
    filters: JobFilters;
    skills: string[];
    minScore?: number;
    sort?: string;
    page: number;
    limit: number;
    candidateContext?: JobMatchContext;
  }): Promise<{ items: JobJson[]; meta: PageMeta; skillsUsed: number }> {
    const sort = (input.sort ?? 'relevant') as JobSort;
    const wantsScoreOrder = sort === 'relevant' && !input.filters.q?.trim() && input.skills.length > 0;

    if (wantsScoreOrder) {
      const rows = await this.repo.listScoreCandidates(input.filters, input.skills, 500);
      let items = await this.withSkills(rows, input.skills, input.candidateContext);
      if (typeof input.minScore === 'number') {
        items = items.filter((job) => (job.score ?? 0) >= input.minScore!);
      }
      items.sort(
        (a, b) =>
          (b.score ?? -1) - (a.score ?? -1) ||
          b.postedAt.localeCompare(a.postedAt) ||
          a.id.localeCompare(b.id),
      );
      items = dedupeByFingerprint(items);
      const total = items.length;
      const paged = items.slice((input.page - 1) * input.limit, input.page * input.limit);
      return { items: paged, meta: pageMeta(input.page, input.limit, total), skillsUsed: input.skills.length };
    }

    const { rows, total } = await this.repo.listPublicPaged(input.filters, {
      page: input.page,
      limit: input.limit,
      sort,
    });
    let items = await this.withSkills(rows, input.skills, input.candidateContext);
    if (typeof input.minScore === 'number') {
      items = items.filter((job) => (job.score ?? 0) >= input.minScore!);
    }
    // SQL paths dedupe in SQL (DISTINCT ON + COUNT DISTINCT in repository);
    // rows from this path are already fingerprint-unique.
    return { items, meta: pageMeta(input.page, input.limit, total), skillsUsed: input.skills.length };
  }

  async suggestions(q: string) {
    return this.repo.suggestions(q);
  }

  async getPublicById(id: string, skills: string[], context?: JobMatchContext): Promise<JobJson> {
    const row = await this.repo.findById(id);
    if (!row || !isEffectivelyPublished(row)) throw notFound('This listing is no longer available.');
    const [item] = await this.withSkills([row], skills, context);
    return item!;
  }

  /** Visible to members/admins regardless of status; to others only when published. */
  async getForActor(actor: Actor | undefined, id: string, skills: string[], context?: JobMatchContext): Promise<JobJson> {
    const row = await this.repo.findById(id);
    if (!row) throw notFound('This listing is no longer available.');
    const toJson = async () => (await this.withSkills([row], skills, context))[0]!;
    if (isEffectivelyPublished(row)) return toJson();
    if (!actor) throw notFound('This listing is no longer available.');
    if (actor.role === 'admin') return toJson();
    if (row.companyId) {
      const ids = await this.companies.companyIdsForUser(actor.id);
      if (ids.includes(row.companyId)) return toJson();
    }
    throw notFound('This listing is no longer available.');
  }

  async findRow(id: string): Promise<JobRow> {
    const row = await this.repo.findById(id);
    if (!row) throw notFound('This listing is no longer available.');
    return row;
  }

  /** Apply-time guard: job must be effectively published. */
  async findApprovable(id: string): Promise<JobRow> {
    const row = await this.repo.findById(id);
    if (!row || !isEffectivelyPublished(row)) throw notFound('This listing is no longer available for applications.');
    return row;
  }

  // Lifecycle -------------------------------------------------------------------
  private async assertCanManageJob(actor: Actor, row: JobRow, requireRecruiterRole = true): Promise<void> {
    if (actor.role === 'admin') return;
    if (!row.companyId) throw forbidden('Only platform administrators can manage ingested listings.');
    const membershipCompanies = await this.companies.companyIdsForUser(actor.id);
    if (!membershipCompanies.includes(row.companyId)) {
      throw forbidden('You are not a member of the company that owns this job.');
    }
    if (requireRecruiterRole) {
      // Membership existence is enough for edit; publish/close checked by role below.
    }
  }

  private async membershipRole(actorId: string, companyId: string): Promise<string | undefined> {
    const mine = await this.companies.listForUser(actorId);
    return mine.find((c) => c.id === companyId)?.membershipRole;
  }

  private async assertCanPublish(actor: Actor, row: JobRow): Promise<void> {
    if (actor.role === 'admin') return;
    if (!row.companyId) throw forbidden('Only platform administrators can manage ingested listings.');
    const role = await this.membershipRole(actor.id, row.companyId);
    if (!role || !['owner', 'admin', 'recruiter'].includes(role)) {
      throw forbidden('Only company owners, admins, or recruiters can publish jobs.');
    }
  }

  async createDraft(
    actor: Actor,
    input: Omit<EmployerJobInput, 'id' | 'companyName'> & { companyId: string },
  ): Promise<JobJson> {
    const company = await this.companies.assertMember(actor, input.companyId);
    const id = randomUUID();
    const row = await this.repo.createEmployerJob({ ...input, id, companyName: company.name });
    await recordAudit(this.db, {
      actorUserId: actor.id, action: 'job.created_draft', entityType: 'job', entityId: row.id,
      metadata: { companyId: row.companyId },
    });
    return jobToJson(row, []);
  }

  async updateJob(actor: Actor, id: string, patch: Partial<EmployerJobInput>): Promise<JobJson> {
    const row = await this.findRow(id);
    await this.assertCanManageJob(actor, row, false);
    const updated = await this.repo.update(id, patch);
    if (!updated) throw notFound('Job not found.');
    return jobToJson(updated, []);
  }

  async transition(actor: Actor, id: string, action: 'publish' | 'pause' | 'reopen' | 'close' | 'archive'): Promise<JobJson> {
    const row = await this.findRow(id);
    const from = row.status;
    if (action === 'publish' || action === 'reopen') {
      await this.assertCanPublish(actor, row);
      if (from !== 'draft' && from !== 'paused') throw conflict(`Cannot ${action} a job in status '${from}'.`);
      if (!row.title.trim() || !row.description.trim() || !row.url.trim()) {
        throw badRequest('A published job needs a title, description, and apply URL.');
      }
      if (row.applicationDeadline && row.applicationDeadline.getTime() <= Date.now()) {
        throw badRequest('Application deadline is in the past.');
      }
      const updated = await this.repo.setStatus(id, 'published', {
        publishedAt: row.publishedAt ?? new Date(),
        closedAt: null,
      });
      await recordAudit(this.db, {
        actorUserId: actor.id, action: 'job.published', entityType: 'job', entityId: id, metadata: { from },
      });
      await this.enqueueJobPublishedNotifications(updated!);
      return jobToJson(updated!, []);
    }
    if (action === 'pause') {
      await this.assertCanPublish(actor, row);
      if (from !== 'published') throw conflict(`Cannot pause a job in status '${from}'.`);
      const updated = await this.repo.setStatus(id, 'paused');
      await recordAudit(this.db, { actorUserId: actor.id, action: 'job.paused', entityType: 'job', entityId: id });
      return jobToJson(updated!, []);
    }
    if (action === 'close') {
      await this.assertCanPublish(actor, row);
      if (from !== 'published' && from !== 'paused') throw conflict(`Cannot close a job in status '${from}'.`);
      const updated = await this.repo.setStatus(id, 'closed', { closedAt: new Date() });
      await recordAudit(this.db, { actorUserId: actor.id, action: 'job.closed', entityType: 'job', entityId: id });
      return jobToJson(updated!, []);
    }
    // archive
    await this.assertCanManageJob(actor, row, false);
    if (from === 'archived') throw conflict('Job is already archived.');
    const updated = await this.repo.setStatus(id, 'archived', { closedAt: row.closedAt ?? new Date() });
    await recordAudit(this.db, { actorUserId: actor.id, action: 'job.archived', entityType: 'job', entityId: id });
    return jobToJson(updated!, []);
  }

  private async enqueueJobPublishedNotifications(row: JobRow): Promise<void> {
    if (!row.companyId) return;
    const memberIds = await this.companies.memberIdsOf(row.companyId);
    for (const memberId of memberIds) {
      await this.queue.enqueue(
        'application.notification',
        {
          userId: memberId,
          type: 'job.published',
          title: `Job published: ${row.title}`,
          body: `${row.companyName} published a new role.`,
          relatedJobId: row.id,
          dedupeKey: `job-published:${row.id}:${memberId}`,
        },
        { idempotencyKey: `job-published:${row.id}:${memberId}` },
      );
      const member = await this.users.findById(memberId).catch(() => undefined);
      if (member) {
        await this.email.enqueue({
          userId: memberId,
          to: member.email,
          template: 'job_published',
          data: { jobTitle: row.title, companyName: row.companyName },
          idempotencyKey: `email:job-published:${row.id}:${memberId}`,
          metadata: { jobId: row.id, event: 'job.published' },
        });
      }
    }
  }

  /** Worker sweep: expire due jobs + notify about expiring/expired jobs. Returns counts. */
  async expireDueJobs(): Promise<{ expired: number; expiringSoon: number }> {
    const expired = await this.repo.expireDue();
    for (const row of expired) {
      await recordAudit(this.db, {
        actorUserId: null, action: 'job.expired', entityType: 'job', entityId: row.id,
      });
      if (row.companyId) {
        const memberIds = await this.companies.memberIdsOf(row.companyId);
        for (const memberId of memberIds) {
          await this.queue.enqueue(
            'application.notification',
            {
              userId: memberId,
              type: 'job.expired',
              title: `Job expired: ${row.title}`,
              body: 'This listing passed its application deadline and is no longer live.',
              relatedJobId: row.id,
              dedupeKey: `job-expired:${row.id}:${memberId}`,
            },
            { idempotencyKey: `job-expired:${row.id}:${memberId}` },
          );
        }
      }
    }
    const soon = await this.repo.expiringSoon(3);
    for (const row of soon) {
      if (!row.companyId) continue;
      const memberIds = await this.companies.memberIdsOf(row.companyId);
      const day = row.deadline ? row.deadline.toISOString().slice(0, 10) : 'soon';
      for (const memberId of memberIds) {
        await this.queue.enqueue(
          'application.notification',
          {
            userId: memberId,
            type: 'job.expiring_soon',
            title: `Job expiring soon: ${row.title}`,
            body: `Application deadline is ${day}.`,
            relatedJobId: row.id,
            dedupeKey: `job-expiring:${row.id}:${day}:${memberId}`,
          },
          { idempotencyKey: `job-expiring:${row.id}:${day}:${memberId}` },
        );
      }
    }
    return { expired: expired.length, expiringSoon: soon.length };
  }

  async listForCompany(actor: Actor, companyId: string, status?: string): Promise<JobJson[]> {
    await this.companies.assertMember(actor, companyId);
    const rows = await this.repo.listByCompany(companyId, status);
    return rows.map((r) => jobToJson(r, []));
  }

  // Saved jobs ------------------------------------------------------------------
  async listSaved(userId: string, skills: string[]): Promise<JobJson[]> {
    const rows = await this.repo.listSavedForUser(userId);
    return rows.map((row) => jobToJson(row, skills));
  }

  async listSavedPaged(userId: string, skills: string[], page: number, limit: number) {
    const { rows, total } = await this.repo.listSavedPaged(userId, page, limit);
    return { items: rows.map((row) => jobToJson(row, skills)), meta: pageMeta(page, limit, total) };
  }

  async isSaved(userId: string, jobId: string): Promise<boolean> {
    return this.repo.isSaved(userId, jobId);
  }

  async save(userId: string, jobId: string): Promise<void> {
    await this.findRow(jobId);
    await this.repo.save(userId, jobId);
  }

  async unsave(userId: string, jobId: string): Promise<void> {
    await this.repo.unsave(userId, jobId);
  }
}

export type { JobFilters, JobSort, EmployerJobInput };
