import type { JobQueue } from '../../infra/queue';
import type { ApplicationRow, ApplicationStage } from '../../infra/db/schema';
import { badRequest, conflict, forbidden, notFound } from '../../shared/errors';
import type { CompaniesService } from '../companies/service';
import type { JobsService } from '../jobs/service';
import type { EmailService } from '../notifications/email-service';
import type { UsersRepository } from '../users/repository';
import { ApplicationsRepository } from './repository';

export const APPLICATION_STAGES: ApplicationStage[] = [
  'applied',
  'under_review',
  'shortlisted',
  'interview',
  'offered',
  'hired',
  'rejected',
  'withdrawn',
];

/** Recruiter-driven forward pipeline (withdraw is candidate-only). */
const RECRUITER_TRANSITIONS: Partial<Record<ApplicationStage, ApplicationStage[]>> = {
  applied: ['under_review', 'rejected'],
  under_review: ['shortlisted', 'interview', 'rejected'],
  shortlisted: ['interview', 'rejected'],
  interview: ['offered', 'rejected'],
  offered: ['hired', 'rejected'],
  hired: [],
  rejected: [],
  withdrawn: [],
};

const CANDIDATE_WITHDRAWABLE: ApplicationStage[] = ['applied', 'under_review', 'shortlisted', 'interview'];

export function applicationToJson(row: ApplicationRow, viewerRole?: string) {
  const base = {
    id: row.id,
    jobId: row.jobId,
    title: row.title,
    company: row.company,
    url: row.url,
    location: row.location,
    stage: row.stage as ApplicationStage,
    notes: row.notes,
    coverNote: row.coverNote,
    resumeId: row.resumeId,
    candidateUserId: row.candidateUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    withdrawnAt: row.withdrawnAt?.toISOString() ?? null,
  };
  // Internal recruiter notes are never exposed to candidates.
  if (viewerRole === 'recruiter' || viewerRole === 'admin') {
    return { ...base, internalNotes: row.internalNotes };
  }
  return base;
}

interface Actor {
  id: string;
  role: string;
}

export class ApplicationsService {
  constructor(
    private readonly repo: ApplicationsRepository,
    private readonly jobs: JobsService,
    private readonly companies: CompaniesService,
    private readonly queue: JobQueue,
    private readonly email: EmailService,
    private readonly users: UsersRepository,
  ) {}

  async listForCandidate(candidateUserId: string, viewerRole = 'candidate') {
    const rows = await this.repo.listForCandidate(candidateUserId);
    return rows.map((r) => applicationToJson(r, viewerRole));
  }

  async create(
    actor: Actor,
    jobId: string,
    opts: { stage?: ApplicationStage; resumeId?: string | null; coverNote?: string; idempotencyKey?: string | null } = {},
  ) {
    if (actor.role !== 'candidate' && actor.role !== 'admin') {
      throw forbidden('Only candidates can create applications.');
    }
    if (opts.idempotencyKey) {
      const existingByKey = await this.repo.findByIdempotencyKey(actor.id, opts.idempotencyKey);
      if (existingByKey && !existingByKey.deletedAt) {
        return { application: applicationToJson(existingByKey, actor.role), created: false };
      }
    }
    const job = await this.jobs.findApprovable(jobId);
    const existing = await this.repo.findByCandidateAndJob(actor.id, job.id);
    if (existing) {
      if (existing.stage === 'withdrawn') {
        throw conflict('You withdrew this application. Contact the employer to re-apply.');
      }
      return { application: applicationToJson(existing, actor.role), created: false };
    }
    let row;
    try {
      row = await this.repo.createWithHistory({
        candidateUserId: actor.id,
        jobId: job.id,
        resumeId: opts.resumeId ?? null,
        title: job.title,
        company: job.companyName,
        url: job.url,
        location: job.location,
        stage: 'applied',
        coverNote: opts.coverNote ?? '',
        idempotencyKey: opts.idempotencyKey ?? null,
      });
    } catch (err) {
      const code = (err as { cause?: { code?: string } })?.cause?.code ?? (err as { code?: string })?.code;
      if (code === '23505') {
        const raced = opts.idempotencyKey
          ? await this.repo.findByIdempotencyKey(actor.id, opts.idempotencyKey)
          : await this.repo.findByCandidateAndJob(actor.id, job.id);
        if (raced) return { application: applicationToJson(raced, actor.role), created: false };
      }
      throw err;
    }
    await this.enqueueSubmittedNotifications(row, job.companyId);
    return { application: applicationToJson(row, actor.role), created: true };
  }

  private async enqueueSubmittedNotifications(row: ApplicationRow, companyId: string | null): Promise<void> {
    if (!companyId) return;
    const memberIds = await this.companies.memberIdsOf(companyId);
    const candidate = await this.users.findById(row.candidateUserId).catch(() => undefined);
    for (const memberId of memberIds) {
      await this.queue.enqueue(
        'application.notification',
        {
          userId: memberId,
          type: 'application.submitted',
          title: `New applicant: ${row.title}`,
          body: `A candidate applied to ${row.company}.`,
          relatedJobId: row.jobId,
          relatedApplicationId: row.id,
          dedupeKey: `application-submitted:${row.id}:${memberId}`,
        },
        { idempotencyKey: `application-submitted:${row.id}:${memberId}` },
      );
      const member = await this.users.findById(memberId).catch(() => undefined);
      if (member) {
        await this.email.enqueue({
          userId: memberId,
          to: member.email,
          template: 'application_submitted',
          data: { jobTitle: row.title, companyName: row.company, candidateName: candidate?.name },
          idempotencyKey: `email:new-applicant:${row.id}:${memberId}`,
          metadata: { applicationId: row.id, event: 'application.submitted' },
        });
      }
    }
  }

  private stageTemplate(stage: string): 'application_shortlisted' | 'interview_scheduled' | 'application_rejected' | 'application_status_changed' {
    if (stage === 'shortlisted') return 'application_shortlisted';
    if (stage === 'interview') return 'interview_scheduled';
    if (stage === 'rejected') return 'application_rejected';
    return 'application_status_changed';
  }

  private async enqueueStatusNotification(row: ApplicationRow, actorId: string): Promise<void> {
    if (row.candidateUserId === actorId) return;
    await this.queue.enqueue(
      'application.notification',
      {
        userId: row.candidateUserId,
        type: 'application.status_changed',
        title: `Application update: ${row.title}`,
        body: `Stage changed to ${row.stage}.`,
        relatedJobId: row.jobId,
        relatedApplicationId: row.id,
        dedupeKey: `application-stage:${row.id}:${row.stage}:${row.updatedAt.toISOString()}`,
      },
      { idempotencyKey: `application-stage:${row.id}:${row.stage}:${row.updatedAt.toISOString()}` },
    );
    const candidate = await this.users.findById(row.candidateUserId).catch(() => undefined);
    if (candidate) {
      await this.email.enqueue({
        userId: row.candidateUserId,
        to: candidate.email,
        template: this.stageTemplate(row.stage),
        data: {
          name: candidate.name,
          jobTitle: row.title,
          companyName: row.company,
          stageLabel: row.stage.replace(/_/g, ' '),
        },
        idempotencyKey: `email:application-stage:${row.id}:${row.stage}:${row.updatedAt.toISOString()}`,
        metadata: { applicationId: row.id, stage: row.stage },
      });
    }
  }

  private async enqueueWithdrawnNotifications(row: ApplicationRow): Promise<void> {
    const job = await this.jobs.findRow(row.jobId).catch(() => undefined);
    if (!job?.companyId) return;
    const candidate = await this.users.findById(row.candidateUserId).catch(() => undefined);
    const memberIds = await this.companies.memberIdsOf(job.companyId);
    for (const memberId of memberIds) {
      await this.queue.enqueue(
        'application.notification',
        {
          userId: memberId,
          type: 'application.withdrawn',
          title: `Candidate withdrew: ${row.title}`,
          body: `${candidate?.name ?? 'A candidate'} withdrew their application.`,
          relatedJobId: row.jobId,
          relatedApplicationId: row.id,
          dedupeKey: `application-withdrawn:${row.id}:${memberId}`,
        },
        { idempotencyKey: `application-withdrawn:${row.id}:${memberId}` },
      );
      const member = await this.users.findById(memberId).catch(() => undefined);
      if (member) {
        await this.email.enqueue({
          userId: memberId,
          to: member.email,
          template: 'application_withdrawn',
          data: { jobTitle: row.title, companyName: row.company, candidateName: candidate?.name },
          idempotencyKey: `email:application-withdrawn:${row.id}:${memberId}`,
          metadata: { applicationId: row.id, event: 'application.withdrawn' },
        });
      }
    }
  }

  async assertCanView(actor: Actor, application: ApplicationRow): Promise<void> {
    if (actor.role === 'admin') return;
    if (application.candidateUserId === actor.id) return;
    const job = await this.jobs.findRow(application.jobId).catch(() => undefined);
    if (job?.companyId && (await this.isCompanyMember(actor.id, job.companyId))) return;
    throw forbidden('You do not have access to this application.');
  }

  private async isCompanyMember(userId: string, companyId: string): Promise<boolean> {
    const ids = await this.companies.companyIdsForUser(userId);
    return ids.includes(companyId);
  }

  async getForActor(actor: Actor, id: string) {
    const row = await this.repo.findById(id);
    if (!row) throw notFound('Application not found.');
    await this.assertCanView(actor, row);
    return applicationToJson(row, actor.role);
  }

  async timeline(actor: Actor, id: string) {
    const row = await this.repo.findById(id);
    if (!row) throw notFound('Application not found.');
    await this.assertCanView(actor, row);
    const history = await this.repo.historyFor(id);
    return history.map((h) => ({
      id: h.id,
      fromStage: h.fromStage,
      toStage: h.toStage,
      actorUserId: h.actorUserId,
      note: h.note,
      createdAt: h.createdAt.toISOString(),
    }));
  }

  async update(
    actor: Actor,
    id: string,
    patch: {
      stage?: ApplicationStage;
      notes?: string;
      internalNotes?: string;
      resumeId?: string | null;
      coverNote?: string;
      note?: string;
    },
  ) {
    const row = await this.repo.findById(id);
    if (!row) throw notFound('Application not found.');
    await this.assertCanView(actor, row);

    const isCandidateOwner = row.candidateUserId === actor.id;
    const isStaff = actor.role === 'admin' || (!isCandidateOwner && actor.role === 'recruiter');

    if (patch.internalNotes !== undefined && !isStaff) {
      throw forbidden('Internal notes are recruiter-only.');
    }
    if (patch.stage && patch.stage !== row.stage) {
      if (patch.stage === 'withdrawn') {
        if (!isCandidateOwner && actor.role !== 'admin') {
          throw forbidden('Only the candidate can withdraw an application.');
        }
        if (!CANDIDATE_WITHDRAWABLE.includes(row.stage as ApplicationStage)) {
          throw badRequest(`Stage '${row.stage}' cannot be withdrawn.`);
        }
      } else {
        if (isCandidateOwner && actor.role !== 'admin') {
          throw forbidden('Candidates cannot change pipeline stages.');
        }
        const allowed = RECRUITER_TRANSITIONS[row.stage as ApplicationStage] ?? [];
        if (!allowed.includes(patch.stage)) {
          throw badRequest(`Cannot move from '${row.stage}' to '${patch.stage}'.`);
        }
      }
    }

    const updated = await this.repo.updateWithHistory(
      row.id,
      {
        stage: patch.stage,
        notes: patch.notes,
        internalNotes: patch.internalNotes,
        resumeId: patch.resumeId !== undefined ? patch.resumeId : undefined,
        coverNote: patch.coverNote,
        withdrawnAt: patch.stage === 'withdrawn' ? new Date() : undefined,
      },
      actor.id,
      patch.note ?? '',
      patch.stage ? row.stage : undefined,
    );
    if (!updated) throw notFound('Application not found.');
    if (patch.stage && patch.stage !== row.stage) {
      if (patch.stage === 'withdrawn') {
        await this.enqueueWithdrawnNotifications(updated);
      } else {
        await this.enqueueStatusNotification(updated, actor.id);
      }
    }
    return applicationToJson(updated, actor.role);
  }

  async withdraw(actor: Actor, id: string) {
    return this.update(actor, id, { stage: 'withdrawn', note: 'Withdrawn by candidate' });
  }

  async delete(actor: Actor, id: string): Promise<void> {
    const row = await this.repo.findById(id);
    if (!row) throw notFound('Application not found.');
    if (actor.role !== 'admin' && row.candidateUserId !== actor.id) {
      throw forbidden('Only the candidate can delete this application.');
    }
    await this.repo.softDelete(row.id);
  }

  async listForRecruiter(
    actor: Actor,
    filters: { stage?: ApplicationStage; q?: string; sort?: 'newest' | 'oldest' } = {},
  ) {
    if (actor.role === 'admin') {
      const rows = await this.repo.listForCompanyIds([], filters);
      return rows.map((r) => ({ ...applicationToJson(r, actor.role), candidateName: r.candidateName, candidateEmail: r.candidateEmail }));
    }
    if (actor.role !== 'recruiter') throw forbidden('Only recruiters can view company applications.');
    const companyIds = await this.companies.companyIdsForUser(actor.id);
    const rows = await this.repo.listForCompanyIds(companyIds, filters);
    return rows.map((r) => ({ ...applicationToJson(r, actor.role), candidateName: r.candidateName, candidateEmail: r.candidateEmail }));
  }

  async candidateAppliedToUserCompanies(candidateUserId: string, recruiterUserId: string): Promise<boolean> {
    const companyIds = await this.companies.companyIdsForUser(recruiterUserId);
    return this.repo.hasApplicationToCompany(candidateUserId, companyIds);
  }
}
