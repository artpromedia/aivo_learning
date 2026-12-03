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
import { getTutorShell } from "../src/registry.js";
import { scoreAnswer } from "../src/score.js";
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
    // The first hint is the one a reviewer reads. It names the method and sets up no numbers.
    expect(check.hints[0]).toMatch(/subtract/i);
    expect(check.hints[0], "the first hint works the sum for the learner").not.toMatch(/\d/);
    expect(check.hints[1]).toBe(`Width is ${x1} − ${x0}. Height is ${y1} − ${y0}. Then multiply.`);
    expect(check.feedbackRight).toContain(`${x1 - x0} × ${y1 - y0} = ${area} square units`);
    expect(check.anotherWay).toContain(`${x1 - x0} wide and ${y1 - y0} tall`);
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
