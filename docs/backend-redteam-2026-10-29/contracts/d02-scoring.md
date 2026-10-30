# D02 scoring / B05 handoff — real submit/recovery revision 4

## Binding authority and changes from earlier drafts

Claude's `docs/release/2026-10-30-representation-scoring-contract-decisions.md`
at `14eed1fd6148bd6f51d4633aa431d88b695e8ffb` supersedes earlier drafts.
Accepted design is NOT evidence of a deployed route or completed D06 journey.
Draft 1 (`d8e59cf36`) proposed support/receipt/confirmation; draft 2 added actor
envelope and canonical apply. **Revision 3 removes `served-surface.v1`,
`surfaceRevision` and wire actor/tenant envelope entirely.** The pin is
`servedSurfaceId`: UUID of the actual `tutor_served_surfaces` row. Support appends
the EXISTING lesson-shell event log, NOT a parallel ledger. Canonical apply is
still a proposal, not approved by 14eed. Earlier draft schemas must not be used.

**Revision 4 consumes actual implementation `ebd6ff6ee` + docs `18c2140aa`.**
Recovery no longer requires an invented outer pin or pending/failed variants.
The real serving pin is a TOP-LEVEL `servedSurfaces` map, not a nested field.
New canonical submits require exact UUID and operation-ID echoes to reject old
rolling workers that silently ignore pins. Async durable operation metadata is
now wired to web localStorage and native's existing secureKeyValueStore; no
raw response/body/credentials/scoring result is persisted by this consumer.

Ownership: learning-svc owns canonical lesson progress/atomic apply and events;
tutor-svc owns serve/scoring provenance and receipt lineage; existing profile,
interest and consent services keep their authority. Actor/tenant are verified
auth context and local async scope, never learnerId pretending to be actor.

## Implemented submit, serve projection and recovery

`POST /api/tutor/surface-submit` returns `{surfaceId,learnerId,sessionId,tutorKey,
receiptId,servedSurfaceId,operationId,correct,score,feedback,misconceptions,mode,verdict}`. Verdict is
`confirmed|needs_confirmation`; the latter has `correct:null`, participation,
neither right nor wrong. `receiptId:null` is UX-only, never progress/mastery.
Existing scratch-pad recognition confirmation is not scoring-receipt authority.

Actual `POST /api/tutor/:tutorKey/surface-beats` returns its existing `{beats,meta}`
plus optional `servedSurfaces:[{surfaceId,servedSurfaceId}]` after server-held
scoring rows are persisted. Client-supplied packs or persistence failure do NOT
produce pins. The normalizer joins that array by REAL surface ID only, validates
UUIDs and refuses malformed/ambiguous/missing/conflicting mappings. It never
joins by position, display fallback or latest serve. Nested pin remains an
optional lesson projection, not the real tutor route's wire placement.

IMPORTANT existing live stage fetches `/api/learning/sessions/:sessionId`, not
surface-beats. The learning stage implementation does NOT yet forward this map
or record its own matching tutor serve. The frontend preserves optional top-level
`LessonStageSession.servedSurfaces` through the existing stage runner, but this
forwarding is a BACKEND GAP, not an implemented learning-session contract. Native
lesson-shell steps likewise need server-projected `servedSurfaceId` + actual
`surfaceId`. No second plan is generated on-device to invent a join. Server must
bind the exact content it already served before projecting a pin. Until then
existing unpinned lessons remain unscored by this consumer.

Submit top-level `servedSurfaceId`, `operationId`, header
`Idempotency-Key:operationId`. Exact client submit:

```json
{
  "operationId": "uuid",
  "learnerId": "learner",
  "servedSurfaceId": "b886a0a0-0000-4000-8000-000000000001",
  "sessionId": "actual-session-if-exposed",
  "segmentId": "actual-step-if-exposed",
  "surface": { "id": "actual-surface", "scoring": { "mode": "process" } },
  "response": { "surfaceId": "actual-surface", "answer": "raw work" }
}
```

Optional existing tutorKey retained. Raw response allowlist: answer,
selectedChoiceId, inkStrokes, geometryActions, durationMs, scratchPadSessionId,
recognitionBand and matching surfaceId. No client correctness, expected answer,
rubric scores or hintsUsed proof. `{mode}` is parser compatibility only: the
server-held spec grades. Current receipt persists a response digest, NOT a
general original-artifact body; operations persist the result, not the request.
Durable scratch-pad artifacts exist separately. Original immutable artifact
retention/resolution for general recognition rescore remains backend-open.

No invented session/step/version envelope is required. Pass canonical scope ONLY
where exposed. UI additionally scopes memory/late-response guards to verified
actor + tenant + learner + actual session/step/lesson plan/content versions +
surface ID + serve UUID. Tutor plan versions are not lesson-shell versions.
Missing/invalid pin is unavailable; never forge it or an actual surface ID from
beat index/display fallback. Domain projection needs actual surfaceId too.

Exact pin selects exact serve, never latest; actual route checks tenant, learner
and surface, NOT session/step/plan/content binding. It accepts sessionId/segmentId
from the caller for the new receipt; matching echoes are necessary but NOT proof
of canonical session authority. Backend must add canonical session/step/version
validation before lesson rollout/apply. Omission preserves legacy compatibility, but this consumer
does not use that weaker fallback. Same key/body replays one receipt; changed
body is 409 idempotency_conflict. Unique (tenant,learner,operationId) stores hash
and durable response. Migration 0361 defines RLS and the unique operation index;
receipt + result commit in one transaction, concurrent duplicates replay winner.

Actual recovery GET `/api/tutor/surface-submissions/:operationId?learnerId=`
has only learnerId query (no invented sessionId query):
`{contractVersion:"surface-operation.v1",operationId,status:"confirmed",
receipt:<exact stored submit payload>}`. There is NO outer servedSurfaceId and
no pending/failed success variants. Unknown operation is
`404 {error:"operation not found",code:"operation_not_found"}`. Existing auth
and learner/tenant relationship checks gate both POST and GET. Operation ID is
1–128 chars without whitespace/colon; body/header must agree (400 otherwise).
Same ID with changed body is 409 idempotency_conflict; foreign pin is
409 stale_surface_revision, malformed pin 422. Returned receipt must carry the
EXACT requested operationId + UUID, surface/learner and session (null when none
was sent). Missing echoes from old rolling workers, wrong receipts or malformed
2xx remain UNKNOWN and never award/advance. needs_confirmation requires null
correctness; confirmed requires boolean. Null receipt is still UX-only.

The implemented backend permits exact-body/same-key POST replay after typed404.
This consumer deliberately remains GET-only for unknowns; it NEVER substitutes
a fresh operation or replays a missing body after navigation/restart. A persistent
404 stays unknown (including operations whose first write never arrived). Retry
checks can therefore remain unresolved: UI says ask the tutor to review, not
start a fresh attempt; backend/operator reconciliation or a future exact-body
retry flow is needed to resolve that case. This limitation is not a success.

Operation metadata hydrates BEFORE any POST; operation ID + exact scope key
(actor/tenant/learner/session/step/plan/content/surface/pin) + optional original
receipt reference are saved BEFORE send. Verified actor+tenant are required.
Web injects async localStorage, native injects existing secureKeyValueStore.
Raw body/artifact, auth token, score and receipt payload stay memory-only. On
restart/remount/scope revisit, metadata restores only the original GET identity,
not a replacement POST. Corrupt/mismatched/unreadable storage blocks POST in
unknown state; Check retries hydration. Write failure blocks send and retains
editable work while mounted. Late actor/logout/scope hydration/writes cannot
send or publish into the current scope. Markers are not discarded or rekeyed on
404; no auto-purge of unresolved operations. Lifecycle cleanup/reconciliation
must preserve this invariant. No cross-device/cross-tab locking is claimed.
Restored UI explicitly explains that only the request reference is retained,
not a copy of raw work. Native adapter reuses secureStoreKey's valid-key encoding.

## Accepted support delivery: existing lesson event stream

Owner learning-svc, scoring join tutor-svc. Existing hint_requested/scaffold_applied
events already feed resolveLessonShellVerdict/server_recorded lesson receipts.
Append richer events to THIS system, never a second ledger.

Accepted route design POST
`/api/learning/lesson-shell/:sessionId/support-deliveries`, no query,
Idempotency-Key:requestId; body `{contractVersion:"support-delivery.v1",requestId,
stepId,planVersion,contentVersion,servedSurfaceId,kind,inputMode?}`. Only actual
lesson versions/scopes. Kinds read_aloud|aac|text_access|translation_access|hint|
worked_example|answer_reveal|partner_assistance. Server decides classification
access_support|instructional_assistance|unrecorded and exposure
none|hint|worked_example|answer_reveal|partner_assistance.

Response proposal: 200 `{contractVersion:"support-delivery.v1",requestId,deliveryId,
sessionId,stepId,planVersion,contentVersion,servedSurfaceId,classification,exposure,
ledgerVersion,payload:{text?:string}}`; ledgerVersion is existing event-stream
version, not a new store. GET same route + /:requestId returns committed delivery.
Same key/body replays; changed body conflicts. Projection awaits published source.

Append immutable events BEFORE assistance disclosure; persistence failure -> 503
without payload. Response loss may over-count, never erase exposure. ALL existing
hint/chat/reveal/AI/partner delivery channels share write-before-disclosure and
durable cross-service commit acknowledgement/outbox. Read-aloud/AAC/text access
are access support, not automatically hints; translation must preserve construct.
Access barriers are never scored misses. Instructional exposure stays separate.

Only after join exists may scoring add `supportEvidence:{state:independent|
supported|insufficient|unrecorded,ledgerVersion:number}`. Missing join/unknown
channel/outage stays non-certifying. needs_confirmation takes precedence; client
attestation cannot prove independent work. No invented frontend hint channel.

## Accepted confirmation interpretation/rescore

POST `/api/tutor/scoring-receipts/:receiptId/confirmation`, no query,
Idempotency-Key:operationId. Client proposal pending source:
`{contractVersion:"surface-confirmation.v1",operationId,servedSurfaceId,
originalReceiptId,interpretation:{text:string}}`.

Server locates original immutable artifact/digest and ORIGINAL pinned spec.
Interpretation amendment only, never replacement ink/audio or client correctness.
Append NEW receipt linked originalReceiptId; original stays immutable. Proposed
response existing submit payload + originalReceiptId + servedSurfaceId, with
server-attributed confirmer/role and verdict confirmed. Same operation recovery.
Support exposure stays intact through normal observation policy: no promotion
to independent mastery. Policy permits learner self-confirmation or returns 403
reviewer_required. UI cannot override. Accepted DESIGN, not deployed route.

## Remaining unapproved proposal: canonical receipt-to-learning apply

Owner learning-svc with verified tutor receipt boundary. Proposed POST
`/api/learning/lesson-shell/:sessionId/surface-receipts/:receiptId/apply`, no query,
Idempotency-Key:operationId; body `{contractVersion:"surface-apply.v1",operationId,
servedSurfaceId,stepId,planVersion,contentVersion}` with actual lesson scope only.
No client correct/score/mastery/reward/hint count/replacement artifact.

Server validates actor/tenant/relationship/versions, resolves immutable receipt,
artifact/recognition lineage and EXISTING support events, atomically applies
canonical answer/progress once per receipt lineage even with different keys.
Same key/body replays, changed body conflicts. Supersession is server-owned.
Suggested 200 `{contractVersion:"surface-apply.v1",operationId,servedSurfaceId,
receiptId,status:"applied",answerResponse:<existing AnswerResponse>}` only after
durable commit; 202 pending has no answerResponse. Proposed GET
`/api/learning/lesson-shell/:sessionId/surface-receipt-applications/:operationId`
returns pending/applied/failed, canonical response only after commit; outbox and
deduplication survive response loss/cross-service failure. Deny receipt_superseded,
receipt_already_applied or receipt_not_applicable; retain permitted work.

Uncertain/supported/unrecorded work retains classification; only learning policy
decides retry/advance, never optimistic solved/XP. Frontend does NOT call this
proposal. Bound domain panels suppress ordinary answer/"got it" duplicate writes
and explicitly state receipt HAS NOT updated lesson and sync is unavailable.
Do not enable pins on REQUIRED lesson steps until bridge + engine integration
exist. Unbound legacy tasks retain canonical answer path. Explicit rollout
blocker, not a successful complete journey. Work remains editable while mounted.

## Auth, errors and integration allowlists

Reuse session/BFF headers and learner relationship/tenant policy. Actor from web
verified session (actual impersonator where applicable), native currentUser.userId;
learnerId is subject. No client grant/internal service header. No learner step-up;
operator HIGH_RISK action uses existing server policy/403 STEP_UP_REQUIRED.

401 unauthenticated; 403 forbidden/reviewer_required/STEP_UP_REQUIRED; 409 pin/scope/
stale-step/plan-version/idempotency conflict; 422 invalid_response/artifact_unavailable;
404 hidden/unimplemented; 501 unimplemented; 503 support/recognition unavailable.
Profile: 409 profile_authority_withdrawn retryable:false versus 503
profile_temporarily_unavailable retryable:true, both workPreserved:true.
All failures retain permitted raw work, no fabricated green/empty/award fallback.

Integration owns exact BFF/gateway allowlists: real tutor POST
`/api/tutor/surface-submit` and GET `/api/tutor/surface-submissions/:operationId`
with learnerId query only; forward Idempotency-Key. Web transport paths are
`/api/bff/tutor/api/tutor/surface-submit` and
`/api/bff/tutor/api/tutor/surface-submissions/:operationId?learnerId=`.
Real serving POST is `/api/tutor/:tutorKey/surface-beats`, not called to create
a second learning plan. Proposed POST
`/api/tutor/scoring-receipts/:receiptId/confirmation` and learning support/apply
routes remain unimplemented and must not be enabled as real runtime contracts.
Individually encode/validate params; no wildcard grants or backend BFF edits here.

## Source/tests and acceptance

Source: apps/web/src/lib/tutor-stage/{surfaceScoring,useSurfaceSubmission}.ts;
web/native SurfaceReceiptReview.tsx, TutorSurfaceRenderer.tsx, live lesson domain
panels, web LessonShellClient.tsx, native TutorStage.tsx; shared ClientStep,
clientStepSchema.ts, TutorStageSurfaceSpec, beatAdapter.ts retain actual pin.
useBeatRunner.ts stops client grading/help turns from choice/expected-answer
metadata. Namespace surfaceScoring in source English, no generated catalog edits.

Tests: web surfaceScoring.test.ts/useSurfaceSubmission.test.tsx and native
surface-scoring.test.tsx: UUID projection/no envelope, raw allowlist, malformed
receipts, no duplicate POST/answer, GET recovery, uncertainty/support/null receipt,
correction 501, profile refusals, preserved work and late actor/tenant/serve guards.
Transport fixtures are UNIT evidence, never real-service evidence.

Revision 4 adds actual top-level map/no-outer-pin recovery fixtures, mandatory
echo checks for missing/null/malformed/foreign UUID and missing/wrong operation,
cross-session/learner/surface mismatches, typed404 no-rekey, web restart recovery,
async hydration/write-before-send and stale actor guards, corrupt/read/write
storage failure and simulated native restart using injected secure adapter.

Parent reports running SQL-backed b02-ops-status.test.ts and
b05-idempotent-submit.test.ts after migration0361: 3 tests/2 suites PASS, 0 skips.
That is attributed parent API evidence, NOT tests executed here, deployed UI
evidence, support/rescore/apply completion or D06. Earlier DB-gated skips are
not passes. This branch's evidence remains focused client unit/type/lint checks.

Revision 3 local validation: shared lesson-shell build, web lint/typecheck and
91 focused tests passed; native 21 component tests/typecheck passed. Native has
no lint script; explicit web-config ESLint inspection is used instead (0 errors,
2 existing hook warnings). Native component command is `npm run test:components
-- --runInBand src/__tests__/components/surface-scoring.test.tsx
src/__tests__/components/d02d03-domain.test.tsx`, NOT the node-unit `npm test`
runner. No UI/device,
broad Mobile E2E/CI, deployment or D06 qualification claimed. Full D06 blocked.

Revision 4 local validation: 110 focused web tests (8 files), 25 focused native
component tests (2 suites), both typechecks and web lint/anti-fabricated-success
guards passed. Explicit changed native ESLint has no errors (existing hook
dependency warnings remain). Async injected-store tests simulate restart; they
are not device or deployed-service testing. Exact pre-commit/commit-msg hooks
are run before this follow-up commit; no dependency/lockfile change is needed.

Claude acceptance needs real Postgres/cross-service failure injection: ALL-channel
write-before-disclosure, existing event join/no parallel ledger, exact pin/auth
denials, same-key replay/body conflict/response-loss recovery, uncertain correct:null,
immutable artifact/linked rescore/support preservation, retention/revocation/
step-up, canonical apply once without client correctness, outage/malformed never
fabricated success.
