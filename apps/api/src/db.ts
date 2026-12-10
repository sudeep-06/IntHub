import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { env } from './env';

mkdirSync(dirname(env.dbPath), { recursive: true });

export const db = new DatabaseSync(env.dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    headline TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    github TEXT NOT NULL DEFAULT '',
    linkedin TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    match_threshold INTEGER NOT NULL DEFAULT 60,
    role_types TEXT NOT NULL DEFAULT '["Internship","Full-time"]',
    work_modes TEXT NOT NULL DEFAULT '["Remote","Hybrid"]',
    alerts_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS skills (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, name)
  );

  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    title TEXT NOT NULL,
    company TEXT NOT NULL,
    company_logo TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    remote INTEGER NOT NULL DEFAULT 0,
    employment_type TEXT NOT NULL DEFAULT '',
    salary TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '[]',
    url TEXT NOT NULL,
    posted_at TEXT NOT NULL DEFAULT '',
    fetched_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS saved_jobs (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, job_id)
  );

  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id TEXT NOT NULL,
    title TEXT NOT NULL,
    company TEXT NOT NULL,
    url TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    stage TEXT NOT NULL DEFAULT 'saved',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (user_id, job_id)
  );

  CREATE TABLE IF NOT EXISTS resumes (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    bullets TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );
`);

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  headline: string;
  location: string;
  github: string;
  linkedin: string;
  website: string;
  match_threshold: number;
  role_types: string;
  work_modes: string;
  alerts_enabled: number;
  created_at: string;
}

export interface JobRow {
  id: string;
  source: string;
  source_id: string;
  title: string;
  company: string;
  company_logo: string;
  location: string;
  remote: number;
  employment_type: string;
  salary: string;
  description: string;
  tags: string;
  url: string;
  posted_at: string;
  fetched_at: string;
}

export interface ApplicationRow {
  id: string;
  user_id: string;
  job_id: string;
  title: string;
  company: string;
  url: string;
  location: string;
  stage: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ResumeRow {
  user_id: string;
  title: string;
  summary: string;
  bullets: string;
  updated_at: string;
}
