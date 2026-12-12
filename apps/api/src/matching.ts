/**
 * Compatibility shim (P8 consolidation): the single authoritative matching
 * implementation lives in `@inthub/matching-engine` (packages/matching-engine).
 * This module re-exports it so existing imports/tests keep working unchanged.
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
} from '@inthub/matching-engine';
