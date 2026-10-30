# D01 representation requests: frontend/backend handoff

**Authoritative rulings supersede the earlier draft:** `docs/release/2026-10-30-representation-scoring-contract-decisions.md` at `claude/fervent-thompson-90mq4f@14eed1fd6148bd6f51d4633aa431d88b695e8ffb`. That branch is not merged here. Rulings are decisions, not evidence of shipped representation endpoints.

## REAL versus PROPOSED

The authoritative backend handoff is `docs/release/2026-10-30-devin-frontend-handoff.md` on `claude/fervent-thompson-90mq4f@8c8cdc6f0`. That branch has not been merged here. Its **Not available yet** section explicitly says B03's versioned explanation-strategy contract (change-example, simplify-words and change-response-method as distinct operations) is open. The entire representation offers/request/receipt/apply family and the additive representation explanation described below are **PROPOSED**, not evidence of an existing service. Until implemented, the frontend fails closed as unavailable; it never claims a delivery on 404, 501, invalid data or an unconfirmed apply.

REAL on the backend branch (per that handoff): governed-profile refusals are `409 {error:"profile_authority_withdrawn",code:"profile_authority_withdrawn",retryable:false,workPreserved:true,reason:...}` and `503 {error:"profile_temporarily_unavailable",code:"profile_temporarily_unavailable",retryable:true,workPreserved:true}`. The UI repeats that work is saved, hides offers, offers no retry for withdrawal, and retries temporary failures without changing a pending request key. `dual` propagates typed service refusals without falling back locally.

REAL: B01 ignores human-supplied functioningLevel, gradeBand, masteryRecords, recentOutcomes, recentlyCovered and interestProfile on tutor plan/surface-beats calls; it loads server-owned context. The representation request body here sends none of these (checked `apps/web/src/lib/api/lesson-representations.ts` and `apps/web/src/lib/lesson-shell/representations.ts`). Stop/pause and sensory cautions are enforced by planning, themed activities have `themed:<slug>` in `activity.tags`, and fatigue and `learner_theme_uses` are server-owned; the frontend does no seen-recently bookkeeping. Per-action alternatives are not in the real availability contract; the `alternatives` below are proposed.

PROPOSED mapping to B03: nature_example, another_example and plain_example → change-example; plain_example removes the theme. simplify_words is reserved and **out of v1** pending linguistic validation: the parser tolerates it but no action is offered or sent. Unknown kinds are ignored. Response-method changes use the existing POST `/api/learning/lesson-shell/:sessionId/response-method`, never a representation kind; the current method changes only on a matching server acknowledgement. Compatible-method filtering remains server-offer driven. show_me and read_aloud are access supports; attempts under access barriers are recorded, never scored and never a miss. break remains an existing support concept; these representation offers are proposed.

## Scope and ownership

PROPOSED cross-service ownership: learning-svc owns canonical lesson state, position/progress, offers, durable receipts, versions, and atomic apply; tutor-svc generates and projects representations and owns served scoring provenance. Generation is delegated to tutor-svc via a named internal service call (`x-internal-service`, tenant-scoped); tutor-svc applies its existing `resolveInterestContext` stop/pause/caution/fatigue constraints. Learning-svc does not reread interest/sensory stores and re-decide: there is one constraint engine. Profile, interest and consent remain owned by their existing authorities. A generated revision becomes live only on atomic apply; a theme-only change does not rewrite history. Web and native consume the same web hook in memory, scoped by learner, session, step id/index/role, planVersion and contentVersion. The local mirror is attempted only for setup-degrade; a missing route is unavailable. Theme stop/pause in the existing teaching-plan chip applies to **new lessons**, not retroactive changes.

Pending intent is held only in client memory and is lost on reload or restart. The server **must** expose the current pending requestId and original request body for the scope on offers/receipt reread so a client can resume the same receipt rather than mint a new operation. This recovery field and client resume behavior are **remaining work**, not implemented: the current offers parser ignores such a field and the client may start a fresh operation after restart. Safe implementation needs a defined pending payload, authorization, version/scope and receipt-matching rules, and a recovery path that cannot accidentally repost a different body on 404.

| Client state | Web and native behavior |
|---|---|
| idle | server-available offers only; compatible response methods filtered |
| requesting / pending | busy, no success claim |
| delivered / applying | getting ready; no splice yet |
| applied | matching HTTP 200 ack then in-place splice; narration and visual shown |
| failed / refused | failure/reason and server-proposed alternatives; retry only when allowed |
| uncertain / apply_uncertain | retry same intent/key or same apply body |
| stale | clear choices, re-read current scope |
| unavailable / unauthorized | no choices, no success |
| profile_withdrawn | work saved, no choices or retry |
| profile_unavailable | work saved, retry; preserve operation and current lesson |

## REAL existing consumed contracts

* `GET /api/learning/learners/:learnerId/sessions/:sessionId/adaptation-explanation` via `apps/web/src/lib/api/explanations.ts`: reads top-level `explanation`; service 404 no decision maps to null. Existing type contains decisionId, learnerId, sessionId, decisionType, reasonCodes, learnerSafeExplanation, adultExplanation, evidenceRefs, evidenceChannels, curriculumTarget, accessPlan, masteryOutcome, confidence, uncertainty, freshness, profileRevision, curriculumVersion, modelVersion, fallbackReason and createdAt. The existing receipt component reads adultExplanation, reasonCodes, confidence, freshness, uncertainty, profileRevision, modelVersion and curriculumTarget; it is not newly mounted. Parent and native panels obtain session ID from the newest adaptation event; absent event means no session report. The real response has no representation section. The route's `requireLearnerAccess` read projects learner-safe data for self and full explanation for authorized adults; adult representation explanation must be restricted to adult-authorized reads.
* `POST /api/learning/lesson-shell/:sessionId/response-method` body `{method,clientEventId?}`, response `{accepted:boolean,method}`; methods are tap, voice, type, move, aac, switch, partner, look. `apps/web/src/lib/api/lesson-shell.ts#setLessonShellResponseMethod`.
* `GET /api/bff/tutor{sessionRoute}/:agentSessionId/plan` consumes `{status?,plan:{planId,planVersion,goal,whyThis,stages:[{segmentId,stage,responseMethodOptions}]}}`. `sessionRoute` is server-advertised and validated; planVersion is integer >=1, goal nonempty, invalid stages/methods are dropped. `contextAnchor` is not consumed by this parser. Explicit tutor-svc no-plan 404 means none; other errors/malformed plans mean unavailable. Source: `apps/web/src/lib/api/learner-plan.ts`.

## PROPOSED v1 wire contract

All paths below are learning-svc paths; browser/native BFF prefix is `/api/bff/learning`. GET reads use learner/caregiver bearer token and `requireLearnerAccess` read authorization; POST request/apply use `requireLearnerAccess` write authorization. Adult explanation uses authorized adult read. **No step-up for learner representation requests**. Server must authorize tenant, learner, session and action, not trust client-supplied scope.

Notation: all object fields required unless marked `?`; S = nonempty string, N = nonnegative integer, B = boolean, nullable = string or null. Unknown kinds/methods in lists are dropped; malformed required fields fail closed. The actual parsers are authoritative for exact validation.

* v1 Kind = `nature_example|plain_example|another_example|show_me|read_aloud|break`; `simplify_words` is reserved, not actionable. method = `tap|voice|type|move|aac|switch|partner|look`.
* Binding = `{stepId:S,stepIndex:N,objectiveRole:"target"|"prerequisite_bridge"|null,objectiveDigest:S}` (opaque server-issued digest, same scope on offers and delivery). The lesson-shell step schema uses `bridge`, mapped to `prerequisite_bridge` only for binding comparison; replacement steps retain engine `bridge` and must match the original step role.
* `GET /api/learning/lesson-shell/:sessionId/representations?stepId=<id>&planVersion=<n>`, no body → `{contractVersion:"representation.v1",sessionId:S,stepId:S,planVersion:N,contentVersion:S,stepBinding:Binding,profile:{status:"current"|"stale"|"withdrawn"|"missing",asOf:string|null},offers:[{kind:string,available:B,unavailableReason?:"content_unavailable"|"theme_stopped"|"theme_paused"|"quota_exhausted"|"profile_withdrawn"|"not_supported_for_step"|null}],responseMethods:[{method:string,compatible:B}],current:{representationId:string|null,revisionId:string|null,kind:string|null}}`.
* `POST /api/learning/lesson-shell/:sessionId/representations`, no query, body `{requestId:S,stepId:S,planVersion:N,contentVersion:S,kind:Kind}` → Receipt. requestId is a valid attempt key (1–128 characters, no whitespace or colon; UUID or existing `eid()` fallback). Same key + same body returns same receipt; same key + different body is 409 `idempotency_conflict`. A lost response is recovered by GET first, then exact same POST only on absent receipt.
* `GET /api/learning/lesson-shell/:sessionId/representations/:requestId`, no query/body → Receipt.
* Receipt = `{contractVersion:"representation.v1",requestId:S,sessionId:S,stepId:S,kind:Kind,basePlanVersion:N,contentVersion:S,status:"pending"|"delivered"|"failed"|"refused"|"applied",pollAfterMs?:number >= 0,failure?:Failure,delivery?:Delivery}`. failed/refused require Failure. Failure = `{code:"generation_timeout"|"quota_exhausted"|"media_failed"|"content_unavailable"|"profile_withdrawn"|"profile_stale"|"stale_step"|"plan_version_conflict",retryable:B,alternatives:[string]}`.
* Delivery required for delivered/applied: `{revisionId:S,representationId:S,planVersion:N,objectiveId:S,stepIndex:N,stepBinding:Binding,replacementStep:ClientStep,media:{visual:Visual,narration:{text:S,audioUrl?:string|null,durationMs?:number >= 0|null},responseActivity:{stepKind:S,responseMethods:[string]}}}`. Visual is exactly `{kind:"image",url:S,altDescription:S}` or `{kind:"diagram"|"scene",altDescription:S}`; diagram/scene require replacementStep.visual. ClientStep must pass `apps/web/src/lib/lesson-shell/clientStepSchema.ts`: server-held step answers, choice correctness, scene answer targets and other stripped fields are forbidden. Every media part is bound to this revision.
* `POST /api/learning/lesson-shell/:sessionId/representations/:requestId/apply`, no query, body `{revisionId:S,planVersion:N}` → HTTP 200 `{status:"applied",requestId:S,revisionId:S,planVersion:N}`. Idempotent on requestId + revisionId. Client splices only after all ack fields match.
* Proposed addition to existing `GET /api/learning/learners/:learnerId/sessions/:sessionId/adaptation-explanation`, no query/body: top-level `representations:{contractVersion:"representation-explanation.v1",asOf:S,profileFreshness:{status:"current"|"stale"|"withdrawn"|"missing",asOf:S|null},deliveries:[{requestId:S,stepId:S,objectiveLabel:S,kind:S,status:"applied"|"failed"|"refused"|"pending",requestedBy:"learner"|"adult"|"system",reasons:[{code:S,label:S}],failureCode?:S|null,deliveredAt:S|null}],missingEvidence:[{code:S,label:S}]}`. Objects are strict. Absent/malformed → unavailable, valid empty deliveries → no changes; absent explanation means section is not exposed. Use factual, action-based labels, not learning-style claims.

## Denials and version policy

| HTTP/code or condition | Client state |
|---|---|
| 401/403 | unauthorized |
| 404 or 501 / representation_contract_unavailable | unavailable (except recovery GET absent → same-key POST) |
| 409 stale_step or plan_version_conflict, or scope/binding mismatch | stale, discard old offers and refresh |
| 409 profile_authority_withdrawn | profile_withdrawn, work saved, no retry |
| 503 profile_temporarily_unavailable | profile_unavailable, work saved, retry |
| network/timeout/5xx after POST | uncertain; apply failure → apply_uncertain |
| failed/refused receipt | failed/refused with typed failure; invalid delivered media → recoverable media_failed |
| other malformed response | unavailable; 409 idempotency_conflict is not success |

PROPOSED `planVersion` is lesson-shell `state.adaptive.planVersion`, never TutorLearningPlanV2's planVersion; `contentVersion` is exactly the served version passed to `activeQuarantinesFor({contentVersion})`. The client uses lesson-shell prepare/resume values, or reads the existing session endpoint when fresh prepare omits contentVersion, accepting the read only when its planVersion matches prepare. A missing or mismatched version fails closed. The server must increment planVersion for a delivered revision, pin basePlanVersion and contentVersion, and echo the exact binding/digest; the revision becomes live only on atomic apply. The client checks identity and equality but does not itself enforce an increment. Tutor-svc generates/projects and learning-svc atomically applies through the canonical engine in place, preserving objective and position. Variants must use reviewed source material, pass the quarantine probe on the content digest and existing safety/media controls, and model-composed variants must be validated before serving without silently widening review coverage. A delivered themed representation writes `learner_theme_uses` for fatigue. Map quarantined/withdrawn content to learner-facing `content_unavailable`. B05 owns instructional-assistance and answer-exposure classification. The client does not mutate score or progress itself. Persist delivered representation and record idempotent apply. Never ship an answer-bearing server step. Ensure visual, alt description, narration and response activity all belong to the same revision.

## SYNTHETIC examples (not live responses)

Common request (POST, synthetic): `{"requestId":"req-1","stepId":"step-1","planVersion":3,"contentVersion":"c1","kind":"plain_example"}`.
The following receipt snippets use this common envelope `{"contractVersion":"representation.v1","requestId":"req-1","sessionId":"s1","stepId":"step-1","kind":"plain_example","basePlanVersion":3,"contentVersion":"c1"}`; merge each snippet into it:

* pending: `{"status":"pending","pollAfterMs":1000}`
* delivered image: `{"status":"delivered","delivery":{"revisionId":"r1","representationId":"p1","planVersion":4,"objectiveId":"o1","stepIndex":0,"stepBinding":{"stepId":"step-1","stepIndex":0,"objectiveRole":"target","objectiveDigest":"d1"},"replacementStep":{"id":"step-1","stage":"learn","kind":"teach","prompt":"Example","objectiveRole":"target"},"media":{"visual":{"kind":"image","url":"https://example.test/image.png","altDescription":"A tree"},"narration":{"text":"A tree"},"responseActivity":{"stepKind":"teach","responseMethods":["tap"]}}}}`
* delivered scene: same synthetic delivery as image, but `replacementStep.visual={"type":"scene","emoji":"🌳","caption":"Tree"}` and `media.visual={"kind":"scene","altDescription":"A tree"}`.
* failed media: `{"status":"failed","failure":{"code":"media_failed","retryable":true,"alternatives":["another_example"]}}`
* quota: `{"status":"failed","failure":{"code":"quota_exhausted","retryable":false,"alternatives":[]}}`
* timeout: `{"status":"failed","failure":{"code":"generation_timeout","retryable":true,"alternatives":["plain_example"]}}`
* refused: `{"status":"refused","failure":{"code":"profile_withdrawn","retryable":false,"alternatives":[]}}`
* stale response: HTTP 409 `{"code":"stale_step"}`.
* apply request `{"revisionId":"r1","planVersion":4}`; HTTP 200 ack `{"status":"applied","requestId":"req-1","revisionId":"r1","planVersion":4}`.

## Backend acceptance tests for Claude

1. Authorize read versus write for learner/caregiver, deny other tenant/session, and require no step-up for learner requests.
2. Stop/pause/profile withdrawal suppress affected offers, with truthful reasons; respect sensory cautions and server-owned context.
3. Same key/body returns same durable receipt; altered body returns 409; recovery and concurrent duplicate writes do not generate twice.
4. Pending polls transition to a durable delivery/failure; apply same revision twice records once; mismatched/stale versions never apply.
5. Replacement preserves objective digest, step identity/index and tail; increments planVersion and becomes live only on atomic apply. Verify B05 classifies instructional assistance and answer exposure; the client does not mutate score or progress.
6. Projection removes choice correctness, ordering and scene targets; reject answer leakage and deliver a valid client scene.
7. Image and diagram/scene include revision-bound graphic, alt, narration and response activity; reject incomplete media.
8. Persist applied/failed/refused history and authorized adult explanation including freshness and missing evidence; no invented history on absence.
9. Governed-profile 409/503 preserve saved work, with typed payloads; no fallback or unauthorized representation.
10. After client restart, offers/receipt reread exposes a scoped pending request and its original body so a recovering client can resume without minting a duplicate; reject sibling and stale scopes.
11. Verify delegated tenant-scoped tutor generation uses one constraint engine, enforces review, media/safety and quarantine gates, and records themed deliveries in `learner_theme_uses`.

## BFF integration (not edited here)

Add these `learning` upstream allowlist entries, query strings excluded:

```ts
{ method: "GET", pattern: "/api/learning/lesson-shell/:param/representations" },
{ method: "POST", pattern: "/api/learning/lesson-shell/:param/representations" },
{ method: "GET", pattern: "/api/learning/lesson-shell/:param/representations/:param" },
{ method: "POST", pattern: "/api/learning/lesson-shell/:param/representations/:param/apply" },
```

One MANUAL_REVIEW keyed by file + expression covers all four extractor sites (the extractor matches by file and expression):
```ts
{ file: "apps/web/src/lib/api/lesson-representations.ts", expr: "dual(...p)", covers: [
  "GET learning /api/learning/lesson-shell/:param/representations",
  "POST learning /api/learning/lesson-shell/:param/representations",
  "GET learning /api/learning/lesson-shell/:param/representations/:param",
  "POST learning /api/learning/lesson-shell/:param/representations/:param/apply"
], note: "Scoped representation offers, receipt, request and apply" },
```

Actual `node apps/web/scripts/extract-bff-calls.mjs --check` output:
```text
[web] 4 BFF call(s) the extractor cannot fully resolve; review each and add a MANUAL_REVIEW entry in apps/web/src/lib/services/bff-allowlist.ts:
  apps/web/src/lib/api/lesson-representations.ts:50 [method,service]
    { file: "apps/web/src/lib/api/lesson-representations.ts", expr: "dual(...p)", covers: [/* "METHOD svc /pattern" */], note: "" },
  apps/web/src/lib/api/lesson-representations.ts:51 [method,service]
    { file: "apps/web/src/lib/api/lesson-representations.ts", expr: "dual(...p)", covers: [/* "METHOD svc /pattern" */], note: "" },
  apps/web/src/lib/api/lesson-representations.ts:52 [method,service]
    { file: "apps/web/src/lib/api/lesson-representations.ts", expr: "dual(...p)", covers: [/* "METHOD svc /pattern" */], note: "" },
  apps/web/src/lib/api/lesson-representations.ts:53 [method,service]
    { file: "apps/web/src/lib/api/lesson-representations.ts", expr: "dual(...p)", covers: [/* "METHOD svc /pattern" */], note: "" },
[platform-admin] ok: 197 BFF call sites (232 requests) covered by apps/platform-admin/src/lib/platform-api/bff-allowlist.ts
```

## Sources, tests and limitations

Sources: `apps/web/src/lib/api/{lesson-representations,lesson-shell,learner-plan,explanations}.ts`, `apps/web/src/lib/lesson-shell/{representations,clientStepSchema,useLessonSession}.ts`, web learner shell controls and parent explanation panels; mobile `TutorStage.tsx`, `RepresentationControls.tsx`, `TeachingPlanChip.tsx`, `BrainInsights.tsx` and `RepresentationExplanationPanel.tsx`. Tests: web `src/lib/lesson-shell/__tests__/representations.test.tsx`, `src/lib/api/__tests__/{lesson-representations,representation-explanation}.test.ts`, web learner shell and parent panel tests; mobile representation-controls, lesson-shell-w2, tutor-stage-resize, teaching-plan-chip and representation-explanation tests.

No representation backend integration, restart recovery, real device/audio or visual verification has been performed. The generated i18n matrix is not committed/regenerated here; engine theme labels are English and rendered verbatim. Server-supplied reason labels are not semantically checked. Existing adaptation events must identify a session before an adult report can be fetched.
