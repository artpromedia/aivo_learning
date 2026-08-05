# Classroom Sync — operations runbook

Covers: capability matrix, sync jobs, reconnection, retention/deletion,
observability, and rollout/rollback. Companion to ADR 0016 and
`classroom-sync-google-setup.md`.

## Provider capability matrix (truth source: adapter code)

| Capability | Google Classroom | Canvas LMS | Schoology |
|---|---|---|---|
| COURSE_DISCOVERY | ✅ | ✅ | ✅ |
| TOPIC_SYNC | ✅ (topics) | ✅ (modules) | ✅ (course folders, bounded walk) |
| CLASSWORK_READ | ✅ (incremental deltas via updateTime early-stop) | ✅ (assignments) | ✅ (assignments) |
| MATERIAL_READ | ✅ | ✅ (module items) | ✅ (folder documents/pages metadata) |
| SUBMISSION_READ | ✅ (mode-gated) | ✅ (per-assignment + course-wide students/submissions) | ✅ (revision mirror, latest per learner) |
| CHANGE_NOTIFICATIONS | ✅ (Pub/Sub) | ⊘ NOT_SUPPORTED | ⊘ NOT_SUPPORTED |
| SOURCE_LAUNCH_LINK | ✅ | ✅ | ✅ (constructed) |
| SUBMISSION_WRITE | ⊘ NOT_SUPPORTED | ⊘ NOT_SUPPORTED | ⊘ NOT_SUPPORTED |
| GRADE_WRITEBACK | ⊘ NOT_SUPPORTED (LTI AGS is separate) | ⊘ | ⊘ |

`NOT_SUPPORTED` is a hard truth from `implementedCapabilities()` — the UI
must render it informationally, never with a fix-it CTA. A provider whose
classwork capabilities are all inactive is labelled ROSTER_ONLY.

## Job domains (BullMQ, shared queue)

| Job | Trigger | Notes |
|---|---|---|
| `instructional.discovery` | admin "Discover courses" | full course list + mapping suggestions; tombstones vanished courses |
| `instructional.full` | admin "Sync now" | all confirmed-mapped courses; per-course failure isolation |
| `instructional.delta` | Pub/Sub push, targeted retry | one course, INCREMENTAL: stored cursor rides into the adapter (Classroom: orderBy=updateTime desc + early-stop — one page when nothing changed); complete=false so deltas never tombstone |
| `instructional.submissions` | mode `classwork_submissions` | read-only submission mirror |
| `instructional.notifications` | renewal cron (24 h horizon) | registration create/renew/delete |
| `instructional.reconcile` | nightly cron | polling fallback; repairs missed notifications |
| `instructional.delete` | disconnect / delete-imported-data | deletes provider registrations, tombstones every imported row |

All jobs: idempotent upserts on natural keys, advisory-locked per
(connection, domain, course), heartbeat onto the sync-log row, existing
exponential-backoff retry with dead-letter after 6 attempts.

## Reconnection / reauthorization

`REAUTH_REQUIRED` (connection status `error`, or capability probe 401):
1. District admin → Integrations → the connection banner → **Reconnect**
   (runs the OAuth authorize flow again with the mode's scopes; this is a
   NEW GRANT — distinct from "Retry sync", which re-runs with the existing
   grant).
2. After reauth, trigger `instructional.full`; registrations self-heal on
   the next renewal cron pass.
Platform operators can see per-tenant reauth pressure in the sync logs
(`errors[].code === "REAUTH_REQUIRED"`).

## Retention & deletion

- Provider deletions and unenrollment → tombstones (`deleted_at`,
  `source_state`), applied on the next complete pull; learner rows are
  removed from targeting immediately when assignee/enrollment resolution
  drops them.
- District **Delete imported data** (or disconnect with `delete`) runs
  `instructional.delete`: provider notification registrations are deleted
  first, then every imported row is tombstoned. Session provenance keeps
  resolving (rows exist, flagged deleted); learner/parent surfaces stop
  showing the items right away.
- `integration_event_dedup` rows expire after 7 days and are purged by the
  `integration.classroom-sync-dedup-retention` cron.
- Human decisions (mappings, alignment reviews) are never machine-erased;
  their `status_events` arrays are append-only.

## Observability

- Per-connection: `GET /api/classroom-sync/connections/:id/health` —
  courses/mapped/items/review-backlog counts, `staleHours`, cursor states
  incl. `lastError`, registration expiries, last 10 runs with counts and
  error arrays (redacted; no tokens or raw payloads are ever logged).
- Sync logs carry `details.counts` per domain (created/updated/tombstoned,
  alignments suggested/auto-approved, learner queues rebuilt,
  submissions upserted/skipped) — dashboards should chart these plus
  run duration and failure ratio per provider.
- Domain events for downstream consumers ride the transactional outbox:
  `external.course.discovered`, `external.classwork.upserted/deleted`,
  `external.submission.updated`, `learner.instructional_queue.rebuilt`.
- Alert suggestions: sync-log `status=failed` rate >5%/h per provider;
  any registration `status=ERROR` with `renewal_attempts>3`; connection
  `staleHours > 48` while flag on; dead-letter arrivals for
  `instructional.*` jobs.

## Rollout / rollback

Order (each step shippable):
1. Migration `0194` + dark launch (all flags off — schema only).
2. Capability truth correction (already static — ships with the code).
3. `AIVO_FEATURE_CLASSROOM_SYNC=true` for a pilot tenant → shadow
   discovery + content sync, district-admin visibility.
4. Teacher review only (default policy).
5. Learner read-only feed + source links (UI ships with the same flag;
   feed stays empty until approvals exist).
6. Companion lessons (`sourceItemId` path — no extra flag; requires 5).
7. `AIVO_FEATURE_CLASSROOM_SYNC_FOCUS=true` → focus influence.
8. `AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS=true` where districts opted in.
9. `AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS=true` once Pub/Sub infra is
   verified per environment.
10. Additional providers ride the same contract; write-back only after a
    separate, provider-confirmed, E2E-covered implementation.

Rollback: flip the relevant flag off. Sync/scheduling stops, routes answer
`feature_disabled`, imported data and native curriculum behaviour are
untouched. Kill switches: `AIVO_KILL_CLASSROOM_SYNC*` env vars force-off
per the tenant-flag layering.
