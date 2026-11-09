# P8 backend integration notes — proposals, not implemented

## Verified static dispatch and remaining uncertainty

The registry at `services/learning-svc/src/services/domain-scorers.ts`
contains older schemas (including CAD-BEAT), not the 23 P8 schemas;
`domainScorerFor` returns null for them. In
`services/learning-svc/src/routes/lesson-shell.ts`, the answer branch around
4330–4370 calls `scoreBankedDomainResponse` only when a domain response is not
a special task-support attempt AND the served task has itemRef.
`services/learning-svc/src/services/domain-item-bank.ts` around 212 calls
domainScorerFor(item.schema); absent scorer/answerKey returns recorded,
feedsMastery:false, correct:null. Thus the banked branch is statically reachable
for a served P8 task with itemRef, but such an approved production item/session
has NOT been verified. A task without itemRef takes the existing recorded
fallback. Do not describe this as a confirmed production incident.

The current result vocabulary uses correct/incorrect for mastery. The banked
route advances even recorded outcomes. Merely registering a scorer is NOT a
complete keep-work/not_yet integration. The generator must first emit approved,
versioned P8 item payloads and existing skill IDs, with accepted maps/constraints
server-owned; no prompt/model/config or server source was changed here.

## Proposed diff: domain-scorers.ts and bank contract

This is a design diff, not a drop-in production patch. Proposed new
`answer_key.payload` is the complete validated server-only whole-learner
payload; the learner value is nested in the existing response envelope.
Reconcile this with the bank's approved authoring pipeline before implementing.

```diff
+import {
+  WHOLE_LEARNER_SCHEMAS,
+  WHOLE_LEARNER_PAYLOAD_SCHEMAS,
+  WHOLE_LEARNER_VALUE_SCHEMAS,
+  evaluateWholeLearnerAnswer,
+  type WholeLearnerSchema,
+} from "@aivo/lesson-shell";
 export type DomainScoreResult =
+  | "not_yet"
   | "correct" // existing remainder unchanged

+const wholeLearnerScorer = (schema: WholeLearnerSchema): DomainScorer =>
+  (response, answerKey) => {
+    if (!isRecord(response) || response.schema !== schema) return "malformed";
+    const payload = WHOLE_LEARNER_PAYLOAD_SCHEMAS[schema].safeParse(answerKey.payload);
+    const value = WHOLE_LEARNER_VALUE_SCHEMAS[schema].safeParse(response.value);
+    if (!payload.success || !value.success) return "malformed";
+    const result = evaluateWholeLearnerAnswer(schema, payload.data, value.data);
+    if (result.nextAction === "unavailable") return "access_barrier";
+    if (result.status === "unscored") return "inconclusive";
+    return result.status === "accepted" ? "correct" : "not_yet";
+  };

 export const DOMAIN_SCORERS: Record<string, DomainScorer> = {
+  ...Object.fromEntries(
+    WHOLE_LEARNER_SCHEMAS.map(schema => [schema, wholeLearnerScorer(schema)]),
+  ),
   // existing registrations unchanged
 };
```

Required companion proposals, not optional cleanup:

1. Bump SCORER_VERSION; extend the result/persistence/API unions for not_yet.
   Bank only correct outcomes into mastery for these P8 checks; not_yet is
   non-shaming and carries zero mastery/stars. Existing unrelated incorrect
   semantics must not change.
2. Branch on bankedScore.result===not_yet in the answer route: retain the
   served task and draft, return advance:false and a neutral hint ladder.
   Do not discard state, advance, emit red-X copy or increment speed/streak
   signals. Test retries and idempotent receipts before shipping.
3. Validate approved banked payloads and scored flags with domainTaskSchema.
   Never allow Harmony/Muse, movement or feeling participation to become
   correct/incorrect. Checklist/chunk and unconstrained compose remain unscored.
   Force unscored bank mode for these constructs even if item metadata is wrong.
4. Derive district approval from trusted tenant policy at serve AND answer time;
   block sensitive payload delivery before serialization. Client gate is defense
   in depth, not authorization. No sensitive exemplar was authored.
5. Update `packages/pedagogy` subject-access-policy scorer capabilities only
   after registrations and served/answer integration tests pass. Preserve
   Harmony gentle / Vigor gentle / Compass graded / Cadence graded / Muse
   unscored_reflective posture; a gentle subject can contain unscored tasks.
6. Route errors, invalid payload, policy revoked mid-task and unavailable safety
   service need explicit neutral/non-lossy outcomes, not accidental correctness.

Tests required: all 23 schemas via banked and unbanked paths; multiple accepted
orders/maps/endpoints/denominations; malformed/empty answers; cross-schema
envelope; approved key/version mismatch; no mastery on SEL/Muse; pain-stop flag;
revoked health approval; not_yet draft retention; retries and duplicate receipts.

## SEL/free-text safeguarding gap

Static inspection of the answer branch 4307–4450 found persistence of
body.domainResponse on the attempt but no call screening P8 free text through
the existing platform safety process. References to safetyGateResult elsewhere
in that route concern content serving, not evidence of reflection screening.
An attempt to disprove the gap by following the banked dispatch found scorer
lookup and recording, not a reflection-screening call. Middleware/deployment
configuration and an actual harm-disclosure session were not audited; therefore
end-to-end reachability of safety processing remains UNVERIFIED.

The existing web-local fallback answer route
`apps/web/src/app/api/lesson-shell/[sessionId]/answer/route.ts` parses the
shared request but its scoring/persistence branch uses body.response rather
than handling the P8 domainResponse. Resolve the deployed endpoint before
production enablement. Local fallback correctness is not server parity.

Owner proposal: extract P8 free text (check-in notes; scenario reflections;
goal, obstacle, steps and if-then/check-back; art descriptions/group reflections/
critique fields; staff measure descriptions) on the server with tenant, learner
and session scope. Invoke the platform's existing learnerSafetyGates/safety route
and its authorized delivery flow, not a new escalation system. Reconcile the
canonical service entry point with `apps/web/src/server/services/safety/`
before coding; do not guess a new screening API or log sensitive text.
Test ordinary/private reflection, harm disclosure with consent off/on, partner
entry, service timeout/failure, retries and authorized adult access. Existing
mandatory safeguarding policy is separate from optional sharing consent.

## Sharing consent is not delivery

shareWithAdult defaults false on check-ins/goals/critique. Sending true records
intent only. No new adult notification or delivery is implemented or certified.
Existing Harmony support navigation is not an escalation receipt. Connect
explicit sharing to permitted adult delivery with authorization, deduplication,
audit and failure/retry states, while retaining private-by-default learner copy.
Never promise delivery merely because a flag was submitted.

## Operational and review gates

No new runtime dependency, migration, generation prompt or model configuration
was changed. Backend owner owns registration, storage/result reconciliation,
policy enforcement and safety integration; health/district owner owns sensitive
content approval; content owners own the catalogue gaps. Frontend renderers and
automated tests alone do not authorize production reflection collection or
claim Gate B completion.
