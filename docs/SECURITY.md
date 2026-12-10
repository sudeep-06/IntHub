# IntHub — Security & Privacy (M0)

Version 1.0 · Threat model, controls, and the exact limits of what IntHub can claim.

## 1. Assets

| Asset | Where it lives | Why it matters |
| --- | --- | --- |
| Profile identity, contact data, links | IndexedDB `profile` | Personal data; user may not want it public |
| Education, experience, resume text | `profile`, `resumes`, `resumeVersions` | Candid, sometimes sensitive details |
| Application pipeline, notes, interview dates | `applications` | Reveals job search activity |
| Assessment source and scores | `assessmentAttempts`, `verifiedSkills` | Integrity of the "verified" label |
| Preferences, network mode, proxy URL | `settings` | Could reveal a privacy setup |
| Signing key | IndexedDB as a `CryptoKey` | Tamper evidence for local receipts |
| Service worker cache | Cache Storage | Must never contain user data |

## 2. Trust boundaries

1. **Browser ↔ job providers.** Provider JSON and HTML are untrusted input.
2. **Browser ↔ optional proxy.** The proxy operator is an additional party.
3. **Imported backup file.** Untrusted, user-supplied, may be hand-edited or hostile.
4. **Candidate-authored code in an assessment.** Untrusted code executed on the same device.
5. **App ↔ third-party dependencies.** Build-time trust; supply-chain risk.
6. **App ↔ other browser contexts.** Extensions, other tabs, other local users.

## 3. Threat model

| # | Threat | Vector | Impact | Mitigation | Residual |
| --- | --- | --- | --- | --- | --- |
| T1 | Stored XSS via job description | Provider HTML rendered in the detail panel | Session takeover, data theft | Sanitize at the boundary with a strict allowlist; never `dangerouslySetInnerHTML` with unsanitized data; CSP `script-src 'self'` blocks inline handlers; a render test feeds 12 XSS payloads | A new sanitizer bypass could exist |
| T2 | DOM XSS via URL parameters | `?q=`, `:jobId` | Script injection | Only render through React text nodes; no `innerHTML` from URL data; `jobId` validated against the DB | None known |
| T3 | Malicious import file | 25 MB JSON crafted to pollute objects or inject markup | Prototype pollution, XSS, data loss | Zod validation per record, unknown keys stripped, `__proto__`/`constructor` rejected, no `Object.assign` of untrusted keys, single transaction, size cap | A validator gap could admit bad data that is still escaped on render |
| T4 | Malicious resume content pasted from another site | HTML paste into Tiptap | Stored XSS | Paste sanitizer (same allowlist), no `style`/`class`/event attributes, links re-validated | — |
| T5 | Hostile assessment code | User or imported attempt runs code | Data theft, network exfiltration, device abuse | Sandboxed iframe with an opaque origin (`sandbox="allow-scripts"`, no `allow-same-origin`), its own CSP `default-src 'none'; script-src 'unsafe-eval'; connect-src 'none'`, no storage, no DOM access to the app, parent-enforced timeout, iframe removed after the run, only validated results cross `postMessage` | Not a hard security boundary against a determined local attacker |
| T6 | Open redirect / unsafe outbound link | `applyUrl` from a provider, user links | Phishing via trusted UI | https-only, length cap, host shown next to the link, `rel="noopener noreferrer nofollow"`, no `target` reuse, no `javascript:`/`data:` scheme ever | A provider may link to a bad employer site |
| T7 | Sync-button phishing | Fake OAuth UI | Credential theft | No OAuth UI is rendered in v1; see `SPEC_CONFLICTS.md#c5` | — |
| T8 | Secret leakage in the bundle | Build config | Compromised provider quota | No provider keys exist; proxy config is host-side; `import.meta.env` values are audited in CI grep | — |
| T9 | Telemetry leak | Analytics SDK, error tracker | Behaviour disclosure | No analytics or error-reporting SDK; local logging only; CI check for known tracker domains | — |
| T10 | IP disclosure to providers | Direct `fetch` | Correlates a candidate's device with job queries | Documented plainly; optional proxy; `localOnlyMode` blocks all outbound calls; no image/logo requests by default | Direct mode reveals the IP — stated, not hidden |
| T11 | IndexedDB read by another origin or extension | Same-browser attacker | Data theft | Origin isolation; no `document.domain` use; no third-party scripts; CSP blocks unknown origins | A malicious extension with host permissions can read page storage |
| T12 | Data loss on browser eviction | Storage pressure, "clear site data" | Lost applications and resumes | `navigator.storage.persist()`, usage warnings, export prompt, documented backup | Browser can still evict |
| T13 | Quota abuse / write loop | Bug or hostile script | Frozen UI | Capped batches, abort on `QuotaExceededError`, eviction policy limited to job cache | — |
| T14 | Supply-chain compromise | Malicious package update | Arbitrary code in the app | pnpm lockfile, pinned versions, `pnpm audit` in CI, minimal dependency set, no postinstall scripts allowed, Dependabot-style review | A compromised well-known package before review |
| T15 | Tampering with the "verified" label | DevTools edits to IndexedDB | False claim of skill | ECDSA receipt per verified record, checked on read, shown as "integrity check failed" when invalid | The key lives on the same device; a determined owner can re-sign |
| T16 | CSRF against the proxy | Any site calling the proxy | Quota abuse, cost | Same-origin only, allowlisted upstreams, no credentials, edge rate limit, `Vary: Origin` | Public endpoint can still be hit directly, rate-limited |
| T17 | Cache poisoning | Service worker cache | Serving old or injected assets | Precache only content-hashed build output; no runtime caching of HTML responses from providers; `skipWaiting` off during a session | — |

<a id="4"></a>
## 4. Content Security Policy

Served as an HTTP header (Vercel `headers`, with a Vite dev middleware equivalent):

```
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self';
connect-src 'self' https://remotive.com https://www.arbeitnow.com;
worker-src 'self' blob:;
frame-src 'self';
child-src 'none';
object-src 'none';
base-uri 'self';
form-action 'self';
frame-ancestors 'none';
manifest-src 'self';
media-src 'none';
upgrade-insecure-requests
```

Notes and limits:

- **No `unsafe-eval` in the app document.** Monaco is loaded with syntax highlighting and its own
  workers. If the TypeScript language service needs `unsafe-eval` (to be measured in M1), IntHub drops
  TS IntelliSense instead of weakening the policy; transpiling for assessments happens inside the
  runner document, which has its own policy.
- `style-src 'unsafe-inline'` is required by Monaco and Radix inline styles. It permits style
  injection, not script execution; the risk is layout spoofing inside the app, accepted and recorded.
- `frame-src 'self'` allows exactly one frame: `/assessment-runner.html`, which ships with its own
  header: `Content-Security-Policy: default-src 'none'; script-src 'unsafe-eval'; connect-src 'none'; base-uri 'none'; form-action 'none'`. It is loaded with `sandbox="allow-scripts"` (opaque origin).
- When a user configures a proxy, `connect-src` gains exactly that origin after validation; the policy
  is generated at runtime by a meta tag? No — IntHub ships two header variants (direct, proxy-enabled)
  and picks one at deploy time. A runtime meta tag would only ever narrow the header policy.
- `img-src` excludes `https:` on purpose: no remote images by default. Company logos, when the user
  opts in, are loaded with `referrerPolicy="no-referrer"` and require adding their host at build time
  for the known provider logo domains.

Other headers: `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`,
`Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`,
`Cross-Origin-Opener-Policy: same-origin`, `Cache-Control: no-store` for `index.html`.
COEP is **not** enabled: it would block provider responses that lack CORP headers.

<a id="5"></a>
## 5. Assessment execution — what isolation really gives

Design: the runner is a static page (`/assessment-runner.html`) loaded in
`<iframe sandbox="allow-scripts">`. Because `allow-same-origin` is absent, the frame has an **opaque
origin**: it cannot read the parent DOM, IndexedDB, localStorage, cookies or the app's `CryptoKey`.
Its CSP allows `unsafe-eval` (needed to run the submitted source) and forbids network and all
resource loads. The parent sends `{ source, testsSource, timeoutMs }` by `postMessage`, the runner
evaluates the transpiled candidate code plus the fixed test module, and posts back
`TestRunResult[]`. The parent validates the message shape, applies a wall-clock timeout and removes
the iframe.

Verified properties:

- No access to app storage, cookies or DOM from candidate code.
- No network from the runner (CSP `connect-src 'none'`, no `src`/`href` loads).
- Runaway code is stopped by removing the frame; the app thread stays responsive.
- The test suite is fixed and read-only; the score is computed from its results only.

**Not** provided, and therefore not claimed: protection against a compromised browser, a malicious
extension, a platform exploit that escapes the sandbox, or the candidate reading the test source in
DevTools. Tests are not secrets; the score is not a trusted credential. See §6.

<a id="6"></a>
## 6. Verification, cryptography, honest wording

- On first run, IntHub generates an ECDSA P-256 key pair with Web Crypto. The private key is created
  `extractable: false` and stored as a structured-cloned `CryptoKey` in `metadata`. Where cloning a
  `CryptoKey` fails, IntHub stores no key and marks records "local record (no receipt)".
- Each `VerifiedSkill` carries a signature over a canonical JSON payload. On read, IntHub verifies it.
  A failure shows "integrity check failed" and the record stops affecting matching.
- **What this proves:** the record was written by this browser profile and has not been casually
  edited or corrupted. **What it does not prove:** that a third party should trust it. There is no
  issuer, no revocation, no remote attestation. The UI says "Verified on this device".
- No encryption at rest is implemented or claimed. IndexedDB is readable by any script running on the
  origin and by a local user with device access. A passphrase-protected export is listed as a
  possible later addition, not a v1 feature.
- No key export ("Download keys") is offered: exporting a signing key would let anyone mint badges.

## 7. Privacy claims policy

Allowed (each is verifiable):

- "Your data stays in this browser."
- "No account is required."
- "No analytics, no trackers."
- "Works offline after the first visit."
- "Job searches go directly to Remotive and Arbeitnow. Their servers see your IP address."
- "Verified means verified on this device."

Not allowed anywhere in copy, docs, screenshots or metadata:

- "100% encrypted", "end-to-end encrypted", "zero-knowledge", "secure by design".
- "Anonymous", "untraceable", "hides your identity", "no one can see your data".
- "AI-powered", "AI fit score", "percentile", "top 2 %", "probability of being hired".
- "Official credential", "verified by employers", "tamper-proof".
- "Unlimited storage" or any fixed browser quota figure.

A CI check greps the built app for the banned phrases.

## 8. Input validation rules

| Boundary | Rule |
| --- | --- |
| Provider JSON | Provider Zod schema, then `JobSchema`; unknown fields stripped; array caps (3000 jobs/page) |
| HTML | Allowlist sanitizer; length caps; `href` scheme allowlist |
| User text | Length caps per field (notes 5 000, bullet 500, title 120); trimmed; rendered as text |
| URLs | `https:` only, `URL` parse, host required, no credentials in URL, length ≤ 2 048; `mailto:` allowed only in `links` types that expect it |
| Import | Full backup schema, key allowlist, prototype-safe merge, size ≤ 25 MB, transaction |
| Message from runner | `postMessage` schema, `event.source` checked, results length ≤ 200 |
| Query params | Schema per route, invalid values fall back to defaults and are not echoed |
| File upload (avatar) | `image/png|jpeg|webp`, ≤ 256 kB, re-encoded through `createImageBitmap` + canvas, EXIF stripped |

## 9. Dependencies

- Runtime dependencies are limited to: React, React Router, Zustand, TanStack Query, Dexie, Zod,
  Tailwind, Radix primitives, Lucide, Recharts, dnd-kit, Tiptap, Monaco, Workbox. Anything else needs
  a written justification in the PR.
- `pnpm-lock.yaml` is committed; CI installs with `--frozen-lockfile`.
- `pnpm audit --prod` and a license check run in CI; a high-severity finding blocks the merge.
- `ignore-scripts=true` in `.npmrc` for the workspace; the two packages that legitimately need a
  build step are allowlisted with a comment.
- No CDN at runtime: no fonts, no icons, no scripts.

## 10. Logging

- Local only, ring buffer of 500 entries plus `activityLogs`.
- Allowed fields: timestamp, event type, code, entity id, duration, byte count, count.
- Never logged: resume text, notes, contact data, search query strings, full URLs, provider bodies.
- Export includes logs only on request, and the export screen states that.

<a id="11"></a>
## 11. Known limitations (published in the docs and the privacy screen)

1. Data is not encrypted at rest.
2. Any script that runs on this origin can read the database — hence no third-party scripts.
3. A malicious browser extension can read page data.
4. Direct provider calls reveal the user's IP and search terms to that provider.
5. The optional proxy moves the disclosure to the proxy operator and does not make the user anonymous.
6. Assessment results are self-attested local evidence.
7. Browser storage can be cleared by the user, the browser or the OS; backups are the only recovery.
