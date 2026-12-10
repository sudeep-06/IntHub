# IntHub — Visual Reference Notes (M0)

Version 1.0 · Source: 15 images supplied 2026-12-10 (11 candidate screens, 4 recruiter-portal screens),
saved in `.cloud-attachments/`. Companion to `ROUTES_AND_COMPONENTS.md` (tokens and components) and
`SPEC_CONFLICTS.md`.

## 0. What the reference covers

| Screen | Reference image | Coverage |
| --- | --- | --- |
| 01 Login & welcome | image 9 (`b3053526…webp`) | Full screen (card) |
| 02 Dashboard | image 1 (`363ff9e6…webp`) | Full screen |
| 03 Job board | image 2 (`b6664515…webp`) | Full screen, one job selected |
| 04 Application tracker | — | **Missing** |
| 05 Resume builder | image 3 (`dc789aa1…webp`) | Full screen |
| 06 Analytics | image 4 (`9c1e7776…webp`) | Full screen, lower charts partly below fold |
| 07 Profile overview | image 7 (`462d5826…webp`) | Full screen |
| 08 Verified skills | image 5 (`76fe3f3d…webp`) | Inventory + inline assessment |
| 09 Assessment directory | image 8 (`5cdc08b3…webp`) | Full screen |
| 10 Live assessment | image 5 (embedded only) | Composite of skills screen; no standalone screen |
| 11 Account & preferences | image 6 (`4f790baf…webp`) | Full screen |
| 12 Alerts & privacy | images 10, 11 (`0c4b82ce…webp`, `bbd56571…webp`) | Both pages: alerts and privacy |
| — Recruiter portal (4 screens) | images 12–15 | Separate product surface, out of scope (C4) |

**Measurement caveat.** The files are WebP copies that the app may have resized. All sizes below are
approximate CSS pixels read from a capture about 1336 px wide. Exact hex values cannot be read from a
compressed copy: colour comes from the token table, and each screen is compared side by side in M1.
In M8 the real screenshots are replaced by captures of the built app, stored in `docs/screens/`.

<a id="1"></a>
## 1. Global visual language (all 8 screens)

| Element | Observation | IntHub token / rule |
| --- | --- | --- |
| Canvas | Warm off-white, slightly warm grey | `--canvas #F8FAFC` |
| App frame | All content inside one rounded window with a thin border; browser chrome above is mockup only, not part of the app | App renders full viewport; no fake browser chrome |
| Top navigation | Horizontal tab bar, 5 items, icon + label, active item has dark text and a 2 px coral underline; inactive grey | `TopNav`; underline `--primary`, 2 px; height ≈ 56 px |
| Right of nav | Avatar (≈28 px) + name, then one coral primary button | `GlobalActions`; the button slot is screen-specific (see C33) |
| Context row | Under the nav: muted breadcrumb chips with `•` separators on the left, search box and outlined Filter on the right | `ContextBar`; 40–44 px tall; chips `--text-secondary` 12 px |
| Page padding | ≈ 24 px sides, 20–24 px top; content max width ≈ 1180 px | 24 px / 32 px at ≥1440 px |
| Card | White, 1 px `#E2E8F0` border, radius 10–12 px, no drop shadow at rest | `SectionCard`; `--radius-lg`; shadow only on hover |
| Section heading | 14–15 px, semibold, with an optional 11–12 px grey sub-line underneath | `SectionCard` header |
| Page title | 18–22 px semibold; never bold-black | scale token, weight 600 |
| Body | 12–13 px, `--text-secondary`; dense rows, line-height ≈ 1.35 | dense body token |
| KPI value | 24–26 px bold, tabular numerals | `KPICard` |
| Badges | 20–22 px tall, 6–8 px radius, tinted background + dark text of the same hue | `MatchBadge`, `VerifiedBadge`, `WarningBadge` |
| Skill chip | 20 px tall, light grey fill, 11 px text, no border | `SkillChip` (neutral variant) |
| Primary button | Coral, white bold 12–13 px text, 28–30 px tall, 6–8 px radius, no gradient | `Button` primary with `--primary-strong` `#D0432C`: white text on the reference coral measured 2.80:1, which fails AA (C47) |
| Secondary button | White, 1 px border, grey text | `Button` outline |
| Ghost icon button | Icon only, 28 px square, grey | `IconButton` |
| Dividers | 1 px `#E2E8F0` inside a card, separating rows; full-bleed inside the card | card row dividers |
| List row | 96–104 px; 36 px rounded company tile, two text lines, chips, then bookmark + action | `JobListItem` |
| Company mark | 36 px rounded square, solid brand colour, white glyph | monogram fallback; remote images only on opt-in (ADR-06) |
| Avatars | Circular, 24–40 px, small stack for interview panels | `Avatar`, `AvatarStack` |
| Toggle | Pill track 34 × 20 px, green when on, coral focus ring | `Switch`, `--verified-fg` track when on, `--focus-ring` outline |
| Slider | 4 px track, coral fill from left to thumb, small tick marks, min/max labels at the ends | `MatchSlider` |
| Tabs | Pill group: active = white with 1 px border and dark text; inactive = grey text on canvas | `SubTabs` |
| Table | Header 11 px uppercase-free grey; rows 44–48 px; right-aligned action links | `DataTable` |
| Icons | Outline, 14–16 px, grey except coral actions and green checks | Lucide, `strokeWidth 1.75` |
| Empty space | Generous between cards (16 px), tight inside rows (4–8 px) | spacing scale 4/8/12/16/24 |
| Auth card | Centred elevated card ≈ 730 × 500 px, radius 14–16, two panels ≈ 48/52; auth left on white, proof right on a warm beige tint | `AuthLayout` (C40) |

### 1.1 Density rule taken from the reference

The reference is **data-dense**: rows carry 4–8 pieces of information in two lines, and secondary text
is 11–12 px. IntHub keeps this density but raises the smallest *informational* text to 12 px and keeps
11 px only for non-essential metadata, to hold WCAG 2.2 AA. This is the one intentional deviation from
the captures, recorded here.

<a id="2"></a>
## 2. Per-screen notes

### Screen 02 — Dashboard (image 1)

**Layout.** Context chips `All Roles • Full-time • High Match (>85%)`; search + Filter on the right.
Greeting block: `Welcome back, Alex! 👋` 20 px bold, then a grey line summarising freshness and count.
KPI row: 4 equal cards, ≈104 px tall, 16 px gaps, each with a label and a small icon on the first line,
a 26 px value, and a third line with either a delta pill (green `+14%`) or plain meta text. Body split
≈ 68/32: left "Top Skill-Matched Listings" card with rows divided by rules; right column stacked cards
"Upcoming Interviews & Deadlines" then "Skill Match Insights".

**Kept.** Four KPIs with delta or meta; greeting with freshness sentence; rank explanation
("Ranked by your skills · Pulling live listings"); row anatomy (tile, title, company · location ·
salary, chips, bookmark, Apply button); right-rail interviews with company tile, time, avatar stack;
deadline rows with `Urgent` pill; skill insight ring with per-skill percentages.

**Adapted.**
- KPI values come from stored records; empty profile shows `—` with a one-line explanation (no `148`).
- The right-rail ring is a real computed match summary, not a fixed 94 %.
- The primary button slot is "Refresh listings" with its budget tooltip (C33).
- Apply action opens the source listing (C22); label per provider.

**States to build.** Empty profile, stale feed, offline feed, provider limit reached, loading skeletons.

### Screen 03 — Job board (image 2)

**Layout.** Same context row (`Internships • Remote • High Match (>85%)`). Two panes ≈ 50/50 inside one
card-like surface: left "Live Job Feed" with a ranked sub-line; right detail with its own header block.
Feed rows: 36 px tile, title + bookmark, `company • 📍 location (mode)`, inline match pill
(`96% Match - Expert`), second line `💲 pay • 🗓 duration`, three skill chips, relative time bottom-right.
Selected row has a light tinted background and a stronger title weight. Detail: 40 px tile, 18 px title,
`company • location`, internship term and pay line; actions top-right: coral `Save & Apply` and an
outlined bookmark square; pill tabs `Role Overview` (active) / `Skill Match Breakdown` / `Team & Culture`;
a card "Skills Match Analysis: Matched vs. Missing Skills" with a segmented progress bar and counts;
`Matched Skills (7/8)` in green check chips; `Missing / Growth Areas (1)` in a coral-tinted chip; then
bulleted `Role & Responsibilities` and `Requirements & Details`.

**Kept.** Split view with a scrollable ranked feed and a pinned detail; tinted selected row; segmented
match bar with counts; green matched chips and coral missing chips; the two content tabs; sticky action
pair; relative timestamps.

**Adapted.**
- Missing skills split into `Not in your profile` and `Not verified`; each links to an assessment when
  one exists (transparency, PRD FR-13).
- `Save & Apply` writes the application, then opens the source URL; if the write fails, the URL does not
  open (one visible result).
- A fifth tab-free region shows the five-part score breakdown inline, because the reference's
  "Skill Match Breakdown" tab content is not visible in the capture.
- Salary shows "Not stated" for Arbeitnow jobs (C35). No invented pay or duration: `3–6 mo` comes from
  the source text only.
- Attribution line under the detail (`Jobs by Remotive` with the source link) — the reference has no
  attribution, the providers require it (C12).

**States.** Loading skeleton, empty result, offline with cache and stale badge, provider error,
job-not-found, hide confirmation.

### Screen 05 — Resume builder (image 3)

**Layout.** Header row: title left; right `Download PDF` (outline, icon), `Share Link` (outline, icon),
`Auto-Update` switch (off). Left pane: A4 page on a slightly darker surface with a soft elevated shadow
and margin guides; name 22 px bold, role/location/contact line 11 px grey separated by `|`; section
headings 12.5 px bold with a thin rule; entries with title left and dates right; small grey bullet
discs. Right pane: "Skill Match & Resume Optimizer"; `Targeting:` label with company tile and a job
dropdown; a match card with a green 96 % ring, `96% Skill Match`, a level line, and a delta line;
`Extracted Skills (14 matched)` green chips; "Optimization Recommendations" with
`Recommended Keywords to Add (+4% match potential)` rows (`+ Keyword — hint` with a `Quick Add`
button); "Impact Analyzer" with `Strong action verbs: 12/15 • Quantifiable metrics: 3 added`;
"Live Job Match Insight" footer strip.

**Kept.** Dual pane with print-accurate page and elevated paper shadow; PDF action; target-job selector;
ring with score and level; green extracted-skill chips; keyword rows with a single add action; computed
delta; impact counters; page margin guides.

**Adapted.**
- `Share Link` removed: publishing a resume needs a server and transmits personal data (C29).
- `Auto-Update` becomes "Auto-save edits to a new version" and says what it does.
- `Quick Add` inserts an empty, editable bullet with the keyword prefilled as a prompt, never a claim
  (C14). The delta is computed by re-scoring with the keyword applied, and says "if you add it".
- `Top 4% of applicants` removed (C26).
- Page shows real page breaks and a "Page 1 of 2" indicator, which the capture only implies.

**States.** No resume yet, unsaved changes, PDF generating, target job removed, offline.

### Screen 06 — Analytics (image 4)

**Layout.** Secondary tab row `Analytics Overview • Live Data • Skill Insights • Weekly Trends`, active
with underline; right: `Last 30 Days` select and `Filter` select. KPI row of 4: `Total Saved 42 (+15%
this month)`, `Applications Sent 28 (86% response rate)`, `Interviews Booked 8 (3 active this week)`,
`Offers Received 2 (Celebratory)`, each with a coloured pill. 2 × 2 chart grid: "Application Funnel"
with labelled horizontal bars (`Saved 100%`, `Applied 67% 67% conversion to Applied`, `Interviewing 19%`,
`Offers 5%`), stage colours lavender/blue/amber/green; "Top In-Demand Skills vs. Your Skills" with legend
`● Your Skill ● Demand`, per-row percentages and one green `Skill Gap: +13% recommended` tag;
"Weekly Activity" grouped bars over 8 weeks with legend; "Match Tier Breakdown" listing
`90%+ Match (18 jobs)` and rows of company chips.

**Kept.** Four metrics with a pill each; funnel with conversion labels and stage colours; demand vs
skill comparison with coverage line and gap tag; weekly grouped bars; tier list with company chips;
range selector.

**Adapted.**
- Every number is computed from records; the empty state replaces the whole grid with one explanation
  and one action.
- `86% response rate` carries the on-screen definition "reached Interviewing or Offer" (FR-28).
- `Offers Received 2` keeps its green pill but drops "Celebratory" (no confetti, no tone instruction).
- Match-tier rows use tiers `excellent/good/fair/low` mapped to `90+/80–89/70–79/<70`; the fourth
  bucket is shown, which the capture cuts off.
- Company logos in the tier rows follow the monogram rule (ADR-06).

**States.** No applications, only saved jobs, range with no data, one data point per week.

### Screen 07 — Profile overview (image 7)

**Layout.** Header card: 64 px avatar, name 20 px bold, role line, green `Open to Work` pill with role
types; right: coral `Edit Profile`, outlined `Share Profile`; meta row `Profile Completeness: 94% ·
12 Verified Skills · Active Applications: 12`; link row `github.com/... · linkedin.com/... ·
portfolio website`. Two columns: "Career Preferences & Target Roles" as label/value rows with icons
(`Target Roles`, `Job Types`, `Location Preference`, rule, `Desired Compensation`, `Target Industries`);
right "Skill Readiness Summary" with a 94 % ring, `Skill Match Strength • Top 5% Applicant Tier`,
2 × 3 skill tiles with green checks, and a footer strip `Ready to apply — 148 matching jobs found`.
Bottom: "Education & Experience Highlights" list with institution marks; "Recent Profile Activity"
timeline with relative times.

**Kept.** Header composition; completeness / verified / active counts as one meta row; label-value
preference rows with icons; readiness ring plus top verified tiles; "ready to apply" strip with a live
count; education and experience summary; activity timeline.

**Adapted.**
- `Top 5% Applicant Tier` removed (C26); the ring keeps the score and a plain level.
- `Share Profile` removed (C29).
- Social links are `https`-only, open externally with `rel="noopener noreferrer nofollow"`.
- Two salary formats in one line (`$120k–$150k / $45–$65/hr`) means year and hour ranges; the form takes
  one expectation with a period selector and shows both only when both exist.

**States.** Empty profile (checklist instead of values), no verified skills, no activity.

### Screen 08 — Verified skills (image 5)

**Layout.** Sub-tabs `Profile & Verified Skills` + `Overview • Verified Skills • Assessments • Settings`
(active = white pill). Left: profile card (72 px avatar, name, role, location, email, GitHub), then a
"Profile Completeness" sub-card with a 94 % bar, then `✅ Verified Skills (7)` as a 3 × 3 grid of skill
tiles (brand icon, name, green check, `95% Match • Expert`), last tile dashed `+ Add & Verify Skill`,
then "Skill Distribution" as one stacked bar with `Frontend: 95% • UI/Design: 94% • Backend: 80%`.
Right: "Skill Efficiency Assessment" card with `Assessment In Progress • [TS] TypeScript` and a `Level:
Advanced` pill, a scenario title, a dark code block, `Question 4 of 5`, three inline stat tiles
(`Time Remaining 04:32`, `Live Proficiency Score 92% (Advanced)`, `Test Suites 4/5 Passed (1 pending)`),
then coral `Verify & Add to Profile` and outlined `Save Draft & Exit`.

**Kept.** Two-pane skills layout; counted inventory; tile grid with brand marks; dashed add tile;
distribution bar; verified vs self-reported distinction; progress and last-result summary.

**Adapted.**
- The live editor is not rendered inline: the reference packs an editor, timer and tests into a 60 %
  pane, which breaks focus, timeout handling and keyboard flow. The screen shows "In progress" with
  Resume and Discard actions; the editor lives at `/assessments/:id/run` (C36).
- `Save Draft & Exit` exists on the live route, and its draft is auto-saved on a 5 s interval.
- Tiles show `Verified on this device` in the tooltip (C10), never "certified".
- `Skill Distribution` is the mean proficiency per category, computed; empty categories are omitted.

**States.** No skills, self-reported only, expired verification, in-progress attempt, failed attempt
with cooldown.

### Screen 09 — Assessment directory (image 8)

**Layout.** Title and sub-line; wide search field with magnifier; category pills
`All Skills (active) · Frontend · Design · Backend · Data & Analytics · Product`. "Recommended Skill
Tests" as 4 equal cards: brand mark + skill name, difficulty pill top-right (`Advanced`, `Intermediate`,
`Expert`, and a green `+5% Job Match` variant), `20 min • 15 Questions`, one-line description, coral
`Start Assessment` / `Take Test` button anchored at the bottom. "Completed & Verified Assessments"
table: `Skill & Assessment | Status / Verified Badges | Boost Impact | Actions`, rows with level,
`Verified`, `Score: 92%`, `Verified 2 days ago`, green `✓ Verified Expert`, `+4% Match`, and
`View Certificate` / `Retake Test (Locked • 28d)` + `Share`.

**Kept.** Search + category pills; recommended cards with difficulty, duration, question count, one-line
description and a single action; history table with score, date, badge and boost; locked retake state.

**Adapted.**
- `View Certificate` → `View verification details`; `Share` removed (C27).
- Cooldown: 14 days after a pass, 24 h after a fail (C28). The label shows the exact date.
- `+5% Job Match` is only shown when a computed delta exists for the user's profile; otherwise the pill
  is absent, not guessed.
- `Boost Impact` says `+4 points` and carries the tooltip "change in match score when this skill is
  verified", because "match" is not a percentage gain.
- Question count is shown only for assessments that have questions (code challenges show `1 task`).

**States.** No assessments yet, all on cooldown, search with no result, locked retake.

### Screen 10 — Live assessment (image 5, embedded)

No standalone capture. The reference fragment supplies: dark code surface (`#0F172A`-like) with
monospace 11–12 px and syntax colour, a question counter (`Question 4 of 5`), three inline stat tiles,
a timer as `mm:ss`, a live test count (`4/5 Passed (1 pending)`), and a primary action
`Verify & Add to Profile` beside `Save Draft & Exit`.

IntHub builds it as a focused route: header (title, `Level` pill, timer, Run, Submit), left prompt panel
(description, constraints, examples, test names only), right editor with results panel, and the same
three stat tiles. Run results use pass/fail rows with durations. Timer turns amber at 20 % remaining and
the tab title shows the remaining time.

### Screen 11 — Account & preferences (image 6)

**Layout.** Sub-tabs as in 08, `Settings` active. Left: vertical settings nav card with four items and
outline icons (`Account & Profile` active with a light tint, `Job Alerts & Matching`,
`Browser Storage & Privacy`, `Connected Accounts`). Right: "Account & Profile Settings" title and
sub-line; "Account Details" card with two label/input columns (`Full Name`, `Email Address`,
`Current Role`, `GitHub Profile`) and a right-hand avatar with an outlined `Update Avatar`;
"Job Feed Matching Preferences" card with a left slider (`Minimum Skill Match Threshold`, ends labelled
`0%`/`100%`, value `80% Match (Recommended)` on the right) and a right column of three switch rows
(`Auto-refresh live listings`, `Browser push notifications for new matches`,
`Weekly application summary email`); "Browser Local Data & Export" card with a sentence and
`Export JSON Backup` / `Clear Local Data` buttons; footer `Save Changes` (coral) and `Cancel`.

**Kept.** Settings sub-nav card; two-column form rows; avatar update; threshold slider with a numeric
readout; data export and clear actions; sticky footer with save and cancel.

**Adapted.**
- `Weekly application summary email` removed: email needs a server and transmits data (C30).
- `Browser push notifications` relabelled "Notify me while IntHub is open" (C31).
- `Auto-refresh` relabelled "Refresh listings when I open IntHub" (C32).
- `Connected Accounts` is hidden unless sync is configured (C5); the nav then shows three items.
- "securely stored in your browser" → "stored in this browser" (C37).
- `Clear Local Data` opens the two-step reset dialog; it never runs from a single click.
- Default threshold is 60 %, shown as `60% Match`, with the recommended range marked (C23).

### Screen 12 — Alerts & privacy (images 10 and 11)

**Layout — alerts (image 10).** Settings sub-tabs, side card with `Job Alerts & Matching` active. Title
and sub-line, then three cards. Card 1 "Real-Time Live Feed Alerts": two switch rows on the left
(`Instant Browser Notifications`, `Sound Chime on New Match`), an `Alert Frequency` select
(`Instant (Live Pulls)`) and a third toggle `Browser Push Badges` on the right. Card 2 "Skill-Match
Alert Rules": `Minimum Match Threshold` slider with a `85% Match` readout, `Require Verified Skills
Only` switch on the right, then two checkbox groups in columns (`Role Type`: Internships, Full-Time,
Part-Time, Contract; `Work Location Mode`: Remote, Hybrid, On-site). Card 3 "Saved Custom Alert
Triggers": rows with a name, a criteria summary (`>90% Skill Match • Remote & Hybrid`), a green
`Active` pill and edit/delete icons; coral `+ Create Alert Rule` top right. Footer `Save Changes` /
`Cancel`.

**Layout — privacy (image 11).** Title and sub-line. Card 1 "Local-First Browser Storage Usage":
right-aligned `14.2 MB / 50 MB (28% used)`, a full-width 8 px bar, a helper line, four per-store chips
(`Saved Jobs: 4.1 MB`, `Applications: 3.8 MB`, `Verified Skills: 2.3 MB`, `Resume Cache: 4.0 MB`) and
an outlined `Compact & Optimize Database`. Card 2 "Privacy & Zero-Tracking Controls": three switch
rows with helper text (`100% Local-Only Mode (No Cloud Sync)`, `Anonymous Live Job Fetching` — "Proxied
live queries to prevent employer tracking", `Auto-Clear Cached Listings after 30 Days`). Card 3 "Data
Portability & Reset": `Export Full JSON Backup`, `Import JSON File`, coral-tinted
`Wipe All Browser Data`. Footer as above.

**Kept.** The three-card grouping; slider with a numeric readout; two-column checkbox groups; saved
trigger rows with an active pill and icon actions; storage meter with per-store breakdown; the three
button data row; sticky save/cancel footer; the settings side card with an active tint.

**Adapted.**
- Storage figures are measured, never fixed; when the estimate is unavailable the line says so (C8).
- `Anonymous Live Job Fetching` is relabelled `Route job requests through a proxy`, with the helper
  text stating that the proxy operator still sees requests (C42).
- `100% Local-Only Mode` becomes `Local-only mode (blocks all requests)`, and it cannot be on while
  live fetching is on: the two controls are mutually exclusive with an inline explanation (C45).
- Push, app badges and a sound chime when the app is closed are not possible: the card becomes
  `Notify me while IntHub is open` with open-app evaluation (C43).
- `Auto-Clear Cached Listings` keeps its 30-day default but applies only to cached listings, never to
  saved jobs, applications or resumes, and says so (C44).
- `Compact & Optimize Database` becomes two honest actions: `Remove expired jobs` and
  `Rebuild search data` — IndexedDB has no vacuum (C41).
- `Instant (Live Pulls)` frequency becomes `When I open IntHub / Daily / Weekly` (C46).
- Wipe opens the two-step dialog with record counts (C19).

**States.** Storage estimate unavailable, storage above 75 % and 90 %, provider budget exhausted, no
alerts, no notifications, import validation failure.

### Screen 01 — Login & welcome (image 9)

**Layout.** One centred card, ≈ 730 × 500 px, radius 14–16, soft elevated shadow, on the canvas.
Left panel (white, ≈ 48 %): wordmark row (mark + name 15 px semibold), `Welcome back` 26 px bold, a
two-line grey sub-line, `Email Address` label + 36 px input, a right-aligned `Forgot password?`, a
password label + input, a full-width coral `Sign In` (38 px, radius 8), a divider reading
`or continue with`, two outlined buttons side by side (GitHub, Google), then a bordered box with a
monitor icon: `Continue Offline in Browser (No Account Needed)` with the sub-line
`Saves directly to local storage`. Right panel (warm beige tint, ≈ 52 %): a two-line headline 20 px
bold (`All in your browser.` / `Free, private, and instant.`), three feature blocks with an icon and a
label, each holding a small live demo card — a job row with a `95% Match` pill and chips, three
verified chips, and a three-step tracker strip — and a footer line `No account required to start.`

**Kept.** The centred two-panel card; wordmark; email field; a provider button group; the offline box
as the final and most prominent choice; demo tiles built from real components; the closing statement.

**Adapted.**
- Branding is IntHub (brief §1), not the mark or name in the capture.
- No password field, no `Forgot password?`, no `Sign In` unless a sync endpoint is configured: without
  it, the card holds the email field plus a factual line, and the offline action stays primary (C5).
- `100% private` and `100% browser-private` are removed from the labels and the demo tiles (C1, C45).
- Demo tiles use the bundled sample profile and sample jobs, marked `Sample`.
- The layout follows the card in this image, not the full-bleed 55/45 split described in the design
  document (C40).

**States.** Sync not configured (default), sync configured, storage blocked (no IndexedDB), first
visit without a service worker.

### Screen 04 — Application tracker (no reference image)

Built from §1 and the design document's state machine: four columns (Saved, Applied, Interviewing,
Offer), stage counters in the column headers, cards with a match pill, resume version tag, interview
chip and note count, and a 2 px coral drop indicator.

The only tracker visual in the supplied images is the small three-step strip inside the login demo card
(`Saved · Applied · Offer`): a thin track with a dot per stage and the current stage labelled. That
treatment is reused for the column header progress and for the card's stage trail, so the tracker shares
the welcome screen's vocabulary.

Needs a reference image before the M1 visual check can be closed for this screen.

<a id="3"></a>
## 3. Components the captures add to the inventory

| Component | Where | Notes |
| --- | --- | --- |
| `TopNav` | all | 5 tabs, icon + label, 2 px coral underline, avatar cluster on the right |
| `ContextBar` | 02, 03, 06 | muted filter chips with `•` separators, search, Filter button |
| `SubTabs` | 05, 06, 07, 08, 09, 11 | pill tabs, active = white + border |
| `DeltaPill` | 02, 06 | green/blue/amber/green tinted pill with a short delta |
| `TierPill` | 02, 03, 05, 08, 09 | neutral grey pill for a level word (Expert, Advanced) |
| `SegmentedMatchBar` | 03 | three-tone bar with counts on both sides |
| `MatchRing` | 02, 05, 07 | radial ring, score in the centre, level under it |
| `SkillDistributionBar` | 08 | one stacked bar with category percentages |
| `StatTileInline` | 05, 08, 10 | icon + label + value, no border between siblings |
| `SettingsSideNav` | 11, 12 | vertical card with 3–4 items, active tint |
| `ToggleRow` | 11 | label left, switch right, one-line helper under the label |
| `TableRowActions` | 09 | text-link actions, locked state with a date |
| `ImpactCounters` | 05 | two computed counts, separated by a dot |
| `AvatarStack` | 02 | 3 overlapping 20 px avatars |

All of these use existing tokens; none introduces a new colour.

<a id="4"></a>
## 4. Visual check for M1 (acceptance criterion)

1. Capture each built screen at 1440 × 900, 1024 × 768, 768 × 1024 and 360 × 800 (headless Chromium,
   device scale factor 2).
2. Place it beside its reference image in `docs/screens/NN-<name>.png` with a diff column.
3. Check, in this order: (a) structure and reading order, (b) spacing within ±4 px, (c) radii and
   border weight, (d) type sizes and weights, (e) colour pairs from the token table, (f) badge and
   chip shapes, (g) focus states and keyboard order, (h) the four responsive widths.
4. Record every difference and its decision in the table below. "Intentional" needs a reason; an
   unexplained difference is a defect.
5. Sign-off requires: 8 screens with references matched or explained, 4 screens without references
   reviewed against §1 only, and no unresolved difference.

**Result, 2026-12-10.** 52 captures written to `docs/screens/m1/` as
`NN-<name>-<width>.png` (one per screen and width; screen 12 is split into `12a` alerts and `12b`
privacy, which is why the set is 13 routes × 4 widths). The rig is Playwright 1.65.2 with headless
Chromium at device scale factor 2: `pnpm capture` from `apps/web`, which builds nothing itself and
serves `dist/` with `vite preview` on 127.0.0.1:4173. It writes `report.json` beside the images and
exits 1 if any page scrolls horizontally.

Final run: **52 captures, 0 horizontal overflow.** Five defects were found by looking at the images
and fixed in the same pass:

1. Tab bar overflowed the page at 360 px (scrollable row plus negative margin). Tabs now show icons
   only under 640 px, with `aria-label` and `title` keeping the names.
2. Profile header used fixed-width skeletons beside a 56 px avatar and pushed the card 29 px past the
   viewport at 360 px. The header stacks below 640 px and the bars cap at the card width.
3. `Card` had `min-width: auto`, so grid children widened their track past the page at 360 px on
   dashboard and job board. `Card` now sets `min-w-0`, and the inner flex rows carry `min-w-0`.
4. The job detail header's skeleton block collapsed to zero width (`flex-1` inside a shrink-to-fit
   row), leaving an empty band. The row now takes `flex-1`.
5. Sub-tabs wrapped one pill onto a second line beside a long heading at 768 px. The header stacks
   above the tabs below 1024 px; the tabs wrap as a group and nothing is clipped.

| Screen | Captured | Differences found | Decision | Signed |
| --- | --- | --- | --- | --- |
| 01 | 1440, 1024, 768, 360 | Card 760 × 442 px vs ≈ 730 × 500 px in the reference; no email/password pair, no GitHub or Google button; one primary action | Intentional: no accounts in v1 (C5, C40); offline path is primary | yes |
| 02 | 1440, 1024, 768, 360 | Four KPIs become 2 × 2 below 1280 px and a single column below 768 px; the 68/32 body split becomes one column below 1280 px; no delta pills | Intentional responsive rule; no data in M1, so deltas and the ring are skeletons (shell rule) | yes |
| 03 | 1440, 1024, 768, 360 | The two panes stack below 1024 px; the detail header skeletons were blank (defect 4); an attribution line sits under the detail | Intentional responsive rule and provider attribution (C12); defect fixed | yes |
| 04 | 1440, 1024, 768, 360 | No reference image. Four columns become stacked lanes below 1024 px; stage counters read `—` | Token-only review against §1; counters wait for real records (M5) | yes |
| 05 | 1440, 1024, 768, 360 | No `Download PDF`, `Share Link` or `Auto-Update`; header holds one real control (`Choose a target job`); panes stack below 1024 px, the A4 page keeps its ratio | Intentional: C29, and PDF belongs to the M4 renderer; no dead controls allowed | yes |
| 06 | 1440, 1024, 768, 360 | Chart cards render as titled placeholders instead of axes and bars; no metric pills; 2 × 2 grid only at 1024 px and above | Intentional: no records in M1; each card states what it will plot | yes |
| 07 | 1440, 1024, 768, 360 | No `Share Profile`; readiness ring and tiles are skeletons; header overflowed at 360 px (defect 2) | Intentional (C29); defect fixed | yes |
| 08 | 1440, 1024, 768, 360 | Tiles go 2-up below 640 px, 3-up above; no inline assessment card on this screen | Intentional responsive rule; the assessment has its own route (screen 10) | yes |
| 09 | 1440, 1024, 768, 360 | Assessment cards 1-up below 768 px, 2-up above; attempt rows are skeletons | Intentional; matches the reference's card grid at 1440 px | yes |
| 10 | 1440, 1024, 768, 360 | No reference image beyond the fragment in image 5. Focus layout without the main nav; editor area empty; `Run tests` and `Submit` disabled | Token-only review; disabled on purpose: no code, timer or score yet | yes |
| 11 | 1440, 1024, 768, 360 | Settings side nav becomes a full-width card below 1024 px; sub-tabs wrap to two rows below 640 px | Intentional mobile pattern; one active pill stays visible | yes |
| 12 | 1440, 1024, 768, 360 | Three-card grouping kept; `Anonymous Live Job Fetching` rewritten as a proxy opt-in; local-only and proxy are mutually exclusive; storage figures are a skeleton bar; no push or chime | Intentional: C42, C45, C43, C41, C46; no measured storage in M1 | yes |

Signed: Buffy (build agent), 2026-12-10, on the evidence of the 52 captures above. The user's own
review of M1 is still the gate to M2.

## 5. Open items

1. Screen 04 (application tracker) has no reference image. Screens 10 exists only as the embedded
   fragment in image 5. Both are built from §1 and marked "token-only review" in the sheet.
2. Screen 06 is cut below the fold: the weekly chart axis and the fourth tier row are unknown.
3. Screen 03's "Skill Match Breakdown" and "Team & Culture" tab contents are unknown.
4. Screen 02's list continues below the fold; the row spacing for a full page is assumed from four rows.
5. The four recruiter-portal images (12–15) belong to a separate product surface. They are recorded
   here only to confirm the exclusion in C4 and are not a design source for IntHub.
