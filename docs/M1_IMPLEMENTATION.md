# IntHub — M1 Implementation Report

Date: 2026-12-10 · Scope: workspace, design tokens, app shell, all routes, CI.
Status: **complete, awaiting review before M2.**

## 1. Summary

The monorepo builds and runs. Every screen has a route and a layout shell that follows the supplied
screenshots and the token set. No screen shows fabricated data: each one renders its final structure
with skeleton placeholders and a short note that names the milestone which will fill it.

## 2. Implemented

### Workspace

```
package.json              root scripts: dev, build, typecheck, lint, test, size, check:all
pnpm-workspace.yaml       apps/*, packages/*, onlyBuiltDependencies: esbuild
tsconfig.base.json        strict, noUncheckedIndexedAccess, noUnusedLocals/Parameters
vercel.json               build settings + CSP and security headers
.github/workflows/ci.yml  typecheck, lint (+ banned phrases, audit), test, build + size
apps/web/                 Vite 5, React 18, TS 5.7, Tailwind 3.4, Vitest 2
```

### Design tokens

`src/styles/tokens.css` holds every colour, radius and shadow. Tailwind maps them in
`tailwind.config.ts`. No component contains a raw hex value.

Measured contrast changed one token decision (see `SPEC_CONFLICTS.md#c47`):

| Token | Value | Measured | Use |
| --- | --- | --- | --- |
| `--primary` | `#F25A45` | 3.32:1 on white | underlines, icons, rings, slider range |
| `--primary-strong` | `#D0432C` | 4.65:1 with white | filled buttons, primary links |
| `--primary-hover` | `#B83722` | 5.86:1 with white | pressed state |
| `--primary-subtle` | `#FFF1F0` | — | washes, selected rows |

The reference coral `#FF6B5B` measures 2.80:1 with white text, not the 3.42:1 stated in the design
document. It remains only as a wash. `tests/unit/tokens.test.ts` fails the build on any regression.

### Application shell

- `TopNav`: five primary tabs with icon and label, 2 px coral underline on the active tab, avatar menu
  with Profile, Verified skills, Assessments and Settings. Horizontal scroll under 640 px.
- `ContextBar`, `PageHeader`, `SubTabs`, `OfflineBanner` (uses `navigator.onLine`), skip link,
  `AppShell`, `AuthLayout` (centred card), `FocusLayout` (assessment, no main nav).
- Route error boundary with reload and dashboard actions.

### Screens

All twelve screens plus onboarding steps and a not-found route are mounted:

`/`, `/welcome/:step`, `/dashboard`, `/jobs`, `/jobs/:jobId`, `/tracker`, `/tracker/:applicationId`,
`/resume`, `/resume/:resumeId`, `/analytics`, `/profile`, `/skills`, `/assessments`,
`/assessments/:assessmentId/run`, `/settings` (redirect), `/settings/account`, `/settings/alerts`,
`/settings/privacy`, `*`.

### Components

`Button` (5 variants), `Card` (+ header/title/description/content/footer), `Badge` (6 tones),
`Input`, `Skeleton`, `Switch`, `Slider`, `Dialog`, plus `MatchBadge`, `VerifiedBadge`, `SkillChip`,
`KPICard`, `EmptyState`, `ErrorState`, `ToastProvider`, `ConfirmDialog` (typed confirmation),
`MilestoneNote`.

### Core

`AppError` with a closed code union, `Result`, local ring-buffer logger with an allowlist of fields,
dependency container (`clock`, `ids`, `logger`), `useOnlineStatus`, TanStack Query provider.

### Security

- CSP sent by a Vite plugin: relaxed in dev for HMR, strict in preview and production.
- Same policy in `vercel.json`, plus `Referrer-Policy: no-referrer`, `nosniff`, COOP,
  `Permissions-Policy`, immutable asset caching and `no-store` for `index.html`.
- CI greps the source for banned claims; the run is clean.

## 3. Checks run

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `pnpm typecheck` | pass, 0 errors |
| ESLint | `pnpm lint` (`--max-warnings 0`) | pass |
| Unit tests | `pnpm test` | 3 files, 25 tests pass |
| Production build | `pnpm build` | pass |
| Bundle budget | `pnpm size` | 121.8 kB JS gzip, 5.5 kB CSS gzip |
| Build output guard | inside `pnpm size` | `dist/index.html` must use a hashed `/assets/*.js` entry; fails otherwise |
| Dev server | `pnpm dev` | serves `/` and `/dashboard` with HTTP 200 and the CSP header |
| Runtime probe | browser console | no errors; only React Router's v7 future-flag notice |
| Layout probe | computed styles at 1280 px | 4 KPI columns, 4 tabs fit, skeleton `rgb(232,237,243)`, Inter loaded |
| Visual capture | `pnpm capture` (Playwright 1.65.2, Chromium) | 52 images, 13 routes × 4 widths, 0 horizontal overflow |
| Banned phrases | CI grep | none found |

The build-output guard exists because a `vite preview` build that keeps `/src/main.tsx` in
`index.html` serves a blank page. That exact failure appears in the other local project.

## 4. Defects found and fixed during review

1. **Skeleton blocks were invisible.** `bg-line/70` does not compile, because Tailwind v3 cannot apply
   an opacity modifier to a bare CSS variable. Added `--skeleton` and `--overlay` tokens; the dialog
   overlay and the nav tint had the same problem and now use solid tokens.
2. **`pnpm ci` is a reserved pnpm command.** Root script renamed to `check:all`.
3. **Router future flags.** `v7_startTransition` is not accepted by `createBrowserRouter` in v6;
   removed so the type check passes. The console notice is harmless.
4. **Unused import** in the profile page broke `noUnusedLocals`; removed.
5. **Tab bar overflowed at 360 px.** The scrollable row plus a negative margin pushed the page to
   382 px wide. Tabs are icon-only below 640 px, with `aria-label` and `title` keeping the names.
6. **Profile header pushed the page 29 px wide at 360 px.** Fixed-width skeletons sat beside the
   avatar; the header now stacks and the bars cap at the card width.
7. **`Card` forced grid tracks wider than the page.** `min-width: auto` on grid children did it; the
   component sets `min-w-0` and the inner flex rows do the same.
8. **Job detail header rendered an empty band.** A `flex-1` block inside a shrink-to-fit row
   collapsed to zero width; the row now grows.
9. **Sub-tabs wrapped a single pill beside long headings at 768 px.** The header stacks above the tabs
   below 1024 px.

## 5. Known gaps

1. **Visual check sheet is closed.** Playwright 1.65.2 captures all 13 routes at 1440, 1024, 768 and
   360 px into `docs/screens/m1/`; `report.json` records 0 horizontal overflow, and the 12-row sheet in
   `VISUAL_REFERENCE.md#4` is signed with the differences and decisions. Five layout defects found in
   the images were fixed. The build no longer depends on the preview panel's width.
2. **Screens are shells.** All controls that would need data are skeletons, not disabled fake buttons.
   The only actions are real navigation links.
3. **`packages/*` are not created yet.** The workspace pattern is in place; the first package
   (`matching-engine`) arrives in M3, `validation` in M2.
4. **No service worker.** Offline shell behaviour (banner only today) is M7 per the roadmap.
5. **pnpm is not installed globally.** Use `corepack enable pnpm` or `npx pnpm@10.20.0 <script>`.

## 6. Acceptance criteria status

| M1 criterion | Status |
| --- | --- |
| typecheck, lint, test, build pass on a clean clone | pass locally; CI file ready |
| All routes render with skeletons and no console errors | pass (25 tests, console clean) |
| No dead links; real actions only | pass |
| Keyboard focus visible; skip link works | pass by implementation and DOM review; not yet tested with axe |
| Initial JS ≤ 350 kB gzip | 121.8 kB |
| Tokens reviewed; contrast measured | pass, one documented token change (C47) |
| Visual check with recorded differences and sign-off | pass: 52 captures, 0 overflow, sheet signed (`VISUAL_REFERENCE.md#4`) |

## 7. Next milestone dependencies (M2)

- Dexie schema v1, repositories, Zod schemas, migrations, export/import.
- Replace `MilestoneNote` on dashboard, settings and privacy with real states.
- Add `packages/validation` for the shared schemas.
- Wire `navigator.storage.estimate()` and the persistence request.
- Keep `docs/screens/m1/` as the visual baseline; re-run `pnpm capture` after any shell or token change.
