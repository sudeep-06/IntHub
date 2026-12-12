import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

/**
 * Drizzle schema — mirrors `migrations/0001_init.sql` exactly.
 * PostgreSQL is the authoritative store (ADR-001). SQLite from P0 is a
 * migration source only (see scripts/migrate-sqlite.ts); it is never
 * written by application code.
 */

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull().unique(),
    name: text('name').notNull().default(''),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull().default('candidate'),
    status: text('status').notNull().default('active'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    check('users_role_check', sql`${t.role} IN ('candidate', 'recruiter', 'admin')`),
    check('users_status_check', sql`${t.status} IN ('active', 'disabled')`),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** SHA-256 of the opaque cookie token. The raw token only ever exists in the cookie. */
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    ipAddress: text('ip_address').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
);

export const candidateProfiles = pgTable(
  'candidate_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    headline: text('headline').notNull().default(''),
    location: text('location').notNull().default(''),
    github: text('github').notNull().default(''),
    linkedin: text('linkedin').notNull().default(''),
    website: text('website').notNull().default(''),
    summary: text('summary').notNull().default(''),
    experienceYears: integer('experience_years').notNull().default(0),
    phone: text('phone').notNull().default(''),
    designation: text('designation').notNull().default(''),
    expectedSalary: text('expected_salary').notNull().default(''),
    noticePeriod: text('notice_period').notNull().default(''),
    photoKey: text('photo_key'),
    profileVisibility: text('profile_visibility').notNull().default('companies_only'),
    ...timestamps,
  },
  (t) => [
    check(
      'candidate_profiles_visibility_check',
      sql`${t.profileVisibility} IN ('public', 'companies_only', 'private')`,
    ),
  ],
);

export const candidateEducation = pgTable(
  'candidate_education',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    school: text('school').notNull(),
    degree: text('degree').notNull().default(''),
    fieldOfStudy: text('field_of_study').notNull().default(''),
    startYear: integer('start_year'),
    endYear: integer('end_year'),
    description: text('description').notNull().default(''),
    ...timestamps,
  },
  (t) => [index('candidate_education_user_idx').on(t.userId)],
);

export const candidateExperience = pgTable(
  'candidate_experience',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    company: text('company').notNull().default(''),
    location: text('location').notNull().default(''),
    startDate: text('start_date').notNull().default(''),
    endDate: text('end_date').notNull().default(''),
    isCurrent: boolean('is_current').notNull().default(false),
    description: text('description').notNull().default(''),
    ...timestamps,
  },
  (t) => [index('candidate_experience_user_idx').on(t.userId)],
);

export const candidateCertifications = pgTable(
  'candidate_certifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    issuer: text('issuer').notNull().default(''),
    issueYear: integer('issue_year'),
    credentialUrl: text('credential_url').notNull().default(''),
    ...timestamps,
  },
  (t) => [index('candidate_certifications_user_idx').on(t.userId)],
);

export const recruiterProfiles = pgTable('recruiter_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  headline: text('headline').notNull().default(''),
  location: text('location').notNull().default(''),
  linkedin: text('linkedin').notNull().default(''),
  website: text('website').notNull().default(''),
  phone: text('phone').notNull().default(''),
  ...timestamps,
});

/** Candidate account settings that legacy P0 kept on the users row. */
export const userSettings = pgTable('user_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  matchThreshold: integer('match_threshold').notNull().default(60),
  alertsEnabled: boolean('alerts_enabled').notNull().default(true),
  roleTypes: text('role_types').array().notNull().default(sql`ARRAY['Internship','Full-time']::text[]`),
  workModes: text('work_modes').array().notNull().default(sql`ARRAY['Remote','Hybrid']::text[]`),
  ...timestamps,
});

export const companies = pgTable(
  'companies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    website: text('website').notNull().default(''),
    logoUrl: text('logo_url').notNull().default(''),
    logoKey: text('logo_key'),
    description: text('description').notNull().default(''),
    industry: text('industry').notNull().default(''),
    size: text('size').notNull().default(''),
    location: text('location').notNull().default(''),
    headquarters: text('headquarters').notNull().default(''),
    verificationStatus: text('verification_status').notNull().default('unverified'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verificationNote: text('verification_note').notNull().default(''),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index('companies_slug_idx').on(t.slug),
    check(
      'companies_verification_check',
      sql`${t.verificationStatus} IN ('unverified', 'pending', 'verified', 'rejected')`,
    ),
  ],
);

export const companyInvitations = pgTable(
  'company_invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role').notNull().default('recruiter'),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: uuid('invited_by')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('pending'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [
    check('company_invitations_role_check', sql`${t.role} IN ('owner', 'admin', 'recruiter', 'member')`),
    check('company_invitations_status_check', sql`${t.status} IN ('pending', 'accepted', 'expired', 'revoked')`),
    index('company_invitations_company_idx').on(t.companyId),
    uniqueIndex('company_invitations_pending_unique')
      .on(t.companyId, t.email)
      .where(sql`${t.status} = 'pending'`),
  ],
);

export const companyMembers = pgTable(
  'company_members',
  {
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('member'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.companyId, t.userId] }),
    check('company_members_role_check', sql`${t.role} IN ('owner', 'admin', 'recruiter', 'member')`),
    index('company_members_user_idx').on(t.userId),
  ],
);

export const skills = pgTable('skills', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  canonicalName: text('canonical_name').notNull().unique(),
  category: text('category').notNull().default('other'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const candidateSkills = pgTable(
  'candidate_skills',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    skillId: uuid('skill_id')
      .notNull()
      .references(() => skills.id, { onDelete: 'cascade' }),
    verified: boolean('verified').notNull().default(false),
    level: integer('level'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.skillId] }), index('candidate_skills_user_idx').on(t.userId)],
);

export const jobs = pgTable(
  'jobs',
  {
    /** Legacy-compatible stable id, e.g. `remotive:2091045`, `arbeitnow:<slug>`, or a UUID for employer-posted jobs. */
    id: text('id').primaryKey(),
    source: text('source').notNull(),
    sourceId: text('source_id').notNull(),
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    companyName: text('company_name').notNull(),
    companyLogo: text('company_logo').notNull().default(''),
    location: text('location').notNull().default(''),
    remote: boolean('remote').notNull().default(false),
    employmentType: text('employment_type').notNull().default(''),
    salary: text('salary').notNull().default(''),
    description: text('description').notNull().default(''),
    tags: text('tags').array().notNull().default(sql`ARRAY[]::text[]`),
    url: text('url').notNull(),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    status: text('status').notNull().default('draft'),
    fingerprint: text('fingerprint').notNull().default(''),
    department: text('department').notNull().default(''),
    workplaceType: text('workplace_type').notNull().default(''),
    salaryMin: integer('salary_min'),
    salaryMax: integer('salary_max'),
    salaryCurrency: text('salary_currency').notNull().default(''),
    experienceMinYears: integer('experience_min_years'),
    experienceMaxYears: integer('experience_max_years'),
    responsibilities: text('responsibilities').notNull().default(''),
    qualifications: text('qualifications').notNull().default(''),
    benefits: text('benefits').notNull().default(''),
    educationRequirement: text('education_requirement').notNull().default(''),
    applicationDeadline: timestamp('application_deadline', { withTimezone: true }),
    vacancyCount: integer('vacancy_count').notNull().default(1),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    // NOTE: `search_vector tsvector` (0002, trigger-maintained) and
    // `tags_lower text[] GENERATED ... STORED` (0005) exist in SQL with GIN
    // indexes; queries reference them via sql fragments.
    // Trigger-maintained (0005); $defaultFn only satisfies insert typing —
    // the BEFORE INSERT/UPDATE trigger always overwrites this value.
    tagsLower: text('tags_lower')
      .array()
      .notNull()
      .$defaultFn(() => [] as string[]),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('jobs_source_unique').on(t.source, t.sourceId),
    check(
      'jobs_status_check',
      sql`${t.status} IN ('draft', 'published', 'paused', 'closed', 'expired', 'archived')`,
    ),
    check('jobs_workplace_check', sql`${t.workplaceType} IN ('', 'remote', 'hybrid', 'onsite')`),
    check(
      'jobs_salary_range_check',
      sql`${t.salaryMin} IS NULL OR ${t.salaryMax} IS NULL OR ${t.salaryMax} >= ${t.salaryMin}`,
    ),
    index('jobs_status_posted_idx').on(t.status, t.postedAt),
    index('jobs_company_idx').on(t.companyId),
    index('jobs_tags_gin_idx').using('gin', t.tags),
    index('jobs_published_posted_idx').on(t.status, t.postedAt, t.id),
    index('jobs_salary_idx').on(t.salaryMax),
    index('jobs_salary_sort_idx').on(t.status, sql`${t.salaryMax} DESC NULLS LAST`, sql`${t.postedAt} DESC NULLS LAST`, t.id),
    index('jobs_dedupe_posted_idx')
      .on(sql`(CASE WHEN ${t.fingerprint} <> '' THEN ${t.fingerprint} ELSE ${t.id} END)`, sql`${t.postedAt} DESC NULLS LAST`, t.id)
      .where(sql`${t.status} = 'published'`),
    index('jobs_dedupe_salary_idx')
      .on(sql`(CASE WHEN ${t.fingerprint} <> '' THEN ${t.fingerprint} ELSE ${t.id} END)`, sql`${t.salaryMax} DESC NULLS LAST`, sql`${t.postedAt} DESC NULLS LAST`, t.id)
      .where(sql`${t.status} = 'published'`),
    index('jobs_deadline_idx').on(t.applicationDeadline),
  ],
);

export const jobSkills = pgTable(
  'job_skills',
  {
    jobId: text('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    skillName: text('skill_name').notNull(),
    required: boolean('required').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.skillName] })],
);

export const savedJobs = pgTable(
  'saved_jobs',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    jobId: text('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.jobId] })],
);

export const applications = pgTable(
  'applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    candidateUserId: uuid('candidate_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    jobId: text('job_id')
      .notNull()
      .references(() => jobs.id, { onDelete: 'restrict' }),
    resumeId: uuid('resume_id').references(() => resumes.id, { onDelete: 'set null' }),
    // Snapshot of the posting at application time; survives later job edits.
    title: text('title').notNull(),
    company: text('company').notNull(),
    url: text('url').notNull(),
    location: text('location').notNull().default(''),
    stage: text('stage').notNull().default('applied'),
    notes: text('notes').notNull().default(''),
    internalNotes: text('internal_notes').notNull().default(''),
    coverNote: text('cover_note').notNull().default(''),
    idempotencyKey: text('idempotency_key').unique(),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    check(
      'applications_stage_check',
      sql`${t.stage} IN ('applied', 'under_review', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn')`,
    ),
    index('applications_candidate_idx').on(t.candidateUserId, t.stage),
    index('applications_job_idx').on(t.jobId),
    uniqueIndex('applications_candidate_job_unique')
      .on(t.candidateUserId, t.jobId)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const resumes = pgTable(
  'resumes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default(''),
    summary: text('summary').notNull().default(''),
    bullets: text('bullets').notNull().default(''),
    fileKey: text('file_key'),
    fileName: text('file_name').notNull().default(''),
    mimeType: text('mime_type').notNull().default(''),
    sizeBytes: integer('size_bytes').notNull().default(0),
    processingStatus: text('processing_status').notNull().default('ready'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    check('resumes_processing_check', sql`${t.processingStatus} IN ('pending', 'ready', 'failed')`),
    index('resumes_owner_idx').on(t.ownerUserId),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    relatedJobId: text('related_job_id').references(() => jobs.id, { onDelete: 'set null' }),
    relatedApplicationId: uuid('related_application_id').references(() => applications.id, {
      onDelete: 'set null',
    }),
    dedupeKey: text('dedupe_key'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('notifications_user_read_idx').on(t.userId, t.readAt),
    uniqueIndex('notifications_dedupe_unique').on(t.dedupeKey).where(sql`${t.dedupeKey} IS NOT NULL`),
  ],
);

export const ingestionRuns = pgTable('ingestion_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  source: text('source').notNull(),
  status: text('status').notNull().default('running'),
  fetchedCount: integer('fetched_count').notNull().default(0),
  insertedCount: integer('inserted_count').notNull().default(0),
  error: text('error').notNull().default(''),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
});

export const backgroundJobs = pgTable(
  'background_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    type: text('type').notNull(),
    payload: jsonb('payload').notNull().default(sql`'{}'::jsonb`),
    status: text('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    runAfter: timestamp('run_after', { withTimezone: true }).notNull().defaultNow(),
    lastError: text('last_error').notNull().default(''),
    requestId: text('request_id').notNull().default(''),
    idempotencyKey: text('idempotency_key').unique(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    check('background_jobs_status_check', sql`${t.status} IN ('pending', 'processing', 'done', 'failed')`),
    index('background_jobs_claim_idx').on(t.status, t.runAfter),
  ],
);

export const applicationStatusHistory = pgTable(
  'application_status_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    fromStage: text('from_stage'),
    toStage: text('to_stage').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity(),
  },
  (t) => [index('application_history_application_idx').on(t.applicationId, t.createdAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull().default(''),
    metadata: jsonb('metadata').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('audit_logs_created_idx').on(t.createdAt),
    index('audit_logs_entity_idx').on(t.entityType, t.entityId),
  ],
);

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('auth_tokens_purpose_check', sql`${t.purpose} IN ('verify_email', 'password_reset')`),
    index('auth_tokens_user_purpose_idx').on(t.userId, t.purpose),
  ],
);

export const emailDeliveries = pgTable(
  'email_deliveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    toEmail: text('to_email').notNull(),
    template: text('template').notNull(),
    subject: text('subject').notNull(),
    provider: text('provider').notNull().default(''),
    providerMessageId: text('provider_message_id').notNull().default(''),
    status: text('status').notNull().default('queued'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error').notNull().default(''),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    requestId: text('request_id').notNull().default(''),
    metadata: jsonb('metadata').notNull().default(sql`'{}'::jsonb`),
    ...timestamps,
  },
  (t) => [
    check('email_deliveries_status_check', sql`${t.status} IN ('queued', 'sent', 'failed', 'dead')`),
    index('email_deliveries_status_idx').on(t.status, t.createdAt),
    index('email_deliveries_user_idx').on(t.userId),
  ],
);

export const savedSearches = pgTable(
  'saved_searches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    params: jsonb('params').notNull().default(sql`'{}'::jsonb`),
    ...timestamps,
  },
  (t) => [index('saved_searches_user_idx').on(t.userId, t.createdAt)],
);

export const schema = {
  users,
  sessions,
  candidateProfiles,
  candidateEducation,
  candidateExperience,
  candidateCertifications,
  recruiterProfiles,
  userSettings,
  companies,
  companyMembers,
  companyInvitations,
  skills,
  candidateSkills,
  jobs,
  jobSkills,
  savedJobs,
  applications,
  applicationStatusHistory,
  resumes,
  notifications,
  ingestionRuns,
  backgroundJobs,
  auditLogs,
  authTokens,
  emailDeliveries,
  savedSearches,
};

export type UserRow = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type CandidateProfileRow = typeof candidateProfiles.$inferSelect;
export type RecruiterProfileRow = typeof recruiterProfiles.$inferSelect;
export type UserSettingsRow = typeof userSettings.$inferSelect;
export type CompanyRow = typeof companies.$inferSelect;
export type CompanyMemberRow = typeof companyMembers.$inferSelect;
export type SkillRow = typeof skills.$inferSelect;
export type JobRow = typeof jobs.$inferSelect;
export type ApplicationRow = typeof applications.$inferSelect;
export type ResumeRow = typeof resumes.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
export type BackgroundJobRow = typeof backgroundJobs.$inferSelect;
export type EducationRow = typeof candidateEducation.$inferSelect;
export type ExperienceRow = typeof candidateExperience.$inferSelect;
export type CertificationRow = typeof candidateCertifications.$inferSelect;
export type CompanyInvitationRow = typeof companyInvitations.$inferSelect;
export type ApplicationHistoryRow = typeof applicationStatusHistory.$inferSelect;
export type AuditLogRow = typeof auditLogs.$inferSelect;
export type AuthTokenRow = typeof authTokens.$inferSelect;
export type EmailDeliveryRow = typeof emailDeliveries.$inferSelect;
export type AuthTokenPurpose = 'verify_email' | 'password_reset';

export type Role = 'candidate' | 'recruiter' | 'admin';
export type ApplicationStage =
  | 'applied'
  | 'under_review'
  | 'shortlisted'
  | 'interview'
  | 'offered'
  | 'hired'
  | 'rejected'
  | 'withdrawn';
export type JobStatus = 'draft' | 'published' | 'paused' | 'closed' | 'expired' | 'archived';
export type CompanyVerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';
export type ProfileVisibility = 'public' | 'companies_only' | 'private';
