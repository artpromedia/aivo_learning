import { describe, expect, it } from "vitest";
import { applyReplacementSteps } from "../useLessonSession";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import type { Step } from "@aivo/lesson-shell";

/**
 * Client/server splice parity for adaptive continuation.
 *
 * Both runtimes persist `[0..answeredIndex] + replacementSteps` (learning-svc
 * routes/lesson-shell.ts and the web answer route splice identically). The
 * client MUST produce the same array — the historical `.slice(1)` dropped the
 * first replacement step, desyncing the client cursor from the durable
 * session so every subsequent answer 409'd step_out_of_order. This test pins
 * the corrected semantics against a real authored template.
 */
describe("applyReplacementSteps", () => {
  const lesson = NOVA_TEMPLATES[0].lesson;

  it("keeps steps [0..stepIndex] and appends the FULL replacement remainder (server parity)", () => {
    const stepIndex = 2; // the just-answered step
    const replacement: Step[] = [
      { ...lesson.steps[4], id: "reteach-1" },
      { ...lesson.steps[5], id: "recheck-1" },
    ];
    const next = applyReplacementSteps(lesson, stepIndex, replacement);

    // Server-side equivalent: postAdvanceIndex = stepIndex + 1.
    const serverSteps = [...lesson.steps.slice(0, stepIndex + 1), ...replacement];
    expect(next.steps.map((s) => s.id)).toEqual(serverSteps.map((s) => s.id));

    // The first replacement step sits exactly at the post-advance cursor, so
    // the client's nextStepIndex (stepIndex + 1) points at replacement[0].
    expect(next.steps[stepIndex + 1].id).toBe("reteach-1");
  });

  it("does not mutate the source lesson", () => {
    const before = lesson.steps.map((s) => s.id);
    applyReplacementSteps(lesson, 1, [{ ...lesson.steps[3], id: "x" }]);
    expect(lesson.steps.map((s) => s.id)).toEqual(before);
  });
});
