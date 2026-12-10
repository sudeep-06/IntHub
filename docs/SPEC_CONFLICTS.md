# IntHub — Specification Conflicts & Resolutions (M0)

Version 1.0 · Each entry names the source claim, why it cannot stand as written, and what IntHub does
instead. Nothing here is a silent omission: the product, docs and UI must reflect the resolution.

Anchors: each entry has a stable id (`#c1` … `#c25`) so other documents can cite it.

---

<a id="c1"></a>
## C1 — "100% Client-Side Encrypted" trust pill

**Source:** Screen 01 trust pill, "zero-data-leakage trust markers".

**Conflict:** IntHub stores data in plain IndexedDB. No encryption at rest exists, and adding it does
not remove the fact that the same origin's scripts can decrypt it while the app runs. The claim is
false and would be a security misstatement.

**Resolution:** The pill is replaced by three statements that are each verifiable: "Data stays in
this browser", "No account, no trackers", "Works offline after the first visit". Encryption at rest
is listed as a possible later feature in `SECURITY.md#11`, not implemented. Banned-phrase CI check
blocks "encrypted" claims.

---

<a id="c2"></a>
## C2 — "Zero tracking, 100% private data" vs provider requests

**Source:** Screen 01 left panel, "Zero Cloud Telemetry Toggle".

**Conflict:** Direct requests to Remotive and Arbeitnow disclose the user's IP and search terms to
those providers. "Zero tracking" is only true of IntHub's own behaviour, not of the network.

**Resolution:** Copy says "No analytics, no trackers in this app" and, next to the fetch controls,
"Job searches go directly to Remotive and Arbeitnow. Their servers see your IP address." A
`localOnlyMode` blocks every outbound request. No tracking SDK of any kind is included.

---

<a id="c3"></a>
## C3 — Cosine similarity over skill vector embeddings, Wasm, "AI Fit"

**Source:** §1.3 "Match Computation Engine: WebAssembly (Wasm) … computing Cosine Similarity across
skill vector embeddings"; "AI Fit", "AI-ranked", "AI composite threshold".

**Conflict:** IntHub has no embedding model, no model download, and no server. Cosine similarity over
vectors implies a learned representation; shipping one would break offline size budgets, make scores
unexplainable, and produce non-reproducible results across versions. "AI" also implies a claim the
product cannot support.

**Resolution:** Deterministic weighted scoring over canonical skills, provenance levels, role taxonomy
and stated facts (`MATCHING_ENGINE.md`). Integer basis-point arithmetic in plain TypeScript; Wasm is
unnecessary. All "AI" wording is removed. Scores are called "Match" and are never described as a
hiring probability.

---

<a id="c4"></a>
## C4 — Recruiter portal capabilities

**Source:** "InternMatch Recruiter Portal": AI ATS search, semantic natural-language querying,
side-by-side comparison matrix, skill-efficiency audit queue, "Anti-Cheating: 98 %", cohort
percentiles ("Top 2 %"), "Approve & Issue Badge".

**Conflict:** IntHub is a candidate product. Percentiles and cohort comparison require a server-side
population. "Anti-cheat integrity" cannot be measured reliably in a client-only app, and issuing
badges implies an issuer that employers trust.

**Resolution:** Out of scope for v1 and not built. Only the shared visual language (tokens, badges,
dense cards) is reused. No percentile or anti-cheat values are computed or displayed anywhere.

**Confirmation (2026-12-10):** four recruiter screenshots were supplied (hiring overview, talent pool
and ATS, candidate compare, skill verifier). The source deck itself says the recruiter portal stays a
separate product surface. IntHub does not add those routes, and no recruiter control appears in the
candidate navigation.

---

<a id="c5"></a>
## C5 — GitHub/Google/email sign-in and "remote sync"

**Source:** Screen 01 right panel: GitHub OAuth, Google OAuth, email + password, "Sign in with Remote
Sync".

**Conflict:** OAuth and email accounts require a backend, client secrets, session handling and a
database — none exist in this scope, and a front-end-only imitation would be a phishing-shaped fake.
Passwords must never be stored in IndexedDB.

**Resolution:** "Continue offline" is the primary path and always works. The remote block renders only
when `VITE_SYNC_ENDPOINT` is configured at build time; otherwise the panel states that remote sync is
not configured in this build, with a link to the privacy limitations. No password field is ever
rendered. `syncQueue` exists in the schema for a future opt-in sync but stays empty, and no data is
transmitted.

---

<a id="c6"></a>
## C6 — "Proxy Live Requests" to hide the client IP

**Source:** Screen 12 privacy controls: "Routes feed queries through candidate-specified proxies to
hide client IP addresses."

**Conflict:** A proxy changes which IP the provider sees. It does not make the user anonymous: the
proxy operator sees the request, and a user-supplied proxy can be untrustworthy or unavailable.

**Resolution:** Implemented as an optional, disabled-by-default `networkMode: 'proxy'` with a validated
`https` URL and an allowlisted serverless forwarder (`API_CONTRACTS.md#7`). The privacy screen states
exactly what moves where, and that the proxy operator can see requests. No anonymity claim.

---

<a id="c7"></a>
## C7 — "Download Keys" for verified credentials

**Source:** Screen 12 store table: `verified_credentials` — "Download Keys".

**Conflict:** Exporting the signing key would let any holder mint verification records that pass the
local integrity check, which destroys the only purpose of the signature.

**Resolution:** The private key is created non-extractable and never leaves the browser. The action is
replaced by "View verification details" showing the receipt, key thumbprint and check result. See
`SECURITY.md#6`.

---

<a id="c8"></a>
## C8 — Fixed storage figures ("50 MB standard browser allowance", "14.2 MB used")

**Source:** Screen 12 storage meter and sample store table.

**Conflict:** Browser quotas are dynamic and origin-dependent. Printing a fixed number as if measured
would be fabricated data.

**Resolution:** The meter uses `navigator.storage.estimate()` and shows measured usage, measured quota,
percentage and the `persisted` flag. When the estimate is unavailable, the screen says so instead of
guessing. The store table shows real counts and per-store sizes computed locally.

---

<a id="c9"></a>
## C9 — Anti-cheat, paste logs and "irregular completion velocity"

**Source:** Screen 04 recruiter audit: "Anti-Cheating: 98 % High", mouse-out and paste logs.

**Conflict:** A client cannot attest to a human's behaviour. Paste and focus events are trivially
bypassed and logging keystrokes would itself be a privacy problem.

**Resolution:** Not implemented and not displayed. Assessments are open-book, time-boxed local
practice; the only signal stored is the test result. The UI says so before the attempt starts.

---

<a id="c10"></a>
## C10 — "Submit & Attest" with a local signer, and "verified" badges

**Source:** Screen 08 "Submit & Verify Skill (invokes local cryptographic signer)"; badges visible
"across … candidate profiles".

**Conflict:** A local signature is tamper evidence inside one browser profile. It is not a credential
an employer can verify: there is no issuer, no revocation, no remote attestation.

**Resolution:** Implemented as described in `SECURITY.md#6`, labelled "Verified on this device", with
an explanation of what it proves. Matching may use the score; nothing claims external trust.

---

<a id="c11"></a>
## C11 — "search_index_trie" persistent store

**Source:** Screen 12 store table: `search_index_trie — 1 full text index`.

**Conflict:** A trie over every description is a large, migration-prone structure with no current
query that needs it. The feed is already bounded by filters; a worker scan is fast enough.

**Resolution:** No such store in v1. Search runs in a worker over the filtered job set, with a
documented cap (`DATABASE_SCHEMA.md#2`). Revisit only with a measurement that proves a need.

---

<a id="c12"></a>
## C12 — "Live job scraper" and redistribution

**Source:** Screen 11 "parsing rules for the live job scraper".

**Conflict:** Scraping violates site terms and is fragile. Remotive forbids republishing its jobs to
third-party job sites, limits requests (≤2/min, ~4/day) and delays postings by 24 hours. Arbeitnow
requires a link back and can revoke access.

**Resolution:** Only documented APIs, through adapters, with local budgets, attribution links on every
card, and no `JobPosting` structured data for Remotive jobs. The UI shows source and freshness, and
never implies real-time coverage. See `API_CONTRACTS.md`.

---

<a id="c13"></a>
## C13 — Native HTML5 drag and drop

**Source:** Screen 04 "Native HTML5 drag/drop ghost state".

**Conflict:** Native HTML5 drag and drop has no reliable keyboard path and inconsistent pointer
behaviour on touch. The brief mandates dnd-kit and keyboard accessibility.

**Resolution:** dnd-kit with pointer and keyboard sensors, ARIA announcements, plus a per-card stage
menu for users who cannot drag. Visual states (lift, target highlight, revert) follow the source
drawing.

---

<a id="c14"></a>
## C14 — Generated "AI strength synthesis" text

**Source:** Recruiter dossier: "High-velocity contributor with verified proof of edge runtime
execution…"; Screen 05 "one-click insertion" of bullet points.

**Conflict:** Generating candidate claims would invent qualifications and experience, which the brief
forbids. It would also imply an LLM, which is not in scope.

**Resolution:** No text generation. Recommendations are rule-based prompts such as "This role lists
Docker, which is not in your resume. Add it only if you have used it." One-click insertion inserts an
empty, editable bullet with a neutral placeholder the user must complete; the bullet is tagged as
user-written once edited. Nothing is submitted or saved without the user's edit.

---

<a id="c15"></a>
## C15 — Screen count and numbering

**Source:** The design document numbers screens 01–12, but groups settings into 10–12 and covers
"Verified Skills + Live Assessment" as one page; the brief lists 12 screens with a different split.

**Conflict:** Two different maps.

**Resolution:** The brief is authoritative: 12 screens as implemented in
`ROUTES_AND_COMPONENTS.md` (08 Verified skills, 09 Directory, 10 Live assessment, 11 Account,
12 Alerts & privacy). The source numbering is mapped there for traceability.

---

<a id="c16"></a>
## C16 — "Supplied UI screenshots"

**Source:** Brief §1 refers to supplied screenshots as the visual reference.

**Conflict:** No image files were attached to this request; only the two documents and the folder
sketch.

**Resolution:** M0 and M1 use the written design system (tokens, spacing, radii, radii, states,
wireframes in the documents). Screenshots are needed before the M1 visual review can be called
complete. This is recorded as an open item, not assumed satisfied.

---

<a id="c17"></a>
## C17 — Fonts and icons from a CDN

**Source:** Design system font stack and conventional icon usage.

**Conflict:** A CDN font makes the offline shell depend on a third party and leaks a request per
visitor.

**Resolution:** Inter self-hosted (variable, latin subset, `font-display: swap`), Lucide icons bundled
as components. Zero third-party requests on load, checked in CI.

---

<a id="c18"></a>
## C18 — Store names and credential terminology

**Source:** Screen 12 table uses `cached_job_listings`, `application_records`,
`verified_credentials`, `resume_draft_blobs`, `search_index_trie`.

**Conflict:** Names differ from the architecture's store list, and "certificates"/"credentials"
overstates what a local record is.

**Resolution:** Canonical names are those in `DATABASE_SCHEMA.md` (`jobs`, `applications`,
`verifiedSkills`, `resumes`, `resumeVersions`). The UI calls them "verified skills", not certificates.

---

<a id="c19"></a>
## C19 — "Purge All Local Data & Destroy Keys" with double confirmation

**Source:** Screen 12 master reset.

**Conflict:** A reset is irreversible and can destroy months of applications. A single dialog is not
enough, and it must not run while a write is in flight.

**Resolution:** Two confirmations: type `DELETE`, then a second dialog listing exact record counts and
naming what will be lost, with an "Export first" button. The reset waits for pending transactions,
clears each store in a transaction, destroys the signing key, unregisters caches, and reports the
result. Nothing else in the app can call it.

---

<a id="c20"></a>
## C20 — "Auto-archive applied listings after 60 days"

**Source:** Screen 11 automation rules.

**Conflict:** "Archive" could mean delete; the brief forbids automatic deletion of applications.

**Resolution:** Auto-archive sets `archivedAt`, keeps the record, its notes and its history, and moves
it out of the default board view. Off by default; the label says "Hide from board (kept in data)".

---

<a id="c21"></a>
## C21 — `limit` and pagination on Remotive

**Source:** Assumption that a `limit` parameter pages the feed.

**Conflict:** Verified 2026-12-10: `limit=2` returned 13 jobs, `job-count` equals the returned length,
and there is no cursor. Treating a short response as a partial failure would loop forever.

**Resolution:** One request is one complete feed. The adapter never retries a short page and never
paginates. Freshness is shown to the user. See `API_CONTRACTS.md#2`.

---

<a id="c22"></a>
## C22 — "Direct Apply" action

**Source:** Job detail action strip: "Direct Apply →".

**Conflict:** Neither provider exposes an employer apply URL; both link to their own listing page.
Labelling that "Direct Apply" would misrepresent where the click goes.

**Resolution:** The action is labelled per provider ("Open on Remotive", "Open on Arbeitnow") and the
destination host is shown next to it. When a provider later supplies an employer URL, the field exists
in the model and the label becomes "Apply on <employer>".

---

<a id="c23"></a>
## C23 — Match threshold defaults

**Source:** Screen 03 slider example ">85 %"; Screen 11 default 80 %; dashboard "Live Matches 48".

**Conflict:** Three different implied defaults, and a hard-coded "48" is fabricated.

**Resolution:** One setting, `minMatchDisplay`, default 60, adjustable 0–100 in settings and on the
board. KPI values are computed; an empty profile shows `—` and an explanation. The screen explains
that a lower threshold widens the feed.

---

<a id="c24"></a>
## C24 — Monaco under a strict CSP

**Source:** Stack requires Monaco; the design assumes a rich editor.

**Conflict:** Monaco's TypeScript language service may require `unsafe-eval`; workers are loaded from
blob URLs.

**Resolution:** `worker-src 'self' blob:` is allowed; `script-src` stays `'self'`. In M1 the TS
language service is measured under this policy. If it needs `unsafe-eval`, IntHub keeps syntax
highlighting and the read-only test harness, and drops IntelliSense — the policy is not weakened.
Assessment transpilation happens in the runner document, which has its own policy
(`SECURITY.md#4`).

---

<a id="c25"></a>
## C25 — Typography in points

**Source:** "Body copy 10pt/12pt", "font size 9pt".

**Conflict:** Points are a print unit; on screen this yields ~13 px for 10 pt, below comfortable
reading sizes, and varies by platform DPI.

**Resolution:** The scale is defined in pixels (12 / 13.5 / 15.2 / 17.1 …) with documented roles.
Dense table text is 12–13.5 px with tabular numerals; body prose is 14.5–15.2 px. Contrast and size
are checked rather than assumed.

---

<a id="c26"></a>
## C26 — Percentile and applicant-tier claims

**Source (screenshots):** Resume builder "Top 4% of applicants"; Profile "Top 5% Applicant Tier".

**Conflict:** A percentile needs a population to rank against. IntHub has no server and no cohort, so
any percentile would be invented.

**Resolution:** Removed from every screen and from copy. The ring shows the match score and a plain
level word. Banned-phrase check covers "Top %", "percentile" and "tier".

---

<a id="c27"></a>
## C27 — "View Certificate" and "Share" for verified skills

**Source (screenshots):** Assessment history actions: `View Certificate`, `Share`.

**Conflict:** IntHub issues no certificate and cannot make a shareable credential. Sharing would
publish personal data and needs a server.

**Resolution:** `View verification details` shows the score, date, expiry, assessment version and the
integrity check result. `Share` is removed. See C10 and `SECURITY.md#6`.

---

<a id="c28"></a>
## C28 — Retake cooldown shown as 28 days

**Source (screenshots):** `Retake Test (Locked • 28d)`; the design document says "Retake in 14d".

**Conflict:** Two values, and neither explains why the lock exists.

**Resolution:** One rule, derived from history: a pass locks the same assessment for 14 days; a failed
attempt locks it for 24 hours. The UI shows the exact date and the reason. Cooldown is computed from
stored attempts, never from a timer stored on its own.

---

<a id="c29"></a>
## C29 — "Share Link" and "Share Profile"

**Source (screenshots):** Resume builder `Share Link`; Profile `Share Profile`.

**Conflict:** A share link is a published copy of a resume or profile. It needs hosting, an access
model and a revocation path, and it sends personal data off the device. None of that exists here.

**Resolution:** Removed in v1. Local alternatives: `Download PDF` for the resume, and
`Copy summary` (plain text to the clipboard, an explicit user action with no network call). Any future
share feature needs its own threat model and opt-in.

---

<a id="c30"></a>
## C30 — "Weekly application summary email"

**Source (screenshots):** Settings switches: `Weekly application summary email`.

**Conflict:** Email requires a backend, an address on a server and a data flow off the device. The
toggle would either do nothing or silently transmit data.

**Resolution:** Removed. Analytics gains a "This week" range that produces the same information
locally, with no email involved.

---

<a id="c31"></a>
## C31 — "Browser push notifications for new matches"

**Source (screenshots):** Settings switch, on by default.

**Conflict:** Push while the app is closed needs a push service and a server that knows the user's
subscription. A client-only app can notify only while it runs.

**Resolution:** Relabelled `Notify me while IntHub is open`, off by default, with a helper line that
says alerts are checked when the app opens. The Notification API is used only with permission and only
while a tab is open.

---

<a id="c32"></a>
## C32 — "Auto-refresh live listings"

**Source (screenshots):** Settings switch, on by default.

**Conflict:** Continuous polling would break provider limits (Remotive: about 4 requests a day) and
would imply freshness the sources cannot give.

**Resolution:** Implemented as "Refresh listings when I open IntHub", bounded by the per-provider
budget, with the next allowed refresh time shown. No background timer, no polling.

---

<a id="c33"></a>
## C33 — Global "+ Add New Job" primary button

**Source (screenshots):** Top-right primary button on all 8 screens.

**Conflict:** Manual job entry is not one of the 12 screens and would create records with no source,
no attribution and no apply URL. Showing the button without the feature would be a dead control.

**Resolution:** The slot keeps the same position, size and colour, but holds a real action for the
screen: `Refresh listings` on Dashboard and Job board (with budget tooltip), `Add application`
only where a job is selected. Screens with no primary action leave the slot empty rather than fake it.
A manual "add by link" feature is a possible later addition, not v1.

---

<a id="c34"></a>
## C34 — "Impact Analyzer" numbers

**Source (screenshots):** Resume builder: `Strong action verbs: 12/15 • Quantifiable metrics: 3 added`.

**Conflict:** Presented without a definition, the numbers look like a quality grade.

**Resolution:** Implemented as two counted facts: bullets that start with a verb from a fixed lexicon
(12 of 15), and bullets that contain a number or percentage (3). The label says "counted from your
bullets"; it is not scored and it never changes the match score.

---

<a id="c35"></a>
## C35 — Salary on every listing

**Source (screenshots):** Every job row shows pay (`$140k–$180k`, `$42–$55/hr`).

**Conflict:** Arbeitnow has no salary field. Filling the space would invent data.

**Resolution:** The salary slot always exists to keep row alignment, but shows `Not stated` when the
source has none. Remotive's free-text salary is parsed only when a currency and period are present;
otherwise the raw text is shown as posted.

---

<a id="c36"></a>
## C36 — Live assessment rendered inside the skills screen

**Source (screenshots):** Verified skills screen puts a running assessment, timer and test results in
the right pane.

**Conflict:** A timed editor inside a two-pane page competes with the inventory for focus, hides the
prompt on small screens, and makes accidental navigation data loss likely.

**Resolution:** The live editor is its own focused route (`/assessments/:id/run`, no nav, exit guard).
The skills screen shows an "In progress" card with `Resume` and `Discard`, plus the last result. The
visual language of the editor (dark surface, stat tiles, timer) is kept.

---

<a id="c37"></a>
## C37 — "Securely stored in your browser"

**Source (screenshots):** Settings, Browser Local Data card.

**Conflict:** There is no encryption at rest. "Securely" implies protection the product does not
provide (see C1).

**Resolution:** Copy becomes "stored in this browser only". The banned-phrase check includes "secure",
"secure storage" and "encrypted in your browser".

---

<a id="c38"></a>
## C38 — Five-tab navigation for twelve screens

**Source (screenshots):** Top bar shows Dashboard, Job Board, Tracker, Resume Builder, Analytics.

**Conflict:** Five tabs cannot hold twelve screens, and forcing all of them into the bar would break
the visual rhythm of the reference.

**Resolution:** The five tabs stay as drawn. Profile, Verified skills, Assessments and Settings live in
the avatar menu; settings screens use their own sub-tabs and side card. Every screen stays one click
from a tab or the menu, and the route map records it (`ROUTES_AND_COMPONENTS.md#1`).

---

<a id="c39"></a>
## C39 — "96% Match • Expert" badge pairing

**Source (screenshots):** Feed rows and profile tiles pair a match score with a level word.

**Conflict:** Reading `96% Match - Expert` suggests the score is graded "Expert", while the word
describes the skill's verified proficiency. Two facts in one pill blur what the number means.

**Resolution:** Two adjacent elements: a blue match pill `96% Match` and a neutral tier pill
`Verified · Expert`. The tooltip on the score explains the five components; the tooltip on the tier
explains the proficiency source.

---

<a id="c40"></a>
## C40 — Welcome screen layout: centred card vs full-bleed split

**Source:** The design document describes a 55/45 full-bleed dual panel with branding on the left and
authentication on the right. The screenshot shows a centred elevated card with authentication on the
left and a marketing proof panel on the right.

**Conflict:** Two different layouts for the same screen, with the auth column and the brand column in
opposite places.

**Resolution:** The screenshot wins for layout. The card is centred, auth is on the left, proof on the
right, width ≈ 730 px, radius 14–16. The written specification still supplies the content requirements
(three privacy statements, offline path, sample preview).

---

<a id="c41"></a>
## C41 — "Compact & Optimize Database"

**Source (screenshots):** Privacy page button.

**Conflict:** IndexedDB has no vacuum or compaction operation. A button with that label would either do
nothing or make a claim the storage engine cannot honour.

**Resolution:** Two explicit actions replace it: `Remove expired jobs` (deletes only jobs with
`status: 'expired'` and no application) and `Rebuild search data` (drops the derived search state and
rebuilds it). Each reports how many records it touched.

---

<a id="c42"></a>
## C42 — "Anonymous Live Job Fetching"

**Source (screenshots):** Privacy page toggle, helper text "Proxied live queries to prevent employer
tracking."

**Conflict:** A proxy does not make the user anonymous, and employers are not the party that receives
the query — the job board is. The label and the helper text both misstate the effect.

**Resolution:** Relabelled `Route job requests through a proxy`. The helper text says: "The proxy
operator and the job board still see the request. This does not make you anonymous." The control is
disabled until a proxy URL is set (C6).

---

<a id="c43"></a>
## C43 — Instant notifications, push badges and a sound chime

**Source (screenshots):** Alerts page: `Instant Browser Notifications`, `Sound Chime on New Match`,
`Browser Push Badges`, frequency `Instant (Live Pulls)`.

**Conflict:** Background push, app-icon badges and instant delivery need a push service and a server
that knows the user's subscription. A client-only app can notify only while a tab is open. A chime is
an extra feature with no requirement behind it.

**Resolution:** One honest control: `Notify me while IntHub is open`, off by default, using the
Notification API with permission. Badges and the chime are removed. Alerts are evaluated when the app
opens and on a manual refresh.

---

<a id="c44"></a>
## C44 — "Auto-Clear Cached Listings after 30 Days"

**Source (screenshots):** Privacy page toggle, on by default.

**Conflict:** Automatic clearing is acceptable for cached job text, but it must never touch saved jobs,
applications or resumes. "Cached listings" is ambiguous in the capture.

**Resolution:** Kept for cached listings only, off by default, with the helper line "Never removes
saved jobs, applications or resumes." The eviction path is the same one used under quota pressure
(`DATABASE_SCHEMA.md#6`), so there is one policy, not two.

---

<a id="c45"></a>
## C45 — "100% Local-Only Mode" beside live fetching

**Source (screenshots):** Privacy page: `100% Local-Only Mode (No Cloud Sync)` and
`Anonymous Live Job Fetching` switched on at the same time; login page: `100% private`,
`100% Browser-Private Tracker`.

**Conflict:** The first switch forbids network requests; the second requires them. Both on is a
contradiction. "100%" is also an absolute claim the product cannot support.

**Resolution:** `Local-only mode (blocks all requests)` and `Fetch listings from Remotive and
Arbeitnow` are mutually exclusive, with an inline explanation of the trade-off. Labels lose "100 %".
The banned-phrase check blocks "100% private", "100% private tracker" and "zero tracking".

---

<a id="c46"></a>
## C46 — Alert frequency "Instant (Live Pulls)"

**Source (screenshots):** Alerts page frequency select.

**Conflict:** "Live pulls" implies a background loop. Provider limits (Remotive: about 4 requests a
day) make that impossible, and it would contradict the freshness labels.

**Resolution:** Frequencies are `When I open IntHub`, `Daily`, `Weekly`. Each is evaluated on open,
never by a timer. The select shows the next evaluation time.

---

<a id="c47"></a>
## C47 — The stated contrast ratio for the coral primary colour is wrong

**Source:** The design system table gives 3.42:1 for `#FF6B5B` against the light canvas, and the
screenshots use white labels on coral buttons.

**Conflict:** Measured with the WCAG relative-luminance formula, white on `#FF6B5B` is **2.80:1**,
and `#FF6B5B` on white is also 2.80:1. Neither reaches 3:1 for non-text UI, and neither reaches 4.5:1
for button labels. White text on the reference coral is therefore not accessible.

**Resolution:** The token splits into two roles, both measured in `tests/unit/tokens.test.ts`:
`--primary #F25A45` for underlines, icons, rings and the slider range (3.32:1 on white), and
`--primary-strong #D0432C` for filled buttons and primary links with white text (4.65:1). The
reference's bright coral is kept only as a wash (`--primary-subtle`). The visual difference from the
screenshots is recorded in `VISUAL_REFERENCE.md#1` as a deliberate, accessible deviation.

---

## Conflict count and status

| Id | Topic | Status |
| --- | --- | --- |
| C1–C3 | Security and scoring claims | Resolved by definition; copy rules enforced in CI |
| C4, C9, C10, C14 | Out-of-scope or unverifiable recruiter/AI features | Not built; not claimed |
| C5, C6 | Identity and network privacy | Gated or optional; documented limits |
| C7, C8, C18, C19 | Storage and credential handling | Replaced with measured, reversible actions |
| C11, C12, C21, C22 | Data sourcing and search | Contract-level decisions, verified against live APIs |
| C13, C15, C16, C23, C24, C25 | Interaction, numbering, visuals, CSP, typography | Implementation detail chosen and documented |
| C26–C32 | Claims, certificates, sharing, email, push, refresh | Removed, relabelled or made conditional |
| C33–C34 | Global action button, impact counters | Replaced with an in-scope action; counters defined |
| C35–C39 | Salary gaps, inline assessment, copy, navigation, badge pairing | Structural decisions from the screenshots |
| C40–C46 | Welcome layout, storage actions, proxy and local-only claims, notifications, cached-listing clearing, alert frequency | Relabelled, made mutually exclusive, or replaced with an action the platform can perform |

| C47 | Measured contrast differs from the source figure | Token split; enforced by a test |

All 47 conflicts are resolved by a decision that can be implemented and tested. None is deferred
silently.
