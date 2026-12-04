# Handoff: Claude Code (lead), round 2, PR 1 (`claude/loving-cori-h6zaiy`)

Bug 1 Phase A (generated lessons only), the generated-lesson preflight, the reserve alert fix, the reserve sizing the owner set on 2026-12-03 (B4), and Devin's PR 1 backend merged in.

- Base: `origin/main` @ `195069a37ec1934a574f7953c2ea06310e38470e` (the branch's docs commits sit on it; main is an ancestor of the head).
- My commits: `e5a79fa3` (Phase A flag), `499c1a22` (reserve alert), `afa20d20` (generated-lesson preflight).
- Devin's PR 1: `origin/devin/e2e-pr1-iep-backend` @ `f5dd4280`, merged with `--no-ff` as `415fdd12`.
- B4 reserve sizing: the commit after the merge (SHA reported in chat).
- Head: the latest commit touching this file. Its SHA is reported in chat.
- No PR opened. No workflow dispatched. No staging route, Vault, Helm-deployed state or Kubernetes Secret touched.

## Step 0 (A): not run here, queries for the user

This container has no cluster, staging database or Vault access, and no computer is attached. I did not guess the generation error. Everything below is read-only.

Windows: 18:41-18:46Z, 18:58-19:03Z, 19:40-19:46Z, 20:50-20:54Z, 20:57-21:02Z, 21:03-21:09Z, 21:15-21:25Z on 2026-12-03, and the passing web prepare at 17:40-17:50Z.

### 1. learning-svc events for learner 5e4b6fd1

`lesson_shell.prepare_trace` carries no learner id, so the second pass joins on `requestId`. `lesson_gen.failed` carries neither id; take every one in the windows.

```bash
NS=aivo-staging
L=5e4b6fd1-b51d-4462-b2c3-ac5f97964142
for p in $(kubectl -n "$NS" get pods -l app.kubernetes.io/name=learning-svc -o name); do
  kubectl -n "$NS" logs "$p" --since-time=2026-12-03T17:30:00Z
done | grep '^{' > learning-svc.jsonl
jq -r --arg L "$L" 'select(.learnerId == $L and .requestId != null) | .requestId' learning-svc.jsonl | sort -u > req-ids.txt
jq -c --arg L "$L" --rawfile ids req-ids.txt '
  select(.event | test("^(tutor_prepare_started|tutor_prepare_completed|fallback_lesson_used|lesson_generation_unavailable|lesson_envelope_gate_failed|lesson_shell\\.prepare_trace|lesson_gen\\.failed|lesson_reserve_claimed|lesson_gen\\.grounding_gate_failed)$"))
  | select(.learnerId == $L or ((.requestId // "") as $r | $r != "" and ($ids | split("\n") | index($r))) or .event == "lesson_gen.failed")
  | {time, event, requestId, tutorSlug, contentSource, fallbackReason, reason, detail, failedGates, verdictSource, verdictOutcome,
     reviewFailureReasons, reviewErrorCode, lessonDigestPrefix, templateFallbackNext, scriptRetired, err: (.err.message // .err.type // .err)}' learning-svc.jsonl
```

If a pod restarted since 17:30Z, add `--previous` for that pod, or read the same events from the log store.

### 2. ai-svc generation errors in the same windows

ai-svc logs the bridge outcome as JSON inside the log message, with no learner id. Match on time and `"role": "lesson_generation"`.

```bash
kubectl -n aivo-staging logs -l app.kubernetes.io/name=ai-svc --since-time=2026-12-03T17:30:00Z --timestamps --max-log-requests=10 \
  | grep -E 'test_bridge_(error|refusal|kill_switch_active|cost_cap_exceeded|fleet_budget_unavailable|completion)' \
  | grep -E '"role": "lesson_generation"|kill_switch|cost_cap|fleet_budget'
```

`test_bridge_error` gives `error_type` and `status_code`, `test_bridge_refusal` gives `stop_details_category`, and the cap and kill-switch events name themselves.

### 3. Bridge tenant list

What the running pods see:

```bash
kubectl -n aivo-staging exec deploy/learning-svc -- printenv AIVO_LESSON_SCRIPT_MODE AIVO_TEST_BRIDGE_TENANTS AIVO_TEST_BRIDGE_CUTOVER_TENANTS AIVO_TEST_BRIDGE_KILL_SWITCH
kubectl -n aivo-staging exec deploy/ai-svc -- printenv AIVO_TEST_BRIDGE_TENANTS AIVO_TEST_BRIDGE_CUTOVER_TENANTS AIVO_TEST_BRIDGE_KILL_SWITCH
```

The source: `infra/k8s/external-secrets/staging/externalsecrets.yaml` extracts `aivo-staging/ai` into `aivo-common-env`. `docs/runbooks/test-bridge.md` still says `secret/data/aivo/staging/ai-common-secrets`; one of the two paths is stale:

```bash
vault kv get -field=AIVO_TEST_BRIDGE_TENANTS secret/aivo-staging/ai
```

Then compare with the learner's tenant (query 4).

### 4. teacher.primary's IEP denial and the cutover flag (staging DB, read-only)

```sql
SELECT created_at, tenant_id, user_id,
       details->>'action' AS action, details->>'denialCode' AS denial_code,
       details->>'reason' AS reason, details->>'planId' AS plan_id
  FROM audit_events
 WHERE event_type = 'IEP_ACCESS_DENIED'
   AND details->>'learnerId' = '5e4b6fd1-b51d-4462-b2c3-ac5f97964142'
   AND created_at BETWEEN '2026-12-03T18:30:00Z' AND '2026-12-03T21:30:00Z'
 ORDER BY created_at;

SELECT tenant_id, feature_overrides->>'iepCanonicalCutover' AS iep_canonical_cutover
  FROM district_settings
 WHERE tenant_id IN (SELECT tenant_id FROM learners WHERE id = '5e4b6fd1-b51d-4462-b2c3-ac5f97964142'
                     UNION SELECT DISTINCT tenant_id FROM audit_events
                      WHERE event_type = 'IEP_ACCESS_DENIED'
                        AND details->>'learnerId' = '5e4b6fd1-b51d-4462-b2c3-ac5f97964142'
                        AND created_at > '2026-12-03T18:30:00Z');
```

No row, a null `iep_canonical_cutover`, or a non-boolean value (a JSON string `"true"` is ignored) means the tenant inherits the flag's global default (`isCutoverFlagOn` in `services/iep-svc/src/lib/migration-backfill.ts`). Use `jsonb_typeof(feature_overrides->'iepCanonicalCutover')` to tell a boolean from a string.

## Files changed by my commits (one line each)

- `services/learning-svc/src/services/lesson-script-mode.ts`: `AIVO_TEST_BRIDGE_AUTHORED_FALLBACK` (default false), `testBridgeAuthoredFallbackEnabled`, `servesGeneratedLessonsOnly`, and the boot line text for both values.
- `services/learning-svc/src/routes/lesson-shell.ts`: `generatedOnly` replaces the `llm_required` checks (grade target, reserve fill, gate fallback, final guard, typed 503); the hub's `tutors` and `preparation` readiness projections use it too.
- `services/learning-svc/src/services/lesson-readiness.ts`: optional `generatedOnly` input.
- `services/learning-svc/src/services/lesson-reserve.ts`: the sweep keeps bridge rows (before this, every 15-minute sweep invalidated them); `min_ready_lessons` measure.
- `services/learning-svc/src/lib/metrics.ts`: gauge documentation.
- `services/learning-svc/tests/{t0-test-bridge,lesson-source-provenance,gate-fallback-to-authored.integration,lesson-reserve.integration,lesson-mode-rendered-helm,ws6-reserve-rls-offline}.test.ts`: both flag values, the bridge reserve, the hub projection, the exported gauge and the alert expression.
- `infra/helm/aivo-service/values-staging-learning-svc.yaml`: `AIVO_TEST_BRIDGE_AUTHORED_FALLBACK: "false"`.
- `infra/helm/aivo-service/values-production-learning-svc.yaml`: `AIVO_TEST_BRIDGE_AUTHORED_FALLBACK: "true"` until staging evidence (separate PR).
- `infra/prometheus/staging-platform-works-alerts.yaml`: `LessonReserveDepthLow` reads the exported series.
- `infra/grafana/{test-bridge-ops,staging-platform-works-dashboard}.json`: reserve panels read the exported series.
- `docs/runbooks/test-bridge.md`: the flag, the gauge measures, the 48-hour evidence query.
- `scripts/e2e/lesson-servability.mjs`: a pass needs `contentSource: "generated"`; otherwise `not_generated` / `content_source_not_generated`.
- `scripts/e2e/__tests__/lesson-servability.test.mjs`: probe tests (the exclusive-gate composition test moves to PR 2).
- `scripts/e2e/staging-fixture-health.mjs`: seed-preflight runs the probe (check 7d-4).
- `.github/workflows/ci.yml`: the probe test in "Script self-tests that no other step runs".

B4 commit (reserve sizing, owner direction 2026-12-03):

- `services/learning-svc/src/services/lesson-reserve.ts`: `RESERVE_TARGET_LESSONS` 5, `RESERVE_MIN_LESSONS` 3, the `completion` trigger.
- `services/learning-svc/src/services/lesson-reserve-runner.ts`: `entitledReserveTutors`; a per-event `dedupeKey` on `requestReserveFill`; the nightly pass adds every entitled subject of each active learner, only for generated-only tenants, bounded per run (`bounded` in its stats, `lesson_reserve.nightly_bounded` log).
- `services/learning-svc/src/routes/lesson-reserve.ts`: the internal fill route uses `entitledReserveTutors`.
- `services/learning-svc/src/routes/lesson-shell.ts`: `requestCompletionReserveRefill` after a committed completion; the empty-authored-cell path gets the reserve fill (before any fresh generation), the fresh deadline when a reserve lesson is ready, the claim, and the post-serve refill.
- `services/learning-svc/src/index.ts`, `services/learning-svc/src/services/lesson-studio-reserve.ts`, `packages/db/src/schema/lesson-reserve.ts`: comments.
- `services/learning-svc/tests/{lesson-reserve.integration,ws6-reserve-rls-offline,ws6-reserve-envelopes-sync}.test.ts`: the 5/3 numbers with exact counts, the floor boundary (3 ready raises no alert, 2 does), the completion refill, and the nightly pass (an unopened ELA subject filled, then served from the reserve on a fresh failure).
- `docs/runbooks/test-bridge.md`, `docs/mobile-app/04-data-and-offline-sync.md`: sizing and triggers.
- `infra/grafana/staging-platform-works-dashboard.json`: panel title "floor 3, target 5".

Stored-first commit (`bdf285bb`, owner direction 2026-12-03):

- `services/learning-svc/src/routes/lesson-shell.ts`: under generated-only tenants, prepare claims a matching ready reserve lesson before any fresh generation, on the main path and the empty-authored-cell path; the claim is recorded with cause `stored_first`. With the bridge's authored fallback on (production today), the order stays fresh first with the 8-second deadline.
- `services/learning-svc/src/lib/metrics.ts`: `stored_first` in the `lesson_reserve_claimed_total` cause label.
- `services/learning-svc/tests/lesson-reserve.integration.test.ts`: six tests updated to the stored-first order with exact assertions (no model call on a stored serve); the deadline test runs under the bridge with authored fallback on, where fresh-first remains.

Rollover commit (`30094a86`, owner decision 2026-12-03):

- `infra/helm/aivo-service/values-production-{learning-svc,ai-svc}.yaml`: comments only. The window is extended before each expiry until the owned models are qualified; lessons do not revert to `authored_only`. Date (2026-12-16) and the 14-day guard unchanged.
- `docs/aivo-model-program/serve-today-2026-11-28/HOSTED_VENDOR_WINDOW_RUNBOOK.md`: the decision, the next extension's timing, the lessons row after the date, DV-1a limited to incidents.
- `scripts/ci/check-hosted-vendor-window.mjs`, `.github/workflows/hosted-vendor-window-reminder.yml`: messages point to the extension first.

Lookahead (in `d9af1d6f`, a work-in-progress snapshot I could not rewrite because force-push is not permitted here; reviewed afterwards, see decision 12):

- `services/learning-svc/src/services/lesson-reserve.ts`: `RESERVE_CURRENT_OBJECTIVE_LESSONS` 3 and `RESERVE_NEXT_OBJECTIVE_LESSONS` 2; `fillShellReserve` takes `targetLessons` (default 5); plan days across the whole store; `totalDepth` and the alert on the whole store; `_invalidateMismatched` spares other objectives' lesson-shell rows; `invalidateOffPlanObjectives`.
- `services/learning-svc/src/services/lesson-reserve-runner.ts`: `driveShellReserveFill` fills the current objective, then the next one (`reserveAssumeMastered: [s0]`, share next), then withdraws rows of objectives that are neither.
- `services/learning-svc/src/routes/lesson-shell.ts`: `reserveShare` and `reserveAssumeMastered`, honoured only for the filler's identity (400 `invalid_reserve_fill_request` otherwise malformed); fill answers carry `objectiveId`; the post-serve refill targets 3.
- `services/learning-svc/src/services/skill-evidence-state.ts`: `assumedMasteredEvidence`.
- `services/learning-svc/tests/{lesson-reserve.integration,ws6-reserve-rls-offline}.test.ts`: the 3 + 2 split, the acceptance test (a next-objective row served with no model call once the learner reaches it), claims keep the next objective's rows, the runner follows the plan, totals, field validation.

Consent (`af9b2660` and `d9af1d6f` snapshots, completed in `ac936520`):

- Web: `apps/web/src/lib/consent/{enrollment-ai-consent,useThirdPartyAiPrompt}.ts`, `components/consent/AiUseDisclosure.tsx`, `components/parent/privacy/ThirdPartyAiConsentPrompt.tsx` (mounted in `ParentShell`), the enrollment grants in `DiscoveryLearner.tsx`, `AdaptiveBaselineRunner.tsx` and `onboarding/brain-review/page.tsx`, `GET /api/compliance/consent?include=third_party_ai_decision` (`getThirdPartyAiDecisionFacts`), `messages/*.json` (10 locales), `docs/i18n/platform-i18n-matrix.json`, tests.
- Mobile: activation v2 B2 carries the disclosure and grants the enrollment scope; B3/B4 removed (`activationMachine.ts`, `ActivationFlow.tsx`, `ConsentScreens.tsx`, `bindRealApi.ts`, `activationApi.ts`, analytics); `Baseline.tsx` and `Onboarding.tsx` grants; `components/consent/{AiUseDisclosureNative,ThirdPartyAiConsentPrompt}.tsx` (parent home, after the home content); `Privacy.tsx` switch no longer behind the activation v2 flag; Maestro `activation-happy-path`, `activation-resume-after-kill`, `activation-consent-decline`; tests.
- `scripts/ops/staging-fixture-controller.mts` and its test: the fixture guardian grant uses the enrollment scope, as activation now does.

## Decisions and deviations

1. **B1 scope of "never authored".** Under the bridge with the flag off, both authored paths are closed: generation failure with no reserve (typed 503 `lesson_generation_unavailable`) and the served-gate refusal (typed 503 `lesson_gate_failed`, no authored second pass). Non-bridge tenants under `llm_test_bridge` still get authored lessons; that is the bridge's definition and the prompt did not change it.
2. **Cached rejections.** The gate caches a rejection per lesson digest. When the stub or the model returns identical text, a retry is refused again with `verdictSource: cache_hit`. The test pins that outcome; it is the honest result, not a flake.
3. **B5 keeps `lesson_tutor.content_qualified`.** The prompt says to replace it. I kept it and added the probe, because tutor-svc's availability read (`services/tutor-svc/src/routes/tutorAvailability.ts`) still gates the Tutors card's start button and reads authored packs only. Removing it would move that failure from preflight to the device ("Lessons for your level are still being checked"). The probe is the generated-lesson check.
4. **B5 manifest trace is PR 2.** The seed-preflight job uploads the manifest before the health step runs, and the health step has no manifest path. Both are in `mobile-e2e.yml`. In PR 1 the probe writes its trace (codes only) to the job log as `LESSON_SERVABILITY_TRACE`. PR 2 adds `LESSON_SERVABILITY_MANIFEST` / `LESSON_SERVABILITY_TRACE_FILE` to the health step and moves the upload after it.
5. **B4 numbers (owner direction 2026-12-03).** "The lessons for each learner enrolled subjects ... should be pregenerated to cover up to 3-5 lessons for all subjects as the learner completes a lesson the system should generate another lesson for that subject." I read that as per learner per enrolled subject: refill to 5, alert below 3. One tutor backs each subject (Sage is ELA, Nova math, Echo speech), and depth was already counted per learner per tutor.
6. **B4 alert.** `LessonReserveDepthLow` could never fire: it queried `learning_svc_lesson_reserve_depth` by `tenant_id`, and the service exports `lesson_reserve_depth{subject,measure}`. Fixed and pinned by a test.
7. **B4 done in this commit.**
   - Completing a lesson queues one refill for that subject, deduplicated per session.
   - The nightly pass covers every entitled subject, not only those the learner has opened.
   - A subject with no authored lesson at the learner's grade could not have a reserve at all before this commit. Its prepare path generated a lesson, threw it away and answered `no_generated_path`. That would have made the nightly expansion burn one model call per such subject per night.
   - That path now fills and claims like the main path. It applies the 8-second fresh deadline only when a reserve lesson is ready, so with an empty reserve it still waits for the generation as before.
   - Still not done: the fixture reserve top-up before lesson segments (needs a fixture route and a controller step), and the mobile offline cache, which stays at 3 envelopes (`MOBILE_RESERVE_TARGET_LESSONS` in `apps/mobile`, outside PR 1).
   - The serving order in this commit was fresh first, then the reserve on a failure or a missed deadline. Decision 10 changes it.
8. **B3 waits on Step 0.**
9. **Production cost of the reserve.** In production (`AIVO_TEST_BRIDGE_AUTHORED_FALLBACK` "true"), a generated serve to a bridge tenant still schedules the post-serve refill, as on main. The completion refill and the nightly expansion run only for generated-only tenants, so they do not run in production yet.
   - On main, that refill made 3 lessons and the 15-minute sweep wiped them.
   - With this PR the rows are kept, and the refill tops each subject up to 5. That includes subjects on the empty-cell path.
   - Steady state is about the target per active subject per week: rows expire 7 days after their plan day. After that it is one lesson per claim or completion.

10. **Stored first (owner direction 2026-12-03).** The owner explained that lessons are generated ahead so a learner never waits on the network or the model at start time. Where lessons are generated-only, prepare now serves a ready stored lesson first and the post-serve refill replaces it. Reserve rows are made for the learner's current objective and grounding, so this changes latency and model cost, not what is taught. Production keeps fresh first while `AIVO_TEST_BRIDGE_AUTHORED_FALLBACK` is "true".
11. **Rollover (owner decision 2026-12-03).** "Extend before expiry": keep the 14-day guard; each extension is a reviewed release deployed before the date; never fall back to authored lessons on the date. The next extension must be deployed before the end of 2026-12-16 UTC. Stored lessons keep serving through a short gap because serving one makes no model call.

12. **Lookahead (owner direction 2026-12-03, "each learner have their learning plan").** Of the five per subject, three are for the objective the planner picks now and two for the one it picks after that. The acceptance test proves the next objective's stored lesson is served, with no model call, when the learner reaches it through the real path (start, answer, complete, start again). The agent limited the learner-context digest check to rows of the same objective, because that digest differs per objective (IEP goal alignment, per-skill scaffold); otherwise every claim for an IEP learner would wipe the next objective's rows. A stale row of another objective is never served (the claim still requires the digest) and is removed by the runner or expiry. I accepted this.
13. **One consent covers AI (owner decision 2026-12-03).** Every enrollment consent surface shows the AI use disclosure (models create lessons and the baseline assessment and work with parent-provided assessments; Claude by Anthropic until Aivo's models are qualified) above the agreement and records `third_party_ai`. Existing families whose active guardian consent never carried it are asked once; "Not now" saves nothing on the server and is remembered on the device; a parent who turned it off is never asked again.
14. **Where the mobile question sits.** The agent put it above the parent home content. A full disclosure there is about a screen tall and would push `parent-home-learner-*` and `parent-home-baseline-start-cta` (asserted by `parent-learner-switch` and `baseline-handoff`) below the fold for any fixture parent with a base-scope learner. I moved it after the home content and made the fixture grant use the enrollment scope. Web keeps it at the top of `<main>`.

## Commands and results

All on the merged head `415fdd12` plus this file, with main's `apps/mobile` (neither PR 1 branch touches it). Local Postgres 16, migrated with `pnpm --filter @aivo/db run db:migrate`.

| Command | Result |
|---|---|
| `cd services/learning-svc && DATABASE_URL=<local pg> bash tests/run-tests.sh tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts` | 2086 tests: 2057 pass, 12 fail, 17 skipped. All 12 failures were in 3 files that could not load unbuilt workspace packages (`@aivo/stage-engine`, `@aivo/special-interest-engine`, `@aivo/audit-svc`: ERR_MODULE_NOT_FOUND on `dist/`). |
| same runner, those 3 files, after `pnpm --filter "./packages/*" run build` and `pnpm --filter @aivo/audit-svc run build` | 21/21 pass |
| same runner, the 20 files that import `lesson-reserve`, `lesson-script-mode` or `lesson-readiness`, on the final head | 175 tests: 158 pass, 0 fail, 17 skipped |
| `cd services/learning-svc && npx tsc --noEmit -p .` | exit 0 |
| `node --test scripts/e2e/__tests__/lesson-servability.test.mjs` | 10/10 pass |
| `node --experimental-strip-types --test scripts/__tests__/staging-fixture-controller.test.mjs` | 273/273 pass |
| `node --experimental-strip-types --test` adopt-fixture-manifest, lesson-servability, staging-release-verify, http-retry-policy, fixture-lease, device-family-invitation, device-invitation-issuer, mobile-collab-fixture-path, mobile-e2e-verdict, fixture-family | 184/184 pass |
| `node scripts/ci/check-journey-manifest.mjs` | exit 0 |
| `node --test scripts/ci/__tests__/check-script-tests-run.test.mjs` then `node scripts/ci/check-script-tests-run.mjs` | 19/19 pass; 221/221 script tests run on changes to main |
| `node scripts/ci/check-pin-exposure.mjs --source .` | no PIN exposure |
| `actionlint -shellcheck= .github/workflows/ci.yml` | exit 0 (shellcheck is not installed here) |
| `cd apps/mobile && node --experimental-strip-types --test src/__tests__/e2e-*.test.ts` | 139/139 pass |
| `cd services/iep-svc && npx vitest run` (no DB) | 401 pass, 227 DB-skipped |
| `cd services/iep-svc && AIVO_TEST_DATABASE_URL=<fresh migrated pg> npx vitest run` | 628/628 pass |
| `cd services/iep-svc && npx tsc --noEmit -p .` | exit 0 |
| `cd services/family-svc && DATABASE_URL=<local pg> tsx --test test/quiz-fixture-helper.test.ts` | 8/8 pass |
| `cd apps/web && npx vitest run src/server/__tests__/bff-allowlist.test.ts` | 23/23 pass |
| `cd apps/web && NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .` | exit 0 |

The 17 skips are all in `lesson-mode-rendered-helm.test.ts` and its siblings: "helm is not on PATH". CI renders them.

Later commits, same local setup:

| Head | Command | Result |
|---|---|---|
| `5f0b734f` (B4) | full learning-svc suite (`bash tests/run-tests.sh`, packages built) | 2113 tests: 2096 pass, 0 fail, 17 skipped |
| `bdf285bb` (stored first) | `lesson-reserve.integration.test.ts` | 20/20 pass |
| `bdf285bb` | the 20 reserve files plus the 5 empty-cell files | 183 tests: 166 pass, 0 fail, 17 skipped |
| `bdf285bb` | `npx tsc --noEmit -p .` in learning-svc | exit 0 |
| `30094a86` (rollover) | `node scripts/ci/check-hosted-vendor-window.mjs`; same with `--now 2026-12-14` | OK; FAIL HOSTED-WINDOW-CLOSING with the new "extend it now" message, as intended |
| `30094a86` | `node --test scripts/ci/__tests__/check-hosted-vendor-window.test.mjs`, `check-learning-svc-lesson-mode.test.mjs`; `node scripts/ci/check-learning-svc-lesson-mode.mjs` | 12/12, 13/13 pass; exit 0 |
| `30094a86` | `actionlint .github/workflows/hosted-vendor-window-reminder.yml` | exit 0 |

## PR 2 dry run

A scratch worktree on this head merged `codex/mobile-e2e-bug5-ios-gate` (`15270763`), then `antigravity/mobile-e2e-bug3-bug4-handoff-scroll` (`203940d1`) cleanly. `devin/e2e-pr2-iep-client` (`71b3f042`) then conflicts in `e2e/fixtures/required-state.yaml`, `scripts/ops/staging-fixture-controller-core.mts`, `scripts/__tests__/staging-fixture-controller.test.mjs` (the transitional `learner.alpha.iep` blocks, as Devin's merge note says) and `docs/agent-handoff/mobile-e2e-shard-fixes/handoff-devin-r2.md` (both branches add it). Not resolved yet: PR 2 is cut from main after PR 1 merges.

Lookahead and consent (agents' runs, then mine where noted):

| Command | Result |
|---|---|
| `bash tests/run-tests.sh tests/lesson-reserve.integration.test.ts` | 25/25 pass |
| the other 20 reserve and empty-cell files | 163 tests: 146 pass, 0 fail, 17 skipped (helm) |
| full learning-svc suite on the shared `aivo_test` DB | 2118 tests: 2098 pass, 3 fail, 17 skipped. The 3 failures are `completion-reconciler.test.ts` (2) and the `db-certification-gate` case that re-runs it: the reconciler scans the 500 newest completed lesson-shell sessions in 96 hours and the shared DB held 681 newer ones (I counted), so the planted row is never scanned. On a copy with those sessions aged 30 days both files pass 5/5. |
| `npx tsc --noEmit -p .` (learning-svc) | exit 0 |
| `cd apps/web && npx vitest run` (17 consent-related files) | 173/173 pass |
| `cd apps/web && npx tsc --noEmit -p .` | exit 0 |
| `cd apps/mobile && npx jest` (19 consent-related suites) | 167/167 pass |
| `cd apps/mobile && npm test` (node tests) | 1543/1543 pass |
| `cd apps/mobile && npx tsc --noEmit -p .` | exit 0 |
| i18n audits (`i18n-audit`, call sites, mobile consumption, term consistency, `i18n:check`) | 0 findings |
| mine, after moving the mobile question: `npx jest third-party-ai-consent-prompt App-shell`; `npx tsc --noEmit -p .` | 12/12 pass; exit 0 |
| mine: `node --experimental-strip-types --test scripts/__tests__/staging-fixture-controller.test.mjs` | 273/273 pass |

## Not verified

- Anything against staging or a device.
- Helm rendering: the helm binary download is refused by this container's proxy, so the rendered-Helm tests skip (17). I checked the value layering with `resolveServiceEnv` from `scripts/ci/check-learning-svc-lesson-mode.mjs`.
- The Prometheus rule against a live Prometheus. The test checks the expression's series against the exposition format.

- Maestro and Playwright for the consent changes (activation flows, the parent-home question). No device or browser run here.
- Whether existing staging fixture learners hold base-scope consents. The fixture now grants the enrollment scope for new grants only; a reused learner with a base-scope consent will show the question at the bottom of that parent's home.

## Open questions for the owner

1. Answered 2026-12-03: serve a stored lesson first (decision 10).
2. Answered 2026-12-03: extend before each expiry, never revert lessons to `authored_only` (decision 11).
3. `AIVO_TEST_BRIDGE_KILL_SWITCH` empties the bridge tenant list (`activeTestBridgeTenants` in `lesson-script-mode.ts`), so every tenant is served authored lessons while it is on. With authored fallback off, should the kill switch pause lessons instead?
4. Tenants not in the Vault `AIVO_TEST_BRIDGE_TENANTS` list get `authored_only` under `llm_test_bridge`. If every lesson is generated, either every tenant is listed (`*`, each call still gated on guardian third-party AI consent) or unlisted tenants get the typed 503 instead of an authored lesson.
5. Self-hosted models by 2026-12-15: learning-svc has no per-tenant owned-model generation path. `AIVO_TEST_BRIDGE_CUTOVER_TENANTS` makes `isTestBridgeTenant` false, so a cut-over tenant is served `authored_only`. Generated lessons on owned models need `llm_required`, which needs a sealed eval scorecard for the release image (`pnpm lesson:eval` with `SEAL=1`, `lesson:eval:verify`, the Secret and `lessonScorecard` wiring; content-certification, Phase B). That needs the owner's go-ahead.
6. The subprocessor list says Anthropic is "not used for lesson generation": `packages/subprocessor-registry/src/registry.json` (line 46), `apps/web/src/content/legal/trust.md` (line 37) and `docs/phase3/DPA-TEMPLATE.md` (line 90). Production has generated lessons through the Anthropic bridge since the 2026-11-28 window, and the new disclosure says so. The registry also says "pseudonymized lesson context, no learner names"; the disclosure does not contradict that. These are legal documents: the owner and counsel should update them. I did not edit them. `parent.privacy.aiProcessingHint` and `aiProcessingStateOn` may also need new wording.
7. The nine non-English disclosure translations were written by an agent and need native-speaker and legal review before production.
8. The mobile offline cache holds at most 3 lessons in total and, after a session, only that subject's (`MOBILE_RESERVE_TARGET_LESSONS` and `syncAfterSession` in `apps/mobile/src/lib/reserveOfflineSync.ts`). Matching the server's 5 per subject changes what `persona-s8-reserve.yaml` sees, and its fixture is set in `mobile-e2e.yml`, so it is left for a follow-up.
9. `completion-reconciler.test.ts` depends on fewer than 500 newer completed sessions in the shared test DB. A separate fix should isolate it.
