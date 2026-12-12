import { eq } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import {
  candidateProfiles,
  recruiterProfiles,
  userSettings,
  type Role,
} from '../../infra/db/schema';
import { badRequest, forbidden, notFound, unauthorized } from '../../shared/errors';
import { hashPassword, verifyPassword } from '../auth/password';
import type { SessionsRepository } from '../auth/repository';
import { UsersRepository, type AccountView } from './repository';

export type { AccountView };

/** Legacy-compatible public account shape, plus `role`. Profile fields come from the role profile. */
export function toPublicUser(view: AccountView) {
  const profile = view.user.role === 'recruiter' ? view.recruiterProfile : view.candidateProfile;
  const candidate = view.user.role === 'recruiter' ? undefined : view.candidateProfile;
  return {
    id: view.user.id,
    email: view.user.email,
    name: view.user.name,
    role: view.user.role as Role,
    headline: profile?.headline ?? '',
    location: profile?.location ?? '',
    github: view.user.role === 'recruiter' ? '' : (view.candidateProfile?.github ?? ''),
    linkedin: profile?.linkedin ?? '',
    website: profile?.website ?? '',
    // P2 candidate extras (empty for recruiters).
    phone: candidate?.phone ?? (view.user.role === 'recruiter' ? (view.recruiterProfile?.phone ?? '') : ''),
    designation: candidate?.designation ?? '',
    summary: candidate?.summary ?? '',
    experienceYears: candidate?.experienceYears ?? 0,
    expectedSalary: candidate?.expectedSalary ?? '',
    noticePeriod: candidate?.noticePeriod ?? '',
    profileVisibility: candidate?.profileVisibility ?? 'companies_only',
    hasPhoto: Boolean(candidate?.photoKey),
    emailVerified: Boolean(view.user.emailVerifiedAt),
    matchThreshold: view.settings?.matchThreshold ?? 60,
    roleTypes: view.settings?.roleTypes ?? ['Internship', 'Full-time'],
    workModes: view.settings?.workModes ?? ['Remote', 'Hybrid'],
    alertsEnabled: view.settings?.alertsEnabled ?? true,
    createdAt: view.user.createdAt.toISOString(),
  };
}

export interface SettingsPatch {
  matchThreshold?: number;
  alertsEnabled?: boolean;
  roleTypes?: string[];
  workModes?: string[];
}

export class UsersService {
  constructor(
    private readonly db: Db,
    private readonly users: UsersRepository,
    private readonly sessions: SessionsRepository,
  ) {}

  async getView(userId: string): Promise<AccountView> {
    const view = await this.users.viewById(userId);
    if (!view || view.user.deletedAt) throw notFound('Account not found.');
    return view;
  }

  async getPublicUser(userId: string) {
    return toPublicUser(await this.getView(userId));
  }

  async updateSettings(userId: string, patch: SettingsPatch) {
    const view = await this.getView(userId);
    const current = view.settings;
    await this.db
      .insert(userSettings)
      .values({ userId })
      .onConflictDoNothing();
    await this.db
      .update(userSettings)
      .set({
        matchThreshold: patch.matchThreshold ?? current?.matchThreshold ?? 60,
        alertsEnabled: patch.alertsEnabled ?? current?.alertsEnabled ?? true,
        roleTypes: patch.roleTypes ?? current?.roleTypes ?? ['Internship', 'Full-time'],
        workModes: patch.workModes ?? current?.workModes ?? ['Remote', 'Hybrid'],
      })
      .where(eq(userSettings.userId, userId));
    return toPublicUser(await this.getView(userId));
  }

  async updateName(userId: string, name: string) {
    await this.users.updateName(userId, name.trim());
    return this.getPublicUser(userId);
  }

  async changePassword(userId: string, currentPassword: string, nextPassword: string, keepTokenHash?: string) {
    const user = await this.users.findById(userId);
    if (!user) throw notFound('Account not found.');
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      throw unauthorized('Current password is not correct.');
    }
    await this.users.updatePasswordHash(userId, hashPassword(nextPassword));
    // Invalidate every other session; the current session stays valid.
    if (keepTokenHash) {
      await this.sessions.revokeAllExcept(userId, keepTokenHash);
    } else {
      await this.sessions.revokeAllForUser(userId);
    }
  }

  async deleteAccount(userId: string): Promise<void> {
    await this.sessions.revokeAllForUser(userId);
    await this.users.softDelete(userId);
  }
}

export async function updateCandidateProfileFields(
  db: Db,
  userId: string,
  patch: {
    headline?: string; location?: string; github?: string; linkedin?: string; website?: string;
    summary?: string; experienceYears?: number; phone?: string; designation?: string;
    expectedSalary?: string; noticePeriod?: string; profileVisibility?: string; photoKey?: string | null;
  },
) {
  await db.insert(candidateProfiles).values({ userId }).onConflictDoNothing();
  await db.update(candidateProfiles).set(patch).where(eq(candidateProfiles.userId, userId));
}

export async function updateRecruiterProfileFields(
  db: Db,
  userId: string,
  patch: { headline?: string; location?: string; linkedin?: string; website?: string },
) {
  await db.insert(recruiterProfiles).values({ userId }).onConflictDoNothing();
  await db.update(recruiterProfiles).set(patch).where(eq(recruiterProfiles.userId, userId));
}

export { badRequest, forbidden };
