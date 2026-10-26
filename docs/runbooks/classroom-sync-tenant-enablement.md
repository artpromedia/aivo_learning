# Classroom Sync — per-tenant enablement (D-29)

**Scope:** turning Classroom Sync and its LMS calendar import on for ONE
pilot district (tenant), verifying it works, watching it, and turning it
off again. Written for the AIVO operator who holds `flags.manage` and
executes decision D-29 (`docs/launch-redteam-2026-10-27/05-human-decisions.md`).

**Companions:** `docs/integrations/classroom-sync-operations.md` (capability
matrix, job domains, reconnection, retention), `docs/integrations/classroom-sync-google-setup.md`
(Google Cloud project + Pub/Sub), `docs/launch-redteam-2026-10-27/changes/IX03.md`
(what the calendar import does and does not do), `docs/launch-redteam-2026-10-27/changes/IX04.md`
(LMS registration and grade passback).

---

## 0. Scope and decision

D-29 decides **which tenants get classroom sync and LMS calendar import,
and on what evidence**. Approvers: **Head of Partnerships with the Security
lead**. Nobody else enables a tenant, and nothing in this runbook happens
without both approvals recorded in the enablement log (§9).

The fleet flags stay `"false"` in both base ConfigMaps
(`infra/k8s/base/enterprise/feature-flags-configmap.yaml`,
`infra/k8s/web/base/feature-flags-configmap.yaml`) **forever**. Enablement is
a per-tenant override (`district_settings.feature_overrides`), set through
the audited platform route — never a ConfigMap flip, never a SQL write.

| Flag (override key) | Env var (fleet default) | What it turns on for the tenant |
|---|---|---|
| `classroomSync` | `AIVO_FEATURE_CLASSROOM_SYNC` (`"false"`) | the Classroom Sync routes, discovery, classwork sync, the nightly reconcile |
| `classroomSyncCalendars` | `AIVO_FEATURE_CLASSROOM_SYNC_CALENDARS` (`"false"`) | reading Canvas / Schoology term + break dates into the mapped classroom's calendar (requires `classroomSync`) |
| `classroomSyncSubmissions` | `AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS` (`"false"`) | read-only submission mirror (later stage) |
| `classroomSyncFocus` | `AIVO_FEATURE_CLASSROOM_SYNC_FOCUS` (`"false"`) | external classwork steering lesson focus (later stage) |
| `classroomSyncNotifications` | `AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS` (`"false"`) | Google Pub/Sub change feeds (later stage) |

Resolution is **kill switch > district override > env default**. A kill
switch (`AIVO_KILL_<NAME>` on the pod) forces the flag off for every tenant,
override or not.

## 1. Evidence before enabling (all required — link each in the log, §9)

1. A **signed district agreement** that names the LMS (Canvas, Schoology or
   Google Classroom) and the data classes synced (rosters, classwork, and —
   for this item — course term and break dates).
2. A **named district admin** (person + email) who will connect the LMS
   and confirm course mappings.
3. A green run of both journey lanes on the **release candidate** commit:
   CI jobs `lms-passback` and `ix03-journeys` in `.github/workflows/e2e.yml`
   (locally: `pnpm e2e:lms-passback`, `pnpm e2e:ix03`). The IX03 lane proves
   the per-tenant override path end to end with env flags off.
4. A **provider check against the district's own instance**:
   - Canvas: `services/integration-svc/src/__tests__/canvas-live.gated.test.ts`
     with the district's sandbox (read-only):
     ```bash
     CANVAS_SANDBOX_URL=https://<district>.instructure.com \
     CANVAS_SANDBOX_TOKEN=<sandbox token> CANVAS_SANDBOX_COURSE_ID=<course> \
       pnpm --filter @aivo/integration-svc exec vitest run src/__tests__/canvas-live.gated.test.ts
     ```
     That suite covers probe, course list and coursework delta. It does not
     yet read the course calendar, so ALSO record, for one real course, the
     course's grading periods (or enrollment term) and its all-day calendar
     events as the district admin sees them in Canvas — §6 compares them.
   - Schoology: there is no gated live suite yet. Record a manual sandbox
     check: the section id, its grading periods (title, start, end) and its
     all-day section events.
   - Google Classroom: nothing to check for calendars — the Classroom API
     exposes no term or break dates (§4).
5. The **DPA covers term-calendar data** (course term names and dates, and
   the titles and dates of all-day course events such as "Winter Break").
   No learner data travels in a calendar import.

## 2. Preconditions (verify — do not assume)

1. **identity-svc refuses district-admin writes of the governed keys.**
   Since IX03, `PUT /api/district/settings` answers `403
   {"error":"platform_governed_flag"}` when a district admin tries to set
   `classroomSync`, `classroomSyncSubmissions`, `classroomSyncFocus`,
   `classroomSyncNotifications` or `classroomSyncCalendars`. Verify on
   **staging** with a staging district-admin token:
   ```bash
   curl -sS -X PUT "$IDENTITY_SVC_URL/api/district/settings" \
     -H "authorization: Bearer $STAGING_DISTRICT_ADMIN_JWT" -H 'content-type: application/json' \
     -d '{"featureOverrides":{"classroomSync":true}}'
   # expect: 403 {"error":"platform_governed_flag","keys":["classroomSync"],...}
   ```
   On production, confirm the running identity-svc image contains the IX03
   commit instead of probing (a pre-IX03 image would WRITE the override).
2. `INTERNAL_SERVICE_TOKEN` is set (same value) on **integration-svc**,
   **integration-svc-worker** and **brain-svc** — the calendar step calls
   brain-svc's service-only route with it:
   ```bash
   for d in integration-svc integration-svc-worker brain-svc; do
     kubectl -n aivo-prod exec deploy/$d -- sh -c 'test -n "$INTERNAL_SERVICE_TOKEN" && echo "$HOSTNAME ok"'
   done
   ```
3. `BRAIN_SVC_URL` is set for integration-svc and the worker (from the
   `aivo-svc-urls` ConfigMap). Without it every import records
   `failed/brain_unconfigured`:
   ```bash
   kubectl -n aivo-prod exec deploy/integration-svc-worker -- sh -c 'echo "$BRAIN_SVC_URL"'
   ```
4. brain-svc's database is migrated to **0350** (`school_calendars.source`):
   ```sql
   SELECT column_name FROM information_schema.columns
    WHERE table_name = 'school_calendars' AND column_name IN ('source', 'source_ref');
   -- expect both rows
   ```
5. The kill switches are documented in the incident channel topic before
   you start: `AIVO_KILL_CLASSROOM_SYNC` (everything) and
   `AIVO_KILL_CLASSROOM_SYNC_CALENDARS` (calendar import only), set on
   integration-svc **and** integration-svc-worker.

## 3. Enable (operator with `flags.manage`)

Stage order — one step at a time, verify (§6) between steps:

```bash
TENANT=<tenant uuid>
# 1. Classroom Sync itself.
curl -sS -X PATCH "$IDENTITY_SVC_URL/api/admin/tenants/$TENANT/flags/classroomSync" \
  -H "authorization: Bearer $OPERATOR_JWT" -H 'content-type: application/json' -d '{"enabled": true}'
# 2. LMS calendar import (this item) — after the district has connected and mapped (§5).
curl -sS -X PATCH "$IDENTITY_SVC_URL/api/admin/tenants/$TENANT/flags/classroomSyncCalendars" \
  -H "authorization: Bearer $OPERATOR_JWT" -H 'content-type: application/json' -d '{"enabled": true}'
# 3. Later, each under its own D-29 approval: classroomSyncSubmissions,
#    classroomSyncFocus, classroomSyncNotifications (but see §4).
```

Each change appends `feature_flag.override_changed` (with `before`/`after`)
to the tenant's hash-chained `district_activity_log`. Read the effective
state back:

```bash
curl -sS "$IDENTITY_SVC_URL/api/admin/tenants/$TENANT/flags" -H "authorization: Bearer $OPERATOR_JWT" \
  | jq '.flags[] | select(.key | startswith("classroomSync"))'
# expect: override true, killed false, effective true for the flags you set
```

integration-svc's **routes** cache a tenant's overrides for **30 s**; sync
jobs and the nightly reconcile read them fresh on every run.

## 4. Known limits (read before promising anything to the district)

- Per-tenant overrides now cover the Classroom Sync routes, every sync job
  (the runner reads the tenant's effective flags), the nightly
  reconciliation, the capability resolver and the calendar import.
- **They do NOT yet cover** IX04 assignment creation / grade passback
  (`lmsWritesEnabled()` in `routes/connectors.ts`, the gate in
  `routes/lms-assignments.ts`), the internal focus route
  (`routes/internal-instructional-focus.ts`) or focus influence
  (`instructional/focus.ts`): those still read the env flags only. Do not
  enable `classroomSyncSubmissions` or `classroomSyncFocus` per tenant and
  expect passback or focus to follow until that is fixed (each gate must
  read the tenant's flags through `resolveTenantSyncFlags`, as the sync
  runner now does; see `changes/IX03.md`, Item 2, "Not changed and why").
- Change-notification renewal still starts only when the env flag is on;
  `classroomSyncNotifications` per tenant has no effect yet.
- **Google Classroom imports no calendar.** Its API exposes no term or break
  dates; readiness records `provider_exposes_no_term_dates`. The district
  must publish a school or district calendar in AIVO.
- An LMS calendar **never** overwrites a hand-entered classroom calendar,
  another LMS course's calendar, or any school/district calendar with
  terms, and never replaces terms with fewer terms. When the school or
  district publishes a calendar later, the LMS classroom calendar yields to
  it automatically. A district calendar that starts governing later (its
  learners are enrolled after the import) is caught by the nightly
  reconcile, which always re-asks brain-svc.
- **A reconnect strands an imported calendar.** brain-svc ties an LMS
  classroom calendar to the connection + course that imported it.
  Disconnecting and reconnecting the LMS creates a NEW connection, so every
  later import for that classroom is `skipped/other_lms_source_owns_calendar`
  and its term dates stop refreshing. A re-map on the SAME connection is
  handled only across a school year: next year's course replaces last
  year's calendar once all of its terms have ended. A mid-year re-map to
  another course strands the calendar the same way. The readiness `calendar`
  row says `STALE`. Recover with §8; the lasting fix (brain-svc letting a
  live connection take over from one that is no longer live) is open — see
  `changes/IX03.md`, Item 2.
- Only all-day course events that read as a school closure become breaks
  (brain-svc's conservative classifier — the same one the ICS importer
  uses). Timed events are class sessions and are ignored.

## 5. Connect and map (district admin, with you on the call)

1. Integrations → connect the LMS with sync mode **`classwork`** (Canvas:
   instance URL + token; Schoology / Google: OAuth).
2. Run **Discover courses** (`POST /api/classroom-sync/connections/:id/discover`).
3. Confirm each course → classroom mapping in the Courses tab
   (`POST /api/classroom-sync/mappings/:mappingId/confirm`). Only CONFIRMED
   mappings (or AUTO_MATCHED when the district made them authoritative)
   sync, and only mapped classrooms receive a calendar.

## 6. Verify

1. Readiness — `GET /api/classroom-sync/connections/:id/readiness`:
   - `rollout` and `capabilities` rows READY; the capabilities read
     (`GET …/capabilities`) shows `CALENDAR_READ: ACTIVE` for Canvas and
     Schoology (`NOT_SUPPORTED` for Google — expected);
   - `calendar` row: `READY` with
     `n/n mapped classroom(s) have term dates (… LMS-imported · … classroom · … school · … district)`,
     or `CALENDAR_MISSING` with the reason (Google exposes none; import is
     off for this district; the LMS course has no term dates; last import
     failed (`<reason>`); no import has run yet), or `STALE` when a
     classroom's LMS calendar came from a course that no longer feeds it
     (reconnect / re-map — §4, §8).
2. **Sync now** (`POST /api/classroom-sync/connections/:id/sync`, domain
   `instructional.full`) and read the run's `counts`: `calendarsPublished`,
   `calendarsUnchanged`, `calendarsYielded`, `calendarsSkipped`,
   `calendarsUnsupported`, `calendarsFailed` (also in
   `GET …/health` → last runs). A second sync with nothing changed must show
   `calendarsUnchanged` and no new calendar row (decided in integration-svc,
   no brain-svc call). The nightly `instructional.reconcile` always asks
   brain-svc again — a school or district calendar, or a learner's
   district, may have changed — and brain-svc answers `unchanged` without
   writing, or `yielded` when a wider calendar now governs.
3. Per course, the CALENDAR cursor says what happened:
   ```sql
   SELECT course_key, status, cursor->>'outcome' AS outcome, cursor->>'reason' AS reason,
          cursor->>'termCount' AS terms, cursor->>'breakCount' AS breaks, cursor->>'at' AS at, last_error
     FROM integration_sync_cursors
    WHERE tenant_id = :'tenant' AND resource_type = 'CALENDAR'
    ORDER BY updated_at DESC;
   ```
4. brain-svc holds the imported calendar —
   `GET /api/brain/pacing/calendars/CLASSROOM/<classroomId>` shows
   `source: "lms"`, the terms and the breaks; compare them with what you
   recorded in §1.4.
5. Learners in the classroom have pacing plans (BX08's refresh runs with
   `reason=calendar_imported`):
   ```sql
   SELECT p.learner_id, p.subject, p.status, p.calendar_id
     FROM learner_pacing_plans p
     JOIN classroom_enrollments e ON e.learner_id = p.learner_id AND e.removed_at IS NULL
    WHERE e.classroom_id = :'classroom' AND p.status = 'active';
   ```
6. Spot-check one learner on one break day. `subject` is required (the
   mapped class's subject); call with the service token, or with the JWT of
   an adult who has a live relationship to the learner:
   ```bash
   curl -s "$BRAIN_SVC_URL/api/brain/<learnerId>/curriculum-context?subject=math&on=<a break date>" \
     -H "x-service-token: $INTERNAL_SERVICE_TOKEN"
   ```
   `calendarState` is `holiday` and `deliveryMode` `holiday_prep`: the
   lesson previews next term (BX08). Repeat with `on=<the first school day
   after it>`: `calendarState` `instruction`, `deliveryMode` `school_sync`,
   and the lesson returns to the class objective.

## 7. Monitor (first two weeks)

| Signal | Where | Act when | Page |
|---|---|---|---|
| `aivo_classroom_sync_calendar_imports_total{outcome="failed"}` | integration-svc `/metrics` | any increase on two consecutive nightly runs | integration on-call |
| `brain_pacing_calendar_lms_imports_total{outcome="skipped",reason="validation_failed"}` | brain-svc `/metrics` | any | integration on-call (the LMS calendar has overlapping or inverted dates — show the district admin) |
| `brain_pacing_refresh_total{reason="calendar_imported",outcome="hook_failed"}` | brain-svc `/metrics` | any | brain on-call |
| sync-log `errors[].code` in `brain_unavailable`, `brain_unconfigured`, `provider_access_denied` | `GET …/health`, `integration_sync_logs` | any | integration on-call |
| readiness `calendar` row not `READY` for a pilot tenant | readiness route | daily check | tell the district admin the reason |

The integration-svc counter has no tenant label; per-tenant truth is the
sync log and the CALENDAR cursors (§6.3).

## 8. Rollback

- **One tenant:** set the override back —
  `PATCH /api/admin/tenants/$TENANT/flags/classroomSyncCalendars {"enabled": false}`
  (or `{"enabled": null}` to follow the fleet default, which is off). Same
  for `classroomSync`. Takes effect on the next job; routes within 30 s.
- **Every tenant, now:** set `AIVO_KILL_CLASSROOM_SYNC_CALENDARS=true` (or
  `AIVO_KILL_CLASSROOM_SYNC=true`) on integration-svc and
  integration-svc-worker and roll the pods.
- **Imported calendars stay** — calendar rows are append-only. To remove an
  LMS calendar's influence on a classroom, publish a school or district
  calendar (the LMS classroom calendar yields automatically) or have the
  school enter the classroom calendar by hand (a hand-entered calendar
  always wins over an LMS one).
- **A `STALE` calendar row after a reconnect or re-map (§4):** the old
  connection's (or old course's) term dates keep governing and can no
  longer refresh. Confirm it — the new connection's CALENDAR cursor (§6.3)
  says `skipped` / `other_lms_source_owns_calendar`, and
  `GET /api/brain/pacing/calendars/CLASSROOM/<classroomId>` shows
  `source: "lms"` with the OLD `sourceRef.externalCourseId` or an import
  older than the reconnect. Then either have the school or district publish
  its calendar (the stranded LMS calendar yields to it; readiness turns
  `READY` with the school/district count), or have the school enter the
  classroom calendar by hand (LMS import then stays off for that classroom,
  `manual_calendar_exists`). Do not reconnect again — every reconnect mints
  another connection. Re-check readiness after the change.
- **Imported classwork:** `DELETE /api/classroom-sync/connections/:id/data`
  (not flag-gated, so it works with the flags off).

## 9. Enablement log

Append one row per change (enable, stage, rollback). Evidence links point
at the artefacts named in §1.

| Date | Tenant (id · name) | LMS | Flags set (on/off) | Approvers (Partnerships · Security) | Evidence links (agreement · admin · CI runs · provider check · DPA) | Operator |
|---|---|---|---|---|---|---|
