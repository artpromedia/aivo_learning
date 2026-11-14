# B11 — completed session → evidence → progress → next lesson, exactly once

Audit finding: the completion claim, its outbox rows and the adult-review evidence identity had each
been fixed in isolation (F05, P04, B04), but nothing proved the whole journey against one real
database with read-after-write: that a completion leaves its evidence exactly once, that a
reflection-only or supported completion makes no mastery claim, that the next lesson reads the
outcome, that a downstream outage is retried durably, and that the completion response does not
dress a pending hop as delivered.

This document says what is now proven, by which test, what was found and fixed, and what remains
for the integration workstream.

## The suite

`services/learning-svc/tests/b11-completion-exactly-once.integration.test.ts` — 8 cases through the
mounted learning-svc AND family-svc apps (`buildApp` of each, JWT auth hooks, real
prepare/answer/complete, real co-learning, real weekly-highlights and recognition routes) against one
real migrated Postgres. Synthetic tenants/learners only; the mastery-model sink
(`AIVO_MASTERY_MODEL_ENABLED=1`) is enabled inside the test process only; every downstream HTTP
service is stubbed at `fetch` (503 by default, switchable to 500 / network failure / 200 for the drain
proofs). DB cases skip without `DATABASE_URL` and FAIL under `AIVO_REQUIRE_DB_CERTIFICATION=1`.

Run:

```
export DATABASE_URL=postgres://postgres@localhost:55432/aivo_b11
cd services/learning-svc && pnpm exec tsx --test tests/b11-completion-exactly-once.integration.test.ts
```

| case | proves | result (fixed source) | result (pre-fix source `0ffd6b53`) |
|---|---|---|---|
| B11-1 graded completion | outcomes + state preserved under the claim; exactly one `learning.mastery_observations` row (one observation per graded step, keyed to the graph skill, distinct `event_id`s, `supported:false`); exactly one engagement award row `lesson-completed:<session>` and one LMS row `lms:learning.lesson_completed:<session>`; one signals batch, one fold command; summary / policy outcome / milestone / lesson_completed event once; 4 concurrent + 2 late duplicate completes and a reload change nothing; the receipt reports `exactlyOnce`, `complete`, no missing key, `delivery.state = pending`; a reconciler pass back-fills nothing | pass | fail (`delivery` absent from the response) |
| B11-2 family projection | after three deliveries of one completion, family-svc weekly highlights count one lesson with the session as source, recognition shows one `milestone_lesson_completed` win, the web mastery store moved at most one row | pass | pass |
| B11-3 reflection-only (no graded step) | completes (summary, milestone, session row, one award row with `independentCorrect 0`); durable `masteryAfter` unchanged; policy outcome has no reward and `masteryBefore === masteryAfter`; NO mastery-signals row, NO observation row, NO brain fold, NO web-mastery write; receipt expects no mastery hop; the reconciler back-fills none; the next session on the skill starts where this one started | pass | fail: `masteryAfter 0.613 ≠ before 0.65` — the fold toward a 0.5 ratio moved the subject on zero evidence (and wrote a proxy observation `source:lesson, correct:false, skill:math`) |
| B11-4 unscored / pending-review | every scored step answered with a domain response no scorer exists for → `recorded`, `validity unscored`, `countsTowardMastery false`; completes with the same zero-movement guarantees; the access-barrier path writes the same `recorded` outcome so it shares this completion behaviour | pass | fail: one mastery-signals row (a movement from unscored work) |
| B11-5 supported participation | every scored step hinted by the parent through real co-learning (`offer_hint` → `itemEffect assisted`) → every graded outcome `practice: guided`; completes; observations batch present with EVERY observation `supported:true, source lesson_step_supported`; NO signal, NO fold, NO web-mastery write, no reward; receipt expects exactly the supported batch | pass | fail: a level-movement signal from guided-only work |
| B11-6 next lesson reads the outcome | hub projection: fresh learner → objective X (`fresh_start`); one all-correct session scoring ≥70 keeps X (the progression policy needs two mastered observations); the second session starts from the first's durable outcome and after it X leaves the projection, the etag changes and the next prepared lesson is not X; a weak-prior learner's all-correct session (30 → 45, below the threshold) keeps X | pass | pass |
| B11-7 drain retry + freshness | owner 500 on the observation and award rows → both `failed`, attempts 1, `last_error http_500`, dead-lettered 0; receipt `delivery.state retrying`, per-row `lastErrorClass http_500`; a replayed completion reports `retrying`, not delivered; transport failure → still `failed`, attempts 2, `lastErrorClass network`; recovery → both `delivered`, attempts 3; the session's `delivery.state` is still `pending` because other hops (fold, scaffold, LMS, serve-provenance) have not been drained — never over-claimed | pass | fail (`delivery` absent); separately reproduced: `deliverLearningOutboxRow` on an owner 500 returned `{ retryable: false }` for both `learning.mastery_observations` and `learning.lesson_completed`, i.e. dead letter on the first attempt |
| B11-8 placement probe | an unmeasured subject (`delivery_levels_status.coding = not_measured`) serves `lessonGoal.kind probe` with a typed `placementProbe`; completion writes `delivery_levels.coding` with `delivery_levels_source_by_subject.coding = placement_probe`, status `placed`, mirrored on the brain state; the learner profile's baseline timestamp and θ are untouched and no subject θ is written; the next pixel lesson is no longer a probe | pass | pass |

Pre-fix run: 3 pass / 5 fail. Fixed run: 8 pass / 0 fail. Regression suites unchanged by the fix and
re-run green: `completion-reconciler`, `lesson-shell-p04-durable-completion`, `mastery-signal-emitter`,
`ix04-lms-lesson-event`, `ix02-mastery-carry-over`, `placement-probe.integration`,
`completion-wire-body`, `completion-rollup`, `b04-readiness-event-delivery`,
`lesson-source-provenance`, `golden-path-adaptive`, `domain-review-integrity`,
`whole-learner-free-text-safety`, `lesson-shell-c03-probe-verify1-mastery-after`,
`lesson-shell-c03-probe-guided-brain-fold`, `lesson-shell-completion-attempt-telemetry`,
`b01-lesson-readiness.integration`, `src/routes/__tests__/lesson-shell.complete-atomicity` — 114
tests, 114 pass. `pnpm exec tsc --noEmit` clean.

## Defects found and fixed (minimal, in `services/learning-svc`)

1. **Zero-evidence completions moved mastery.** `routes/lesson-shell.ts` folded the subject toward a
   0.5 ratio when no independent outcome existed, wrote that to the web mastery store, emitted a
   mastery-signals movement (the per-skill list was empty so the subject-movement fallback fired) and,
   with no graded steps, `emitMasteryObservations` degraded to one subject-level proxy observation
   whose `correct` was `after >= before` — a mastery verdict on no evidence. Fix: without independent
   evidence the subject stays at `masteryStart`; `writeMasteryToWebStore` and `emitMasterySignals`
   require independent evidence; `emitMasteryObservations` requires graded steps (guided steps still
   ride as `supported`). The reconciler's fallback fold mirrors the same rule.
2. **Three definitions of "the rows a completion must leave".** `expectedOutboxKeys` (reconciler
   scan + receipt) expected signals/observations for every completed session regardless of evidence
   or `practice_only`, so the reconciler would have back-filled the very rows the route rightly never
   wrote — and it keyed back-filled observations by display skill code while the route keys by graph
   skill. Fix: `completionEvidenceCounts(shell)` derives graded / independent / practice_only once;
   `expectedOutboxKeys(row, counts)` is shared by route semantics, reconciler and receipt; the
   reconciler back-fills through `resolveGraphEvidenceKeying`.
3. **Owner 500 dead-lettered a completion hop on its first attempt.** `deliverLearningOutboxRow` took
   `callInternalService`'s retry class (429/502/503/504 only) for mastery-svc, engagement-svc and
   brain-svc rows; a transient 500 in `/api/mastery/observe` or the award endpoint ended the hop for
   good. Fix: the IX04 rule (`outboxDeliveryRetryable`: network, any 5xx, 408, 429 retry; other 4xx dead
   letter) applies to every HTTP audience, including the per-observation loop; `fetchImpl`/`sleep`
   injection for drain proofs; `lmsIntakeRetryable` kept as an alias.
4. **No delivery freshness.** The receipt proved presence only and the completion response said
   nothing about delivery. Fix: `outboxDeliveryFreshness(db, sessionId)` (per-row status, attempts,
   max attempts, delivered/next-attempt times, closed `lastErrorClass`; session state
   `none | pending | retrying | dead_letter | delivered`) on the receipt and on every completion
   response (fresh claim and replay).

Not changed: the atomic claim, the idempotency keys, the C04 stale-claim refusal, the engagement
award policy, the placement-probe band rule (still coarse and labelled as such).

## Contract additions (additive)

`POST /api/learning/lesson-shell/:sessionId/complete` → `delivery: OutboxDeliveryFreshness`.
`GET /api/learning/lesson-shell/:sessionId/completion-receipt` → `delivery: OutboxDeliveryFreshness`.

```json
{ "state": "pending|retrying|dead_letter|delivered|none", "rows": 6, "delivered": 0, "pending": 6, "retrying": 0, "deadLetter": 0,
  "outbox": [{ "key": "mastery-observations:<session>:<learner>", "eventType": "learning.mastery_observations", "audience": "mastery-svc",
               "status": "pending", "attempts": 0, "maxAttempts": 8, "deliveredAt": null, "nextAttemptAt": "…", "lastErrorClass": null }] }
```

Clients must not render a hop as landed unless its row is `delivered`; `state` is `delivered` only when
every row of the session is.

## What remains for the integration workstream

- **Browser/native lanes.** Everything here is server-side read-after-write through `inject`; no
  device completed a lesson. The Maestro/Playwright lanes should read the new `delivery` block and the
  receipt instead of screens (`scripts/e2e/verify-lesson-completion-ledger.mjs` already reads the
  receipt; it can now assert freshness too).
- **Live model.** mastery-svc / recommendation-svc / brain-svc / engagement-svc were stubbed; their
  idempotent intake on redelivery is asserted in their own suites, not here. The drain proof shows
  learning-svc retries and marks delivery honestly; it does not show the owners adjudicated.
- **Access barrier trigger.** The barrier arm (a governing-profile required support reported
  unavailable) is not driven here; its completion path is the same `recorded` outcome B11-4 proves.
  Driving it needs the governing-profile fixtures of `a07-governing-profile-lookup.test.ts`.
- **Quarantined content.** A completion under a quarantined content version suppresses every mastery
  hop by design; the reconciler does not consult quarantines and could back-fill such a session's rows
  within its 48-hour window. Not changed here (needs `activeQuarantinesFor` in the reconciler);
  recorded as open.
- **Scaffold command on zero evidence.** The route still enqueues the scaffold evidence command when a
  brain state exists even with no graded step (the command carries empty evidence and proposes no
  change). Harmless, noted, not changed.
- **Placement probe authority.** `applyPlacementProbeResult` still writes `brain_states` directly
  (registered `CC-08-HOLD`); the suite asserts the source label, not the write path.
