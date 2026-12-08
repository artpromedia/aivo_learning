# JE-1 lesson-shell prepare report

## 1. Revision

- Integration branch `integration/staging-1282-journey-evidence`.
- First checkout `08db74cbe9ba6b34de757c75c686fa8bfdbe7758`. Baseline `9746b5a0535068d35d967714186c9b3e78429769` contains the same learning-service and client sources as the incident candidate.
- Last implementation commit `514000affe44118a545a6fa4e45dcfb4a52306c3`. The report commit is the integration-branch commit that adds this file.
- Code references below use the staging candidate `748307f162f68069353a4a5943b84b329292953b`.

## 2. Work items

### C1. Review reserve candidates before storing them

At the base, one transaction wrapped the entire fill, and the generated candidate went straight from `resolveLeveledTemplate` to the ready insert (`services/learning-svc/src/services/lesson-reserve.ts:1177,1275-1328`). The unified gate ran during prepare, and content rejection could withdraw a claimed row (`services/learning-svc/src/routes/lesson-shell.ts:6594-6652`). The existing verdict cache reads by tenant and lesson digest and verifies the current review basis and signature (`services/learning-svc/src/services/served-lesson-gate.ts:600-627,688-705`).

- Status `Closed for online lesson-shell reserve fills and claims`.
- `services/learning-svc/src/services/lesson-reserve.ts` — runs the existing served gate when unified gating is enabled, confirms the passed verdict cache record, and stores each approved item and its generation artifact in a short per-item transaction.
- `services/learning-svc/src/routes/lesson-shell.ts` — reuses prepare composition in review-only mode so the cached verdict covers the same served lesson and review basis.
- `services/learning-svc/src/lib/metrics.ts` — counts candidates withheld by the served gate in `lesson_reserve_review_refused_total` and records the existing `lesson_reserve.fill_refused` event.
- `services/learning-svc/tests/lesson-reserve.integration.test.ts` — proves rejected candidates are withheld, approved rows are visible during a partial fill, the stored verdict is used with zero serve-time reviewer calls, and legacy rows are invalidated.
- Legacy reserve rows and studio path — claim and fill invalidate pre-review ready and unbound claimed shell rows under enforced gating. The existing tenant sweep also invalidates remaining legacy rows. Bound sessions retain their existing resume path. Studio already gates before storing in a separate fill path (`services/learning-svc/src/services/lesson-studio-reserve.ts:132,252-263`).
- Verification limits — live model/reviewer acceptance, staging depth, and offline envelopes before the first sweep remain deployment follow-ups.

### C2. Wait within the existing budget when the reserve is empty

At the base, the primary path claimed stored lessons first in generated-only mode and raced live generation at the fresh deadline after an empty claim (`services/learning-svc/src/routes/lesson-shell.ts:5200-5244`). The empty-cell path waited for generation if a tutor-wide ready count was zero (`:4870-4909`). The existing default fresh deadline is 8 seconds (`services/learning-svc/src/services/lesson-reserve.ts:141-158`). The prepare operation already defines a 25-second interactive budget and a 110-second hard deadline (`services/learning-svc/src/services/prepare-operation.ts:27-33`).

- Status `Closed`.
- `services/learning-svc/src/routes/lesson-shell.ts` — shares candidate resolution across both planning branches, applies the fresh deadline only with an exact matching reserve replacement in fresh-first mode, and keeps the original generation running if another request takes the replacement. Generation receives the existing prepare hard-deadline signal. Generated-only starts still serve a matching store hit immediately.
- `services/learning-svc/tests/lesson-reserve.integration.test.ts` — uses an actual provider failure to verify the refusal refill.
- `services/learning-svc/tests/lesson-shell-prepare-recovery.integration.test.ts` — proves empty-reserve generation can cross the short deadline and publish ready, and a stocked fresh-first start serves its reviewed reserve at the deadline.
- Web and mobile fresh starts use the same keyed prepare hook, which opts into `202 preparing` (`apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:55,272`, `apps/mobile/src/screens/TutorStage.tsx:32,310`, `apps/web/src/lib/lesson-shell/useLearnerStageSession.ts:48`, `apps/web/src/lib/lesson-shell/useLessonSession.ts:2137-2149`). The existing web recovery test covers keyed POST, pending GET, and terminal ready at `apps/web/src/lib/api/__tests__/lesson-shell-prepare-recovery.test.ts:64-97`. It also covers the typed refusal at `:123-143`. The wire contract is unchanged.
- Verification limits — the local generator and reviewer are controlled test doubles.

### C3. Recover from content rejection within the same prepare

At the base, generated-only prepares sent the typed `lesson_gate_failed` 503 following content rejection. The rerun there was for tenants with an authored fallback (`services/learning-svc/src/routes/lesson-shell.ts:6641-6729`).

- Status `Closed for generated-only prepare`.
- `services/learning-svc/src/routes/lesson-shell.ts` — tries the next reviewed reserve or a single regeneration in the same operation and hard budget after a content rejection. It retains the original typed refusal when recovery cannot produce content in time and preserves the gate-reviewed authored fallback for configurations that opt into it.
- `services/learning-svc/src/lib/metrics.ts` — records candidate outcomes in `lesson_prepare_gate_attempts_total`.
- `services/learning-svc/tests/lesson-shell-prepare-recovery.integration.test.ts` — proves one rejection can recover to ready and two rejections preserve the typed refusal with no persisted session.
- `services/learning-svc/tests/gate-fallback-to-authored.integration.test.ts` — verifies the bridge without authored fallback uses both attempts and a later request reuses the rejection for duplicate content.
- Verification limits — live reviewer results and the staging regeneration path remain for the next staging run.

### C4. Keep the saved lesson until the replacement is persisted

At the base, `startFresh` wrote `ABANDONED` and `lesson_abandoned` before the replacement was generated or persisted (`services/learning-svc/src/routes/lesson-shell.ts:3458-3466`). The adjacent resume branch returns the existing session identity and saved position at `:3447-3457`.

- Status `Closed`.
- `services/learning-svc/src/routes/lesson-shell.ts` — supersedes the saved session in the same transaction as replacement publication and emits `lesson_abandoned` with `reason: "start_fresh"` after commit. A concurrent resume checks the locked row is still open.
- `services/learning-svc/tests/lesson-shell-prepare-recovery.integration.test.ts` — proves a progressed, paused session remains resumable after a failed generation and is abandoned after a successful replacement.
- Verification limits — the next staging run remains the live check of saved-session behavior.

### C5. Reviewed ready depth for the fixture controller

Report complete. No existing route establishes how many reviewed, claimable lesson-shell rows match the learner's exact prepare plan.

| Existing read | Access and response | Limitation |
| --- | --- | --- |
| `GET /api/learning/lesson-shell/tutors?learnerId=…` | `requireLearnerAccess` with `read`. In generated-only mode the non-self response exposes `readiness[tutorSlug].readinessV2.reserve.readyDays`. | `reserveDepthByTutor` aggregates ready rows across objectives and formats, without review verification. The hub read can enqueue a fill (`services/learning-svc/src/routes/lesson-shell.ts:1250,1296,1411-1421,1554-1563,1580-1594`, `services/learning-svc/src/services/lesson-reserve.ts:1450-1478`). |
| `GET /api/learning/lesson-reserve/internal/health` | Requires `request.auth.role` to be `service`. Returns `subjects` with platform aggregates. | It cannot isolate one learner and tutor. `services/learning-svc/src/routes/lesson-reserve.ts:199-212`. |
| `GET /api/learning/lesson-reserve/envelopes?learnerId=…&tutorSlug=…` | `requireLearnerAccessTyped` with `read`. Returns `envelopes` with deterministic receipts. | It lacks the exact plan and red-team verdict. The route can also invalidate stale rows. `services/learning-svc/src/routes/lesson-reserve.ts:65-89,215-262,303-340`. |

Proposed read `GET /api/learning/lesson-reserve/internal/ready-depth?learnerId=…&tutorSlug=…`. Require `requireLearnerAccessTyped(..., "read")` and `relationship === "service"`, which checks the named service and token, resolves the learner's tenant, and validates any delegated tenant (`services/learning-svc/src/lib/tenant.ts:262-317`). Resolve the current prepare context server-side and reuse `shellReserveMatch` plus the claim query's ready, unexpired, due, matching lesson-shell predicate (`services/learning-svc/src/routes/lesson-shell.ts:4864,5190`, `services/learning-svc/src/services/lesson-reserve.ts:583-600,724-760,860`). Return `{ readyReviewedLessons }` after verifying a cached passed verdict for the same served digest and current review basis. The route reads persisted state only.

### Additional handoff item. Refill after a refused draft

The updated handoff asks for the behavior from `783c4cb06d1a74d18318f6d8799368cdd3a41cfb`. At the incident base, the first failed generation ended the fill (`services/learning-svc/src/services/lesson-reserve.ts:1275-1287`). The initial C1 implementation advanced to the next school day after a served-gate rejection. Both behaviors could leave stock short.

- Status Closed.
- `services/learning-svc/src/services/lesson-reserve.ts` — asks for a replacement draft of the same school day after a quality, schema, grounding, cache, or decided fill-time review refusal. The second refusal ends that objective's fill. Generation off, missing required sources, an unavailable provider or reviewer, and a changed prepare plan stop it immediately. Each refusal keeps the existing metric and logs whether a replacement will be requested.
- `services/learning-svc/tests/lesson-reserve.integration.test.ts` — ports the quality-refusal test, verifies the per-fill cap and the immediate provider stop, and proves a signed-review replacement occupies the same school day and still serves from cache.
- The updated handoff attributes the staging reserve shortage to fixture consumption followed by the first refill refusal. The local reproduction confirms the filler could stop or leave the day unstocked. The staging sequence comes from the lead's log reading.

## 3. Verification

The worktree was clean at the integration start. Commands for Postgres-backed tests targeted a disposable local database.

| Command | Baseline | Final |
| --- | --- | --- |
| `corepack enable --install-directory /workspace/scratch/journey-bin` | Passed. The default shim directory was read-only. | Setup only. |
| `pnpm install --frozen-lockfile` | Passed with pnpm 10.26.1. | Setup only. |
| `pnpm turbo build --filter="./packages/*"` | 62 passed, 0 failed. | Reused the 62 successful builds. The lane changes only learning-service source and tests. |
| `pnpm --filter @aivo/learning-svc typecheck` | Exited 0, 0 type errors. | Exited 0, 0 type errors for the four original fixes and after the refill update. |
| `pnpm --filter @aivo/learning-svc test` | 2,274 results, 2,256 passed, 1 failed, 17 skipped in the full run. The failing file then passed all 4 cases after its dependency build. | 2,285 results, 2,268 passed, 0 failed, 17 existing skips through the four original fixes. |
| `pnpm --filter @aivo/learning-svc exec tsx --test tests/lesson-reserve.integration.test.ts tests/lesson-reserve-studio.integration.test.ts tests/lesson-shell-prepare-recovery.integration.test.ts tests/gate-fallback-to-authored.integration.test.ts tests/ws6-reserve-rls-offline.test.ts` | Individual baselines below. | 63 passed, 0 failed, 0 skipped after the same-day refill update. |
| `pnpm --filter @aivo/web exec vitest run src/lib/api/__tests__ src/lib/lesson-shell` | 79 files, 880 passed, 0 failed. Prepare recovery 9 passed, 0 failed. | 79 files, 880 passed, 0 failed on the integration branch. Prepare recovery 9 passed, 0 failed. |
| `node --experimental-strip-types --test src/__tests__/contract.test.ts` from `apps/mobile` | 29 passed, 0 failed. | 29 passed, 0 failed on the integration branch. |

The regression tests ran against local PostgreSQL 16 with the generator and reviewer HTTP calls stubbed. The test-only patches were also applied to an isolated export of `748307f1` so the baseline proof exercised the original product code.

| Focused command (from `services/learning-svc`) | Baseline | Candidate |
| --- | --- | --- |
| `pnpm exec tsx --test --test-name-pattern='reserve fill refuses\|passed reserve candidate\|enforced reserve claims' tests/lesson-reserve.integration.test.ts` | 0 passed, 3 failed, 0 skipped. Missing fill review, no early stock visibility, and an unreviewed legacy claim reached the serve gate. | 3 passed, 0 failed, 0 skipped. |
| `pnpm exec tsx --test --test-name-pattern='journey evidence' tests/lesson-shell-prepare-recovery.integration.test.ts` | 1 passed, 4 failed, 0 skipped. The stocked control passed. The cold start expired at the fresh deadline, the rejection cases stopped after one candidate, and the saved session was abandoned on refusal. | All five cases passed within the complete file run below. |
| `pnpm exec tsx --test tests/lesson-shell-prepare-recovery.integration.test.ts` | Six existing cases passed in the full baseline. | 11 passed, 0 failed, 0 skipped. |
| `pnpm exec tsx --test tests/lesson-reserve.integration.test.ts tests/lesson-reserve-studio.integration.test.ts` | 30 existing cases passed in the full baseline. | 33 passed, 0 failed, 0 skipped. |
| `pnpm exec tsx --test tests/gate-fallback-to-authored.integration.test.ts` | 7 passed in the full baseline. | 7 passed, 0 failed, 0 skipped. |
| `pnpm exec tsx --test tests/ws6-reserve-rls-offline.test.ts` | 11 passed, 0 failed, 0 skipped. | 11 passed, 0 failed, 0 skipped. |

The full baseline's one failure was `tests/problem-session-ledger-service-auth.test.ts`. It imports the real problem-session service, which needs `@aivo/audit-svc/dist/index.js`. The prescribed packages build did not build that service. After `pnpm --filter @aivo/audit-svc build`, the same file passed 4/4 against the untouched baseline with `pnpm --filter @aivo/learning-svc exec tsx --test tests/problem-session-ledger-service-auth.test.ts`. The dependency build was also present before that file ran on the candidate. The initial full baseline counts above include the failed module load. The full Postgres candidate exercised C1–C4 through `fa5444b278c6a98b55cb8bce363695335977aed4`. The later refill update was verified with the affected Postgres suites and typecheck.

The two same-day retry tests were also run against the previous implementation at `73b28fdc09d2c265f86be329de3135eb236d1b35`. Both failed: the quality-refusal case stocked two of five days and the review-refusal case stocked four. Both passed on the updated refill implementation with zero skips.

## 4. Requests for the lead

- L1 needs the C5 read before the fixture alias can establish reviewed, claimable inventory. Verify the alias for `learner.alpha` and `nova` after `session.completed_alpha`. The existing fixture prepares and completes a fresh lesson for that learner and tutor (`scripts/ops/staging-fixture-controller-core.mts:4288-4295`).
- Update the offline `GET /api/learning/lesson-reserve/envelopes` to require a current passed review for lesson-shell rows before including them when unified gates apply. Its current ready-row query and deterministic receipt projection bypass the online claim predicate (`services/learning-svc/src/routes/lesson-reserve.ts:65-89,247-262,315-340`). This route is outside the current file lane. The existing sweep reduces the legacy window. The offline read itself still needs the review condition and a decision on the offline projection digest.

## 5. Predicted staging behaviour

Staging's generated bridge has authored fallback disabled and unified gates enabled (`infra/helm/aivo-service/values-staging-learning-svc.yaml:31-42`). The serial Focus setup prepares for `learner.alpha` with `nova` (`e2e/tests/staging/focus-browser-strict-lock.spec.ts:22-23,462-465,495,531`). It should reach `ready` with a cached passed verdict on a reviewed reserve hit or through the existing `202 preparing` reconciliation when generation takes longer. The old failure signature is `fresh_deadline_exceeded` despite no matching row, or `lesson_gate_failed` with `verdict=rejected(fresh_review)` on the first candidate before trying a replacement. A terminal typed refusal can still be correct when all allowed content attempts fail or the budget ends.

| Journey in `e2e/tests/staging/focus-browser-strict-lock.spec.ts` | Expected result | If prepare recovery is incomplete |
| --- | --- | --- |
| strict mode shows an unlock request and no learner save-and-exit (`:560`) | Strict setup reaches the active lesson and the exit guard offers an unlock request. | The first journey reports the setup failure before it can reach the guard. |
| strict terminal release is rejected and the browser session remains active (`:567`) | Learner terminal release gets `409 STRICT_LOCKED`. Reload binds to a strict session that the parent can still see as active. | A failed shared setup blocks the journey. A prepare regression on reload can also fail the rebound assertion after the correct 409. |
| learner release request is notified and repeated requests are throttled (`:611`) | First release request creates a parent notification. The repeat is throttled. | An earlier prepare or reload failure skips the notification check in the serial block. |
| parent Focus Center lists and releases the active browser session (`:648`) | The parent releases the listed session, the learner reconciles `adult_release`, and the guard clears. | The serial block ends before the parent release check if the strict lesson cannot open or reload. |
| ordinary save-and-exit mode permits terminal release (`:724`) | A fresh lesson opens and the save-and-exit control settles that lesson's own Focus session. | A fresh-prepare refusal can appear on the separate ordinary launch at `:759` even if the strict scenarios pass. |

## 6. New gaps

- Local tests exercise the product paths with controlled generator and reviewer outcomes. Live reviewer acceptance, staging reserve depth, and the post-deploy result of the five serial Focus journeys remain unverified.
- A cached script already withdrawn once under the same content hash retains the existing duplicate-content protection. It keeps the refusal and looks for reviewed reserve inventory before spending another generation.
