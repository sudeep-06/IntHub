-- 0007_history_seq.sql — P8: deterministic application timeline ordering.
-- Timestamp ties made history order nondeterministic under concurrent writes;
-- a monotonic identity sequence gives a total order matching insertion order.
-- Rollback: ALTER TABLE application_status_history DROP COLUMN seq; (order
-- falls back to created_at; no data change).
ALTER TABLE application_status_history ADD COLUMN seq bigint GENERATED ALWAYS AS IDENTITY;
CREATE INDEX application_history_seq_idx ON application_status_history (application_id, seq);
