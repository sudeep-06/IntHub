# IntHub — Product Requirements (M0)

Version 1.0 · Status: for review · Owner: Product/Architecture

## 1. Problem

Early-career candidates search across many job boards. They cannot tell why a role fits them, which
skills they lack, or whether their resume covers the role. Applications scatter across tabs and
notes. Most job products need an account and send candidate data to a server.

## 2. Product

IntHub is a browser-first workspace for internship and early-career discovery. It stores every
record in the candidate's browser (IndexedDB), scores roles with a published deterministic formula,
and works offline after the first visit.

### 2.1 Principles

1. **Offline-capable.** Core workflows never wait for the network.
2. **Privacy-first.** No account is required. No telemetry, no third-party analytics, no ad SDKs.
3. **Local-first persistence.** IndexedDB is the source of truth for user data.
4. **Deterministic matching.** The same inputs always give the same score. The formula is documented.
5. **Transparent scoring.** Every score shows a component breakdown.
6. **Accountable data.** Nothing leaves the device except the job queries the user starts.
7. **Portable data.** One versioned JSON file exports and restores everything.

### 2.2 Personas

| Persona | Need | Primary screens |
| --- | --- | --- |
| Student seeking a first internship | Find remote/onsite internships that fit current skills | 01, 02, 03, 04 |
| Career switcher | Learn which skills block a target role | 03, 05, 07, 09 |
| New graduate running a wide search | Track many applications without losing state | 02, 04, 06 |
| Skill-focused candidate | Prove ability with assessments | 08, 09, 10 |
| Privacy-conscious user | Work with zero accounts and local storage | 01, 11, 12 |

## 3. Scope

### 3.1 In scope (v1)

12 candidate-facing screens, the matching engine, two documented job feeds, local persistence,
resume editing with PDF export, local assessments, analytics from stored records, alerts evaluated
locally, backup/restore, offline shell.

### 3.2 Out of scope (v1, documented in `SPEC_CONFLICTS.md`)

Recruiter portal, employer accounts, remote sync/OAuth, server-side execution of candidate code,
push notifications while the app is closed, encrypted-at-rest storage, multi-device sync,
AI/LLM scoring, cohort percentiles, anti-cheat detection.

## 4. Functional requirements

Identifier format `FR-nn`. Each requirement names its owner module (see `ARCHITECTURE.md`). Per-screen
visual observations from the supplied screenshots are in `VISUAL_REFERENCE.md#2`.

### Screen 01 — Login & Welcome (`pages/onboarding`)

- **FR-01** Welcome screen per the reference: one centred elevated card, two panels. Left (entry):
  IntHub wordmark, email field, offline action. Right (proof): a two-line headline, three statements
  that are each technically true, and a live match-preview tile computed with the real engine over a
  bundled sample dataset.
- **FR-02** "Continue offline" is the primary, always-available action. It creates a local profile
  draft and opens the onboarding steps (name, target roles, skills, work mode).
- **FR-03** Remote identity buttons (GitHub, Google, email) render **only** when
  `VITE_SYNC_ENDPOINT` is set at build time. Without it, the panel shows a short factual
  explanation that remote sync is not configured in this build. No dead or fake buttons.
- **FR-04** Offline access creates no network request. Welcome screen must render with the network
  disabled after first install.

### Screen 02 — Dashboard (`pages/dashboard`)

- **FR-05** Greeting with profile display name (or "there" for an unnamed profile).
- **FR-06** Status chip: `Local mode` or `Offline`, plus data freshness ("jobs updated 2 h ago").
- **FR-07** Global search input that navigates to `/jobs?q=`.
- **FR-08** Four KPI cards, every number computed from stored records at read time:
  live matches (jobs above the user's match threshold), saved jobs, active applications
  (status `applied` + `interviewing`), interview rate
  (`interviewing` + `offer` ÷ applications past `saved`). Empty states show `—`, never a fake number.
- **FR-09** Skill-matched feed: top 8 jobs by score, each with quick save and hide.
- **FR-10** Upcoming interviews sidebar from applications with `interviewAt` in the future.
- **FR-11** Actionable tasks: incomplete profile sections, jobs saved > 14 days without an
  application, applications with an interview but no notes. Each links to the owning screen.

### Screen 03 — Job board (`pages/jobs`, `features/discovery`)

- **FR-12** Split view. Left: query, role family, location text, work mode, employment type,
  minimum-match slider (0–100, step 5, default from settings), sorted by score then recency.
- **FR-13** Right: full description (sanitized), company, salary **as posted**, location, work mode,
  matched skills, missing skills, 5-part score breakdown, source attribution link.
- **FR-14** Actions: save to pipeline, open tailored resume for this job, open apply URL.
- **FR-15** States: loading (skeletons), empty (no results, with filter reset), offline with cache
  (stale badge + last fetch time), error (message + retry + "use cached jobs").
- **FR-16** Selection is URL state (`/jobs/:jobId`) so Back and refresh keep context.

### Screen 04 — Application tracker (`pages/tracker`, `features/applications`)

- **FR-17** Four columns: Saved, Applied, Interviewing, Offer. Counters per column.
- **FR-18** Drag and drop with pointer and keyboard (dnd-kit). Also a per-card stage menu for
  users who cannot drag.
- **FR-19** Cards show company, role, match score, resume version tag, salary/location, interview
  date, note count.
- **FR-20** Stage change writes one Dexie transaction (application + stage history + activity log)
  and then invalidates analytics queries. A failed write rolls back and shows an error; the card
  returns to its original column.
- **FR-21** Detail drawer: notes, interview date, stage history with timestamps, linked resume.

### Screen 05 — Resume builder (`pages/resume`, `features/resume-builder`)

- **FR-22** Left: print-accurate A4 preview with page boundary indicators, real-time render, PDF
  export (browser print pipeline, no server).
- **FR-23** Right: target job selector, current match score, job skills present, missing keywords,
  recommendations, structured bullet editor, one-click insert of a recommendation.
- **FR-24** Every suggestion is editable and user-approved. IntHub never adds a skill, employer,
  date, certificate or achievement the user did not enter. A recommendation is a prompt, not text
  inserted silently. A recommendation may show the score change that would follow if the user adds the
  keyword; the label says "if you add it" and the number comes from re-scoring, not from an estimate.
- **FR-25** Versions: each save creates an immutable `ResumeVersion`; the user can restore or
  duplicate a version. Drafts are never auto-deleted.

### Screen 06 — Analytics (`pages/analytics`, `features/analytics`)

- **FR-26** Metrics from stored records only: lifetime applications, response rate, interview
  conversion, average response time, funnel (saved→applied→interviewing→offer), skill demand
  comparison, weekly activity, match-tier distribution.
- **FR-27** Date-range filter (30d, 90d, 12m, all). Empty states explain what data is missing.
- **FR-28** Every metric names its definition on screen (tooltip), e.g. "response = reached
  Interviewing or Offer".

### Screen 07 — Profile overview (`pages/profile`)

- **FR-29** Avatar (local monogram or uploaded image stored locally), details, education,
  experience, target roles, work preferences, salary expectation, social links.
- **FR-30** Profile completeness percentage from a fixed checklist; skill readiness; verification
  summary; recent activity from `activityLogs`.
- **FR-31** Social links are validated URLs and open with `rel="noopener noreferrer nofollow"`.

### Screen 08 — Verified skills (`pages/skills`, `features/verification`)

- **FR-32** Inventory separates self-reported and verified skills. Verified items show score, level,
  verification date, expiry, attempt link.
- **FR-33** Add skill (self-reported), verify skill (opens assessment), re-verify after expiry.
- **FR-34** Verified state is **local evidence**, labelled "Verified on this device". It is not a
  credential a third party can trust (see `SECURITY.md#6`).

### Screen 09 — Assessment directory (`pages/assessments`)

- **FR-35** Search, category filters, recommended list (skills missing from target roles first),
  difficulty, estimated duration, what verification changes, attempt history, retake cooldown
  (24 h after a failed attempt; 14 days after a pass).

### Screen 10 — Live assessment (`pages/assessments/:id/run`)

- **FR-36** Description, timer, Monaco editor, fixed test suite, run results, submit, score,
  verification outcome.
- **FR-37** Code runs in a sandboxed iframe with an opaque origin and its own CSP: no network, no
  storage, no access to the app. The parent enforces a timeout and removes the frame. The test suite
  is fixed and not editable by the candidate.
- **FR-38** IntHub states plainly what this isolation does and does not protect against, and labels
  results as local evidence (see `SECURITY.md#5`, `SECURITY.md#6`).

### Screen 11 — Account & local preferences (`pages/settings/account`)

- **FR-39** Profile settings, matching sensitivity (default threshold), display density, auto-archive
  age (off by default), export JSON, import JSON, clear local data (double confirmation).

### Screen 12 — Alerts & browser privacy (`pages/settings/alerts`, `pages/settings/privacy`)

- **FR-40** Alert rules: minimum match, verified-skills-only, missing-skills limit, role types, work
  modes, locations, frequency (open-app / daily / weekly), pause and delete.
- **FR-41** Alerts evaluate when the app opens or on a manual refresh; in-app notification list plus
  Notification API when permission is granted and the tab is open. The switch is labelled "Notify me
  while IntHub is open"; there is no push while the app is closed.
- **FR-42** Privacy: measured storage usage via `navigator.storage.estimate()`, per-store counts and
  sizes, cache actions (remove expired jobs, rebuild search data), network policy (direct or
  user-supplied proxy), local-only mode that is mutually exclusive with live fetching, full reset with
  typed confirmation.

## 5. Non-functional requirements

| ID | Requirement |
| --- | --- |
| NFR-01 | TypeScript strict; no `any` in committed source (`@typescript-eslint/no-explicit-any` = error) |
| NFR-02 | First contentful paint of the shell < 1.5 s on a mid-range laptop, cold cache |
| NFR-03 | Job-list scroll and filter stay responsive with 5 000 cached jobs (work in a worker) |
| NFR-04 | WCAG 2.2 AA: contrast, focus visible, keyboard paths for every action, labels, live regions |
| NFR-05 | Usable at 360 px, 768 px, 1024 px, 1440 px |
| NFR-06 | Core workspace renders with the network disabled |
| NFR-07 | No third-party requests on load: fonts, images, scripts, analytics (all self-hosted) |
| NFR-08 | Production bundle: JS ≤ 350 kB gzip for the initial route; Monaco and assessment runtime lazy-loaded |
| NFR-09 | All external input passes Zod validation at the boundary |
| NFR-10 | No secret in the frontend bundle; optional proxy config arrives from the host environment |
| NFR-11 | Every destructive action needs a confirmation that names what it deletes |
| NFR-12 | Structured logs stay in memory/IndexedDB, never sent out, never include resume text or contact data |

## 6. Data and truth rules

1. Match numbers are **fit scores**, never probabilities of being hired. UI copy says "Match".
2. Missing job information is shown as "Not stated", never filled in.
3. Skills taken from job text are labelled inferred; skills from provider tags are labelled stated.
4. Sample/preview data on the welcome screen is bundled, labelled "sample", and never written into
   the user's stores.
5. No fabricated production records in code, tests, screenshots or docs.

## 7. Success criteria (v1)

- All 12 screens work on stored data with no account.
- Offline: dashboard, job board (cached), tracker, resume, skills, assessments, analytics all usable.
- Match scores are reproducible: the same profile and job give the same score across reloads and
  browsers (unit-tested with fixed vectors).
- Export → clear → import restores the workspace byte-for-byte at record level.
- Typecheck, lint, unit, integration and Playwright suites pass; production build succeeds.
