export interface User {
  id: string;
  email: string;
  name: string;
  headline: string;
  location: string;
  github: string;
  linkedin: string;
  website: string;
  matchThreshold: number;
  roleTypes: string[];
  workModes: string[];
  alertsEnabled: boolean;
  createdAt: string;
}

export interface Job {
  id: string;
  source: string;
  title: string;
  company: string;
  companyLogo: string;
  location: string;
  remote: boolean;
  employmentType: string;
  salary: string;
  description: string;
  tags: string[];
  url: string;
  postedAt: string;
  score: number | null;
  matchedSkills: string[];
  missingSkills: string[];
}

export type Stage = 'saved' | 'applied' | 'interviewing' | 'offer' | 'rejected';

export interface Application {
  id: string;
  jobId: string;
  title: string;
  company: string;
  url: string;
  location: string;
  stage: Stage;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Skill {
  id: string;
  name: string;
  verified: boolean;
  createdAt: string;
}

export interface Resume {
  title: string;
  summary: string;
  bullets: string;
  updatedAt: string | null;
}

export interface Dashboard {
  kpis: { matches: number; saved: number; applied: number; interviewRate: number | null };
  topJobs: Job[];
  applications: Application[];
  skillsUsed: number;
  threshold: number;
}

export interface Analytics {
  counts: Record<Stage, number>;
  total: number;
  funnel: { stage: string; value: number }[];
  weekly: { week: string; applied: number }[];
  skillsUsed: number;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    ...init,
  });
  const text = await response.text();
  const data: unknown = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }
  return data as T;
}

function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
}

function patch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
}

function put<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'PUT', body: JSON.stringify(body) });
}

export const api = {
  me: () => request<{ user: User | null }>('/auth/me'),
  login: (email: string, password: string) => post<{ user: User }>('/auth/login', { email, password }),
  register: (name: string, email: string, password: string) =>
    post<{ user: User }>('/auth/register', { name, email, password }),
  demo: () => post<{ user: User }>('/auth/demo'),
  logout: () => post<{ ok: true }>('/auth/logout'),

  jobs: (params: { q?: string; remote?: boolean; limit?: number } = {}) => {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.remote) search.set('remote', '1');
    search.set('limit', String(params.limit ?? 60));
    return request<{ jobs: Job[]; total: number; skillsUsed: number }>(`/jobs?${search.toString()}`);
  },
  job: (id: string) => request<{ job: Job; saved: boolean }>(`/jobs/${encodeURIComponent(id)}`),
  saveJob: (id: string) => post<{ saved: boolean }>(`/jobs/${encodeURIComponent(id)}/save`),
  unsaveJob: (id: string) => request<{ saved: boolean }>(`/jobs/${encodeURIComponent(id)}/save`, { method: 'DELETE' }),
  savedJobs: () => request<{ jobs: Job[] }>('/saved'),

  applications: () => request<{ applications: Application[] }>('/applications'),
  createApplication: (jobId: string, stage?: Stage) =>
    post<{ application: Application; created: boolean }>('/applications', { jobId, stage }),
  updateApplication: (id: string, body: { stage?: Stage; notes?: string }) =>
    patch<{ application: Application }>(`/applications/${id}`, body),
  deleteApplication: (id: string) => request<{ ok: true }>(`/applications/${id}`, { method: 'DELETE' }),

  updateProfile: (body: Partial<Pick<User, 'name' | 'headline' | 'location' | 'github' | 'linkedin' | 'website'>>) =>
    put<{ user: User }>('/profile', body),

  skills: () => request<{ skills: Skill[] }>('/skills'),
  addSkill: (name: string) => post<{ skill: Skill }>('/skills', { name }),
  deleteSkill: (id: string) => request<{ ok: true }>(`/skills/${id}`, { method: 'DELETE' }),

  dashboard: () => request<Dashboard>('/dashboard'),
  analytics: () => request<Analytics>('/analytics'),

  updateSettings: (body: { matchThreshold?: number; alertsEnabled?: boolean; roleTypes?: string[]; workModes?: string[] }) =>
    put<{ user: User }>('/settings', body),

  resume: () => request<{ resume: Resume }>('/resume'),
  saveResume: (body: Pick<Resume, 'title' | 'summary' | 'bullets'>) =>
    put<{ resume: Resume }>('/resume', body),

  deleteAccount: () => request<{ ok: true }>('/auth/me', { method: 'DELETE' }),
};

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function relativeTime(iso: string): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.round((Date.now() - then) / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}
