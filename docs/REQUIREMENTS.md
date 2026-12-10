# IntHub Product Requirements Document (PRD)

## Overview
IntHub is an offline-capable, browser-first internship and early-career job discovery platform. It prioritizes candidate privacy, local-first data persistence (IndexedDB), and deterministic skill-based job matching.

## Core Tenets
1. **Offline-First:** Core workflows (browsing jobs, tracking applications, editing resumes) function entirely without network access.
2. **Privacy-First:** Zero mandatory account creation. User data lives in local IndexedDB.
3. **Deterministic Matching:** Skill-based scoring derived locally; no proprietary black-box LLM scoring as source of truth.
4. **Data Portability:** Full import/export of user data via versioned JSON.

## Target User
Early-career candidates and interns seeking structured job discovery, skill verification, and application management.

## Functional Requirements
- **Job Discovery:** Fetch, normalize, and deduplicate jobs from multiple providers.
- **Skill Matching:** Calculate match scores based on skill overlap, proficiency, and experience.
- **Application Tracking:** Kanban-style pipeline (Saved, Applied, Interviewing, Offer) with drag-and-drop.
- **Resume Builder:** Dynamic editor with role-based optimization suggestions.
- **Verified Skills:** Technical assessments (code-based) to verify self-reported skills.
- **Analytics:** Derived insights on application performance and market demand.
- **Local Persistence:** Comprehensive Dexie/IndexedDB storage of all candidate data.
- **Data Portability:** Backup/Restore functionality for data integrity.

## Non-Functional Requirements
- **Performance:** Sub-100ms UI interactions (Zustand, React).
- **Security:** CSP, Zod validation, Web Crypto for local sensitive data (if any), strict URL validation.
- **Accessibility:** Keyboard-accessible components (Radix UI, shadcn/ui).
- **Offline Reliability:** Service Worker caching for static assets.
