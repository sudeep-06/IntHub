/**
 * Job normalization utilities for provider integrations.
 * This module contains shared normalization logic extracted from apps/api/src/jobs.ts
 */

// stripHtml is defined here locally to avoid circular dependency issues
// This will be moved to matching-engine once the package structure is finalized
const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/**
 * Strip HTML tags and decode entities from a string.
 * Used to sanitize job descriptions from provider APIs.
 */
export function stripHtml(input: string): string {
  return input
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, (match) => ENTITIES[match.toLowerCase()] ?? ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Helper to convert any value to a trimmed string.
 */
export function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Helper to convert any value to a string array of tags.
 * Tags are trimmed, filtered for length (1-40 chars), and limited to 12 items.
 */
export function asTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((tag) => (typeof tag === 'string' ? tag.trim() : ''))
    .filter((tag) => tag.length > 0 && tag.length <= 40)
    .slice(0, 12);
}

/**
 * Normalized job shape - the canonical output from any provider adapter.
 */
export interface NormalizedJob {
  id: string;              // `source:sourceId`
  source: string;          // 'Remotive' | 'Arbeitnow'
  sourceId: string;        // provider's unique ID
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

// Re-export skill lexicon for use in normalization pipeline
export { isSkillTerm, SKILL_LEXICON, type SkillCategory } from './lexicon';