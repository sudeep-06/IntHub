# P7 — Search Implementation Report

## What changed

**Relevance ordering** (`jobs/repository.ts`): FTS `ts_rank` now combines
1. text rank over the trigger-maintained `search_vector` (title/company/
   location/tags/description),
2. **+0.5 exact-phrase title boost** (`title ILIKE '%<escaped q>%'`, user
   wildcards escaped — injection-safe),
3. **+≤0.05 recency term** `0.05/(1+age_days)` (small by design: text/title
   dominate, recency only breaks near-ties),
then stable tie-breaks `posted_at DESC, id ASC`. No employer/payment
promotion exists anywhere in ordering (salary sorts are explicit user choices).

**Duplicate prevention**: ingestion now computes a deterministic
`fingerprint` (sha256 of normalized company|title|location|description-lede,
stored on upsert; employer jobs too). Feed results are deduped by fingerprint
keeping the highest-ranked copy (score path: post-sort dedupe with correct
totals; SQL paths: within-page dedupe — totals remain DB counts, documented).
Same-source identity remains the upsert key (`source:sourceId`).

**Suggestions**: `GET /jobs/suggestions?q=` → distinct company names +
distinct lowercase tags matching the prefix/substring, from real published
rows only. Wired to the search input as a `<datalist>`.

**Filters**: API already supported workplace/employment/salary-range/
experience-range/industry/skills/posted-days/location (P2); frontend now
exposes salary min/max, min-experience, skills, and location inputs
(URL-synced on blur/Enter, page resets). All filters compose server-side in
one SQL query set (FTS + indexed filters + count).

**Saved searches**: migration 0006 `saved_searches` (owner-scoped, params
jsonb sanitized to an allowlist of known filter keys with scalar bounds);
`GET/POST/DELETE /searches` (candidate-only, other users' rows invisible);
frontend save-current-filters + apply/delete chips; applying a saved search
restores URL params and local filter drafts.

**Discovery-context preservation**: job links carry the current query string;
detail panel shows a “Back to results” link restoring the exact filter/page state.
