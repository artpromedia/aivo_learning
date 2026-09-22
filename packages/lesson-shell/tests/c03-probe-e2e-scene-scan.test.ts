/**
 * C03 verifier probe — the e2e black-box key scanner must NOT exempt scene
 * subtrees.
 *
 * `e2e/utils/steps.ts#wireStepKeyLeaks` is what the deployed API journeys
 * (e2e/tests/learner-math-tutor.e2e.spec.ts) run over every wire step on
 * prepare and on resume. C03's contract is "extend deep payload tests to
 * scene subtrees rather than exempting them": a scanner that skips
 * `scene.answer` is exactly the passing scan the audit rejected. This probe
 * feeds the scanner a STORED (keyed) scene step for every keyed scene in
 * the pack and expects it to report the leak, and feeds it the projected
 * step and expects silence.
 *
 * e2e/ is dependency-free plain TypeScript, so importing the module here is
 * the honest check (the answer-key suite already reads the same file's
 * source to keep the answer-kind list in sync).
 */
import { describe, expect, it } from "vitest";
import { sceneKeyPaths } from "@aivo/content-pack/scene-client";
import { ALL_TUTORS_SCENES, BAND_SCENES, SEED_SCENES } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import { wireStepKeyLeaks, type LessonStep } from "../../../e2e/utils/steps.ts";
import { projectStepForClient } from "../src/answer-key.js";
import { sceneToStep } from "../src/scene-steps.js";

const ALL_SCENES: SceneSpec[] = [...SEED_SCENES, ...ALL_TUTORS_SCENES, ...BAND_SCENES];

describe("C03 probe: e2e wireStepKeyLeaks scans scene subtrees", () => {
  it("reports the scene key on every keyed stored scene step, and nothing on its projection", () => {
    let keyed = 0;
    for (const scene of ALL_SCENES) {
      const stored = sceneToStep(scene);
      const expectedPaths = sceneKeyPaths({ scene: stored.scene });
      if (expectedPaths.length === 0) continue; // placement / echo / goal / none / range carry no server-held field
      keyed += 1;
      const leaks = wireStepKeyLeaks(stored as unknown as LessonStep);
      expect(leaks.length, `${scene.sceneId}: the e2e scanner must see ${expectedPaths.join(", ")}`).toBeGreaterThan(0);
      expect(wireStepKeyLeaks(projectStepForClient(stored) as unknown as LessonStep), `${scene.sceneId}: projected`).toEqual([]);
    }
    expect(keyed).toBeGreaterThan(5);
  });
});
