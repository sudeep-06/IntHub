# IntHub — Testing Strategy (M0)

Version 1.0 · Vitest, React Testing Library, fake-indexeddb, Playwright, axe.

## 1. Test layers and ownership

| Layer | Tool | Runs in | Budget | What it must prove |
| --- | --- | --- | --- | --- |
| Pure domain / packages | Vitest (node) | CI, pre-commit | < 2 s | Scoring, normalization, aliases, fingerprint, transitions, analytics, backup schema |
| Persistence / repositories | Vitest + fake-indexeddb | CI | < 10 s | CRUD, indexes, transactions, rollback, migrations, quota path |
| Use cases | Vitest with in-memory fakes | CI | < 5 s | Orchestration, error mapping, invalidation signals |
| Components | Vitest + RTL + jsdom | CI | < 20 s | Render states, keyboard paths, a11y roles, no XSS |
| Providers | Vitest + recorded fixtures | CI | < 3 s | Parsing, field mapping, attribution, rejection paths |
| Contracts (live) | Vitest, opt-in `INTHUB_LIVE=1` | local only | — | Real endpoint still matches its schema |
| End-to-end | Playwright (Chromium, Firefox, WebKit) | CI nightly + release | < 6 min | The 11 required journeys, offline behaviour |
| Visual | Playwright screenshots of 12 screens at 4 widths | manual/release | — | Layout against the design reference |

## 2. Coverage targets

| Scope | Lines | Branches |
| --- | --- | --- |
| `packages/matching-engine` | 95 % | 90 % |
| `packages/job-normalization` | 95 % | 90 % |
| `packages/validation` (backup + schemas) | 95 % | 90 % |
| `core/database` | 85 % | 80 % |
| `features/*/api` (use cases) | 85 % | 75 % |
| Global | 70 % | 65 % |
| Components with drag, editor or charts | 60 % lines, mandatory interaction tests | — |

Coverage is a floor, not a goal. A test that only executes code without an assertion is rejected in
review.

## 3. Test data policy

- All fixtures are synthetic and labelled: `packages/*/__fixtures__/*.ts` with a header comment
  `// Synthetic test input. Not a production record.`
- Provider fixtures are real API responses captured on a stated date, trimmed to 3–5 records, with
  company names kept (they are public postings) and no personal data. Header records the capture date
  and URL.
- The welcome-screen preview uses a bundled sample profile (`Sample Candidate`) and two sample jobs,
  marked "Sample" in the UI, and is never written to IndexedDB.
- No test mocks the matching engine to pass; component tests use the real engine with small inputs.

## 4. Unit test requirements (from the brief, itemised)

| Area | Cases |
| --- | --- |
| Matching | The 18 boundary cases in `MATCHING_ENGINE.md#8`, plus config validation (weights must sum to 1, unknown tier gap rejected) |
| Skill normalization | Aliases (`js`, `ts`, `react.js`, `nodejs`, `postgres`, `k8s`, `tailwindcss`), case folding, punctuation, multi-word skills (`"REST APIs"`, `".NET"`, `"C++"`, `"C#"`), unicode, empty, max length, German terms |
| Job normalization | Both providers' fixtures; escaped HTML decode-once; missing salary stays missing; unknown work mode; invalid dates; non-https URLs rejected; description cap; skill section classification (required/preferred/mentioned) |
| Deduplication | Same source same fingerprint merges; different sources do not overwrite; vanished job expires after 14 days; stable id across fetches |
| Application transitions | All allowed moves; same-stage no-op; history append order; `status` equals last history entry; conflict when `from` no longer matches |
| Resume optimization | Keyword presence detection, case and plural forms, missing list ordering, no invented skill, recommendation objects contain no fabricated text |
| Backup validation | Valid file; wrong format; future `schemaVersion`; missing store; bad record; unknown field; checksum mismatch; dangling `jobId`; duplicate keys; 25 MB rejection; strategy `skip`/`keep-both`/`replace` counts |
| Analytics | Response rate definition, average response time with one and many samples, funnel monotonicity, empty dataset, single application, applications archived vs active, range boundaries |
| Quota / eviction | Quota error on batch write aborts cleanly; eviction never touches applications, resumes, attempts; newest 50 jobs per source kept |
| Storage failure | `openDB` failure, transaction abort mid-stage-change, corrupted record (schema mismatch on read) → quarantined and reported |

## 5. Integration tests

1. **CRUD per repository** against fake-indexeddb: create, read, index query, update, delete.
2. **Index behaviour**: `jobs.matchScore` ordering matches an in-memory sort; `[status+updatedAt]`
   compound query returns the board order.
3. **Migrations**: build a v1 dataset, run the v2 migration fixture, assert records, indexes and
   `metadata.schemaVersion`.
4. **Transaction rollback**: force a throw inside `SaveJob` after the application insert; assert no
   application, no stage event, no log.
5. **Concurrent stage change**: two tabs simulated by two transactions; the second gets
   `CONFLICT_RETRY` and does not overwrite.
6. **Import/export round trip**: export, wipe, import, deep-equal all stores (ignoring `exportedAt`).
7. **Offline recovery**: service worker precache present, navigation offline returns the shell,
   a fetch failure leaves Dexie data readable and sets a stale flag.
8. **Provider adapters**: fixture → `RawJob[]` → `Job[]` with attribution fields and no invented data.

## 6. End-to-end journeys (Playwright)

| # | Journey | Key assertions |
| --- | --- | --- |
| E1 | First visit offline onboarding | Shell loads with `context.setOffline(true)`, "Continue offline" works, no network request besides static assets |
| E2 | Dashboard from empty state | KPIs show `—`, no console errors, empty states present |
| E3 | Search and filter jobs | Seeded provider fixture via route interception, filter by mode + min match, list updates, URL params reflect filters |
| E4 | Save a job | Card moves to Saved, tracker counter 1, activity log entry, reload keeps it |
| E5 | Create an application | From job detail, then appears in tracker with snapshot fields |
| E6 | Move through all four stages | Pointer drag and keyboard drag (`Space`, arrows, `Space`); history has 4 entries; analytics funnel changes |
| E7 | Create and edit a resume | New version created, preview updates, previous version still restorable |
| E8 | Export PDF | `page.pdf`-free path: print media emulation, assert preview has A4 width and page boundaries; PDF download event fires in headed mode |
| E9 | Complete an assessment | Runner returns pass, score shown, verified badge appears, self-reported row replaced |
| E10 | Export and restore backup | Download, clear data, import, dashboard shows the same counts |
| E11 | Refresh offline | `setOffline(true)`, reload, dashboard, tracker and resume still render, stale badge visible |
| E12 | Accessibility sweep | axe on all 12 screens, zero serious/critical; tab order reaches primary action on each screen |

Failures capture a trace, screenshot and console log artefact. Tests run against `pnpm build &&
pnpm preview`, not the dev server, so CSP and the service worker are real.

## 7. Accessibility testing

- `vitest-axe` in component tests; `@axe-core/playwright` in E2E.
- A token contrast test computes WCAG ratios for every token pair used for text.
- Manual keyboard pass per screen (recorded in the release checklist): focus visible, no traps, drag
  alternatives, `Esc` behaviour, live regions announce save/error.
- Reduced motion: `prefers-reduced-motion` disables drag animations and chart transitions.

## 8. Browser storage failure testing

- Playwright: `page.evaluate` patches `IDBObjectStore.prototype.put` to throw once → the UI shows an
  error and the card reverts.
- Storage full simulation: patch `navigator.storage.estimate` to report 98 % and assert the banner,
  then simulate a quota abort on job upsert and assert cache eviction ran and user records remain.
- Private mode / blocked storage: `context.grantPermissions` cannot help; a test forces `indexedDB`
  to be undefined and asserts the "storage unavailable" screen with an explanation and no crash.

## 9. Security tests

- 12 XSS payload fixtures for job descriptions and imported resumes: no `<script>`, no `onerror`,
  no `javascript:` href survives sanitization, and no code executes in the render test.
- Import payloads: `__proto__` pollution attempt, 30 MB file, invalid JSON, future schema version.
- Runner isolation: candidate code tries `fetch`, `indexedDB`, `parent.document`, `localStorage`,
  `importScripts` — each attempt is blocked or throws, and the run still returns a result within the
  timeout.
- CSP smoke test: a page-injected inline script is blocked (assert via console message in Playwright).

## 10. CI pipeline

```
job typecheck   pnpm -r exec tsc --noEmit
job lint        eslint . --max-warnings 0   + banned-phrase grep + dependency-audit
job unit        vitest run --coverage  (uploads coverage, enforces thresholds)
job integration vitest run -c vitest.integration.ts
job build       pnpm build  + bundle-size budget check
job e2e         playwright test (chromium on PR, all browsers on main/nightly)
```

PR gates: typecheck, lint, unit, integration, build, Chromium E2E. Nightly adds Firefox, WebKit, axe
sweep, live contract test (non-blocking, report only).

## 11. Definition of done for a feature

1. Use case has unit tests for success and each error path.
2. Repository change has an integration test.
3. The screen has an RTL test for empty, loading, error and success.
4. Keyboard path demonstrated; axe clean.
5. No new dependency without a note.
6. Docs updated (`docs/` and the relevant contract table).

## 12. What is deliberately not tested

- Pixel-exact rendering across browsers (browsers differ; the design reference is the token set).
- Provider content correctness (IntHub does not verify that a posting is real).
- Performance of the provider's servers.
- Assessment fairness or difficulty calibration beyond internal review.
