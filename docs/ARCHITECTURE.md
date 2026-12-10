# IntHub System Architecture

## Overview
IntHub is structured into independently testable layers following clean architecture principles.

```
┌─────────────────────────────────────────────────────────────┐
│                    Presentation Layer                       │
│  (React Router, Pages, shadcn/ui Components, Tailwind CSS)  │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                    Application Layer                        │
│       (Domain Use Cases: SearchJobs, CalculateMatch, etc.)  │
└──────────────────────────────┬──────────────────────────────┘
                               │
            ┌──────────────────┴──────────────────┐
            ▼                                     ▼
┌───────────────────────┐             ┌───────────────────────┐
│     Domain Layer      │             │  Integration Layer    │
│ (Entities & Rules)    │             │ (Job Providers & API) │
└───────────────────────┘             └───────────────────────┘
            │                                     │
            └──────────────────┬──────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                    Persistence Layer                        │
│                (Dexie / IndexedDB Stores)                   │
└─────────────────────────────────────────────────────────────┘
```

## Layers
1. **Presentation Layer:** React components, views, and forms. Never accesses IndexedDB directly.
2. **Application Layer:** Use cases encapsulating business logic (e.g., `CreateApplication`, `CalculateJobMatch`).
3. **Domain Layer:** Pure TypeScript entities and scoring algorithms.
4. **Persistence Layer:** Dexie.js database client managing IndexedDB object stores.
5. **Integration Layer:** Provider-independent job adapters (Remotive, Arbeitnow, etc.).
6. **Processing Layer:** Dedicated Web Workers for intensive tasks (skill normalization, large dataset matching).
