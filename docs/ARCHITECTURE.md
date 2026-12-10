# IntHub — System Architecture (M0)

Version 1.0 · Status: for review

## 1. Shape

A static single-page application plus a pnpm workspace of pure TypeScript packages. No server is
required to run any candidate workflow. An optional serverless proxy exists only to hide the
candidate's IP from job providers and is disabled by default.

```mermaid
flowchart TB
  subgraph Browser
    subgraph Presentation["Presentation layer (React)"]
      P1[Pages + routes]
      P2[Feature UI]
      P3[components/ui, cards, charts, forms]
      P4[Zustand view state · TanStack Query external state]
    end
    subgraph Application["Application layer (use cases)"]
      U1[discovery] 
      U2[matching]
      U3[applications]
      U4[resume]
      U5[verification]
      U6[analytics]
      U7[alerts]
      U8[portability]
    end
    subgraph Domain["Domain layer (pure TS, packages/*)"]
      D1[entities + invariants]
      D2[matching-engine]
      D3[job-normalization]
      D4[schemas (Zod)]
    end
    subgraph Infra["Infrastructure"]
      I1[Persistence: Dexie / IndexedDB]
      I2[Integrations: provider adapters]
      I3[Workers: matching, normalize, analytics, assessment runner]
      I4[Security: CSP, crypto, sanitize, import guard]
      I5[Service Worker: Workbox precache]
      I6[Logging: local structured log]
    end
  end
  Providers[(Remotive API)]:::ext
  Arbeit[(Arbeitnow API)]:::ext
  Proxy[Optional proxy (off by default)]:::ext
  P1 --> P2 --> U1 & U2 & U3 & U4 & U5 & U6 & U7 & U8
  U1 --> D3
  U2 --> D2
  U3 --> D1
  U4 --> D1
  U5 --> D1
  U6 --> D4
  U7 --> D1
  U8 --> D4
  U1 & U2 & U3 & U4 & U5 & U6 & U7 & U8 --> I1
  U1 --> I2
  U2 -.job batches.-> I3
  U1 -.batch normalize.-> I3
  U6 -.aggregate.-> I3
  U5 --> I3
  I2 --> Providers
  I2 --> Arbeit
  I2 -.when enabled.-> Proxy
  I4 --> U8
  I5 --> Browser
  classDef ext fill:#F1F5F9,stroke:#E2E8F0,color:#475569
```

## 2. Layers and dependency rule

Dependencies point inward only:

```
pages/features (presentation)
      ↓ may call
application use cases
      ↓ may call
domain packages (pure)  ←  infrastructure implements domain ports
```

Hard rules, enforced by ESLint `import/no-restricted-paths` and a review checklist:

| Rule | Why |
| --- | --- |
| No React import inside `core/`, `packages/`, `workers/` | Domain stays testable in Node |
| No `dexie` import in `pages/**`, `components/**`, `features/**/*.tsx` | Presentation never touches IndexedDB |
| No `fetch` outside `integrations/**` | One place for URL validation, timeout, retry, CSP |
| No provider raw types outside `integrations/jobs/providers/**` | Provider independence |
| No `Date.now()`, `Math.random()`, `Intl` inside `packages/matching-engine` | Determinism |
| No `console.log` in committed source | Replaced by `core/logging` |

## 3. Layer responsibilities

### 3.1 Presentation

Renders, navigates, collects input, shows loading/empty/offline/error states. Holds *view* state in
Zustand (`ui` store: selected job, filters, density, drawer state) and *external* state in TanStack
Query (feed queries only). Reads domain data through hooks in `features/*/hooks` that call use cases.
Never computes a match score; never writes to Dexie directly.

### 3.2 Application (use cases)

Each use case is a single exported async function plus a type pair. Signature shape:

```ts
type UseCase<I, O> = (input: I, deps: Deps) => Promise<Result<O, AppError>>;
```

`Deps` is injected (repositories, clock, id generator, provider registry, logger). This makes every
use case testable with in-memory fakes and keeps browser APIs at the edge.

| Use case | Input | Output | Validation | Main errors |
| --- | --- | --- | --- | --- |
| `SearchJobs` | `{ query, filters, minScore, sort, page }` | `{ items: ScoredJob[], total, freshness }` | filter schema | `INVALID_FILTER` |
| `FetchLiveListings` | `{ providerIds, query, page }` | `{ fetched, inserted, updated, skipped, sources[] }` | provider ids | `PROVIDER_RATE_LIMIT`, `PROVIDER_UNAVAILABLE`, `PROVIDER_BAD_RESPONSE`, `OFFLINE` |
| `NormalizeJobs` | `{ raw[], providerId }` | `{ jobs: Job[], rejected: RejectReason[] }` | provider raw schema → `JobSchema` | `NORMALIZE_FAILED` |
| `CalculateJobMatch` | `{ job, profile, skills, config }` | `JobMatch` | profile + job schema | `PROFILE_INCOMPLETE` |
| `SaveJob` | `{ jobId }` | `{ application }` | job exists | `JOB_NOT_FOUND`, `DUPLICATE_APPLICATION` |
| `HideJob` | `{ jobId, reason }` | `void` | job exists | `JOB_NOT_FOUND` |
| `CreateApplication` | `{ jobId, resumeVersionId? }` | `{ application }` | stage transitions | `DUPLICATE_APPLICATION` |
| `UpdateApplicationStage` | `{ applicationId, to, at }` | `{ application, analyticsInvalidated }` | transition table | `INVALID_TRANSITION`, `WRITE_FAILED` |
| `CreateResume` | `{ title, targetJobId? }` | `{ resume, version }` | title length | `VALIDATION` |
| `OptimizeResume` | `{ resumeVersionId, jobId }` | `{ score, present[], missing[], recommendations[] }` | both records exist | `NOT_FOUND` |
| `StartAssessment` | `{ assessmentId }` | `{ attempt, deadlineAt }` | cooldown | `RETAKE_COOLDOWN` |
| `SubmitAssessment` | `{ attemptId, source, testLog }` | `{ attempt, verifiedSkill? }` | runner result schema | `ATTEMPT_EXPIRED`, `RUN_FAILED` |
| `CalculateAnalytics` | `{ range }` | `AnalyticsSnapshot` | range schema | — (empty snapshot) |
| `CreateAlertRule` | `{ rule }` | `{ alert }` | alert schema | `VALIDATION` |
| `ExportUserData` | `{ includeLogs }` | `{ filename, json }` | — | `EXPORT_FAILED` |
| `ImportUserData` | `{ json, strategy }` | `{ report }` | full backup schema | `INVALID_BACKUP`, `UNSUPPORTED_VERSION`, `RESTORE_FAILED` |

### 3.3 Domain

Pure entities, invariants, transitions and the matching engine. No browser globals. See
`DOMAIN_MODEL.md` and `MATCHING_ENGINE.md`.

### 3.4 Persistence

`core/database`: one Dexie instance, versioned schema, repositories per aggregate, transaction
helpers, quota manager, backup serializer. See `DATABASE_SCHEMA.md`.

### 3.5 Integration

`integrations/jobs`: registry + adapters (`remotive`, `arbeitnow`) implementing one interface.
`integrations/http`: a single `requestJson` helper (timeout, abort, capped body size, URL allowlist,
retry with jittered backoff, error classification). Nothing else in the app calls `fetch`.

### 3.6 Processing (workers)

| Worker | Job | Input | Output | Fallback |
| --- | --- | --- | --- | --- |
| `matching.worker` | Score a job batch | profile snapshot, jobs, config version | `JobMatch[]` | main-thread call with chunking |
| `normalize.worker` | Skill/description extraction + fingerprint | raw jobs | `Job[]` | main-thread call |
| `analytics.worker` | Aggregate when > 500 applications | applications, resumes, range | snapshot | main-thread reduce |
| assessment runner (sandboxed iframe, not a worker) | Transpile + run candidate tests in an opaque origin | source, tests source, timeout | `TestRunResult[]` | none — assessment is blocked when iframes are unavailable |

Workers are stateless. They receive plain JSON (structured clone), never Dexie handles, and they
never persist. Results are validated with Zod before use, because a worker is a separate execution
context. The assessment runner is the one exception to "workers only": it is a sandboxed iframe,
because only a separate document can carry the relaxed execution policy that untrusted code needs.

### 3.7 Offline

Workbox precaches the app shell, the bundled font subset, icons and the assessment runtime on first
successful load. Navigation requests use a network-first strategy with a precached fallback; static
assets are cache-first with content hashes. Job data is *never* served by the service worker; it
comes from Dexie. The UI reads `navigator.onLine` plus a real request outcome to decide state, and
shows a stale badge with `fetchedAt` when showing cached data.

## 4. Data flow: discovering and scoring a job

1. User opens `/jobs`. `SearchJobs` reads Dexie `jobs` (cached matches), returns immediately.
2. If the profile changed or `scoringVersion` changed, cached `matchScore` fields are stale; the
   page sends the job batch to `matching.worker` and updates the rows in one transaction.
3. If the last fetch is older than the provider's freshness window and the network is available,
   `FetchLiveListings` requests each enabled provider through its adapter.
4. Adapter validates the raw payload with Zod, maps to `RawJob`, returns `ProviderPage`.
5. `NormalizeJobs` (worker) extracts skills, maps work mode/employment type, builds the fingerprint.
6. `FetchLiveListings` upserts by `id` / `fingerprint`: new → insert, seen → update `lastSeenAt` and
   changed fields, duplicates → merge source references.
7. Matching produces `matchScore`, breakdown, matched/missing skills.
8. TanStack Query invalidates feed keys; the UI re-renders from Dexie. A stale/offline badge appears
   when step 3 was skipped or failed.

## 5. Folder ownership

Aligned with the supplied `Product Architecture.md`, with names fixed here:

```
apps/web/src/
  app/            providers, router, layouts                 (shell)
  pages/          one folder per screen                     (screen owners)
  features/       discovery matching applications
                  resume-builder verification notifications analytics
  components/     ui layout cards charts forms  (shared, dumb)
  core/           database matching storage security sync validation logging workers
  integrations/   jobs/{providers,adapters,normalizers} http notifications
  workers/        *.worker.ts entry points
  hooks/ utils/ types/ styles/
packages/
  shared-types/       domain types shared by app and workers
  matching-engine/    pure scoring implementation + fixtures
  job-normalization/  skill lexicon, aliases, fingerprinting, sanitizers
  validation/         Zod schemas for every persisted and imported shape
services/job-proxy/   optional Vercel function, rate-limited, allowlisted upstreams
```

Each feature has `api/` (use-case calls), `hooks/`, `components/`, `model/` (selectors),
`__tests__/`. A feature never imports another feature's internals; cross-feature needs go to
`core/` or `components/`.

## 6. Architecture decisions

| ID | Decision | Alternatives | Reason |
| --- | --- | --- | --- |
| ADR-01 | pnpm workspace with `apps/web` + pure packages | single Vite app | matching and normalization must be testable without a DOM and reusable by workers |
| ADR-02 | Dexie over raw IndexedDB | idb, localForage | versioned schema, migrations, index queries, transactions with less code |
| ADR-03 | Deterministic weighted scoring, no embeddings | cosine similarity over vectors | offline, explainable, reproducible, no model download; see `SPEC_CONFLICTS.md#c3` |
| ADR-04 | Match snapshot denormalized onto the job row | separate `matches` table | one index query sorts 5 000 jobs by score; invalidated by `profileHash` + `scoringVersion` |
| ADR-05 | One signing key for local verification receipts, non-extractable | exportable key, no key | detects tampering on this device; export would let anyone forge badges |
| ADR-06 | Monogram company avatars by default, remote logos opt-in | load provider logo URLs | stops third-party image beacons on every list render |
| ADR-07 | Self-hosted Inter subset | Google Fonts CDN | offline + no third-party request |
| ADR-08 | Store sanitized description text, not raw payloads | store raw JSON | storage size, and raw HTML is an XSS surface kept at the boundary |
| ADR-09 | No account in v1; sync buttons gated by build config | fake auth UI | honest product; see `SPEC_CONFLICTS.md#c5` |
| ADR-10 | Analytics computed on read, cached in query | materialized counters | avoids drift; expensive path moves to a worker above 500 records |
| ADR-11 | PDF via `window.print()` with a print stylesheet | pdf-lib, jsPDF | print-accurate, selectable text, zero extra 300 kB dependency |
| ADR-12 | Assessment code runs in a sandboxed iframe with an opaque origin and its own CSP; results are labelled self-attested | stripped Web Worker, server sandbox | a worker inherits the document CSP, which forbids `unsafe-eval`; the frame gets its own policy and no storage access. Limits are documented, not hidden: `SECURITY.md#5` |

## 7. Error and logging model

- One `AppError` type: `{ code, message, causeKind, retryable, context }`. Codes are a closed union.
- Use cases return `Result<T, AppError>`; they do not throw for expected failures.
- React error boundaries per route; a global boundary shows recovery actions (reload, export data).
- `core/logging` writes ring-buffered structured events to memory and (optionally) `activityLogs`.
  Fields allowlisted; resume text, notes, contact details and URLs with query strings are redacted.
  Nothing is transmitted.

## 8. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Provider ToS change or endpoint removal | No fresh jobs | Registry allows disabling a provider; cached jobs remain; UI says so |
| Remotive limits (≤2 req/min, ~4/day, 24 h delay) | Thin feed | Daily fetch budget, 24 h cache, Arbeitnow as second source, clear freshness labels |
| IndexedDB eviction by browser | Data loss | Request persistent storage, encourage backup, warn in privacy screen |
| Storage quota exhaustion | Failed writes | Quota manager: LRU only over unsaved job cache, never user records |
| Monaco + TypeScript bundle size | Slow first assessment | Lazy import, precache only after first use, size budget check in CI |
| Worker isolation over-claimed | Security misstatement | Explicit limits in UI and `SECURITY.md`; no trust claims |
| Print differences across browsers | PDF layout drift | Print stylesheet with mm units, tested in Chromium and Firefox |

## 9. M0 exit criteria

- This document set reviewed and approved.
- Domain model, store schema, scoring spec, provider contracts and threat model accepted.
- `SPEC_CONFLICTS.md` resolutions accepted, in particular: no accounts, no encryption claims,
  no AI/percentile claims, worker isolation limits, provider ToS compliance.
