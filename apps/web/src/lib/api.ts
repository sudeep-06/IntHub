import { clearServerCache, getCachedJobs, jobsCacheKey, setCachedJobs } from '@/lib/offline-cache';

export type Role = 'candidate' | 'recruiter' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  headline: string;
  location: string;
  github: string;
  linkedin: string;
  website: string;
  phone?: string;
  designation?: string;
  summary?: string;
  experienceYears?: number;
  expectedSalary?: string;
  noticePeriod?: string;
  profileVisibility?: 'public' | 'companies_only' | 'private';
  hasPhoto?: boolean;
  emailVerified?: boolean;
  profileCompletion?: number;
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
  workplaceType: string;
  employmentType: string;
  department: string;
  salary: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  experienceMinYears: number | null;
  experienceMaxYears: number | null;
  description: string;
  responsibilities: string;
  qualifications: string;
  benefits: string;
  educationRequirement: string;
  tags: string[];
  url: string;
  postedAt: string;
  applicationDeadline: string | null;
  vacancyCount: number;
  status: string;
  companyId: string | null;
  fingerprint: string;
  requiredSkills: string[];
  preferredSkills: string[];
  score: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  components: {
    skills: number | null;
    experience: number | null;
    role: number | null;
    location: number | null;
    salary: number | null;
  };
}

export interface SavedSearch {
  id: string;
  name: string;
  params: Record<string, unknown>;
  createdAt: string;
}

export type Stage =
  | 'applied'
  | 'under_review'
  | 'shortlisted'
  | 'interview'
  | 'offered'
  | 'hired'
  | 'rejected'
  | 'withdrawn';

export interface Application {
  id: string;
  jobId: string;
  title: string;
  company: string;
  url: string;
  location: string;
  stage: Stage;
  notes: string;
  coverNote?: string;
  internalNotes?: string;
  resumeId?: string | null;
  candidateUserId?: string;
  candidateName?: string;
  candidateEmail?: string;
  withdrawnAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineEntry {
  id: string;
  fromStage: string | null;
  toStage: string;
  actorUserId: string | null;
  note: string;
  createdAt: string;
}

export interface ResumeFile {
  id: string;
  title: string;
  summary: string;
  bullets: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  processingStatus: string;
  hasFile: boolean;
  updatedAt: string;
}

export interface EducationEntry {
  id: string;
  school: string;
  degree: string;
  fieldOfStudy: string;
  startYear: number | null;
  endYear: number | null;
  description: string;
}

export interface ExperienceEntry {
  id: string;
  title: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
}

export interface CertificationEntry {
  id: string;
  name: string;
  issuer: string;
  issueYear: number | null;
  credentialUrl: string;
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
  code: string;
  constructor(status: number, message: string, code = 'UNKNOWN') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Company {
  id: string;
  name: string;
  slug: string;
  website: string;
  logoUrl: string;
  hasLogo?: boolean;
  description: string;
  industry: string;
  size: string;
  location: string;
  headquarters?: string;
  verificationStatus?: string;
  membershipRole?: string;
  createdAt: string;
}

export interface JobInput {
  companyId: string;
  title: string;
  department?: string;
  location?: string;
  remote?: boolean;
  workplaceType?: 'remote' | 'hybrid' | 'onsite';
  employmentType?: string;
  salary?: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string;
  requiredSkills?: string[];
  preferredSkills?: string[];
  experienceMinYears?: number | null;
  experienceMaxYears?: number | null;
  responsibilities?: string;
  qualifications?: string;
  benefits?: string;
  educationRequirement?: string;
  description?: string;
  tags?: string[];
  url?: string;
  applicationDeadline?: string | null;
  vacancyCount?: number;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  relatedJobId: string | null;
  relatedApplicationId: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Registered by AuthProvider: a 401 on a non-auth request means the session expired. */
let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function parseError(data: unknown, status: number): ApiError {
  if (data && typeof data === 'object' && 'error' in data) {
    const error = (data as { error: unknown }).error;
    if (typeof error === 'string') return new ApiError(status, error);
    if (error && typeof error === 'object') {
      const record = error as Record<string, unknown>;
      const message = typeof record.message === 'string' ? record.message : `Request failed with status ${status}`;
      const code = typeof record.code === 'string' ? record.code : 'UNKNOWN';
      return new ApiError(status, message, code);
    }
  }
  return new ApiError(status, `Request failed with status ${status}`);
}

/**
 * API base: empty by default (same-origin; vite proxy in dev, API-served shell
 * in Docker). Set VITE_API_URL to the API origin (e.g. https://api.<domain>)
 * for split hosting (Vercel frontend + Render API). Build-time only — public
 * by design, never a secret.
 */
const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/+$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const method = init?.method ?? 'GET';
  // Mutations invalidate the optional offline read cache (server is authoritative).
  if (method !== 'GET') void clearServerCache();
  const response = await fetch(`${API_BASE}/api/v1${path}`, {
    credentials: 'include',
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    ...init,
  });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? (JSON.parse(text) as unknown) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) {
      unauthorizedHandler?.();
    }
    throw parseError(data, response.status);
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

async function upload<T>(path: string, file: File): Promise<T> {
  void clearServerCache();
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(`${API_BASE}/api/v1${path}`, { method: 'POST', credentials: 'include', body: form });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? (JSON.parse(text) as unknown) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) unauthorizedHandler?.();
    throw parseError(data, response.status);
  }
  return data as T;
}

export interface JobsParams {
  q?: string;
  remote?: boolean;
  workplace?: string;
  employmentType?: string;
  location?: string;
  industry?: string;
  salaryMin?: number;
  salaryMax?: number;
  experienceMin?: number;
  experienceMax?: number;
  postedDays?: number;
  skills?: string;
  sort?: 'relevant' | 'newest' | 'salary_asc' | 'salary_desc';
  limit?: number;
  page?: number;
}

export const api = {
  me: () => request<{ user: User | null }>('/auth/me'),
  login: (email: string, password: string) => post<{ user: User }>('/auth/login', { email, password }),
  register: (name: string, email: string, password: string) =>
    post<{ user: User }>('/auth/register', { name, email, password }),
  demo: () => post<{ user: User }>('/auth/demo'),
  verifyEmail: (token: string) => post<{ ok: true }>('/auth/verify-email', { token }),
  resendVerification: () => post<{ ok: true }>('/auth/resend-verification'),
  forgotPassword: (email: string) => post<{ ok: true; message: string }>('/auth/forgot-password', { email }),
  resetPassword: (token: string, newPassword: string) => post<{ ok: true }>('/auth/reset-password', { token, newPassword }),
  logout: () => post<{ ok: true }>('/auth/logout'),

  jobs: async (
    params: JobsParams = {},
  ): Promise<{ jobs: Job[]; total: number; skillsUsed: number; meta?: PageMeta; fromCache?: boolean }> => {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.remote) search.set('remote', '1');
    if (params.workplace) search.set('workplace', params.workplace);
    if (params.employmentType) search.set('employmentType', params.employmentType);
    if (params.location) search.set('location', params.location);
    if (params.industry) search.set('industry', params.industry);
    if (params.salaryMin !== undefined) search.set('salaryMin', String(params.salaryMin));
    if (params.salaryMax !== undefined) search.set('salaryMax', String(params.salaryMax));
    if (params.experienceMin !== undefined) search.set('experienceMin', String(params.experienceMin));
    if (params.experienceMax !== undefined) search.set('experienceMax', String(params.experienceMax));
    if (params.postedDays) search.set('postedDays', String(params.postedDays));
    if (params.skills) search.set('skills', params.skills);
    if (params.sort) search.set('sort', params.sort);
    search.set('limit', String(params.limit ?? 60));
    if (params.page) search.set('page', String(params.page));
    const key = jobsCacheKey(params);
    try {
      const fresh = await request<{ jobs: Job[]; total: number; skillsUsed: number; meta?: PageMeta }>(
        `/jobs?${search.toString()}`,
      );
      void setCachedJobs(key, fresh);
      return fresh;
    } catch (error) {
      // Offline read-through: only network failures fall back to the cache.
      // HTTP errors (auth, validation) always surface to the caller.
      if (error instanceof ApiError) throw error;
      const cached = await getCachedJobs(key);
      if (cached) return { ...(cached as { jobs: Job[]; total: number; skillsUsed: number }), fromCache: true };
      throw error;
    }
  },
  job: (id: string) => request<{ job: Job; saved: boolean }>(`/jobs/${encodeURIComponent(id)}`),
  suggestions: (q: string) =>
    request<{ companies: string[]; skills: string[] }>(`/jobs/suggestions?q=${encodeURIComponent(q)}`),
  savedSearches: () => request<{ searches: SavedSearch[] }>('/searches'),
  saveSearch: (name: string, params: Record<string, unknown>) =>
    post<{ search: SavedSearch }>('/searches', { name, params }),
  deleteSearch: (id: string) => request<{ ok: true }>(`/searches/${id}`, { method: 'DELETE' }),
  saveJob: (id: string) => post<{ saved: boolean }>(`/jobs/${encodeURIComponent(id)}/save`),
  unsaveJob: (id: string) => request<{ saved: boolean }>(`/jobs/${encodeURIComponent(id)}/save`, { method: 'DELETE' }),
  savedJobs: (params: { page?: number; limit?: number } = {}) => {
    const search = new URLSearchParams();
    search.set('page', String(params.page ?? 1));
    search.set('limit', String(params.limit ?? 20));
    return request<{ jobs: Job[]; meta: PageMeta }>(`/saved?${search.toString()}`);
  },

  applications: () => request<{ applications: Application[] }>('/applications'),
  createApplication: (
    jobId: string,
    opts: { resumeId?: string; coverNote?: string; idempotencyKey?: string } = {},
  ) =>
    post<{ application: Application; created: boolean }>('/applications', {
      jobId,
      resumeId: opts.resumeId,
      coverNote: opts.coverNote,
      idempotencyKey: opts.idempotencyKey ?? `apply-${jobId}-${Date.now()}`,
    }),
  updateApplication: (
    id: string,
    body: { stage?: Stage; notes?: string; internalNotes?: string; coverNote?: string; resumeId?: string | null },
  ) => patch<{ application: Application }>(`/applications/${id}`, body),
  withdrawApplication: (id: string) => post<{ application: Application }>(`/applications/${id}/withdraw`),
  applicationTimeline: (id: string) => request<{ timeline: TimelineEntry[] }>(`/applications/${id}/timeline`),
  deleteApplication: (id: string) => request<{ ok: true }>(`/applications/${id}`, { method: 'DELETE' }),

  candidateMe: () => request<{ user: User }>('/candidates/me'),
  updateProfile: (
    body: Partial<
      Pick<
        User,
        | 'name' | 'headline' | 'location' | 'github' | 'linkedin' | 'website'
        | 'phone' | 'designation' | 'summary' | 'experienceYears'
        | 'expectedSalary' | 'noticePeriod' | 'profileVisibility'
      >
    >,
  ) => put<{ user: User }>('/candidates/me', body),
  uploadPhoto: (file: File) => upload<{ user: User }>('/candidates/me/photo', file),
  education: () => request<{ education: EducationEntry[] }>('/candidates/me/education'),
  addEducation: (body: Omit<EducationEntry, 'id'>) => post<{ education: EducationEntry }>('/candidates/me/education', body),
  deleteEducation: (id: string) => request<{ ok: true }>(`/candidates/me/education/${id}`, { method: 'DELETE' }),
  experience: () => request<{ experience: ExperienceEntry[] }>('/candidates/me/experience'),
  addExperience: (body: Omit<ExperienceEntry, 'id'>) => post<{ experience: ExperienceEntry }>('/candidates/me/experience', body),
  deleteExperience: (id: string) => request<{ ok: true }>(`/candidates/me/experience/${id}`, { method: 'DELETE' }),
  certifications: () => request<{ certifications: CertificationEntry[] }>('/candidates/me/certifications'),
  addCertification: (body: Omit<CertificationEntry, 'id'>) =>
    post<{ certification: CertificationEntry }>('/candidates/me/certifications', body),
  deleteCertification: (id: string) => request<{ ok: true }>(`/candidates/me/certifications/${id}`, { method: 'DELETE' }),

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
  resumes: () => request<{ resumes: ResumeFile[] }>('/resumes'),
  uploadResume: (file: File) => upload<{ resume: ResumeFile }>('/resumes/file', file),
  resumeDownloadUrl: async (id: string): Promise<string> => {
    const result = await post<{ url: string }>(`/resumes/${id}/download-token`);
    return result.url;
  },
  deleteResume: (id: string) => request<{ ok: true }>(`/resumes/${id}`, { method: 'DELETE' }),

  deleteAccount: () => request<{ ok: true }>('/auth/me', { method: 'DELETE' }),

  // Companies / recruiter workspace
  companies: () => request<{ companies: Company[] }>('/companies'),
  createCompany: (body: {
    name: string; website?: string; industry?: string; location?: string;
    headquarters?: string; description?: string; size?: string;
  }) => post<{ company: Company }>('/companies', body),
  company: (id: string) => request<{ company: Company }>(`/companies/${id}`),
  updateCompany: (id: string, body: Partial<Company>) => patch<{ company: Company }>(`/companies/${id}`, body),
  uploadCompanyLogo: (id: string, file: File) => upload<{ company: Company }>(`/companies/${id}/logo`, file),
  companyLogoUrl: (id: string) => `${API_BASE}/api/v1/companies/${id}/logo`,
  requestCompanyVerification: (id: string) => post<{ company: Company }>(`/companies/${id}/verification-request`),
  companyMembers: (id: string) => request<{ members: Array<{ userId: string; role: string }> }>(`/companies/${id}/members`),
  companyInvitations: (id: string) =>
    request<{ invitations: Array<{ id: string; email: string; role: string; status: string; expiresAt: string }> }>(
      `/companies/${id}/invitations`,
    ),
  inviteToCompany: (id: string, body: { email: string; role?: string }) =>
    post<{ invitation: { id: string; email: string }; inviteToken: string }>(`/companies/${id}/invitations`, body),
  revokeInvitation: (companyId: string, invitationId: string) =>
    request<{ ok: true }>(`/companies/${companyId}/invitations/${invitationId}`, { method: 'DELETE' }),
  acceptInvitation: (token: string) => post<{ ok: true; companyId: string }>('/companies/invitations/accept', { token }),

  createJob: (body: JobInput) => post<{ job: Job }>('/jobs', body),
  updateJob: (id: string, body: Partial<JobInput>) => patch<{ job: Job }>(`/jobs/${id}`, body),
  myJobs: (companyId: string, status?: string) =>
    request<{ jobs: Job[] }>(`/jobs/mine?companyId=${encodeURIComponent(companyId)}${status ? `&status=${status}` : ''}`),
  publishJob: (id: string) => post<{ job: Job }>(`/jobs/${id}/publish`),
  pauseJob: (id: string) => post<{ job: Job }>(`/jobs/${id}/pause`),
  reopenJob: (id: string) => post<{ job: Job }>(`/jobs/${id}/reopen`),
  closeJob: (id: string) => post<{ job: Job }>(`/jobs/${id}/close`),
  archiveJob: (id: string) => post<{ job: Job }>(`/jobs/${id}/archive`),

  recruiterApplications: (params: { stage?: Stage; q?: string; sort?: 'newest' | 'oldest' } = {}) => {
    const search = new URLSearchParams();
    if (params.stage) search.set('stage', params.stage);
    if (params.q) search.set('q', params.q);
    if (params.sort) search.set('sort', params.sort);
    const qs = search.toString();
    return request<{ applications: Application[] }>(`/recruiters/applications${qs ? `?${qs}` : ''}`);
  },
  candidateProfile: (userId: string) => request<{ candidate: Record<string, unknown> }>(`/candidates/${userId}`),

  notifications: (unread?: boolean) =>
    request<{ notifications: AppNotification[]; unreadCount: number }>(
      `/notifications${unread ? '?unread=true' : ''}`,
    ),
  markNotificationRead: (id: string) => patch<{ ok: true }>(`/notifications/${id}/read`, {}),
  markAllNotificationsRead: () => post<{ ok: true }>('/notifications/read-all'),

  // Administration (P1)
  adminUsers: (params: { page?: number; limit?: number; role?: Role; q?: string } = {}) => {
    const search = new URLSearchParams();
    search.set('page', String(params.page ?? 1));
    search.set('limit', String(params.limit ?? 50));
    if (params.role) search.set('role', params.role);
    if (params.q) search.set('q', params.q);
    return request<{ users: Array<Record<string, unknown>>; meta: PageMeta }>(`/admin/users?${search.toString()}`);
  },
  adminSetUser: (id: string, body: { role?: Role; status?: 'active' | 'disabled' }) =>
    patch<{ user: Record<string, unknown> }>(`/admin/users/${id}`, body),
  adminStats: () =>
    request<{ users: number; usersByRole: Record<string, number>; jobs: number; applications: number; companies: number; pendingBackgroundJobs: number }>('/admin/stats'),
  adminCompanies: (params: { page?: number; limit?: number; verificationStatus?: string } = {}) => {
    const search = new URLSearchParams();
    search.set('page', String(params.page ?? 1));
    search.set('limit', String(params.limit ?? 20));
    if (params.verificationStatus) search.set('verificationStatus', params.verificationStatus);
    return request<{ companies: Company[]; meta: PageMeta }>(`/admin/companies?${search.toString()}`);
  },
  adminVerifyCompany: (id: string, body: { status: 'verified' | 'rejected' | 'unverified'; note?: string }) =>
    patch<{ company: Company }>(`/admin/companies/${id}/verification`, body),
  adminJobs: (params: { page?: number; limit?: number; status?: string; q?: string } = {}) => {
    const search = new URLSearchParams();
    search.set('page', String(params.page ?? 1));
    search.set('limit', String(params.limit ?? 20));
    if (params.status) search.set('status', params.status);
    if (params.q) search.set('q', params.q);
    return request<{ jobs: Job[]; meta: PageMeta }>(`/admin/jobs?${search.toString()}`);
  },
  adminModerateJob: (id: string, action: 'archive' | 'close' | 'publish' | 'pause') =>
    patch<{ job: Job }>(`/admin/jobs/${id}/moderate`, { action }),
  adminIntegrationsHealth: () =>
    request<{ email: { provider: string; configured: boolean; deliveriesByStatus: Record<string, number> }; storage: { kind: string }; queue: { byStatus: Record<string, number>; failedJobs: number } }>('/admin/integrations/health'),
  adminEmailDeliveries: (params: { page?: number; limit?: number; status?: string } = {}) => {
    const search = new URLSearchParams();
    search.set('page', String(params.page ?? 1));
    search.set('limit', String(params.limit ?? 20));
    if (params.status) search.set('status', params.status);
    return request<{ deliveries: Array<Record<string, unknown>>; meta: PageMeta }>(`/admin/email-deliveries?${search.toString()}`);
  },
  adminBackgroundJobs: (params: { page?: number; limit?: number; status?: string; type?: string } = {}) => {
    const search = new URLSearchParams();
    search.set('page', String(params.page ?? 1));
    search.set('limit', String(params.limit ?? 20));
    if (params.status) search.set('status', params.status);
    if (params.type) search.set('type', params.type);
    return request<{ jobs: Array<Record<string, unknown>>; meta: PageMeta }>(`/admin/background-jobs?${search.toString()}`);
  },
  adminRetryBackgroundJob: (id: string) => post<{ ok: true }>('/admin/background-jobs/' + id + '/retry'),
  adminAuditLogs: (params: { page?: number; limit?: number } = {}) =>
    request<{
      logs: Array<{ id: string; actorUserId: string | null; action: string; entityType: string; entityId: string; createdAt: string }>;
      meta: PageMeta;
    }>(`/admin/audit-logs?page=${params.page ?? 1}&limit=${params.limit ?? 20}`),
};

/** Only http(s) URLs may be rendered as external links (blocks javascript:/data:). */
export function safeExternalUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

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
