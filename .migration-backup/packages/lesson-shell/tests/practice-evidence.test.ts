/**
 * C03 — the remediation ledger's worked-example slice, in code.
 *
 * The explainer narrates "The answer: …" for the first keyed guided step.
 * A later pass on that SAME step is guided practice: it never counts as
 * fresh independent mastery in the summary split, and the machine records
 * the classification on the outcome so the mastery observation is emitted
 * as supported. The classification rests on the server-side fact that the
 * narrating script was served (fix-2): the client's playback ledger can only
 * upgrade the reason (served → narrated), never turn the item independent.
 */
import { describe, expect, it } from "vitest";
import type { LessonExplainerDescriptor } from "@aivo/lesson-media";
import { applyAnswer, initShellState } from "../src/machine.js";
import { classifyPracticeEvidence, isNarratedItem, mayBeNarratedItem, narratedWorkedExample, workedExampleCandidate } from "../src/practice-evidence.js";
import { planContinuation } from "../src/reteach.js";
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
  const NARRATED = { mode: "guided", reason: "worked_example_narrated" };
  const SERVED = { mode: "guided", reason: "worked_example_served" };

  it("is guided (narrated) when the ledger shows the learner completed the explainer or played past the worked example", () => {
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("completed", 60000, "2026-09-21T10:00:00Z") })).toEqual(NARRATED);
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("in_progress", 13000) })).toEqual(NARRATED);
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("skipped", 20000, "2026-09-21T10:00:00Z") })).toEqual(NARRATED);
  });

  it("is STILL guided (served) when the ledger cannot confirm delivery: no events, not started, skipped early, short progress", () => {
    // The key travelled in the prepare payload; the client's silence or an
    // early skip is not evidence the learner never heard it.
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("not_started", null) })).toEqual(SERVED);
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("skipped", 2000) })).toEqual(SERVED);
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("skipped", null) })).toEqual(SERVED);
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: playback("in_progress", 12999) })).toEqual(SERVED);
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: null })).toEqual(SERVED);
    expect(classifyPracticeEvidence({ step: guided, narrated, playback: undefined })).toEqual(SERVED);
  });

  it("follows the ITEM: the reteach branch's ~recheck and ~reteach-guided of the narrated step are guided too (fix-3)", () => {
    expect(isNarratedItem(`${guided.id}~recheck`, guided.id)).toBe(true);
    expect(isNarratedItem(`${guided.id}~reteach-guided`, guided.id)).toBe(true);
    expect(isNarratedItem(guided.id, guided.id)).toBe(true);
    expect(isNarratedItem(`${guided.id}2`, guided.id)).toBe(false); // a different authored id sharing a prefix
    expect(isNarratedItem("other~recheck", guided.id)).toBe(false);
    const recheck = { ...guided, id: `${guided.id}~recheck` };
    expect(classifyPracticeEvidence({ step: recheck, narrated, playback: playback("completed", 60000) })).toEqual(NARRATED);
    expect(classifyPracticeEvidence({ step: recheck, narrated, playback: null })).toEqual(SERVED);
    // The runtimes' gate: only a KEYED choice step is ever read against the
    // explainer; it does not depend on the (possibly branched) step list.
    expect(mayBeNarratedItem(guided)).toBe(true);
    expect(mayBeNarratedItem(recheck)).toBe(true);
    expect(mayBeNarratedItem(lesson.steps.find((s) => s.kind === "teach")!)).toBe(false);
    expect(mayBeNarratedItem({ choices: [{ t: "a" }, { t: "b" }] })).toBe(false);
  });

  it("stays guided across a real reteach branch on a narrated CHECK (the composer mirror would point at the inserted rehearsal)", () => {
    // A lesson whose narrated item is its check: two misses branch to
    // ADAPT/RETEACH, which re-asks the same keyed item as `<id>~recheck`.
    const check = lesson.steps.find((s) => s.isCheck && (s.choices ?? []).some((c) => c.correct))!;
    const narratedCheck = { stepId: check.id, fromMs: 13000 };
    let state = initShellState({ now: new Date("2026-09-21T10:00:00Z"), mode: "lesson", masteryStart: 50 });
    state = { ...state, stepIndex: lesson.steps.indexOf(check) };
    const applied = applyAnswer({
      state,
      lesson,
      step: check,
      clientEventId: "e-check-support",
      now: new Date("2026-09-21T10:03:00Z"),
      outcome: { result: "support", masteryDelta: 2, starsDelta: 0, advance: true },
      response: { choiceIndex: 1 },
      hintsUsedThisStep: 2,
      skillCode: lesson.skillCode,
      practice: classifyPracticeEvidence({ step: check, narrated: narratedCheck, playback: null }),
    });
    const plan = planContinuation({ lesson, state: applied.state, step: check, result: "support", now: new Date("2026-09-21T10:03:01Z") });
    expect(plan?.kind).toBe("reteach");
    const branched = { ...lesson, steps: [...lesson.steps.slice(0, applied.state.stepIndex), ...plan!.steps] };
    const recheck = branched.steps.find((s) => s.id === `${check.id}~recheck`)!;
    expect(recheck.choices).toEqual(check.choices);
    // The stored script still resolves against the branched lesson …
    const script = explainer([scene("welcome", 4000), scene("concept", 9000), scene("worked_example", 12000, { narratedStepId: check.id })]);
    expect(narratedWorkedExample(script, branched)).toEqual({ stepId: check.id, fromMs: 13000 });
    // … the composer mirror now points at the inserted rehearsal, which is
    // why the runtimes gate on the keyed step + stored narratedStepId instead …
    expect(workedExampleCandidate(branched)?.id).not.toBe(recheck.id);
    // … and the recheck's hint-free pass is GUIDED, with the ledger saying so.
    const practice = classifyPracticeEvidence({ step: recheck, narrated: narratedWorkedExample(script, branched), playback: null });
    expect(practice?.mode).toBe("guided");
    const settled = applyAnswer({
      state: { ...plan!.state, stepIndex: branched.steps.indexOf(recheck) },
      lesson: branched,
      step: recheck,
      clientEventId: "e-recheck",
      now: new Date("2026-09-21T10:06:00Z"),
      outcome: { result: "correct", masteryDelta: recheck.masteryDelta ?? 12, starsDelta: 1, advance: true },
      response: { choiceIndex: 0 },
      hintsUsedThisStep: 0,
      skillCode: lesson.skillCode,
      practice,
    });
    const outcome = settled.state.outcomes.find((o) => o.stepId === recheck.id)!;
    expect(outcome.practice).toBe("guided");
    const entry = settled.state.reteach!.entries.find((e) => e.recheckStepId === recheck.id)!;
    expect(entry.passed).toBe(true);
    expect(entry.practice).toBe("guided");
  });

  it("stays independent when no served script narrates this step (no explainer, or any other step)", () => {
    expect(classifyPracticeEvidence({ step: guided, narrated: null, playback: playback("completed", 60000) })).toBeNull();
    expect(classifyPracticeEvidence({ step: guided, narrated: null, playback: null })).toBeNull();
    const other = lesson.steps.find((s) => s.kind === "mcq" && s.id !== guided.id)!;
    expect(classifyPracticeEvidence({ step: other, narrated, playback: playback("completed", 60000) })).toBeNull();
    expect(classifyPracticeEvidence({ step: other, narrated, playback: null })).toBeNull();
  });
});

describe("a guided pass is recorded and summarized as supported, never solo", () => {
  function play(practice: { mode: "guided"; reason: "worked_example_narrated" | "worked_example_served" } | null) {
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
    const servedSummary = build(play({ mode: "guided", reason: "worked_example_served" }));
    const independentSummary = build(play(null));
    expect(independentSummary.independent).toEqual({ solo: 1, supported: 0 });
    expect(guidedSummary.independent).toEqual({ solo: 0, supported: 1 });
    expect(guidedSummary.scaffoldsUsed).toEqual([{ name: "worked_example", count: 1 }]);
    // The served-but-unconfirmed reason is the same scaffold on adult surfaces.
    expect(servedSummary.independent).toEqual({ solo: 0, supported: 1 });
    expect(servedSummary.scaffoldsUsed).toEqual([{ name: "worked_example", count: 1 }]);
    expect(independentSummary.scaffoldsUsed).toBeUndefined();
    expect(guidedSummary.scored).toBe(true);
  });
});
