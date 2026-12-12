-- 0002_marketplace.sql — P2 core marketplace.
-- Forward-only (expand/contract). Data mappings:
--   jobs.status:        active -> published (expired/archived unchanged)
--   applications.stage: saved -> applied, interviewing -> interview, offer -> offered
-- Reverse mapping (for a documented manual downgrade): published->active,
-- interview->interviewing, offered->offer, applied->saved. Recovery primary
-- path remains backup restore (docs/MIGRATION_PLAN.md).

-- ---------------------------------------------------------------- candidates
ALTER TABLE candidate_profiles
  ADD COLUMN phone text NOT NULL DEFAULT '',
  ADD COLUMN designation text NOT NULL DEFAULT '',
  ADD COLUMN expected_salary text NOT NULL DEFAULT '',
  ADD COLUMN notice_period text NOT NULL DEFAULT '',
  ADD COLUMN photo_key text,
  ADD COLUMN profile_visibility text NOT NULL DEFAULT 'companies_only'
    CHECK (profile_visibility IN ('public', 'companies_only', 'private'));

ALTER TABLE recruiter_profiles
  ADD COLUMN phone text NOT NULL DEFAULT '';

CREATE TABLE candidate_education (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  school text NOT NULL,
  degree text NOT NULL DEFAULT '',
  field_of_study text NOT NULL DEFAULT '',
  start_year integer,
  end_year integer,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_year IS NULL OR start_year IS NULL OR end_year >= start_year)
);
CREATE INDEX candidate_education_user_idx ON candidate_education (user_id);

CREATE TABLE candidate_experience (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  company text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  start_date text NOT NULL DEFAULT '',
  end_date text NOT NULL DEFAULT '',
  is_current boolean NOT NULL DEFAULT false,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX candidate_experience_user_idx ON candidate_experience (user_id);

CREATE TABLE candidate_certifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  issuer text NOT NULL DEFAULT '',
  issue_year integer,
  credential_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX candidate_certifications_user_idx ON candidate_certifications (user_id);

-- ---------------------------------------------------------------- companies
ALTER TABLE companies
  ADD COLUMN headquarters text NOT NULL DEFAULT '',
  ADD COLUMN logo_key text,
  ADD COLUMN verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  ADD COLUMN verified_at timestamptz,
  ADD COLUMN verification_note text NOT NULL DEFAULT '';

CREATE TABLE company_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'recruiter' CHECK (role IN ('owner', 'admin', 'recruiter', 'member')),
  token_hash text NOT NULL UNIQUE,
  invited_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX company_invitations_company_idx ON company_invitations (company_id);
CREATE UNIQUE INDEX company_invitations_pending_unique
  ON company_invitations (company_id, email) WHERE status = 'pending';

-- --------------------------------------------------------------------- jobs
ALTER TABLE jobs
  ADD COLUMN department text NOT NULL DEFAULT '',
  ADD COLUMN workplace_type text NOT NULL DEFAULT '',
  ADD COLUMN salary_min integer,
  ADD COLUMN salary_max integer,
  ADD COLUMN salary_currency text NOT NULL DEFAULT '',
  ADD COLUMN experience_min_years integer,
  ADD COLUMN experience_max_years integer,
  ADD COLUMN responsibilities text NOT NULL DEFAULT '',
  ADD COLUMN qualifications text NOT NULL DEFAULT '',
  ADD COLUMN benefits text NOT NULL DEFAULT '',
  ADD COLUMN education_requirement text NOT NULL DEFAULT '',
  ADD COLUMN application_deadline timestamptz,
  ADD COLUMN vacancy_count integer NOT NULL DEFAULT 1,
  ADD COLUMN published_at timestamptz,
  ADD COLUMN closed_at timestamptz;

ALTER TABLE jobs DROP CONSTRAINT jobs_status_check;

UPDATE jobs SET status = 'published' WHERE status = 'active';
UPDATE jobs SET workplace_type = CASE WHEN remote THEN 'remote' ELSE 'onsite' END
  WHERE workplace_type = '';
UPDATE jobs SET published_at = posted_at WHERE published_at IS NULL AND status = 'published';

ALTER TABLE jobs ADD CONSTRAINT jobs_status_check
  CHECK (status IN ('draft', 'published', 'paused', 'closed', 'expired', 'archived'));

ALTER TABLE jobs ADD CONSTRAINT jobs_workplace_check
  CHECK (workplace_type IN ('', 'remote', 'hybrid', 'onsite'));
ALTER TABLE jobs ADD CONSTRAINT jobs_salary_range_check
  CHECK (salary_min IS NULL OR salary_max IS NULL OR salary_max >= salary_min);
ALTER TABLE jobs ADD CONSTRAINT jobs_experience_range_check
  CHECK (experience_min_years IS NULL OR experience_max_years IS NULL OR experience_max_years >= experience_min_years);

-- Full-text search vector. to_tsvector() is STABLE (not IMMUTABLE), so a
-- GENERATED column cannot use it; a trigger maintains the vector instead.
-- Documented path: replace with a dedicated search service later; the
-- column/query shape stays the same.
ALTER TABLE jobs ADD COLUMN search_vector tsvector;
CREATE OR REPLACE FUNCTION jobs_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    to_tsvector('english',
      coalesce(NEW.title, '') || ' ' ||
      coalesce(NEW.company_name, '') || ' ' ||
      coalesce(NEW.location, '') || ' ' ||
      coalesce(array_to_string(NEW.tags, ' '), '') || ' ' ||
      coalesce(NEW.description, ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER jobs_search_vector_trigger
  BEFORE INSERT OR UPDATE OF title, company_name, location, tags, description ON jobs
  FOR EACH ROW EXECUTE FUNCTION jobs_search_vector_update();
-- Backfill existing rows (fires the trigger via UPDATE).
UPDATE jobs SET title = title WHERE search_vector IS NULL;
CREATE INDEX jobs_search_vector_idx ON jobs USING gin (search_vector);
CREATE INDEX jobs_published_posted_idx ON jobs (status, posted_at DESC, id);
CREATE INDEX jobs_salary_idx ON jobs (salary_max);
CREATE INDEX jobs_deadline_idx ON jobs (application_deadline);

-- ------------------------------------------------------------- applications
ALTER TABLE applications
  ADD COLUMN internal_notes text NOT NULL DEFAULT '',
  ADD COLUMN cover_note text NOT NULL DEFAULT '',
  ADD COLUMN idempotency_key text UNIQUE,
  ADD COLUMN withdrawn_at timestamptz;

ALTER TABLE applications DROP CONSTRAINT applications_stage_check;

UPDATE applications SET stage = 'applied' WHERE stage = 'saved';
UPDATE applications SET stage = 'interview' WHERE stage = 'interviewing';
UPDATE applications SET stage = 'offered' WHERE stage = 'offer';
UPDATE applications SET withdrawn_at = updated_at WHERE stage = 'withdrawn';

ALTER TABLE applications ADD CONSTRAINT applications_stage_check
  CHECK (stage IN ('applied', 'under_review', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn'));

CREATE TABLE application_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  from_stage text,
  to_stage text NOT NULL,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX application_history_application_idx ON application_status_history (application_id, created_at);

-- Backfill history seed rows for existing applications (creation event).
INSERT INTO application_status_history (application_id, from_stage, to_stage, actor_user_id, created_at)
SELECT id, NULL, stage, candidate_user_id, created_at FROM applications;

-- -------------------------------------------------------------------- audit
CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity_type, entity_id);
