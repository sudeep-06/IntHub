import { createHash } from 'node:crypto';

/**
 * Scoring and text helpers. This module has no database import so it can be unit tested alone.
 */

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

export function stripHtml(input: string): string {
  return input
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, (match) => ENTITIES[match.toLowerCase()] ?? ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSkill(value: string): string {
  return value.trim().toLowerCase();
}

export interface ScoredJob {
  score: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  /** Per-component scores 0–100 (null = component unavailable for this pair). */
  components: ScoreComponents;
}

export interface ScoreComponents {
  skills: number | null;
  experience: number | null;
  role: number | null;
  location: number | null;
  salary: number | null;
}

/** Configurable component weights (sum need not be 100; available components renormalize). */
export const SCORING_WEIGHTS = {
  skills: 60,
  experience: 15,
  role: 10,
  location: 10,
  salary: 5,
} as const;

export interface JobMatchContext {
  requiredSkills?: string[];
  preferredSkills?: string[];
  candidateExperienceYears?: number | null;
  jobExperienceMinYears?: number | null;
  jobExperienceMaxYears?: number | null;
  candidateWorkModes?: string[];
  candidateLocation?: string;
  jobWorkplaceType?: string;
  jobRemote?: boolean;
  jobLocation?: string;
  /** Designation, headline, target role types — free-text hints from the real profile. */
  candidateRoleHints?: string[];
  expectedSalary?: string;
  jobSalaryMin?: number | null;
  jobSalaryMax?: number | null;
}

/** Parse a free-text salary expectation ("€80k", "70,000") deterministically; null when unparseable. */
export function parseExpectedSalary(value: string | null | undefined): number | null {
  if (!value) return null;
  const cleaned = value.replace(/[,_\s]/g, '');
  const match = cleaned.match(/(\d+(?:\.\d+)?)([kKmM])?/);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const suffix = (match[2] ?? '').toLowerCase();
  const annual = suffix === 'k' ? amount * 1000 : suffix === 'm' ? amount * 1_000_000 : amount;
  return annual >= 1000 && annual <= 10_000_000 ? Math.round(annual) : null;
}

const EMPTY_COMPONENTS: ScoreComponents = {
  skills: null,
  experience: null,
  role: null,
  location: null,
  salary: null,
};

/**
 * Deterministic overlap score, no model and no randomness:
 *   60 % = share of the job's tags (or title words when a listing has no tags) that the user covers
 *   40 % = share of the user's skills that the listing uses
 * Four covered tags and four used skills reach 100; a one-tag listing cannot reach the top of the feed.
 * Returns null when the user has no skills, so the UI can say "add skills" instead of showing a 0.
 */
export function scoreJob(
  jobTags: string[],
  title: string,
  skills: string[],
  context?: JobMatchContext,
): ScoredJob {
  const tags = jobTags.map(normalizeSkill).filter(Boolean);
  const mine = Array.from(new Set(skills.map(normalizeSkill).filter(Boolean)));
  const titleWords = title
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((word) => word.length > 2);
  const pool = tags.length > 0 ? tags : titleWords;
  if (mine.length === 0 || pool.length === 0) {
    return { score: null, matchedSkills: [], missingSkills: tags.slice(0, 8), components: { ...EMPTY_COMPONENTS } };
  }
  const matches = (a: string, b: string) => a === b || a.includes(b) || b.includes(a);
  const hits = (skill: string) => pool.some((word) => matches(skill, word));
  const matchedMine = mine.filter(hits);
  // A tag counts only when one of the user's skills matches it, never by matching itself.
  const matchedTags = tags.filter((tag) => mine.some((skill) => matches(skill, tag)));
  const matchedTagSet = new Set(matchedTags);
  const missingFromTags = tags.filter((tag) => !matchedTagSet.has(tag));

  // --- Skills component -----------------------------------------------------
  let skillsComponent: number;
  let missingSkills = missingFromTags;
  const required = (context?.requiredSkills ?? []).map(normalizeSkill).filter(Boolean);
  const preferred = (context?.preferredSkills ?? []).map(normalizeSkill).filter(Boolean);
  if (required.length > 0) {
    const matchedRequired = required.filter((r) => mine.some((s) => matches(s, r)));
    const missingRequired = required.filter((r) => !matchedRequired.includes(r));
    missingSkills = [...missingRequired, ...missingFromTags.filter((t) => !required.includes(t))];
    const reqCov = matchedRequired.length / required.length;
    if (preferred.length > 0) {
      const matchedPreferred = preferred.filter((p) => mine.some((s) => matches(s, p)));
      const prefCov = matchedPreferred.length / preferred.length;
      skillsComponent = Math.round(100 * (0.75 * reqCov + 0.25 * prefCov));
    } else {
      skillsComponent = Math.round(100 * reqCov);
    }
  } else {
    const coverage = tags.length > 0 ? Math.min(1, matchedTags.length / 4) : Math.min(1, matchedMine.length / 2);
    const usage = Math.min(1, matchedMine.length / 4);
    skillsComponent = Math.round(60 * coverage + 40 * usage);
  }

  const components: ScoreComponents = { ...EMPTY_COMPONENTS, skills: skillsComponent };

  // Legacy path: no context supplied -> exact historic behaviour.
  if (!context) {
    if (matchedMine.length === 0) {
      return { score: 0, matchedSkills: [], missingSkills: tags.slice(0, 8), components };
    }
    return {
      score: Math.max(1, Math.min(100, skillsComponent)),
      matchedSkills: matchedMine.slice(0, 8),
      missingSkills: missingFromTags.slice(0, 8),
      components,
    };
  }

  // --- Experience -----------------------------------------------------------
  const years = context.candidateExperienceYears;
  const minYears = context.jobExperienceMinYears;
  const maxYears = context.jobExperienceMaxYears;
  if (typeof years === 'number' && (minYears != null || maxYears != null)) {
    let v = 1;
    if (minYears != null && years < minYears) v = Math.max(0.2, years / Math.max(1, minYears));
    else if (maxYears != null && years > maxYears) v = 0.85;
    components.experience = Math.round(100 * v);
  }

  // --- Role -------------------------------------------------------------------
  const hints = (context.candidateRoleHints ?? []).map((h) => h.trim().toLowerCase()).filter((h) => h.length > 2);
  if (hints.length > 0 && title) {
    const titleLower = title.toLowerCase();
    const phraseHit = hints.some((h) => h.includes(' ') && titleLower.includes(h));
    if (phraseHit) {
      components.role = 100;
    } else {
      const hintWords = new Set(hints.flatMap((h) => h.split(/[^a-z0-9+#.]+/).filter((w) => w.length > 2)));
      const titleSet = new Set(titleWords);
      const overlap = [...hintWords].filter((w) => titleSet.has(w)).length;
      if (hintWords.size > 0) {
        components.role = Math.round(100 * Math.min(1, (overlap / Math.max(1, titleSet.size)) * 2));
      }
    }
  }

  // --- Location / workplace ----------------------------------------------------
  const workplace = (context.jobWorkplaceType ?? '').toLowerCase() || (context.jobRemote ? 'remote' : '');
  const modes = (context.candidateWorkModes ?? []).map((m) => m.toLowerCase());
  const candLoc = (context.candidateLocation ?? '').trim().toLowerCase();
  const jobLoc = (context.jobLocation ?? '').trim().toLowerCase();
  if (workplace) {
    const wanted = workplace === 'onsite' ? 'on-site' : workplace;
    if (modes.includes(wanted)) components.location = 100;
    else if (candLoc && jobLoc && jobLoc.includes(candLoc)) components.location = 80;
    else if (candLoc && jobLoc) components.location = 30;
    else if (modes.length > 0) components.location = 30;
  } else if (candLoc && jobLoc) {
    components.location = jobLoc.includes(candLoc) ? 100 : 40;
  }

  // --- Salary -------------------------------------------------------------------
  const expected = parseExpectedSalary(context.expectedSalary);
  const jobTop = context.jobSalaryMax ?? context.jobSalaryMin;
  if (expected != null && jobTop != null) {
    components.salary = Math.round(100 * (jobTop >= expected ? 1 : Math.max(0.2, jobTop / expected)));
  }

  // --- Combine (renormalize over available components) ---------------------------
  if (matchedMine.length === 0 && required.length === 0) {
    return { score: 0, matchedSkills: [], missingSkills: missingSkills.slice(0, 8), components };
  }
  if (matchedMine.length === 0 && required.length > 0 && skillsComponent === 0) {
    return { score: 0, matchedSkills: [], missingSkills: missingSkills.slice(0, 8), components };
  }
  const entries: Array<[keyof typeof SCORING_WEIGHTS, number | null]> = [
    ['skills', components.skills],
    ['experience', components.experience],
    ['role', components.role],
    ['location', components.location],
    ['salary', components.salary],
  ];
  let weighted = 0;
  let totalWeight = 0;
  for (const [key, value] of entries) {
    if (value != null) {
      weighted += SCORING_WEIGHTS[key] * value;
      totalWeight += SCORING_WEIGHTS[key];
    }
  }
  const score = totalWeight > 0 ? Math.round(weighted / totalWeight) : 0;
  return {
    score: Math.max(1, Math.min(100, score)),
    matchedSkills: matchedMine.slice(0, 8),
    missingSkills: missingSkills.slice(0, 8),
    components,
  };
}

/** Deterministic cross-source duplicate fingerprint (P8 consolidation; moved from jobs providers). */
export function computeJobFingerprint(company: string, title: string, location: string, description: string): string {
  const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');
  const input = `${norm(company)}|${norm(title)}|${norm(location)}|${norm(description.slice(0, 200))}`;
  return createHash('sha256').update(input).digest('hex').slice(0, 32);
}
