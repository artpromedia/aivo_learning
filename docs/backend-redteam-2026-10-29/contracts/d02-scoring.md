# D02 scoring / B05 design handoff

Status: frontend implementation in progress. **All additions below are PROPOSED
v1, not existing backend functionality.** Claude's final names win. Read against
`docs/release/2026-10-30-devin-frontend-handoff.md` on
`claude/fervent-thompson-90mq4f` (inspected 2026-10-30).

## Implemented authority, not a proposal

`tutor-svc` owns `POST /api/tutor/surface-submit`. Its real response is
`{surfaceId,learnerId,sessionId,tutorKey,receiptId,correct,score,feedback,
misconceptions,mode,verdict}`. `verdict` is `confirmed|needs_confirmation`;
`needs_confirmation` has `correct:null`, participation only. `receiptId:null`
is UX-only, never progress. This endpoint is currently **not idempotent**;
never automatically replay an unknown POST. The generated api-client operation
has no request/response content schema; it cannot validate this runtime wire.
The existing scratch-pad confirm route confirms recognition, NOT a scoring
receipt or mastery. B05's support ledger and receipt rescore do not exist yet.

## Design dependency 1: server-side support delivery channel

Owner: **learning-svc** orchestrates the lesson/session/step authority;
**tutor-svc** owns served surfaces, grading and immutable scoring receipts;
**ai-svc** generates candidate assistance only, never decides evidence credit.
Claude owns cross-service schema/storage, routing, permissions and rollout.

PROPOSED `POST /api/learning/lesson-shell/:sessionId/support-deliveries`
with authenticated session + `Idempotency-Key:<requestId>` and body:

```json
{"contractVersion":"support-delivery.v1","requestId":"uuid","stepId":"step-2","planVersion":3,"contentVersion":"pack@version:digest","surfaceId":"server-surface","surfaceRevision":"immutable-revision","kind":"hint","inputMode":"aac"}
```

`kind` is `read_aloud|aac|text_access|translation_access|hint|worked_example|
answer_reveal|partner_assistance`; client requests an operation, NEVER its
classification/independence/correctness. Server validates whether translation
changes the target construct. AAC/text input and read-aloud are **access
support**, not automatically instructional help. Hints, taught answers,
worked examples and adult solving assistance are instructional exposure.
Unknown provenance is `unrecorded`, never independent by default.

Successful response (200):

```json
{"contractVersion":"support-delivery.v1","requestId":"uuid","deliveryId":"immutable-id","sessionId":"session","stepId":"step-2","planVersion":3,"contentVersion":"pack@version:digest","surfaceId":"server-surface","surfaceRevision":"immutable-revision","classification":"instructional_assistance","exposure":"hint","ledgerVersion":4,"payload":{"text":"server-approved hint"}}
```

Closed classification: `access_support|instructional_assistance|unrecorded`;
closed exposure: `none|hint|worked_example|answer_reveal|partner_assistance`.
Actor/operator identity, tenant and learner come from verified auth/relationships,
NOT body authority. Server binds every delivery to actor, learner, tenant,
session, step, plan/content revision, served-surface revision and current attempt
lineage. Persist append-only delivery/exposure **before returning payload**.
If ledger persistence fails, return 503 without disclosing assistance. A lost
response may conservatively count exposure; it must never erase exposure.
GET the same route + `/:requestId` replays the committed delivery for its
authorized owner; one key + different body => 409 `idempotency_conflict`.

All other hint/answer channels (existing hint ladder, agent say, brain turns,
another-way/reveal/chat, AI tool deliveries, partner channel) must use this same
server-side write-before-disclosure boundary, not just the new route. Cross-
service delivery uses a durable transactional outbox/commit acknowledgement:
tutor/AI cannot return hint content before learning's ledger commit. No client
`hintsUsed`, playback flag or assertion can prove absence of assistance.

Canonical scoring joins the immutable per-attempt ledger at a bound version.
Responses may ADD `supportEvidence:{state:independent|supported|insufficient|
unrecorded,ledgerVersion:number}` only after this server-side join exists.
No ledger/join outage/unknown channel => non-certifying `unrecorded` or
`insufficient`, not independent. `needs_confirmation` takes precedence over
support classifications; confirming recognition cannot promote to mastery.
Outcome/progress consumers re-read receipt authority; client never awards.

## Design dependency 2: served binding and safe receipt operations

The open/prepare/step/agent-surface projection must carry a server-produced
`servedSurface` object (optional while rolling out):

```json
{"contractVersion":"served-surface.v1","tenantId":"tenant","learnerId":"learner","sessionId":"session","stepId":"step-2","planVersion":3,"contentVersion":"pack@version:digest","surfaceId":"server-surface","surfaceRevision":"immutable-revision","scoringMode":"process"}
```

Record this binding atomically with serving, never derive it from a display ID,
beat index or client normalizer. Reject stale/cross-tenant/cross-learner/session/
step/revision submissions. Never select "latest serve wins" for pinned work.
Do not expose expected answers or rubric scores in the learner projection.

Extend existing POST `/api/tutor/surface-submit`: retain existing fields;
add `operationId`, `servedSurface` and `surface.revision`, require
`Idempotency-Key:operationId`; `surface.scoring` contains **only `{mode}`**
(legacy parser compatibility; grading uses the server-held spec). `response`
contains raw `answer|selectedChoiceId|inkStrokes|geometryActions`, optional
`durationMs|scratchPadSessionId|recognitionBand`, and matching `surfaceId`.
Never accept client `correct`, expected answers or `rubricScores` as authority.
Preserve raw immutable artifact + digest before recognition/scoring. The original
artifact/receipt must stay retrievable under retention/access policy.

PROPOSED `GET /api/tutor/surface-submissions/:operationId?learnerId=&sessionId=`
returns `{contractVersion:"surface-operation.v1",operationId,servedSurface,
status:"pending"|"confirmed"|"failed",receipt?:<real submit payload>,code?:string}`.
Read is scoped to current authenticated principal + tenant/learner/session;
pending is never success, missing/404/501 never means safe to write anew.
Successful submit can remain the existing payload; optional `servedSurface`
echo, when supplied, must match exactly. Receipt lookup needs the full binding.
Same key/body retries replay one receipt; changed body/key reuse => 409.
Until this is implemented clients recover unknown writes by GET only, never a
second POST or a fresh key. No automatic persistence of artifacts to localStorage.

## Design dependency 3: recognition correction / rescore

PROPOSED `POST /api/tutor/scoring-receipts/:receiptId/confirmation` with
`Idempotency-Key:operationId`:

```json
{"contractVersion":"surface-confirmation.v1","operationId":"uuid","servedSurface":{"contractVersion":"served-surface.v1","tenantId":"tenant","learnerId":"learner","sessionId":"session","stepId":"step-2","planVersion":3,"contentVersion":"pack@version:digest","surfaceId":"server-surface","surfaceRevision":"immutable-revision","scoringMode":"process"},"originalReceiptId":"receipt","interpretation":{"text":"learner confirms or corrects captured reading"}}
```

Server locates original receipt + original raw artifact/digest; this is an
interpretation amendment, not replacement of ink/audio or submission of a keyed
answer. Enforce receipt and artifact ownership, retention, revision match,
recognition confidence and permitted confirmation roles. Re-run server scoring
against the ORIGINAL pinned spec; append linked receipt, never mutate original.
Response: existing real submit payload + `originalReceiptId` + full
`servedSurface`; recovery uses the same operation GET above. Do not trust a
learner attestation as mastery proof or clear hint exposure. If a role requires
adult review, return 403 `reviewer_required`; do not locally self-certify.

## Auth, denials, idempotency and acceptance gates

Reuse normal session/BFF authentication and learner relationship/tenant scope;
never accept client grants or service headers. Learner confirmation is permitted
only by server policy. Adult/operator confirmation requires scoped review
permission and server-issued step-up when required (403 `STEP_UP_REQUIRED`);
no privileged retry/UI role override in this learner implementation.

Typed errors: 401 unauthenticated; 403 forbidden/reviewer_required/step-up;
409 stale_surface_revision|stale_step|plan_version_conflict|idempotency_conflict;
422 invalid_response|artifact_unavailable; 404 hidden/not implemented; 501 contract
not implemented; 503 ledger/recognition temporarily unavailable. Profile refusals
remain exactly `profile_authority_withdrawn` (409, retryable:false) vs
`profile_temporarily_unavailable` (503, retryable:true), both workPreserved:true.
Any uncertain response keeps body/key and raw work; no empty/green fallback.

Claude acceptance (real Postgres + cross-service failure injection):

1. Hint ledger insert failure discloses NO hint; timeout after commit recovers
   same payload/delivery and cannot duplicate ledger. Existing channels covered.
2. AAC/text/read-aloud access preserves independence when construct-compatible;
   answer reveal/hint/partner solving downgrades it; unrecorded exposure fails
   closed. Client hintsUsed:0/correct:true never changes classification.
3. Same operation/body yields one receipt; changed body yields conflict; lost
   write is recoverable by GET without duplicate grading/progress.
4. Cross-tenant/learner/session/step/plan/content/surface-revision spoofing denied;
   late old results cannot back current evidence.
5. Uncertain recognition has correct:null and participation only, including
   unsupported modalities; null receipt never enters outcome/mastery.
6. Confirm/correct reuses immutable original artifact and pinned scoring spec,
   appends linked receipt, retains support exposure; no client mastery promotion.
7. Revocation/retention/required step-up fail closed and retain permitted work;
   404/501/malformed payload never appears as empty/saved/independent success.

## Integration allowlist request (no wildcard widening)

Web BFF and native gateway: allow authenticated tutor service POST exactly
`/api/tutor/surface-submit`, GET
`/api/tutor/surface-submissions/:operationId` (only learnerId/sessionId query),
POST `/api/tutor/scoring-receipts/:receiptId/confirmation`; forward
`Idempotency-Key`, no client internal-service headers. learning support-delivery
POST/GET routes above are a backend design dependency, not yet called by this
scoring UI. Permission is still checked by each owning service.

## Frontend implementation / checks

To be filled with exact source/tests and remaining unavailable runtime paths
after implementation. This draft is a design dependency, not service evidence.
