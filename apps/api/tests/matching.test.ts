import { describe, expect, it } from 'vitest';
import { scoreJob, stripHtml } from '../src/matching';

describe('scoreJob', () => {
  it('returns null when the user has no skills', () => {
    expect(scoreJob(['React', 'CSS'], 'Frontend developer', []).score).toBeNull();
  });

  it('scores a full overlap of four tags and four skills at 100', () => {
    const result = scoreJob(['React', 'TypeScript', 'CSS', 'Testing'], 'Frontend engineer', [
      'React',
      'TypeScript',
      'CSS',
      'Testing',
    ]);
    expect(result.score).toBe(100);
    expect(result.missingSkills).toEqual([]);
    expect(result.matchedSkills).toHaveLength(4);
  });

  it('does not let one matching tag reach the top of the feed', () => {
    const result = scoreJob(['React'], 'Frontend developer', ['React', 'CSS', 'SQL']);
    expect(result.score).toBe(25);
  });

  it('lists the tags the user does not cover', () => {
    const result = scoreJob(['React', 'Go', 'Kubernetes'], 'Backend engineer', ['React', 'TypeScript']);
    expect(result.missingSkills).toEqual(['go', 'kubernetes']);
  });

  it('falls back to the title when a listing has no tags', () => {
    const result = scoreJob([], 'Junior React developer', ['React']);
    expect(result.score).toBe(40);
    expect(result.missingSkills).toEqual([]);
  });

  it('uses the same input to produce the same score', () => {
    const first = scoreJob(['React', 'Node.js'], 'Full-stack developer', ['React', 'Node.js']);
    const second = scoreJob(['React', 'Node.js'], 'Full-stack developer', ['React', 'Node.js']);
    expect(first.score).toBe(second.score);
  });
});

describe('stripHtml', () => {
  it('removes tags and decodes the entities Arbeitnow escapes', () => {
    expect(stripHtml('<p>Design &amp; build <strong>things</strong></p>')).toBe('Design & build things');
  });

  it('drops scripts and styles', () => {
    expect(stripHtml('<style>.a{}</style><script>alert(1)</script><p>Hi</p>')).toBe('Hi');
  });
});
