# Journey-evidence red-team review: why `session.completed_alpha` keeps failing on WS9

- Failing run: `Deploy — Staging #1262`, run `46776851322`, job `journey-evidence` (`143130244898`), candidate `30e9aedf`
- Also examined: `#1261` (run `46742597650`, `fbf899f0`), `#1260` (run `46641084255`, `4f5e76f3`), `#1258` (run `46562419631`, `c2a14dac`)
- Evidence source: the `staging-journey-report` artifact (`journey-fixture-diagnostics.json`) and the job log of each run
- Date: 2026-12-02
- Status: implemented on `claude/fervent-planck-rndsb5`. Section 7 corrects the ranking of causes in section 2 and records what shipped, what was dropped and what is still unverified. Read it before sections 2 and 3.

## 1. What actually fails

The screenshot shows two failed aliases. Only one is a real failure.

| Alias | Status | Cause |
|---|---|---|
| `session.completed_alpha` | primary failure | `POST lesson-shell/prepare` → `202 preparing` at 25 s → `GET` reconcile → `HTTP 503 lesson_gate_failed (failedGates: redteam-review)`, requestId `fxc-prep-dd879885d687`, upstream `fxc-t34voj1b-68`, 27.5 s |
| `notification.destination_rows` | blocked dependency | `blocked: session.completed_alpha must verify before notification destinations` |

The `fixture-auth:` / `staging-test-mode:` hint at the bottom of the log is generic boilerplate. Every fixture route in the run returned 2xx (117 requests, 0 failures), so the token and `*_TEST_MODE` flags are fine.

The history across four deploys shows a pattern:

| Run | SHA | Primary failure | Elapsed |
|---|---|---|---|
| #1258 | `c2a14dac` | `lesson_gate_failed` (redteam-review, participation) | ~18 s |
| #1260 | `4f5e76f3` | client `request-timeout` at 30 s (cold WS9 review) | 30 s |
| #1261 | `fbf899f0` | `lesson_gate_failed` (redteam-review) | 16.6 s |
| #1262 | `30e9aedf` | `lesson_gate_failed` (redteam-review) | 27.5 s |

Each fix PR (`a97a6f15`, `a00e1155`, `ae4fe5ba`, `76ff0e4e`) fixed one reason the reviewer rejected the lesson. The reviewer then rejected the next deploy for a reason nobody could see. The timeout fix from #531 worked: the 202 → GET reconcile path behaved exactly as designed in #1262. The gate itself is the remaining blocker.

## 2. Findings

Ranked by how much each one contributes to "it never goes green".

### F1. A rejected lesson is cached on both sides, so the cell can never recover (backend + database), critical

1. `resolveLeveledTemplate` saves a generated script as `status='active'` in `generated_lesson_scripts` before the serve gate runs (`services/learning-svc/src/services/lesson-script-generator.ts:1075`, store at `:1126-1180`).
2. The WS9 gate runs later in prepare (`services/learning-svc/src/routes/lesson-shell.ts:6139`). On rejection the route returns 503 and does nothing to the script row. It also calls `releaseReserveClaim`, which puts a rejected reserve item back to `state='ready'` (`services/learning-svc/src/services/lesson-reserve.ts:624-632`), so the same rejected reserve lesson can be claimed again.
3. The next prepare for any learner in the same cell re-serves the same script (`loadActive`, cross-learner cache key). `startFresh: true` only abandons the previous session (`lesson-shell.ts:3194`); it does not bypass the script cache.
4. The review projection sorts choices (`served-lesson-gate.ts:215-216`), so the digest is the same on every serve. `resolveVerdictWithMeta` returns any cached verdict whose signature verifies, rejected or not (`served-lesson-gate.ts:306-317`).
5. `redteam_review_verdicts` has `PRIMARY KEY (tenant_id, lesson_digest)`, no expiry, and the write uses `onConflictDoNothing()` (`packages/db/drizzle/0467_redteam_review_verdicts.sql`, `served-lesson-gate.ts:366-380`). A rejection is permanent. A later passing review can never replace it.

Result: once a lesson for learner.alpha's cell is rejected, every later prepare for that cell is refused from cache. Only a deploy that changes the projection digest, a prompt-version bump, or a manual retire ever produces a fresh review. That matches the history: one fresh review per deploy, then a stuck cell. If section 5 confirms the loop, re-running CI on the same SHA cannot help.

The same loop applies if the fixture tenant is served authored content (`authored_only`, which `e1151604` reported for staging #1251). Authored content never changes, so its rejected digest stays rejected until the code changes the projection.

Unknown, and blocking the content fix: whether the rejected lesson was `generated` or `authored`, and which rubric dimension rejected it. The 503 body does not say (F4).

### F2. The verdict cache ignores reviewer and rubric versions (database), high

The cache key is `(tenant_id, lesson_digest)` only. `rubricVersion`, `reviewerRevision`, and the projection version are inside the jsonb but not in the key. A fix to the reviewer prompt in ai-svc, or to the rubric text, never re-reviews content it already rejected. The reverse also holds: a lesson that passed under an older rubric stays passed forever.

### F3. A gate rejection is a dead end; the documented fallback is not implemented for it (backend), high

`infra/helm/aivo-service/values-staging-learning-svc.yaml:26-27` says bridge tenants generate "falling back to reserve, then authored". In code, the reserve is claimed only when generation returns `outcome === "failed"` (`lesson-shell.ts:4790-4807`), and `authored_fallback` only on generation failure (`:4940-4961`). A rejection by the gate at `:6137-6216` returns 503 with no fallback and no background regeneration. The 503 also says `retryable: true`, which is false for a cached rejection: a retry serves the same content and hits the same verdict.

### F4. The refusal hides the reason (backend + routing + CI), high

The 503 body is `{ error, code, retryable: true, failedGates, requestId }` (`lesson-shell.ts:6209-6215`). The gate already computes `verdictFailureReasons`, `verdictSource` (`cache_hit` vs `fresh_review`), `verdictOutcome`, and `lessonDigest` (`served-lesson-gate.ts` telemetry). It logs them only to pod logs, and `redteam_review_verdict_not_passed` fires only on fresh reviews, not cache hits. The refusal stored in `idempotency_keys` for GET reconcile is the same thin body (`lesson-shell.ts:6857-6878`). Because CI cannot see the reason, every fix so far has been reproduced offline and guessed. The body also lacks `contentSource`, so the controller's prepare trace records `contentSource: null`.

### F5. One content-quality alias blocks 20 unrelated journeys (CI routing), high

The converge step runs under `set -euo pipefail` with one `--only` list and exits 1 on any failed alias (`.github/workflows/deploy-staging.yml:783-808`). The Playwright step (`:810-824`) has no `if: ${{ !cancelled() }}`, so it never runs. Only `e2e/tests/staging/notification-destinations.spec.ts` (4 tests) reads `session.completed_alpha` / `notification.destination_rows` (`:113-114`, `:206-207`). The other 16 fixture journeys (focus, collaboration, identity) need none of that data. The mobile lane runs the same controller (`.github/workflows/mobile-e2e.yml:1015-1017`) and inherits the same blast radius for `session-review` and `messages-notification-destinations` flows.

### F6. The fixture depends on a stochastic gate with no measured false-reject rate (test design), medium

Whenever the newest row of learner.alpha's Sessions list is not a completed session (most runs, because other lanes run lessons for the same learner), converge needs a fresh prepare. That prepare must pass deterministic checks, one or two independent-solve passes, seven rubric dimensions each at confidence ≥ 0.75 with fail-closed aggregation, and three adversarial probes (`redteam-review-agent.ts:1291-1818`). The calibration suite `scripts/evals/review-agent-calibration.ts` measures false-reject rates on its own corpus, not on the served-shell projection or the authored Nova grade 3-4 templates. Nobody knows what fraction of known-good lessons this gate rejects in its served configuration.

What the journeys need from the session is small: any completed lesson-shell session whose summary renders `session-review-completed` and that heads the parent Sessions list. They do not check lesson content.

### F7. The learner sees a retry button that cannot work (frontend), medium

`useLessonSession.ts:2209-2212` maps `lesson_gate_failed` to `lesson_generation_unavailable` with action "retry". `LessonShellClient.tsx:792-829` shows "We couldn't get this lesson ready… Try again". The retry is a fresh POST (`useLessonSession.ts:2119-2129`) that hits the same cached rejection (F1). Unlike `lesson_generation_unavailable` (`lesson-shell.ts:4930-4939`), the gate refusal carries no `readyTutors`, so the UI cannot offer another subject. Also, `apps/web/src/lib/api/lesson-shell.ts:746` would treat a 2xx carrying `operationState: "refused"` as success, since only `pending` and `expired` are checked.

Production is not affected today: `AIVO_UNIFIED_ENVELOPE_GATES` is unset there (`values-production-learning-svc.yaml:51-57`). It will be the moment the gate is enforced.

### F8. Smaller gaps

- `lesson_preparation_requests` is never set to `failed` on a gate refusal; only `ready` is ever written (`lesson-readiness.ts:597-610`).
- Reserve rows carry hard-coded `passed: true` gate receipts and no WS9 verdict (`lesson-reserve.ts:1033-1040`). They still pass through the serve gate, but the receipt is misleading.
- The controller's failure hint names `FIXTURE_AUTH_TOKEN` and `*_TEST_MODE` for every failure, which sent this investigation toward the wrong layer.

## 3. Changes by layer

### Backend (learning-svc)

- **B1. Retire on rejection.** When the gate fails with `verdictOutcome === "rejected"`:
  - For `contentSource === "generated"`, set `generated_lesson_scripts.status='retired'`, `retired_at=now()`, `retirement_reason='ws9_rejected:<verdictId>:<reasons>'`.
  - For a reserve claim, mark the item `invalidated` instead of releasing it to `ready`.
  - Do not retire on `unavailable_refused`: the reviewer was down, so the content was never judged.
- **B2. Gate-aware fallback under `llm_test_bridge` (and `llm_preferred`).** After a rejected generated lesson, try reserve, then the authored template, each through the same gate, inside the existing hard deadline (`AIVO_PREPARE_HARD_DEADLINE_MS`, 110 s). Label the result `authored_fallback` with `fallbackReason: "ws9_rejected"`. Under `llm_required`, keep the typed 503 (ADR 0014).
- **B3. Background regeneration.** On rejection, schedule one refill for the cell (`scheduleShellRefill` exists at `lesson-shell.ts:6453`) with the rejection codes as generator feedback. Bound it to 2 attempts per cell per hour.
- **B4. Honest refusal body.**
  - Add `verdictOutcome`, `verdictSource`, `reviewFailureReasons` (codes only, max 8), `verdictId`, `lessonDigest` (first 12 hex), `contentSource`, `scriptRetired`, `fallbacksTried`, and `readyTutors`.
  - Set `retryable` to true only when a retry can change the outcome: the reviewer was unavailable, or the script was retired.
  - The stored GET-reconcile refusal copies this body, so reconcile gets the same fields with no extra work.
  - Codes only. No evidence quotes and no learner data in the body.
- **B5. Shared contract.** Add the new optional fields to `packages/lesson-shell/src/types.ts`.
- **B6.** Set `lesson_preparation_requests.status='failed'` on a gate refusal.

### Database

- **D1. Migration `0471` for `redteam_review_verdicts`.**
  - Add `rubric_version`, `reviewer_revision`, `projection_version`, `failure_reasons text[] NOT NULL DEFAULT '{}'`, and `expires_at timestamptz NULL`.
  - Make the cache identity `(tenant_id, lesson_digest, rubric_version, reviewer_revision, projection_version)`.
  - Rejected verdicts expire, with a TTL from `AIVO_REDTEAM_REJECTED_VERDICT_TTL_MS` (default 6 h in staging). Passed verdicts do not expire, but a version change invalidates them.
  - Replace `onConflictDoNothing()` with an upsert that replaces an expired or superseded row.
  - Ship a down migration, and follow the `verify-migrations-current` conventions.
- **D2.** No schema change for B1: `generated_lesson_scripts.retirement_reason` and `lesson_reserve_items.state='invalidated'` already exist.
- **D3. Read-only diagnosis.** An operator with staging DB access can run these. Running them changes nothing:

```sql
-- Which content was rejected, and why (newest first)
SELECT tenant_id, lesson_digest, outcome, created_at,
       verdict->'failureReasons' AS reasons,
       verdict->'stages'         AS stages,
       verdict->>'reviewerRevision' AS reviewer_revision
FROM redteam_review_verdicts
WHERE outcome = 'rejected'
ORDER BY created_at DESC
LIMIT 10;

-- Active Nova scripts that may be the poisoned cell
SELECT id, skill_code, grade_target, delivery_level, reading_demand, status, created_at, retired_at
FROM generated_lesson_scripts
WHERE tutor_slug = 'nova' AND status = 'active'
ORDER BY created_at DESC
LIMIT 10;
```

Log search for the same facts: `event=lesson_envelope_gate_failed` with `requestId=fxc-t34voj1b-68` (#1262) or `fxc-prep-defe146b0ea0` (#1261). `gateTelemetry.verdictFailureReasons` and `verdictSource` are in that event.

### Routing and CI

- **R1. Diagnostics.** The fixture controller prints and records `verdictOutcome`, `verdictSource`, `reviewFailureReasons`, `contentSource`, and `scriptRetired` in the console line, in `primaryFailure`, and in `journey-evidence-summary`. Replace the generic `fixture-auth:` / `staging-test-mode:` hint with one keyed to the failure code.
- **R2. Bounded retry.** Retry `lesson_gate_failed` at most twice, each time with a new Idempotency-Key, and only when the body says `retryable: true` (after B4 that means a retired script or an unavailable reviewer). Keep `WRITE_REPLAY.lessonShellPrepare = "unsafe"`: never replay the same POST.
- **R3. Contain the blast radius without weakening fail-closed.**
  - Give the converge step an `id` and `continue-on-error: true`, and always write the manifest and diagnostics.
  - Run Playwright with `if: ${{ !cancelled() }}`.
  - Each fixture journey declares its required aliases. A journey whose alias did not verify fails with `fixture alias <alias> not ready (<code>)`. It is a failure, not a skip.
  - `e2e/utils/fixture-manifest.ts:56` currently throws for the whole suite when `readiness.status !== "ready"`. Replace that with a per-journey check of the aliases the journey declares in `e2e/journeys/journey-manifest.yaml`. Keep the schema-version check, the lease-expiry check, and the per-alias refusal in `resolvedId` (`:74-82`).
  - A final step fails the job if converge failed.
  - `assert-journeys-ran.mjs` stays unchanged, so the lane is still red until every journey passes. The 16 unrelated journeys now produce real evidence instead of `no-report`.
- **R4.** No BFF change is needed: the proxy relays JSON and `x-request-id` as-is (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts`). Ingress (60 s) is already covered by the 202 path.

### Frontend

- **FE1.** Branch on the new fields:
  - `retryable: true`: keep "Try again".
  - `retryable: false`: show a "this lesson is being checked" state with the `readyTutors` list, using the same component the `lesson_generation_unavailable` state uses.
  - Never show reason codes to learners. Send them to telemetry with `requestId`.
- **FE2.** Treat a 2xx with `operationState: "refused"` as a refusal (`apps/web/src/lib/api/lesson-shell.ts:746`).
- **FE3.** Add the i18n keys in `apps/web/messages/en.json` and the other message files, following the existing pattern.
- **FE4.** Check whether the mobile learner client surfaces `lesson_gate_failed`. If it does, mirror FE1.

### Gate calibration

- **Q1.** Run the WS9 pipeline through the served projection (`shellLessonForRedteamReview`) against:
  - the authored Nova grade 3-4 templates (`packages/lesson-shell/src/templates/nova-band.ts`)
  - the rejected digests from D3
  
  Report the false-reject rate for each dimension. If human-authored, already-reviewed lessons fail, the projection or rubric is miscalibrated, and that gets fixed rather than the content. Record the result next to this review.

## 4. Not allowed by this plan

- Turning off `AIVO_UNIFIED_ENVELOPE_GATES` in staging, lowering `DEFAULT_MIN_RUBRIC_CONFIDENCE`, or disabling a rubric dimension or probe.
- A fixture route that writes a passed verdict or a completed lesson-shell session without the gate. If B1–B3 plus Q1 still leave the authored Nova template rejected, stop and bring the reasons to the owner. Seeding a session would then be a policy decision, not an engineering one.
- Marking skipped or blocked journeys as passed, or loosening `assert-journeys-ran.mjs`.
- Deleting rows from `redteam_review_verdicts` by hand. D1 makes stale rejections expire on their own.

## 5. Cheap confirmation before any code lands

Re-run only the failed `journey-evidence` job of run `46776851322` on the same SHA. If F1 is right, `session.completed_alpha` fails again with `lesson_gate_failed`, and `elapsedMs` drops well below the 25 s POST budget (a 200/503 on the first POST with no 202), because the verdict is served from cache. If it instead takes ~25 s or more again, the reviews are fresh each time and F6 (stochastic rejection) dominates over F1. Both outcomes are covered by the plan. The difference changes which fix goes first.

## 6. Order of work

1. B4 + B5 + R1: make the reason visible. Small, safe, and it settles F1-vs-F6 on the next deploy.
2. D1 + B1: break the poisoned-cell loop.
3. R3: stop one alias from blocking 20 journeys.
4. B2 + B3 + R2: recover automatically.
5. FE1–FE4, B6, Q1.

## 7. Correction and status (added after the fix)

### 7.1 Section 2 ranks the causes in the wrong order

Section 2 puts F1, the cache loop, first. The evidence does not support that. PR #532, which fixed the transfer task, reports that two independent generations and the authored fallback all drew the same verdict, and that purging the cached verdict and script on staging and regenerating reproduced it. A fresh review of fresh content was refused as well, so the cache was holding a verdict the reviewer would have given again.

That verdict had one hard failure, `transfer_novelty`, and three rubric dimensions the reviewer passed with confidence below 0.75. The gate counts a pass below the threshold as a failure. #532 removed the hard failure. Staging #1262 ran after #532 merged and was still refused on `redteam-review`, with no reason in the body.

F1 is still a real defect, but its effect is different from the one section 2 describes: it made each verdict permanent, which is why a rerun could not help. It is not why the lesson was refused. The causes, in the order they act:

1. The reviewer was shown less than the learner gets. In the review projection every step had an empty access slot and an empty feedback slot, a bar model or number line reached the reviewer as a bare label, and nothing told the reviewer what an empty slot means on this surface. A reviewer cannot be confident about accessibility or stimulus fit from that input.
2. The reviewer instructions did not define confidence, so "I see nothing wrong, but there is little to see" came back as a low-confidence pass.
3. The cache kept the resulting verdict forever (F1, F2).
4. The refusal had no fallback and no visible reason (F3, F4), and one refused alias cost 20 journeys their evidence (F5).

### 7.2 What the offline check showed (Q1)

The authored Nova grade-band lessons were run through the served gate offline at grades 3 to 5 and delivery levels 2 to 5. All of them pass the deterministic WS9 stage and every other gate. Two utility templates fail: `nova.stage-handoff.v1` and `nova.all-tutors.v1`. The refusals therefore come from the model-judged stages.

No reviewer model was available in that environment. The per-dimension false-reject rate Q1 asks for is still not measured. The same sweep showed that many authored templates of other tutors fail gates other than WS9. That is outside this fix, and it limits the authored fallback: it helps only where the authored lesson itself passes.

### 7.3 What shipped

| Item | Status | Where |
|---|---|---|
| Reviewer input and instructions (not in section 3) | Done. The projection carries the announced text of a picture, step vocabulary and the access routes a step really has. Shell serves pass surface notes. Reviewer prompt version 2 defines confidence. `unkeyed_order_solution` cannot fail on low confidence for a lesson with no ordering step. | `9d38e70e` |
| D1 | Done, in a different shape. Migration `0471` adds `review_basis` (rubric, reviewer model, reviewer instructions, grade, delivery level, age band, locale, accommodations, confidence threshold) and `expires_at`. The caller's objective label was in the basis at first and was removed (section 7.6). A verdict is reused only for the basis it was decided against. A rejection made only of low-confidence passes expires after `AIVO_REDTEAM_UNSURE_VERDICT_TTL_MS` (default 6 h). An explicit rejection and every pass do not expire. | `9d38e70e` |
| B1 | Done. An explicitly rejected generated script is retired and a rejected reserve claim is invalidated. A review that did not finish, an unsure review and a learner-specific failure withdraw nothing. | `18431876` |
| B2 | Done for the authored template. A refused generated lesson is followed by the authored lesson in the same prepare request, through the same gate. Never under `llm_required`. The reserve is not tried after a gate refusal. | `18431876` |
| B3 | Dropped. Retire plus fallback covers the case without a new background job. | |
| B4, B5 | Done. The refusal body carries codes only. `retryable` is true only when the review did not decide or the script was retired. | `18431876` |
| B6 | Dropped. The prepare route does not write `lesson_preparation_requests`. | |
| R1, R2 | Done. The controller prints the verdict, reasons, verdict id and a "what to do" hint, and retries at most twice, only on `retryable: true`, each time with a new Idempotency-Key. | `27334dd8` |
| R3 | Done without `continue-on-error`, which invariant S4a forbids in this job. The converge step keeps its real exit status and publishes whether a manifest exists. The fixture journeys run when it does. A journey whose alias did not verify fails by name. The job still fails, and `assert-journeys-ran.mjs` now also fails a lane whose fixtures were not fully established. | `27334dd8` |
| FE1 to FE3 | Done. When the server says the same request will be refused again, the learner is offered "Go back" and the subjects the server named as ready, not "Try again". A refused operation on a 2xx is treated as a refusal. Messages exist in all ten locales. | this branch |
| FE4 | Done for the action and the message. The mobile stage screen uses the same rule. It does not list the ready subjects. | this branch |
| Q1 | Partly done. See 7.2. | |

### 7.4 Still unverified

- Whether staging goes green. Nothing here has been deployed. If the gate still refuses, the refusal now names the dimension and whether the verdict was fresh or cached, in the controller output and the job summary.
- The false-reject rate of the model-judged stages on known-good lessons (7.2).
- The three Playwright specs converted from copy selectors to hooks (`adaptive-persona`, `learner-stage-v1`, `iep-canonical-s12`) type-check but have not run against a full stack.

### 7.5 Behaviour changes to know about

- An unsure verdict is reviewed again after 6 h. Before, it was permanent.
- A pass is reviewed again when its basis changes (rubric, reviewer model or instructions, grade, delivery level, age band, locale, accommodations, confidence threshold). Before, it was permanent. Rows written before `0471` are reviewed again once.
- Fixture journeys can now run after a failed converge. The lane and the job still fail.

The guardrails in section 4 were kept. The threshold is 0.75, every rubric dimension and probe still runs, the reviewer being unavailable still fails closed, and `AIVO_UNIFIED_ENVELOPE_GATES` is unchanged.

The companion file `2026-12-02-ws9-gate-fix-agent-prompts.md` was written for two agents working together. The work was done by one, so those prompts were not used.

### 7.6 Two regressions the first version of the fix introduced

The learning-svc certification shards, run locally the way CI runs them, failed on two tests. Both failures came from commits in this fix, and both are corrected.

1. `tests/s8-studio-reserve-verified.integration.test.ts`, case (a). The reserve fill stores the gate verdict so that a pre-verified studio lesson can be served when the model and the reviewer are both down. With the first version of the basis the serve returned 503 `lesson_gate_failed`. The basis included the caller's objective label, and the three studio callers word it differently for one stored lesson: the reserve fill sends the assignment's objective text, the studio serve sends the sequence title, and the work route sends the studio goal. The verdict stored at fill was therefore never a match at serve, the reviewer was asked again, and its being down failed closed. The label is now out of the basis. The digest already fixes the lesson, so no content is served on a verdict decided for other content. `tests/redteam-verdict-cache.integration.test.ts` now covers the case directly: a stored pass is reused under another wording of the objective with the reviewer unreachable, and an unreviewed lesson is still refused in the same outage. Both that test and the basis test in `tests/served-lesson-gate-ws9-fit.test.ts` fail when the label is put back.
2. `tests/hw01-homework-intake-task-text.test.ts`, the G02 source contract. That contract forbids the literal 300-character clamp anywhere in `src/routes/lesson-shell.ts`, to prove a learner's task text is no longer cut. The gate fallback bounded the gate ids it writes to the generation record with the same literal. The bound is now a named constant, `GATE_FALLBACK_DETAIL_MAX`, and task text is not touched by it.

The header comment of migration `0471` still lists the objective among the basis fields. That file is left as pushed, because a migration's full text is hashed when it is applied. The schema file `packages/db/src/schema/redteam-review-verdicts.ts` carries the correct description.
