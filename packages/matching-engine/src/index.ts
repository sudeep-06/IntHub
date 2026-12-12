/**
 * @inthub/matching-engine — the single authoritative matching implementation
 * (consolidated in P8). The API feed and any future consumers import the
 * scorer from here; `apps/api/src/matching.ts` is a re-export compatibility shim.
 */
export {
  scoreJob,
  stripHtml,
  parseExpectedSalary,
  computeJobFingerprint,
  SCORING_WEIGHTS,
  type ScoredJob,
  type ScoreComponents,
  type JobMatchContext,
} from './scorer';
// Domain types live in @inthub/shared-types; this package intentionally does
// not re-export them so API consumers don't inherit that dependency edge.
