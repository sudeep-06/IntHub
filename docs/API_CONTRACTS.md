# IntHub — Provider & API Contracts (M0)

Version 1.0 · Facts below were verified against the live endpoints on 2026-12-10.

## 1. Provider contract

Every provider is a module that implements one interface. Nothing outside
`integrations/jobs/providers/*` knows a provider's field names.

```ts
interface JobProvider {
  readonly id: JobSourceId;                  // 'remotive' | 'arbeitnow'
  readonly displayName: string;              // shown in attribution
  readonly homepageUrl: string;              // link-back requirement
  readonly isEnabledByDefault: boolean;

  getProviderMetadata(): ProviderMetadata;   // limits, freshness, attribution text, docs URL
  fetchJobs(query: ProviderQuery, signal: AbortSignal): Promise<ProviderPage>;
  normalizeJob(raw: RawJob): Job | NormalizeRejection;
  validateJob(job: unknown): Result<Job, ValidationIssue[]>;
}

interface ProviderMetadata {
  id: JobSourceId;
  displayName: string;
  docsUrl: string;
  attribution: { text: string; url: string; required: boolean };
  minRequestIntervalMs: number;      // local politeness floor
  dailyRequestBudget: number;        // hard local cap
  cacheTtlMs: number;
  supportsPagination: boolean;
  supportsSearch: boolean;           // false → filter client-side
  supportsSalary: boolean;
  supportsPaginationCursor: 'none' | 'page';
}

interface ProviderQuery { search?: string; category?: string; page?: number; limit?: number }

interface ProviderPage {
  jobs: RawJob[];                    // already mapped to the local RawJob shape
  hasMore: boolean;
  nextPage?: number;
  fetchedAt: string;
  rawCount: number;
  rejectedCount: number;
}

type RawJob = {
  sourceJobId: string; title: string; company: string; descriptionHtml: string;
  tags: string[]; jobTypes: string[]; locationRaw: string; remoteFlag?: boolean;
  salaryText?: string; postedAtRaw?: string; url: string; companyLogoUrl?: string;
};
```

`RawJob` is the only provider-facing shape. Adapters map their own JSON into it, validated by a
provider-specific Zod schema. A provider schema failure rejects the whole page (`SCHEMA_INVALID`) and
disables that provider for the session, because silently dropping fields would misrepresent jobs.

<a id="2"></a>
## 2. Provider: Remotive

| Item | Value |
| --- | --- |
| Endpoint | `GET https://remotive.com/api/remote-jobs` |
| Query | `search` (title + description), `category` (slug), `company_name`, `limit` (documented but unreliable) |
| Auth | none |
| CORS | `access-control-allow-origin: *` — browser calls allowed |
| Cache headers | `cache-control: no-store`, `cf-cache-status: HIT` |
| Response envelope | `{ "00-warning", "0-legal-notice", "job-count", "total-job-count", "jobs": [] }` |
| Job fields | `id` (number), `url`, `title`, `company_name`, `category`, `tags[]`, `job_type`, `candidate_required_location`, `salary` (free text, often `""`), `description` (HTML), `publication_date` (`"2026-12-07T01:10:52"`, no offset), `company_logo`, `company_logo_url` |
| Pagination | none. Observed: `limit=2` returned 13 jobs; `job-count` matched the returned length. Treat one response as the complete feed. |
| Rate limits | more than 2 requests/minute is blocked; Remotive asks for at most 4 requests/day; jobs are delayed 24 h |
| Terms | must link to the job's Remotive URL and name Remotive as the source; must not republish to third-party job sites |

Adapter rules:

1. `sourceJobId = String(id)`; `url` is both `applyUrl` and `sourceUrl`.
2. `workMode = 'remote'` — the board is remote-only. `location.raw = candidate_required_location`.
3. Salary: if `salary` parses as a range with a currency and period (e.g. `$50/hr`, `€40,000-€50,000`),
   store `{ text, min, max, currency, period }`; otherwise store `{ text }` only.
4. `postedAt`: parse `publication_date` as UTC (the string has no offset). The UI shows the date only,
   labelled "source date", so an offset assumption cannot mislead about hours.
5. `job_type` → `EmploymentType`: `full_time`, `part_time`, `contract`, `internship` map directly;
   anything else → `unknown` plus the raw value in the tooltip. A title keyword (`intern`,
   `working student`) sets `internship` only as inferred evidence.
6. `tags` become skill candidates only when they resolve in the skill lexicon; Remotive often uses
   industry categories, which are ignored rather than mislabelled as skills.
7. Ignore the `00-warning` and `0-legal-notice` keys; do not render them as data.
8. Attribution component: "Jobs by [Remotive](https://remotive.com)" with a link to the job's
   Remotive URL on every card and detail view. No `JobPosting` structured data is emitted for
   Remotive jobs (their terms forbid republishing to third-party job aggregators).

Local policy: minimum 15 minutes between requests, maximum 4 per rolling 24 h, `cacheTtlMs` 24 h.
The fetch budget is stored in `metadata.fetchBudget.remotive`.

## 3. Provider: Arbeitnow

| Item | Value |
| --- | --- |
| Endpoint | `GET https://www.arbeitnow.com/api/job-board-api` (UK: `arbeitnow.co.uk`, same shape) |
| Query | `page` (1-based), `visa_sponsorship=true｜false` |
| Auth | none |
| CORS | `access-control-allow-origin: *` — browser calls allowed |
| Rate headers | `x-ratelimit-limit: 50`, `x-ratelimit-remaining` (advisory) |
| Cache headers | `cache-control: private, max-age=432000` (5 days) |
| Response envelope | `{ data: [], links: { first, last, prev, next }, meta: { current_page, per_page, from, to, terms, info } }` |
| Job fields | `slug`, `company_name`, `title`, `description` (HTML, **entity-escaped**, e.g. `&lt;p&gt;`), `remote` (bool), `url`, `tags[]`, `job_types[]`, `location`, `created_at` (Unix seconds) |
| Page size | observed 300 rows per page |
| Pagination | `?page=N`; `links.next` present while more pages exist; no total count |
| Search | no server-side search; filter client-side |
| Salary | **no salary field exists** — IntHub never shows a salary for these jobs |
| Terms | must link back to Arbeitnow.com; permission can be revoked; commercial use is by arrangement |

Adapter rules:

1. `sourceJobId = slug`; `url` is `applyUrl` and `sourceUrl`.
2. `description`: decode HTML entities **once**, then sanitize with the allowlist. Never render the
   raw string, and never decode twice (a second decode can revive a blocked tag).
3. `remote === true` → `workMode: 'remote'` (stated). `false` → `'onsite'` with the tooltip "mode not
   stated by the source; hybrid cannot be excluded".
4. `location` is free text; no country parsing is attempted. `location.countryCode` stays undefined.
5. `created_at * 1000` → `postedAt`. Values far in the future or before 2000 are rejected.
6. `tags` are mostly industries; they resolve to skills only through the lexicon.
7. `job_types` values (`Side`, `Full Time`, …) map where they match; unknown values become
   `unknown`. German title keywords (`Praktikant`, `Werkstudent`, `Praktikum`, `Ausbildung`,
   `Duales Studium`) set `internship` as inferred evidence.
8. Attribution: "Jobs by [Arbeitnow](https://www.arbeitnow.com)" with the job URL linked on every card.

Local policy: minimum 12 hours between refreshes, at most 3 pages per refresh, at most 6 pages per
rolling 24 h, stop early when `x-ratelimit-remaining < 5`. Budget in `metadata.fetchBudget.arbeitnow`.

## 4. Normalization pipeline

```
adapter.parse(rawJson)            provider Zod schema → RawJob[]
  → decode + sanitize description  allowlist, no scripts, no event handlers, no iframes
  → map location / work mode / employment type   table-driven, evidence recorded
  → extract skills                 lexicon + section headings (deterministic)
  → parse salary                   only when the source states one
  → validate                       JobSchema, required fields, https URLs
  → fingerprint                    sha256(company|title|location|first 200 chars of text)
  → upsert                         transactional, per source
```

### 4.1 Skill extraction

- Source: `packages/job-normalization/src/lexicon.ts`, ~250 entries (canonical name, aliases,
  category, multi-word forms). Matching is case-insensitive with word boundaries; longest match wins;
  a match inside a URL or an email address is ignored.
- Classification:
  - provider tag that resolves → `required`, evidence `stated`;
  - term under a requirements heading (`requirements`, `you have`, `must have`, `qualifications`,
    `what we look for`, `dein profil`, `anforderungen`) → `required`, evidence `inferred`;
  - term under a nice-to-have heading (`nice to have`, `bonus`, `plus`, `preferred`,
    `great to have`) → `preferred`, evidence `inferred`;
  - term with no section context → `preferred`, evidence `inferred`, shown as "mentioned in the
    description". IntHub does not upgrade a mention to a requirement.
- Caps: 25 required, 15 preferred, ordered by first appearance. Empty lists stay empty.
- No LLM, no embeddings, no translation.

### 4.2 Sanitization

Allowlist: `p, br, ul, ol, li, strong, em, b, i, h3, h4, a` (with `href` only, `https` or `mailto`,
`rel="noopener noreferrer nofollow"`). Everything else is unwrapped (tags removed, text kept).
Attributes other than `href` are dropped. `src`, `style`, `class`, `on*` are always dropped. Result is
capped at 60 000 characters, `descriptionText` at 20 000. Links inside a description are shown with
their host, with the same external-link treatment as any other outbound link.

<a id="43"></a>
### 4.3 Deduplication

- Identity: `id = ${sourceId}:${sourceJobId}` (stable across fetches).
- Same-source duplicate: unique compound index `[sourceId+fingerprint]`; the second row is merged
  (prefer the longer description, union the tags, keep the earliest `firstSeenAt`).
- Cross-source duplicate (both feeds carry the same posting): both rows are stored, because each
  source needs its own attribution and apply link. The feed selector collapses rows that share a
  fingerprint into one card with "Also listed on Remotive/Arbeitnow" and two source links. No stored
  field, no destructive merge.
- Vanished jobs: a job absent for 14 consecutive days, or with `expiresAt` in the past, is marked
  `status: 'expired'` (never deleted while an application exists).

## 5. HTTP client (`integrations/http`)

One function, used by every adapter and by nothing else:

```ts
requestJson<T>({ url, schema, signal, timeoutMs = 15000, maxBytes = 8_000_000 }): Promise<Result<T, AppError>>
```

Rules:

1. URL must be `https:` and must match the provider's configured host allowlist, compared by exact
   origin (no substring checks). A user-supplied proxy URL is validated the same way.
2. `AbortController` with a timeout; caller signal is chained, not replaced.
3. Body read stops at `maxBytes`; larger responses abort with `BODY_TOO_LARGE`.
4. `cache: 'no-store'` unless the provider's own cache header is respected (Remotive says no-store).
5. Response is parsed as JSON, then validated by the provider schema. Non-JSON → `SCHEMA_INVALID`.
6. `localOnlyMode` blocks the call before the socket opens and returns `OFFLINE_BYPASS`.
7. No cookies, no credentials, no custom identity headers. `referer` is not set by the app.
8. Every call is logged locally as `{ providerId, status, durationMs, bytes, at }` — no URLs with
   query strings, no response bodies.

## 6. Errors, retries, budgets

| Code | Cause | Retry | UI |
| --- | --- | --- | --- |
| `OFFLINE` | `navigator.onLine === false` or `localOnlyMode` | no | "You are offline. Showing saved jobs from <time>." |
| `TIMEOUT` | abort by timeout | yes, ×2 | "The source did not answer. Retry?" |
| `NETWORK` | fetch rejection | yes, ×2 | same |
| `HTTP_5XX` | server error | yes, ×2 | same |
| `HTTP_4XX` | 400/403/404 | no | "This source refused the request." |
| `RATE_LIMITED` | 429 or `x-ratelimit-remaining < 5` | after `Retry-After`, else next window | "Source limit reached. Next refresh after <time>." |
| `SCHEMA_INVALID` | Zod failure | no | "This source returned unexpected data. It is disabled for this session." |
| `BODY_TOO_LARGE` | > 8 MB | no | as above |
| `URL_NOT_ALLOWED` | allowlist or scheme failure | no | "Blocked an unexpected address." (also logged) |

Retry: maximum 2 attempts after the first, delays 1 s then 4 s, plus 0–250 ms jitter, only for
`TIMEOUT`, `NETWORK`, `HTTP_5XX`. A retry never happens when the budget is exhausted. All sleeps use
the injected clock so tests do not wait.

<a id="7"></a>
## 7. Optional proxy (`services/job-proxy`)

Purpose: let a user hide their IP from job providers. It does not make the user anonymous, and IntHub
says so.

```
GET /api/jobs?provider=remotive&page=1&search=<q>
→ 200 application/json, upstream body passed through unmodified after schema validation
→ 400 unknown provider | 405 not GET | 429 local limit | 502 upstream error
```

Constraints:

- Upstream hosts are hardcoded, not read from the query string (no open proxy).
- Only these query keys are forwarded: `page`, `search`, `category`, `visa_sponsorship`.
- Responses cached for 24 h (Remotive) / 12 h (Arbeitnow) at the edge to respect provider limits.
- The function logs method, provider, status and duration. It does not log query strings, bodies or
  client IPs beyond what the platform keeps by default. This is documented on the privacy screen.
- Deployment docs state that the operator of the proxy can see requests, and that Vercel keeps
  function logs. No claim of anonymity.
- Disabled by default: the build works without it, and `networkMode: 'proxy'` requires a valid
  `proxyUrl` in settings.

## 8. Contract tests

- Recorded fixtures of both feeds (`tests/fixtures/providers/*.json`), captured once, committed, and
  labelled with capture date. Fixtures are trimmed to 3–5 records to keep the repo small.
- Schema tests: a fixture from 2026-12-10 must parse; a mutated fixture (missing `slug`, wrong type)
  must be rejected with a precise path.
- Live contract test: `pnpm test:contracts` is opt-in (`INTHUB_LIVE=1`), skipped in CI, and prints the
  first divergence instead of failing the suite.
- Adapter tests assert: URL origins, attribution fields present, no invented salary for Arbeitnow, no
  raw HTML retention, fingerprint stability across runs.
