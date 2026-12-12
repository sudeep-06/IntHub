# P8 — Matching Consolidation Report

## Decision

One authoritative scorer: the P7 production scorer now lives in
`packages/matching-engine/src/scorer.ts` and is imported by the API via the
workspace dependency `@inthub/matching-engine`. `apps/api/src/matching.ts`
is a thin re-export shim (all existing imports/tests unchanged).
The previously unused CONFIG_V1/`calculateMatch` engine in the package was
**deleted** (zero consumers — verified by grep before removal); package
tests were rewritten for the canonical scorer (6 tests: legacy preservation,
caps, weights, context components, fingerprint determinism, stripHtml).

## Behavior preservation (evidence)

- Identical formulas and weights (`SCORING_WEIGHTS` 60/15/10/10/5 exported
  from the package and asserted in tests).
- All 13 API matching tests pass unchanged through the shim.
- `scoreJob` signature/context semantics identical; `jobToJson` outputs
  unchanged shapes (additive `components` from P7 retained).
- Package now exports `main/types/exports` → `src/index.ts` (tsx + tsc
  bundler resolution); unused deps (`@inthub/shared-types`, `zod`) pruned
  from the package so API consumers don't inherit stray edges.

## Fingerprint consolidation

`computeJobFingerprint` also moved into the package (single implementation);
`jobs/providers.ts` imports it (local duplicate deleted). Deterministic
sha256 of normalized company|title|location|description-lede — same values
as P7 for identical inputs (algorithm unchanged).
