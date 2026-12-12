export interface Skill {
  id: string;
  name: string;
  verified: boolean;
}

export interface VerifiedSkill {
  skillId: string;
  level: number;
  verifiedAt: string;
  expiresAt: string;
}

export interface Job {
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
}

export interface CandidateProfile {
  skills: Skill[];
  verifiedSkills: VerifiedSkill[];
  targetRoles: string[];
  workModes: string[];
  locations: string[];
  experienceMonths: number;
}

export interface JobMatch {
  score: number;
  tier: 'excellent' | 'good' | 'fair' | 'low';
  matchedRequired: string[];
  missingRequired: string[];
  matchedPreferred: string[];
  missingPreferred: string[];
  components: {
    skillOverlap: { raw: number | null; weight: number; contribution: number; reason: string };
    proficiency: { raw: number | null; weight: number; contribution: number; reason: string };
    roleRelevance: { raw: number | null; weight: number; contribution: number; reason: string };
    experience: { raw: number | null; weight: number; contribution: number; reason: string };
    location: { raw: number | null; weight: number; contribution: number; reason: string };
  };
  profileHash: string;
  computedAt: string;
}

export interface ScoringConfig {
  version: string;
  weights: {
    skillOverlap: number;
    proficiency: number;
    roleRelevance: number;
    experience: number;
    location: number;
  };
  requiredShare: number;
  verificationTtlDays: number;
  levelValue: {
    beginner: number;
    intermediate: number;
    advanced: number;
    expert: number;
  };
  seniorityExpectation: {
    intern: number;
    junior: number;
    senior: number;
    lead: number;
  };
  levelKeywords: {
    intern: string[];
    junior: string[];
    senior: string[];
    lead: string[];
  };
  familyAdjacency: Record<string, string[]>;
  tierThresholds: {
    excellent: number;
    good: number;
    fair: number;
  };
}