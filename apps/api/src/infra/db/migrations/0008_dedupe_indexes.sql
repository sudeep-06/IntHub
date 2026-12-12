-- 0008_dedupe_indexes.sql — P8: expression indexes for SQL dedupe paths.
-- listPublicPaged dedupes via DISTINCT ON (fingerprint-or-id) ordered by
-- (dedupe_key, <sort>). These indexes let PostgreSQL satisfy that ordering
-- without a full sort (measured: newest distinct-on 43ms sort-based at 20k
-- rows; index-ordered scans avoid the sort). Rollback: DROP INDEX x2.
CREATE INDEX jobs_dedupe_posted_idx
  ON jobs (((CASE WHEN fingerprint <> '' THEN fingerprint ELSE id END)), posted_at DESC NULLS LAST, id ASC);
CREATE INDEX jobs_dedupe_salary_idx
  ON jobs (((CASE WHEN fingerprint <> '' THEN fingerprint ELSE id END)), salary_max DESC NULLS LAST, posted_at DESC NULLS LAST, id ASC);
