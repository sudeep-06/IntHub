import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { ObjectStorage } from '../../infra/storage';
import type { JobQueue } from '../../infra/queue';
import type { Db } from '../../infra/db/client';
import { recordAudit } from '../../infra/audit';
import type { ResumeRow } from '../../infra/db/schema';
import { badRequest, forbidden, notFound, unauthorized } from '../../shared/errors';
import { ResumesRepository } from './repository';

const SIGNED_TTL_SECONDS = 300;

function signDownloadToken(secret: string, resumeId: string, exp: number): string {
  const payload = Buffer.from(JSON.stringify({ resumeId, exp })).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyDownloadToken(secret: string, token: string, resumeId: string): boolean {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expected = createHmac('sha256', secret).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { resumeId?: string; exp?: number };
    return parsed.resumeId === resumeId && typeof parsed.exp === 'number' && parsed.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function resumeToJson(row: ResumeRow) {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    bullets: row.bullets,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    processingStatus: row.processingStatus,
    hasFile: Boolean(row.fileKey),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export interface ResumeTextJson {
  title: string;
  summary: string;
  bullets: string;
  updatedAt: string | null;
}

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

export class ResumesService {
  constructor(
    private readonly repo: ResumesRepository,
    private readonly storage: ObjectStorage,
    private readonly queue: JobQueue,
    private readonly db: Db,
    private readonly authSecret: string,
    private readonly candidateAppliedToRecruiter: (candidateUserId: string, recruiterUserId: string) => Promise<boolean>,
  ) {}

  async getTextResume(ownerUserId: string): Promise<ResumeTextJson> {
    const row = await this.repo.latestForOwner(ownerUserId);
    if (!row) return { title: '', summary: '', bullets: '', updatedAt: null };
    return { title: row.title, summary: row.summary, bullets: row.bullets, updatedAt: row.updatedAt.toISOString() };
  }

  async saveTextResume(ownerUserId: string, input: { title: string; summary: string; bullets: string }) {
    const row = await this.repo.upsertText(ownerUserId, input);
    return { title: row.title, summary: row.summary, bullets: row.bullets, updatedAt: row.updatedAt.toISOString() };
  }

  async list(ownerUserId: string) {
    const rows = await this.repo.listForOwner(ownerUserId);
    return rows.map(resumeToJson);
  }

  async uploadFile(
    ownerUserId: string,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
  ) {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw badRequest('Resume must be a PDF, Word document, or plain text file.');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw badRequest('Resume file must be 5 MB or smaller.');
    }
    const ext = file.originalname.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? 'bin';
    const key = `resumes/${ownerUserId}/${randomUUID()}.${ext}`;
    await this.storage.put(key, file.buffer, file.mimetype);
    const row = await this.repo.createFile({
      ownerUserId,
      fileKey: key,
      fileName: file.originalname.slice(0, 200),
      mimeType: file.mimetype,
      sizeBytes: file.size,
    });
    await this.queue.enqueue('resume.process', { resumeId: row.id, ownerUserId }, { idempotencyKey: `resume-process:${row.id}` });
    return resumeToJson(row);
  }

  async assertOwner(userId: string, resumeId: string): Promise<ResumeRow> {
    const row = await this.repo.findById(resumeId);
    if (!row) throw notFound('Resume not found.');
    if (row.ownerUserId !== userId) throw forbidden('You do not have access to this resume.');
    return row;
  }

  /** Authorization: owner, admin, or a recruiter whose company the owner applied to. */
  async assertCanDownload(actor: { id: string; role: string }, row: ResumeRow): Promise<void> {
    if (actor.role === 'admin') return;
    if (row.ownerUserId === actor.id) return;
    if (actor.role === 'recruiter' && (await this.candidateAppliedToRecruiter(row.ownerUserId, actor.id))) return;
    throw forbidden('You do not have access to this resume.');
  }

  async createDownloadToken(actor: { id: string; role: string }, resumeId: string): Promise<{ url: string; expiresAt: string; token: string }> {
    const row = await this.repo.findById(resumeId);
    if (!row) throw notFound('Resume not found.');
    await this.assertCanDownload(actor, row);
    if (!row.fileKey) throw notFound('This resume has no uploaded file.');
    const exp = Math.floor(Date.now() / 1000) + SIGNED_TTL_SECONDS;
    await recordAudit(this.db, {
      actorUserId: actor.id, action: 'resume.download_token_issued', entityType: 'resume', entityId: resumeId,
    });
    if (this.storage.kind === 's3') {
      const url = await this.storage.presignedGetUrl(row.fileKey, SIGNED_TTL_SECONDS);
      if (!url) throw new Error('Failed to create signed download URL.');
      return { url, expiresAt: new Date(exp * 1000).toISOString(), token: '' };
    }
    const token = signDownloadToken(this.authSecret, resumeId, exp);
    return {
      url: `/api/v1/resumes/${resumeId}/file?token=${token}`,
      expiresAt: new Date(exp * 1000).toISOString(),
      token,
    };
  }

  async download(
    actor: { id: string; role: string } | undefined,
    resumeId: string,
    signedToken?: string,
  ): Promise<{ row: ResumeRow; body: Buffer }> {
    const row = await this.repo.findById(resumeId);
    if (!row) throw notFound('Resume not found.');
    if (!row.fileKey) throw notFound('This resume has no uploaded file.');
    if (signedToken) {
      if (!verifyDownloadToken(this.authSecret, signedToken, resumeId)) {
        throw unauthorized('Download link is invalid or expired.');
      }
    } else if (actor) {
      await this.assertCanDownload(actor, row);
    } else {
      throw unauthorized('Sign in to download this resume.');
    }
    const body = await this.storage.get(row.fileKey);
    return { row, body };
  }

  async delete(actor: { id: string; role: string }, resumeId: string): Promise<void> {
    const row = await this.repo.findById(resumeId);
    if (!row) throw notFound('Resume not found.');
    if (actor.role !== 'admin' && row.ownerUserId !== actor.id) {
      throw forbidden('You do not have access to this resume.');
    }
    await this.repo.softDelete(row.id);
    if (row.fileKey) await this.storage.delete(row.fileKey).catch(() => undefined);
  }

  /** Worker entry point: mark a pending file resume ready once storage confirms the object. */
  async markProcessed(resumeId: string): Promise<void> {
    const row = await this.repo.findById(resumeId);
    if (!row) throw notFound('Resume not found.');
    if (row.fileKey) {
      const head = await this.storage.head(row.fileKey);
      if (!head) throw new Error('Uploaded resume object is missing from storage.');
    }
    await this.repo.setProcessingStatus(row.id, 'ready');
  }
}
