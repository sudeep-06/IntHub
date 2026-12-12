import { and, asc, count, desc, eq, gte, ilike, isNull, lt, max, or, sql } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import { companies, ingestionRuns, jobs, jobSkills, savedJobs, type JobRow } from '../../infra/db/schema';
import { computeFingerprint, type NormalizedJob } from './providers';

export interface JobFilters {
  q?: string;
  remoteOnly?: boolean;
  employmentType?: string;
  workplaceType?: string;
  location?: string;
  source?: string;
  companyId?: string;
  industry?: string;
  status?: string;
  salaryMin?: number;
  salaryMax?: number;
  experienceMin?: number;
  experienceMax?: number;
  postedWithinDays?: number;
  requiredSkills?: string[];
}

export type JobSort = 'newest' | 'relevant' | 'salary_asc' | 'salary_desc';

export interface EmployerJobInput {
  id: string;
  companyId: string;
  companyName: string;
  title: string;
  department?: string;
  location?: string;
  remote?: boolean;
  workplaceType?: string;
  employmentType?: string;
  salary?: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string;
  experienceMinYears?: number | null;
  experienceMaxYears?: number | null;
  responsibilities?: string;
  qualifications?: string;
  benefits?: string;
  educationRequirement?: string;
  description?: string;
  tags?: string[];
  requiredSkills?: string[];
  preferredSkills?: string[];
  url?: string;
  applicationDeadline?: Date | null;
  vacancyCount?: number;
}

export class JobsRepository {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<JobRow | undefined> {
    const [row] = await this.db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    return row;
  }

  async countAll(): Promise<number> {
    const [row] = await this.db.select({ n: count() }).from(jobs);
    return row?.n ?? 0;
  }

  async maxFetchedAt(): Promise<Date | null> {
    const [row] = await this.db.select({ at: max(jobs.fetchedAt) }).from(jobs);
    return row?.at ?? null;
  }

  private buildConditions(filters: JobFilters, publicOnly: boolean) {
    const conditions = [];
    if (publicOnly) {
      conditions.push(eq(jobs.status, 'published'));
      conditions.push(sql`(${jobs.applicationDeadline} IS NULL OR ${jobs.applicationDeadline} > now())`);
      conditions.push(sql`(${jobs.expiresAt} IS NULL OR ${jobs.expiresAt} > now())`);
    } else if (filters.status) {
      conditions.push(eq(jobs.status, filters.status));
    }
    if (filters.remoteOnly) conditions.push(eq(jobs.remote, true));
    if (filters.workplaceType) conditions.push(eq(jobs.workplaceType, filters.workplaceType));
    if (filters.employmentType) conditions.push(ilike(jobs.employmentType, `%${filters.employmentType}%`));
    if (filters.location) conditions.push(ilike(jobs.location, `%${filters.location}%`));
    if (filters.source) conditions.push(eq(jobs.source, filters.source));
    if (filters.companyId) conditions.push(eq(jobs.companyId, filters.companyId));
    if (filters.q?.trim()) {
      conditions.push(sql`${jobs.id} IS NOT NULL AND search_vector @@ plainto_tsquery('english', ${filters.q.trim()})`);
    }
    if (typeof filters.salaryMin === 'number') {
      conditions.push(sql`(${jobs.salaryMax} IS NULL OR ${jobs.salaryMax} >= ${filters.salaryMin})`);
    }
    if (typeof filters.salaryMax === 'number') {
      conditions.push(sql`(${jobs.salaryMin} IS NULL OR ${jobs.salaryMin} <= ${filters.salaryMax})`);
    }
    if (typeof filters.experienceMin === 'number') {
      conditions.push(sql`(${jobs.experienceMaxYears} IS NULL OR ${jobs.experienceMaxYears} >= ${filters.experienceMin})`);
    }
    if (typeof filters.experienceMax === 'number') {
      conditions.push(sql`(${jobs.experienceMinYears} IS NULL OR ${jobs.experienceMinYears} <= ${filters.experienceMax})`);
    }
    if (typeof filters.postedWithinDays === 'number' && filters.postedWithinDays > 0) {
      conditions.push(gte(jobs.postedAt, new Date(Date.now() - filters.postedWithinDays * 86_400_000)));
    }
    if (filters.requiredSkills && filters.requiredSkills.length > 0) {
      const wanted = filters.requiredSkills.map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (wanted.length > 0) {
        // GIN overlap on the trigger-maintained lowercase-tags column (0005).
        conditions.push(
          sql`${jobs.tagsLower} && ARRAY[${sql.join(wanted.map((w) => sql`${w}`), sql`, `)}]::text[]`,
        );
      }
    }
    return conditions;
  }

  private orderBy(sort: JobSort, hasQuery: boolean) {
    switch (sort) {
      case 'salary_desc':
        return sql`${jobs.salaryMax} DESC NULLS LAST, ${jobs.postedAt} DESC NULLS LAST, ${jobs.id} ASC`;
      case 'salary_asc':
        return sql`${jobs.salaryMax} ASC NULLS LAST, ${jobs.postedAt} DESC NULLS LAST, ${jobs.id} ASC`;
      case 'relevant':
        return hasQuery
          ? sql`ts_rank(search_vector, plainto_tsquery('english', ${''})) DESC` // placeholder replaced below
          : sql`${jobs.postedAt} DESC NULLS LAST, ${jobs.id} ASC`;
      default:
        return sql`${jobs.postedAt} DESC NULLS LAST, ${jobs.id} ASC`;
    }
  }

  /** SQL-paginated public feed. Industry filtering joins companies (employer jobs). */
  /** Dedupe key: fingerprint when present, else the row id (legacy rows stay unique). */
  private dedupeKey() {
    return sql<string>`CASE WHEN ${jobs.fingerprint} <> '' THEN ${jobs.fingerprint} ELSE ${jobs.id} END`;
  }

  async listPublicPaged(
    filters: JobFilters,
    input: { page: number; limit: number; sort: JobSort },
  ): Promise<{ rows: JobRow[]; total: number }> {
    const conditions = this.buildConditions(filters, true);
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const hasQuery = Boolean(filters.q?.trim());
    const dedupeKey = this.dedupeKey();

    const order = this.orderBy(input.sort, hasQuery);
    // P7 relevance: FTS rank + exact-title-phrase boost + small recency term.
    // Deterministic and documented in P7_SEARCH_IMPLEMENTATION_REPORT.md.
    const relevantOrder =
      input.sort === 'relevant' && hasQuery
        ? (() => {
            const q = filters.q!.trim();
            const likePattern = `%${q.replace(/[%_\\]/g, '\\$&')}%`;
            return sql`ts_rank(search_vector, plainto_tsquery('english', ${q})) + (CASE WHEN ${jobs.title} ILIKE ${likePattern} THEN 0.5 ELSE 0 END) + 0.05 / (1.0 + EXTRACT(EPOCH FROM (now() - coalesce(${jobs.postedAt}, now()))) / 86400.0) DESC, ${jobs.postedAt} DESC NULLS LAST, ${jobs.id} ASC`;
          })()
        : order;

    if (filters.industry) {
      const industryWhere = and(...(where ? [where] : []), ilike(companies.industry, `%${filters.industry}%`));
      const [rows, totalRows] = await Promise.all([
        this.db
          .selectDistinctOn([dedupeKey], { job: jobs })
          .from(jobs)
          .innerJoin(companies, eq(jobs.companyId, companies.id))
          .where(industryWhere)
          .orderBy(dedupeKey, relevantOrder)
          .limit(input.limit)
          .offset((input.page - 1) * input.limit),
        this.db.execute(
          sql`SELECT count(*)::int AS n FROM (SELECT 1 FROM ${jobs} INNER JOIN ${companies} ON ${jobs.companyId} = ${companies.id} WHERE ${industryWhere} GROUP BY ${dedupeKey}) AS deduped`,
        ),
      ]);
      const industryTotal = (totalRows.rows as Array<{ n: number }>)[0]?.n ?? 0;
      return { rows: rows.map((r) => r.job), total: Number(industryTotal) };
    }

    const [rows, totalRows] = await Promise.all([
      this.db
        .selectDistinctOn([dedupeKey])
        .from(jobs)
        .where(where)
        .orderBy(dedupeKey, relevantOrder)
        .limit(input.limit)
        .offset((input.page - 1) * input.limit),
      this.db.execute(
        sql`SELECT count(*)::int AS n FROM (SELECT 1 FROM ${jobs} WHERE ${where ?? sql`true`} GROUP BY ${dedupeKey}) AS deduped`,
      ),
    ]);
    return { rows, total: Number((totalRows.rows as Array<{ n: number }>)[0]?.n ?? 0) };
  }

  /** Bounded candidate fetch for score-based relevance ordering (documented P1/P2 path). */
  async listPublicCandidates(filters: JobFilters, take = 500): Promise<JobRow[]> {
    const conditions = this.buildConditions(filters, true);
    return this.db
      .select()
      .from(jobs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(jobs.postedAt))
      .limit(take);
  }

  /**
   * Bounded candidate window for exact in-process scoring (P8): SQL orders by
   * cheap exact tag-overlap (tags_lower GIN) DESC, then recency/id — so the
   * bounded window contains the likely top matches instead of merely the
   * newest 500. Exact substring scoring still runs in the service.
   */
  async listScoreCandidates(filters: JobFilters, skills: string[], take = 500): Promise<JobRow[]> {
    const conditions = this.buildConditions(filters, true);
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const wanted = skills.map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (wanted.length === 0) {
      return this.db.select().from(jobs).where(where).orderBy(desc(jobs.postedAt)).limit(take);
    }
    return this.db
      .select()
      .from(jobs)
      .where(where)
      .orderBy(
        sql`(SELECT count(*) FROM unnest(${jobs.tagsLower}) AS t(v) WHERE t.v = ANY(ARRAY[${sql.join(wanted.map((w) => sql`${w}`), sql`, `)}]::text[])) DESC`,
        desc(jobs.postedAt),
        asc(jobs.id),
      )
      .limit(take);
  }

  async listByCompany(companyId: string, status?: string): Promise<JobRow[]> {
    const conditions = [eq(jobs.companyId, companyId)];
    if (status) conditions.push(eq(jobs.status, status));
    return this.db.select().from(jobs).where(and(...conditions)).orderBy(desc(jobs.updatedAt));
  }

  async listAllPaged(input: { page: number; limit: number; status?: string; q?: string }): Promise<{ rows: JobRow[]; total: number }> {
    const conditions = [];
    if (input.status) conditions.push(eq(jobs.status, input.status));
    if (input.q) {
      const pattern = `%${input.q}%`;
      conditions.push(or(ilike(jobs.title, pattern), ilike(jobs.companyName, pattern))!);
    }
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const [rows, totalRows] = await Promise.all([
      this.db.select().from(jobs).where(where).orderBy(desc(jobs.updatedAt)).limit(input.limit).offset((input.page - 1) * input.limit),
      this.db.select({ n: count() }).from(jobs).where(where),
    ]);
    return { rows, total: totalRows[0]?.n ?? 0 };
  }

  async upsertMany(list: NormalizedJob[], fetchedAt: Date): Promise<number> {
    if (list.length === 0) return 0;
    return this.db.transaction(async (tx) => {
      let written = 0;
      for (const job of list) {
        const postedAt = job.postedAt ? new Date(job.postedAt) : null;
        const safePostedAt = postedAt && !Number.isNaN(postedAt.getTime()) ? postedAt : null;
        await tx
          .insert(jobs)
          .values({
            id: job.id,
            source: job.source,
            sourceId: job.sourceId,
            title: job.title,
            companyName: job.company,
            companyLogo: job.companyLogo,
            location: job.location,
            remote: job.remote,
            workplaceType: job.remote ? 'remote' : 'onsite',
            employmentType: job.employmentType,
            salary: job.salary,
            description: job.description,
            tags: job.tags,
            url: job.url,
            postedAt: safePostedAt,
            publishedAt: safePostedAt,
            status: 'published',
            fingerprint: job.fingerprint,
            fetchedAt,
          })
          .onConflictDoUpdate({
            target: jobs.id,
            set: {
              title: job.title,
              companyName: job.company,
              companyLogo: job.companyLogo,
              location: job.location,
              remote: job.remote,
              workplaceType: job.remote ? 'remote' : 'onsite',
              employmentType: job.employmentType,
              salary: job.salary,
              description: job.description,
              tags: job.tags,
              url: job.url,
              postedAt: safePostedAt,
              fingerprint: job.fingerprint,
              fetchedAt,
              status: sql`CASE WHEN ${jobs.status} = 'archived' THEN 'archived' ELSE 'published' END`,
            },
          });
        written += 1;
      }
      return written;
    });
  }

  async createEmployerJob(input: EmployerJobInput): Promise<JobRow> {
    const fingerprint = computeFingerprint(
      input.companyName,
      input.title,
      input.location ?? '',
      input.description ?? '',
    );
    const [row] = await this.db
      .insert(jobs)
      .values({
        fingerprint,
        id: input.id,
        source: 'inthub',
        sourceId: input.id,
        companyId: input.companyId,
        title: input.title,
        companyName: input.companyName,
        department: input.department ?? '',
        location: input.location ?? '',
        remote: input.remote ?? false,
        workplaceType: input.workplaceType ?? (input.remote ? 'remote' : 'onsite'),
        employmentType: input.employmentType ?? '',
        salary: input.salary ?? '',
        salaryMin: input.salaryMin ?? null,
        salaryMax: input.salaryMax ?? null,
        salaryCurrency: input.salaryCurrency ?? '',
        experienceMinYears: input.experienceMinYears ?? null,
        experienceMaxYears: input.experienceMaxYears ?? null,
        responsibilities: input.responsibilities ?? '',
        qualifications: input.qualifications ?? '',
        benefits: input.benefits ?? '',
        educationRequirement: input.educationRequirement ?? '',
        description: input.description ?? '',
        tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean),
        url: input.url ?? `https://inthub.app/jobs/${input.id}`,
        applicationDeadline: input.applicationDeadline ?? null,
        vacancyCount: input.vacancyCount ?? 1,
        status: 'draft',
        postedAt: new Date(),
        fetchedAt: new Date(),
      })
      .returning();
    if (!row) throw new Error('Job insert failed.');
    const skillRows = [
      ...(input.requiredSkills ?? []).map((name) => ({ jobId: row.id, skillName: name.trim().toLowerCase(), required: true })),
      ...(input.preferredSkills ?? []).map((name) => ({ jobId: row.id, skillName: name.trim().toLowerCase(), required: false })),
    ].filter((r) => r.skillName.length > 0);
    const uniqueSkills = Array.from(new Map(skillRows.map((r) => [r.skillName, r])).values());
    if (uniqueSkills.length > 0) {
      await this.db.insert(jobSkills).values(uniqueSkills).onConflictDoNothing();
    }
    return row;
  }

  /** Batch required/preferred skills for a page of jobs (single query, no N+1). */
  async listSkillsForJobs(ids: string[]): Promise<Map<string, { required: string[]; preferred: string[] }>> {
    const map = new Map<string, { required: string[]; preferred: string[] }>();
    if (ids.length === 0) return map;
    const rows = await this.db
      .select()
      .from(jobSkills)
      .where(sql`${jobSkills.jobId} IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
    for (const r of rows) {
      const entry = map.get(r.jobId) ?? { required: [], preferred: [] };
      if (r.required) entry.required.push(r.skillName);
      else entry.preferred.push(r.skillName);
      map.set(r.jobId, entry);
    }
    return map;
  }

  /** Search suggestions from real platform data (company names + tags). */
  async suggestions(q: string): Promise<{ companies: string[]; skills: string[] }> {
    const pattern = `%${q}%`;
    const [companyRows, skillRows] = await Promise.all([
      this.db
        .selectDistinct({ name: jobs.companyName })
        .from(jobs)
        .where(and(eq(jobs.status, 'published'), ilike(jobs.companyName, pattern)))
        .limit(6),
      this.db.execute(
        sql`SELECT DISTINCT t AS name FROM jobs, unnest(tags_lower) AS t WHERE status = 'published' AND t ILIKE ${pattern} LIMIT 6`,
      ),
    ]);
    const skills = (skillRows.rows as Array<{ name: string }>).map((r) => r.name);
    return { companies: companyRows.map((r) => r.name), skills };
  }

  async update(id: string, patch: Partial<EmployerJobInput>): Promise<JobRow | undefined> {
    const [row] = await this.db
      .update(jobs)
      .set({
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.department !== undefined ? { department: patch.department } : {}),
        ...(patch.location !== undefined ? { location: patch.location } : {}),
        ...(patch.remote !== undefined ? { remote: patch.remote } : {}),
        ...(patch.workplaceType !== undefined ? { workplaceType: patch.workplaceType } : {}),
        ...(patch.employmentType !== undefined ? { employmentType: patch.employmentType } : {}),
        ...(patch.salary !== undefined ? { salary: patch.salary } : {}),
        ...(patch.salaryMin !== undefined ? { salaryMin: patch.salaryMin } : {}),
        ...(patch.salaryMax !== undefined ? { salaryMax: patch.salaryMax } : {}),
        ...(patch.salaryCurrency !== undefined ? { salaryCurrency: patch.salaryCurrency } : {}),
        ...(patch.experienceMinYears !== undefined ? { experienceMinYears: patch.experienceMinYears } : {}),
        ...(patch.experienceMaxYears !== undefined ? { experienceMaxYears: patch.experienceMaxYears } : {}),
        ...(patch.responsibilities !== undefined ? { responsibilities: patch.responsibilities } : {}),
        ...(patch.qualifications !== undefined ? { qualifications: patch.qualifications } : {}),
        ...(patch.benefits !== undefined ? { benefits: patch.benefits } : {}),
        ...(patch.educationRequirement !== undefined ? { educationRequirement: patch.educationRequirement } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.tags !== undefined ? { tags: patch.tags.map((t) => t.trim()).filter(Boolean) } : {}),
        ...(patch.url !== undefined ? { url: patch.url } : {}),
        ...(patch.applicationDeadline !== undefined ? { applicationDeadline: patch.applicationDeadline } : {}),
        ...(patch.vacancyCount !== undefined ? { vacancyCount: patch.vacancyCount } : {}),
      })
      .where(eq(jobs.id, id))
      .returning();
    return row;
  }

  async setStatus(id: string, status: string, patch: { publishedAt?: Date; closedAt?: Date | null } = {}): Promise<JobRow | undefined> {
    const [row] = await this.db
      .update(jobs)
      .set({ status, ...patch })
      .where(eq(jobs.id, id))
      .returning();
    return row;
  }

  /** Expire published jobs past deadline/expiry. Returns expired rows for notifications. */
  async expireDue(now = new Date()): Promise<Array<{ id: string; companyId: string | null; title: string }>> {
    const due = await this.db
      .select({ id: jobs.id, companyId: jobs.companyId, title: jobs.title })
      .from(jobs)
      .where(
        and(
          eq(jobs.status, 'published'),
          or(lt(jobs.applicationDeadline, now), lt(jobs.expiresAt, now))!,
        ),
      );
    for (const row of due) {
      await this.db.update(jobs).set({ status: 'expired' }).where(eq(jobs.id, row.id));
    }
    return due;
  }

  async expiringSoon(withinDays = 3, now = new Date()): Promise<Array<{ id: string; companyId: string | null; title: string; deadline: Date | null }>> {
    const until = new Date(now.getTime() + withinDays * 86_400_000);
    return this.db
      .select({ id: jobs.id, companyId: jobs.companyId, title: jobs.title, deadline: jobs.applicationDeadline })
      .from(jobs)
      .where(
        and(
          eq(jobs.status, 'published'),
          gte(jobs.applicationDeadline, now),
          lt(jobs.applicationDeadline, until),
        ),
      );
  }

  async recordIngestionRun(input: {
    source: string;
    status: string;
    fetchedCount: number;
    insertedCount: number;
    error?: string;
  }): Promise<void> {
    await this.db.insert(ingestionRuns).values({ ...input, finishedAt: new Date() });
  }

  async savedJobIdsForUser(userId: string): Promise<string[]> {
    const rows = await this.db.select({ jobId: savedJobs.jobId }).from(savedJobs).where(eq(savedJobs.userId, userId));
    return rows.map((r) => r.jobId);
  }

  async listSavedForUser(userId: string): Promise<JobRow[]> {
    const rows = await this.db
      .select({ job: jobs })
      .from(savedJobs)
      .innerJoin(jobs, eq(savedJobs.jobId, jobs.id))
      .where(eq(savedJobs.userId, userId))
      .orderBy(desc(savedJobs.createdAt));
    return rows.map((r) => r.job);
  }

  async listSavedPaged(userId: string, page: number, limit: number): Promise<{ rows: JobRow[]; total: number }> {
    const rows = await this.db
      .select({ job: jobs })
      .from(savedJobs)
      .innerJoin(jobs, eq(savedJobs.jobId, jobs.id))
      .where(eq(savedJobs.userId, userId))
      .orderBy(desc(savedJobs.createdAt))
      .limit(limit)
      .offset((page - 1) * limit);
    const [totalRow] = await this.db.select({ n: count() }).from(savedJobs).where(eq(savedJobs.userId, userId));
    return { rows: rows.map((r) => r.job), total: totalRow?.n ?? 0 };
  }

  async save(userId: string, jobId: string): Promise<void> {
    await this.db.insert(savedJobs).values({ userId, jobId }).onConflictDoNothing();
  }

  async unsave(userId: string, jobId: string): Promise<void> {
    await this.db.delete(savedJobs).where(and(eq(savedJobs.userId, userId), eq(savedJobs.jobId, jobId)));
  }

  async isSaved(userId: string, jobId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ jobId: savedJobs.jobId })
      .from(savedJobs)
      .where(and(eq(savedJobs.userId, userId), eq(savedJobs.jobId, jobId)))
      .limit(1);
    return Boolean(row);
  }
}

export { isNull };
