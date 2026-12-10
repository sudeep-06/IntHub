# IntHub Database Schema (IndexedDB / Dexie)

## Overview
All persistence is local-first using IndexedDB. Dexie.js is used as the interface for transaction management and schema versioning.

## Stores

### 1. `profile`
Candidate personal details and preferences.
```typescript
{
  id: "current", // Singleton record
  name: string,
  email: string,
  avatar: string | null,
  enrolled: boolean,
  careerStatus: string,
  targetRoles: string[],
  locations: string[],
  socialLinks: {
    github?: string,
    linkedin?: string,
    portfolio?: string
  },
  completeness: number,
  updatedAt: string (ISO-8601)
}
```

### 2. `skills`
Self-reported skills.
```typescript
{
  id: string (UUID),
  name: string,
  category: string,
  proficiency: "Beginner" | "Intermediate" | "Advanced" | "Expert",
  yearsOfExperience: number,
  updatedAt: string
}
```

### 3. `verifiedSkills`
Skills verified through assessments.
```typescript
{
  id: string,
  skillId: string,
  score: number,
  tier: string,
  verifiedAt: string,
  credentialHash: string (local cryptographic signature)
}
```

### 4. `jobs`
Cached job listings from providers.
```typescript
{
  id: string, // Stable fingerprint
  sourceId: string,
  sourceJobId: string,
  title: string,
  company: string,
  description: string,
  requiredSkills: string[],
  preferredSkills: string[],
  location: string,
  workMode: "Remote" | "Hybrid" | "Onsite",
  employmentType: "Internship" | "Entry-Level" | "Full-time",
  salary: {
    min?: number,
    max?: number,
    currency: string,
    period: string
  } | null,
  postedDate: string,
  applyUrl: string,
  sourceUrl: string,
  matchScore: number,
  lastFetched: string
}
```

### 5. `applications`
Active recruitment pipeline records.
```typescript
{
  id: string,
  jobId: string,
  status: "Saved" | "Applied" | "Interviewing" | "Offer",
  resumeVersionId: string,
  interviewDate?: string,
  notes: string,
  appliedDate?: string,
  history: Array<{
    status: string,
    timestamp: string
  }>
}
```

### 6. `resumes`
Resume versions and content.
```typescript
{
  id: string,
  title: string,
  content: object (TipTap JSON or specialized structure),
  versionTag: string,
  isDefault: boolean,
  updatedAt: string
}
```

### 7. `assessments`
Assessment catalog and history.
```typescript
{
  id: string,
  title: string,
  difficulty: "Beginner" | "Intermediate" | "Advanced",
  category: string,
  duration: number (minutes),
  attempts: Array<{
    score: number,
    timestamp: string,
    pass: boolean
  }>
}
```

### 8. `alerts`
Configured job alerts.
```typescript
{
  id: string,
  minMatchThreshold: number,
  onlyVerified: boolean,
  roleInclusion: string[],
  workModes: string[],
  frequency: "Instant" | "Daily" | "Weekly",
  isActive: boolean
}
```

### 9. `settings`
Local application preferences.
```typescript
{
  id: "global",
  theme: "light" | "dark" | "system",
  matchingSensitivity: number (default 80),
  autoArchiveApplied: boolean,
  privacy: {
    zeroTelemetry: boolean,
    proxyLiveRequests: boolean
  }
}
```

## Schema Versioning (Dexie)
Initial version: `v1`.
Migration strategy: Additive-only where possible. Complex migrations require background workers to re-calculate scores if algorithm versions change.
