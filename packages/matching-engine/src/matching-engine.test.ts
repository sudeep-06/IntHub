import { describe, expect, it } from 'vitest';
import { computeJobFingerprint, scoreJob, SCORING_WEIGHTS, stripHtml } from './index';

describe('canonical scorer (consolidated P8)', () => {
  it('legacy behavior preserved: null without skills, 100 at full overlap', () => {
    expect(scoreJob(['React', 'CSS'], 'Frontend developer', []).score).toBeNull();
    const full = scoreJob(['React', 'TypeScript', 'CSS', 'Testing'], 'Frontend engineer', [
      'React',
      'TypeScript',
      'CSS',
      'Testing',
    ]);
    expect(full.score).toBe(100);
    expect(full.components.skills).toBe(100);
  });

  it('one-tag listings cannot reach the top (legacy cap preserved)', () => {
    expect(scoreJob(['React'], 'Frontend developer', ['React', 'CSS', 'SQL']).score).toBe(25);
  });

  it('weights are the documented production configuration', () => {
    expect(SCORING_WEIGHTS).toEqual({ skills: 60, experience: 15, role: 10, location: 10, salary: 5 });
  });

  it('context components are explainable and deterministic', () => {
    const ctx = {
      requiredSkills: ['TypeScript'],
      candidateExperienceYears: 6,
      candidateWorkModes: ['Remote'],
      candidateRoleHints: ['Senior TypeScript Engineer'],
      expectedSalary: '€80k',
      jobExperienceMinYears: 2,
      jobWorkplaceType: 'remote',
      jobLocation: 'Berlin',
      jobSalaryMin: 70000,
      jobSalaryMax: 90000,
    };
    const a = scoreJob(['TypeScript'], 'Senior TypeScript Engineer', ['TypeScript'], ctx);
    const b = scoreJob(['TypeScript'], 'Senior TypeScript Engineer', ['TypeScript'], ctx);
    expect(a).toEqual(b);
    expect(a.components.experience).toBe(100);
    expect(a.components.location).toBe(100);
    expect(a.components.salary).toBe(100);
    expect(a.components.role).toBe(100);
  });

  it('fingerprint is deterministic and cross-source stable', () => {
    const a = computeJobFingerprint('Acme', 'React Engineer', 'Berlin', 'Build systems at scale');
    const b = computeJobFingerprint(' acme ', 'React  Engineer', 'Berlin', 'Build systems at scale');
    expect(a).toBe(b);
    expect(a).not.toBe(computeJobFingerprint('Acme', 'React Engineer', 'Berlin', 'Different lede entirely'));
  });

  it('stripHtml matches the API ingestion behavior', () => {
    expect(stripHtml('<p>Design &amp; build <strong>things</strong></p>')).toBe('Design & build things');
  });
});
