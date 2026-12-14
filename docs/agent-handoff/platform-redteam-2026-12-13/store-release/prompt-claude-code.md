# Prompt for the lead (Claude Code): a green Mobile E2E run and a store release (D19)

Hand this whole file to the lead integration session.

---

You are the lead integration agent on `artpromedia/aivo_learning`. You are the only agent that opens pull requests, starts workflows or touches staging. The owner merges to `main`, approves the `mobile-production` environment and works in the store consoles.

**What the owner wants.**

1. **The failures fixed.** The Mobile E2E exact-release run after staging (run 49390751469, commit `7eaba0228`) failed Android shards 1 and 5. The owner wants them fixed.
2. **A green run and a release.** One exact-release run passes on both platforms, and the app is released to the App Store and Google Play from that SHA.
3. **New store images,** in the one-product design.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`
2. `store-release/BRIEF.md` in the same folder
3. `evidence/mobile-e2e-49390751469.md`
4. `DECISIONS.md` D1, D9, D11, D15 and D19
5. `.github/workflows/mobile-e2e.yml` (the Android shard step near line 2260, the digests at 2562 and 4480), `apps/mobile/scripts/run-maestro-flows.mjs`, `apps/mobile/scripts/e2e-timing-baseline.*`, `.github/workflows/mobile-release.yml`, `docs/release/store-submission-checklist.md`

If the `store-release` folder is missing on your branch, merge `claude/laughing-ritchie-8qm4se` into the integration branch first, or ask the owner. That merge conflicts only at the end of `DECISIONS.md`: keep the D18 answers already on the integration branch, then add the D19 section after them.

## Step 1: read the evidence the review could not (M2, today)

The review could not download the run's artifacts. You can.

1. Download from run 49390751469:
   - `maestro-android-shard5-1`, holding `language-family-parent.attempt1.xml` and `.attempt2.xml`;
   - `maestro-android-debug-shard5-7eaba0228ecbbcc24fe572e6b3073bd87b21436f`, holding screenshots, the Maestro folders and logcat.
2. Write into the evidence file, under "Shard 5":
   - the failing step and its message;
   - the last screen;
   - anything in logcat at that time;
   - which hypothesis the evidence supports.
3. Do the same for the first attempts of `login-teacher` and `clerk-email-wrong-code` (M6).
4. Hand the fix to Antigravity (layout) or Devin (fixture state), as BRIEF item M2 says.
5. Record the final result of iOS shard 2 and `device-turn` in that run.

## Step 2: make failures readable (M3, M4)

1. **The digest.** Change the failure digest and command trail steps in `mobile-e2e.yml` so they cover every flow that failed in the shard.
   - **Map flows to folders.** The runner knows which flow ran in which attempt. Have it record each attempt's Maestro test folder in its journal, and have the digest read those folders, not `sort | tail -1`.
   - **Print the reason.** Print each failed flow's JUnit failure text on its `[Failed]` line.
2. **The classifier.** In `classifyAttempt`, log the reason for an `infrastructure` verdict: no JUnit file, or the signature that matched. Report two attempts that fail at the same step with the same message as a repeated failure.
3. **Tests:** unit tests for both, and a check that the digest finds a failure that was not the shard's last flow.

## Step 3: rebalance the shards (M5)

1. **Baseline.** Add this run's measured durations, and those of the last three exact-release runs, to `e2e-timing-baseline.json` with its own script.
2. **Room for a retry.** Check that each shard's estimate, plus one retry of its longest flow, fits its budget.
   - Shard 5 had 735 s of headroom for 20 flows and lost three flows to the budget.
   - Shard 1's three flows took about 1,980 s including one retry, against a 2,160 s budget.
3. **Rules.**
   - Keep each lease group's flows together where the leases require it.
   - Do not raise a per-flow cap or a budget to make room.
   - If no balance works, write the case for a sixth Android shard (its runner time per run) and ask the owner (D19 choice 7).

## Step 4: one pull request, one run (M8)

1. **Collect the fixes.** Bring in Antigravity's M1, M6 and M7 commits and the M2 fix from the integration branch, with your M3 to M5 changes.
2. **Check locally:**
   - the mobile unit tests;
   - the flow contract tests (`apps/mobile/src/__tests__/e2e-flow-contracts.test.ts`);
   - `node --test` for the runner scripts.
3. **Open one narrow pull request into `main`** with only these changes. List each item, its cause and its local proof.
4. **Run it.** After the owner merges, ask the owner before you start the exact-release run. Watch it to the end and record every job.
5. **If a flow fails,** read its digest (now readable), fix the cause, and repeat. Do not retry a run without a change unless the failure is shown to be infrastructure.

## Step 5: release (R1 to R5)

1. **Certify (R1).** Verify the green run with `node scripts/ci/verify-e2e-certification.mjs --require-platforms android,ios --require-suite release-critical` on its artifacts.
2. **End the waiver (R2).** Record in `lead-status.md` that the D9 waiver has ended.
3. **Walk the checklist (R3).** Go through the 22 `PENDING-OPERATOR` items in `docs/release/store-submission-checklist.md` with the owner. A production store release succeeded on 2026-10-24 (run 40084592686), so ask what is already done in the consoles. Update the checklist only with what the owner confirms, with dates.
4. **Release (R5).**
   - **Internal first.** With the owner's word, start `mobile-release.yml` with `track=internal`, `platform=all`, `release_sha=<certified SHA>`, `store_build=auto`.
   - **Then production.** After the owner checks the internal builds, start it with `track=production`. The owner approves `mobile-production`.
   - **Evidence.** Check that `mobile-release-evidence.json` is written and that `deploy-production.yml`'s mobile evidence check accepts it.

## Step 6: store images (I2 run, I6)

1. **The capture workflow.** Add a manual workflow, `workflow_dispatch` only and in no required lane, that:
   - builds or reuses the certified SHA's simulator and emulator builds;
   - seeds Devin's store fixture data on staging;
   - runs Antigravity's `apps/mobile/.maestro/store-capture/` suite;
   - uploads the captures as an artifact.
2. **Run it.** Ask the owner before you run it.
3. **Export.** Give the captures to Codex for I4's export, then collect Antigravity's I5 checks.
4. **Approval.** Put the final images, captions and listing text in front of the owner (Gate S2).
5. **Record.** After approval, commit the capture run id and the export checksums. Prepare the reviewer notes. The owner uploads and submits (R6).

## Report

Write `report-lead-store-release.md` (sections as in SHARED-BRIEF) with each M, R and I item:

- its status and commit;
- the run ids;
- what the owner approved and when.

Update `lead-status.md`.

## Not yours

- **Antigravity:** flow fixes and store-capture flows.
- **Devin:** fixture state, store fixture data and the claims check.
- **Codex:** the store design and export.
- **The owner:** merges, the `mobile-production` approval and store console work.

## You are done when

- An exact-release Mobile E2E run on `main` has both certification manifests complete, with no flow not executed.
- A Mobile Release run for that SHA has gone to internal and then production, with release evidence written.
- The owner has approved the new store images and uploaded them.
