/**
 * Phase 5, batch C — the Vigor, Forge and Compass workbench lessons
 * (W2 §5.10, §5.12, §5.13).
 *
 * Each of these three carries one honesty decision this suite exists to pin:
 *
 *  - VIGOR: the prototype counts DOWN from 0:20. The repo invariant
 *    (`types.ts` `move` kind: "Learner-paced movement counter — real jumps,
 *    never a timer") wins. So: no vigor step may carry a timer-like field,
 *    marching is expressed only through learner-paced `move` steps, the
 *    lesson never promises "N seconds" of anything, and the absent demo
 *    media is stated truthfully ("demo video … on its way"), never as
 *    "watch the demo".
 *
 *  - FORGE: the prototype PRE-FILLS the learner's test log ("Try 1 — held
 *    for 4 seconds…") — fabricated learner history. Here the iteration story
 *    is attributed to Forge's own example build ("My try 1…"), and the real
 *    "log a test" is an unscored check-in that accepts every answer,
 *    including "haven't tested yet". The prototype's camera button is not
 *    shipped (no camera path exists), so no camera/photo copy may appear.
 *
 *  - COMPASS: the reorderable plan is a real scored `order` step whose
 *    answer is the design's sensible ordering, the authored minutes must
 *    actually sum to the authored "Plan total: 40 min", and the dead
 *    "Save as my routine" control's copy must not ship (no routine
 *    persistence exists).
 */
import { describe, expect, it } from "vitest";
import { correctAnswerFor } from "../src/answer-key.js";
import { getTutorShell } from "../src/registry.js";
import { scoreAnswer } from "../src/score.js";
import { getTemplateById, getTemplatesForTutor } from "../src/templates/index.js";
import { VIGOR_TEMPLATES } from "../src/templates/vigor.js";
import { FORGE_TEMPLATES } from "../src/templates/forge.js";
import { COMPASS_TEMPLATES } from "../src/templates/compass.js";
import { isScoredKind, LESSON_STAGES, lessonSchema } from "../src/types.js";
import type { Lesson, LessonTemplate, Step } from "../src/types.js";

const MARCH = VIGOR_TEMPLATES.find((t) => t.id === "vigor.march-at-your-pace.v1")!;
const BRIDGE_LAB = FORGE_TEMPLATES.find((t) => t.id === "forge.bridge-test-lab.v1")!;
const STUDY_PLAN = COMPASS_TEMPLATES.find((t) => t.id === "compass.study-plan-builder.v1")!;
const BATCH: LessonTemplate[] = [MARCH, BRIDGE_LAB, STUDY_PLAN];

/** Every learner-facing string in a lesson (mirrors templates.test.ts). */
function learnerStrings(lesson: Lesson): string[] {
  return [
    lesson.title, lesson.objective, lesson.why, lesson.byEnd, lesson.nextUp,
    ...(lesson.homeworkTie ? [lesson.homeworkTie] : []),
    ...lesson.already,
    ...lesson.steps.flatMap((s) => [
      s.prompt, s.simplePrompt ?? "", s.title ?? "", s.brainWhy ?? "", s.readAloud ?? "",
      s.feedbackRight ?? "", s.anotherWay ?? "", s.runLine ?? "",
      ...s.hints, ...(s.chunks ?? []), ...(s.vocab ?? []),
      ...(s.choices ?? []).map((c) => c.t),
      ...(s.items ?? []).map((i) => i.t),
    ]),
  ];
}

/** Every object key, recursively — the timer-field scan reads this. */
function deepKeys(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const v of value) deepKeys(v, out);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      deepKeys(v, out);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Structure: valid, registered, complete six-stage lessons
// ---------------------------------------------------------------------------

describe("the three batch-C workbench lessons are complete, registered lessons", () => {
  it("all three exist in their tutor packs", () => {
    expect(MARCH).toBeDefined();
    expect(BRIDGE_LAB).toBeDefined();
    expect(STUDY_PLAN).toBeDefined();
  });

  it.each(BATCH.map((t) => [t.id, t] as const))("%s parses against lessonSchema", (_id, template) => {
    const parsed = lessonSchema.safeParse(template.lesson);
    expect(parsed.success ? "" : JSON.stringify(parsed.error.issues, null, 2)).toBe("");
  });

  it.each(BATCH.map((t) => [t.id, t] as const))("%s is registered and reachable by id", (_id, template) => {
    expect(getTemplateById(template.id)?.id).toBe(template.id);
    expect(getTemplatesForTutor(template.tutorSlug as "vigor" | "forge" | "compass").map((t) => t.id)).toContain(
      template.id,
    );
  });

  it("the curated deep scripts stay first in each pack (selector ties break on registration order)", () => {
    expect(getTemplatesForTutor("vigor")[0].id).toBe("vigor.move-and-freeze.v1");
    expect(getTemplatesForTutor("forge")[0].id).toBe("forge.build-a-strong-bridge.v1");
    expect(getTemplatesForTutor("compass")[0].id).toBe("compass.plan-a-big-task.v1");
  });

  it.each(BATCH.map((t) => [t.id, t] as const))(
    "%s covers all six stages monotonically with unique step ids and a show-stage check",
    (_id, template) => {
      const steps = template.lesson.steps;
      expect(steps[0].kind).toBe("welcome");
      for (const stage of LESSON_STAGES) {
        expect(steps.some((s) => s.stage === stage), `missing stage ${stage}`).toBe(true);
      }
      const order = steps.map((s) => LESSON_STAGES.indexOf(s.stage));
      for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThanOrEqual(order[i - 1]);
      const ids = steps.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      const checks = steps.filter((s) => s.stage === "show" && isScoredKind(s.kind));
      expect(checks.length).toBeGreaterThan(0);
      for (const check of checks) {
        expect(check.isCheck, `${template.id}/${check.id}`).toBe(true);
        expect(check.noHintPenalty, `${template.id}/${check.id}`).toBe(true);
      }
    },
  );

  it("every mcq/guided/exit step carries a correct choice and reduced subsets keep it", () => {
    for (const template of BATCH) {
      for (const step of template.lesson.steps) {
        if (!["mcq", "guided", "exit"].includes(step.kind)) continue;
        const correct = (step.choices ?? []).flatMap((c, i) => (c.correct ? [i] : []));
        expect(correct.length, `${template.id}/${step.id}: no correct choice`).toBeGreaterThan(0);
        if (step.reduced) {
          expect(step.reduced.some((i) => correct.includes(i)), `${template.id}/${step.id}`).toBe(true);
          for (const i of step.reduced) expect(i).toBeLessThan((step.choices ?? []).length);
        }
      }
    }
  });

  it("check-in and reflect chips never mark a choice correct — there is no right feeling", () => {
    for (const template of BATCH) {
      for (const step of template.lesson.steps) {
        if (step.kind !== "checkin" && step.kind !== "reflect") continue;
        expect(
          (step.choices ?? []).some((c) => c.correct),
          `${template.id}/${step.id}: unscored chips carry a correct flag`,
        ).toBe(false);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Order answers actually evaluate through the real scorer
// ---------------------------------------------------------------------------

describe("order steps are winnable and not rubber stamps", () => {
  const orderSteps = (template: LessonTemplate): Step[] =>
    template.lesson.steps.filter((s) => s.kind === "order");

  it.each(BATCH.map((t) => [t.id, t] as const))(
    "%s: the authored order scores correct and a reversed order does not",
    (_id, template) => {
      const shell = getTutorShell(template.tutorSlug)!;
      const steps = orderSteps(template);
      // Batch-C order workbenches all live in this suite's new lessons.
      if (template === BRIDGE_LAB || template === STUDY_PLAN) expect(steps.length).toBeGreaterThan(0);
      for (const step of steps) {
        expect(step.items?.length, `${template.id}/${step.id}`).toBeGreaterThan(1);
        expect(step.answer?.length).toBe(step.items?.length);
        for (const idx of step.answer ?? []) expect(idx).toBeLessThan(step.items!.length);
        expect(new Set(step.answer).size).toBe(step.answer!.length);

        const right = scoreAnswer({ step, shell, answer: correctAnswerFor(step), priorAttempts: 0, hintsUsed: 0 });
        expect(right.result, `${template.id}/${step.id}`).toBe("correct");
        expect(right.advance).toBe(true);

        const wrong = scoreAnswer({
          step,
          shell,
          answer: { order: [...step.answer!].reverse() },
          priorAttempts: 0,
          hintsUsed: 0,
        });
        if (shell.scoringMode === "gentle") {
          expect(wrong).toMatchObject({
            result: "accepted", advance: true, masteryDelta: 0, starsDelta: 0,
            responseInterpretation: { status: "unscored", reason: "tried" },
          });
        } else {
          expect(wrong.result, `${template.id}/${step.id}: reversed order passed`).toBe("incorrect");
          expect(wrong.advance).toBe(false);
        }
      }
    },
  );

  it("Compass: the plan's answer is the design ordering, and the authored minutes sum to the authored 40", () => {
    const plan = STUDY_PLAN.lesson.steps.find((s) => s.id === "sp5")!;
    const ordered = plan.answer!.map((i) => plan.items![i].t);
    expect(ordered[0]).toMatch(/^Read my science notes/);
    expect(ordered[1]).toMatch(/^Make 5 flash cards/);
    expect(ordered[2]).toMatch(/^Quiz myself once/);
    expect(ordered[3]).toMatch(/^Mark tricky ones for Nova/);

    const minutes = plan.items!.map((i) => Number(/(\d+) min$/.exec(i.t)?.[1]));
    for (const m of minutes) expect(Number.isFinite(m)).toBe(true);
    expect(minutes.reduce((a, b) => a + b, 0)).toBe(40);
    expect(plan.runLine).toContain("Plan total: 40 min");
  });
});

// ---------------------------------------------------------------------------
// VIGOR: the repo invariant — movement is learner-paced, never a timer
// ---------------------------------------------------------------------------

describe("Vigor: no timer, anywhere, in any form", () => {
  const TIMER_KEY = /timer|countdown|duration|deadline|elapsed|remaining|seconds|timeout|expires/i;

  it("NO step of ANY vigor template carries a timer-like field", () => {
    for (const template of getTemplatesForTutor("vigor")) {
      for (const step of template.lesson.steps) {
        for (const key of deepKeys(step)) {
          expect(TIMER_KEY.test(key), `${template.id}/${step.id}: timer-like field "${key}"`).toBe(false);
        }
      }
    }
  });

  it("the march lesson expresses movement ONLY through learner-paced move steps", () => {
    const moves = MARCH.lesson.steps.filter((s) => s.kind === "move");
    expect(moves.length).toBeGreaterThanOrEqual(2); // round 1 + the seated-variant round
    for (const step of moves) {
      expect(step.moves, `${step.id}: move step without a target`).toBeGreaterThanOrEqual(1);
      expect(step.moves!).toBeLessThanOrEqual(20);
    }
  });

  it("movement has no failure state: any count is accepted, never marked wrong", () => {
    const shell = getTutorShell("vigor")!;
    for (const step of MARCH.lesson.steps.filter((s) => s.kind === "move")) {
      // Reaching the target and stopping early both land as "accepted".
      for (const count of [step.moves!, 1]) {
        const outcome = scoreAnswer({ step, shell, answer: { count }, priorAttempts: 0, hintsUsed: 0 });
        expect(outcome.result, `${step.id} with count ${count}`).toBe("accepted");
        expect(outcome.advance).toBe(true);
      }
    }
  });

  it("the march lesson never promises N seconds/minutes of anything (the countdown was deliberately not shipped)", () => {
    for (const text of learnerStrings(MARCH.lesson)) {
      expect(/\b\d+\s*(seconds?|secs?|minutes?|mins?)\b/i.test(text), `countdown-shaped copy: "${text}"`).toBe(false);
    }
  });

  it("the absent demo media is stated truthfully, and no copy tells the learner to watch a demo", () => {
    const all = learnerStrings(MARCH.lesson).join("\n");
    expect(/demo video from your school is on its way/i.test(all)).toBe(true);
    for (const template of getTemplatesForTutor("vigor")) {
      for (const text of learnerStrings(template.lesson)) {
        expect(/watch the demo/i.test(text), `${template.id}: claims a demo exists: "${text}"`).toBe(false);
      }
    }
  });

  it("the effort scale is an unscored reflect step with 5 heart choices — feelings about effort are never graded", () => {
    const effort = MARCH.lesson.steps.find((s) => s.id === "vm9")!;
    expect(effort.kind).toBe("reflect");
    expect(effort.prompt).toBe("How hard did that feel?");
    expect(effort.choices).toHaveLength(5);
    expect(effort.choices!.some((c) => c.correct)).toBe(false);
    const shell = getTutorShell("vigor")!;
    for (let i = 0; i < 5; i++) {
      const outcome = scoreAnswer({ step: effort, shell, answer: { choiceIndex: i }, priorAttempts: 0, hintsUsed: 0 });
      expect(outcome.result, `effort ${i + 1} of 5`).toBe("accepted");
      expect(outcome.masteryDelta).toBe(0);
    }
  });

  it("both movement variants are authored: standing and seated copy each appear on the move path", () => {
    const all = learnerStrings(MARCH.lesson).join("\n");
    expect(all).toContain("knees up, arms swinging — your pace");
    expect(all).toContain("lift heels, pump arms — same workout, seated");
    expect(all).toContain("however you moved, it counts! 💚");
    expect(all).toContain("Resting — rest is part of training");
    // Safety strip, verbatim from W2 §5.10.
    expect(all).toContain(
      "🦺 Safety first: clear space around you. Stop any time — resting is part of training. There's no losing in movement.",
    );
  });
});

// ---------------------------------------------------------------------------
// FORGE: no fabricated learner history, no dead camera button
// ---------------------------------------------------------------------------

describe("Forge: the test log is honest", () => {
  it("the example iteration is attributed to Forge, never pre-filled as the learner's log", () => {
    const example = BRIDGE_LAB.lesson.steps.find((s) => s.id === "bt4")!;
    expect(example.kind).toBe("teach");
    expect(example.chunks?.[0]).toMatch(/^My try 1 — held for 4 seconds/);
    expect(example.chunks?.[2]).toMatch(/^My try 2 — held the full 10 seconds/);
    // Nothing anywhere claims the LEARNER already tested: every "try N"
    // string is possessed by Forge ("My try …"), framed as the learner's
    // future ("your try 1 …", "run try 1"), or names the fix being tested.
    for (const text of learnerStrings(BRIDGE_LAB.lesson)) {
      if (!/\btry [12]\b/i.test(text)) continue;
      expect(
        /\b(my|your) try [12]\b|\brun try 1\b|\btry [12] test\b/i.test(text),
        `unattributed test history: "${text}"`,
      ).toBe(true);
    }
  });

  it("\"Log a test\" is a real interaction that accepts EVERY answer — including \"not yet\"", () => {
    const log = BRIDGE_LAB.lesson.steps.find((s) => s.id === "bt7")!;
    expect(log.kind).toBe("checkin"); // unscored by construction — a real-world report has no wrong answers
    expect(log.choices!.length).toBeGreaterThanOrEqual(4);
    expect(log.choices!.some((c) => /haven't tested yet/i.test(c.t))).toBe(true);
    expect(log.choices!.some((c) => c.correct)).toBe(false);
    const shell = getTutorShell("forge")!;
    for (let i = 0; i < log.choices!.length; i++) {
      const outcome = scoreAnswer({ step: log, shell, answer: { choiceIndex: i }, priorAttempts: 0, hintsUsed: 0 });
      expect(outcome.result, `log choice ${i}`).toBe("accepted");
      expect(outcome.advance).toBe(true);
    }
  });

  it("no camera/photo copy ships — the shell has no camera path", () => {
    for (const text of learnerStrings(BRIDGE_LAB.lesson)) {
      expect(/photo|camera|📸/i.test(text), `camera copy without a camera: "${text}"`).toBe(false);
    }
  });

  it("the challenge banner and growth strip ship verbatim", () => {
    const all = learnerStrings(BRIDGE_LAB.lesson).join("\n");
    expect(all).toContain("🎯 Challenge: build a bridge from 10 craft sticks that holds one full water bottle.");
    expect(all).toContain("🔁 Engineers iterate! Every wobble teaches you something a first-try success can't.");
  });
});

// ---------------------------------------------------------------------------
// COMPASS: truthful ties, no dead controls
// ---------------------------------------------------------------------------

describe("Compass: the plan ties only to what exists", () => {
  it("the homework tie points at the Homework helper that ships today", () => {
    expect(STUDY_PLAN.lesson.homeworkTie).toMatch(/Homework helper/);
  });

  it("\"Save as my routine\" copy does not ship — no routine persistence exists", () => {
    for (const text of learnerStrings(STUDY_PLAN.lesson)) {
      expect(/save as my routine|saved as .* routine/i.test(text), `dead-control copy: "${text}"`).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Copy safety across the whole batch
// ---------------------------------------------------------------------------

describe("batch-C copy never invents learner data", () => {
  const FABRICATED =
    /\b(last (time|week)|yesterday|your streak|\d+ (other )?(students|learners|kids)|most (students|learners|kids)|students like you|\d+% of)\b/i;

  it("no lesson claims history, streaks or peer statistics", () => {
    for (const template of BATCH) {
      for (const text of learnerStrings(template.lesson)) {
        expect(FABRICATED.test(text), `${template.id}: invented learner data in "${text}"`).toBe(false);
      }
    }
  });

  it("a golden run through every step of each lesson completes with only correct/accepted verdicts", () => {
    for (const template of BATCH) {
      const shell = getTutorShell(template.tutorSlug)!;
      for (const step of template.lesson.steps) {
        const outcome = scoreAnswer({ step, shell, answer: correctAnswerFor(step), priorAttempts: 0, hintsUsed: 0 });
        expect(["correct", "accepted"], `${template.id}/${step.id}: ${outcome.result}`).toContain(outcome.result);
        expect(outcome.advance).toBe(true);
      }
    }
  });
});
