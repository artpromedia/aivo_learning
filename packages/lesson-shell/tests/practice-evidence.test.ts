/**
 * C03 — the remediation ledger's worked-example slice, in code.
 *
 * The explainer narrates "The answer: …" for the first keyed guided step.
 * A later pass on that SAME step is guided practice: it never counts as
 * fresh independent mastery in the summary split, and the machine records
 * the classification on the outcome so the mastery observation is emitted
 * as supported. A skipped / never-started explainer leaves it independent.
 */
import { describe, expect, it } from "vitest";
import type { LessonExplainerDescriptor } from "@aivo/lesson-media";
import { applyAnswer, initShellState } from "../src/machine.js";
import { classifyPracticeEvidence, narratedWorkedExample } from "../src/practice-evidence.js";
import { buildSessionSummary } from "../src/summary.js";
import { standardRenderProfile } from "../src/adaptation.js";
import { TUTOR_SHELLS } from "../src/registry.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";

const lesson = NOVA_TEMPLATES[0].lesson;
const guided = lesson.steps.find((s) => s.kind === "guided" && (s.choices ?? []).some((c) => c.correct))!;
const guidedIndex = lesson.steps.indexOf(guided);

function scene(kind: string, durationMs: number, extra: Record<string, unknown> = {}) {
  return {
    id: `sc-${kind}`,
    kind,
    label: kind,
    durationMs,
    cues: [{ atMs: 0, durationMs: 1500, text: kind }],
    onScreenText: [],
    motionLevel: "standard",
    accessibilityDescription: kind,
    lessonFactRefs: ["title"],
    ...extra,
  } as unknown as NonNullable<LessonExplainerDescriptor["script"]>["scenes"][number];
}

function explainer(scenes: ReturnType<typeof scene>[]): Pick<LessonExplainerDescriptor, "script"> {
  return { script: { scenes } as unknown as NonNullable<LessonExplainerDescriptor["script"]> };
}

const playback = (state: string, progressMs: number | null, completedAt: string | null = null) =>
  ({ state, progressMs, completedAt }) as LessonExplainerDescriptor["playback"];

describe("narratedWorkedExample", () => {
  it("reads the narrated step id and its timeline offset from the script", () => {
    const script = explainer([scene("welcome", 4000), scene("concept", 9000), scene("worked_example", 12000, { narratedStepId: guided.id, lessonFactRefs: [`steps[${guidedIndex}]`] })]);
    expect(narratedWorkedExample(script, lesson)).toEqual({ stepId: guided.id, fromMs: 13000 });
  });

  it("falls back to the steps[i] audit ref for scripts stored before narratedStepId existed", () => {
    const script = explainer([scene("welcome", 4000), scene("worked_example", 12000, { lessonFactRefs: [`steps[${guidedIndex}]`] })]);
    expect(narratedWorkedExample(script, lesson)).toEqual({ stepId: guided.id, fromMs: 4000 });
  });

  it("returns null for a code-trace worked example (no key narrated), an unknown step, or no script", () => {
    const order = lesson.steps.findIndex((s) => s.kind === "teach");
    expect(narratedWorkedExample(explainer([scene("worked_example", 8000, { lessonFactRefs: [`steps[${order}]`] })]), lesson)).toBeNull();
    expect(narratedWorkedExample(explainer([scene("worked_example", 8000, { narratedStepId: "nope" })]), lesson)).toBeNull();
    expect(narratedWorkedExample(null, lesson)).toBeNull();
    expect(narratedWorkedExample({ script: undefined }, lesson)).toBeNull();
  });
});

describe("classifyPracticeEvidence", () => {
  const narrated = { stepId: guided.id, fromMs: 13000 };

  it("is guided when the learner completed the explainer or played past the worked example", () => {
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("completed", 60000, "2026-09-21T10:00:00Z") })).toEqual({ mode: "guided", reason: "worked_example_narrated" });
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("in_progress", 13000) })).toEqual({ mode: "guided", reason: "worked_example_narrated" });
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("skipped", 20000, "2026-09-21T10:00:00Z") })).toEqual({ mode: "guided", reason: "worked_example_narrated" });
  });

  it("stays independent when the narration was never reached, skipped early, or for any other step", () => {
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("not_started", null) })).toBeNull();
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("skipped", 2000) })).toBeNull();
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("in_progress", 12999) })).toBeNull();
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: null })).toBeNull();
    expect(classifyPracticeEvidence({ step: guided, narrated: null, playback: playback("completed", 60000) })).toBeNull();
    const other = lesson.steps.find((s) => s.kind === "mcq" && s.id !== guided.id)!;
    expect(classifyPracticeEvidence({ step: other, narrated, playback: playback("completed", 60000) })).toBeNull();
  });
});

describe("a guided pass is recorded and summarized as supported, never solo", () => {
  function play(practice: { mode: "guided"; reason: "worked_example_narrated" } | null) {
    let state = initShellState({ now: new Date("2026-09-21T10:00:00Z"), mode: "lesson", masteryStart: 50 });
    state = { ...state, stepIndex: guidedIndex };
    const applied = applyAnswer({
      state,
      lesson,
      step: guided,
      clientEventId: "e-guided",
      now: new Date("2026-09-21T10:01:00Z"),
      outcome: { result: "correct", masteryDelta: 8, starsDelta: 1, advance: true },
      response: { choiceIndex: 0 },
      hintsUsedThisStep: 0,
      skillCode: lesson.skillCode,
      practice,
    });
    return applied.state;
  }

  it("applyAnswer stamps the outcome; the score itself is untouched", () => {
    const guidedState = play({ mode: "guided", reason: "worked_example_narrated" });
    const independentState = play(null);
    const g = guidedState.outcomes[0];
    const i = independentState.outcomes[0];
    expect(g.practice).toBe("guided");
    expect(g.practiceReason).toBe("worked_example_narrated");
    expect(i.practice).toBeUndefined();
    expect(i.practiceReason).toBeUndefined();
    expect(g.masteryDelta).toBe(i.masteryDelta);
    expect(g.result).toBe("correct");
    expect(guidedState.stars).toBe(independentState.stars);
  });

  it("buildSessionSummary counts the guided pass under supported and lists the worked example as a scaffold", () => {
    const build = (state: ReturnType<typeof play>) =>
      buildSessionSummary({
        learnerId: "l1",
        learnerName: "Maya",
        shell: TUTOR_SHELLS.nova,
        lesson,
        state,
        renderProfile: standardRenderProfile(),
        now: new Date("2026-09-21T10:05:00Z"),
        completed: false,
      });
    const guidedSummary = build(play({ mode: "guided", reason: "worked_example_narrated" }));
    const independentSummary = build(play(null));
    expect(independentSummary.independent).toEqual({ solo: 1, supported: 0 });
    expect(guidedSummary.independent).toEqual({ solo: 0, supported: 1 });
    expect(guidedSummary.scaffoldsUsed).toEqual([{ name: "worked_example", count: 1 }]);
    expect(independentSummary.scaffoldsUsed).toBeUndefined();
    expect(guidedSummary.scored).toBe(true);
  });
});
