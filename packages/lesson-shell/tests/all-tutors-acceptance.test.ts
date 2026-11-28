/**
 * Design acceptance spot checks (Adaptive Lesson Shell handoff README §10)
 * pinned to the all-tutors six-stage templates: these encode the design
 * contract, so a regression here is a design break, not a style choice.
 */
import { shortestCodePlan } from "@aivo/content-pack/scene-answer";
import { describe, expect, it } from "vitest";
import { ALL_TUTORS_TEMPLATES } from "../src/templates/all-tutors.js";
import { HOMEWORK_TEMPLATE } from "../src/templates/index.js";
import { LESSON_STAGES, lessonSchema } from "../src/types.js";
import type { Step } from "../src/types.js";
import { getTutorShell } from "../src/registry.js";
import { scoreAnswer } from "../src/score.js";
import { applyAnswer, initShellState } from "../src/machine.js";

const T0 = new Date("2026-08-09T16:00:00Z");

function template(slug: string) {
  const found = ALL_TUTORS_TEMPLATES.find((t) => t.tutorSlug === slug);
  if (!found) throw new Error(`no all-tutors template for ${slug}`);
  return found;
}

function correctAnswer(step: Step) {
  if (step.scene) {
    const a = step.scene.answer;
    if (a.kind === "choice") return { sceneResponse: { value: a.correct } };
    if (a.kind === "count") return { sceneResponse: { value: a.target } };
    if (a.kind === "echo") return { sceneResponse: { echoed: [...a.pattern] } };
    if (a.kind === "goal") return { sceneResponse: { plan: shortestCodePlan(step.scene) } };
    if (a.kind === "placement") {
      // All seeds used here resolve zone i for source i or bins by category.
      const zones = step.scene.zones ?? [];
      const load = zones.map(() => 0);
      return {
        sceneResponse: {
          placements: (step.scene.sources ?? []).map((s) => {
            if (s.category === "x") return -1;
            const zi = zones.findIndex(
              (z, i) => (z.accepts === "*" || z.accepts === s.category) && load[i] < (z.capacity ?? 1),
            );
            if (zi >= 0) load[zi] += 1;
            return zi;
          }),
        },
      };
    }
    return { sceneResponse: {} };
  }
  if (step.kind === "order" && step.answer?.length) return { order: [...step.answer] };
  if (step.choices?.length) {
    const idx = step.choices.findIndex((c) => c.correct);
    return { choiceIndex: idx >= 0 ? idx : 0 };
  }
  return { acknowledged: true };
}

function runClean(slug: string) {
  const tpl = template(slug);
  const shell = getTutorShell(slug)!;
  let state = initShellState({ now: T0, mode: "lesson", masteryStart: 40 });
  for (const step of tpl.lesson.steps) {
    const answer = correctAnswer(step);
    const outcome = scoreAnswer({ step, shell, answer, priorAttempts: 0, hintsUsed: 0 });
    const applied = applyAnswer({
      state, lesson: tpl.lesson, step,
      clientEventId: `acc-${step.id}`, now: T0,
      outcome: {
        result: outcome.result,
        masteryDelta: outcome.masteryDelta,
        starsDelta: outcome.starsDelta,
        advance: outcome.advance,
      },
      response: answer, hintsUsedThisStep: 0, skillCode: tpl.skillCode,
    });
    expect(outcome.advance, `${slug}/${step.id} must advance on a clean answer`).toBe(true);
    state = applied.state;
  }
  return { tpl, state };
}

describe("all-tutors acceptance (design README §10)", () => {
  it("every tutor's template walks all six stages in roadmap order", () => {
    for (const tpl of ALL_TUTORS_TEMPLATES) {
      const stages = tpl.lesson.steps.map((s) => s.stage);
      // Six stages present, in the canonical order.
      expect([...new Set(stages)]).toEqual([...LESSON_STAGES]);
      expect(lessonSchema.safeParse(tpl.lesson).success).toBe(true);
    }
  });

  it("Nova clean run: completes with a star per assessed step and no wrong verdicts", () => {
    const { state } = runClean("nova");
    expect(state.completedAt).not.toBeNull();
    expect(state.stars).toBe(4);
    expect(state.outcomes.every((o) => o.result === "correct" || o.result === "accepted")).toBe(true);
  });

  it("Muse full run: mastery meter unchanged — reflection replaces scoring", () => {
    const { state } = runClean("muse");
    expect(state.completedAt).not.toBeNull();
    expect(state.masteryEst).toBe(state.masteryStart);
  });

  it("Echo practice speech earns encouragement without mastery credit", () => {
    const tpl = template("echo");
    const speak = tpl.lesson.steps.find((s) => s.kind === "speak")!;
    const out = scoreAnswer({
      step: speak, shell: getTutorShell("echo")!,
      answer: { transcript: "sun" }, priorAttempts: 0, hintsUsed: 0,
    });
    expect(out.result).toBe("accepted");
    expect(out.starsDelta).toBe(1);
    expect(out.masteryDelta).toBe(0);
  });

  it("miss twice in Guided → solve-together: quarter credit, no star, lesson never blocks", () => {
    const tpl = template("nova");
    const guided = tpl.lesson.steps.find((s) => s.stage === "guided")!;
    const wrongIdx = guided.choices!.findIndex((c) => !c.correct);
    const shell = getTutorShell("nova")!;
    const miss1 = scoreAnswer({ step: guided, shell, answer: { choiceIndex: wrongIdx }, priorAttempts: 0, hintsUsed: 0 });
    expect(miss1.result).toBe("incorrect");
    expect(miss1.advance).toBe(false);
    expect(miss1.revealHint).toBe(guided.hints[0]);
    const miss2 = scoreAnswer({ step: guided, shell, answer: { choiceIndex: wrongIdx }, priorAttempts: 1, hintsUsed: 1 });
    expect(miss2.result).toBe("support");
    expect(miss2.advance).toBe(true);
    expect(miss2.starsDelta).toBe(0);
    expect(miss2.masteryDelta).toBe(Math.round((guided.masteryDelta ?? 8) * 0.25));
    expect(miss2.revealAnotherWay).toBe(guided.anotherWay ?? null);
  });

  it("homework serves the v2 design script with a no-wrong-answers exit", () => {
    expect(HOMEWORK_TEMPLATE.id).toBe("homework.guided-support.v2");
    const steps = HOMEWORK_TEMPLATE.lesson.steps;
    expect(steps[0].kind).toBe("intake");
    expect(steps.map((s) => s.stage)).toEqual(["ready", "learn", "guided", "practice", "show", "reflect"]);
    const solve = steps.find((s) => s.stage === "practice")!;
    expect(solve.isCheck).toBe(true);
    const exit = steps[steps.length - 1];
    expect(exit.kind).toBe("exit");
    expect((exit.choices ?? []).some((c) => c.correct)).toBe(false);
  });

  it("Show checks carry the 1.5× design weight with a free first hint", () => {
    for (const tpl of ALL_TUTORS_TEMPLATES) {
      const show = tpl.lesson.steps.find((s) => s.stage === "show")!;
      if (show.kind === "exit") continue; // Muse: unscored reflective choice
      expect(show.isCheck).toBe(true);
      expect(show.noHintPenalty).toBe(true);
      expect(show.masteryDelta).toBe(12);
    }
  });
});
