/**
 * Regression test for Mobile E2E run 49981263730 (`learner-lesson-complete`
 * stuck on step 2/8 in `lesson-root-feedback` on both Android and iOS).
 *
 * When `LearnerStageHost` is active (`stagePresentation.eligible === true`) and
 * the current step is a generated Studio task (`step.studioTask` or
 * `step.activity`), `TutorStage` renders `<StepActivity>` instead of
 * `<LearnerStageWorkspace>`. Submitting via `studio-send` advances the lesson
 * shell (`session.awaitingNext = true`, `lesson-root-feedback`) without going
 * through `stagePresentation.submit()`, so `LearnerStageHost`'s `stage-submit`
 * stays disabled ("Check my answer"). `TutorStage` (and web `LessonShellClient`)
 * MUST render both the shell feedback banner and the `lesson-next` action button
 * whenever a step owns its own activity (`subjectResponseKind`, `studioTask`, or
 * `activity`).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { stepUsesShellFeedbackAndNext } from "../lib/lessonShellSemantics.ts";

test("stepUsesShellFeedbackAndNext returns true for studioTask and activity steps even when stagePresentation is eligible", () => {
  assert.equal(stepUsesShellFeedbackAndNext(true, { studioTask: { action: "mark" } }), true);
  assert.equal(stepUsesShellFeedbackAndNext(true, { activity: { id: "math.clock" } }), true);
  assert.equal(stepUsesShellFeedbackAndNext(true, { subjectResponseKind: "short_text" }), true);
  assert.equal(stepUsesShellFeedbackAndNext(false, {}), true);
  // Plain stage-owned step without studioTask / activity / subjectResponseKind uses LearnerStageHost's own stage-submit.
  assert.equal(stepUsesShellFeedbackAndNext(true, {}), false);
});

test("TutorStage and LessonShellClient use the same studioTask/activity gate for feedback and lesson-next", () => {
  const mobileSrc = readFileSync(new URL("../screens/TutorStage.tsx", import.meta.url), "utf8");
  assert.match(mobileSrc, /stepUsesShellFeedbackAndNext/);
  assert.doesNotMatch(
    mobileSrc,
    /session\.awaitingNext\s*&&\s*\(!session\.stagePresentation\?\.eligible\s*\|\|\s*!!session\.step\?\.subjectResponseKind\)\s*&&\s*session\.step\?\.kind\s*!==\s*"welcome"/,
    "TutorStage must not omit studioTask/activity from the lesson-next gate",
  );

  const webSrc = readFileSync(
    new URL("../../../web/src/components/learner/lesson-shell/LessonShellClient.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(
    webSrc,
    /view\.awaitingNext\s*&&\s*\(!view\.stagePresentation\?\.eligible\s*\|\|\s*!!step\.subjectResponseKind\)\s*&&\s*step\.kind\s*!==\s*"welcome"/,
    "LessonShellClient must not omit studioTask/activity from the lesson-next gate",
  );
});
