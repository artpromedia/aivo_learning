# ADR 0016 — Classroom Sync & Instructional Continuity (external instructional-content domain)

Status: Accepted · 2026-08-05
Referenced in code as ADR 0044 (design-handoff numbering); this file is the
canonical record.

## Context

Districts run day-to-day instruction in an LMS (Google Classroom first;
Canvas and Schoology present as roster connectors). AIVO already syncs
rosters (`integration_roster_mappings`, the SIS import pipeline), validates
LTI 1.3 launches, and resolves a learner's published curriculum
(ADR 0013). What it could not do:

- know what a class is *currently* being taught/assigned in the LMS;
- let teachers align imported classwork to AIVO's published curriculum;
- let approved current classwork influence the learner's next AIVO focus;
- show learners/parents one truthful classwork view with source links;
- keep provider/curriculum provenance on generated sessions.

Two structural problems blocked this: the connector catalog advertised
capabilities that had no implementation (Google `grade_passback`, Canvas
`assignment_sync`), and `family-svc` mapped every TEACHER curriculum source
to `CLASSROOM_CONNECTED`, conflating a published classroom assignment, a
legacy weekly upload, and (soon) LMS-imported work.

## Decision

1. **`integration-svc` is the canonical owner** of provider authorization,
   capability discovery, instructional extraction, notifications, sync
   orchestration, normalized persistence, and diagnostics. The web app's
   Google Classroom mapper remains only as a payload validator for the
   client-supplied roster-import path; all instructional behaviour lives in
   `services/integration-svc/src/instructional/`.

2. **Roster and instructional content stay separate canonical domains.**
   `RosterSnapshot` is untouched. A new provider-neutral contract
   (`instructional/contract.ts`) defines `InstructionalConnector` with
   capabilities `COURSE_DISCOVERY, TOPIC_SYNC, CLASSWORK_READ,
   MATERIAL_READ, SUBMISSION_READ, CHANGE_NOTIFICATIONS,
   SOURCE_LAUNCH_LINK, SUBMISSION_WRITE, GRADE_WRITEBACK`.

3. **Truthful capability negotiation.** A capability is `ACTIVE` only when
   the adapter method exists AND the grant covers the scopes AND tenant
   policy (sync mode + flags) allows it AND the probe passes AND the
   connection is healthy; otherwise it resolves to `NOT_GRANTED`,
   `NOT_SUPPORTED`, `DISABLED_BY_POLICY`, `DEGRADED`, or
   `REAUTH_REQUIRED` (`instructional/capabilities.ts`). The static catalog
   was corrected: no provider advertises submission write or grade
   passback (LTI AGS remains a separate LTI capability).

4. **Tenant-scoped persistence** (migration `0194_classroom_sync_domain`):
   `external_courses`, `external_course_mappings`, `external_topics`,
   `external_classwork_items`, `external_classwork_attachments`,
   `external_learner_assignments`, `external_submissions`,
   `external_content_alignments`, `integration_sync_cursors`,
   `integration_notification_registrations`, `integration_event_dedup`,
   `learner_instructional_queue`. Natural-key unique indexes make every
   upsert idempotent; provider deletions tombstone (`deleted_at`), never
   hard-delete, so session provenance resolves forever. RLS tenant
   isolation applies the 0106/0186 pattern.

5. **Sync orchestration** rides the existing BullMQ queue with new job
   domains (`instructional.discovery/full/delta/submissions/notifications/
   reconcile/delete`), per-(connection, domain, course) advisory locks,
   per-course failure isolation, sync-log heartbeats, cursor checkpoints,
   and the existing retry/backoff/dead-letter policy. Pub/Sub
   notifications are hints: handlers verify Google's OIDC push identity,
   dedupe `messageId`, and enqueue a course delta that re-fetches provider
   state; nightly polling reconciliation remains the reliability fallback.
   Domain events (`external.classwork.upserted` …) ride the shared
   transactional outbox so an event exists iff its upsert committed.

6. **Mapping and alignment are human-gated.** Deterministic rules produce
   course-mapping suggestions (name/teacher/grade/roster evidence) with
   `AUTO_MATCHED` ≥0.9 and near-ties parked as `CONFLICT`; ambiguity never
   auto-resolves. Imported items get deterministic alignment suggestions
   against the class's *published* curriculum with versioned rationale;
   teacher review (`APPROVED/EDITED/REJECTED/SUPPLEMENTAL/IGNORED`) is
   required unless district policy enables high-confidence auto-approval.
   A source-content fingerprint change re-opens review ("changed at
   source") and immediately removes the item from instructional authority.

7. **Focus priority overlay.** The published-curriculum resolver
   (ADR 0013) stays authoritative. `learner_instructional_queue`
   materializes the overlay: teacher pin (0) > approved due-soon (100) >
   approved new material (200) > active curriculum (300) > fallback (900).
   Unreviewed or rejected items never enter learner-visible bands.
   Companion homework sessions accept `sourceItemId` and persist a full
   `sourceContext` provenance block; AIVO adapts pedagogy but never alters
   the teacher's instructions, due dates, grading terms, or submission
   destination.

8. **Curriculum-hub truth states.** `CLASSROOM_CONNECTED` now requires a
   published assignment; the legacy weekly upload reports
   `TEACHER_CURRICULUM`; LMS states (`LMS_CONNECTED`, `LMS_SYNC_STALE`,
   `LMS_PERMISSION_REQUIRED`, `LMS_NO_MAPPED_COURSES`,
   `LMS_PARTIAL_SYNC`) require a healthy canonical connection AND ≥1
   confirmed mapped course reaching that learner — never inferred from
   affiliation.

9. **Feature flags** (`@aivo/feature-flags`): `AIVO_FEATURE_CLASSROOM_SYNC`
   (master), `…_SUBMISSIONS`, `…_FOCUS`, `…_NOTIFICATIONS` — all default
   off; rollback stops new sync/focus selection without deleting data.

## Consequences

- Canvas/Schoology implement the same contract truthfully: Canvas reads
  modules/assignments/pages plus per-assignment AND course-wide
  submissions; Schoology reads sections/assignments, topics via the course
  folder tree (bounded walk), and a read-only submission mirror from the
  per-grade-item revisions endpoint; both report `NOT_SUPPORTED` for what
  they cannot do (change notifications, write-back), and a connection
  without classwork grants is honestly ROSTER_ONLY.
- Google deltas are incremental: `orderBy=updateTime desc` with a stored
  cursor early-stop makes the nothing-changed case a single page; only
  full/reconcile pulls (complete=true) may tombstone.
- learning-svc consumes the internal instructional-focus route at session
  creation: with `AIVO_FEATURE_CLASSROOM_SYNC_FOCUS` on, the top approved
  non-supplemental queue entry steers the lesson topic (pin > due-soon >
  new material) carrying the teacher-approved alignment's curriculum
  claims and full external provenance; explicit supplemental exploration
  still wins, and overlay absence/failure degrades to the resolver alone.
- School staff resolve unmatched provider identities through audited,
  reversible link/unlink routes; a link change immediately re-derives
  learner targeting and instructional queues for the connection's courses.
- Learner access ends with source enrollment: learner-assignment rows
  tombstone when roster/assignee targeting no longer includes the learner,
  and disconnect (`instructional.delete`) tombstones the import wholesale
  after deleting provider registrations.
- No client receives provider credentials; attachments persist metadata
  only, with `ACCESS_RESTRICTED` rows hiding withheld Drive titles while
  preserving the provider link.
- Write-back (submission/turn-in/grades) is deliberately absent everywhere
  until a real, provider-confirmed, test-covered implementation exists.

## Key paths

- `services/integration-svc/src/instructional/*` — contract, capabilities,
  adapters (google-classroom/canvas/schoology), registry, ingest,
  matching, alignment, focus, sync-runner.
- `services/integration-svc/src/routes/classroom-sync.ts` — canonical API.
- `packages/db/src/schema/classroom-sync.ts` + `drizzle/0194_*.sql`.
- `services/homework-svc` — companion `sourceItemId`/`sourceContext`.
- `services/family-svc/src/routes/curriculum-hub.ts` — truth states.
- `docs/integrations/classroom-sync-*.md` — setup, runbook, retention.
