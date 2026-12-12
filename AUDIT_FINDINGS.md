# IntHub Codebase Audit Finding Matrix

## Workstream Audit Findings (A–J)

| ID | Workstream | Status | Key Gaps / Findings |
| --- | --- | --- | --- |
| **A** | **Strategy & Requirements** | 🟡 Partial | PRD and SPEC_CONFLICTS are well-documented, but the implementation follows a server-backed architecture instead of the mandated local-first/offline strategy. |
| **B** | **Architecture & Infrastructure** | 🔴 Critical Gap | Major divergence: Current system uses Express/SQLite backend. ARCHITECTURE.md mandates a local-first Dexie/IndexedDB source of truth. |
| **C** | **Visual System & UI** | 🟡 Partial | Tokens and shadcn components are present, but accessibility conflict C47 exists. Visual reference screenshots (M1) are referenced but the implementation deviates from the accessible token split. |
| **D** | **Data Layer & Persistence** | 🔴 Critical Gap | `DATABASE_SCHEMA.md` defines a Dexie layer that does not exist in code. Data is stored in a server-side SQLite database. |
| **E** | **Domain Logic & Matching** | 🔴 Critical Gap | Shared packages (`matching-engine`, `job-normalization`) are empty directories. Logic is likely inlined or missing. |
| **F** | **External Integrations** | 🟡 Partial | API client (`lib/api.ts`) exists but communicates with the Express backend rather than directly with providers (or through the specified local integrations layer). |
| **G** | **Core Workflows** | 🟢 functional | Discovery, Tracker, and Resume pages exist and are functional via the server-backed API. |
| **H** | **Advanced Features** | 🔴 Missing | Assessments and Analytics are mostly placeholders or server-side computed, not local-first as required. |
| **I** | **Security & Privacy** | 🔴 Critical Gap | CSP is defined in `vite.config.ts` but the fundamental privacy promise ("No account required", "Data stays in browser") is broken by the current auth implementation. |
| **J** | **Production Readiness** | 🔴 Blocked | Typechecks and tests are failing. Shared packages are unpopulated. Deployment is not possible in the current state. |

## Deliverable Compliance Matrix (17 Required)

| ID | Deliverable | Status | Compliance Verdict |
| --- | --- | --- | --- |
| 1 | `PRD.md` | ✅ Pass | Comprehensive and aligns with product vision. |
| 2 | `ARCHITECTURE.md` | ❌ Fail | Implementation ignores ADRs 01-12 (especially local-first). |
| 3 | `DOMAIN_MODEL.md` | ✅ Pass | Logical model is well-defined. |
| 4 | `DATABASE_SCHEMA.md` | ❌ Fail | Not implemented; `apps/web/src/core/database/` is missing. |
| 5 | `MATCHING_ENGINE.md` | ❌ Fail | Not implemented in shared packages. |
| 6 | `ROUTES_AND_COMPONENTS.md` | ✅ Pass | Mapping is accurate to the code structure. |
| 7 | `API_CONTRACTS.md` | ⚠️ Partial | Contracts exist but adapters are not fully implemented as described. |
| 8 | `SECURITY.md` | ❌ Fail | Privacy claims (C1, C2) are invalidated by the server-backed auth. |
| 9 | `TESTING.md` | ✅ Pass | Strategy is sound, but implementation is broken. |
| 10 | `ROADMAP.md` | ✅ Pass | Clear path, but execution is lagging. |
| 11 | `SPEC_CONFLICTS.md` | ✅ Pass | All 47 conflicts are addressed on paper. |
| 12 | Visual Reference | ⚠️ Partial | Screenshots referenced but code accessibility deviates. |
| 13 | Design Tokens | ✅ Pass | `tokens.css` exists and is used. |
| 14 | Project Structure | ✅ Pass | pnpm workspace is correctly set up. |
| 15 | CI Pipeline | ❌ Fail | Typecheck and Tests are failing. |
| 16 | CSP Headers | ✅ Pass | Defined in `vite.config.ts`. |
| 17 | Offline Shell | ❌ Fail | PWA/Service Worker is not fully implemented for core workflows. |

## Production Readiness Verdict: 🔴 NOT READY

The codebase is in a "spec-heavy, implementation-divergent" state. While the documentation and architecture are high-quality, the actual code has taken a significant detour into a traditional server-backed model, violating the core "local-first" principle.

### 5 Immediate Next Steps
1. **Pivot to Local-First**: Implement the Dexie layer in `apps/web/src/core/database/` as defined in `DATABASE_SCHEMA.md`.
2. **Populate Shared Packages**: Move matching and normalization logic into `packages/matching-engine` and `packages/job-normalization`.
3. **Fix Testing Infrastructure**: Resolve `@vitest/utils` import errors and ensure the test suite runs.
4. **Resolve Typecheck Failures**: Address TS7006 and TS2339 errors in `apps/api` and `apps/web`.
5. **Enforce Privacy Specs**: Align the Auth workflow with C5 and C45 (Allowing offline mode/demo without server persistence where possible).
