# P7 — Matching Engine Report

## Design (deterministic, explainable, no LLM)

Extended the existing pure scorer in `apps/api/src/matching.ts` (no DB imports,
unit-testable alone). Legacy calls `scoreJob(tags, title, skills)` return
**byte-identical scores** to P1–P6 (all pre-existing tests pass unchanged).
With a candidate/job context, five components combine with configurable
weights (`SCORING_WEIGHTS = skills 60, experience 15, role 10, location 10,
salary 5`); unavailable components are excluded and weights renormalize —
missing data lowers confidence coverage, never fabricates a value.

| Component | Rule (deterministic) |
| --- | --- |
| Skills (60) | Explicit required/preferred lists when present: 75% required coverage + 25% preferred coverage (0–1 proportions). Otherwise the legacy tag/title overlap formula (coverage capped at 4 tags / usage capped at 4 skills, so one-tag listings can't max out). Zero skill hits ⇒ overall 0. |
| Experience (15) | Candidate years vs job min/max: in-range 100; below min → max(20, years/min·100); above max → 85. Null if either side missing. |
| Role (10) | Candidate hints (designation, headline, target role types) vs job title: phrase hit → 100; else token-overlap ratio ×2 capped 100. Null without hints. |
| Location (10) | Workplace match with candidate work modes → 100; on-site city match → 80; mode mismatch with data → 30; no candidate data → null. |
| Salary (5) | Candidate free-text expectation parsed deterministically (`€80k`, `70,000` → annual; unparseable → null, never guessed) vs job top of range: ≥ expected → 100, else scaled floor 20. |

## Explainability

Every score carries `components {skills, experience, role, location, salary}`
(null = unavailable); the job detail UI renders the applied component scores
and the weight model. `matchedSkills`/`missingSkills` semantics are preserved
(required-missing now surfaces first when explicit lists exist).

## Data usage (no fabrication)

Employer jobs may declare `requiredSkills`/`preferredSkills` (stored in
`job_skills`, batched per page — no N+1). Ingested jobs have no explicit lists,
so the legacy tag/title path applies and `job_skills` stays empty for them —
documented, not invented. Candidate context comes only from real profile
fields (experience years, work modes, location, designation/headline/role
types, expected salary text).

## Duplication note

`packages/matching-engine` (CONFIG_V1) remains the richer offline engine for
assessments; the API feed deliberately uses this scorer (single feed formula,
tested). Unifying both into one engine is future work, not done by stealth here.
