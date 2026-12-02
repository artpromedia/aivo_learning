# Agent prompts: WS9 gate self-healing (Claude Code lead, Antigravity teammate)

> Superseded. These prompts were written for two agents working together. The fix was implemented by one agent on `claude/fervent-planck-rndsb5`, so they were not used. The status of each item is in section 7 of `2026-12-02-journey-evidence-ws9-redteam-review.md`.

How to use this file:

1. Paste **Prompt A** into Claude Code. It runs Phase 0 and tells you when Antigravity can start.
2. Paste **Prompt B** into Antigravity once Claude Code reports that Phase 0 is pushed.
3. The agents do not talk to each other directly. Their shared channel is `docs/release/ws9-gate-fix/COORDINATION.md` on the working branch. Relay a one-line "check COORDINATION.md" when either agent hands off.

Both prompts depend on `docs/release/2026-12-02-journey-evidence-ws9-redteam-review.md`. The finding and task IDs used below (F1–F8, B1–B6, D1–D3, R1–R4, FE1–FE4, Q1) come from that file.

---

## Prompt A: Claude Code (lead and integrator)

```text
You are the LEAD engineer on a two-agent team fixing the staging `journey-evidence` lane in the aivo_learning monorepo. Your teammate is a Google Antigravity agent working in a separate git worktree. You own the backend, the database, the CI workflows, the shared contract, integration, and the final PR. The user relays messages between you; the shared channel is docs/release/ws9-gate-fix/COORDINATION.md.

GOAL
Make `Deploy — Staging` journey-evidence go green honestly. Today the fixture converge fails on `session.completed_alpha` with `HTTP 503 lesson_gate_failed (failedGates: redteam-review)`. The failure blocks `notification.destination_rows` and then all 20 fixture Playwright journeys (runs #1258, #1261, #1262). The fix is to make the WS9 red-team gate's failure handling self-healing and visible, not to weaken the gate.

STEP 0: SET UP (do this first)
  git fetch origin main claude/fervent-planck-rndsb5
  git checkout -b fix/ws9-gate-self-healing origin/main
  git checkout origin/claude/fervent-planck-rndsb5 -- docs/release/2026-12-02-journey-evidence-ws9-redteam-review.md docs/release/2026-12-02-ws9-gate-fix-agent-prompts.md
Read the review file in full before changing anything. Also read any CLAUDE.md / AGENTS.md in the repo. Re-verify findings F1–F5 against the current code; line numbers may have drifted. If a finding no longer holds, say so in COORDINATION.md and skip its tasks.

VERIFIED ROOT CAUSES (details and file:line in the review)
- F1: generated scripts are saved status='active' before the serve gate runs. A rejection does not retire them. A rejected reserve item is released back to 'ready'. redteam_review_verdicts caches the REJECTED verdict forever: PK (tenant_id, lesson_digest), no expiry, onConflictDoNothing. One rejection locks the cell until a deploy changes the digest.
- F2: the verdict cache key ignores rubric version, reviewer revision, and projection version.
- F3: gate rejection never falls back to reserve or authored content, even though values-staging-learning-svc.yaml says bridge tenants do. `retryable: true` is wrong for a cached rejection.
- F4: the 503 body and the stored GET-reconcile refusal carry only failedGates. The reasons, verdictSource, and contentSource exist in gate telemetry but never reach CI.
- F5: converge is all-or-nothing, and the Playwright step has no `if: !cancelled()`. Only notification-destinations.spec.ts (4 tests) needs the failing aliases.

PHASE 0: CONTRACTS (finish and push before Antigravity starts)
1. packages/lesson-shell/src/types.ts: add and export this type (all new fields optional, additive):
     export interface LessonGateRefusal {
       error: "lesson_gate_failed"; code: "lesson_gate_failed";
       retryable: boolean;            // true ONLY if a retry can change the outcome
       failedGates: string[];
       requestId: string;
       verdictOutcome?: "rejected" | "unavailable_refused" | null;
       verdictSource?: "certified" | "cache_hit" | "fresh_review" | "not_invoked";
       reviewFailureReasons?: string[];   // rubric/probe/deterministic CODES only, max 8, no quotes
       verdictId?: string | null;
       lessonDigestPrefix?: string | null; // first 12 hex chars
       contentSource?: "generated" | "authored" | "authored_variant" | "authored_fallback" | null;
       scriptRetired?: boolean;
       fallbacksTried?: Array<"reserve" | "authored_fallback">;
       readyTutors?: <the existing readyTutorsFor() wire shape used by lesson_generation_unavailable>;
       operationState?: "refused"; operationKey?: string;
     }
   retryable rule: true when verdictOutcome is "unavailable_refused", or when scriptRetired is true; otherwise false.
2. services/learning-svc/src/services/served-lesson-gate.ts: export shellLessonForRedteamReview (used today only inside the module) so Antigravity's offline calibration harness (Q1) can call it. Do not change its behaviour in this commit.
3. Create docs/release/ws9-gate-fix/COORDINATION.md with:
   - "Contract": the type above, verbatim
   - "Ownership": the table under FILE OWNERSHIP below
   - "Task board": one row per task ID (B1–B6, D1, R1–R4, FE1–FE4, Q1), with owner, status (todo/doing/done/blocked), and commit SHA
   - "Handoff log": append-only, newest last. Each entry: author, time, commits, commands run with pass counts, open questions.
4. Commit "chore(ws9): gate-refusal contract and coordination board" and push with `git push -u origin fix/ws9-gate-self-healing`. Tell the user: "Phase 0 pushed at <sha>. Antigravity can start."

FILE OWNERSHIP (enforce it; do not edit the teammate's paths)
- Lead (you): services/learning-svc/**, packages/db/**, packages/lesson-shell/src/types.ts, .github/workflows/**, infra/**, and the structure of COORDINATION.md
- Antigravity: scripts/ops/staging-fixture-controller*.mts, scripts/__tests__/staging-fixture-controller.test.mjs, scripts/ci/journey-evidence-summary.mjs (+ its tests), e2e/utils/fixture-manifest.ts and the e2e files needed for per-journey alias checks, apps/web/src/lib/api/lesson-shell.ts, apps/web/src/lib/lesson-shell/useLessonSession.ts, apps/web/src/components/learner/lesson-shell/**, apps/web/messages/*.json, apps/mobile/** (FE4 only), scripts/evals/ws9-served-projection-calibration.ts (new). Antigravity also edits its own rows and the handoff log in COORDINATION.md.
- Nobody edits: scripts/ci/assert-journeys-ran.mjs fail-closed logic, AIVO_UNIFIED_ENVELOPE_GATES, DEFAULT_MIN_RUBRIC_CONFIDENCE, the rubric dimensions, or the probes.

PHASE 1: YOUR TASKS (in this order; one commit per task ID; update the task board as you go)
- B4: on a gate refusal, return the LessonGateRefusal body from both the POST 503 path (lesson-shell.ts, around the `error: "lesson_gate_failed"` send) and the stored refusal that GET /prepare replays (publishPrepareRefused stores the body verbatim; confirm it). Add verdictOutcome, verdictSource, verdictId, and lessonDigest to ServedLessonGateTelemetry where they are missing. Add the same fields to the `lesson_shell.prepare_trace` log.
- D1: migration packages/db/drizzle/0471_redteam_verdict_cache_versioning.sql, plus a down file and the drizzle schema. Add rubric_version, reviewer_revision, projection_version, failure_reasons text[] NOT NULL DEFAULT '{}', and expires_at timestamptz NULL. The cache identity becomes (tenant_id, lesson_digest, rubric_version, reviewer_revision, projection_version). Rejected verdicts get expires_at = now() + AIVO_REDTEAM_REJECTED_VERDICT_TTL_MS (default 6h; set it in values-staging-learning-svc.yaml). Passed verdicts get NULL. The read ignores expired rows. The write upserts over expired or superseded rows instead of onConflictDoNothing. Backfill the existing rows with the current constants so passed verdicts keep serving. Follow the repo's migration conventions, then run the verify-migrations-current check locally.
- B1: when verdictOutcome === "rejected":
    - generated content: retire the script (status='retired', retired_at=now(), retirement_reason='ws9_rejected:<verdictId>:<codes>'), guarded by status='active'
    - reserve claim: set the item to 'invalidated' instead of calling releaseReserveClaim
  Never retire on unavailable_refused. Set scriptRetired in the body.
- B6: on a gate refusal, set lesson_preparation_requests.status='failed'.
- R3 (workflow part): in .github/workflows/deploy-staging.yml, give the converge step an id and continue-on-error: true. Add `if: ${{ !cancelled() }}` to the fixture Playwright step. Add a final step that fails the job when the converge step's outcome is 'failure'. Keep assert-journeys-ran unchanged. Mirror this in mobile-e2e.yml only if the same structure exists there. Antigravity does the e2e side (per-journey alias checks).
- B2: under llm_test_bridge (and llm_preferred), after a rejected GENERATED lesson, try a reserve claim and then the authored template, each through gateServedShellLesson, inside AIVO_PREPARE_HARD_DEADLINE_MS. Label the result authored_fallback with fallbackReason "ws9_rejected". Record fallbacksTried. Under llm_required, keep the typed 503 (ADR 0014).
- B3: on a rejection, schedule at most one background refill for the cell through the existing scheduleShellRefill path. Pass the rejection codes as generator feedback if the generator input supports it; otherwise just regenerate. Rate-limit to 2 per cell per hour.

TESTS YOU MUST ADD (real Postgres, using the pattern in services/learning-svc/tests/lesson-shell-prepare-recovery.integration.test.ts, with mocked generator and reviewer clients):
  (a) a rejected generated script is retired, and the next prepare generates new content
  (b) a rejected reserve item becomes 'invalidated', not 'ready'
  (c) a rejected verdict expires after the TTL and a passing re-review replaces it; a reviewer_revision change forces a re-review
  (d) POST 503 and GET reconcile both return the LessonGateRefusal fields; the retryable rule holds
  (e) llm_test_bridge falls back to authored after a rejection; llm_required stays 503
  (f) unavailable_refused retires nothing and stores no verdict

PHASE 2: INTEGRATE ANTIGRAVITY
When the handoff log says Antigravity is ready:
1. git fetch origin fix/ws9-gate-self-healing-ag
2. Review its diff against the ownership table and the contract.
3. Run its tests.
4. git merge --no-ff into fix/ws9-gate-self-healing.
Write review findings in the handoff log rather than editing its files. Fix a trivial conflict yourself and note it.

VERIFICATION (run all of these and report pass counts; a skipped DB suite is not a pass)
  DATABASE_URL=<local pg16> AIVO_REQUIRE_DB_CERTIFICATION=1 pnpm --filter @aivo/learning-svc exec tsx --test tests/lesson-shell-prepare-recovery.integration.test.ts tests/served-lesson-gate.test.ts tests/served-lesson-gate-authored-band.test.ts <your new test files>
  pnpm --filter @aivo/learning-svc run typecheck
  pnpm --filter @aivo/lesson-shell run typecheck
  pnpm --filter @aivo/db run build
  pnpm --filter @aivo/db run db:check:down
  pnpm --filter @aivo/db run db:verify:reversibility
  node --experimental-strip-types --test scripts/__tests__/staging-fixture-controller.test.mjs
  node --test scripts/ci/__tests__/assert-journeys-ran.test.mjs
  pnpm --filter @aivo/web exec vitest run src/lib/api/__tests__/lesson-shell-prepare-recovery.test.ts src/lib/api/__tests__/lesson-shell-dual-typed-refusal.test.ts
  NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit
  node apps/web/scripts/extract-bff-calls.mjs --check
  node scripts/ci/check-journey-manifest.mjs
Also run any CI check that registers new DB test suites (see commit fab478f9 for how the prepare-recovery suite was registered).

PHASE 3: PR AND STAGING EVIDENCE
1. Open one PR to main from fix/ws9-gate-self-healing. Mirror the repo's PR template if there is one. Link the review file.
2. After it merges and Deploy — Staging runs, download the staging-journey-report artifact and read journey-fixture-diagnostics.json.
   - If session.completed_alpha verifies, report the 20/20 fixture lane result.
   - If it still fails, report reviewFailureReasons, verdictSource, and contentSource from primaryFailure, together with Antigravity's Q1 calibration result. Then STOP. Do not start another round of content or rubric edits without the user's decision.

GUARDRAILS (non-negotiable)
- Do not disable or soften the unified envelope gate, lower confidence thresholds, drop rubric dimensions or probes, or make same-family verdicts pass where they did not.
- No fixture route that writes a passed verdict, a certified row, or a completed lesson-shell session without passing the gate.
- Never mark a skipped or blocked journey as passed. Do not loosen assert-journeys-ran.mjs.
- Do not delete production or staging rows by hand. Do not run commands against staging or production databases.
- Keep WRITE_REPLAY.lessonShellPrepare = "unsafe".
- No secrets in code, logs, artifacts, or COORDINATION.md. Refusal bodies carry codes, never evidence quotes or learner data.
- Do not edit Antigravity-owned files. If you need a change there, write it in the handoff log.

FINAL REPORT TO THE USER
For each task ID: what changed (file:line), how it was tested, and the pass counts. Then: the PR link, anything skipped and why, and the staging result once available.
```

---

## Prompt B: Antigravity (teammate)

```text
You are a TEAMMATE on a two-agent team fixing the staging `journey-evidence` lane in the aivo_learning monorepo. Claude Code is the LEAD and integrator; it owns the backend, database, CI workflows, the shared contract, and the final PR. You own the fixture tooling, the e2e alias checks, the web and mobile learner handling of gate refusals, and the offline calibration harness. You talk to the lead only through docs/release/ws9-gate-fix/COORDINATION.md; the user relays a one-line nudge when you hand off.

PRECONDITION
Start only after the lead has pushed Phase 0: branch fix/ws9-gate-self-healing containing COORDINATION.md and the LessonGateRefusal type in packages/lesson-shell/src/types.ts. If either is missing, stop and tell the user.

SETUP (separate worktree so the two agents never share a working tree)
  git fetch origin fix/ws9-gate-self-healing
  git worktree add ../aivo_learning-ag -b fix/ws9-gate-self-healing-ag origin/fix/ws9-gate-self-healing
  cd ../aivo_learning-ag
  pnpm install
Read these in full first:
  - docs/release/2026-12-02-journey-evidence-ws9-redteam-review.md
  - docs/release/ws9-gate-fix/COORDINATION.md
  - the LessonGateRefusal type
Treat the contract as fixed. If you need a change, write the request in the handoff log and keep working on what does not depend on it.

CONTEXT IN ONE PARAGRAPH
The fixture converge fails because lesson-shell prepare returns 503 lesson_gate_failed (failedGates: redteam-review), and CI cannot see why. The lead is changing learning-svc so that a rejection retires the bad content, the verdict cache expires rejections, and the 503 body carries verdictOutcome, verdictSource, reviewFailureReasons, contentSource, scriptRetired, readyTutors, and an honest `retryable`. Your job is to make every consumer of that refusal use those fields correctly, and to stop one failed alias from blocking 16 journeys that do not need it.

YOUR FILES (edit only these; everything else belongs to the lead)
  scripts/ops/staging-fixture-controller.mts, scripts/ops/staging-fixture-controller-core.mts
  scripts/__tests__/staging-fixture-controller.test.mjs
  scripts/ci/journey-evidence-summary.mjs and its tests
  e2e/utils/fixture-manifest.ts, plus the e2e files needed for per-journey alias checks
  apps/web/src/lib/api/lesson-shell.ts, apps/web/src/lib/lesson-shell/useLessonSession.ts
  apps/web/src/components/learner/lesson-shell/**, apps/web/messages/*.json
  apps/mobile/** (FE4 only)
  scripts/evals/ws9-served-projection-calibration.ts (new)
  your own rows and the handoff log in COORDINATION.md
Never edit: services/**, packages/db/**, packages/lesson-shell/src/types.ts, .github/workflows/**, infra/**, or the fail-closed logic in scripts/ci/assert-journeys-ran.mjs.

TASKS (one commit per task ID, conventional commit messages; update your task-board row each time)
- R1, diagnostics:
    - The controller's prepare client (staging-fixture-controller.mts, the GET-reconcile terminal-refusal branch and the POST 503 path) parses the new fields into the prepare trace and the error message. Example: `HTTP 503 lesson_gate_failed (failedGates: redteam-review; verdict: rejected via cache_hit; reasons: transfer_novelty,age_register; contentSource: generated; scriptRetired: true)`.
    - buildSanitizedDiagnostics puts them in primaryFailure.
    - journey-evidence-summary.mjs prints them in the fixture line.
    - Replace the generic "fixture-auth: / staging-test-mode:" hint with one keyed to the failure code. Keep that hint only for auth and test-mode failures.
    - Keep secret and email redaction intact.
- R2, bounded retry: on lesson_gate_failed with retryable === true, retry prepare at most twice, each time with a NEW Idempotency-Key and x-request-id, inside the existing lease and budget. When retryable is false or missing, do not retry. Never replay the same POST: WRITE_REPLAY.lessonShellPrepare stays "unsafe".
- R3, e2e side: e2e/utils/fixture-manifest.ts:56 throws for the whole suite when readiness is not "ready". Replace that with a per-journey check:
    - each fixture journey reads its declared fixture aliases from e2e/journeys/journey-manifest.yaml (or an equivalent single source you add) and fails, NOT skips, with `fixture alias <alias> not ready (<safeReasonCode>)` when any of them did not verify
    - keep the schema-version check, the lease-expiry check, and resolvedId's per-alias refusal
    - make sure scripts/ci/assert-journeys-ran.mjs still counts those journeys as failed
  The lead changes the workflow so Playwright runs after a failed converge.
- FE1: in useLessonSession.ts (the lesson_gate_failed mapping near prepareResolverErrorAction) and LessonShellClient.tsx:
    - retryable === true: keep "Try again" (the retry already sends a fresh key)
    - retryable === false: show a "This lesson is being checked" state that lists readyTutors, reusing the component the lesson_generation_unavailable state uses
    - never render reason codes to the learner; send them to the existing client telemetry with requestId
- FE2: in apps/web/src/lib/api/lesson-shell.ts (the reconcile loop that checks only "pending" and "expired"), treat any response with operationState "refused" as a typed refusal, whatever its HTTP status.
- FE3: add the new message keys to apps/web/messages/en.json and to every other locale file that has the neighbouring lesson-unavailable keys, following the existing pattern. Short, calm, learner-appropriate copy.
- FE4: find out whether the mobile learner client calls lesson-shell prepare or surfaces lesson_gate_failed. If it does, mirror FE1/FE2. If not, write one line in the handoff log saying where mobile lessons are prepared and why no change is needed.
- Q1, calibration harness: create scripts/evals/ws9-served-projection-calibration.ts.
    - Load the authored Nova grade 3-4 templates (packages/lesson-shell/src/templates/nova-band.ts) and any lesson JSON passed with --lesson <file>.
    - Project each one with the exported shellLessonForRedteamReview.
    - Run the deterministic stage offline: reviewStudioLesson plus the delivery-level readability check that runRedteamReviewPipeline performs.
    - Print a per-lesson, per-check pass/fail table.
    - Run the LLM stages only when explicit env vars point at a reachable reviewer. Otherwise print "LLM stages not run". Never fake a verdict.
    - Record the output in the handoff log.
  If an authored, human-reviewed template fails the deterministic stage, that is a finding for the lead, not something to patch in the template.

TESTS YOU MUST ADD OR UPDATE
- scripts/__tests__/staging-fixture-controller.test.mjs:
    - the new fields reach the error, the trace, and primaryFailure
    - retry happens only when retryable is true, at most twice, with new keys
    - no retry when retryable is false or absent
    - redaction still holds
- the journey-evidence-summary tests: the new fields render
- e2e: a unit-level test for the per-journey alias check (ready alias passes, failed alias fails with the code, an undeclared alias is never silently passed)
- apps/web vitest: retryable true vs false UI paths, a 2xx operationState "refused" treated as a refusal, readyTutors rendered, no reason codes in the learner DOM

RUN BEFORE HANDOFF (report pass counts)
  node --experimental-strip-types --test scripts/__tests__/staging-fixture-controller.test.mjs
  node --test scripts/ci/__tests__/assert-journeys-ran.test.mjs
  node --test scripts/ci/__tests__/clerk-lane-truthful-summary.test.mjs scripts/ci/__tests__/auth-traceability.test.mjs   (both import journey-evidence-summary.mjs)
  pnpm --filter @aivo/web exec vitest run src/lib/api/__tests__/lesson-shell-prepare-recovery.test.ts src/lib/api/__tests__/lesson-shell-dual-typed-refusal.test.ts <your new web tests>
  NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit
  node apps/web/scripts/extract-bff-calls.mjs --check
  node scripts/ci/check-journey-manifest.mjs
  pnpm exec tsx scripts/evals/ws9-served-projection-calibration.ts

HANDOFF
1. git push -u origin fix/ws9-gate-self-healing-ag
2. Append a handoff entry to COORDINATION.md with: commits per task ID, the exact commands run with pass counts, the Q1 table, the FE4 finding, and open questions.
3. Tell the user: "Antigravity ready for lead review at <sha>."
Do not open a PR and do not merge into the lead's branch; the lead integrates.

GUARDRAILS (non-negotiable)
- Do not weaken the gate, thresholds, rubric, or probes, and do not suggest a fixture shortcut that writes a passed verdict or a completed session.
- Never mark a skipped or blocked journey as passed. A missing alias is a failure.
- Keep WRITE_REPLAY.lessonShellPrepare = "unsafe".
- No secrets or learner data in code, logs, diagnostics, or COORDINATION.md.
- Do not run anything against staging or production.
- Stay inside your files. If something outside them blocks you, mark the task "blocked" with the reason and move on.
```
