# District Admin — New Consoles (Curriculum, Invitations, Provisioning, Overview)

This documents the features added under the completion-standard pass
(`claude/district-admin-completion-standard-wyseo4`): API contracts, RBAC, and
manual QA. All endpoints are under `/api/district/*` and are therefore
tenant-scoped + role-gated by the global `require-district-admin` hook
(`DISTRICT_ADMIN` or `PLATFORM_ADMIN`), which injects `req.tenantId`.

## Data flow

`client page → api.* (apps/web/src/lib/api/index.ts) → viaService/viaServiceWrite
→ BFF proxy /api/bff/identity/* → identity-svc /api/district/*`.

## Overview (canonical route)

- **Route:** `GET /admin/district/overview` — renders `DistrictOverview` for the
  authenticated `session.tenantId`. `/admin` continues to role-switch to the same
  console. Backend read model is the existing `GET /admin/districts/:id/overview`.
- **KPI click-through:** schools→`/admin/district/schools`, learners→`/learners`,
  pilots→`/usage`, compliance→`/iep`.

## Curriculum — `GET/PUT /api/district/curriculum*`

| Method | Path | Purpose | RBAC | Response (200) |
|---|---|---|---|---|
| GET | `/api/district/curriculum` | Policy + mapping distribution + summary + per-school status | `DistrictRead` | `{ policy, summary:{totalLearners,mapped,unmapped,manualOverrides,mappedPct}, distribution:[{framework,learners}], sources:[{source,learners}], bySchool:[{schoolId,schoolName,mapped,unmapped}] }` |
| GET | `/api/district/curriculum/unmapped?page&pageSize&search` | Learners with no framework mapped | `DistrictRead` | `{ learners:[{id,name,gradeLevel,schoolName,jurisdiction}], total, page, pageSize }` |
| GET | `/api/district/curriculum/location-preview?zipCode&country` | What a location resolves to | `DistrictRead` | `{ curriculumFramework, standards, state, region, districtName, source }` |
| PUT | `/api/district/curriculum/policy` | Edit the district curriculum policy | `UserManage` | `{ success, policy }` |

- **Real sources:** `learners.curriculumFramework` (mapped vs unmapped),
  `learners.curriculumSource` (`manual_override` → manual-override count),
  `learners.schoolId → schools` (per-school), `tenants.settings.curriculumPolicy`
  (policy, via shared `resolveCurriculumPolicy`), curriculum-lookup service
  (location preview).
- **Validation:** `mode ∈ {location_based, district_default, manual}`,
  `unmappedLearnerBehavior ∈ {manual_review, auto_default, block}`.
- **Audit:** reads emit `district_curriculum_view` / `…_unmapped_view`; the policy
  edit dual-logs `district.curriculum_policy_updated` (activity + hash-chained
  admin audit) with `{from,to}`.

## Invitations — `GET /api/district/invitations`, `POST …/:id/{resend,revoke}`

| Method | Path | Purpose | RBAC | Response (200) |
|---|---|---|---|---|
| GET | `/api/district/invitations?status&role&search&page&pageSize` | Unified list of all invite types + status counts | `DistrictRead` | `{ invitations:[{id,email,name,role,roleFamily,schoolName,invitedByName,status,createdAt,expiresAt,…}], total, page, pageSize, counts:{pending,accepted,revoked,expired,total} }` |
| POST | `/api/district/invitations/:id/resend` | Rotate token + re-email | `UserManage` | `{ success, expiresAt, emailed }` |
| POST | `/api/district/invitations/:id/revoke` | Revoke a pending invite (idempotent) | `UserManage` | `{ success, alreadyRevoked? }` |

- **Real source:** the single `district_admin_invites` table (role column
  discriminates `DISTRICT_ADMIN | SCHOOL_ADMIN | SPED_LEAD | TEACHER | THERAPIST |
  CAREGIVER | PARENT`). Status is derived (accepted / revoked / expired / pending),
  never stored.
- **Resend** rotates the token (kills the old link), extends the TTL, and emails
  via the role-appropriate comms template (district-admin / school-admin / teacher
  / parent). `emailed:false` is surfaced honestly when comms is unavailable.
- **Audit:** `district_invitations_view` on read; `district.invitation_resent` /
  `district.invitation_revoked` dual-logged on mutations.

## Provisioning — `GET/POST /api/district/provisioning*`

| Method | Path | Purpose | RBAC | Response (200) |
|---|---|---|---|---|
| GET | `/api/district/provisioning/summary` | Seat state + pending requests + batch rollup | `DistrictRead` | `{ seats:{source,total,allocated,used,remaining,hardCap,hardBlock,utilizationPct}, pendingSeatRequests, totalBatches, lastBatchAt }` |
| GET | `/api/district/provisioning/batches?type&status&page&pageSize` | Batch history | `DistrictRead` | `{ batches:[{id,type,status,totalRows,successRows,errorRows,seatBlocked,createdByName,createdAt}], total, page, pageSize }` |
| GET | `/api/district/provisioning/batches/:id` | Batch detail + row-level errors (404 cross-tenant) | `DistrictRead` | `{ batch, rows:[{rowNumber,field,level,code,message}] }` |
| POST | `/api/district/provisioning/batches` | Record a run outcome (best-effort from import flows) | `UserManage` | `{ success, batchId, status }` |

- **Real sources:** `seat_pools` (authoritative ceiling + `hard_cap`) with the
  subscription/tenant seat limit as the contracted fallback; `seat_requests`
  (pending); new `provisioning_batches` + `provisioning_batch_rows` (migration
  `0141`).
- **Seat enforcement:** seat-consuming action cards (provision learner, import
  teachers) disable with a specific reason when the hard cap is reached; otherwise
  the gauge is advisory (overage allowed when `hard_cap` is null).
- **Hub links** to the existing (real, audited) flows: learner provision wizard,
  school/teacher CSV import, school-admin & staff invites, curriculum preview.
- **Audit:** `district_provisioning_*_view` on reads; `provisioning.batch_recorded`
  on record. Underlying import/provision/invite flows keep their own audit emits.

## Manual QA checklist

Sign in as a `district_admin`, then:

1. **/admin/district/overview** loads real KPIs; each KPI card navigates to its
   filtered page. `/admin` also renders this console (role-switch); a `school_admin`
   sees the school console instead. No "Oakland Unified" / demo names.
2. **/admin/district/curriculum**: policy card shows the real policy + source badge;
   "Edit policy" saves and the card refreshes; distribution bars + per-school table
   + unmapped-learners list (search + paginate) show real counts; location preview
   returns a framework for a valid ZIP; empty/loading/error states render.
3. **/admin/district/invitations**: status cards filter the table; search works;
   "Resend" on a pending invite toasts success (or an honest email-failure notice);
   "Revoke" confirms then removes it from pending; accepted/revoked rows show no
   action; loading/empty/error states render.
4. **/admin/district/provisioning**: seat gauge shows real usage; at the hard cap
   the learner/teacher cards are disabled with a reason; action cards deep-link to
   the real flows; running a school/teacher CSV import then reloading shows a new
   batch in history; opening a batch shows row-level errors (or an empty state).
5. **RBAC:** a `school_admin` hitting any `/admin/district/*` route gets
   PermissionDenied; a direct call to a platform-admin API still 403s.

## Regression tests

- `services/identity-svc/tests/district-route-coverage.test.ts` — every district
  route (incl. the new consoles) rejects unauthenticated requests via the hook, and
  the new routes are proven registered (`hasRoute`).
- `apps/web/src/lib/__tests__/district-platform-endpoint-isolation.test.ts` — the
  new consoles reference no platform endpoint / demo name; new api functions use
  the identity svc and generate no malformed/duplicated paths.
- `services/identity-svc/tests/district-settings.test.ts` — `resolveCurriculumPolicy`
  default vs configured.
- `services/identity-svc/tests/district-new-consoles.test.ts` — **DB-backed**
  integration: real persistence, tenant-scoping, cross-tenant 404, and
  derived-status correctness for invitations / curriculum / provisioning (runs in
  CI with Postgres; skips cleanly otherwise).

## Usage metering note

`/api/district/usage` reports **real** figures, all tenant-scoped:
- **AI calls** = `token_usage` rows created this UTC month.
- **Tutor sessions** = `tutor_sessions` started this UTC month.
- **Storage (MB)** = byte-size of the district's stored content —
  `curriculum_uploads.raw_text` + `iep_documents` (`file_url` + `parsed_data`),
  computed from live rows.
- Seats / learners / teachers / schools = live counts vs the entitlement limits.

None are fabricated; a zero is a real zero. Verified against a real Postgres in
`district-new-consoles.test.ts` (seeded ~2.5 MB → `storage.usedMb = 2.4`).
