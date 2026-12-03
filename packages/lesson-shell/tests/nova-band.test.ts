/**
 * Nova's band-interface lessons — the ones that make FractionLine,
 * AngleTool, BalanceAlgebra, CoordinatePlane and FunctionGrapher reachable.
 *
 * The failure this suite exists to prevent is specific: a band activity a
 * learner cannot pass. `StepActivity` mounts one of those five components
 * whenever a step is `kind: "manipulate"` with a `scene.bandActivity`, and
 * each component submits ONE response shape through `evaluateSceneAnswer`.
 * If the authored scene's `answer` and the component's submission disagree,
 * the learner does everything right, gets told "not yet", and there is no
 * way through — worse than never shipping the activity.
 *
 * So the checks below do not assert that the seed's stored answer is
 * whatever it is. They RE-DERIVE the right answer from the activity's own
 * geometry (numerator, pan counts, rectangle corners, the two points a line
 * must pass through), build the response in the exact shape its component
 * submits, and require both `evaluateSceneAnswer` and the real
 * `scoreAnswer` ladder to accept it — and require a plausible wrong answer
 * to be rejected, so none of it is a rubber stamp.
 */
import { describe, expect, it } from "vitest";
import { evaluateSceneAnswer, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { validateSceneSpec, type SceneSpec } from "@aivo/content-pack/scene-spec";
import { correctAnswerFor } from "../src/answer-key.js";
import { projectLearnerStageScaffold } from "../src/learner-stage-scaffold.js";
import { getTutorShell } from "../src/registry.js";
import { effectiveScaffolds, scoreAnswer } from "../src/score.js";
import { getTemplatesForTutor } from "../src/templates/index.js";
import { BAND_TO_DIFFICULTY, NOVA_BAND_TEMPLATES } from "../src/templates/nova-band.js";
import { isScoredKind, LESSON_STAGES, lessonSchema } from "../src/types.js";
import type { LessonTemplate, Step } from "../src/types.js";

const NOVA = getTutorShell("nova")!;

/** The one manipulate step each band lesson is built around. */
function bandStep(template: LessonTemplate): Step {
  const steps = template.lesson.steps.filter((s) => s.kind === "manipulate");
  expect(steps, `${template.id}: expected exactly one band activity`).toHaveLength(1);
  return steps[0];
}

function bandScene(template: LessonTemplate): SceneSpec {
  const scene = bandStep(template).scene;
  expect(scene, `${template.id}: manipulate step carries no scene`).toBeDefined();
  return scene!;
}

// ---------------------------------------------------------------------------
// Reachability: the dead code this file exists to revive
// ---------------------------------------------------------------------------

describe("the flagship band interfaces are reachable from a lesson", () => {
  it("registers the band lessons on Nova", () => {
    const registered = getTemplatesForTutor("nova").map((t) => t.id);
    for (const template of NOVA_BAND_TEMPLATES) {
      expect(registered, `${template.id} is not registered for nova`).toContain(template.id);
    }
  });

  it("keeps the curated deep script first (the selector breaks ties on registration order)", () => {
    expect(getTemplatesForTutor("nova")[0].id).toBe("nova.comparing-fractions.v1");
  });

  it("covers every band component Nova owns, exactly once each", () => {
    // `BandActivity` dispatches on this key. Evidence is Sage's, not Nova's.
    const kinds = NOVA_BAND_TEMPLATES.map((t) => bandScene(t).bandActivity?.kind);
    expect([...kinds].sort()).toEqual(["angle", "balance", "coordplot", "fracline", "funcgraph"]);
  });

  it("every band step is the shape StepActivity dispatches to BandActivity", () => {
    for (const template of NOVA_BAND_TEMPLATES) {
      const step = bandStep(template);
      // StepActivity: case "manipulate" → step.scene?.bandActivity → <BandActivity/>
      expect(step.kind, template.id).toBe("manipulate");
      expect(step.scene?.bandActivity, `${template.id}: would fall through to StageScene`).toBeDefined();
      expect(isScoredKind(step.kind), `${template.id}: band work must feed the ladder`).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Structure: the schema and the template-store contract
// ---------------------------------------------------------------------------

describe("band lessons are complete, valid lessons", () => {
  it.each(NOVA_BAND_TEMPLATES.map((t) => [t.id, t] as const))("%s parses against lessonSchema", (_id, template) => {
    const parsed = lessonSchema.safeParse(template.lesson);
    expect(parsed.success ? "" : JSON.stringify(parsed.error.issues, null, 2)).toBe("");
  });

  it.each(NOVA_BAND_TEMPLATES.map((t) => [t.id, t] as const))(
    "%s opens with welcome, closes through reflect, and carries a scored activity",
    (_id, template) => {
      const steps = template.lesson.steps;
      expect(steps[0].kind).toBe("welcome");
      expect(steps.some((s) => s.stage === "reflect")).toBe(true);
      expect(steps.filter((s) => isScoredKind(s.kind)).length).toBeGreaterThan(0);

      // All six stages, never moving backwards (templates.test.ts contract).
      const order = steps.map((s) => LESSON_STAGES.indexOf(s.stage));
      for (const stage of LESSON_STAGES) {
        expect(steps.some((s) => s.stage === stage), `missing stage ${stage}`).toBe(true);
      }
      for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThanOrEqual(order[i - 1]);

      // Unique ids across the pack, not only within the lesson.
      const ids = steps.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    },
  );

  it("step ids are unique across the whole band pack", () => {
    const ids = NOVA_BAND_TEMPLATES.flatMap((t) => t.lesson.steps.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every mcq/guided/exit step has a correct choice, and reduced subsets keep it", () => {
    for (const template of NOVA_BAND_TEMPLATES) {
      for (const step of template.lesson.steps) {
        if (!["mcq", "guided", "exit"].includes(step.kind)) continue;
        const correct = (step.choices ?? []).flatMap((c, i) => (c.correct ? [i] : []));
        expect(correct.length, `${template.id}/${step.id}: no correct choice`).toBeGreaterThan(0);
        if (step.reduced) {
          expect(step.reduced.some((i) => correct.includes(i)), `${template.id}/${step.id}: reduced drops the answer`).toBe(true);
          for (const i of step.reduced) expect(i).toBeLessThan((step.choices ?? []).length);
        }
      }
    }
  });

  it("hints stay scaffolds: at most 3, and the band step leaves scaffolding to the scene ladder", () => {
    for (const template of NOVA_BAND_TEMPLATES) {
      for (const step of template.lesson.steps) {
        expect(step.hints.length, `${template.id}/${step.id}`).toBeLessThanOrEqual(3);
      }
      // Two hint stacks either side of one activity is two voices talking over
      // each other; useSupportLadder owns the in-tool walk.
      expect(bandStep(template).hints, `${template.id}: band step should defer to the scene ladder`).toEqual([]);
    }
  });

  it("difficultyBand follows the scene's grade band", () => {
    for (const template of NOVA_BAND_TEMPLATES) {
      expect(template.difficultyBand, template.id).toBe(BAND_TO_DIFFICULTY[bandScene(template).band]);
    }
  });
});

// ---------------------------------------------------------------------------
// The one that matters: a learner can actually pass these
// ---------------------------------------------------------------------------

describe("every scene validates and its authored answer is winnable", () => {
  it("each scene round-trips through sceneSpecSchema", () => {
    for (const template of NOVA_BAND_TEMPLATES) {
      const result = validateSceneSpec(bandScene(template));
      expect(result.issues, template.id).toEqual([]);
      expect(result.ok).toBe(true);
    }
  });

  /**
   * The response each component actually submits, re-derived from the
   * activity payload rather than copied off the scene's answer — so this
   * catches a seed whose stored answer disagrees with its own geometry.
   */
  function componentResponse(scene: SceneSpec): SceneResponse {
    const activity = scene.bandActivity!;
    switch (activity.kind) {
      case "fracline":
        // FractionLine: `ladder.landed({ value: selected })`, selected = the
        // tapped tick index, so numerator hops from 0.
        return { value: activity.numerator };
      case "angle": {
        // AngleTool: `ladder.landed({ value: degrees })`.
        expect(scene.answer.kind, `${scene.sceneId}: angle needs a range answer`).toBe("range");
        const target = scene.answer.kind === "range" ? scene.answer.target : NaN;
        // Reachable with the tool's own ±1/±5 stepper inside its 0..180 clamp.
        expect(target).toBeGreaterThanOrEqual(0);
        expect(target).toBeLessThanOrEqual(180);
        return { value: target };
      }
      case "balance":
        // BalanceAlgebra pairs every removal, so when the left pan empties the
        // right pan holds rightUnits − leftUnits. That value is x.
        return { values: { x: activity.rightUnits - activity.leftUnits } };
      case "coordplot": {
        // CoordinatePlane: the tapped missing corner + the typed area.
        const corners = [...activity.given, activity.missing];
        const xs = corners.map(([x]) => x);
        const ys = corners.map(([, y]) => y);
        const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
        return { values: { x: activity.missing[0], y: activity.missing[1], area } };
      }
      case "funcgraph": {
        // FunctionGrapher: the m and b the steppers settle on. Derived from
        // the two starred points the line has to pass through.
        const [[x1, y1], [x2, y2]] = activity.points;
        const m = (y2 - y1) / (x2 - x1);
        const b = y1 - m * x1;
        // Both must be reachable on the component's −9..9 steppers.
        for (const v of [m, b]) {
          expect(Number.isInteger(v), `${scene.sceneId}: ${v} is not a whole stepper value`).toBe(true);
          expect(Math.abs(v)).toBeLessThanOrEqual(9);
        }
        return { values: { m, b } };
      }
      default:
        throw new Error(`unhandled band activity ${JSON.stringify(activity)}`);
    }
  }

  it.each(NOVA_BAND_TEMPLATES.map((t) => [t.id, t] as const))(
    "%s: the response its component submits evaluates CORRECT",
    (_id, template) => {
      const scene = bandScene(template);
      const response = componentResponse(scene);
      expect(
        evaluateSceneAnswer(scene, response),
        `${scene.sceneId}: ${JSON.stringify(response)} against ${JSON.stringify(scene.answer)}`,
      ).toBe("correct");
    },
  );

  it.each(NOVA_BAND_TEMPLATES.map((t) => [t.id, t] as const))(
    "%s: that same response scores as correct and advances through the real ladder",
    (_id, template) => {
      const step = bandStep(template);
      const outcome = scoreAnswer({
        step,
        shell: NOVA,
        answer: { sceneResponse: componentResponse(step.scene!) },
        priorAttempts: 0,
        hintsUsed: 0,
      });
      expect(outcome.result).toBe("correct");
      expect(outcome.advance).toBe(true);
      expect(outcome.masteryDelta).toBe(step.masteryDelta);
      expect(outcome.starsDelta).toBe(1);
    },
  );

  it("the canonical answer key agrees with the component-derived response", () => {
    // `correctAnswerFor` is what the golden eval and the e2e harness submit;
    // if it and the real component ever disagree, one of them is fiction.
    for (const template of NOVA_BAND_TEMPLATES) {
      const step = bandStep(template);
      const outcome = scoreAnswer({ step, shell: NOVA, answer: correctAnswerFor(step), priorAttempts: 0, hintsUsed: 0 });
      expect(outcome.result, template.id).toBe("correct");
    }
  });

  it("is not a rubber stamp: an empty and a plausible-but-wrong response are both rejected", () => {
    for (const template of NOVA_BAND_TEMPLATES) {
      const scene = bandScene(template);
      expect(evaluateSceneAnswer(scene, {}), `${scene.sceneId}: empty response passed`).toBe("incorrect");

      const right = componentResponse(scene);
      const wrong: SceneResponse = right.values
        ? { values: Object.fromEntries(Object.entries(right.values).map(([k, v]) => [k, v + 1])) }
        : { value: Number(right.value) + 10 };
      expect(evaluateSceneAnswer(scene, wrong), `${scene.sceneId}: ${JSON.stringify(wrong)} passed`).toBe("incorrect");
    }
  });
});

// ---------------------------------------------------------------------------
// Copy safety
// ---------------------------------------------------------------------------

describe("band lesson copy", () => {
  const FORBIDDEN = /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning|remedial|below grade)\b/i;
  /** No invented learner history, counts, streaks or "students like you". */
  const FABRICATED =
    /\b(last (time|week)|yesterday|your streak|\d+ (other )?(students|learners|kids)|most (students|learners|kids)|students like you|\d+% of)\b/i;

  it("never leaks clinical or internal vocabulary, and never invents learner data", () => {
    for (const template of NOVA_BAND_TEMPLATES) {
      const lesson = template.lesson;
      const strings = [
        lesson.title, lesson.objective, lesson.why, lesson.byEnd, lesson.nextUp,
        ...lesson.already,
        ...lesson.steps.flatMap((s) => [
          s.prompt, s.simplePrompt ?? "", s.title ?? "", s.brainWhy ?? "", s.readAloud ?? "",
          s.feedbackRight ?? "", s.anotherWay ?? "",
          ...s.hints, ...(s.chunks ?? []), ...(s.vocab ?? []),
          ...(s.choices ?? []).map((c) => c.t),
        ]),
      ];
      for (const text of strings) {
        expect(FORBIDDEN.test(text), `${template.id}: "${text}"`).toBe(false);
        expect(FABRICATED.test(text), `${template.id}: invented learner data in "${text}"`).toBe(false);
      }
    }
  });

  it("show-stage checks are marked as checks and carry no hint penalty", () => {
    for (const template of NOVA_BAND_TEMPLATES) {
      const checks = template.lesson.steps.filter((s) => s.stage === "show" && isScoredKind(s.kind));
      expect(checks.length, `${template.id}: no show-stage check`).toBeGreaterThan(0);
      for (const check of checks) {
        expect(check.isCheck, `${template.id}/${check.id}`).toBe(true);
        expect(check.noHintPenalty, `${template.id}/${check.id}`).toBe(true);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Coordinate plane: one rectangle per task (Deploy — Staging #1266)
//
// The served review rejected this lesson on transfer_novelty and
// resource_content_accessibility. Its check asked for the area of the
// rectangle the learner had just solved on the grid, its guided step and its
// teach picture gave away the corner the practice asks for, and its practice
// prompt pointed at a grid without saying which corners were on it.
// ---------------------------------------------------------------------------

describe("nova.coordinate-plane.v1 gives the guided step, the practice and the check a rectangle each", () => {
  const template = NOVA_BAND_TEMPLATES.find((t) => t.id === "nova.coordinate-plane.v1")!;
  const steps = template.lesson.steps;
  const practice = bandStep(template);
  const scene = bandScene(template);
  const activity = scene.bandActivity!;
  if (activity.kind !== "coordplot") throw new Error("the coordinate-plane lesson must be built on a coordplot scene");
  const guided = steps.find((s) => s.kind === "guided")!;
  const check = steps.find((s) => s.isCheck === true)!;

  const pair = ([x, y]: readonly [number, number]) => `(${x}, ${y})`;
  const pairsIn = (text: string): string[] => [...text.matchAll(/\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/g)].map((m) => `(${m[1]}, ${m[2]})`);
  /** Every string of a step that reaches the learner before or while they answer it. */
  const copyOf = (s: Step): string[] => [
    s.prompt, s.simplePrompt ?? "", s.title ?? "", s.readAloud ?? "", s.brainWhy ?? "", s.anotherWay ?? "", s.feedbackRight ?? "",
    ...s.hints, ...(s.chunks ?? []), ...(s.vocab ?? []), ...(s.choices ?? []).map((c) => c.t), ...(s.items ?? []).map((i) => i.t),
    s.visual && "caption" in s.visual ? s.visual.caption : "",
  ];
  const bounds = (corners: ReadonlyArray<readonly [number, number]>) => {
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  const practiceBox = bounds([...activity.given, activity.missing]);
  const practiceArea = (practiceBox.x1 - practiceBox.x0) * (practiceBox.y1 - practiceBox.y0);

  it("the practice prompt names every plotted corner in words, in both wordings, and never the hidden one", () => {
    for (const text of [practice.prompt, practice.simplePrompt ?? ""]) {
      expect(pairsIn(text).sort(), text).toEqual(activity.given.map(pair).sort());
      expect(text, "the missing corner is the answer").not.toContain(pair(activity.missing));
    }
  });

  it("no step of the lesson states the corner the practice asks for", () => {
    const hidden = pair(activity.missing);
    for (const step of steps) {
      for (const text of copyOf(step)) expect(pairsIn(text), `${step.id}: "${text}"`).not.toContain(hidden);
    }
  });

  it("the guided step solves a different rectangle, and its key is the x of the corner it names", () => {
    const corners = pairsIn(guided.prompt.split("The missing corner")[0]!);
    expect(corners, guided.prompt).toHaveLength(3);
    expect(new Set(corners), "the guided corners are not the practice corners").not.toEqual(new Set(activity.given.map(pair)));
    for (const corner of corners) expect(activity.given.map(pair), `${corner} is on the practice grid`).not.toContain(corner);
    const below = /straight above \((-?\d+), (-?\d+)\)/.exec(guided.prompt);
    expect(below, guided.prompt).not.toBeNull();
    const keyed = (guided.choices ?? []).filter((c) => c.correct === true).map((c) => c.t);
    expect(keyed).toEqual([below![1]]);
  });

  it("the check asks for the area of a rectangle the learner has not met, and keys width times height", () => {
    const span = /from x = (\d+) to x = (\d+), and from y = (\d+) to y = (\d+)/.exec(check.prompt);
    expect(span, check.prompt).not.toBeNull();
    const [x0, x1, y0, y1] = span!.slice(1).map(Number) as [number, number, number, number];
    expect({ x0, x1, y0, y1 }, "the check repeats the practice rectangle").not.toEqual(practiceBox);
    const guidedCorners = pairsIn(guided.prompt.split("The missing corner")[0]!);
    for (const corner of [pair([x0, y0]), pair([x1, y0]), pair([x1, y1]), pair([x0, y1])]) {
      expect(guidedCorners, `${corner} is a corner of the guided rectangle`).not.toContain(corner);
    }
    const area = (x1 - x0) * (y1 - y0);
    expect(area, "the learner has just typed this number on the grid").not.toBe(practiceArea);
    const keyed = (check.choices ?? []).filter((c) => c.correct === true).map((c) => c.t);
    expect(keyed).toEqual([`${area} square units`]);
    // The shorter wording describes the same rectangle, and calls a range a range:
    // "Width 3 to 8" named an x range a width, when the width is 5.
    expect(check.simplePrompt).toBe(`Rectangle: x from ${x0} to ${x1}, y from ${y0} to ${y1}. What is its area?`);
    // The first hint is the one a reviewer reads. It points at the method and sets up no numbers.
    expect(check.hints[0]).toMatch(/find each side length, then multiply/i);
    expect(check.hints[0], "the first hint works the sum for the learner").not.toMatch(/\d/);
    expect(check.hints[1]).toBe(`One side is ${x1} − ${x0} long. The other is ${y1} − ${y0} long. Multiply the two side lengths.`);
    // The feedback shows which subtraction gives which side: one side length here equals a number the prompt prints.
    expect(check.feedbackRight).toContain(`${x1} − ${x0} = ${x1 - x0} and ${y1} − ${y0} = ${y1 - y0}`);
    expect(check.feedbackRight).toContain(`${x1 - x0} × ${y1 - y0} = ${area} square units`);
  });

  // With x 3..8 by y 2..5 the area, 15, was also 3 × 5: the first and the last
  // number of the prompt. A learner who multiplied two printed numbers and never
  // subtracted was marked right, and then told they had subtracted.
  it("the check cannot be answered by adding or multiplying two numbers its prompt prints", () => {
    const span = /from x = (\d+) to x = (\d+), and from y = (\d+) to y = (\d+)/.exec(check.prompt)!;
    const printed = span.slice(1).map(Number);
    const [x0, x1, y0, y1] = printed as [number, number, number, number];
    const area = (x1 - x0) * (y1 - y0);
    for (let i = 0; i < printed.length; i += 1) {
      for (let j = i + 1; j < printed.length; j += 1) {
        const [a, b] = [printed[i]!, printed[j]!];
        expect(a * b, `${a} × ${b} is the keyed area`).not.toBe(area);
        expect(a + b, `${a} + ${b} is the keyed area`).not.toBe(area);
      }
    }
    // Each wrong choice is one known slip: adding the two side lengths, and multiplying the end values.
    const wrong = (check.choices ?? []).filter((c) => c.correct !== true).map((c) => c.t);
    expect(wrong).toEqual([`${x1 - x0 + (y1 - y0)} square units`, `${x1 * y1} square units`]);
    expect(new Set([area, x1 - x0 + (y1 - y0), x1 * y1]).size, "the three choices are three numbers").toBe(3);
  });

  // "Another way" can be opened before the learner answers. On the scored check it
  // used to give both side lengths and count up to the key.
  it("the other explanations a learner can open before answering do not hand over the answer", () => {
    expect(check.anotherWay, "the check's other explanation is a method, with no numbers").not.toMatch(/\d/);
    // "unit squares" on a screen whose three choices end in "square units" invites a mix-up.
    expect(check.anotherWay).not.toMatch(/unit squares/i);
    // "N across and M up" is how the lesson names a point's position, so side lengths are not put that way.
    expect(check.anotherWay).not.toMatch(/\d+ across and \d+ up/);
    const warmup = steps.find((s) => s.id === "cp2")!;
    expect(warmup.anotherWay, "the warm-up asks which number of (3, 5) is across").not.toMatch(/3 across/);
    const order = steps.find((s) => s.kind === "order")!;
    const point = /Plot \((\d+), (\d+)\)/.exec(order.prompt)!;
    for (const hint of order.hints) {
      // The tile says "Start at (0, 0)"; the hints use the tile's verb.
      expect(hint).not.toMatch(/\bbegin\b/i);
      // Across before up is the whole question. A hint may say where the walk starts and ends; it never gives both moves.
      const givesBoth = new RegExp(`across ${point[1]}\\b[\\s\\S]*\\bup ${point[2]}\\b`, "i").test(hint);
      expect(givesBoth, `"${hint}" reads out the order`).toBe(false);
    }
    const exit = steps.find((s) => s.kind === "exit")!;
    for (const choice of exit.choices ?? []) expect(exit.anotherWay, `the exit ticket's other explanation names a choice`).not.toContain(choice.t);
  });

  // The learner stage serves "another way" as a scaffold cue, and refuses a cue
  // that prints a number some step of the lesson scores (here 1, 2, 4 and 12),
  // answering "support unavailable" in its place. An example point of (2, 7) on
  // the warm-up did that, and the learning-loop lane's scaffold journey failed
  // on it; the guided step's line had done the same since its corners became
  // (1, 2), (4, 2) and (4, 6).
  it("every other explanation can be served as a scaffold on the learner stage", () => {
    const withOne = steps.filter((s) => effectiveScaffolds(s).anotherWay);
    expect(withOne.map((s) => s.id)).toEqual(["cp2", "cp4", "cp6", "cp8"]);
    for (const step of withOne) {
      const result = projectLearnerStageScaffold({
        sessionId: "session",
        lesson: template.lesson,
        step,
        stepIndex: steps.indexOf(step),
        basePlanVersion: 1,
        planVersion: 2,
        locale: "en",
        requestId: "request",
        revisionId: "revision",
        action: "alternate_explanation",
        disposition: "in_place",
        supportText: effectiveScaffolds(step).anotherWay,
        policyId: "policy",
      });
      expect(result, `${step.id}: "${step.anotherWay}"`).toMatchObject({ problemId: step.id, support: "hint" });
    }
    // The guided step has no picture and its corners' numbers are scored elsewhere, so its line names no coordinates.
    expect(guided.anotherWay).not.toMatch(/\d/);
  });

  // The guided step's shorter wording dropped the three corners. Its wrong
  // choices, 4 and 6, and its feedback ("level with (4, 6)") then came from nowhere.
  it("the guided step's shorter wording keeps the three corners", () => {
    const corners = pairsIn(guided.prompt.split("The missing corner")[0]!);
    expect(pairsIn((guided.simplePrompt ?? "").split("The missing corner")[0]!)).toEqual(corners);
    expect((guided.simplePrompt ?? "").length).toBeLessThan(guided.prompt.length);
    // There is no picture on this step, so nothing to trace with a finger.
    expect(guided.anotherWay).not.toMatch(/finger/i);
  });

  // The teach step says "Area is length × width" of a rectangle whose across side
  // it calls the length. A hint that then said "the two x values give the width,
  // the two y values give the height" gave one side two names; four of six
  // readings of the reviewer's rubric prompt named it as a defect.
  it("the check never renames the sides the teach step named", () => {
    const teach = steps.find((s) => s.kind === "teach")!;
    expect((teach.chunks ?? []).join(" ")).toContain("Area is length × width");
    for (const text of [...check.hints, check.anotherWay ?? "", check.prompt, check.simplePrompt ?? ""]) {
      expect(text).not.toMatch(/\b(width|height|wide|tall)\b/i);
    }
    // The teach step subtracts "the x values"; the check's hints use the same name, and say "side length" both times.
    expect((teach.chunks ?? []).join(" ")).toContain("subtract the x values");
    expect(check.hints[0]).toMatch(/^The x values .* The y values /);
    for (const hint of check.hints) expect(hint).not.toMatch(/\b[xy] numbers\b/);
  });

  it("the practice prompt says how the area is given, in words that hold on a grid of buttons and on steppers", () => {
    expect(practice.prompt).toMatch(/Place the missing corner, then enter the rectangle's area in square units\.$/);
    expect(practice.simplePrompt).toMatch(/Place the missing corner, then enter the area\.$/);
    // The web grid is tapped; the mobile one is set with steppers. "Tap" is true of one only.
    for (const text of [practice.prompt, practice.simplePrompt ?? ""]) expect(text).not.toMatch(/\btap\b/i);
  });

  // A reading of every learner-facing string found these. Three corners with no
  // shape named read as a triangle, whose area here is 6 and not the keyed 12.
  it("the practice says its corners belong to a rectangle, in both wordings", () => {
    expect(practice.prompt).toMatch(/Three corners of a rectangle are plotted at/);
    expect(practice.simplePrompt).toMatch(/^A rectangle has corners at /);
  });

  // Going up 3 and then across 4 also lands on (4, 3). The key is across first,
  // so the task has to ask for the order the address is read in. Every reading
  // of the reviewer's rubric prompt named this under unkeyed_order_solution.
  it("the ordering task asks for the order the address is read in, in both wordings", () => {
    const order = steps.find((s) => s.kind === "order")!;
    expect(order.prompt).toMatch(/first number first/);
    expect(order.simplePrompt).toMatch(/first number first/);
    const point = /Plot \((\d+), (\d+)\)/.exec(order.prompt);
    expect(point, order.prompt).not.toBeNull();
    const keyed = (order.answer ?? []).map((index) => order.items![index]!.t);
    expect(keyed).toEqual(["Start at (0, 0)", `Go across ${point![1]}`, `Go up ${point![2]}`, "Mark the point"]);
    expect(order.simplePrompt).toContain(`(${point![1]}, ${point![2]})`);
  });

  it("the teach step says which number is x and which is y, on the screen and in the spoken version", () => {
    const teach = steps.find((s) => s.kind === "teach")!;
    expect(teach.chunks![0]).toMatch(/The first number, x, walks you across from 0\. The second number, y, walks you up\./);
    expect(teach.readAloud).toMatch(/The first number, x, walks you across from zero\. The second number, y, walks you up\./);
  });

  // The spoken version left out which part of the address two corners share and
  // the whole worked sum, so a learner who listens did not get the method.
  it("the spoken version of the teach step carries the corner rule and the worked area", () => {
    const teach = steps.find((s) => s.kind === "teach")!;
    const spoken = teach.readAloud ?? "";
    expect(spoken).toMatch(/one above the other share an x/);
    expect(spoken).toMatch(/side by side share a y/);
    // The rule the guided step and the grid step rely on, not only the promise that the corner can be found.
    expect(spoken).toContain("it takes its x from the corner above or below it, and its y from the corner beside it");
    expect((teach.chunks ?? []).join(" ")).toContain("it takes its x from the corner above or below it, and its y from the corner beside it");
    const sums = [...(teach.chunks ?? []).join(" ").matchAll(/(\d+) − (\d+) = (\d+) units long/g)].map((m) => m.slice(1));
    expect(sums).toHaveLength(2);
    for (const [a, b, c] of sums) expect(spoken).toContain(`${a} minus ${b}, which is ${c} units long`);
    const product = /(\d+) × (\d+) = (\d+) square units/.exec((teach.chunks ?? []).join(" "))!;
    expect(spoken).toContain(`${product[1]} times ${product[2]} is ${product[3]} square units`);
    expect(spoken, "a screen reader would say the minus and times signs unevenly").not.toMatch(/[−×]/);
  });

  it("names only real uses of across-then-up, and ties the title's name for the grid to the steps' name", () => {
    // A screen counts across and then down from its top-left corner. Latitude and longitude put up-and-down first,
    // so "maps" alone is not true either; a map's grid reference is across first.
    expect(template.lesson.why).not.toMatch(/screens?/i);
    expect(template.lesson.why).not.toMatch(/\bmaps\b/i);
    expect(template.lesson.why).toMatch(/map grids/);
    expect(template.lesson.why).toMatch(/across first, then up/);
    // The title says "coordinate plane" and every step says "grid". One vocabulary entry says they are the same thing.
    const teach = steps.find((s) => s.kind === "teach")!;
    const tie = "coordinate plane — the grid you plot points on";
    expect(template.lesson.title).toMatch(/coordinate plane/);
    expect(teach.vocab).toContain(tie);
    for (const step of steps) {
      for (const text of copyOf(step)) if (text !== tie) expect(text, `${step.id}: "${text}"`).not.toMatch(/\bplane\b/i);
    }
    // The check-in and the warm-up call (x, y) a pair; the teach step calls it an address, and says both once.
    expect(teach.chunks![0]).toMatch(/^Every point has an address: a pair of numbers written \(x, y\)\./);
  });

  // A panel run of the reviewer's own rubric prompt failed the lesson on
  // objective_teaching_quality ("skips explanation/modeling"): the practice
  // and the check asked for an area from coordinates, and no step showed how
  // to get a side length from two addresses.
  describe("the teach step models what the practice and the check ask for", () => {
    const teach = steps.find((s) => s.kind === "teach")!;
    const chunks = teach.chunks ?? [];
    const worked = chunks.filter((chunk) => /−/.test(chunk)).join(" ");
    const sides = [...worked.matchAll(/from \((\d+), (\d+)\) to \((\d+), (\d+)\),? is (\d+) − (\d+) = (\d+) units long/g)].map((m) =>
      m.slice(1).map(Number) as [number, number, number, number, number, number, number],
    );
    const guidedCorners = pairsIn(guided.prompt.split("The missing corner")[0]!);
    const checkSpan = /from x = (\d+) to x = (\d+), and from y = (\d+) to y = (\d+)/.exec(check.prompt)!.slice(1).map(Number) as [number, number, number, number];

    it("comes before the first step that asks for an area", () => {
      const firstAreaTask = steps.findIndex((s) => s.kind !== "teach" && /area/i.test(s.prompt));
      expect(firstAreaTask).toBeGreaterThan(steps.indexOf(teach));
    });

    it("works two sides of one rectangle by subtracting along each, with correct sums", () => {
      expect(sides, worked).toHaveLength(2);
      const [across, up] = sides as [typeof sides[number], typeof sides[number]];
      // A side across keeps its y and subtracts the x values.
      expect(across[1]).toBe(across[3]);
      expect([across[4], across[5], across[6]]).toEqual([across[2], across[0], across[2] - across[0]]);
      // The next side starts at the corner the first one ended on, keeps its x and subtracts the y values.
      expect([up[0], up[1]]).toEqual([across[2], across[3]]);
      expect(up[0]).toBe(up[2]);
      expect([up[4], up[5], up[6]]).toEqual([up[3], up[1], up[3] - up[1]]);
    });

    it("multiplies those two lengths into an area that is neither the practice's nor the check's", () => {
      const [across, up] = sides as [typeof sides[number], typeof sides[number]];
      const area = across[6] * up[6];
      expect(chunks.join(" ")).toContain(`${across[6]} × ${up[6]} = ${area} square units`);
      expect(area, "the worked example gives away the area the learner enters on the grid").not.toBe(practiceArea);
      expect(area, "the worked example gives away the check's answer").not.toBe((checkSpan[1] - checkSpan[0]) * (checkSpan[3] - checkSpan[2]));
      for (const choice of check.choices ?? []) expect(choice.t, "the worked area is one of the check's options").not.toBe(`${area} square units`);
    });

    it("uses a rectangle of its own: none of its corners belongs to the guided, practice or check rectangle", () => {
      const [across, up] = sides as [typeof sides[number], typeof sides[number]];
      const workedCorners = [pair([across[0], across[1]]), pair([across[2], across[3]]), pair([up[2], up[3]]), pair([across[0], up[3]])];
      const [x0, x1, y0, y1] = checkSpan;
      const taken = new Set([
        ...guidedCorners,
        ...activity.given.map(pair),
        pair(activity.missing),
        pair([x0, y0]), pair([x1, y0]), pair([x1, y1]), pair([x0, y1]),
      ]);
      // The guided rectangle's fourth corner, which its feedback names.
      const guidedBox = bounds(guidedCorners.map((c) => c.slice(1, -1).split(", ").map(Number) as [number, number]));
      for (const x of [guidedBox.x0, guidedBox.x1]) for (const y of [guidedBox.y0, guidedBox.y1]) taken.add(pair([x, y]));
      for (const corner of workedCorners) expect(taken.has(corner), `${corner} belongs to another rectangle of the lesson`).toBe(false);
    });

    it("states the corner rule for rectangles whose sides run along the grid lines, without the word that made it false", () => {
      const rule = chunks.join(" ");
      expect(rule).toMatch(/sides run along the grid lines/);
      expect(rule).toMatch(/one above the other share an x/);
      expect(rule).toMatch(/side by side on the same level share a y/);
      // "Two corners on the same side share an x" is false for the top and bottom sides.
      for (const text of steps.flatMap(copyOf)) expect(text).not.toMatch(/on the same side/i);
    });

    it("defines origin without pointing at lines the lesson never names", () => {
      const origin = (teach.vocab ?? []).find((entry) => entry.startsWith("origin"));
      expect(origin).toBeDefined();
      expect(origin).toContain("(0, 0)");
      expect(origin).not.toMatch(/\blines?\b|\bax[ie]s\b/i);
    });

    it("says the guided corners belong to a rectangle, in both wordings", () => {
      expect(guided.prompt).toMatch(/Three corners of a rectangle sit at/);
      expect(guided.simplePrompt).toMatch(/rectangle/i);
    });

    it("offers for reflection only strategies a step taught", () => {
      const reflect = steps.find((s) => s.kind === "reflect")!;
      const options = (reflect.choices ?? []).map((c) => c.t);
      expect(options).toEqual(["Across, then up", "Corners sharing an x or a y", "Subtracting to get a side length"]);
      // The lesson teaches subtracting along a side; counting squares appears only as the check's "another way".
      expect(options.join(" ")).not.toMatch(/count/i);
    });
  });
});
