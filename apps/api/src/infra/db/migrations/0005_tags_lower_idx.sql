-- 0005_tags_lower_idx.sql — P5 measured optimization.
-- Baseline load test (20k jobs): skills-filter listing p50=128ms because the
-- EXISTS(unnest(tags) ... lower(...) IN ...) predicate cannot use the plain
-- tags GIN index and the COUNT query scans the table. A trigger-maintained
-- lowercase-tags column + GIN overlap (`&&`) makes page+count index-driven.
-- (Postgres generated columns cannot contain subqueries, hence a trigger —
-- same pattern as search_vector in 0002.)
-- Rollback: DROP INDEX jobs_tags_lower_gin_idx; DROP TRIGGER ...;
-- DROP FUNCTION jobs_tags_lower_update(); ALTER TABLE jobs DROP COLUMN tags_lower;
ALTER TABLE jobs ADD COLUMN tags_lower text[] NOT NULL DEFAULT ARRAY[]::text[];
CREATE OR REPLACE FUNCTION jobs_tags_lower_update() RETURNS trigger AS $$
BEGIN
  SELECT COALESCE(array_agg(lower(t)), ARRAY[]::text[]) INTO NEW.tags_lower
  FROM unnest(NEW.tags) AS t;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER jobs_tags_lower_trigger
  BEFORE INSERT OR UPDATE OF tags ON jobs
  FOR EACH ROW EXECUTE FUNCTION jobs_tags_lower_update();
UPDATE jobs SET tags = tags WHERE tags_lower IS NULL OR (cardinality(tags_lower) = 0 AND cardinality(tags) > 0);
CREATE INDEX jobs_tags_lower_gin_idx ON jobs USING gin (tags_lower);
