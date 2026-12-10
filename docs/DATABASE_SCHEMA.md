# IntHub — Database Schema (M0)

Version 1.0 · Dexie 4 / IndexedDB · One database: `inthub`, one profile per browser.

## 1. Stores

The supplied architecture lists eleven stores. Four more are added; each addition has a stated
purpose (requirement: no undocumented additions).

| Store | Purpose | Added by |
| --- | --- | --- |
| `profile` | single candidate profile | spec |
| `skills` | self-reported skills | spec |
| `verifiedSkills` | verified skill records | spec |
| `jobs` | cached jobs + match snapshot | spec |
| `applications` | pipeline records + stage history | spec |
| `resumes` | resume documents | spec |
| `assessments` | assessment catalog (bundled, seeded) | spec |
| `alerts` | alert rules | spec |
| `notifications` | in-app notifications | spec |
| `settings` | user preferences | spec |
| `activityLogs` | append-only local activity | spec |
| `metadata` | key/value: versions, budgets, hashes | spec |
| `resumeVersions` | immutable resume versions | **added** — a `Resume` with an array of versions would make every save rewrite the whole document and break atomic version writes |
| `assessmentAttempts` | every attempt + test log | **added** — attempts are history and must not be mixed with the catalog |
| `syncQueue` | queued operations for optional remote sync | **added** — spec requires queued sync operations; there is no server in v1, so the queue stays empty unless sync is configured |
| `matches` | *deliberately not created* | match snapshot lives on the job row; a separate table would need a join per row to sort a feed |

## 2. Schema version 1

```ts
// apps/web/src/core/database/schema.ts
export class IntHubDB extends Dexie {
  profile!: Table<CandidateProfile, string>;
  // ... one field per store
  constructor() {
    super('inthub');
    this.version(1).stores({
      profile:            'id, updatedAt',
      skills:             'id, &canonicalName, category, selfLevel, updatedAt',
      verifiedSkills:     'id, &canonicalName, assessmentId, attemptId, verifiedAt, expiresAt',
      jobs:               'id, fingerprint, sourceId, postedAt, fetchedAt, firstSeenAt, lastSeenAt, ' +
                          '&[sourceId+fingerprint], workMode, employmentType, status, matchScore, matchTier',
      applications:       'id, &jobId, status, createdAt, updatedAt, archivedAt, [status+updatedAt]',
      resumes:            'id, updatedAt, targetJobId',
      resumeVersions:     'id, resumeId, [resumeId+version], createdAt',
      assessments:        'id, &slug, category, difficulty',
      assessmentAttempts: 'id, assessmentId, status, startedAt, [assessmentId+startedAt]',
      alerts:             'id, activeFlag, frequency, updatedAt',
      notifications:      'id, createdAt, readFlag, kind, alertId, [alertId+jobId]',
      settings:           'id',
      activityLogs:       'id, at, type, entityType, [entityType+entityId]',
      metadata:           'key',
      syncQueue:          'id, status, entityType, entityId, createdAt',
    });
  }
}
```

Notes on the index choices:

- `&` marks a unique index: one profile row, one skill per canonical name, one job per
  `[sourceId+fingerprint]` pair. The fingerprint is **not** globally unique: the same posting may
  appear on both providers and is kept once per source (see `API_CONTRACTS.md#43`).
- Booleans are **not** valid IndexedDB keys. Indexed flags are stored as `0 | 1`
  (`alerts.activeFlag`, `notifications.readAt` used as `readFlag` where an index is needed).
  The domain keeps `boolean`; a small persistence mapper converts on write.
- Compound indexes exist only where a query needs them (`[status+updatedAt]` for board ordering,
  `[resumeId+version]` for version lookup, `[assessmentId+startedAt]` for cooldown checks).
- `jobs.matchScore` / `jobs.matchTier` are denormalized copies of `JobMatch` so a feed sorts and
  filters in the index, not in memory. They are valid only while `matchProfileHash` and
  `matchScoringVersion` match the current profile and config.
- No index on `descriptionText`; full-text search is a worker-side scan over the current filter
  result set (bounded), not a persistent index. A trie index (as sketched in the design document)
  is deferred until a measured need exists; it is a cost with no current query that requires it.

## 3. Migrations

- `version(n).stores({...}).upgrade(tx => ...)` for structural changes; pure data backfills in
  `.upgrade` stay small (single transaction, chunked with `limit`/`offset` for large stores).
- Each migration is a pure function `(tx: Transaction) => Promise<void>` in
  `core/database/migrations/v{n}.ts`, unit-tested with `fake-indexeddb` against a v(n−1) fixture.
- Rule: never delete a user store in a migration. Dropping a store requires an explicit product
  decision, an export prompt before running, and a documented note here.
- `metadata.schemaVersion` mirrors the Dexie version for the backup validator and the privacy screen.
- A failed migration rolls back (Dexie aborts the version transaction). The app then shows a
  recovery screen with "Export raw data" and "Reset local database" options.

## 4. Transactions

Every multi-record write is one Dexie transaction with an explicit store list.

| Operation | Stores | Guarantee |
| --- | --- | --- |
| Save job (`SaveJob`) | `applications`, `activityLogs`, `metadata` | application + first stage event + log, atomic |
| Stage change (`UpdateApplicationStage`) | `applications`, `activityLogs` | `status`, appended `stageHistory`, log, atomic |
| Create resume | `resumes`, `resumeVersions`, `activityLogs` | resume and v1 always exist together |
| Save resume version | `resumeVersions`, `resumes`, `activityLogs` | version insert + `currentVersionId` move |
| Verify skill | `verifiedSkills`, `assessmentAttempts`, `skills`, `activityLogs` | a verified skill never exists without its attempt |
| Upsert jobs | `jobs`, `metadata` | batch upsert; a quota failure aborts the whole batch |
| Import backup | all stores | one transaction; any error aborts everything |
| Reset | all stores | one transaction per store list; user is told what stays until the last step |

Read-modify-write is avoided by reading inside the transaction (`tx.table.get`), not before it.
`db.transaction('rw', ...)` with `Dexie.currentTransaction` checks in repository helpers.

## 5. Concurrency and multiple tabs

- Writes are last-write-wins per record, but stage changes are guarded: the transaction re-reads the
  application and verifies that `status` still equals the expected `from` stage. A conflict returns
  `CONFLICT_RETRY` and the UI refreshes the card.
- `BroadcastChannel('inthub')` posts `{ type, entityId, at }` after commits so other tabs refresh
  their TanStack Query caches. It carries no personal payload beyond ids.
- No request for exclusive locks in v1. Two tabs editing the same resume produce two versions, which
  the model already allows.

## 6. Storage quota, persistence and eviction

1. On first write, request `navigator.storage.persist()`. Report the result in the privacy screen
   (`persisted: true|false`) and do not claim protection the browser did not grant.
2. Monitor `navigator.storage.estimate()` on app start and after large writes. Store the result in
   `metadata.storageEstimate` with a timestamp.
3. Usage thresholds: at 75 % show a dismissible notice; at 90 % show a warning on the privacy screen
   with a link to export.
4. On `QuotaExceededError` (or a Dexie `QuotaExceededError` abort):

```
attempt 1  evict hidden jobs where no application exists, oldest lastSeenAt first, up to 200 rows or 2 MB
attempt 2  evict active jobs with no application, oldest fetchedAt first, and only when the source
           can refetch them (never the newest 50 per source)
attempt 3  stop. Show "Storage is full" with Export, Clear job cache, and Reset options.
```

Hard rule: **user records are never evicted automatically** — applications, notes, stage history,
resumes, resume versions, assessment attempts, verified skills, profile, alerts. A failed user-record
write surfaces an error and keeps the previous state.

5. Cache purge actions in the privacy screen are explicit and named: "Clear job cache (keeps saved
   jobs)", "Delete notifications older than 90 days", "Rebuild search data".

## 7. Backup format (v1)

```json
{
  "format": "inthub-backup",
  "schemaVersion": 1,
  "exportedAt": "2026-12-10T04:25:36.000Z",
  "app": { "name": "IntHub", "version": "1.0.0" },
  "data": {
    "profile": [],
    "skills": [],
    "verifiedSkills": [],
    "jobs": [],
    "applications": [],
    "resumes": [],
    "resumeVersions": [],
    "assessments": [],
    "assessmentAttempts": [],
    "alerts": [],
    "notifications": [],
    "settings": [],
    "activityLogs": [],
    "metadata": []
  },
  "integrity": { "algorithm": "SHA-256", "digest": "hex of canonicalJson(data)" }
}
```

Why the two extra top-level keys: `app` lets support identify the writer; `integrity` detects a
truncated or hand-edited file before it reaches a transaction. Both are optional on import, so a
minimal file with only the required keys still imports.

### Export

- Serialize each store with a stable key order; write a Blob with `application/json`.
- Filename: `inthub-backup-YYYY-MM-DD-HHmm.json`. Downloaded through an `<a download>` with an
  object URL revoked after the click.
- `metadata` is exported without `cryptoKeyId` and without any transient fetch-budget counters.
- `activityLogs` exported only when the user ticks "include activity log".

### Import

Validation order, all before any write:

1. File size ≤ 25 MB, JSON parse succeeds, top-level object.
2. `format === 'inthub-backup'`; `schemaVersion` is an integer ≤ current.
3. Unknown top-level keys → warn and ignore. Unknown fields inside records → strip, count, report.
4. Every record validated with its Zod schema. Report counts per store; if any record fails, the
   import stops with the failing store, index and field path. No partial write.
5. `integrity.digest` compared when present; mismatch asks for explicit confirmation.
6. Foreign keys: application `jobId` resolves to a job in the file or in the database; a resume
   version's `resumeId` resolves; a verified skill's `attemptId` resolves. Dangling references are
   dropped with a report line, or the import stops when `strict` is requested.
7. Duplicate detection by primary key, plus job duplicates by `fingerprint`.
8. Conflict strategy, chosen by the user: `skip` (default), `keep-both` (new ids, import as copies),
   `replace` (overwrite existing record with the imported one). The UI states the counts per
   strategy before the write.
9. Restore in one transaction over all stores. On abort, nothing changed. `activityLogs` gets a
   `data.imported` entry with counts only.

Post-restore: run migrations if the file is older, rebuild `metadata.schemaVersion`, recompute match
caches whose `profileHash` no longer matches, and invalidate all TanStack Query keys.

## 8. Size expectations

| Store | Typical | Guard |
| --- | --- | --- |
| `jobs` | 300–5 000 rows, 2–40 MB (descriptions dominate) | description capped at 60 000 chars, `descriptionText` at 20 000 |
| `resumes` + `resumeVersions` | 4 resumes × 10 versions, < 1 MB | version content capped at 200 kB |
| `assessmentAttempts` | 50 rows, < 2 MB | `source` capped at 100 kB |
| `activityLogs` | grows 50/day | prune > 365 days, or > 5 000 rows, oldest first |
| `notifications` | 200 | prune read items > 90 days |

## 9. Repository layer

One repository per aggregate in `core/database/repositories`, each exposing intent-named methods that
never leak Dexie types upward:

```
ProfileRepository  get() save(patch) createLocalDraft()
SkillRepository    list() addOrUpdate(skill) remove(id) canonicalSet()
VerifiedSkillRepository list() current(canonicalName, now) upsert(record)
JobRepository      upsertMany(jobs) byId(id) search(query) feed(filters) patchMatch(rows) hide(id)
ApplicationRepository list() byJob(jobId) create(app) transition(id, from, to, at) addNote(...)
ResumeRepository   create() list() version(id) saveVersion(resumeId, content)
AssessmentRepository catalog() bySlug(slug) attempts(assessmentId) cooldown(assessmentId, now)
AlertRepository    list() save(rule) evaluateInputs()
NotificationRepository list() add(n) markRead(id) prune(now)
SettingsRepository get() save(patch)
LogRepository      append(entry) list(range) prune(now)
MetadataRepository get(key) set(key, value)
```

Each repository maps domain types ↔ stored rows (the `0|1` flag conversion lives here). Use cases see
only domain types.
