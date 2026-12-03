# Codex handoff for Mobile E2E Bug 5

- Branch `codex/mobile-e2e-bug5-ios-gate`
- Base SHA `195069a37ec1934a574f7953c2ea06310e38470e` from `origin/main`
- Implementation head SHA `9d7aeaab7e3268ff5d0a53499ab0e2dda3f3355d`. This handoff is committed on top of that revision.

## Behavior

The scheduled full iOS suite keeps all 38 flows and uses five shards by default. The planner takes `IOS_MAX_CONCURRENT_RUNNERS` and passes its capacity to the workflow's `max-parallel`. The iOS build precedes the shard and device matrices, and the two turn jobs use Ubuntu. The small iPhone and iPad reserve two runners when split fixture families let them overlap. With five runners, the remaining three shards would exceed the fixture lease limit. The shared device turn delays both device matrices until the iOS shards finish in that case. With seven runners and split families, the five shards and two device lanes can overlap. The scheduled Android shard matrix matches the base byte for byte.

The iOS writer shard has 30 minutes of additional runner budget. The gate can extend its planned wait for live readers in the same run attempt and reserves the planned exclusive segment before setting that deadline. It checks the family-scoped reader slots when a refusal represents multiple readers. A reader from another run attempt, or a refusal without a verified same-attempt reader, keeps the planned wait. The largest iOS shard job cap is 244 minutes. The device turn starts after the Android turn when iOS runs on the shared family, leaving up to 304 minutes of planned iOS build and shard time inside its 345-minute wait. The worst-case manifest adoption is 580 minutes including queue allowance, within the 600-minute run lease.

The iOS shards give back their account-language reader lease after Maestro with the existing owner-scoped controller cleanup. Learner leases stay held through ledger verification, then the existing cleanup releases remaining leases and retries the reader release if needed.

## Files changed

- `.github/workflows/mobile-e2e.yml` supplies the planner capacity and fixture family mode, caps the iOS matrix, implements the device turn, passes the segment reserve, and releases the language reader slot after Maestro.
- `apps/mobile/scripts/e2e-plan.mjs` packs the iOS matrix within runner and lease limits and sizes the exclusive-segment reserve and shard job cap.
- `apps/mobile/scripts/run-maestro-flows.mjs` sets the gate deadline from the remaining runner budget and preserves the segment's planned time.
- `apps/mobile/scripts/e2e-exclusive-gate.mjs` retries verified same-attempt reader refusals within that deadline.
- `apps/mobile/src/__tests__/e2e-plan.test.ts` covers runner capacity, full flow coverage, timing, and workflow cleanup.
- `apps/mobile/src/__tests__/e2e-exclusive-gate.test.ts` covers late and expired readers, foreign and mixed holds, and the deadline.
- `apps/mobile/src/__tests__/run-maestro-flows.test.ts` verifies deadline propagation and gate refusal when the segment reserve has consumed the remaining budget.
- `docs/agent-handoff/mobile-e2e-shard-fixes/handoff-codex.md` records the integration details and verification.

## Verification

From `apps/mobile`, `npm ci` succeeded. From the repo root, `npx --yes pnpm@10.26.1 --filter @aivo/web... install --frozen-lockfile` installed the shared web dependencies. The first mobile typecheck reported unresolved shared dependencies. After the workspace install, `cd apps/mobile && npx tsc --noEmit` passed.

The Jest component configuration found zero matching suites with `cd apps/mobile && npx jest --runInBand src/__tests__/e2e-plan.test.ts src/__tests__/e2e-exclusive-gate.test.ts src/__tests__/run-maestro-flows.test.ts` and exited 1. These files use the native Node runner, as the CI harness does.

From `apps/mobile`, 161 tests passed with zero failures.

```sh
npx --yes --package=node@22.22.1 node --experimental-strip-types --test src/__tests__/e2e-plan.test.ts src/__tests__/e2e-exclusive-gate.test.ts src/__tests__/run-maestro-flows.test.ts src/__tests__/e2e-journey-groups.test.ts src/__tests__/e2e-timing-baseline.test.ts src/__tests__/e2e-flow-contracts.test.ts
```

From the repo root, 397 tests passed with zero failures.

```sh
npx --yes --package=node@22.22.1 node --experimental-strip-types --test scripts/ci/__tests__/mobile-e2e-verdict.test.mjs scripts/ci/__tests__/fixture-family.test.mjs scripts/ci/__tests__/e2e-certification.test.mjs scripts/__tests__/fixture-lease.test.mjs scripts/__tests__/staging-fixture-controller.test.mjs scripts/e2e/__tests__/verify-lesson-completion-ledger.test.mjs
```

`/workspace/scratch/actionlint/actionlint .github/workflows/mobile-e2e.yml` passed with actionlint 1.7.12. `node --check` passed for each of the three edited JavaScript scripts. `git diff --check` passed. Running `node scripts/e2e-plan.mjs --event schedule` from `apps/mobile` with both planner revisions produced identical `android_shards` lines.

## Integration and pending verification

The lead's integrated run owns staging verification. Confirm that all three language flows run and pass, and compare the iOS shard start times or gate logs when a same-attempt reader is late. No live device run was started during this assignment.

Exact-release dispatches pinned to older planner revisions fall back to a five-job scheduling limit and their existing gate behavior. The full fix takes effect when the pinned release contains the updated scripts.

The existing iOS recovery command timeout is 720 seconds, while the timing planner uses 180 seconds for recovery estimates. The gate deadline uses the planner's reserve. The lead can reconcile those values with the fixture lease policy when reviewing recovery timing.

Keep the workflow's separately owned IEP and web-origin environment edits during integration. In `e2e-exclusive-gate.mjs`, this change adds refusal detection, timed retries and an acquire CLI branch. The `gateCommands` aliases and lesson preflight remain available for the lead's Bug 1 work. The fixture controller already supports the shared-only cleanup, so this branch has no controller edits.

## Workflow hunks

```diff
diff --git a/.github/workflows/mobile-e2e.yml b/.github/workflows/mobile-e2e.yml
index bb3adf5c..d00c0633 100644
--- a/.github/workflows/mobile-e2e.yml
+++ b/.github/workflows/mobile-e2e.yml
@@ -233,0 +234,2 @@ jobs:
+    env:
+      FIXTURE_FAMILY_MODE: ${{ inputs.fixture_families != '' && inputs.fixture_families != 'default' && inputs.fixture_families || vars.MOBILE_E2E_FIXTURE_FAMILIES || 'shared' }}
@@ -249,0 +252,2 @@ jobs:
+      ios_max_parallel: ${{ steps.plan.outputs.ios_max_parallel }}
+      ios_devices_wait_for_shards: ${{ steps.plan.outputs.ios_devices_wait_for_shards }}
@@ -418,0 +423 @@ jobs:
+          IOS_MAX_CONCURRENT_RUNNERS: ${{ vars.IOS_MAX_CONCURRENT_RUNNERS }}
@@ -437,2 +441,0 @@ jobs:
-          IN_FAMILIES: ${{ inputs.fixture_families }}
-          VAR_FAMILIES: ${{ vars.MOBILE_E2E_FIXTURE_FAMILIES }}
@@ -444,2 +447 @@ jobs:
-          mode="${IN_FAMILIES:-default}"
-          if [ "$mode" = "default" ] || [ -z "$mode" ]; then mode="${VAR_FAMILIES:-shared}"; fi
+          mode="$FIXTURE_FAMILY_MODE"
@@ -3509 +3511 @@ jobs:
-    needs: [plan, seed-preflight]
+    needs: [plan, seed-preflight, ios-turn]
@@ -3515,3 +3517,3 @@ jobs:
-    # Both shard phases, back to back, on the shared family. The script gives
-    # up after 345 minutes, inside this cap and inside GitHub's 6-hour job
-    # limit.
+    # On the shared family ios-turn already waits out the Android phase if
+    # iOS runs. That leaves this job's 345-minute wait for the iOS phase, or
+    # for Android alone when ios-turn is skipped.
@@ -3535,2 +3537,4 @@ jobs:
-          LANE_FAMILIES: ${{ needs.plan.outputs.android_device_family }} ${{ needs.plan.outputs.ios_device_family }}
-          WAIT_FOR: android ios
+          # A split-family plan can still require a separate turn for the
+          # macOS devices when sharing runners would over-pack the shards.
+          LANE_FAMILIES: ${{ needs.plan.outputs.ios_devices_wait_for_shards == 'true' && 'shared' || format('{0} {1}', needs.plan.outputs.android_device_family, needs.plan.outputs.ios_device_family) }}
+          WAIT_FOR: ${{ needs.plan.outputs.ios_devices_wait_for_shards == 'true' && 'ios' || 'android ios' }}
@@ -3586,6 +3590,3 @@ jobs:
-    # preflight lease wait + the shard's computed budget + one admitted
-    # infrastructure retry + measured teardown (worst 1340 s: simulator
-    # diagnostics + debug/simlog uploads on a red shard). The fixed 80-minute
-    # cap over a fixed 3300 s budget is what left 6+3 mandatory flows
-    # unexecuted on every scheduled run (35815707186) — the plan now sizes
-    # both from e2e-timing-baseline.json.
+    # preflight lease wait + the shard's computed budget (including any
+    # allowance for late readers at the gate) + one admitted infrastructure
+    # retry + measured teardown (simulator diagnostics and evidence uploads).
@@ -3594,0 +3596,2 @@ jobs:
+      # Older exact-release planners do not emit a concurrency cap.
+      max-parallel: ${{ fromJSON(needs.plan.outputs.ios_max_parallel || '5') }}
@@ -4044,0 +4048 @@ jobs:
+          SHARD_EXCLUSIVE_SEGMENT_BUDGET_SECONDS: ${{ matrix.shard.exclusiveSegmentBudgetSeconds }}
@@ -4088,0 +4093,4 @@ jobs:
+          GATE_BUDGET=()
+          if [ "${SHARD_EXCLUSIVE_SEGMENT_BUDGET_SECONDS:-0}" -gt 0 ]; then
+            GATE_BUDGET+=(--exclusive-segment-budget-seconds "$SHARD_EXCLUSIVE_SEGMENT_BUDGET_SECONDS")
+          fi
@@ -4101,0 +4110 @@ jobs:
+            ${GATE_BUDGET[@]+"${GATE_BUDGET[@]}"} \
@@ -4106,0 +4116,21 @@ jobs:
+      # The lesson ledger below still needs the learner leases. Give the
+      # locale writer its turn as soon as Maestro has finished reading locale.
+      - name: Release the shard's account-language reader lease
+        if: always() && contains(format(',{0},', matrix.shard.sharedLeaseResources), ',parent.language-preferences,')
+        working-directory: ${{ github.workspace }}
+        env:
+          FIXTURE_AUTH_TOKEN: ${{ secrets.FIXTURE_AUTH_TOKEN }}
+          FIXTURE_BASE: ${{ vars.EXPO_PUBLIC_STAGING_API_URL || 'https://staging.aivolearning.com' }}
+          E2E_STAGING_PARENT_EMAIL: ${{ env.FAMILY_PARENT_EMAIL || secrets.MAESTRO_IOS_PARENT_EMAIL || secrets.MAESTRO_PARENT_EMAIL || secrets.E2E_STAGING_PARENT_EMAIL }}
+          E2E_STAGING_PARENT_PASSWORD: ${{ env.FAMILY_PARENT_PASSWORD || secrets.MAESTRO_IOS_PARENT_PASSWORD || secrets.MAESTRO_PARENT_PASSWORD || secrets.E2E_STAGING_PARENT_PASSWORD }}
+          SHARD_ID: ${{ matrix.shard.id }}
+        run: |
+          [ -n "${FIXTURE_AUTH_TOKEN:-}" ] || exit 0
+          node --experimental-strip-types scripts/ops/staging-fixture-controller.mts cleanup \
+            --base "$FIXTURE_BASE" \
+            --namespace "mobile-${{ github.run_id }}-${{ github.run_attempt }}-ios-s${SHARD_ID}" \
+            --platform ios --lane "ios-shard${SHARD_ID}" \
+            --lease-shared-resources parent.language-preferences --only parent.primary \
+            --audit-log "$RUNNER_TEMP/preflight-audit.jsonl" || \
+            echo "::notice title=Reader lease release will retry::the account-language reader slot could not be released."
+
@@ -4108 +4138 @@ jobs:
-      # flows (see the android-e2e job) — before the lease release.
+      # flows (see the android-e2e job) — while the learner leases are held.
```
