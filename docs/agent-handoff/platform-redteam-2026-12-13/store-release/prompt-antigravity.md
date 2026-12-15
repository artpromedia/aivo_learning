# Prompt for Antigravity: fix the failing Android flows and capture the store screens (D19)

Hand this whole file to Antigravity.

---

You are Antigravity on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. Push only to that branch. Never open a pull request or start a workflow; the lead does both.

**What the owner wants.** Mobile E2E failed Android shards 1 and 5 in the exact-release run after staging (run 49390751469). The owner wants:

- the run green on both platforms;
- the app released to the stores;
- new store images in the one-product design.

**Your part.** You own:

- the flow fixes;
- the slow text helper;
- the store-capture flows;
- the accessibility checks on the images.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`
2. `store-release/BRIEF.md`, above all sections 4 and 6
3. `evidence/mobile-e2e-49390751469.md`
4. `apps/mobile/.maestro/flows/teacher-curriculum-web-handoff.yaml`, `flows/language-family-parent.yaml`, `helpers/replace-multiline-text.yaml`, `apps/mobile/.maestro/config.yaml`
5. `DECISIONS.md` D1, D10, D11, D15 and D19

If the `store-release` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

## M1: `teacher-curriculum-web-handoff` (now)

- **The defect.** After Chrome's first-run screen, the flow presses Back once and waits 15 s for `source-view`. In run 49390751469 the Custom Tab stayed open on the "This site can't be reached" page for `web.aivo-handoff.test`. The digest at that step shows the tab's "Close tab" and "Minimize tab" controls.
- **The fix.** Tap the tab's "Close tab" control in place of `pressKey: Back`, then wait for `source-view`.
  - **Fallback.** If the control is not found, use a bounded loop: press Back, check for `source-view`, at most three times.
  - **Keep everything else:** every assertion, the first-run handling and the screenshot.
  - **Comment.** Write a comment that cites run 49390751469.
- **Proof.** 5 local runs in a row on an API 36 `google_apis` x86_64 emulator, 2 cores if you can:
  - with Chrome's first-run screen fresh (`adb shell pm clear com.android.chrome`);
  - with it already dismissed.

  Record each run's time.

## M2: `language-family-parent` on Android (after the lead reads the artifacts)

The lead will write the failing step, the screen and the logcat into the evidence file. Do not change this flow before then.

- **If the screen shows a layout or scroll fault,** such as the tab bar covering `family-language-action` or the scroll stopping short: fix the flow, or the screen if the screen is wrong. Prove it with 5 local runs.
- **If it shows the family language domain in an unexpected state,** Devin owns the fix. Write the test that fails on that state.

## M6: first-attempt failures in shard 5

From the same artifacts, find why `login-teacher` (201 s) and `clerk-email-wrong-code` (172 s) failed their first attempts and passed their retries. Write the cause into the evidence file. Fix it if it is in a flow or helper. If it is the device or network, show that from the evidence.

## M7: the slow text helper

- **The cost.** On this emulator each `eraseText: 128` in `helpers/replace-multiline-text.yaml` took 34 to 38 s, and Android runs three before typing, plus three more on a retype. `teacher-curriculum-dirty-publish-blocked` was killed at its 600 s cap once in run 49390751469.
- **The goal.** Find a faster way to empty the field on Android. Keep:
  - the typed-value check and retype;
  - the comment history explaining why one erase was not enough (run 45266597854).
- **Options to measure:**
  - erase only the known fixture text length plus a margin;
  - place the cursor at the end of the field before erasing;
  - another Maestro command that clears faster.

  Do not add test-only behaviour to the product.
- **Proof.** Measure each helper call before and after. The three shard 1 flows should each finish under 450 s locally.

## I2: store-capture flows (after Gate S1)

1. **Location.** Write the suite in `apps/mobile/.maestro/store-capture/`, tagged so no required lane picks it up. Add it to the flow contract test's exclusions with a reason.
2. **What it does.** Each flow signs in with Devin's store fixture accounts, opens one screen in the order of Codex's approved samples, waits for it to settle and takes a screenshot. The current order:
   - a lesson with the Cloud Coach;
   - family progress;
   - accessibility and calm;
   - IEP goals and the care team;
   - homework help.
3. **Device setup.**
   - **iOS status bar:** `xcrun simctl status_bar <device> override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4`.
   - **Android status bar:** system UI demo mode, with the same clock and full battery.
   - **Motion and theme:** reduced motion on, the D1 default theme, light mode.
   - **Profiles:** iPhone and iPad at the sizes Codex confirms in I4; one Android phone, one 7-inch and one 10-inch tablet.
4. **Arabic.** One run in Arabic for the mirrored panel.
5. **Hand-off.** The lead adds the workflow that runs it. Give the lead the device list and the command.

## I5: accessibility checks on the final images

For every panel Codex exports, check:

- caption contrast against its background, at least 4.5:1;
- captions legible at the smallest thumbnail each store shows, viewed at that size;
- the Arabic panel mirrored, with captions right-aligned and the screen order reading right to left.

Report each panel's result in a table.

## Report

Write `report-antigravity-store-release.md` (sections as in SHARED-BRIEF) with each item:

- its commit;
- the local run times;
- the evidence for each cause.

Push, and tell the owner the SHA.

## Not yours

- **Lead:** artifacts, workflow changes, shard balance, pull requests and runs.
- **Devin:** fixture state, the store fixture data and the claims check.
- **Codex:** the frames, captions and export.

## You are done when

- `teacher-curriculum-web-handoff` and `language-family-parent` pass 5 local runs each, then pass in the lead's exact-release run.
- The three shard 1 flows finish inside their caps with room to spare.
- The store-capture suite produces every screen in the approved order on every device profile.
- Every exported panel passes I5.
