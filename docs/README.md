# IntHub

Local-first career intelligence for internships and early-career roles.

IntHub helps a candidate discover roles, see why a role matches, verify skills, build resumes,
track applications, and keep every record in their own browser. No account is needed.

**Status: M1 complete, awaiting review before M2.** The workspace, design tokens, app shell and all
routes are built. Screens show their final layout with skeleton placeholders; data arrives in M2–M6.
The visual check is signed: 13 routes at 4 widths in `docs/screens/m1/`, sheet in
`docs/VISUAL_REFERENCE.md#4`. See `docs/M1_IMPLEMENTATION.md`.

## Run it

```bash
corepack enable pnpm        # or prefix each command with: npx pnpm@10.20.0
pnpm install
pnpm dev                    # http://127.0.0.1:5173
pnpm check:all              # typecheck, lint, test, build, bundle budget
pnpm --filter @inthub/web capture   # rebuild first: 52 Playwright captures into docs/screens/m1/
```

Ports: dev 5173, preview 4173. The dev server binds to 127.0.0.1 only.

## Documents

| Document | Contents |
| --- | --- |
| `docs/PRD.md` | Product requirements, scope, screen requirements, non-functional requirements |
| `docs/ARCHITECTURE.md` | Layers, module ownership, data flow, diagram, architecture decisions |
| `docs/DOMAIN_MODEL.md` | Entities, value objects, invariants, state machines |
| `docs/DATABASE_SCHEMA.md` | Dexie/IndexedDB stores, indexes, migrations, transactions, quota, backup |
| `docs/MATCHING_ENGINE.md` | Deterministic scoring specification, weights, worked example, boundary cases |
| `docs/ROUTES_AND_COMPONENTS.md` | Route map and component inventory for all 12 screens |
| `docs/API_CONTRACTS.md` | Provider contract, Remotive/Arbeitnow adapters, normalization, dedup, errors |
| `docs/SECURITY.md` | Threat model, CSP, import safety, cryptographic boundaries, claim policy |
| `docs/TESTING.md` | Test strategy, test matrix, fixtures policy, quality gates |
| `docs/ROADMAP.md` | Milestones M1–M8, acceptance criteria, dependencies, risks |
| `docs/SPEC_CONFLICTS.md` | Where the source design conflicts with security, browsers or feasibility, and the resolution |
| `docs/VISUAL_REFERENCE.md` | Per-screen visual notes from the supplied screenshots, and the M1 visual check |
| `docs/M1_IMPLEMENTATION.md` | M1 report: what was built, checks, defects fixed, gaps |

## Repository layout

```
inthub/
├── apps/web/            Vite + React + TypeScript application
├── packages/            shared types, matching engine, normalization, validation (from M2/M3)
├── services/job-proxy/  optional serverless proxy (not built; disabled by default)
├── docs/                specification set and milestone reports
├── .github/workflows/   CI
├── pnpm-workspace.yaml
└── package.json
```

## Source material

- `InternMatch — UI Design System & Page Architecture` (candidate product and visual reference).
- `InternMatch Recruiter Portal` (recruiter product; out of scope for IntHub, see `SPEC_CONFLICTS.md#c4`).
- `Product Architecture.md` (target folder structure).
- 15 screenshots, supplied 2026-12-10. Candidate screens covered: 01, 02, 03, 05, 06, 07, 08, 09, 11
  and 12. Screen 10 exists only as a fragment inside the skills screen; screen 04 has no image. Four
  further images show the recruiter portal, a separate product surface that is out of scope.
  `docs/VISUAL_REFERENCE.md` records what each image shows, measured from a resized WebP copy, so exact
  pixels and hex values are taken from the token table, not from the image.

Legacy material (`Inthub/Inthub-main.zip`) is **not** migrated, read or reused.
Branding is IntHub everywhere; "InternMatch" appears only when quoting the source documents.
