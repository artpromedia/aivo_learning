/**
 * C03 verifier probe (round 2) — the narrated key follows the ITEM, not the
 * step id.
 *
 * Two authored Echo templates (`echo.the-s-sound.v1`, `echo.stage-handoff.v1`)
 * have no keyed guided step, so `composeExplainerScript` narrates the first
 * keyed mcq — which is the lesson's CHECK ("The answer: Sock."). C03 tags the
 * check's later pass `guided` by step id. But a check that resolves
 * `support` branches into the reteach sequence, whose `~recheck` step is a
 * verbatim copy of the failed check (same prompt, same choices, same key)
 * under a fresh id. Both runtimes classify with
 * `workedExampleCandidate(lesson)?.id === step.id` first and
 * `narrated.stepId === step.id` second; after the branch the candidate is
 * the inserted `~reteach-guided` step and the narrated id is the original
 * check, so the recheck's hint-free pass is recorded as INDEPENDENT solo
 * mastery with full weight — the very item whose answer the explainer read
 * out before the lesson.
 *
 * Pure pipeline: the real composer, the real reteach branch, the real
 * classifier. The assertion is remedy-agnostic: however the runtime decides
 * (match the recheck id, match the keyed choice set, or narrate a
 * non-graded item), a recheck of the narrated item must not be independent.
 */
import { describe, expect, it } from "vitest";
import { composeExplainerScript, deriveExplainerProfile } from "@aivo/lesson-media";
import { standardRenderProfile } from "../src/adaptation.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import { classifyPracticeEvidence, mayBeNarratedItem, narratedWorkedExample, workedExampleCandidate } from "../src/practice-evidence.js";
import { planContinuation } from "../src/reteach.js";
import { TUTOR_SHELLS } from "../src/registry.js";
import { getTemplateById } from "../src/templates/index.js";
import type { Lesson, Step } from "../src/types.js";

const COMPLETED = { state: "completed", progressMs: 120_000, completedAt: "2026-09-21T10:02:00Z" } as const;

function servedScript(lesson: Lesson, templateId: string) {
  const profile = deriveExplainerProfile({
    renderProfile: standardRenderProfile(),
    pacing: "moderate",
    locale: "en",
    tutorSlug: "echo",
  });
  return composeExplainerScript({
    lesson,
    profile,
    tutor: { slug: "echo", name: TUTOR_SHELLS.echo.name, emoji: TUTOR_SHELLS.echo.emoji },
    lessonTemplateId: templateId,
    lessonVersion: 1,
    lessonContentHash: "sha256:probe",
  });
}

/**
 * What BOTH runtimes do before `applyAnswer` (learning-svc `practiceEvidenceFor`,
 * web-local answer route). Fix-3: the gate is "a KEYED choice step"
 * (`mayBeNarratedItem`), not the composer mirror `workedExampleCandidate`
 * — after the branch that mirror points at the inserted `~reteach-guided`
 * rehearsal, which is exactly how the recheck slipped through before.
 */
function runtimeClassification(lesson: Lesson, step: Step, script: ReturnType<typeof servedScript>) {
  if (!mayBeNarratedItem(step)) return null;
  return classifyPracticeEvidence({ step, narrated: narratedWorkedExample({ script }, lesson), playback: COMPLETED });
}

describe.each(["echo.the-s-sound.v1", "echo.stage-handoff.v1"])("C03 probe: %s narrates its CHECK; the recheck of that item must stay guided", (templateId) => {
  const template = getTemplateById(templateId)!;
  const lesson = template.lesson;
  const script = servedScript(lesson, templateId);
  const worked = script.scenes.find((s) => s.kind === "worked_example")!;
  const check = lesson.steps.find((s) => s.id === worked.narratedStepId)!;

  it("the served script narrates the check step's key", () => {
    expect(check.isCheck, `${worked.narratedStepId} is the lesson's check`).toBe(true);
    const key = check.choices!.find((c) => c.correct)!.t;
    expect(worked.cues.some((c) => c.text === `The answer: ${key}.`)).toBe(true);
    // Sanity: the check's own pass is classified guided (the fix-2 path).
    expect(runtimeClassification(lesson, check, script)?.mode).toBe("guided");
  });

  it("after the check fails into the reteach branch, the ~recheck (same prompt, same keyed choices) is classified guided, never independent", () => {
    const checkIndex = lesson.steps.indexOf(check);
    let state = initShellState({ now: new Date("2026-09-21T10:00:00Z"), mode: "lesson", masteryStart: 50 });
    state = { ...state, stepIndex: checkIndex };
    // Two misses → solve-together on the narrated check.
    const applied = applyAnswer({
      state,
      lesson,
      step: check,
      clientEventId: "probe-check-support",
      now: new Date("2026-09-21T10:03:00Z"),
      outcome: { result: "support", masteryDelta: 2, starsDelta: 0, advance: true, revealHint: null, revealAnotherWay: null, feedback: "" } as never,
      response: { choiceIndex: 1 },
      hintsUsedThisStep: 2,
      skillCode: lesson.skillCode,
      practice: runtimeClassification(lesson, check, script),
    });
    const plan = planContinuation({ lesson, state: applied.state, step: check, result: "support", now: new Date("2026-09-21T10:03:01Z") });
    expect(plan?.kind).toBe("reteach");
    const nextLesson: Lesson = { ...lesson, steps: [...lesson.steps.slice(0, applied.state.stepIndex), ...plan!.steps] };
    const recheck = nextLesson.steps.find((s) => s.id === `${check.id}~recheck`)!;
    expect(recheck, "the branch re-asks the narrated check under a fresh id").toBeTruthy();
    expect(recheck.choices).toEqual(check.choices);
    expect(recheck.isCheck).toBe(true);
    expect(recheck.masteryDelta).toBe(check.masteryDelta);

    // The same keyed item, whose answer the explainer read out, answered
    // hint-free and correct: this must not be fresh independent mastery.
    const practice = runtimeClassification(nextLesson, recheck, script);
    expect(
      practice?.mode,
      `${templateId}: the recheck of the narrated check (${recheck.id}) is recorded as independent (candidate=${workedExampleCandidate(nextLesson)?.id}, narrated=${narratedWorkedExample({ script }, nextLesson)?.stepId})`,
    ).toBe("guided");
  });
});
