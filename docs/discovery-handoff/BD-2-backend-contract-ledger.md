# BD-2 backend contract ledger (onboarding, consent, discovery run)

Audience: the React and native owners building against briefs 02 and 03.
This file lists every wire contract the backend work added or changed, the
shape as the code returns it, what a client has to do with it, and the test
that pins it. Names in this file are the names in the code. If a client needs a
different name, change the backend and this file together.

| | |
| --- | --- |
| Backend commits | `1ae6f788` (assessment-svc, `packages/db`), `3ac3ec81` (web BFF), `39ee40b9` (family-svc, readiness e2e fixture) |
| Service schema | `packages/db` journal `0394_baseline_finalization_state` |
| Web BFF schema | `apps/web` journal `0074_assessment_actor_scope_outbox_snapshot` (includes `0073_consent_decision_authority`) |
| Executed evidence | `docs/e2e/onboarding-discovery-release-certification.md` |

Change classes used below: **new** (did not exist), **changed** (same route,
different behaviour or shape), **additive** (new optional field; an old client
keeps working).

## 1. Discovery run: `assessment-svc /api/baseline/:learnerId/*`

Through the web app these routes are reached at `/api/bff/assessment/api/baseline/...`.

### 1.1 Who may write a run (changed)

`start`, `respond`, `pause` and `finalize` no longer accept "can read this
learner". The caller needs one of four capabilities, resolved from current
rows on every request.

| Capability | Who | `performance` recorded on answers |
| --- | --- | --- |
| `learner_self` | the learner's own session | `learner_session` |
| `guardian_facilitator` | a parent or guardian with a current seat | `adult_mediated` |
| `school_proctor` | `SCHOOL_ADMIN` or `SPED_LEAD` with campus scope, only when the learner's active requirement set has `schoolProctoring: "permitted"` | `adult_mediated` |
| `platform_support` | `PLATFORM_ADMIN` | `adult_mediated` |

Teachers, therapists, caregivers and district admins cannot write a run.

Refusals:

```jsonc
// 403, no relationship at all (unchanged body)
{ "error": "Access denied" }

// 403, a live contributor or school staff without proctoring permission
{
  "error": "assessment_capability_denied",
  "code": "assessment_capability_denied",
  "reason": "input_only_contributor" | "school_proctoring_not_permitted",
  "permitted": ["adult_instrument"],
  "retryable": false
}
```

Client rule: on `assessment_capability_denied`, do not offer the run. Route a
contributor to their own instrument.

Proof: `services/assessment-svc/test/baseline-run-authority.test.ts` (8 cases).

### 1.2 `POST /start` (changed, additive fields)

Request, additive: `learnerAssent: { "given": true }`. Send it only when the
learner said yes on this device. It is stored with the capability of the
session that sent it and is never treated as guardian consent. It is recorded,
not required.

Every 200 now carries `authority: { capability, performance }`.

`/start` always looks for the learner's one unfinished run before opening a new
one. Three outcomes replace the old "new run" behaviour:

```jsonc
// 200, resumed run with an item to serve: unchanged shape plus
{ "resumed": true, "authority": { "capability": "...", "performance": "..." } }

// 200, every answer is saved and the run waits for its finalize
{
  "sessionId": "…",
  "item": null,
  "done": true,
  "resumed": true,
  "awaitingFinalization": true,
  "itemsAnswered": 24,
  "phase": "done",
  "accessContext": { },
  "authority": { "capability": "…", "performance": "…" },
  "finalization": { /* section 1.6 */ }
}

// 409, guardian consent is not effective (start or resume)
{
  "error": "guardian_consent_required",
  "code": "guardian_consent_required",
  "action": "record_consent",
  "retryable": false,
  "state": "parked",
  "sessionId": "…",            // present when a run exists
  "responsesPreserved": true    // present when a run exists
}
```

Client rules:

- `awaitingFinalization: true` means the only valid next call is
  `POST /finalize` with that `sessionId`. Never show a first question and never
  call `/start` again expecting a new run.
- `state: "parked"` is the neutral learner state. The learner surface shows a
  waiting screen with no reason. The adult surface opens the consent step.
- Through the web BFF the same condition is answered earlier, from the BFF
  ledger, as 409 `{ status: "error", error: { code: "COPPA_CONSENT_REQUIRED", action: "record_consent", retryable: false, learnerId } }`.
  Handle both codes with the same step.

Proof: `test/baseline-finalization-state.test.ts` (10), `test/baseline-one-in-progress.test.ts` (12).

### 1.3 `POST /respond` (changed, additive fields)

Request, additive: `operationId` (string, 8 to 64 characters, `[A-Za-z0-9._:-]`).
Generate one per answer and reuse it on every retry of that answer.

Response, additive: `sessionId`, `stateVersion`, and on the last answer
`awaitingFinalization: true` with `item: null, done: true`.

After the last answer the run is `awaiting_finalization`, not `completed`. No
profile exists for it yet.

Lost response recovery: when the answer committed but the response did not
arrive, retry the identical request with the same `operationId`. The server
returns the stored outcome with `replayed: true`: the pending item exactly as
it was frozen, or `done` with `awaitingFinalization`. Nothing is scored twice.
Without `operationId` the retry gets the pre-existing `409 stale_served_item`.

New 409 bodies:

```jsonc
// the run already holds every answer
{ "error": "Session already completed", "code": "baseline_awaiting_finalization",
  "action": "finalize", "retryable": false, "sessionId": "…" }

// another write changed the run between read and write
{ "error": "baseline_session_state_conflict", "code": "baseline_session_state_conflict",
  "retryable": true, "action": "resume" }

// consent was withdrawn mid-run: section 1.2 body with "state": "parked"
```

Client rule for `baseline_session_state_conflict`: call `/start` to re-read the
run, then continue from what it serves. Do not resend the answer blindly.

Proof: `test/baseline-finalization-state.test.ts`, `test/baseline-measurement-persistence.test.ts`.

### 1.4 `POST /finalize` (changed, additive fields)

Receipt fields added to the 200 body:

| Field | Meaning |
| --- | --- |
| `sessionId` | the session named in the request |
| `revisionMatchesSession` | `true` when `adaptiveProfileId` was finalized from this session. `false` only for sessions finalized before revisions recorded their source run; do not present that revision as this run's result |
| `priorGoverningRevision` | `{ id, profileVersion }` of the revision that governed before this run's revision, or `null`. On a rebaseline this is the old profile |
| `alreadyFinalized` | unchanged: `true` on an idempotent replay |

409 outcomes (the run keeps every answer in all of them):

| `code` | Meaning | Client action |
| --- | --- | --- |
| `guardian_consent_required` | consent not effective at finalize; body as in 1.2 | consent step |
| `baseline_prerequisites_incomplete` | pinned requirements unmet; `state: "pending_resolution"`, `sessionId` and `readiness` attached | readiness centre |
| `baseline_session_not_in_progress` | abandoned run; `retryable: false` | `/start` |
| `baseline_grade_unresolvable` | `retryable: true` after the grade is fixed | grade step |
| `bank_integrity_error` | pool no longer verifies | support |

A legacy row whose completion was asserted by an old client, with no
server-held pool, answers `409 { "error": "Session already completed" }` and
is never finalized into a profile. `500 finalize_failed` is retryable; the
session was not completed.

Proof: `test/baseline-finalization-state.test.ts`, readiness e2e S23 to S26, golden journey G5.

### 1.5 `POST /pause` (changed)

Now consent-gated and version-guarded. Response adds `sessionId`,
`stateVersion`, and `awaitingFinalization: true` when the deferral closed the
last open section. It returns `409 baseline_session_state_conflict` when a
concurrent answer won; before, the pause could overwrite that answer and still
report success.

### 1.6 `GET /finalization` (new)

`GET /api/baseline/:learnerId/finalization[?sessionId=…]`. It is readable by
the same capabilities that may write a run (section 1.1); a contributor gets
the typed 403. It returns the unfinished run when there is one, otherwise the
latest finished run, wrapped as `{ "finalization": { … } }`.
`404 no_baseline_session` when the learner never started, or when `sessionId`
is not this learner's.

```ts
// body.finalization
{
  sessionId: string;
  status: "in_progress" | "awaiting_finalization" | "completed" | "abandoned";
  phase: "collecting" | "pending" | "blocked" | "parked" | "needs_resolution" | "finalized" | "abandoned";
  stateVersion: number;
  completedAt: string | null;
  finalizedAt: string | null;
  revision: { id: string; profileVersion: number; guardianReviewStatus: string | null } | null; // this run's only
  priorGoverningRevision: { id: string; profileVersion: number; sourceBaselineSessionId: string | null } | null;
  lastFinalize: { outcome: string; at: string | null; ref: string | null; attempts: number } | null;
  collectionHold: { reason: "guardian_consent_not_effective"; at: string | null } | null;
  policyPin: { requirementSetId; requirementSetVersion; policyHash; readinessSnapshotId };
  pool: { bankId; bankVersion; itemPoolSnapshotHash; selectionVersion; coverageBlueprintVersion };
  startedBy: { capability: string | null };
  learnerAssent: { recorded: boolean; at: string | null; capability: string | null };
}
```

Client rule: `revision` is null until this run has its own revision. Read the
old profile from `priorGoverningRevision` and label it as the earlier profile.

### 1.7 `GET /waiting` (new)

`GET /api/baseline/:learnerId/waiting`. The learner surface's only state
source. It carries no reason, blocker, requirement or adult. Access is the same
as section 1.6.

```ts
{
  projectionVersion: "learner-waiting-1.0";
  learnerId: string;
  state: "ready_to_start" | "in_progress" | "finishing" | "waiting_for_adult" | "all_set";
  canContinue: boolean;
  sessionId: string | null;      // only when the learner can act on it
  itemsAnswered: number | null;
  evaluatedAt: string;
}
```

Proof: `test/onboarding-run-projection.test.ts` (5).

## 2. Readiness, requirements and next action: `assessment-svc /api/assessments/*`

### 2.1 Read access (changed)

One rule now covers readiness, readiness history, requirements, the onboarding
projection and next action:

- a parent or guardian with a current seat: full view;
- school and district staff: full view only when the learner is enrolled at a
  campus in their scope. Sharing a tenant is no longer enough, so a family
  learner with no `school_id` is not visible to a district admin;
- an accepted teacher, therapist or caregiver: readiness as before, and a
  role-minimized onboarding projection and next action (their own obligations;
  no other adult's identity);
- everyone else: `403 { "error": "Access denied" }`.

Writing district or school requirements needs the same campus scope.

### 2.2 `GET /onboarding/:learnerId/projection` (changed)

`projectionVersion` is now `adaptive-onboarding-1.1`. New block:

```ts
baselineRun: {
  state: "consent_required" | "evidence_syncing" | "blocked" | "startable" | "running" | "paused"
       | "responses_complete" | "finalize_blocked" | "saved" | "acknowledged" | "stale_review";
  resolution: {
    action: "record_consent" | "wait_for_evidence_sync" | "resolve_required_inputs" | "start_baseline"
          | "resume_baseline" | "finalize_baseline" | "resolve_finalize_blockers" | "review_profile"
          | "rereview_profile" | "start_first_lesson";
    blockerCodes: string[];
  };
  run: /* section 1.6 */ | null;
  rebaselinePending: boolean;
  activeLearningPermitted: boolean;
  expectedProfileRevisionId: string | null;
}
```

Two behaviour changes a client will see:

- the baseline stage is complete only when no run is unfinished. An older
  governing revision no longer marks a new run complete. During a rebaseline,
  `rebaselinePending` is true and `activeLearningPermitted` says whether
  learning may continue on the earlier profile;
- the official record stage is evaluated per requirement.

### 2.3 `GET /onboarding/:learnerId/next-action` (new)

One typed action for the calling adult.

```ts
{
  projectionVersion: "onboarding-next-action-1.0";
  learnerId: string;
  audience: "primary_parent" | "guardian" | "teacher" | "therapist" | "caregiver"
          | "school_staff" | "platform_support" | "service";
  action: {
    kind: "complete_own_assessment" | "accept_own_invitation" | "resolve_required_contributors"
        | "review_official_record" | "waiting_on_other_adult" | "approve_brain" | "none"
        | /* every baselineRun.resolution.action above */;
    requirementId: string | null;
    evidenceType: string | null;
    sessionId: string | null;
    profileRevisionId: string | null;
    blockerCodes: string[];       // machine codes, never names or emails
  };
  obligations: Array<{
    requirementId: string | null; evidenceType: string; required: boolean;
    scope: string; source: string;
    relationshipStatus: string | null;   // invitation and acceptance
    assessmentStatus: string;            // the instrument
    syncStatus: string;                  // canonical_complete | canonical_pending | none
    completionStatus: string;            // completed | pending | waived | invalid
    counted: boolean;                    // true only when canonical evidence satisfies this requirement now
    receipt: { canonicalSourceType; canonicalSourceId; sourceInstrumentVersion; completedAt; contentHash } | null;
  }>;
  evaluatedAt: string;
}
```

Client rule: `relationshipStatus`, `assessmentStatus`, `syncStatus` and
`completionStatus` are four separate facts. Show "submitted, syncing" when
`syncStatus` is `canonical_pending`; show "counted" only when `counted` is true.
A contributor only receives their own obligations.

### 2.4 Requirements `schoolProctoring` (additive)

`GET` and `PUT /baseline/:learnerId/requirements` carry
`schoolProctoring: "not_permitted" | "permitted"`. Only a district or school
actor with campus scope can set it. The policy hash changes only when it is
`permitted`, so existing pins keep verifying.

### 2.5 Document requirements (changed)

Each required document is satisfied by its own source document. One reviewed
IEP no longer also satisfies `support_plan` or `other_authorized_evidence`.

### 2.6 Teacher and therapist instruments entered by staff (changed)

`POST /api/assessments/teacher` and `POST /api/assessments/therapist` (and the
matching status reads) accept a `DISTRICT_ADMIN` or `SPED_LEAD` only when the
learner is enrolled at a campus in that staff member's scope. A SPED lead needs
an assignment to the learner's campus; a district admin covers the campuses of
its own tenant. Staff whose only tie is the learner's tenant, and any staff for
a learner with no campus, now get `403`. Teachers and therapists with an
accepted relationship are unchanged.

Proof: `test/adult-instrument-staff-scope.test.ts` (3).

Proof for section 2: `test/onboarding-run-projection.test.ts`,
`test/onboarding-projection.test.ts`, `test/baseline-requirements-api.test.ts`,
`pnpm e2e:baseline-readiness` (20 scenarios).

## 3. Consent: web BFF `POST /api/compliance/consent`

Changed. The route now checks decision authority, not read scope.

| Caller | Authority | May record |
| --- | --- | --- |
| a guardian of the learner | `guardian` | methods `in_app_attestation`, `signed_form`, `credit_card`, `gov_id`; scope tokens `ai_tutoring`, `data_processing`, `third_party_ai` |
| district staff with scope over the learner | `district` | method `district_authority`; scope tokens `ai_tutoring`, `data_processing` |
| anyone else, including teachers and contributors | none | `403 CONSENT_AUTHORITY_REQUIRED` |

Grant, 200 `data`:

```ts
{
  id: string; status: "active"; learnerId: string;
  decisionAuthority: "guardian" | "district";
  guardianId: string; method: string;
  scope: string;              // full effective scope, sorted, comma-joined
  policyVersion: string;      // "aivo-consent-policy/2026-11"
  grantedAt: string;
  supersededIds: string[];    // earlier active decisions of this authority, now retired
  alreadyRecorded: boolean;   // true: identical decision existed, nothing written
}
```

Withdrawal (`action: "revoke"`), 200 `data`: `{ revoked: boolean, revokedIds: string[], active: boolean }`.
A guardian withdrawal ends every active decision for the learner. A district
withdrawal ends only the district's. `active` says whether any decision still
stands; collection continues only while it is true.

Errors: `403 CONSENT_AUTHORITY_REQUIRED`; `403 GUARDIAN_MISMATCH` (a guardian
naming another guardian); `422 GUARDIAN_MISMATCH` (district naming a
non-guardian); `422 UNSUPPORTED_CONSENT_METHOD`; `422 UNSUPPORTED_CONSENT_SCOPE`.

District permission, guardian consent and learner assent (section 1.2) are
three separate records. None substitutes for another.

Proof: `apps/web/src/server/__tests__/consent-decision-authority.test.ts` (7),
`consent-ledger.test.ts`, `consent-ordering.test.ts`, `consent-third-party-ai.test.ts`.

## 4. Adult instrument: web BFF `/api/assessments/:learnerId`

Changed. A draft and its receipt belong to one (tenant, learner, respondent,
role). The same adult acting in two roles holds two separate drafts.

`POST /submit` 200 `data` adds:

```ts
receipt: {
  assessmentId: string; learnerId: string; tenantId: string;
  respondentId: string; respondentRole: string; respondentRelationship: string | null;
  submissionVersion: number; instrumentVersion: string | null;
  clientAssessmentId: string | null;   // the id the canonical service dedupes on
  payloadHash: string | null;          // hash of the exact submitted answers
  submittedAt: string | null;
}
```

`409 SUBMIT_CONFLICT` is returned when another request submitted this version
or when the answers changed while the submit was in flight. Reload the draft
and submit again.

The sync worker delivers the snapshot taken at submit, and an acknowledgement
clears only that version. Editing after submit never changes what was
delivered. `syncStatus` vocabulary is unchanged.

Proof: `apps/web/src/server/__tests__/assessment-submission-version.test.ts` (9),
`assessment-submit-outbox.test.ts`, `assessment-store.test.ts`.

## 5. Invitations: `family-svc`

### 5.1 Invite responses (changed)

`POST /api/learners/:learnerId/team/{teachers|caregivers|therapists|parents}/invite`
and the collaboration invite routes return `emailDelivery`:

```ts
{ status: "sent" | "queued" | "pending" | "not_sent" | "failed"; reason?: string }
```

`reason` values for `not_sent`: `seated_existing_account`,
`provider_not_configured`, `already_a_member`, `invitation_already_pending`.
`queued` means the messaging service accepted the message into its own queue;
it is not a confirmed send. The invitation `status` (`PENDING`, `ACCEPTED`) is a
separate fact from the mail.

An invitation is seated `ACCEPTED` at creation only when an account already
exists for the address, that account verified the address, and it holds the
invited role. Every other case is `PENDING` with a single-use link and expiry.

### 5.2 `POST /api/family/collaboration/accept-invite` (changed, additive field)

200 body is now `{ accepted, count, notAccepted }`.

```ts
notAccepted: Array<{
  role: "teacher" | "caregiver" | "therapist" | "parent";
  learnerId: string;
  reason: "account_role_mismatch";
  requiredAccountRole: "TEACHER" | "CAREGIVER" | "THERAPIST" | "PARENT";
}>
```

An account that does not hold the invited role no longer binds the
relationship. The invitation stays `PENDING` and the link stays valid for the
right account. Client rule: when `count` is 0 and `notAccepted` is not empty,
tell the person which kind of account the invitation needs. Do not show
"nothing to accept".

Proof: `services/family-svc/test/invite-eligibility-and-delivery.test.ts` (5).

## 6. Not changed, and open items a client should know

- Readiness blocker codes are unchanged (`@aivo/events`). Consent is
  `required_guardian_consent`.
- The partial unique index is still named
  `adaptive_baseline_sessions_one_in_progress_uq`, so the typed
  `409 baseline_session_in_progress` (`retryable: true`) is unchanged.
- Learner assent is stored when sent and is not yet required by any route.
  Requiring it is a product decision.
- `PLATFORM_ADMIN` keeps the `platform_support` run capability. Removing it is
  an owner decision.
- Decline, expiry, reissue and revocation routes for invitations are unchanged.
- Access-grant invitations (`/api/access/...`) accepted through
  `accept-invite` are not role-gated by this change.
