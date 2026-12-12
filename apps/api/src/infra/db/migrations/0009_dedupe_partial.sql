-- 0009_dedupe_partial.sql — P8 follow-up to 0008.
-- Public-feed dedupe queries always filter status='published'; partial
-- indexes let PostgreSQL use index-only scans for both the DISTINCT ON page
-- queries and the GROUP BY dedupe counts (measured count: 70ms heap seq
-- scan -> ~14ms and falling with index-only plans at 20k rows).
-- Rollback: drop partial indexes, recreate the 0008 full indexes.
DROP INDEX jobs_dedupe_posted_idx;
DROP INDEX jobs_dedupe_salary_idx;
CREATE INDEX jobs_dedupe_posted_idx
  ON jobs (((CASE WHEN fingerprint <> '' THEN fingerprint ELSE id END)), posted_at DESC NULLS LAST, id ASC)
  WHERE status = 'published';
CREATE INDEX jobs_dedupe_salary_idx
  ON jobs (((CASE WHEN fingerprint <> '' THEN fingerprint ELSE id END)), salary_max DESC NULLS LAST, posted_at DESC NULLS LAST, id ASC)
  WHERE status = 'published';
