# IntHub — Implementation Roadmap (M0)

Version 1.0 · Each milestone ends with a written completion report. A milestone is complete only when
its acceptance criteria are demonstrated and its tests pass.

## M0 — Product & Architecture Specification (this milestone)

**Deliverables:** `PRD.md`, `ARCHITECTURE.md`, `DOMAIN_MODEL.md`, `DATABASE_SCHEMA.md`,
`MATCHING_ENGINE.md`, `ROUTES_AND_COMPONENTS.md`, `API_CONTRACTS.md`, `SECURITY.md`, `TESTING.md`,
`ROADMAP.md`, `SPEC_CONFLICTS.md`.

**Exit criteria**

- [x] Every required M0 deliverable exists (requirements, diagram, domain model, data schema, route
      map, component inventory, provider contracts, threat model, test strategy, roadmap).
- [x] Source-document conflicts identified with a resolution each.
- [x] Provider endpoints, response shapes, CORS and terms verified against the live services.
- [ ] Reviewed and approved by the product owner. **No code starts until this is checked.**

## M1 — Project Foundation

**Deliverables**

- pnpm workspace, `apps/web` (Vite 5, React 18, TS 5 strict), `packages/*` skeletons.
- Tailwind with the token layer, self-hosted Inter subset, base CSS.
- shadcn/ui initialised; Radix primitives installed; Lucide.
- Router with `AppShell`, `AuthLayout`, `FocusLayout`, all 14 routes mounted with real page shells.
- Shared components: `PageHeader`, `SectionCard`, `KPICard`, `MatchBadge`, `VerifiedBadge`,
  `EmptyState`, `ErrorState`, `Skeleton`, `OfflineBanner`, `ToastRegion`, `ConfirmDialog`.
- `core/logging`, `AppError`, `Result`, dependency-injection container.
- CI: typecheck, lint, unit, build, size budget.
- CSP headers (dev + build), `vercel.json`.
- Visual review sheet started from the 8 supplied screenshots (`docs/VISUAL_REFERENCE.md`), with the
  capture script and the comparison table for all 12 screens.

**Acceptance criteria**

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` pass on a clean clone.
- All routes render with skeletons and no console errors; no dead links.
- Keyboard focus visible everywhere; skip link works.
- Bundle: initial JS ≤ 350 kB gzip.
- Design tokens reviewed against the specification values.
- **Visual check passed**: every screen is captured at 1440 × 900, 1024 × 768, 768 × 1024 and
  360 × 800, compared side by side with its reference image, and each difference is recorded in
  `VISUAL_REFERENCE.md#4` with a decision. The sheet is signed. Screen 04 and the standalone live
  assessment have no reference image: they are reviewed against the measured global rules in
  `VISUAL_REFERENCE.md#1` and marked "token-only review" in the sheet.

**Dependencies:** M0 approved. **Risks:** token contrast pairs; font subsetting; CSP vs Vite dev.

## M2 — Local Data Infrastructure

**Deliverables**

- Dexie schema v1, repositories, mappers, transaction helpers, `BroadcastChannel`.
- Zod schemas for every store and for the backup format.
- `metadata`, `settings`, quota monitor, persistence request, eviction policy.
- Export/import with validation report and conflict strategies.
- Migration harness (`migrations/v1.ts`) and the integration test suite for it.
- Storage-unavailable and quota-abort screens.

**Acceptance criteria**

- All repository integration tests pass against fake-indexeddb.
- Export → wipe → import reproduces all stores (test E10 backend part).
- A forced mid-transaction throw leaves no partial writes.
- Migration test upgrades a v1 fixture and keeps every record.
- Quota simulation evicts only job cache and never user records.

**Dependencies:** M1. **Risks:** fake-indexeddb gaps (transactions, compound indexes); structured-clone
limits for `CryptoKey`.

## M3 — Core Product (discovery, matching, dashboard, board)

**Deliverables**

- Welcome + onboarding (offline path, sample preview tile).
- Matching engine package with config, `profileHash`, full unit suite.
- Skill lexicon + normalizer + sanitizer + fingerprints.
- Remotive and Arbeitnow adapters, registry, HTTP client, fetch budgets, error taxonomy.
- Job board, dashboard, job detail, save/hide, feed selectors, stale/offline states.
- Workers: `normalize.worker`, `matching.worker` with main-thread fallback.

**Acceptance criteria**

- Matching: 18 boundary tests and the two worked vectors pass exactly (88 and 85).
- Provider fixtures normalize with attribution; no invented salary for Arbeitnow.
- A live fetch populates the board in a real browser, with rate-limit guard respected (one manual run).
- Dashboard KPIs match a hand-computed fixture set.
- Job board stays responsive with 5 000 seeded jobs (manual timing note recorded).
- Offline: board and dashboard render from cache with a stale badge.

**Dependencies:** M2. **Risks:** provider schema drift; lexicon false positives; extraction quality.

## M4 — Applications & Career Tools

**Deliverables**

- Kanban tracker with dnd-kit (pointer + keyboard), stage menu, drawer, notes, interviews.
- Application repository transitions with conflict guard, activity log.
- Resume builder: Tiptap, sections, bullet editor, versions, print stylesheet, PDF export.
- Resume optimizer: keyword analysis against a target job, recommendations, one-click insert.
- Analytics package (used here for KPI deltas; full screen in M6).

**Acceptance criteria**

- E5, E6, E7, E8 pass.
- Stage change is atomic; a forced failure reverts the card.
- Resume export produces a printable A4 document with page boundaries and selectable text.
- Optimizer never writes unapproved content; every inserted bullet is marked and editable.
- Stage history is complete and ordered after 20 moves.

**Dependencies:** M3. **Risks:** drag accessibility; print layout differences; Tiptap schema vs
sanitizer.

## M5 — Skills & Assessments

**Deliverables**

- Profile screen, completeness, readiness, activity.
- Verified skills screen, self-reported vs verified, expiry, re-verify.
- Assessment catalog (seeded, versioned), directory, cooldown.
- Assessment runner iframe with its own CSP, Monaco, fixed test registry, timer, submit, scoring.
- Crypto receipts (ECDSA P-256), integrity check on read.
- Six assessments for v1: JavaScript fundamentals, TypeScript types, React hooks, CSS layout,
  SQL basics, REST API design (all with fixed tests).

**Acceptance criteria**

- E9 passes; a failing attempt sets a 24 h cooldown.
- Runner blocks `fetch`, `indexedDB`, `localStorage`, `parent.document` (tests assert this).
- A tampered `verifiedSkills` record is flagged and excluded from matching.
- Assessment content is reviewed for solvability within its time limit (manual, documented).

**Dependencies:** M4 (resume keywords reuse the lexicon). **Risks:** test quality; runner CSP setup on
Vercel and Vite; Monaco size.

## M6 — Intelligence & Settings

**Deliverables**

- Analytics screen with range filter, four charts, definitions, empty states, worker aggregation.
- Alerts: rules, evaluation on open, notifications, permission flow.
- Settings: account, matching, display, auto-archive, data management.
- Privacy: measured storage, per-store breakdown, cache actions, network mode, proxy setting,
  double-confirmation reset.

**Acceptance criteria**

- E11 and the analytics fixture tests pass; every chart value traceable to stored records.
- Alert evaluation is idempotent: running twice creates no duplicate notification.
- Storage numbers come from `navigator.storage.estimate()`; no invented quota figure in the UI.
- Reset requires typed confirmation and leaves nothing behind (verified by test).

**Dependencies:** M5. **Risks:** chart accessibility; alert spam; timezone handling in ranges.

## M7 — Offline & Security Hardening

**Deliverables**

- Service worker (Workbox) with precache manifest, update flow, offline fallback.
- Stale-data indicators everywhere; retry-able failures; recovery from failed writes.
- CSP audit, header tests, banned-phrase CI check, dependency audit, import fuzzing.
- Accessibility remediation pass (axe + manual keyboard + screen reader spot checks).
- Privacy review document with the published limitations.

**Acceptance criteria**

- E1, E11 pass in all three browsers.
- Lighthouse: no CSP/TLS/mixed-content findings; no third-party requests on load.
- axe: zero serious or critical issues on 12 screens.
- Import fuzz run (100 mutated files) produces no crash and no partial write.
- Update flow: new version activates on next navigation, never mid-form.

**Dependencies:** M6. **Risks:** service worker + Vite asset hashing; Safari quota behaviour; CSP for
Monaco.

## M8 — Production Release

**Deliverables**

- Full suites green; coverage thresholds met.
- Production build, deploy to Vercel, custom headers, `vercel.json`.
- Documentation: user guide, data format, privacy statement, limitations, runbook.
- Release checklist, rollback note, monitoring limited to host-level logs (no product telemetry).

**Acceptance criteria**

- All 12 screens verified against the design reference (screenshots in `docs/screens/`).
- Final acceptance criteria in §3 met.
- Deployed URL works offline after first load (manual check, recorded).
- Release checklist signed; known limitations published.

## 2. Dependency graph

```
M0 ─▶ M1 ─▶ M2 ─▶ M3 ─▶ M4 ─▶ M5 ─▶ M6 ─▶ M7 ─▶ M8
                    └── analytics package ──▶ M6
```

M4 and M5 share the skill lexicon, so M4 lands it in `packages/job-normalization` first.
Analytics aggregation is written in M4 (small) and extended in M6 (charts, worker).

## 3. Final acceptance criteria → milestone

| Requirement (brief §16) | Proven by |
| --- | --- |
| Matches the design reference | M8 screenshot review against tokens; no screenshots supplied yet |
| All 12 screens | M8 route checklist |
| Works without an account | E1, E2 |
| Persists locally | M2 integration tests, E4 |
| Offline core workflows | E1, E11 |
| Genuine job listings | M3 live fetch note + fixtures |
| Explainable matches | Matching tests + UI breakdown |
| Persistent pipeline | E5, E6 |
| Resume creation and export | E7, E8 |
| Genuine assessments | E9 + runner isolation tests |
| Analytics from records | M6 fixture tests |
| Validated backup and restore | E10 + backup unit tests |
| Tests pass | CI gates |
| Production build | M8 |
| Documentation | `docs/` |

## 4. Cross-milestone risks

| Risk | Mitigation |
| --- | --- |
| Scope creep beyond 12 screens | Any addition needs a PRD entry and an owner module |
| Provider data quality (sparse skills) | Inferred skills are labelled; thresholds tunable by config version |
| Time spent on polish before function | Milestone order; polish only in M7/M8 |
| Silent over-claiming in copy | Banned-phrase CI check + review checklist |
| Hidden work in "small" features (PDF, print) | Budgeted in M4 acceptance criteria |
