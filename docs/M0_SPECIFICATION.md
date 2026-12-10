# IntHub Milestone M0: Product & Architecture Specification

## 0.1 Executive Summary
IntHub is designed as an offline-capable, local-first career intelligence platform for internship and early-career job discovery. The system operates entirely within the browser with IndexedDB persistence, zero mandatory account creation, and deterministic skill-based matching.

## 0.2 Design References
- Source document: "InternMatch — UI Design System & Page Architecture" (full docx reviewed)
- UI screens define: Onboarding, Dashboard, Job Board, Application Tracker, Resume Builder, Analytics, Profile, Verified Skills, Assessment Directory, Live Assessment, Settings, Job Alerts, Storage & Privacy

## 0.3 Architecture Decisions (M0)

### 0.3.1 Local-First Data Persistence
- IndexedDB via Dexie.js as primary storage
- Zero cloud database dependency for core functionality
- All candidate records persist locally; optional cloud sync requires explicit opt-in

### 0.3.2 Deterministic Matching Engine
- Skill synonym normalization (Zod-validated)
- Configurable weights (Skill: 50%, Proficiency: 20%, Role: 15%, Experience: 10%, Location: 5%)
- Explainable score breakdown (no black-box scoring)
- Versioned scoring configuration

### 0.3.3 Provider-Independent Job Discovery
- Common adapter contract: fetchJobs, normalizeJob, validateJob, getProviderMetadata
- Initially: Remotive, Arbeitnow documented sources
- Normalized Job model with stable fingerprints for deduplication

### 0.3.4 Versioned Backup/Restore
- JSON format with `format`, `schemaVersion`, `exportedAt`, `data` fields
- Schema validation on import
- Duplicate detection and conflict handling
- Transactional restore

### 0.3.5 Processing Layer Architecture
- Web Workers for: Skill normalization, Job matching, Large dataset filtering, Resume keyword analysis
- UI remains responsive during computationally intensive tasks
- Safe, isolated code execution for assessments

## 0.4 Data Contracts (M0)

### 0.4.1 Job Normalized Model (Required Fields)
- `stableId`: string (fingerprint hash)
- `sourceId`: string (provider identifier)
- `sourceJobId`: string (original provider ID)
- `title`: string
- `company`: string
- `description`: string
- `requiredSkills`: string[]
- `preferredSkills`: string[]
- `location`: string
- `workMode`: "Remote" | "Hybrid" | "Onsite"
- `employmentType`: "Internship" | "Entry-Level" | "Full-time"
- `salary`: { min?, max?, currency?, period? } | null
- `postedDate`: string
- `expiresAt?: string`
- `applyUrl`: string
- `sourceUrl`: string
- `lastFetched`: string

### 0.4.2 CandidateProfile Model
- Core personal details
- Target role preferences
- Work location preferences
- Work mode preferences
- Salary expectations

### 0.4.3 Match Score Breakdown
```typescript
interface MatchBreakdown {
  skillOverlap: number;       // 50% weight
  proficiencyAlignment: number; // 20% weight
  roleRelevance: number;     // 15% weight
  experienceAlignment: number; // 10% weight
  locationCompatibility: number; // 5% weight
  total: number;             // 0-100%
}
```

### 0.4.4 Alert Rule Model
- minMatchThreshold: number (0-100)
- onlyVerifiedSkills: boolean
- roleInclusion: string[]
- workModes: string[]
- locationFilters: string[]
- frequency: "Instant" | "Daily" | "Weekly"

### 0.4.5 Backup Format (v1)
```json
{
  "format": "inthub-backup",
  "schemaVersion": 1,
  "exportedAt": "2024-01-15T10:30:00Z",
  "data": {
    "profile": [],
    "skills": [],
    "verifiedSkills": [],
    "jobs": [],
    "applications": [],
    "resumes": [],
    "assessments": [],
    "alerts": [],
    "settings": []
  }
}
```

## 0.5 Risk Assessment (M0)

| Risk | Impact | Mitigation |
|------|--------|-----------|
| IndexedDB quota exceeded | Data loss, app failure | LRU pruning of cached_job_listings; protect applications/resumes/assessments |
| Provider API changes | Broken job normalization | Adapter contracts with Zod validation; versioned normalization |
| Schema migration failures | Corrupted local data | Additive migrations; backup before major schema changes |
| Assessment code execution security | Arbitrary code risk | Isolated Web Worker context; Web Crypto for signing; never unrestricted eval |
| Color contrast violations | Accessibility failures | Design tokens with documented contrast ratios; automated testing |

## 0.6 Acceptance Criteria (M0)
- [ ] Product requirements documented and reviewed
- [ ] Architecture diagram produced
- [ ] Domain model complete with entity definitions
- [ ] Data schema documented with IndexedDB stores
- [ ] Route map: /onboarding, /dashboard, /jobs, /tracker, /resume, /analytics, /profile, /skills, /assessments, /settings
- [ ] Component inventory initiated
- [ ] API/provider contracts defined for Remotive, Arbeitnow
- [ ] Security threat model drafted
- [ ] Testing strategy outlined
- [ ] Implementation roadmap defined (M1-M8)
