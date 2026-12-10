# IntHub — Routes & Component Inventory (M0)

Version 1.0 · Screen numbers follow the task brief (12 screens). Source-document numbering differs;
the mapping is in §1.

## 1. Route map

| # | Screen | Route | Layout | Guard |
| --- | --- | --- | --- | --- |
| 01 | Login & welcome | `/` | `AuthLayout` (dual panel, no shell) | redirects to `/dashboard` when `onboardingComplete` |
| 01 | Onboarding steps | `/welcome/:step` (`1..4`) | `AuthLayout` | step must be ≤ current + 1 |
| 02 | Dashboard | `/dashboard` | `AppShell` | none (creates a local draft if missing) |
| 03 | Job board | `/jobs`, `/jobs/:jobId` | `AppShell` full-height split | `:jobId` must exist, else inline "not found" panel |
| 04 | Application tracker | `/tracker`, `/tracker/:applicationId` | `AppShell` full-height board | drawer route optional |
| 05 | Resume builder | `/resume`, `/resume/:resumeId` | `AppShell` full-height dual pane | creates a resume if none exists |
| 06 | Analytics | `/analytics` | `AppShell` | none (empty states) |
| 07 | Profile | `/profile` | `AppShell` | none |
| 08 | Verified skills | `/skills` | `AppShell` | none |
| 09 | Assessment directory | `/assessments` | `AppShell` | none |
| 10 | Live assessment | `/assessments/:assessmentId/run` | `FocusLayout` (no nav, exit guard) | active attempt required, else redirect to 09 |
| 11 | Account & preferences | `/settings/account` | `AppShell` + settings nav | none |
| 12 | Alerts & privacy | `/settings/alerts`, `/settings/privacy` | `AppShell` + settings nav | none |
| — | Not found | `*` | `AppShell` | — |
| — | Route error | any | `RouteErrorBoundary` | offers reload + export |

Path conventions: lowercase, kebab-case, nouns for collections, ids in the path for a selected
record. Filter state lives in search params (`q`, `mode`, `type`, `role`, `loc`, `min`, `sort`) so a
filtered feed is shareable and survives refresh. No state that belongs in IndexedDB lives in the URL.

Navigation model (taken from the supplied screenshots, see `VISUAL_REFERENCE.md#1`):

- Desktop ≥ 1024 px: horizontal top tab bar, ≈56 px tall, five primary destinations with icon + label
  (Dashboard, Job Board, Tracker, Resume Builder, Analytics). The active tab has dark text and a 2 px
  coral underline. On the right: an avatar menu (Profile, Verified skills, Assessments, Settings) and
  one screen-specific primary action.
- The other seven screens are reached from the five tabs, the avatar menu or in-page links. They are
  not tabs, so the bar stays readable.
- Tablet/mobile: the same tabs in a horizontally scrollable bar; the avatar menu collapses to an icon;
  the context bar wraps to two lines; settings screens use a horizontal sub-nav instead of the side card.
- Keyboard: `g d` dashboard, `g j` jobs, `g t` tracker, `g s` skills, `/` focus search, `?` shortcut
  sheet, `Esc` closes overlays. Shortcuts are listed in the sheet; none override browser defaults.

## 2. Shared component inventory

Primitives come from shadcn/ui (Radix). Local components add product semantics. Every component below
has a story (Storybook-style fixture page in `components/__preview__`), a keyboard path and an axe test.

### 2.1 Layout

| Component | Notes |
| --- | --- |
| `AppShell` | top tab bar + context bar + `<main>`; skips to content link; renders `OfflineBanner` and `StorageBanner` |
| `AuthLayout` | two-panel 55/45 grid, collapses to one column < 900 px |
| `FocusLayout` | minimal header for assessments; exit confirmation |
| `SettingsNav` | section list with `aria-current` |
| `PageHeader` | title, description, actions slot |
| `SectionCard` | white card, 1 px border, radius 12, optional header action |
| `OfflineBanner` | `role="status"`, sticky, says what still works |
| `StaleDataBadge` | shows `fetchedAt` age; amber; never blocks |
| `StorageBanner` | appears at 75 % / 90 % usage |

### 2.2 Data display

| Component | Notes |
| --- | --- |
| `KPICard` | value, label, delta or note, optional link; empty value renders `—` |
| `MatchBadge` | score 0–100, tier colour, `aria-label="Match 88 out of 100"`, tooltip "how this is scored" |
| `MatchBreakdown` | five rows with bar, weight, contribution, reason; absent components show "no data" |
| `VerifiedBadge` | green pill, says "Verified on this device" |
| `SelfReportedBadge` | neutral outline pill |
| `MissingSkillBadge` | muted or amber when a gap blocks a required skill |
| `SkillChip` | name + level + evidence icon (stated / inferred / user) |
| `JobListItem` | title, company, location, mode, salary text, match, save/hide actions |
| `JobDetailPanel` | description, company block, salary block, skill matrices, breakdown, action strip |
| `SourceAttribution` | provider name + outbound link + `sourceUrl` |
| `SalaryText` | renders `text`; range only when parsed; "Not stated" otherwise |
| `CompanyAvatar` | monogram by default; image only when `showCompanyLogos` is on, with `referrerPolicy="no-referrer"` |
| `RelativeTime` | "2 h ago" with absolute time in `title` and a `<time datetime>` element |
| `DataTable` | sortable, keyboard-navigable, `caption`, empty row slot |
| `ProgressRing` / `ProgressBar` | completeness, match gauge; numeric label always adjacent |
| `EmptyState` | icon, title, one-sentence cause, one primary action |
| `ErrorState` | message, retry, "export my data" secondary |
| `Skeleton` | list, card, and chart variants; no layout shift |

### 2.3 Inputs

| Component | Notes |
| --- | --- |
| `SearchInput` | debounced 200 ms, clear button, `/` shortcut, `aria-describedby` hint |
| `FilterBar` | role/mode/type chips, location text, reset; active filter count |
| `MatchSlider` | 0–100 step 5, Radix Slider, keyboard arrows, live value text |
| `StageSelect` | per-card fallback for drag and drop |
| `TagInput` | skills, locations; validates against lexicon, allows free text |
| `BulletEditor` | single bullet, autosize, save/cancel, "inserted from recommendation" marker |
| `RichTextEditor` | Tiptap for the summary field only; no paste of remote HTML (sanitized on paste) |
| `CodeEditor` | Monaco, lazy-loaded, fixed theme, no external fonts, no CDN workers |
| `ConfirmDialog` | typed confirmation for destructive actions; states the exact record counts |
| `ToastRegion` | `aria-live="polite"`, max 3, never the only feedback for a destructive result |

### 2.4 Charts (Recharts)

| Component | Data source |
| --- | --- |
| `FunnelChart` | counts per stage from applications |
| `SkillDemandChart` | top required skills across jobs in the current filter |
| `WeeklyActivityChart` | applications created/applied per ISO week |
| `MatchTierChart` | tier buckets over cached matches |
| `ChartCard` | title, definition tooltip, empty state, `role="img"` + data table fallback |

Charts are responsive containers with a fixed aspect ratio and a text alternative. Colour comes from
tokens only; series are distinguished by more than colour (labels, patterns, direct values).

### 2.5 Components observed in the reference screenshots

These come from the supplied captures and join the inventory above (`VISUAL_REFERENCE.md#3`): `TopNav`,
`ContextBar`, `SubTabs`, `DeltaPill`, `TierPill`, `SegmentedMatchBar`, `MatchRing`,
`SkillDistributionBar`, `StatTileInline`, `SettingsSideNav`, `ToggleRow`, `TableRowActions`,
`ImpactCounters`, `AvatarStack`. Each uses existing tokens; none adds a colour.

## 3. Screen composition

Per-screen observations from the captures are in `VISUAL_REFERENCE.md#2`. The subsections below list
structure; the visual notes list what the reference shows, what IntHub keeps and what it changes.

### 01 — Login & Welcome

`AuthLayout` → `BrandPanel` (wordmark, three truthful privacy statements, `MatchPreviewTile`,
`OfflineNote`) + `AccessPanel` (`ContinueOfflineButton`, conditional `RemoteAuthBlock`, `StorageNote`,
`DocsLinks`).
States: default, sync-configured, offline-first-visit (no SW yet → shell from network), error.
`MatchPreviewTile` scores a bundled sample job against a bundled sample profile with the real engine,
labelled "Sample profile · sample job".

### 02 — Dashboard

`PageHeader` (greeting, `LocalModeChip`, `SearchInput`) → `KPIGrid` (4 × `KPICard`) →
`DashboardSplit` (70/30): `MatchFeed` (`JobListItem` × 8, `QuickSaveButton`, `HideButton`,
`FeedEmptyState`) and right column `UpcomingInterviews` (`InterviewCard` × n, `EmptyState`),
`ActionList` (`ActionItem` × n). `StaleDataBadge` in the feed header when data is old.

### 03 — Job board

`JobBoardToolbar` (`SearchInput`, `FilterBar`, `MatchSlider`, `RefreshButton` + budget tooltip) →
`SplitPane`: `JobFeed` (virtualised list, `JobListItem`, `EndOfList`), `JobDetailPanel`
(`MatchBreakdown`, `SkillMatrix`, `ActionStrip`: Save / Tailor resume / Open on source). Mobile:
detail replaces the feed, with a Back control. States: loading skeleton, empty, offline-cached, error,
provider-limited, job-not-found.

### 04 — Tracker

`BoardHeader` (`StageCounters`, `BoardFilters`, `NewApplicationButton`) → `KanbanBoard` →
`KanbanColumn` (`ColumnHeader` with count and menu) → `ApplicationCard` (company, role, `MatchBadge`,
`ResumeVersionTag`, salary/location, `InterviewChip`, note count, `StageSelect`).
`ApplicationDrawer`: notes (`NoteList`, `NoteComposer`), interview date picker, `StageHistoryList`,
linked resume. dnd-kit: pointer sensor with 6 px activation, keyboard sensor with arrow keys and
`Space` to pick up, announcements via `DndContext.accessibility`. Drop targets highlight with the coral
border token. Failed write → card animates back + `ToastRegion` error + "Retry".

### 05 — Resume builder

`ResumeToolbar` (title, version selector, page size, font scale, Export PDF) →
`ResumeSplit`: `ResumePreview` (`ResumePage` × n with page boundary rules, `PageBreakIndicator`) and
`OptimizerPanel` (`TargetJobSelect`, `MatchGauge`, `PresentSkills`, `MissingKeywords`,
`RecommendationList` with `InsertBulletButton`), `ResumeEditor` tabs (`HeaderForm`, `SummaryEditor`,
`SectionList` with `ItemEditor` and `BulletEditor`, `SkillsEditor`).
Rules rendered on screen: "Suggestions are prompts. Nothing is added until you add it."

### 06 — Analytics

`RangeSelector` (30d / 90d / 12m / all) → `MetricStrip` (4 × `KPICard` with definition tooltips) →
`ChartGrid` 2×2 (`FunnelChart`, `SkillDemandChart`, `WeeklyActivityChart`, `MatchTierChart`).
Every card has an empty state that names the missing records ("No applications yet — save a job to
start the funnel").

### 07 — Profile

`ProfileHeader` (`AvatarPicker`, name, headline, `OpenToWorkToggle`, `SocialLinkList`,
`CompletenessRing`) → two columns: `ProfileDetails` (`TargetRoleEditor`, `PreferencesForm`,
`SalaryExpectationForm`, `EducationSection`, `ExperienceSection`) and `ReadinessPanel`
(`SkillReadiness`, `VerificationSummary`, `RecentActivity`, `ProfileStrengthHints`).

### 08 — Verified skills

`SkillToolbar` (`SearchInput`, `CategoryFilter`, `AddSkillButton`) →
`VerifiedSkillList` (`VerifiedSkillRow`: name, score, level, verified date, expiry, attempt link,
`ReverifyButton`) and `SelfReportedSkillList` (with `VerifySkillButton` when an assessment exists).
`SkillLegend` explains self-reported vs verified and the local-trust limit.

### 09 — Assessment directory

`AssessmentSearch` + `CategoryChips` → `RecommendedGrid` (`AssessmentCard`: title, difficulty,
minutes, pass score, what it verifies, `StartButton`, cooldown state) → `AttemptHistoryTable`
(`DataTable` with score, result, date, duration, retake availability).

### 10 — Live assessment

`AssessmentHeader` (title, `Timer`, `RunTestsButton`, `SubmitButton`) →
`AssessmentSplit`: `PromptPanel` (description, constraints, examples, `TestList` names only) and
`EditorPanel` (`CodeEditor`, `TestResultsPanel` with pass/fail rows and durations, `LastRunSummary`).
`SubmitDialog` shows score, pass threshold, what verification will record. `ExitGuard` warns about an
unfinished attempt. On timeout: auto-submit with the last run result and a clear message.

### 11 — Account & preferences

`SettingsSection` × 4: `ProfileSettings`, `MatchingPreferences` (`MatchSlider`, explanation link),
`DisplayPreferences` (density, font scale, company logos), `DataManagement` (`ExportButton`,
`ImportDropzone` with validation report, `ClearDataDialog`). Auto-archive toggle with an explicit note
that archived records are kept, not deleted.

### 12 — Alerts & privacy

**Alerts:** `AlertList` (`AlertRow`: name, criteria summary, frequency, `active` switch, edit, delete),
`AlertEditor` (`MatchSlider`, `VerifiedOnlySwitch`, `MaxMissingSkillsInput`, role/mode/location
pickers, frequency select, preview of matching count), `NotificationCenter` (list, mark read, empty
state), permission state for the Notification API.
**Privacy:** `StorageMeter` (used / quota from `navigator.storage.estimate()`, persisted flag),
`StoreBreakdownTable` (store, count, size, action), `CacheActions`, `NetworkSettings`
(`localOnlyMode`, `networkMode`, `proxyUrl`), `PrivacyFacts` (measured, no marketing claims),
`ResetDialog` (two confirmations: type `DELETE` + second dialog listing exactly what is erased).

## 4. Design tokens

Tokens live in `src/styles/tokens.css` as CSS custom properties, consumed by Tailwind `theme.extend`.
No raw hex value appears in a component.

| Token | Value | Use |
| --- | --- | --- |
| `--canvas` | `#F8FAFC` | app background |
| `--card` | `#FFFFFF` | cards, panels |
| `--border` | `#E2E8F0` | 1 px borders, dividers |
| `--primary` | `#F25A45` | underlines, icons, rings, slider range (3.32:1 on white) |
| `--primary-strong` | `#D0432C` | filled buttons with white text (4.65:1) |
| `--primary-hover` | `#B83722` | pressed state of a filled button (5.86:1 with white) |
| `--primary-subtle` | `#FFF1F0` | selected row wash |
| `--text-primary` | `#0F172A` | headings, values |
| `--text-secondary` | `#475569` | body, meta |
| `--text-muted` | `#94A3B8` | placeholders, disabled |
| `--match-bg` / `--match-fg` | `#E0F2FE` / `#0369A1` | match badges |
| `--verified-bg` / `--verified-fg` | `#DCFCE7` / `#15803D` | verified badges |
| `--warning-bg` / `--warning-fg` | `#FEF3C7` / `#B45309` | interview chips, warnings |
| `--danger-fg` | `#B91C1C` | destructive text and outline |
| radius `sm/md/lg` | 4 / 8 / 12 px | badges+inputs / buttons / cards+overlays |
| shadow `hover` | `0 1px 3px rgba(0,0,0,0.05)` | row and card hover |
| shadow `elevated` | `0 10px 15px -3px rgba(0,0,0,0.08)` | drawers, popovers, drag ghost |
| spacing | 4 px base, 8/12/16/24/32 steps | layout |
| container | 1440 px max, 32 px gutters | page frame |

Typography: Inter self-hosted (variable, latin subset, `font-display: swap`). Scale ×1.125 from 12 px:
12 / 13.5 / 15.2 / 17.1 / 19.2 / 21.6 / 24.3 / 32. Body 13.5 px with 1.35 line-height for data-dense
areas, 14.5 px with 1.5 for prose. Weights: 400 body, 500 labels, 600 headings, 700 metric values.
Tabular numbers (`font-variant-numeric: tabular-nums`) for scores, counts and timers.

### Contrast, measured in M1

The source document stated 3.42:1 for `#FF6B5B`. Measuring with the WCAG relative-luminance
formula gives **2.80:1**, so the token was adjusted instead of the claim. Results from
`tests/unit/tokens.test.ts`, which fails the build on any regression:

| Pair | Measured | Rule | Decision |
| --- | --- | --- | --- |
| `--primary` `#F25A45` on white | 3.32:1 | ≥3:1 non-text | Underlines, icons, rings, slider range |
| white on `--primary-strong` `#D0432C` | 4.65:1 | ≥4.5:1 text | Filled buttons and primary links |
| white on `--primary-hover` `#B83722` | 5.86:1 | ≥4.5:1 text | Pressed state |
| `--text-secondary` on white | 7.21:1 | ≥4.5:1 text | All body copy |
| `--text-muted` `#94A3B8` on `#F8FAFC` | 2.89:1 | decorative | Placeholders and disabled labels only, never information the user must read |

Bright `#FF6B5B` is kept only in `--primary-subtle` washes and as documentation of the reference.
No component uses it for text, an icon or a border.
