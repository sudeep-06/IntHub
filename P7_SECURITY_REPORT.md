# P7 — Security Report (search/matching-focused)

## New surface review

- **Saved searches**: owner-scoped CRUD (`requireCandidate`); cross-user
  delete → 404, list isolation tested. Params sanitized to a key allowlist
  with scalar bounds (unknown/nested keys dropped — tested); no SQL built
  from stored params (they re-enter the normal validated query path).
- **Suggestions**: public, read-only, literal-bound ILIKE patterns over
  published rows only; no candidate data; query length capped (80).
- **Relevance boost**: user query is a bound parameter with LIKE wildcards
  escaped (`%_\\` → `\\%` etc.) — injection-safe; FTS remains bound
  `plainto_tsquery` parameters (P5 probes still pass).
- **Matching context**: scoring reads only the caller's own profile fields;
  `components` expose no other user's data; required/preferred skill lists
  are employer-published job data (public with the listing).
- **Fingerprint dedupe**: hash of public listing fields only; no user data.

## Carried posture (re-verified by full regression)

AuthN/RBAC/IDOR suites, CSRF origin guard, CORS allowlist, signed-URL
expiry, upload validation, rate limiting, audit logging, dependency audit
clean — all green in the P7 final regression (API 120, web 23). No new
secrets introduced; no listing/candidate data fabricated (benchmark seeds
lived only in the disposable test DB and were truncated).
