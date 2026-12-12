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

describe('scoreJob v2 components (P7)', () => {
  it('required/preferred skills drive the skills component deterministically', () => {
    const ctx = { requiredSkills: ['React', 'TypeScript'], preferredSkills: ['Go', 'Rust'] };
    const full = scoreJob(['React'], 'Frontend Engineer', ['React', 'TypeScript', 'Go', 'Rust'], ctx);
    expect(full.components.skills).toBe(100);
    const half = scoreJob(['React'], 'Frontend Engineer', ['React'], ctx);
    // 0.75 * 0.5 required + 0.25 * 0 preferred = 37.5 -> 38
    expect(half.components.skills).toBe(38);
    expect(half.missingSkills).toContain('typescript');
  });

  it('experience component handles below-minimum, in-range, and missing data', () => {
    const base = { candidateExperienceYears: 1, jobExperienceMinYears: 4 };
    expect(scoreJob(['Go'], 'Dev', ['Go'], base).components.experience).toBe(25);
    expect(
      scoreJob(['Go'], 'Dev', ['Go'], { candidateExperienceYears: 6, jobExperienceMinYears: 4 }).components.experience,
    ).toBe(100);
    expect(
      scoreJob(['Go'], 'Dev', ['Go'], { candidateExperienceYears: null, jobExperienceMinYears: 4 }).components.experience,
    ).toBeNull();
  });

  it('role/location/salary components use only real supplied data', () => {
    const result = scoreJob(['React'], 'Frontend Engineer', ['React'], {
      candidateRoleHints: ['Frontend Developer'],
      candidateWorkModes: ['Remote'],
      candidateLocation: 'Berlin',
      jobWorkplaceType: 'remote',
      jobLocation: 'Berlin',
      expectedSalary: '€80k',
      jobSalaryMin: 60000,
      jobSalaryMax: 90000,
    });
    expect(result.components.role).toBe(100);
    expect(result.components.location).toBe(100);
    expect(result.components.salary).toBe(100);
    expect(result.score).not.toBeNull();
  });

  it('unparseable salary expectations yield a null salary component (no fabrication)', () => {
    const result = scoreJob(['React'], 'Dev', ['React'], {
      expectedSalary: 'negotiable',
      jobSalaryMin: 1000,
      jobSalaryMax: 2000,
    });
    expect(result.components.salary).toBeNull();
  });

  it('zero skill hits score 0 even with other components present', () => {
    const result = scoreJob(['Kubernetes'], 'DevOps Engineer', ['Cooking'], {
      candidateRoleHints: ['DevOps Engineer'],
      candidateWorkModes: ['Remote'],
      jobWorkplaceType: 'remote',
    });
    expect(result.score).toBe(0);
  });
});
