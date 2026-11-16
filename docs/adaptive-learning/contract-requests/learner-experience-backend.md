# Learner experience backend contract requests (for Claude/backend)

Status: **OPEN / proposed**, not a description of shipped fields. The phase 1–4
frontend is implemented against the existing contracts and fails closed for these
missing facts. Follow the existing FD-1 contract-request convention: backend names
win; frontend adopts the agreed version in a follow-up. Nothing here authorizes a
client to calculate readiness, re-entry, mastery, consent or support equivalence.

Current source references:
- `packages/lesson-shell/src/types.ts` (prepare, answer, summary, resume vocabulary).
- `apps/web/src/lib/api/lesson-shell.ts` (learning-service paths and local mirror).
- `apps/web/src/lib/api/k-lessons.ts` (Pre-K session/step endpoints).
- `apps/web/src/lib/api/adaptive-learning.ts` (`SessionAdaptiveSummary`).
- [State table and limits](../learner-experience-state-table.md).

Paths below are the existing client-facing service paths. Learning requests travel
through the configured BFF; `/api/lesson-shell/...` is the local mirror, not a new
production endpoint. Update shared runtime schemas/types and service projections
together; no frontend-only payload assertions or new unguarded data routes.

## 1. Prerequisite re-entry receipt and structured next recommendation

### Current gap

`LessonGoal.role` can identify the served target/bridge, but does not identify the
bridge that was satisfied or its supporting evidence. The resolver permits
`return_to_goal` only with a target plus explicit `previousRole: "bridge"`.
Completion has `SessionSummary.nextUp` display text, not a selected next objective
or role. Therefore neither web nor mobile completion infers re-entry from a
finished bridge, a number of sessions, a correct answer, or that string.

### Exact additive proposal

```ts
type ReentryReceipt = {
  receiptId: string;
  fromSessionId: string;
  fromBridgeObjectiveId: string;
  targetObjectiveId: string;
  satisfiedAt: string; // ISO-8601 UTC; server decision time
  evidenceIds: string[]; // persisted, authorized, opaque evidence references
  policyVersion: string;
};

type NextUpV2 = {
  objectiveId: string;
  role: "target" | "bridge";
  action: "prepare" | "continue" | "return_to_goal";
  tutorSlug: string;
  sessionId: string | null; // required non-null for action=continue
  reentry: ReentryReceipt | null;
};

// Add to PrepareLessonResponse and AnswerResponse:
reentry?: ReentryReceipt | null;
// Add to SessionSummary (complete response and stored summary read):
nextUpV2?: NextUpV2 | null;
// Add to SessionAdaptiveSummary for authorized adults:
reentry?: ReentryReceipt | null;
nextUpV2?: NextUpV2 | null;
```

Endpoints / placement:
- `POST /api/learning/lesson-shell/prepare`: top-level `reentry`, tied to the
  **actually served** target in this response. Null/absent on gates/bridge work.
- `POST /api/learning/lesson-shell/:sessionId/answer`: top-level `reentry` only
  when the service has made a durable re-entry decision. It is not permission to
  skip next-prepare gates and is not a promise that another task was served.
- `POST /api/learning/lesson-shell/:sessionId/complete`: `summary.nextUpV2`.
- `GET /api/learning/lesson-shell/:sessionId/summary`: `summary.nextUpV2`.
- `GET /api/learning/learners/:learnerId/sessions/:sessionId/adaptive-summary`
  and `GET /api/learning/learners/:learnerId/adaptive/sessions/latest-summary`:
  top-level adult `reentry`/`nextUpV2`, drawn from the same stored decision.

Semantics / acceptance:
1. Server validates objective lineage, approved target, policy and evidence;
   bridge evidence never becomes enrolled-grade credit by being included here.
2. `return_to_goal` requires role=target, a matching non-null receipt and
   `targetObjectiveId === objectiveId`. A bridge recommendation cannot return.
   Target role alone without provenance is an ordinary target, not proof of return.
3. `prepare` is a recommendation to use the existing prepare flow, not permission
   to bypass inventory, consent, entitlement or support gates. `continue` must
   carry a non-null sessionId for a service-valid continuation of the named
   objective/role; do not manufacture a new session on read.
4. Null means no approved recommendation/receipt currently supplied. Old servers
   may omit fields. Keep the existing `nextUp: string` for display compatibility;
   do not parse it or change its type in place.
5. Persist receipts and preserve IDs/time on replay, resume and summary reads.
   Tenant/learner/session must match; retries must not create duplicate decisions.
   Deny cross-learner reads and never expose another learner's evidence IDs.
6. A historical summary receipt is historical. A new prepare decision is still
   required before showing a newly served target as current. Clients may not set
   `previousRole` merely because a nextUp string names a grade or target.

UI consumers after adoption: web `LessonShellClient`/`CompleteOverlay`, mobile
`TutorStage` completion and existing next-prepare flow; shared `resolveLearnerOutcome`;
web/native `LessonEvidenceExplainer` for adult provenance. Until then, completion
uses its existing continuation and adult copy says return occurs when the service
serves the target again. No inferred return claim is shipped.

## 2. Learner-session Pre-K not-observed outcome

### Current gap

The observation ladder supports `not_observed`, but the inspected learner journey
does not receive it as a service-backed activity-end outcome. Adult observations
are a separate read/write path. `skipKStep()` currently returns `nextStepId`; a
skip alone is **not** proof of a wrong answer, a zero, or no observable response.
The component's another-play/end state is tested with fixtures, not synthesized.

### Exact additive proposal

```ts
type ActivityObservationOutcome = {
  receiptId: string;
  sessionId: string;
  stepId: string;
  source: "learner_session";
  level: "not_observed";
  basis: "activity_ended_without_observable_response";
  recordedAt: string; // ISO-8601 UTC, server time
};
// End/skip/event response, and matching step read model:
observationOutcome?: ActivityObservationOutcome | null;
```

Endpoints / write semantics:
- `POST /api/tutor/k-lessons/:sessionId/steps/:stepId/skip`: accept an idempotent
  `clientEventId: string` (if not already supported); return `observationOutcome`
  alongside existing `nextStepId`. Emit only if the server knows this activity
  ended without an observable response, not on every skip.
- `GET /api/tutor/k-lessons/:sessionId/steps`: expose the same optional outcome
  on the corresponding step result so resume can recover the acknowledged state.
- For the lesson-shell-hosted pre-symbolic path, extend the **closed** client event
  vocabulary on `POST /api/learning/lesson-shell/:sessionId/event` with
  `eventType: "activity_end_requested"`, existing `stepId`/`clientEventId`, and
  `payload: { reason: "all_done" | "try_another_play" }`. This is a request,
  **not** a client claim that the observation ladder changed. The server may emit
  its own `activity_not_observed` event and return `observationOutcome` in
  `ShellEventResult` only after checking the persisted activity/response state.
  Update the event schema, allowlist and durable resume projection together.
  Do not send this proposed string through today's schema as an arbitrary event.

Acceptance:
- No observed response → record a neutral event, not an incorrect attempt or
  independent/supported score. Do not insert zero mastery or mastery-percent data.
- Existing observable response, duplicate end, stale step or unsupported activity
  → null outcome or a typed stale/conflict response; do not erase an observation.
- Scope to authenticated learner/tenant/session/step. Parent/educator observations
  retain their original provenance and are not overwritten by the learner event.
- Persist before acknowledging; replay returns the same receipt. A queued offline
  telemetry operation is not an observation receipt and must not trigger this UI.
- Another play is an explicit learner action using the approved next-activity flow;
  all-done is neutral end/exit. Neither action creates a score or an automatic level.

UI consumers: web Pre-K/pre-symbolic lesson host and mobile K-stage/TutorStage host
adapt the acknowledged `level` into shared `prekLevel`. `LearnerNextStep` /
`LearnerNextStepNative` then offer `try_another_play` and `end_activity` only when
the host can execute those existing flows. No speculative mounting from skips.

## 3. Adult session readability and durable retention/transfer facts

These are follow-ups, not blockers for the honest pending UI already shipped.

### 3a. Readable evidence skills on the existing summary projection

Current independent/supported/uncertain rows provide `skillId` and sometimes a
standard code; the explanation can therefore show a reference, not always a
plain-language skill name. Other adaptive skill projections have catalogue fields,
but the session explainer must not guess a label from an opaque ID.

For both existing adaptive-summary GET endpoints in §1, add to each row:

```ts
skillTitle?: string | null;
skillCatalogueVersion?: string | null;
```

Resolve against the session's pinned catalogue; null on unresolved/retired entries.
Keep IDs/standardCode for traceability. No learner identifiers, clinical labels or
unrelated evidence in the title. Consumers: both adult explainers, preferring the
title while retaining an explicit reference/pending fallback. This does not change
the learner message or count independent credit.

### 3b. Do not turn “done” into retention/transfer evidence

Current `lastingVsDone.transferChecks` and `retentionChecks` have `tracked:false`
and a server note. Keep those values until real evidence is available. If backend
implements tracking, evolve each field on both adaptive-summary GET endpoints as:

```ts
type LastingCheck =
  | { tracked: false; note: string }
  | {
      tracked: true;
      status: "pending" | "observed";
      note: string;
      checkedAt: string | null;
      evidenceIds: string[];
    };
```

`observed` requires persisted valid evidence for the delayed check or new-context
task; `checkedAt` is server time and IDs must resolve within the authorized learner.
`pending` does not mean mastered or failed. A completed session or transfer phase
label alone cannot set observed. Consumers: adult explainers' next/lasting sections.
Do not widen today's literal-false client type until there is a producing service.

## 4. Not backend requests / no new claim needed

- Actual keyboard, screen reader, dynamic-font and device validation remains a
  frontend QA task, not a request to manufacture a service readiness state.
- Register wording is currently shared across registers; different typography and
  targets are frontend behavior, not a missing backend grade inference.
- Mobile has no newly invented learner-help route. Unknown/unsupported host actions
  stay omitted. Existing support-readiness and support-delivery contracts already
  express blocked_recoverable/ready_with_equivalent; no replacement is requested.
- Existing consent, guardian/teacher relationship and tenant authorization must be
  preserved; this feature requests no broader adult or learner access.
- Adult missing optional fields/null contract remain pending/unavailable today.
  These requests do not authorize fabricated zero counts or verified conformance.

## Backend handoff checks

Add schema and route tests for old responses with no additions, null/empty/stale
cases, idempotent retry, cross-tenant/cross-learner denial, bridge-vs-target lineage,
required-support gating after a recommendation, no-response vs observed activity
end, and the distinction between finished work and lasting evidence. Supply
versioned service fixtures before frontend adoption. The existing named frontend
journeys verify current contracts only; they do not test these proposed fields.
