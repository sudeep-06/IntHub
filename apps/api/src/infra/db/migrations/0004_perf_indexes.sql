-- 0004_perf_indexes.sql — P5 measured optimization.
-- Baseline EXPLAIN ANALYZE on 20k seeded jobs showed salary-sorted listing
-- seq-scanning + top-N sorting all matching rows (~14ms, growing with table),
-- while FTS/skills/newest paths were already indexed (<10ms). This composite
-- index lets PostgreSQL satisfy ORDER BY salary_max DESC NULLS LAST,
-- posted_at DESC, id ASC for published jobs directly from the index.
-- Rollback: DROP INDEX jobs_salary_sort_idx; (no data change).
CREATE INDEX jobs_salary_sort_idx
  ON jobs (status, salary_max DESC NULLS LAST, posted_at DESC NULLS LAST, id ASC);
