import { and, count, desc, eq } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import { recordAudit } from '../../infra/audit';
import { applications, auditLogs, backgroundJobs, companies, emailDeliveries, jobs, users, type Role } from '../../infra/db/schema';
import { badRequest, conflict, forbidden, notFound } from '../../shared/errors';
import type { UsersRepository } from '../users/repository';
import type { CompaniesRepository } from '../companies/repository';
import { companyToJson } from '../companies/service';
import type { JobsRepository } from '../jobs/repository';
import { jobToJson } from '../jobs/service';

export class AdminService {
  constructor(
    private readonly db: Db,
    private readonly users: UsersRepository,
    private readonly companiesRepo: CompaniesRepository,
    private readonly jobsRepo: JobsRepository,
    private readonly integrations: {
      emailProviderName: string;
      emailConfigured: boolean;
      storageKind: string;
      storagePing: () => Promise<boolean>;
      metricsSnapshot: () => import('../../infra/metrics').MetricsSnapshot;
    },
  ) {}

  async listUsers(input: { page: number; limit: number; role?: Role; q?: string }) {
    const { rows, total } = await this.users.list(input);
    return {
      users: rows.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        status: u.status,
        createdAt: u.createdAt.toISOString(),
      })),
      total,
    };
  }

  async setUserAccess(actorId: string, targetId: string, patch: { role?: Role; status?: 'active' | 'disabled' }) {
    const target = await this.users.findById(targetId);
    if (!target || target.deletedAt) throw notFound('User not found.');
    if (target.role === 'admin' && patch.role && patch.role !== 'admin') {
      const admins = await this.users.countAdmins();
      if (admins <= 1) throw badRequest('Cannot demote the last platform administrator.');
    }
    if (targetId === actorId && patch.role && patch.role !== 'admin') {
      throw badRequest('Administrators cannot demote themselves.');
    }
    if (targetId === actorId && patch.status === 'disabled') {
      throw badRequest('Administrators cannot disable their own account.');
    }
    await this.users.setRoleAndStatus(targetId, patch);
    await recordAudit(this.db, {
      actorUserId: actorId,
      action: 'admin.user_access_changed',
      entityType: 'user',
      entityId: targetId,
      metadata: patch,
    });
    const updated = await this.users.findById(targetId);
    return updated
      ? {
          id: updated.id,
          email: updated.email,
          name: updated.name,
          role: updated.role,
          status: updated.status,
        }
      : undefined;
  }

  async listCompanies(input: { page: number; limit: number; verificationStatus?: string }) {
    const { rows, total } = await this.companiesRepo.listAll(input);
    return { companies: rows.map(companyToJson), total };
  }

  /**
   * Company verification decision. A recruiter/company member can never
   * self-approve: even a platform admin who belongs to the company is
   * refused and must have another admin decide.
   */
  async setCompanyVerification(
    actor: { id: string; role: string },
    companyId: string,
    input: { status: 'verified' | 'rejected' | 'unverified'; note?: string },
  ) {
    const company = await this.companiesRepo.findById(companyId);
    if (!company) throw notFound('Company not found.');
    const membership = await this.companiesRepo.membership(companyId, actor.id);
    if (membership) {
      throw forbidden('Company members cannot decide their own verification.');
    }
    const updated = await this.companiesRepo.setVerification(companyId, {
      status: input.status,
      verifiedAt: input.status === 'verified' ? new Date() : null,
      note: input.note ?? '',
    });
    await recordAudit(this.db, {
      actorUserId: actor.id,
      action: `company.verification_${input.status}`,
      entityType: 'company',
      entityId: companyId,
      metadata: { note: input.note ?? '' },
    });
    return updated ? companyToJson(updated) : undefined;
  }

  async listJobs(input: { page: number; limit: number; status?: string; q?: string }) {
    const { rows, total } = await this.jobsRepo.listAllPaged(input);
    return { jobs: rows.map((r) => jobToJson(r, [])), total };
  }

  async moderateJob(actorId: string, jobId: string, action: 'archive' | 'close' | 'publish' | 'pause') {
    const row = await this.jobsRepo.findById(jobId);
    if (!row) throw notFound('Job not found.');
    const status =
      action === 'archive' ? 'archived' : action === 'close' ? 'closed' : action === 'publish' ? 'published' : 'paused';
    const updated = await this.jobsRepo.setStatus(jobId, status, {
      closedAt: status === 'closed' || status === 'archived' ? new Date() : undefined,
      publishedAt: status === 'published' ? (row.publishedAt ?? new Date()) : undefined,
    });
    await recordAudit(this.db, {
      actorUserId: actorId,
      action: `admin.job_${action}`,
      entityType: 'job',
      entityId: jobId,
      metadata: { from: row.status, to: status },
    });
    return updated ? jobToJson(updated, []) : undefined;
  }

  async listAuditLogs(input: { page: number; limit: number }) {
    const [rows, totalRow] = await Promise.all([
      this.db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(input.limit)
        .offset((input.page - 1) * input.limit),
      this.db.select({ n: count() }).from(auditLogs),
    ]);
    return {
      logs: rows.map((r) => ({
        id: r.id,
        actorUserId: r.actorUserId,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        metadata: r.metadata,
        createdAt: r.createdAt.toISOString(),
      })),
      total: totalRow[0]?.n ?? 0,
    };
  }

  metrics() {
    return this.integrations.metricsSnapshot();
  }

  async integrationsHealth() {
    const countBy = async (table: typeof backgroundJobs | typeof emailDeliveries) => {
      const rows = await this.db.select({ status: table.status, n: count() }).from(table).groupBy(table.status);
      return Object.fromEntries(rows.map((r) => [r.status, r.n]));
    };
    const [queueByStatus, deliveriesByStatus] = await Promise.all([
      countBy(backgroundJobs),
      countBy(emailDeliveries),
    ]);
    return {
      email: {
        provider: this.integrations.emailProviderName,
        configured: this.integrations.emailConfigured,
        deliveriesByStatus,
      },
      storage: {
        kind: this.integrations.storageKind,
        reachable: await this.integrations.storagePing().catch(() => false),
      },
      queue: {
        byStatus: queueByStatus,
        failedJobs: queueByStatus.failed ?? 0,
      },
    };
  }

  async listEmailDeliveries(input: { page: number; limit: number; status?: string }) {
    const conditions = [];
    if (input.status) conditions.push(eq(emailDeliveries.status, input.status));
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const [rows, totalRow] = await Promise.all([
      this.db
        .select()
        .from(emailDeliveries)
        .where(where)
        .orderBy(desc(emailDeliveries.createdAt))
        .limit(input.limit)
        .offset((input.page - 1) * input.limit),
      this.db.select({ n: count() }).from(emailDeliveries).where(where),
    ]);
    return {
      deliveries: rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        toEmail: r.toEmail,
        template: r.template,
        subject: r.subject,
        provider: r.provider,
        providerMessageId: r.providerMessageId,
        status: r.status,
        attempts: r.attempts,
        lastError: r.lastError,
        requestId: r.requestId,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      total: totalRow[0]?.n ?? 0,
    };
  }

  async listBackgroundJobs(input: { page: number; limit: number; status?: string; type?: string }) {
    const conditions = [];
    if (input.status) conditions.push(eq(backgroundJobs.status, input.status));
    if (input.type) conditions.push(eq(backgroundJobs.type, input.type));
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const [rows, totalRow] = await Promise.all([
      this.db
        .select()
        .from(backgroundJobs)
        .where(where)
        .orderBy(desc(backgroundJobs.createdAt))
        .limit(input.limit)
        .offset((input.page - 1) * input.limit),
      this.db.select({ n: count() }).from(backgroundJobs).where(where),
    ]);
    return {
      // Payloads are deliberately excluded: they can contain invite tokens.
      jobs: rows.map((r) => ({
        id: r.id,
        type: r.type,
        status: r.status,
        attempts: r.attempts,
        maxAttempts: r.maxAttempts,
        runAfter: r.runAfter.toISOString(),
        lastError: r.lastError,
        requestId: r.requestId,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      total: totalRow[0]?.n ?? 0,
    };
  }

  async retryBackgroundJob(actorId: string, jobId: string) {
    const [row] = await this.db
      .select()
      .from(backgroundJobs)
      .where(eq(backgroundJobs.id, jobId))
      .limit(1);
    if (!row) throw notFound('Background job not found.');
    if (row.status !== 'failed') {
      throw conflict(`Only failed (dead-lettered) jobs can be retried; this job is '${row.status}'.`);
    }
    await this.db
      .update(backgroundJobs)
      .set({ status: 'pending', attempts: 0, lastError: '', runAfter: new Date(), updatedAt: new Date() })
      .where(eq(backgroundJobs.id, jobId));
    await recordAudit(this.db, {
      actorUserId: actorId,
      action: 'admin.background_job_retried',
      entityType: 'background_job',
      entityId: jobId,
      metadata: { type: row.type },
    });
    return { ok: true };
  }

  async stats() {
    const [userRows, jobRows, applicationRows, companyRows, pendingRows] = await Promise.all([
      this.db.select({ n: count() }).from(users),
      this.db.select({ n: count() }).from(jobs),
      this.db.select({ n: count() }).from(applications),
      this.db.select({ n: count() }).from(companies),
      this.db
        .select({ n: count() })
        .from(backgroundJobs)
        .where(eq(backgroundJobs.status, 'pending')),
    ]);
    const byRole = await this.db
      .select({ role: users.role, n: count() })
      .from(users)
      .groupBy(users.role);
    return {
      users: userRows[0]?.n ?? 0,
      usersByRole: Object.fromEntries(byRole.map((r) => [r.role, r.n])),
      jobs: jobRows[0]?.n ?? 0,
      applications: applicationRows[0]?.n ?? 0,
      companies: companyRows[0]?.n ?? 0,
      pendingBackgroundJobs: pendingRows[0]?.n ?? 0,
    };
  }
}
