# Gate B Proposal 2 — Imported Work into D16 Syllabus Review Pipeline

**Status:** Proposed (awaiting owner Gate B approval; no product code written).
**Addresses:** IN-11, IN-15 (joins imported Google Classroom / Canvas coursework to the D16 syllabus review pipeline; no second lesson-steering path).

## Goal
Run `instructional/convergence.ts` automatically after each instructional sync for **confirmed** course mappings so imported topics and assignments appear as a syllabus draft in the teacher's existing D16 review workspace, tagged with source provenance. Confirmed objectives reach the lesson planner through the single D16 path — never bypassing adult confirmation.

## Tables & Additive Migration
- Additive migration `05xx_convergence_source_provenance.sql`:
  - Add nullable columns to `curriculum_drafts` (or `syllabus_uploads` — exact D16 draft table):
    - `source_type` TEXT NOT NULL DEFAULT `'upload'` CHECK (`source_type IN ('upload', 'google_classroom', 'canvas_lms')`)
    - `source_connection_id` UUID NULL REFERENCES `integration_connections(id)`
    - `source_external_course_id` UUID NULL REFERENCES `external_courses(id)`
    - `source_synced_at` TIMESTAMPTZ NULL
  - Index: `(tenant_id, source_external_course_id) WHERE source_external_course_id IS NOT NULL`

## Routes & Roles
- Post-sync convergence runs inside `sync-runner.ts` after `persistCourseDelta` completes for every course with `external_course_mappings.mapping_status = 'CONFIRMED'` (tenant-scoped).
- `GET /api/classroom-sync/teacher/courses/:classroomId/syllabus-draft` — **Roles:** `TEACHER` (primary or co-teacher of `classroomId`), `SCHOOL_ADMIN`, `DISTRICT_ADMIN`. Returns the converged D16 draft with provider source badge and item provenance.
- Teacher confirmation/rejection uses the **existing D16 syllabus review confirm endpoint** (no new parallel confirmation route).
- `POST /api/classroom-sync/connections/:connectionId/courses/:externalCourseId/converge` — **Roles:** `TEACHER` (of mapped class), `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (extends existing admin-only route so teachers can manually refresh their draft).

## Scopes
- No new provider OAuth scopes required (uses existing read-only `CLASSWORK_READ` / `TOPIC_SYNC` scopes).

## Audit Events
- `integration.convergence.draft_updated` (tenantId, connectionId, externalCourseId, classroomId, draftId, itemCount, provider)
- `integration.convergence.skipped_unconfirmed_mapping` (tenantId, externalCourseId, mappingStatus)

## Tests (Real Postgres)
1. Syncing a `CONFIRMED` Google Classroom or Canvas course automatically creates/updates a D16 syllabus draft tagged with `source_type` and `source_external_course_id`.
2. Syncing a `SUGGESTED` or `UNMAPPED` course does NOT create a draft and does NOT steer lessons.
3. Confirming the draft through the D16 teacher review route makes the confirmed objectives visible to the lesson planner (`instructional-target.ts`).
4. Cross-tenant isolation: tenant B teacher cannot read or trigger convergence for tenant A's course (403/404).
5. Co-teacher of the mapped classroom can read the syllabus draft (fixes co-teacher 404 gap).

## What Stays Out
- No auto-publishing of imported objectives without adult confirmation (unless owner later changes the D20 teacher-confirmation rule).
- No second lesson-steering mechanism outside D16.
- No attachment body parsing (covered in Proposal 8).
