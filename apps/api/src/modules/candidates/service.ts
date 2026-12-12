import { eq } from 'drizzle-orm';
import type { Db } from '../../infra/db/client';
import { candidateProfiles } from '../../infra/db/schema';
import { forbidden, notFound } from '../../shared/errors';
import type { ApplicationsService } from '../applications/service';
import type { JobsService } from '../jobs/service';
import type { SkillsRepository } from '../skills/repository';
import { toPublicUser, updateCandidateProfileFields, type UsersService } from '../users/service';
import { CandidateRecordsRepository } from './repository';

export interface CandidateProfilePatch {
  name?: string;
  headline?: string;
  location?: string;
  github?: string;
  linkedin?: string;
  website?: string;
  summary?: string;
  experienceYears?: number;
  phone?: string;
  designation?: string;
  expectedSalary?: string;
  noticePeriod?: string;
  profileVisibility?: 'public' | 'companies_only' | 'private';
}

interface Actor {
  id: string;
  role: string;
}

type ProfileRow = typeof candidateProfiles.$inferSelect;

export function profileCompletion(input: {
  name: string;
  profile: ProfileRow | undefined;
  skillsCount: number;
  educationCount: number;
  experienceCount: number;
  hasResume: boolean;
}): number {
  let score = 0;
  if (input.name.trim()) score += 10;
  const p = input.profile;
  if (p?.headline) score += 10;
  if (p?.summary) score += 15;
  if (p?.location) score += 5;
  if (p?.phone) score += 5;
  if (p?.designation) score += 5;
  if (p?.linkedin || p?.github || p?.website) score += 5;
  if (input.skillsCount > 0) score += 15;
  if (input.educationCount > 0) score += 10;
  if (input.experienceCount > 0) score += 10;
  if (input.hasResume) score += 10;
  return Math.min(100, score);
}

export class CandidatesService {
  constructor(
    private readonly db: Db,
    private readonly usersService: UsersService,
    private readonly skills: SkillsRepository,
    private readonly jobs: JobsService,
    private readonly applications: ApplicationsService,
    private readonly records: CandidateRecordsRepository,
    private readonly hasResume: (userId: string) => Promise<boolean>,
  ) {}

  async getMyProfile(userId: string) {
    const view = await this.usersService.getView(userId);
    const [education, experience] = await Promise.all([
      this.records.listEducation(userId),
      this.records.listExperience(userId),
    ]);
    const completion = profileCompletion({
      name: view.user.name,
      profile: view.candidateProfile,
      skillsCount: (await this.skills.listForUser(userId)).length,
      educationCount: education.length,
      experienceCount: experience.length,
      hasResume: await this.hasResume(userId),
    });
    return { ...toPublicUser(view), profileCompletion: completion };
  }

  async updateMyProfile(userId: string, patch: CandidateProfilePatch) {
    const { name, ...profilePatch } = patch;
    if (Object.keys(profilePatch).length > 0) {
      await updateCandidateProfileFields(this.db, userId, profilePatch);
    }
    if (name !== undefined) {
      await this.usersService.updateName(userId, name);
    }
    return this.getMyProfile(userId);
  }

  async setPhoto(userId: string, photoKey: string | null): Promise<void> {
    await updateCandidateProfileFields(this.db, userId, { photoKey });
  }

  async photoKeyOf(userId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ photoKey: candidateProfiles.photoKey, visibility: candidateProfiles.profileVisibility })
      .from(candidateProfiles)
      .where(eq(candidateProfiles.userId, userId))
      .limit(1);
    return row?.photoKey ?? null;
  }

  /**
   * Data-isolation + privacy boundary:
   * - owner/admin: full record
   * - related recruiter (candidate applied to their company): profile + contact
   * - visibility=public: any authenticated user sees the summary (no email/phone)
   * - visibility=companies_only: recruiters only (summary; contact only if related)
   * - visibility=private: owner/admin only
   * Everyone else receives 403 — never another candidate's private data.
   */
  async getCandidateForActor(actor: Actor, targetUserId: string) {
    const view = await this.usersService.getView(targetUserId).catch(() => undefined);
    if (!view || view.user.role !== 'candidate') throw notFound('Candidate not found.');
    const isSelf = actor.id === targetUserId;
    const isAdmin = actor.role === 'admin';
    const visibility = view.candidateProfile?.profileVisibility ?? 'companies_only';

    let recruiterHasRelation = false;
    if (!isSelf && !isAdmin) {
      if (visibility === 'private') throw forbidden('This profile is private.');
      if (actor.role === 'recruiter') {
        recruiterHasRelation = await this.applications.candidateAppliedToUserCompanies(targetUserId, actor.id);
        if (!recruiterHasRelation && visibility !== 'public') {
          throw forbidden('You do not have access to this candidate.');
        }
      } else if (visibility !== 'public') {
        throw forbidden('You do not have access to this candidate.');
      }
    }

    const [skillRows, education, experience, certifications] = await Promise.all([
      this.skills.listForUser(targetUserId),
      this.records.listEducation(targetUserId),
      this.records.listExperience(targetUserId),
      this.records.listCertifications(targetUserId),
    ]);
    const profile = view.candidateProfile;
    const canSeeContact = isSelf || isAdmin || recruiterHasRelation;
    return {
      id: view.user.id,
      name: view.user.name,
      headline: profile?.headline ?? '',
      designation: profile?.designation ?? '',
      location: profile?.location ?? '',
      summary: profile?.summary ?? '',
      experienceYears: profile?.experienceYears ?? 0,
      expectedSalary: canSeeContact ? (profile?.expectedSalary ?? '') : undefined,
      noticePeriod: canSeeContact ? (profile?.noticePeriod ?? '') : undefined,
      email: canSeeContact ? view.user.email : undefined,
      phone: canSeeContact ? (profile?.phone ?? '') : undefined,
      linkedin: profile?.linkedin ?? '',
      website: profile?.website ?? '',
      github: isSelf || isAdmin ? (profile?.github ?? '') : undefined,
      hasPhoto: Boolean(profile?.photoKey),
      skills: skillRows.map((s) => ({ id: s.id, name: s.name, verified: s.verified })),
      education: education.map((e) => ({
        id: e.id, school: e.school, degree: e.degree, fieldOfStudy: e.fieldOfStudy,
        startYear: e.startYear, endYear: e.endYear, description: e.description,
      })),
      experience: experience.map((e) => ({
        id: e.id, title: e.title, company: e.company, location: e.location,
        startDate: e.startDate, endDate: e.endDate, isCurrent: e.isCurrent, description: e.description,
      })),
      certifications: certifications.map((c) => ({
        id: c.id, name: c.name, issuer: c.issuer, issueYear: c.issueYear, credentialUrl: c.credentialUrl,
      })),
    };
  }

  async dashboard(userId: string, matchThreshold: number) {
    await this.jobs.ensureFresh().catch(() => undefined);
    const skills = await this.skills.namesForUser(userId);
    const applications = await this.applications.listForCandidate(userId);
    const saved = await this.jobs.listSaved(userId, skills);
    const stageCount = (stage: string) => applications.filter((a) => a.stage === stage).length;
    const decided = applications.filter((a) => a.stage !== 'applied').length;
    const interviews = stageCount('interview') + stageCount('offered');
    // Single scored fetch (P7): meta.total is the ≥threshold count and items
    // are the top-5 qualifying roles (previously two fetches).
    const view = await this.usersService.getView(userId).catch(() => undefined);
    const profile = view?.candidateProfile;
    const candidateContext = {
      candidateExperienceYears: profile?.experienceYears ?? null,
      candidateWorkModes: view?.settings?.workModes ?? [],
      candidateLocation: profile?.location ?? '',
      candidateRoleHints: [profile?.designation ?? '', profile?.headline ?? '', ...(view?.settings?.roleTypes ?? [])],
      expectedSalary: profile?.expectedSalary ?? '',
    };
    let matches = 0;
    let topItems: Awaited<ReturnType<JobsService['listForUser']>>['items'] = [];
    if (skills.length > 0) {
      const result = await this.jobs.listForUser({
        filters: {},
        skills,
        minScore: matchThreshold,
        page: 1,
        limit: 5,
        candidateContext,
      });
      matches = result.meta.total;
      topItems = result.items;
    } else {
      const top = await this.jobs.listForUser({ filters: {}, skills, page: 1, limit: 5, candidateContext });
      topItems = top.items;
    }
    const top = { items: topItems };
    return {
      kpis: {
        matches,
        saved: saved.length,
        applied: decided,
        interviewRate: decided === 0 ? null : Math.round((interviews / decided) * 100),
      },
      topJobs: top.items,
      applications: applications.slice(0, 5),
      skillsUsed: skills.length,
      threshold: matchThreshold,
    };
  }

  async analytics(userId: string) {
    const applications = await this.applications.listForCandidate(userId);
    const countStage = (stage: string) => applications.filter((a) => a.stage === stage).length;
    const counts = {
      applied: countStage('applied'),
      under_review: countStage('under_review'),
      shortlisted: countStage('shortlisted'),
      interview: countStage('interview'),
      offered: countStage('offered'),
      hired: countStage('hired'),
      rejected: countStage('rejected'),
      withdrawn: countStage('withdrawn'),
    };
    const buckets: Array<{ week: string; applied: number }> = [];
    for (let index = 7; index >= 0; index -= 1) {
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      end.setDate(end.getDate() - index * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      const applied = applications.filter((a) => {
        const at = new Date(a.createdAt).getTime();
        return at >= start.getTime() && at <= end.getTime();
      }).length;
      buckets.push({ week: start.toISOString().slice(0, 10), applied });
    }
    const total = applications.length;
    const reached = counts.under_review + counts.shortlisted + counts.interview + counts.offered + counts.hired;
    return {
      counts,
      total,
      funnel: [
        { stage: 'Applied', value: total },
        { stage: 'Reviewed', value: reached },
        { stage: 'Interview', value: counts.interview + counts.offered + counts.hired },
        { stage: 'Offer', value: counts.offered + counts.hired },
      ],
      weekly: buckets,
      skillsUsed: (await this.skills.listForUser(userId)).length,
    };
  }
}

export { eq, candidateProfiles, toPublicUser };
