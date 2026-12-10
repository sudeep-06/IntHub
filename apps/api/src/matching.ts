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
}

/**
 * Deterministic overlap score, no model and no randomness:
 *   60 % = share of the job's tags (or title words when a listing has no tags) that the user covers
 *   40 % = share of the user's skills that the listing uses
 * Four covered tags and four used skills reach 100; a one-tag listing cannot reach the top of the feed.
 * Returns null when the user has no skills, so the UI can say "add skills" instead of showing a 0.
 */
export function scoreJob(jobTags: string[], title: string, skills: string[]): ScoredJob {
  const tags = jobTags.map(normalizeSkill).filter(Boolean);
  const mine = Array.from(new Set(skills.map(normalizeSkill).filter(Boolean)));
  const titleWords = title
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((word) => word.length > 2);
  const pool = tags.length > 0 ? tags : titleWords;
  if (mine.length === 0 || pool.length === 0) {
    return { score: null, matchedSkills: [], missingSkills: tags.slice(0, 8) };
  }
  const matches = (a: string, b: string) => a === b || a.includes(b) || b.includes(a);
  const hits = (skill: string) => pool.some((word) => matches(skill, word));
  const matchedMine = mine.filter(hits);
  // A tag counts only when one of the user's skills matches it, never by matching itself.
  const matchedTags = tags.filter((tag) => mine.some((skill) => matches(skill, tag)));
  if (matchedMine.length === 0) {
    return { score: 0, matchedSkills: [], missingSkills: tags.slice(0, 8) };
  }
  const coverage = tags.length > 0 ? Math.min(1, matchedTags.length / 4) : Math.min(1, matchedMine.length / 2);
  const usage = Math.min(1, matchedMine.length / 4);
  const raw = Math.round(60 * coverage + 40 * usage);
  const matchedTagSet = new Set(matchedTags);
  return {
    score: Math.max(1, Math.min(100, raw)),
    matchedSkills: matchedMine.slice(0, 8),
    missingSkills: tags.filter((tag) => !matchedTagSet.has(tag)).slice(0, 8),
  };
}
