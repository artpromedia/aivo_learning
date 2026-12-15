# Gate B Proposal 3 — Automatic Student Matching & School-Admin Unmatched Queue

**Status:** Proposed (awaiting owner Gate B approval; no product code written).
**Addresses:** IN-12 (roster sync currently leaves `aivo_id` NULL until a school admin manually links every student).

## Goal
Automatically match imported external student records to existing Aivo learners within the same tenant using deterministic priority: **(1) roster SIS ID -> (2) verified email -> (3) existing LTI user link**. Any student with zero matches or an ambiguous tie goes to a school-admin review queue instead of guessing.

## Tables & Additive Migration
- Additive migration `05xx_roster_match_queue.sql`:
  - Add columns to `integration_roster_mappings`:
    - `match_status` TEXT NOT NULL DEFAULT `'UNMATCHED'` CHECK (`match_status IN ('MATCHED_AUTO', 'MATCHED_MANUAL', 'UNMATCHED', 'CONFLICT', 'IGNORED')`)
    - `match_method` TEXT NULL CHECK (`match_method IN ('sis_id', 'email', 'lti_link', 'manual')`)
    - `match_confidence` NUMERIC(4,3) NULL
    - `match_candidates` JSONB NOT NULL DEFAULT `'[]'::jsonb` (same-tenant candidate IDs only on `CONFLICT`)
    - `matched_by` UUID NULL REFERENCES `users(id)`
    - `matched_at` TIMESTAMPTZ NULL
  - Index: `(connection_id, match_status) WHERE external_type = 'student'`

## Routes & Roles
- Matching runs inside `integration-svc` immediately after roster sync/import (`matchRosterStudentsForConnection(db, connection)`), strictly filtered by `connection.tenantId`.
- `GET /api/classroom-sync/school/people/unmatched?connectionId=<uuid>` — **Roles:** `SCHOOL_ADMIN`, `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (tenant-scoped; school admin scoped to their school). Lists `UNMATCHED` and `CONFLICT` student rows with candidate hints.
- `POST /api/classroom-sync/school/people/:rosterMappingId/link` — **Roles:** `SCHOOL_ADMIN`, `DISTRICT_ADMIN`, `PLATFORM_ADMIN` (existing route, extended to set `match_status = 'MATCHED_MANUAL'`, `match_method = 'manual'`, `matched_by`, `matched_at`, and re-project learner assignments).
- `POST /api/classroom-sync/school/people/:rosterMappingId/ignore` — **Roles:** `SCHOOL_ADMIN`, `DISTRICT_ADMIN`, `PLATFORM_ADMIN`. Marks row `IGNORED` with audit.

## Scopes
- No new provider OAuth scopes required.

## Audit Events
- `integration.roster.auto_matched` (tenantId, connectionId, matchedCount, byMethod: `{ sis_id, email, lti_link }`, unmatchedCount, conflictCount)
- `integration.roster.manual_linked` (tenantId, actorUserId, rosterMappingId, aivoLearnerId)
- `integration.roster.ignored` (tenantId, actorUserId, rosterMappingId)

## Tests (Real Postgres)
1. Exact SIS ID match links automatically (`MATCHED_AUTO`, `sis_id`) and enables `resolveLearnerAssignments`.
2. Fallback to case-insensitive email match when SIS ID is absent (`MATCHED_AUTO`, `email`).
3. Fallback to existing LTI user link when SIS ID and email are absent (`MATCHED_AUTO`, `lti_link`).
4. Ambiguous match (two learners share same email) parks as `CONFLICT` in the school-admin queue — never picks one arbitrarily.
5. Two-tenant isolation test: learner in tenant B with identical SIS ID and email is NEVER matched or listed as a candidate for tenant A.

## What Stays Out
- No fuzzy name-only auto-matching (name-only similarity is shown as a suggestion in the school-admin queue only, never auto-linked).
- No automatic learner account creation during matching (account creation happens only in consent-checked SIS import).
