# Handoff: Claude Code (lead), Bug 1 branch-independent part

Branch: `claude/great-ritchie-s5hfka` (this session's assigned branch; it carries `claude/loving-cori-h6zaiy`'s two docs commits and merges into the integration branch at step D2).

## 1. SHAs

- Base: `main` @ `195069a37ec1934a574f7953c2ea06310e38470e`, fast-forwarded to `origin/claude/loving-cori-h6zaiy` @ `1c370b5f` (plan and prompts only).
- Head: the commit that adds this file (see `git log`).

## 2. Files changed

| File | Why |
|---|---|
| `scripts/e2e/lesson-servability.mjs` (new) | The probe. Sends the mobile stage's fresh prepare for learner.alpha + the manifest tutor with the learner's own session, reads the served-lesson gate's verdict, abandons the session a pass creates, and reports a refusal as codes through the controller's `parsePrepareRefusal` / `describePrepareRefusal` / `prepareRefusalHint`. CLI exits 0 servable, 4 not servable, 2 misconfigured. Records the trace in a manifest (`lessonServability` list) and a JSONL file. |
| `scripts/e2e/staging-fixture-health.mjs` | New check 7d-4 in seed-preflight: runs the probe with the learner session it already minted (token passed in the child's environment). A refusal fails seed-preflight with the gate codes, scoped to `MAESTRO_LESSON_TUTOR_SLUG` like 7d-2 and 7d-3. Header now states that this one check writes. |
| `apps/mobile/scripts/e2e-exclusive-gate.mjs` | Acquire gets a third, required step only when the segment takes `learner.alpha.progress`: the probe, run after the controller preflight holds the domains, skipped when it did not. The gate exits with the probe's own code (4 or 2). `--only parent.primary` is unchanged (see section 4). |
| `scripts/e2e/__tests__/lesson-servability.test.mjs` (new) | 10 tests: drift guard against the shared hook's sources, pass + abandon, decided refusal, retryable refusal, 202 reconcile, ambiguous POST, unexpected answers, manifest/JSONL recording, CLI exit codes and `::error` line, gate step composition. |
| `.github/workflows/mobile-e2e.yml` | Health step gets `LESSON_SERVABILITY_MANIFEST`; manifest upload moved after the health step; new test added to the dispatch self-test list. Hunks quoted below. |
| `.github/workflows/ci.yml` | New test added to "Fixture controller + Mobile E2E verdict self-tests" (the unregistered-test guard requires it). |
| `scripts/ci/__tests__/mobile-e2e-verdict.test.mjs` | Harness suite count 18 → 19 and the new suite added to its required list (the parity test pins the count). |

No edits to `scripts/ops/staging-fixture-controller.mts` or `-core.mts`.

## 3. Commands run and results

- `node --test scripts/e2e/__tests__/lesson-servability.test.mjs`: 10 pass, 0 fail (also with `--experimental-strip-types`).
- `node --test apps/mobile/src/__tests__/e2e-exclusive-gate.test.ts`: 6 pass, 0 fail (unchanged file; still green).
- ci.yml's fixture-controller list (http-retry-policy, staging-fixture-controller, fixture-lease, device-family-invitation, device-invitation-issuer, mobile-collab-fixture-path, adopt-fixture-manifest, lesson-servability, staging-release-verify, mobile-e2e-verdict): 423 pass, 0 fail.
- Every script test that reads `mobile-e2e.yml` or the health script (10 files) plus the new test: 571 pass, 0 fail. Before the count update, `mobile-e2e-verdict.test.mjs` failed `19 !== 18` and the ci.yml/mobile-e2e.yml list parity check; both fixed as described above.
- `node scripts/ci/check-script-tests-run.mjs`: 221 of 221 script tests run on changes to main.
- `node scripts/ci/check-pin-exposure.mjs --source .`: no PIN exposure pattern.
- Local smoke of `staging-fixture-health.mjs` against a fake staging on 127.0.0.1: pass path records `lessonServability: [seed-preflight, passed]` in the manifest; refuse path prints `::error title=Lesson not servable (seed-preflight)::... failedGates: redteam-review; ... reasons: transfer_novelty; digest: ...` and fails the check. (Two unrelated checks failed only because the fake server does not implement `users/me` and the Clerk exchange route.)
- Gate main loop with stub controller and probe: preflight 0 / probe 0 → exit 0; probe 4 → exit 4; probe 2 → exit 2; preflight 1 → probe skipped, exit 1; language-only segment → probe never runs.

## 4. Not verified, and decisions

- Nothing ran against staging. The probe's request shape is pinned to the app's sources by the drift test, but whether the server treats it identically to the device (for example any header the RN transport adds) is only proven by the next Mobile E2E run.
- `cd apps/mobile && npx tsc --noEmit && npx jest`: not run. No `node_modules` in this container and no TypeScript under `apps/mobile/src` was touched; the gate test is a node:test file and was run with node.
- actionlint is not installed here; the workflow was checked with `yaml.safe_load` and the workflow-reading tests only.
- `--only parent.primary` in the gate stays as it is. Selecting `learner.alpha` there makes the controller evaluate roster writes (namespace repair, readiness evidence) that need the `parent.roster` lease the gate does not hold; I could not test that interplay against staging. The probe proves the two facts the lesson segment needs directly: the learner signs in under this parent (pin-login takes parentId + learnerId) and the lesson clears the gate.
- Each probe leaves one ABANDONED `lesson_sessions` row for the learner, which the parent Sessions list shows. The seed probe pushes the re-armed completed session from rank 1 to rank 2. `session-review.yaml` scrolls and pages to the exact session id, and the shard preflight's verify depth is 10, so this is within tolerance.
- Probe duration counts against the gate: usually seconds; worst case about 8.5 minutes (3 attempts × (45 s POST + 120 s reconcile) + 13 s of retry waits). The runner's gate backstop is `wait + 600 s`.
- Coverage gap: lanes whose MAIN phase holds `learner.alpha.progress` (Android shard 2, iOS shard 2 in run 47167137880) are covered only by the seed-time probe. Split fixture families run the health script through `scripts/ci/seed-fixture-families.mjs`, which does not pass `LESSON_SERVABILITY_MANIFEST`, so their trace is in the log only.

## 5. Hunks in shared files

`.github/workflows/mobile-e2e.yml`:

```diff
@@ -396,6 +396,7 @@ jobs:
             scripts/e2e/__tests__/adopt-fixture-manifest.test.mjs \
+            scripts/e2e/__tests__/lesson-servability.test.mjs \
             scripts/e2e/__tests__/staging-release-verify.test.mjs \
```

```diff
@@ seed-preflight: "Upload journey-fixture manifest" removed from before the health step @@
-      - name: Upload journey-fixture manifest
-        ... (unchanged body)
@@ health step env @@
           MAESTRO_CLERK_OTP: "424242"
+          # The lesson servability probe (7d-4) appends its gate codes here, so
+          # the manifest artifact every lane adopts shows the verdict.
+          LESSON_SERVABILITY_MANIFEST: ${{ runner.temp }}/journey-fixture-manifest.json
         run: node scripts/e2e/staging-fixture-health.mjs
+
+      # ... Uploaded after the health step so it carries the lesson servability trace.
+      - name: Upload journey-fixture manifest
+        ... (same name, condition, paths and retention as before)
```

`apps/mobile/scripts/e2e-exclusive-gate.mjs` (shared with Codex): new exports `SERVABILITY_PROBE`, `LESSON_PROGRESS_DOMAIN`, `EXIT_LESSON_NOT_SERVABLE`; `gateCommands("acquire")` builds `steps` and pushes the probe step when `exclusiveSet.has("learner.alpha.progress")`; the main loop honours `step.script`, `onlyIfAcquired` and `exitWithStepStatus`. The cleanup/preflight steps and their args are unchanged.

## 6. Requests and open questions

- Codex: `run-maestro-flows.mjs` reports every failed acquire as "another lane still reads or writes the segment's fixture domain". Please map gate exit 4 to "the lesson this segment starts is not servable (gate codes in the log)" and exit 2 to "gate misconfigured", and include the probe's worst case in the gate-wait/backstop arithmetic you are already changing.
- Integration (lead): consider running the probe in the lane preflight of shards whose main phase holds `learner.alpha.progress`, and passing `LESSON_SERVABILITY_MANIFEST` in `seed-fixture-families.mjs`.
- Step 1 diagnosis is open. Staging logs and run artifacts are not reachable from this session (no kubeconfig; the artifact blob host is blocked by the network policy). Job logs are reachable and show:
  - seed-preflight 17:54Z: `session.completed_alpha` was re-armed, so the controller's prepare for learner.alpha + nova (parent session, no `clientCapabilities`, `startFresh: true`) passed the gate and the session was completed.
  - Android shard 2: the app's prepare was refused at 18:42Z and 18:59Z (`lesson-root-error-recoverable`, "This lesson isn't ready yet").
  - Differences between the passing and refused prepares: caller role (parent vs learner session), `clientCapabilities` (none vs the RN set, which feeds support readiness and the render profile the gate sees), and the learner's sequence position after the 17:54Z completion. Any of the three plan branches can still explain this; the branch is not chosen.
- Owner decision pending: should lesson flows run on generated EduCore lessons (bridge tenant or `llm_required`) instead of authored templates?
