# Workstream G: caregiver access follows the parent's grant

Spec: decision 3 in [`../backend-decisions-2026-11-02.md`](../backend-decisions-2026-11-02.md): "The parent grants access, and anything granted is available to the granted caregiver. Reads that today admit only the owning parent must honour a caregiver's grant for the data it covers; granting and revoking stay with the parent."

Input: the probe in [`../backend-handoff-response.md`](../backend-handoff-response.md) §"§3 verification ask (caregiver typed 403)", which found about 15 parent-shell reads that refused even a caregiver with an accepted grant.

## How a read is decided now

Every switched read calls the canonical learner read policy in `@aivo/db` (`packages/db/src/learner-policy/read-policy.ts`): `authorizeLearnerRead`, or `authorizeLearnerReadTiers` where part of the payload needs a second policy. In family-svc this goes through `verifyLearnerAccess` and `sendLearnerReadDenied`. Nothing is widened by role alone. For a given policy constant the decision is:

1. `PLATFORM_ADMIN`, the learner themself, and the owning parent (`learners.parent_id`) are allowed.
2. A co-parent is allowed through an accepted `guardian` grant or an accepted or active `learner_parents` seat. An ended row in either store blocks it.
3. A live teacher link is allowed, but only when the policy sets `allowTeacher`. The canonical teacher decision applies the revoked, expired and suspended tombstones.
4. An active district caseload is allowed.
5. A caregiver or therapist grant is allowed only when the grant **carries one of the policy's action keys**. Both kinds of grant count:
   - canonical `learner_access_grants` rows, with their `access_grant_permissions` keys;
   - legacy `learner_caregivers` links, which resolve to the keys their `permissions` column records (see "Legacy caregiver links" below).

   For a policy with `sensitiveCategories`, the grant must also carry every listed category. Today the only category in use is `clinical`, which comes only from a clinical key such as `caregiver.support_plan.view` or `caregiver.interventions.view`.

Tombstones always deny:
- A `REVOKED` grant row ends the relationship, and a stale legacy link cannot bring it back.
- An `EXPIRED` row, or a live row past `expires_at`, ends it the same way.
- A `SUSPENDED` grant is never an authority.

A denied caller gets `403 {"error": "Access denied", "code": "<policy reason>"}`. The reason is one of these: `policy.denied_no_grant`, `policy.denied_sensitivity`, `policy.denied_status_revoked`, `policy.denied_status_suspended`, `policy.denied_status_expired`, `authorization_unavailable`.

Two routes keep a different denial body, for compatibility:
- `/learners/:id/language` keeps its client-catalog code and adds the policy reason beside it.
- `/education-context` keeps its deliberate 404 (see the table).

### Legacy caregiver links: exactly what was granted

Follow-up from the integrator: a legacy `learner_caregivers` link must carry exactly the permissions the parent gave it, no more and no less. Before this follow-up, every accepted legacy link resolved to the catalogue's default caregiver keys, whatever its `permissions` jsonb said.

`legacyCaregiverPermissionKeys` in `packages/db/src/learner-policy/action-policy.ts` now decides a legacy caregiver link's keys from that column. Every policy decision, list and effective-permissions read goes through it, because they all load legacy links through `loadLegacyLinkGrants`.

**The legacy vocabulary.** The column's schema default is `["read_summary", "submit_observations"]`. No write path stores anything else: the collaboration invite insert never sets the column, and no route edits it. Each value maps as follows:

| Legacy value | Catalogue key | Why |
|---|---|---|
| `read_summary` | `caregiver.dashboard.view` | The learner's summary dashboard: profile basics, progress summary, activity. |
| `submit_observations` | `caregiver.progress.view` | The key `OBSERVATION_CONTRIBUTE` uses to authorize writing a care-team observation. |
| A caregiver catalogue key, e.g. `caregiver.goals.view` | Itself | Passed through, so a curated row can name keys directly. |
| Anything else, including therapist keys | Nothing | Unknown vocabulary never grants. |

**The rule.**
- `NULL` or absent: the catalogue's default caregiver set, as before.
- **Exactly the column default** (`read_summary` and `submit_observations`, in any order): also the catalogue default. This is my decision and differs from the integrator's literal rule, which was "only NULL or absent falls back". The default is what every write path stores, so it means "the parent never made a choice", not "the parent restricted this caregiver". Reading it literally would cut every existing legacy caregiver down to dashboard and progress keys: they would lose goals, schedule, reports, assignments and resources. That contradicts "an unrestricted legacy caregiver behaves as now". **The integrator should confirm this.**
- Any other array: exactly the mapped keys. For example, `["read_summary"]` gives only `caregiver.dashboard.view`, and `[]` gives nothing.
- Any other shape (an object, a string or a number): nothing. It fails closed.

The sensitivity gate is unchanged. Neither legacy value carries a clinical key, so a legacy link reaches clinical reads only if a catalogue clinical key is named in the column.

Canonical `learner_access_grants` rows are unchanged. They still win over a legacy link for the same relationship.

### New policy constant

None of the existing constants covered the parent intake questionnaire, so one was added in `packages/db/src/learner-policy/read-policy.ts`. It is exported from `@aivo/db` and re-exported by the family-svc shim.

| Constant | Actions | Sensitive | Teacher |
|---|---|---|---|
| `INTAKE_ASSESSMENT_READ` | `caregiver.assessments.view`, `therapist.assessments.view` | `clinical` | no |

The questionnaire holds reported diagnoses, sensory triggers and regulation needs, so the grant needs both the assessments key and the clinical category. Academic-only and view-only presets carry the key without the category, and are denied with `policy.denied_sensitivity`. Unit tests are in `packages/db/src/__tests__/learner-policy.test.ts`.

## family-svc: route by route

"Before" is the behaviour on `claude/great-bardeen-kqpn14` at 496dae380. Every row is a GET.

### Switched to the canonical policy

| Route | Category / policy | Before | After |
|---|---|---|---|
| `/api/family/learners/:id/calendar` | `SESSIONS_READ`, the same policy as `/sessions`, which serves the same lesson rows | Owner or `PLATFORM_ADMIN` only (`parent_owner_required`) | Policy. The events the caller created with `POST /api/family/calendar` stay scoped to the caller (`teacher_user_id = sub`), so a caregiver never sees the parent's events. |
| `/api/family/learners/:id/tutors` | `PROGRESS_READ`. The roster comes from lesson sessions, brain state and the plan. | Owner or `PLATFORM_ADMIN` | Policy |
| `/api/family/iep/:id/goals` | `IEP_GOALS_READ`, the same policy as `/iep/:id/progress` | Owner or `PLATFORM_ADMIN` | Policy |
| `/api/family/iep/:id/goals/:goalId` | `IEP_GOALS_READ` | Owner or `PLATFORM_ADMIN`. Untyped 404. | Policy. The 404 now carries `code: "goal_not_found"`. |
| `/api/family/iep/:id/documents` | `IEP_PROFILE_READ` (clinical). The documents are the full IEP record, like `/iep/:id/profile`. | Owner or `PLATFORM_ADMIN` | Policy |
| `/api/family/iep/:id/report` | Base `IEP_GOALS_READ`, plus two tiers:<br>• `iepProfile` on `IEP_PROFILE_READ`<br>• `learner.functioningLevel`, `brainSummary.activeAccommodations` and `brainSummary.functioningLevelProfile` on `CLINICAL_PROFILE_READ` | Owner or `PLATFORM_ADMIN` | Policy. If the caller lacks a tier, those fields come back as `null`, `[]` or `{}`, with the same keys. |
| `/api/family/iep/:id/dape/profile` | `IEP_GOALS_READ` (motor goals) | Owner, `PLATFORM_ADMIN` or the learner | Policy. The learner keeps access through the policy's self path. |
| `/api/family/iep/:id/dape/activity` | `IEP_GOALS_READ` **and** `CLINICAL_PROFILE_READ`. The activity is adapted to the learner's functioning level and returns it. | Owner, `PLATFORM_ADMIN` or the learner | Policy. A goals-only grant gets `policy.denied_sensitivity`. |
| `/api/family/iep/:id/dape/progress` | `IEP_GOALS_READ` | Owner or `PLATFORM_ADMIN` | Policy |
| `/api/family/interests/:id` | `LEARNER_DETAIL_READ` (learner profile) | Owner only | Policy |
| `/api/family/learner-settings/:id` | Base `LEARNER_DETAIL_READ`. `accommodations` is tiered on `ACCOMMODATION_REQUESTS_READ` (clinical; teachers keep it). | Owner only | Policy. `notifications` and the raw `alignmentPreferences` are the parent's own choices: they are returned only to the owner or co-parent and to `PLATFORM_ADMIN`. A grantee gets `alignmentEffective` instead. A tier the caller lacks is left out of the body. |
| `/api/family/milestones/:id` | `ACTIVITY_READ` | Owner only | Policy |
| `/api/family/streaks/:id` | `PROGRESS_READ` | Owner only | Policy |
| `/api/family/whats-working/:id` | `PROGRESS_READ` (session-outcome analytics) | Owner only | Policy |
| `/api/family/language-profile/:id` | `CLINICAL_PROFILE_READ`. The speech-language profile belongs to the clinician. | Owner or legacy `admin` role. Untyped 404. | Policy. `admin` unchanged. The 404 now carries `code: "language_profile_not_found"`. |
| `/api/family/language-profile/:id/coughdrop-sync/status` | `CLINICAL_PROFILE_READ`. The AAC board is built from the language profile. | Owner or `admin` | Policy. `admin` unchanged. |
| `/api/family/learners/:id/language` (found by re-running the discovery) | `LEARNER_DETAIL_READ` (language preferences) | Owner or `admin`. Answered `403 {code: "LANGUAGE_PREFERENCE_FORBIDDEN"}`. | Policy. The code is kept and `reason: <policy reason>` is added. |
| `/api/family/transition/:id` | `IEP_GOALS_READ` (the IEP's transition component) | Owner or `admin`. Untyped 404. | Policy. `admin` unchanged. The 404 now carries `code: "transition_plan_not_found"`. |
| `/api/family/learners/:id/assessment` | `INTAKE_ASSESSMENT_READ` (new) | Owner or `PLATFORM_ADMIN` | Policy |
| `/api/family/learners/:id/education-context` | `CURRICULUM_HUB_READ` | A token with role `PARENT` that owns the learner, otherwise `404 learner_not_found` | Policy. A caller with no authority for this read (`policy.denied_no_grant`) still gets `404 learner_not_found`, so absent and foreign learners stay indistinguishable; `test/education-context.test.ts` pins that. A caller whose relationship was ended or narrowed gets the typed 403. Service callers are unchanged. |

### Kept parent-only, and why

These still answer `403 parent_owner_required` to a caregiver, even one with a full-support grant. The test pins each of them.

| Route | Reason |
|---|---|
| `/api/access/learner/:id/grants`, `/api/access/learner/:id/invitations` | Grant and invitation management. Granting and revoking stay with the parent (decision 3). |
| `/api/family/collaboration/:id/members` | The team-management view: raw invite rows (invitee emails, statuses, invite metadata) and seat usage against the family's entitlement. Same class as `/team/members`. The roster a caregiver may see is `/api/family/collaboration/:id/contributions`, which already gives an authorized care-team member a redacted projection. |
| `/api/learners/:id/team/members`, `/team/entitlements`, `/team/downgrade-impact` | Team management, entitlements and billing impact. These belong to the account owner. |
| `/api/family/data-export/:id` | Data export is the parent's legal right over the child's record. No grant permission covers it. |
| `/api/family/speech-buddy/consent/:id` | A consent record. The catalogue has no grant permission for the `legal_consent` category, so no grant could cover it. tutor-svc checks consent itself at session start. |
| `/api/learners/:id/curriculum-requests` | The parent's own outbound requests to teachers: the parent's message, recipient emails, and a status computed for the caller. This is the parent's correspondence, not learner data. |

### Not part of this change (other gates, unchanged)

- `/api/family/learners/:id/voice/review-items`: the voice module's own relationship model (`guardian` or `teacher`). Each item is a decision routed to one of those adults, and the list goes with the authority to resolve it.
- `/api/family/learners/:id/holiday-assistant/sessions/:sessionId`: the parent's own assistant conversation.
- `/api/family/compliance/disclosures/:id`: gated on a compliance role (`compliance_role_required`).
- `/api/family/teacher/*`: teacher surfaces.

### Writes

No write was widened. The test sends each of these as a caregiver whose grant carries every caregiver key, and each answers 403:
- `PUT /learner-settings/:id`
- `POST` and `DELETE /interests/:id…`
- `POST /whats-working/:id`
- `POST /transition/:id`
- `POST /language-profile/:id`
- `PATCH /learners/:id/language`
- `POST /language-profile/:id/coughdrop-sync`
- `PATCH /learners/:id/assessment/:sectionId`
- `POST /speech-buddy/consent/:id`
- `POST /learners/:id/reports/request`
- `POST /api/access/learner/:id/invite/caregiver`
- `POST /api/access/grants/:id/revoke` (the caregiver's own grant)

`POST /whats-working/:id` writes nothing, but it is a POST that accepts caller-supplied cohorts, so it stays parent-only.

## tutor-svc: homework reads

These four reads now use `authorizeHomeworkLearnerRead` in `services/tutor-svc/src/routes/homework.ts`:
- `GET /api/tutors/homework/learner/:learnerId` (the list);
- `GET /api/tutors/homework/:assignmentId`;
- `GET /api/tutors/homework/:assignmentId/recognition`;
- `GET /api/tutors/homework/session/:sessionId/state`.

The decision works in three steps:

1. **`PLATFORM_ADMIN` and `DISTRICT_ADMIN`** go through the unchanged `verifyLearnerOwnership` drilldown:
   - `x-support-reason` is required;
   - a `DISTRICT_ADMIN` stays inside their own tenant;
   - an admitted drilldown writes the durable hash-chained `TUTOR_SUPPORT_ACCESS_READ` row.

   An admin never falls through to the policy.
2. **The learner and the owning parent** are admitted as before.
3. **Everyone else** is decided on `authorizeLearnerRead` with `CAREGIVER_ASSIGNMENTS_READ`. This is the policy family-svc already uses for homework shared with a learner. Its keys are `caregiver.assignments.view`, `caregiver.dashboard.view` and `caregiver.progress.view`, and teachers are allowed. A lookup failure is a denial with reason `authorization_unavailable`.

A denial keeps its existing `error` text, carries `code: "learner_access_denied"`, and adds `reason` when the policy decided. Before this change, the assignment and session-state denials were untyped (`{"error": ...}` only); they now carry the code too.

Writes keep `verifyLearnerOwnership`: upload, correction, cancel, session start, message and complete.

Two GETs were left as they were:
- `GET /api/tutors/homework/capabilities?learnerId=` still checks access, but its body is a static list of supported subjects and page limits. It carries no learner data, so there was nothing to widen.
- `GET /api/tutors/homework/parent/:parentId` is the parent's own cross-learner list, keyed on the parent id. It is not a single-learner read, so a caregiver grant, a co-parent seat or a teacher link on one of the children does not open it. Since the port of PR #429 an admin read of it is the same audited drilldown as on the single-learner routes: `x-support-reason` required, a DISTRICT_ADMIN fenced to the parent's tenant and to its own unreleased learners, and one `TUTOR_SUPPORT_ACCESS_READ` row per child served.

## integration-svc: classwork feed

In `services/integration-svc/src/routes/classroom-sync.ts`, `authorizeLearnerRead` became `authorizeLearnerAccess(…, "read" | "write")`.

For the three GETs:
- `/learner/:id/classwork`
- `/learner/:id/classwork/:itemId`
- `/parent/learners/:id/classwork`

two kinds of caller are now decided on `@aivo/db` `authorizeLearnerRead` with `CAREGIVER_ASSIGNMENTS_READ`:
- a `PARENT` or `CAREGIVER` who is not `learners.parent_id`;
- a `TEACHER` who is not the learner's enrolled classroom teacher.

These paths are unchanged:
- the role list;
- the tenant fence (a 404 for a foreign learner);
- the learner-self rule;
- the owner fast path;
- the enrolled-teacher path;
- the admin-role path. This service has no support-drilldown audit of its own, and admins stay tenant-scoped as before.

The practice-state `POST /learner/:id/classwork/:itemId/state` is a write and keeps the old rule. A denial keeps `code: "learner_access_denied"`, and a policy decision adds `reason`.

## Evidence

Server-produced, captured from `services/family-svc/test/caregiver-typed-denials.test.ts` with `G_FIXTURES=1`.

A caregiver with an **academic-only** grant (no clinical key) reads the IEP report. The goal text and progress come back; the clinical tiers come back empty:

```http
GET /api/family/iep/:learnerId/report   →   200
```
```json
{"title":"IEP Progress Report — Kid","generatedAt":"2026-11-02T13:28:11.060Z","learner":{"name":"Kid","gradeLevel":null,"functioningLevel":null,"dateOfBirth":null},"iepProfile":null,"brainSummary":{"version":0,"activeAccommodations":[],"functioningLevelProfile":{},"masteryLevels":{}},"sessionSummary":{"totalSessions":0,"completedSessions":0,"totalXp":0},"goals":[{"goalText":"Run 50 metres with a steady gait","domain":"motor","baseline":"10","target":"80","currentMastery":0,"progressPercent":0,"status":"active","evidence":"Current Brain mastery in motor: 0%. Baseline: 10, Target: 80. No lesson sessions recorded in this domain yet.","sessionEvidence":{"sessionCount":0,"completedSessions":0,"totalXp":0,"lastSessionDate":null}}],"summary":{"totalGoals":1,"activeGoals":1,"metGoals":0,"averageProgress":0}}
```

The same caregiver reads the intake questionnaire. The grant carries `caregiver.assessments.view` but not the clinical category:

```http
GET /api/family/learners/:learnerId/assessment   →   403
```
```json
{"error":"Access denied","code":"policy.denied_sensitivity"}
```

A caregiver whose grant the parent revoked:

```http
GET /api/family/iep/:learnerId/goals   →   403
```
```json
{"error":"Access denied","code":"policy.denied_status_revoked"}
```

tutor-svc, a caregiver with `caregiver.assignments.view` and then one with only `caregiver.meetings.view`, from `tests/homework-caregiver-grant-read.test.ts`:

```json
{"assignments":[{"id":"cb3ab79e-19c5-400d-a354-13cd9406458e","subject":"MATH","status":"READY","homeworkMode":"SUPPORTED","detectedSubject":null,"problemCount":1,"adaptedCount":0,"createdAt":"2026-11-02T13:29:44.748Z"}]}
```
```json
{"error":"You do not have access to this learner","code":"learner_access_denied","reason":"policy.denied_no_grant"}
```

## Tests

- **`services/family-svc/test/caregiver-typed-denials.test.ts`** (extended)
  - The discovered sweep over all 68 learner-scoped GETs now also covers a **suspended** grant and an **expired** grant, beside no grant, a revoked legacy link and a revoked canonical grant.
  - The tombstone reasons are asserted by name.
  - Each switched route is checked against six grants. Four are canonical grants built from the catalogue presets: full support, academic only, schedule and transport, and meetings-view only. Two are restricted legacy links: `["read_summary"]` and `[]`. Each must get exactly the 200, `policy.denied_no_grant`, `policy.denied_sensitivity` or hidden 404 listed in the table.
  - The `["read_summary"]` legacy caregiver must also read `/detail` and `/mastery`, and be denied `/sessions`, `/reports`, `/iep/progress` and `/brain`. The `[]` link must be denied even `/detail`. The unrestricted legacy link (the column default) must keep reading `/sessions`, `/reports` and `/iep/progress`.
  - Granted reads must return the seeded rows, with tiers projected.
  - The calendar's parent-created events must stay with their creator.
  - The kept parent-only reads must still refuse a full grant.
  - Every paired write must refuse a full grant.
- **`services/tutor-svc/tests/homework-caregiver-grant-read.test.ts`** (new, real Postgres). It covers the list, the assignment, its recognition and the session state:
  - a granted caregiver, a legacy caregiver link and a live teacher link read;
  - a grant without the keys, no relationship, and revoked, suspended and expired grants get the typed denial with its reason;
  - on each read, the admin drilldown is still refused without `x-support-reason` and still writes one audit row with it;
  - upload, session start, message and cancel still refuse the granted caregiver. The fake database in `tests/homework-support-access-audit.test.ts` ignores WHERE clauses. It now answers the policy's `{ id }` ownership probe with no row, so "a learner exists" is not read as "the caller owns it".
- **`services/integration-svc/src/__tests__/classroom-sync-caregiver-grant-read.test.ts`** (new, real Postgres).
- **`packages/db/src/__tests__/learner-policy.test.ts`**: tests for `INTAKE_ASSESSMENT_READ` and for `legacyCaregiverPermissionKeys`:
  - `NULL`, absent and the column default in either order fall back to the catalogue default;
  - a restriction maps to exactly its keys;
  - catalogue keys pass through;
  - therapist keys, unknown values and non-array shapes give nothing;
  - the mapped keys decide reads.
- **Existing tests updated:**
  - `services/family-svc/test/ix03-contract-mappings-and-settings.test.ts`: the settings denial for a teacher with no link, and for a learner token that does not name this learner, is now the policy body (`policy.denied_no_grant`).
  - `services/family-svc/test/learner-policy-shim.test.ts`: there are now 35 policy constants, not 34.

### Runs

Local Postgres 16 (`aivo_r2_4`), with the RLS runtime role provisioned (`AIVO_RLS_RUNTIME_DATABASE_URL`).

**After the follow-up** (legacy permissions, tutor-svc homework reads):

| Suite | Command | Result |
|---|---|---|
| family-svc | `npx tsx --test "test/*.test.ts"` | 803 tests: 798 passed, 0 failed, 5 skipped (live clamd and OCR binaries are not installed on this host) |
| tutor-svc | `npx tsx --test "tests/*.test.ts"` | 1348 of 1348 passed |
| integration-svc | `npx vitest run src/__tests__/classroom-sync-caregiver-grant-read.test.ts src/__tests__/ws5-classwork-provider-connection.test.ts` | 14 of 14 passed |
| packages/db | `AIVO_TEST_DATABASE_URL=… npx vitest run src/__tests__/learner-policy.test.ts src/__tests__/learner-policy.db.test.ts` | 35 of 35 passed |
| Typecheck | `npx tsc --noEmit -p .` in family-svc, tutor-svc, integration-svc and packages/db | Clean |

**First round:**
- The full integration-svc suite (`npx vitest run`) ran 819 tests: 809 passed, 10 skipped; 86 files passed and 4 skipped (provider-gated live suites). It was not re-run in full after the follow-up. The legacy-permissions change leaves default legacy links as they were, and the classwork tests pass.
- tutor-svc had one failure, `c05-probe-decision-races` P2, a same-tick timing probe unrelated to homework. It passed when rerun alone, and in the full run above.
- One full family-svc run failed `teacher-parent-invite.test.ts`. That test counts every row in `teacher_parent_invites`, while other test files insert rows into the same table at the same time and earlier runs had left rows behind. Before the runs above I cleared that table. This change does not touch invites.

## What I did not do, and why

- **tutor-svc `/capabilities` and `/parent/:parentId` were not switched.** See the tutor-svc section for why.
- **No write path for legacy permissions.** No route lets a parent edit a legacy link's `permissions`, so the restriction only takes effect for rows written some other way. The canonical grant flow is where a parent chooses keys.
- **Some callers can now read routes they could not read before.** These are consequences of using the canonical policy, not separate decisions:
  - `PLATFORM_ADMIN` now reads interests, settings, milestones, streaks, what's-working and the language reads. family-svc has no support-drilldown audit, and the same fast path already applies to the roughly 40 family reads on this policy.
  - The learner can read their own data on the switched routes.
  - Live teacher links and parent-invited therapists can read the routes whose policy allows them: teachers wherever `allowTeacher` is set, and therapists where the policy lists `therapist.*` keys.
- **Writes are not widened** anywhere (decision 3).
- **No migration was needed**, so 0385 is unused.
- **`apps/**` is untouched.** The web client's `degradeSetupToEmpty` wrapper (handoff §3, question 3) may still show a typed 403 as an empty list.
