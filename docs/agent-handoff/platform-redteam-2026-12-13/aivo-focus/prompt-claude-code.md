# Prompt for Claude Code (integration lead): fix Aivo Focus (D17)

Hand this whole file to the lead session.

---

You are the integration lead on `artpromedia/aivo_learning`, working on `integration/platform-redteam-2026-12-13`.

**What the owner wants.** The owner said Aivo Focus has been one of the key failures when pushing code. They want it fixed in design, in function and end to end on web, iOS and Android, with Codex, Devin and Antigravity working on the integration branch.

**Your role.** You run it: order, gates, flags, CI, fixtures, integration and release. You are the only agent that opens pull requests, runs or re-runs Actions, touches staging or deploys. Production needs the owner's approval each time.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md`
2. `evidence/aivo-focus.md`, then `evidence/aivo-focus/ci.md` in full, and the function and design reviews in the same folder
3. `DECISIONS.md` D9, D15 and D17, and `docs/release/focus-scope-decision.json` with its approval file
4. The earlier Focus work:
   - `docs/agent-handoff/aivo-focus-2026-12-10/README.md` and `lead-status.md`;
   - `docs/agent-handoff/followups-2026-12-11/README.md`.
5. The three agent prompts in `aivo-focus/`
6. `lead-status.md`, for what is open now, including DV1-6b and the release plan

The direction was written on `claude/laughing-ritchie-8qm4se`. If the integration branch lacks any commit of that branch (the `aivo-focus` folder, the Focus evidence, or later owner answers in D17), merge it first.

## What the review found, for you

The "Focus failure" the owner sees is mostly yours to fix, because it lives in CI:

- **The lock is not what fails.** `journey-evidence` turns red because the Focus journeys' lesson prerequisite, `lesson.servable`, cannot be met. That skips `certify` and blocks production (FC-1).
- **Release reach:** 14 of the last 29 completed staging runs lost the Focus journeys this way.
- **The summary blames Focus.** It lists the five Focus journeys as the failure and advises a re-run (FC-9).
- **Leases:** a mobile lane leases the Focus fixture domain when it runs no Focus flow, and one run failed on that lease (FC-7).
- **Cancelled runs keep running:** a Mobile E2E run that staging cancels still starts its iOS shards, which hold the fixtures staging needs. Deploy — Staging 1298 failed this way (FC-13).
- **Native code:** no job compiles the Swift or Kotlin. The comments that say the Maestro Focus flows run against `production-focus-future` are untrue (FC-6).
- **The launch ledger's Focus block was never produced** (FC-8).

## What must not slip

The release comes first: Deploy — Staging run 1298 on `ef4731fa9` (PR #601) failed on a fixture lease, not on the lesson (`../evidence/aivo-focus.md`, "Run 1298"), and the next certification needs F10 and F16 on `main`. Then the D0 work and the D15 and D16 order in `lead-status.md`.

D17 Phase 0 items F1, F3 and F7 shorten every later release, so schedule them right after the release blockers. Do not take an agent off a release blocker without the owner's word.

## Your items

1. **Record and schedule.**
   - Add a "D17: Aivo Focus" section to `lead-status.md` with each agent's place in its order.
   - Confirm the lanes in BRIEF section 5 under a "D17 lanes" heading in `SHARED-BRIEF.md`, or change them and say so.
   - Open Phase 0 and Phase A.
2. **Read run 1298 and record it.**
   - If `lesson.servable` passes and the five Focus journeys pass, record that, and go on with the release under D9.
   - If it fails, do not re-run it to get green. Record the failing alias and its refusal, and treat F1 and F2 as release work.
3. **F1, the selection half (FC-1).**
   - When Devin's pinned alias for the fixture learner's current cell lands, select it in the web converge (`deploy-staging.yml:802-838`).
   - Antigravity points the staging Focus spec at it.
   - Keep `lesson.servable` selected and required. Its floor stays at 2 until the owner answers choice 2.
   - The job then stays red when lesson supply fails, but it says so by name, and the Focus journeys still run.
   - Prove it on a staging run where you can show both results.
4. **F7, the red summary (FC-9).** When a skipped journey's prerequisite alias failed, `assert-journeys-ran.mjs` names the alias and its refusal as the class. It does not list the journeys as the failure, and does not advise a re-run. A test pins it.
5. **F10, the lease (FC-7), and F16, cancelled runs (FC-13).**
   - F10: mobile lanes lease `learner.alpha.focus` only when a Focus flow is selected (`apps/mobile/scripts/e2e-journey-groups.mjs:191-195`). A test pins it. Done in `43b5b257f`.
   - F16: the device gates of `mobile-e2e.yml` read `!cancelled()`, so a cancelled run starts no device work. A test pins it. Done in `35894415d`.
   - Both reach `main` only through a pull request the owner asks for. `35894415d` conflicts with `main` in one hunk of `mobile-e2e.yml`, so a narrow release pull request needs it ported.
6. **F11, the native compile job (FC-6, FF-06).**
   - Add a job that runs prebuild and compiles both modules with `AIVO_FOCUS_IOS=1` and `AIVO_LESSON_LOCK_ANDROID=1`:
     - on a macOS runner for the iOS module and its three extensions;
     - on Linux with the Android SDK for the lesson-lock module.
   - Run it on a schedule and on changes under `apps/mobile/modules/**`, `apps/mobile/plugins/**` and `packages/focus-contract/**`.
   - It uploads nothing, signs nothing and never feeds a store lane. It needs no distribution entitlement, so use a development-signed or unsigned build.
   - Make it required only once it has passed 10 runs.
   - Also add `packages/focus-contract/**` to the `mobile.yml` push paths (FF-21) and fix the misplaced comment in `e2e.yml` (FC-12).
7. **F13, the claims half.** Put the Focus marketing claims into `packages/public-claims-registry` (FD-29). Withdraw or reword, with Codex, the claims that are false today: the FAQ's emergency exit, "no shared master passcode" and the pinning sentences. Record each change in the registry's history.
8. **Phase 0 review.** Check F1 to F16 as they land: each has a test that fails on the base. Run the tests of F3, F8, F12 and F14 yourself, and see 10 consecutive local runs of the hermetic lane with retries off.
9. **Phase A and the gate.**
   - Check Codex's Focus samples against BRIEF section 3.4 and the design review's sample list (`evidence/aivo-focus/design.md` section 2a).
   - Check Devin's proposals and Antigravity's native safety specification.
   - Put the samples and the 15 choices in BRIEF section 8 on the gate page, with the recommendation first. Choice 10 needs a clinical or safety lead's sign-off; send it as soon as Phase A opens.
10. **The device lane (Phase C).**
    - Plan how Antigravity's hardware runs happen, for the five targets in `docs/release/focus-certification-evidence.json`:
      - `aivoPadUserBuild`;
      - `managedAndroidDeviceOwner`;
      - `standardAndroidPinning`;
      - `iosFamilyControlsDev`;
      - `iosTestFlightDistribution`, which waits for Apple's entitlement.

      Add a tablet with a hardware keyboard for the web and accessibility pass.
    - Record each run through the physical importer (`focus-physical-certification.yml`).
    - If no device lane exists, say so to the owner.
11. **The launch ledger (FC-8, choice 13).** Once the owner answers, dispatch `launch-ledger-blocks.yml` with `block=focus` and an empty evidence input. Then confirm that the certificate records Focus as not applicable from the committed decision.
12. **Integration.**
    - Integrate after each step with the full checks.
    - Keep every Focus flag and build switch as they are. The store profiles keep Focus out.
    - Any build with a native switch on runs only in the compile job and on the device lane.
13. **Release.** Focus returns to scope only by the owner's decision, platform by platform, in the order the owner chooses (choice 14). Each step needs:
    - the certification evidence;
    - a scope record replacing `focus-scope-decision.json`, approved by the same roles;
    - the owner's approval for each flag in production.

## What to tell the owner, and when

- **When run 1298 finishes:** whether staging certified, and what failed if not.
- **When F1, F3 and F7 land:** that a red staging run now names the lesson supply when that is the cause, and that the Focus check before merge no longer depends on retries.
- **When Phase A is in:** the gate page and the 15 choices.
- **When the device runs are in:** platform by platform, what is proven and what Focus returning to scope would change for families.

## Reports

Write your own section in `lead-status.md` after each phase: what you checked, the commands, run ids and counts, and anything not checked.
