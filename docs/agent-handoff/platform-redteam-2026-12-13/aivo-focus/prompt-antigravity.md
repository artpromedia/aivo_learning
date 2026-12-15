# Prompt for Antigravity: native locks, mobile, behaviour and tests for Aivo Focus (D17)

Hand this whole file to Antigravity.

---

You are Antigravity on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`.

**What the owner wants.** The owner said Aivo Focus, the lesson lock, has been one of the key failures when pushing code. They want it fixed in design, in function and end to end on web, iOS and Android.

**Your part.** Codex designs the screens and Devin owns the services and the contract. You own:

- the native locks (iOS Screen Time shields, Android lock task and pinning);
- the mobile Focus code;
- how the web lock behaves;
- the tests that prove Focus works before merge, on staging and on hardware.

Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `aivo-focus/BRIEF.md` in the same folder
3. `evidence/aivo-focus.md`, then:
   - `evidence/aivo-focus/function.md` in full;
   - in `ci.md`: FC-3, FC-5, FC-6 and FC-10;
   - in `design.md`: FD-03, FD-04, FD-08, FD-09, FD-11, FD-13, FD-14, FD-16, FD-20 and FD-24 to FD-27.
4. `DECISIONS.md` D11 to D13, D15 and D17, and your 2026-12-10 Focus report `docs/agent-handoff/aivo-focus-2026-12-10/report-antigravity.md`
5. The code:
   - **Native modules:** `apps/mobile/modules/aivo-focus/**` (Swift and the three extensions), `apps/mobile/modules/lesson-lock/**` (Kotlin), and their config plugins `apps/mobile/plugins/withAivoFocus.js` and `withLessonLock.js`;
   - **Mobile Focus:** `apps/mobile/src/focus/**` (`focusSessionMachine.ts`, `focusGuard.ts`, `FocusDeviceAgentProvider.tsx`, `useProtectedSession.ts`), `apps/mobile/src/lessonLock/**`, `apps/mobile/src/components/FocusSessionChrome.tsx`, `apps/mobile/src/screens/ParentFocus.tsx`, `FocusDeviceSetup.tsx`, and the relaunch cover in `apps/mobile/App.tsx`;
   - **Web:** `apps/web/src/lib/focus/useBrowserFocusSession.ts`, `apps/web/src/components/learner/focus/GuardInterceptCard.tsx`, `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx`;
   - **Tests:** `e2e/tests/ui/focus-strict-lock.ui.spec.ts`, `e2e/tests/staging/focus-browser-strict-lock.spec.ts`, `apps/mobile/.maestro/flows/parent-focus-center.yaml`, `learner-lesson-lock.yaml`, `apps/mobile/.maestro/screen-certification/focus-device-setup.yaml`, `apps/mobile/scripts/e2e-plan.mjs`.

If the `aivo-focus` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Anything `lead-status.md` lists as blocking a pull request comes first, then your open D0 items and your D15 and D16 Phase 0. F3 below lowers the chance that any pull request is blocked, so do it first in D17.

## Why this lane matters here

- **The required check is flaky.** The Focus lane required before merge passes only on retry in one run of three, because journey 1 starts its 60-second wait before the page loads (FC-3).
- **Learners on a device:**
  - Switch and gaze learners cannot press the leave card's buttons on web or mobile (FD-03).
  - On a device, a native lock has no emergency release the learner can reach, and no on-device adult unlock (FF-05).
  - "Ask an adult" sends nothing (FF-07, FD-24), and "Save and exit" ends the lock with no adult (FF-08).
- **The Pad lock.** It says "Lesson Lock on" when the native call returned unavailable, and Maestro asserts that pill (FD-04).
- **Never compiled.** The Swift and Kotlin have never been compiled by CI. Both Maestro Focus flows run in no lane (FF-06, FC-6).

## Phase 0: stop the harm (no gate needed)

Each item needs a test that fails on the base.

- **F3 (FC-3).** In `focus-strict-lock.ui.spec.ts`:
  - journey 1 starts its Focus-start wait when the lesson shell is visible, using the spec's own bounded helper (`:84-100`), not before `goto` (`:160-162`);
  - add the prepare route to the warm-up (`:220-252`);
  - make the same fix in journey 6 (`:497`).

  Raise no timeout and add no retry. Show 10 consecutive local runs with `--retries=0` passing.
- **F1, the spec half (FC-1).** `focus-browser-strict-lock.spec.ts` reads the pinned alias Devin adds, not `lesson.servable`. Keep the prefix "lesson prerequisite, not the Focus lock:" for prerequisite failures. Count a retry in what the setup needs, or make a retry reuse the first session (FC-10).
- **F8 (FC-5).** An eighth hermetic journey closes the learner tab and asserts that the parent row turns "Left the lesson" and that one notice is queued.
- **F12 (FD-03).**
  - Register every action on `GuardInterceptCard` as a learner access target, and render it inside the learner access root, so low stimulation, reduced motion and the reading font apply (FD-13).
  - Give the mobile blocked card the scan bar and scan targets.
  - Add a switch-only Playwright test and a Maestro test that press each action.
- **F14 (FD-04).** `lessonLockController` keeps the mode `engage()` returned. The pill and modal say "could not lock" when it is unavailable, and show pinning as pinning. Change the Maestro assertion in `learner-lesson-lock.yaml` in the same commit.
- **F15, mobile (FD-14).** Releasing a device session in `ParentFocus.tsx` asks for confirmation, naming the learner and the device.
- **F11, your half (FC-6).** Correct the two comments that say the Maestro Focus flows run against `production-focus-future` (`e2e-plan.mjs:51-54`, `parent-focus-center.yaml:21-22`). Help the lead get the compile job green, for example with missing Gradle or Xcode settings. Remove the committed Gradle caches in `apps/mobile/modules/lesson-lock/android/.gradle/`.

## Phase A: specification and plan (no product code)

1. **Native safety specification.** Write `aivo-focus/native-safety.md`. For iOS (shields, Single App Mode on supervised devices) and Android (lock task with device owner, pinning), state:
   - how the learner reaches help in one tap with the lock on;
   - the emergency release (pending choice 10) and where it lives in the in-session chrome;
   - how an adult unlocks on the device with no network, using the recovery code and an adult's own sign-in;
   - how an emergency call is reached on each OS, and how you will prove it;
   - what happens on reboot (decide on a `BOOT_COMPLETED` receiver), app kill, a lost pairing and the deadline;
   - what the parent is told the lock blocks and does not block.
2. **Interaction specification.** Write `aivo-focus/interaction-spec.md` for every learner and adult Focus flow. Cover:
   - keyboard, touch, switch and gaze scanning, and what a screen reader announces;
   - right to left, reduced motion and low stimulation;
   - focus return.

   Use the D15 specification where the parts are the same.
3. **Parity map.** Write `aivo-focus/parity.md`: every step in `function.md` section 1, by platform, with what is needed. It must include:
   - the mobile policy editor and browser sessions (FF-10, FD-16);
   - the device ask-to-leave (FF-07);
   - strict on devices (choice 6).
4. **Test plan.** Write `aivo-focus/test-plan.md` with:
   - the hermetic journeys to add (tab close, deadline expiry, supports reachable while locked, no adult on file, not yet);
   - the browser matrix: Firefox and WebKit in a non-required lane first (`docs/release/focus-browser-matrix.json`);
   - the Maestro flows, and which lane builds a profile they can run on;
   - native module unit tests;
   - the hardware runs for each target in `docs/release/focus-certification-evidence.json`, each with its steps and pass criteria.
5. **Review of Codex's samples.** Add interaction gaps you find in the samples to the specification.

Commit, write the Phase A section of `report-antigravity-aivo-focus.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA.

## Phase B: build (after the gate)

Native safety comes first, before any other native work.

1. **Native safety.**
   - The emergency release and the offline adult unlock in the in-session chrome, wired to `emergencyRelease` and the adult release.
   - The recovery code and retry screens, which `FocusDeviceAgentProvider.tsx:893-914` defines and nothing shows.
   - The reboot behaviour you specified.
   - Tests in the module's JavaScript tests and on the compile job.
2. **The device ask-to-leave** on the contract Devin lands, with the card sending it and showing waiting, not yet and no adult.
3. **Strict on devices,** as the owner decides (choice 6), or the plain copy that says devices are ordinary.
4. **Mobile parity** for the parent Focus Center:
   - policy, browser sessions, history, privacy and the request inbox;
   - every active session, not only the first;
   - 64 px and 18 px on learner surfaces;
   - no countdown on the learner chip (FD-08);
   - reduced motion on modals (FD-26);
   - the empty tier in the chip label (FD-27).
5. **Web behaviour** for the new learner states and the inbox, after Codex lands the structure. Send `browserContextId` on reconcile (FF-18).
6. **Tests** from your plan, in the required lane where they are hermetic. The browser matrix runs in its own lane.

Every item needs a test that fails on the base and passes with your commits. Run the checks under "Verification" in `handoff-antigravity.md`, add the Phase B section to your report with exact pass and fail counts, push and stop.

## Phase C: hardware

On the device lane the lead provides, run each target in `docs/release/focus-certification-evidence.json` (the TestFlight target waits for Apple's entitlement). For each target, show that:

- an adult unlocks offline;
- the learner's emergency release works;
- an emergency call reaches the test number the lead gives you;
- asking to leave reaches the parent;
- the deadline ends the lock with no network;
- VoiceOver or TalkBack and a switch can operate every learner control.

Record each run for the lead's physical importer. If there is no device lane, say so and list exactly what was not checked. Do not run anything against staging yourself (SHARED-BRIEF rule 3).

## Not yours in this work

- **Codex:** the visual layer and catalogue copy.
- **Devin:** services, routes, the contract package, alert delivery and fixture aliases.
- **Lead:** workflows, the compile job itself, fixture selection, leases, flags and build profiles.

## You are done when

- The required Focus lane passes without retries.
- Every promise strict makes has a browser test.
- A switch user can operate every learner Focus control.
- On iOS and Android hardware, a learner under a lock can always reach help and an adult can always unlock, with or without a network, and the runs prove it.
