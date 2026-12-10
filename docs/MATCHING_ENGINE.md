# IntHub — Matching Engine Specification (M0)

Version 1.0 · `scoringVersion = "1.0.0"` · Pure, deterministic, explainable. No model, no LLM, no
server, no percentiles.

## 1. Contract

```ts
interface MatchInput {
  profile: CandidateProfile;
  skills: Skill[];
  verifiedSkills: VerifiedSkill[];
  job: Job;
  now: string;              // injected ISO timestamp; the engine never reads the clock
  config?: ScoringConfig;   // defaults to CONFIG_V1
}
function calculateMatch(input: MatchInput): JobMatch;
```

Properties:

1. **Deterministic** — same input (including `now`) gives the same output, in any browser.
2. **Explainable** — five components, each with a raw value, weight, contribution and reason text.
3. **Honest** — a component with no evidence returns `raw: null` and its weight is redistributed.
   The engine never invents a job requirement or a candidate level.
4. **Cacheable** — `profileHash` + `scoringVersion` identify the inputs. A mismatch means recompute.

## 2. Configuration (versioned)

```ts
const CONFIG_V1: ScoringConfig = {
  version: '1.0.0',
  weights: { skillOverlap: 0.50, proficiency: 0.20, roleRelevance: 0.15, experience: 0.10, location: 0.05 },
  requiredShare: 0.75,          // inside skillOverlap: required vs preferred split
  verificationTtlDays: 365,
  levelValue: { beginner: 0.30, intermediate: 0.55, advanced: 0.80, expert: 1.00 },
  seniorityExpectation: { intern: 0.30, junior: 0.45, senior: 0.80, lead: 0.90 }, // absent key → null
  levelKeywords: {
    intern: ['intern', 'internship', 'working student', 'apprentice', 'trainee', 'co-op', 'coop'],
    junior: ['junior', 'graduate', 'new grad', 'entry level', 'entry-level'],
    senior: ['senior', 'sr.', 'sr '],
    lead: ['lead', 'principal', 'staff', 'head of'],
  },
  familyAdjacency: {
    frontend: ['fullstack', 'design'], backend: ['fullstack', 'devops', 'data'],
    fullstack: ['frontend', 'backend'], mobile: ['frontend'], data: ['backend', 'ml'],
    ml: ['data'], devops: ['backend', 'security'], qa: ['backend', 'frontend'],
    security: ['devops', 'backend'], design: ['frontend'], product: [], other: [],
  },
  tierThresholds: { excellent: 90, good: 80, fair: 65 },
};
```

Changing any value here changes the config hash and **must** bump `scoringVersion`. Cached
`matchScore` rows with an older version are recomputed, not trusted.

## 3. Inputs prepared before scoring

1. **Candidate skill map.** `Map<canonicalName, { level: number, verified: boolean }>`.
   - Start from `skills` (self-reported) using `levelValue[selfLevel]`.
   - Overlay `verifiedSkills` where `expiresAt > now`: `level = score / 100`, `verified = true`.
     An expired verification falls back to the self-reported level and is marked unverified in text.
   - Two levels for the same canonical name collapse to the verified one.
2. **Job skill sets.** `R = requiredSkills` canonical names, `P = preferredSkills \ R`.
3. **Job family.** First matching entry of an ordered keyword table over title, then provider tags.
   Unmatched → `'other'`.
4. **Job seniority.** First matching `levelKeywords` group over title, then first 400 characters of
   `descriptionText`. Unmatched → `null`.
5. **Job minimum years.** Regex `(\d{1,2})\s*(?:\+|plus)?\s*(?:-|–|to)?\s*(\d{0,2})?\s*year` over
   `descriptionText`; the first number is the minimum. No match → `null`.
6. **Candidate years.** Sum of `experience` durations in months (`current` ends at `now`), divided by
   12, rounded to 1 decimal.

## 4. Components

### 4.1 Skill overlap — weight 0.50

```
reqCov = |R ∩ C| / |R|                 (undefined if |R| = 0)
prefCov = |P ∩ C| / |P|                (undefined if |P| = 0)
raw = 0.75*reqCov + 0.25*prefCov       (both defined)
raw = reqCov                           (only required skills defined)
raw = prefCov                          (only preferred skills defined)
raw = null                             (job lists no skills → no evidence)
```

Reason: `"Covers 3 of 4 required skills and 1 of 3 preferred."`
Evidence: `stated` when the skills came from provider tags, `inferred` when from description text,
mixed → `inferred`.

### 4.2 Proficiency alignment — weight 0.20

```
matched = (R ∪ P) ∩ C
if matched is empty            → raw = 0     (job lists skills, candidate has none of them)
if seniority expectation null  → raw = null  (no evidence)
for each s in matched:
   p = candidateLevel[s], e = seniorityExpectation[jobSeniority]
   fit(s) = 1                       if p ≥ e
          = max(0, 1 - (e - p)/e)   otherwise
raw = mean(fit(s))
```

Reason: `"Verified React 92 against an intern-level expectation."` or
`"Self-reported SQL 55 below an advanced expectation."`
Evidence: `stated` when at least one matched skill is verified, else `inferred`.

### 4.3 Role relevance — weight 0.15

```
if jobFamily == 'other'                 → raw = null
base = 1.00  if jobFamily ∈ profile.targetRoles.families
     = 0.55  if jobFamily ∈ adjacency of any target family
     = 0.10  otherwise
bonus = 0.10 if any target role label token (≥ 4 chars) appears in the job title, else 0
raw = clamp(base + bonus, 0, 1)
```

Reason: `"Frontend role, one of your target roles."`
Evidence: `inferred` (derived from the title and taxonomy).

### 4.4 Experience alignment — weight 0.10

```
if job minYears is null            → raw = null   (job does not state a minimum)
if minYears == 0                   → raw = 1
raw = clamp(candidateYears / minYears, 0, 1)
```

Reason: `"No minimum experience stated."` / `"8 months against a 2-year minimum."`
Evidence: `inferred`.

### 4.5 Location compatibility — weight 0.05

| Job work mode | Condition | raw |
| --- | --- | --- |
| remote | candidate prefers remote | 1.00 |
| remote | candidate prefers hybrid/onsite | 0.70 |
| remote | no work-mode preference | 0.80 |
| onsite / hybrid | candidate city equals job city (case-folded) | 1.00 |
| onsite / hybrid | job location text equals one of `preferredLocations` | 1.00 |
| onsite / hybrid | candidate country equals job country | 0.80 |
| onsite / hybrid | otherwise | 0.20 |
| unknown | always | 0.50 |
| any | both locations empty | `null` |

Reason: `"Remote role, matches your remote preference."`
Evidence: `stated` when the provider states remote, else `inferred`.

## 5. Aggregation

Work in integer basis points to avoid float drift:

```
W = 10000                              // 100.00 %
rawBp[i] = round(raw[i] * 10000)
active  = components with raw !== null
sumW    = Σ weight_bp[i] for i in active
contrib = round(rawBp[i] * weight_bp[i] / sumW)     // integer division, half-up
score   = clamp(round((Σ contrib) / 100), 0, 100)
tier    = excellent ≥ 90; good ≥ 80; fair ≥ 65; else low
```

`score` is an integer. Every component reports `normalizedWeight = weight_bp[i] / sumW`, so the UI can
show why a component's influence changed when data was missing.

`profileHash = sha256(canonicalJson({ skills, verifiedSkills, targetRoles, experienceMonths,
locations, workModes, minYearsExpectation: null }))` — first 16 hex characters are stored.

## 6. Worked example (used as a unit-test vector)

Candidate: React (verified 92), TypeScript (advanced), Tailwind CSS (intermediate), Node.js
(intermediate). Target roles: frontend (priority 3), fullstack (2). Experience: 8 months. Location:
Bengaluru, India. Prefers remote.

Job: `Frontend Engineer Intern`, required `react, typescript, tailwind css`, preferred
`next.js, graphql`, work mode `remote`, seniority signal `intern`, text `"0-1 years"`.

| Component | raw | weight | contribution |
| --- | --- | --- | --- |
| skillOverlap | 0.7500 | 0.50 | 0.3750 |
| proficiency | 1.0000 | 0.20 | 0.2000 |
| roleRelevance | 1.0000 | 0.15 | 0.1500 |
| experience | 1.0000 | 0.10 | 0.1000 |
| location | 1.0000 | 0.05 | 0.0500 |

Total 0.8750 → **score 88** → tier **good**. No weight renormalization (all five had evidence).
The UI shows: "Match 88 · Covers 3 of 3 required skills; 0 of 2 preferred."

Variant: remove the seniority signal (`"Senior Frontend Engineer"`). Proficiency expectation becomes
0.80; React 0.92 → fit 1; TypeScript 0.80 → 1; Tailwind 0.55 → 1 − 0.25/0.80 = 0.6875; mean
0.8958. Total = 0.375 + 0.20·0.8958 + 0.15 + 0.10 + 0.05 = 0.8542 → **score 85**.

## 7. Explanation object

`JobMatch` carries the breakdown plus the two skill lists (`matchedRequired`, `missingRequired`,
`matchedPreferred`, `missingPreferred`). The UI shows them as chips:

- matched → verified badge (green) when verified, neutral outline when self-reported;
- missing → "not verified" (neutral) or "not in your profile" (muted); both link to the assessment
  directory when a matching assessment exists.

Copy rules: use "Match", "fit", "your skills". Never "probability", "chance of hiring", "AI score",
"percentile", "rank".

<a id="8"></a>
## 8. Required unit tests (boundary cases)

| # | Case | Expected |
| --- | --- | --- |
| 1 | Empty profile, job with 3 required skills | skillOverlap 0, proficiency 0, no crash |
| 2 | Empty profile, job with no skills and no title signal | only location/existing components; documented renormalization |
| 3 | Job with no skill lists | skillOverlap `null`, weights renormalized |
| 4 | All skills matched, nothing missing | 100 only if all other components are 1 |
| 5 | Score exactly at 90 / 80 / 65 / 64 | correct tier assignment |
| 6 | Expired verification | falls back to self-reported level, reason says unverified |
| 7 | Synonym only (`js` vs `javascript`, `react.js` vs `react`) | counted as the same skill |
| 8 | Duplicate skill in required and preferred | not double counted |
| 9 | `minYears` = 0 | experience raw 1 |
| 10 | Candidate with 5 years, `minYears` 2 | clamped to 1 |
| 11 | Remote job, candidate prefers onsite | location 0.70 |
| 12 | Unknown work mode | location 0.50 |
| 13 | No seniority signal | proficiency `null`, remaining weights renormalize to 1.00 |
| 14 | Unicode / non-Latin skill names | no throw, deterministic normalization |
| 15 | 500 required skills (stress) | linear time, no stack growth |
| 16 | Two identical inputs scored twice | identical JSON output except `computedAt` |
| 17 | Same input in Chromium and Firefox fixtures | identical score |
| 18 | Weights that do not sum to 1 | validation error at config load, not a silent renormalize |

Fixtures are typed literals in `packages/matching-engine/src/__fixtures__`. They are synthetic test
inputs, labelled as such, not production records.

## 9. Explicit non-goals

- No semantic/vector similarity, no embeddings, no model inference.
- No learning from user behaviour; a score does not change because a job was clicked.
- No normalization against other users; there is no population to rank against.
