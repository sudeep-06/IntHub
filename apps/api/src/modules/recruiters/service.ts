import type { Db } from '../../infra/db/client';
import { forbidden } from '../../shared/errors';
import type { ApplicationsService } from '../applications/service';
import { updateRecruiterProfileFields, type UsersService } from '../users/service';

export interface RecruiterProfilePatch {
  name?: string;
  headline?: string;
  location?: string;
  linkedin?: string;
  website?: string;
}

export class RecruitersService {
  constructor(
    private readonly db: Db,
    private readonly usersService: UsersService,
    private readonly applications: ApplicationsService,
    private readonly candidates: {
      getCandidateForActor(actor: { id: string; role: string }, targetUserId: string): Promise<unknown>;
    },
  ) {}

  async getMyProfile(userId: string) {
    return this.usersService.getPublicUser(userId);
  }

  async updateMyProfile(userId: string, patch: RecruiterProfilePatch) {
    const { name, ...profilePatch } = patch;
    if (Object.keys(profilePatch).length > 0) {
      await updateRecruiterProfileFields(this.db, userId, profilePatch);
    }
    if (name !== undefined) await this.usersService.updateName(userId, name);
    return this.usersService.getPublicUser(userId);
  }

  async listApplications(actor: { id: string; role: string }) {
    if (actor.role !== 'recruiter' && actor.role !== 'admin') {
      throw forbidden('Only recruiters can view company applications.');
    }
    return this.applications.listForRecruiter(actor);
  }

  async getCandidate(actor: { id: string; role: string }, candidateUserId: string) {
    if (actor.role !== 'recruiter' && actor.role !== 'admin') {
      throw forbidden('Only recruiters can view candidates.');
    }
    return this.candidates.getCandidateForActor(actor, candidateUserId);
  }
}
