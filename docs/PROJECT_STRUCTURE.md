# IntHub - Project Configuration

```
inthub/  
├── apps/  
│   └── web/  
│       ├── public/  
│       │   ├── icons/  
│       │   ├── manifest.webmanifest  
│       │   └── offline.html  
│       │  
│       ├── src/  
│       │   ├── app/  
│       │   │   ├── pages/  
│       │   │   │   ├── onboarding/  
│       │   │   │   ├── dashboard/  
│       │   │   │   ├── jobs/  
│       │   │   │   ├── tracker/  
│       │   │   │   ├── resume/  
│       │   │   │   ├── analytics/  
│       │   │   │   ├── profile/  
│       │   │   │   ├── skills/  
│       │   │   │   ├── assessments/  
│       │   │   │   └── settings/  
│       │   │   │
│       │   │   ├── layouts/  
│       │   │   └── providers/  
│       │   │  
│       │   ├── components/  
│       │   │   ├── ui/  
│       │   │   ├── layout/  
│       │   │   ├── cards/  
│       │   │   ├── charts/  
│       │   │   └── forms/  
│       │   │  
│       │   ├── core/  
│       │   │   ├── database/  
│       │   │   ├── matching/  
│       │   │   ├── storage/  
│       │   │   ├── security/  
│       │   │   ├── sync/  
│       │   │   └── validation/  
│       │   │  
│       │   ├── integrations/  
│       │   │   ├── jobs/  
│       │   │   │   ├── providers/  
│       │   │   │   ├── adapters/  
│       │   │   │   └── normalizers/  
│       │   │   └── notifications/  
│       │   │  
│       │   ├── workers/  
│       │   ├── hooks/  
│       │   ├── types/  
│       │   ├── utils/  
│       │   └── styles/  
│       │  
│       ├── tests/  
│       │   ├── unit/  
│       │   ├── integration/  
│       │   └── e2e/  
│       │  
│       ├── package.json  
│       └── vite.config.mjs  
│  
│   ├── packages/  
│   │   ├── shared-types/  
│   │   ├── matching-engine/  
│   │   ├── job-normalization/  
│   │   └── validation/  
│   │  
│   └── services/  
│       └── job-proxy/  
│           ├── src/  
│           └── tests/  
│  
├── docs/  
│   ├── ARCHITECTURE.md  
│   ├── DATABASE_SCHEMA.md  
│   ├── API_CONTRACTS.md  
│   ├── SECURITY.md  
│   ├── TESTING.md  
│   └── REQUIREMENTS.md  
│  
├── .github/  
│   └── workflows/  
│  
├── .env.example  
├── package.json  
├── pnpm-workspace.yaml -> (uses npm for now)  
└── README.md
```