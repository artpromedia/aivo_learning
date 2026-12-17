# Antigravity: B6.7 web and mobile half, then the D7 client half

From the lead. Read `learner-switch-on/README.md` first; every rule there holds. Branch from
`claude/611-switch-on`; push to `antigravity/611-switch-on` only. No pull request, no Actions,
no staging, no store build.

## 1. B6.7 renderers and capability declarations (approved as written)

Build your half of `switch-on/proposal-regulation-supports-delivery.md`, section 2.5 and tests 4
and 5 of section 3.2, against the shared contract in the README (`RenderProfile.firstThen`,
`RenderProfile.visualTimer`, capabilities `first_then` and `visual_timer`).

- **Web:** `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` passes the served
  `renderProfile` into `LessonRegulationSupports` (`packages/learner-ui/src/RegulationSupports.tsx`).
  Check that the path holds with the new schema, and that the web lesson client advertises
  `first_then: true` and `visual_timer: true` in `clientCapabilities` on prepare and reconcile
  (`apps/web/src/lib/api/lesson-shell.ts`).
- **Mobile:** `apps/mobile/src/screens/TutorStage.tsx` and `RegulationSupportsNative`; the mobile
  prepare and reconcile client advertises both capabilities. No native, `app.json`, `eas.json`,
  Podfile or Gradle change; it must stay OTA-safe (`scripts/ci/check-ota-native-safety.mjs`).
- **Test 4 (web):** build a real `PrepareLessonResponse` through `packages/lesson-shell`
  (`adaptation.ts` and `renderProfileSchema.parse`) for a learner whose profile confirms both
  supports, feed it to `LessonShellClient`, and assert `lesson-first-then-strip` and
  `lesson-visual-timer` render; absent when the flags are omitted or false.
- **Test 5 (mobile):** the same served response through `useLessonSession` and `TutorStage`:
  both widgets visible, absent when omitted, and they pause cleanly on a break.
- **Older app:** a test that a client without the capabilities gets `support_undeliverable` from
  learning-svc and shows the adult-facing reason, not a blank lesson. Devin builds the refusal;
  you build what the learner and adult see.

Until Devin's branch lands, test against the contract; the lead merges both and runs them together.

## 2. D7 client half (only after the owner approves Devin's proposal)

The lead tells you when `switch-on/proposal-v2-eligibility.md` is approved. Then build the web and
mobile parts it assigns to clients, behind `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, with its tests.

## Report

`learner-switch-on/report-antigravity.md`: commits, every test run with counts (web and mobile),
and what you did not run.
