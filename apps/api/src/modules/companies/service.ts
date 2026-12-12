import { randomBytes } from 'node:crypto';
import type { Db } from '../../infra/db/client';
import { recordAudit } from '../../infra/audit';
import { hashToken } from '../auth/password';
import { badRequest, conflict, forbidden, notFound } from '../../shared/errors';
import type { EmailService } from '../notifications/email-service';
import type { CompanyRow } from '../../infra/db/schema';
import { CompaniesRepository } from './repository';

export interface CompanyJson {
  id: string;
  name: string;
  slug: string;
  website: string;
  logoUrl: string;
  hasLogo: boolean;
  description: string;
  industry: string;
  size: string;
  location: string;
  headquarters: string;
  verificationStatus: string;
  createdAt: string;
}

export function companyToJson(row: CompanyRow): CompanyJson {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    website: row.website,
    logoUrl: row.logoUrl,
    hasLogo: Boolean(row.logoKey),
    description: row.description,
    industry: row.industry,
    size: row.size,
    location: row.location,
    headquarters: row.headquarters,
    verificationStatus: row.verificationStatus,
    createdAt: row.createdAt.toISOString(),
  };
}

const INVITE_TTL_MS = 7 * 86_400_000;

export class CompaniesService {
  constructor(
    private readonly repo: CompaniesRepository,
    private readonly db: Db,
    private readonly email: EmailService,
    private readonly appBaseUrl: string,
  ) {}

  async create(actor: { id: string; role: string }, input: Parameters<CompaniesRepository['create']>[0]) {
    if (actor.role !== 'recruiter' && actor.role !== 'admin') {
      throw forbidden('Only recruiters can create companies.');
    }
    const company = await this.repo.create(input, actor.id);
    return companyToJson(company);
  }

  async getById(id: string): Promise<CompanyJson> {
    const company = await this.repo.findById(id);
    if (!company) throw notFound('Company not found.');
    return companyToJson(company);
  }

  async getRow(id: string): Promise<CompanyRow> {
    const company = await this.repo.findById(id);
    if (!company) throw notFound('Company not found.');
    return company;
  }

  async listForUser(userId: string) {
    const rows = await this.repo.companiesForUser(userId);
    return rows.map((r) => ({ ...companyToJson(r.company), membershipRole: r.role }));
  }

  async assertCanManage(actor: { id: string; role: string }, companyId: string): Promise<CompanyRow> {
    const company = await this.repo.findById(companyId);
    if (!company) throw notFound('Company not found.');
    if (actor.role === 'admin') return company;
    const membership = await this.repo.membership(companyId, actor.id);
    if (!membership || !['owner', 'admin'].includes(membership.role)) {
      throw forbidden('Only company owners and admins can manage this company.');
    }
    return company;
  }

  async assertMember(actor: { id: string; role: string }, companyId: string): Promise<CompanyRow> {
    const company = await this.repo.findById(companyId);
    if (!company) throw notFound('Company not found.');
    if (actor.role === 'admin') return company;
    const membership = await this.repo.membership(companyId, actor.id);
    if (!membership) throw forbidden('You are not a member of this company.');
    return company;
  }

  async update(actor: { id: string; role: string }, companyId: string, patch: Parameters<CompaniesRepository['update']>[1]) {
    await this.assertCanManage(actor, companyId);
    const updated = await this.repo.update(companyId, patch);
    if (!updated) throw notFound('Company not found.');
    return companyToJson(updated);
  }

  async addMember(
    actor: { id: string; role: string },
    companyId: string,
    memberUserId: string,
    role: string,
  ) {
    await this.assertCanManage(actor, companyId);
    await this.repo.addMember(companyId, memberUserId, role);
    return { ok: true };
  }

  async companyIdsForUser(userId: string): Promise<string[]> {
    return this.repo.companyIdsForUser(userId);
  }

  async memberIdsOf(companyId: string): Promise<string[]> {
    return this.repo.userIdsOfCompany(companyId);
  }

  async setLogoKey(companyId: string, logoKey: string | null): Promise<void> {
    await this.repo.update(companyId, { logoKey });
  }

  // Verification ------------------------------------------------------------
  async requestVerification(actor: { id: string; role: string }, companyId: string) {
    const company = await this.assertCanManage(actor, companyId);
    if (company.verificationStatus === 'pending') throw conflict('Verification is already pending.');
    if (company.verificationStatus === 'verified') throw conflict('This company is already verified.');
    const updated = await this.repo.setVerification(companyId, { status: 'pending', note: '' });
    await recordAudit(this.db, {
      actorUserId: actor.id,
      action: 'company.verification_requested',
      entityType: 'company',
      entityId: companyId,
    });
    return updated ? companyToJson(updated) : undefined;
  }

  // Invitations ---------------------------------------------------------------
  async invite(
    actor: { id: string; role: string },
    companyId: string,
    input: { email: string; role: string },
  ) {
    await this.assertCanManage(actor, companyId);
    const email = input.email.toLowerCase();
    const token = randomBytes(32).toString('hex');
    const invitation = await this.repo.createInvitation({
      companyId,
      email,
      role: input.role,
      tokenHash: hashToken(token),
      invitedBy: actor.id,
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    });
    await recordAudit(this.db, {
      actorUserId: actor.id,
      action: 'company.invitation_created',
      entityType: 'company',
      entityId: companyId,
      metadata: { invitationId: invitation.id, email, role: input.role },
    });
    const company = await this.repo.findById(companyId);
    await this.email.enqueue({
      to: email,
      template: 'recruiter_invitation',
      data: {
        companyName: company?.name,
        inviteUrl: `${this.appBaseUrl}/invite?token=${token}`,
      },
      idempotencyKey: `email:invitation:${invitation.id}`,
      metadata: { invitationId: invitation.id, companyId, event: 'recruiter_invitation' },
    });
    // The token is also returned to the inviting owner for immediate sharing
    // until email delivery is confirmed in this deployment.
    return {
      invitation: {
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.expiresAt.toISOString(),
      },
      inviteToken: token,
    };
  }

  async listInvitations(actor: { id: string; role: string }, companyId: string) {
    await this.assertCanManage(actor, companyId);
    const rows = await this.repo.listInvitations(companyId);
    return rows.map((r) => ({
      id: r.id,
      email: r.email,
      role: r.role,
      status: r.status,
      expiresAt: r.expiresAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async revokeInvitation(actor: { id: string; role: string }, companyId: string, invitationId: string) {
    await this.assertCanManage(actor, companyId);
    const ok = await this.repo.revokePendingInvitation(invitationId, companyId);
    if (!ok) throw notFound('Pending invitation not found.');
    return { ok: true };
  }

  async acceptInvitation(actor: { id: string; email: string; role: string }, token: string) {
    const invitation = await this.repo.findInvitationByTokenHash(hashToken(token));
    if (!invitation) throw notFound('Invitation not found.');
    if (invitation.status !== 'pending') throw conflict('This invitation is no longer pending.');
    if (invitation.expiresAt.getTime() <= Date.now()) {
      await this.repo.setInvitationStatus(invitation.id, 'expired');
      throw badRequest('This invitation has expired.');
    }
    if (invitation.email.toLowerCase() !== actor.email.toLowerCase()) {
      throw forbidden('This invitation was issued for a different email address.');
    }
    await this.repo.addMember(invitation.companyId, actor.id, invitation.role);
    await this.repo.setInvitationStatus(invitation.id, 'accepted');
    await recordAudit(this.db, {
      actorUserId: actor.id,
      action: 'company.invitation_accepted',
      entityType: 'company',
      entityId: invitation.companyId,
      metadata: { invitationId: invitation.id },
    });
    return { ok: true, companyId: invitation.companyId };
  }
}
