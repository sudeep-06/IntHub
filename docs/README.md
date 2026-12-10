# IntHub - Internship & Early-Career Job Discovery Platform

## Overview
IntHub is a production-quality, offline-first internship and early-career job discovery platform built with modern web technologies.

## Features
- 12 candidate-facing screens (Login, Dashboard, Job Board, Application Tracker, Resume Builder, Analytics, etc.)
- Local-first IndexedDB persistence via Dexie
- Deterministic skill-based matching (50/20/15/10/5 weights)
- Provider-independent job adapters (Remotive, Arbeitnow)

## Tech Stack
- React 19, TypeScript strict
- Vite 5, TanStack Router
- Tailwind CSS, Zustand, Dexie, Zod

## Development
```bash
# Install dependencies
npm install

# Start dev server (port 5173)
npm run dev

# Run tests
npm run test

# Build for production
npm run build
```

## Architecture
The application uses a local-first architecture with:
- Dexie IndexedDB for persistent storage
- Zustand for global state management
- Provider adapters for job fetching
- Deterministic matching algorithm

## License
MIT
