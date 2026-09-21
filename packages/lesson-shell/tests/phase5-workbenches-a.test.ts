/**
 * Phase 5 workbenches (batch A): Spark §5.3, Chrono §5.4, Pixel §5.5 and
 * Harmony §5.7 of the W2 redesign, expressed as lesson content over the
 * existing shell (design: docs/design-implementation/specs/w2-spec.md).
 *
 * What this suite guards, beyond schema validity:
 *
 *  - HONESTY CONTRACTS. Spark's predict step must be structurally unable to
 *    mark a prediction wrong ("any prediction counts as correct" is a design
 *    rule, so it is asserted against the real scorer, not trusted to a
 *    comment). Harmony's feelings steps must accept every pick, and the
 *    lesson must never claim reflections are "never shared" — responses
 *    persist in the session record and reflect-stage chips surface to adults
 *    as the session's confidence line, so that claim would be false.
 *  - DESIGN COPY, VERBATIM. The §5.3 choice sets, §5.4 quotes/facts/story,
 *    the §5.5 error-coach box and §5.7 feelings + response messages are
 *    design-approved strings; drifting them silently is a regression.
 *  - WINNABLE SCENES. The two vetted scenes these lessons mount (Spark's
 *    sink-or-float sort, Pixel's CodeGrid debug scene) must accept the
 *    response their renderer actually submits — and the Pixel scene's seeded
 *    plan must really miss the goal (the bug must be real) while a fixed
 *    plan really reaches it, or the run→watch→fix loop is fiction.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { evaluateSceneAnswer, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { validateSceneSpec, type SceneSpec } from "@aivo/content-pack/scene-spec";
import { correctAnswerFor } from "../src/answer-key.js";
import { getTutorShell } from "../src/registry.js";
import { scoreAnswer } from "../src/score.js";
import { getTemplateById, getTemplatesForTutor } from "../src/templates/index.js";
import { SPARK_TEMPLATES } from "../src/templates/spark.js";
import { CHRONO_TEMPLATES } from "../src/templates/chrono.js";
import { PIXEL_TEMPLATES } from "../src/templates/pixel.js";
import { HARMONY_TEMPLATES } from "../src/templates/harmony.js";
import { isScoredKind, LESSON_STAGES, lessonSchema } from "../src/types.js";
import type { LessonTemplate, Step, StepVisual } from "../src/types.js";

const SPARK_LAB = SPARK_TEMPLATES.find((t) => t.id === "spark.sink-or-float-lab.v1")!;
const CHRONO_WEST = CHRONO_TEMPLATES.find((t) => t.id === "chrono.moving-west.v1")!;
const PIXEL_BUG = PIXEL_TEMPLATES.find((t) => t.id === "pixel.fix-the-bug-square.v1")!;
const HARMONY_FEEL = HARMONY_TEMPLATES.find((t) => t.id === "harmony.how-are-you-feeling.v1")!;

const NEW_TEMPLATES: LessonTemplate[] = [SPARK_LAB, CHRONO_WEST, PIXEL_BUG, HARMONY_FEEL];

function step(template: LessonTemplate, id: string): Step {
  const found = template.lesson.steps.find((s) => s.id === id);
  expect(found, `${template.id}: no step ${id}`).toBeDefined();
  return found!;
}

/** Every learner-facing string in a lesson (mirrors nova-band.test.ts). */
function learnerStrings(template: LessonTemplate): string[] {
  const lesson = template.lesson;
  return [
    lesson.title, lesson.objective, lesson.why, lesson.byEnd, lesson.nextUp,
    ...(lesson.homeworkTie ? [lesson.homeworkTie] : []),
    ...lesson.already,
    ...lesson.steps.flatMap((s) => [
      s.prompt, s.simplePrompt ?? "", s.title ?? "", s.brainWhy ?? "", s.readAloud ?? "",
      s.feedbackRight ?? "", s.anotherWay ?? "", s.runLine ?? "", s.micSeed ?? "", s.micLabel ?? "",
      ...s.hints, ...(s.chunks ?? []), ...(s.vocab ?? []),
      ...(s.choices ?? []).map((c) => c.t),
      ...(s.items ?? []).map((i) => i.t),
    ]),
  ];
}

// ---------------------------------------------------------------------------
// Registration & structure
// ---------------------------------------------------------------------------

describe("the four workbench lessons are registered without displacing the deep scripts", () => {
  it("each is reachable by id from its tutor's template list", () => {
    for (const template of NEW_TEMPLATES) {
      const ids = getTemplatesForTutor(template.tutorSlug as never).map((t) => t.id);
      expect(ids, `${template.id} is not registered`).toContain(template.id);
      expect(getTemplateById(template.id)?.id).toBe(template.id);
    }
  });

  it("the curated deep script stays first for every tutor (selector tie-break)", () => {
    expect(getTemplatesForTutor("spark")[0].id).toBe("spark.what-plants-need.v1");
    expect(getTemplatesForTutor("chrono")[0].id).toBe("chrono.life-long-ago-vs-today.v1");
    expect(getTemplatesForTutor("pixel")[0].id).toBe("pixel.putting-steps-in-order.v1");
    expect(getTemplatesForTutor("harmony")[0].id).toBe("harmony.big-feelings-small-steps.v1");
  });
});

describe("workbench lessons are complete, valid lessons", () => {
  it.each(NEW_TEMPLATES.map((t) => [t.id, t] as const))("%s parses against lessonSchema", (_id, template) => {
    const parsed = lessonSchema.safeParse(template.lesson);
    expect(parsed.success ? "" : JSON.stringify(parsed.error.issues, null, 2)).toBe("");
  });

  it.each(NEW_TEMPLATES.map((t) => [t.id, t] as const))(
    "%s opens with welcome, covers all six stages in order, and carries a scored activity",
    (_id, template) => {
      const steps = template.lesson.steps;
      expect(steps[0].kind).toBe("welcome");
      for (const stage of LESSON_STAGES) {
        expect(steps.some((s) => s.stage === stage), `missing stage ${stage}`).toBe(true);
      }
      const order = steps.map((s) => LESSON_STAGES.indexOf(s.stage));
      for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThanOrEqual(order[i - 1]);
      expect(steps.filter((s) => isScoredKind(s.kind)).length).toBeGreaterThan(0);
    },
  );

  it("step ids are unique across the whole batch", () => {
    const ids = NEW_TEMPLATES.flatMap((t) => t.lesson.steps.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every mcq/guided has a correct choice, and reduced subsets keep one", () => {
    for (const template of NEW_TEMPLATES) {
      for (const s of template.lesson.steps) {
        const correct = (s.choices ?? []).flatMap((c, i) => (c.correct ? [i] : []));
        if (s.kind === "mcq" || s.kind === "guided") {
          expect(correct.length, `${template.id}/${s.id}: no correct choice`).toBeGreaterThan(0);
        }
        if (s.reduced && correct.length > 0) {
          expect(s.reduced.some((i) => correct.includes(i)), `${template.id}/${s.id}: reduced drops the answer`).toBe(true);
        }
        for (const i of s.reduced ?? []) expect(i, `${template.id}/${s.id}`).toBeLessThan((s.choices ?? []).length);
      }
    }
  });

  it("hints stay scaffolds (≤3), and scene-backed steps defer to the scene's own ladder", () => {
    for (const template of NEW_TEMPLATES) {
      for (const s of template.lesson.steps) {
        expect(s.hints.length, `${template.id}/${s.id}`).toBeLessThanOrEqual(3);
        if (s.scene) expect(s.hints, `${template.id}/${s.id}: two hint ladders on one scene`).toEqual([]);
      }
    }
  });

  it("show-stage checks are marked as checks and carry no hint penalty", () => {
    for (const template of NEW_TEMPLATES) {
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
// Spark §5.3 — Predict / Observe / Explain
// ---------------------------------------------------------------------------

describe("Spark §5.3: the tank experiment", () => {
  const SPARK = getTutorShell("spark")!;
  const predict = step(SPARK_LAB, "sf5");
  const observe = step(SPARK_LAB, "sf7");
  const explain = step(SPARK_LAB, "sf8");

  it("carries the design's three tab choice sets verbatim", () => {
    expect(predict.choices?.map((c) => c.t)).toEqual(["It will sink 🔻", "It will float 🔺", "Half and half ➖"]);
    expect(observe.choices?.map((c) => c.t)).toEqual(["It floated high", "It floated low", "It sank"]);
    expect(explain.choices?.map((c) => c.t)).toEqual(["Apples hold air inside", "Apples are heavy", "The water pushed it up"]);
    // Non-Verbal trims each tab to its first two options (design §7).
    expect(predict.reduced).toEqual([0, 1]);
    expect(observe.reduced).toEqual([0, 1]);
    expect(explain.reduced).toEqual([0, 1]);
  });

  it("ANY prediction counts as correct — asserted against the real scorer, for every choice", () => {
    // The design rule "Any prediction counts as correct" is carried by the
    // checkin kind: score.ts routes checkins to "accepted" unconditionally.
    expect(predict.kind).toBe("checkin");
    for (let i = 0; i < (predict.choices?.length ?? 0); i++) {
      const outcome = scoreAnswer({ step: predict, shell: SPARK, answer: { choiceIndex: i }, priorAttempts: 0, hintsUsed: 0 });
      expect(outcome.result, `prediction "${predict.choices![i].t}" was judged`).toBe("accepted");
      expect(outcome.advance).toBe(true);
    }
    // The predict feedback is the design's ok-copy, verbatim.
    expect(predict.feedbackRight).toBe("Prediction + reason = real science. Now let's test it.");
  });

  it("observe and explain stay honest to the tank: floated low, and 'heavy' is the one wrong explanation", () => {
    expect(observe.choices?.find((c) => c.correct)?.t).toBe("It floated low");
    const explainCorrect = explain.choices!.filter((c) => c.correct).map((c) => c.t);
    expect(explainCorrect).toEqual(["Apples hold air inside", "The water pushed it up"]);
  });

  it("notebook notes appear verbatim but ONLY as modelled examples — never as the learner's own notebook", () => {
    const all = learnerStrings(SPARK_LAB).join("\n");
    for (const note of [
      "I think it floats because apples bob at Halloween.",
      "It floated with a little poking out.",
      "Apples must be lighter than the water they push away.",
    ]) {
      expect(all, `notebook note dropped: "${note}"`).toContain(note);
    }
    // The prototype's "My notebook" framing would present authored fiction as
    // the learner's real notes — the template must never do that.
    expect(/\bmy notebook\b/i.test(all)).toBe(false);
  });

  it("the sink-or-float scene is valid and winnable through the real ladder", () => {
    const scene = step(SPARK_LAB, "sf9").scene!;
    const result = validateSceneSpec(scene);
    expect(result.issues).toEqual([]);

    const s = step(SPARK_LAB, "sf9");
    const outcome = scoreAnswer({ step: s, shell: SPARK, answer: correctAnswerFor(s), priorAttempts: 0, hintsUsed: 0 });
    expect(outcome.result).toBe("correct");
    expect(outcome.advance).toBe(true);
    expect(outcome.starsDelta).toBe(1);

    // Not a rubber stamp: nothing placed, and everything cross-placed, both fail.
    expect(evaluateSceneAnswer(scene, {})).toBe("incorrect");
    const swapped: SceneResponse = { placements: (scene.sources ?? []).map((src) => (src.category === "f" ? 1 : 0)) };
    expect(evaluateSceneAnswer(scene, swapped)).toBe("incorrect");
  });
});

// ---------------------------------------------------------------------------
// Chrono §5.4 — timeline, primary sources, story/facts
// ---------------------------------------------------------------------------

describe("Chrono §5.4: moving west", () => {
  type Passage = Extract<StepVisual, { type: "passage" }>;

  it("carries both primary-source quotes and attributions verbatim", () => {
    const letter = step(CHRONO_WEST, "cw6").visual as Passage;
    expect(letter.type).toBe("passage");
    expect(letter.sentences[0]).toBe(
      "“Amos writes there is land here for any family willing to work it — land of our own at last.”",
    );
    expect(letter.sentences[1]).toBe("— Letter read aloud in the Parker home, 1846");

    const diary = step(CHRONO_WEST, "cw7").visual as Passage;
    expect(diary.sentences[0]).toBe(
      "“We passed three wagons turning back today. The mountains take more than they give, whatever the letters say.”",
    );
    expect(diary.sentences[1]).toBe("— Trail diary of E. Whitcomb, 1849");

    // Passage terms must gloss words that exist in their own text.
    for (const visual of [letter, diary]) {
      const text = visual.sentences.join(" ").toLowerCase();
      for (const { term } of visual.terms ?? []) {
        expect(text.includes(term.toLowerCase()), `glossed "${term}" not in passage`).toBe(true);
      }
    }
  });

  it("'see another perspective' is a real reading move: the doubting voice is the answer", () => {
    const flip = step(CHRONO_WEST, "cw7");
    expect(flip.kind).toBe("mcq");
    expect(flip.choices?.find((c) => c.correct)?.t).toContain("A doubting voice");
    expect(flip.feedbackRight).toContain("a doubting voice");
  });

  it("story paragraph and facts bullets are the design's authored copy, exact", () => {
    const story = step(CHRONO_WEST, "cw4");
    expect(story.chunks?.[0]).toBe(
      "Sarah's family packed everything into one wagon. Her father read a letter from Uncle Amos out loud twice — the part about land, and the part about gold.",
    );
    const facts = step(CHRONO_WEST, "cw5");
    expect(facts.chunks).toEqual([
      "• 1840s: ~400,000 people traveled west on overland trails.",
      "• Main pulls: free/cheap farmland, gold (after 1848), a fresh start.",
      "• The journey took 4–6 months by wagon.",
    ]);
  });

  it("the timeline order step sorts the four design events into 1830 → 1841 → 1848 → 1862", () => {
    const timeline = step(CHRONO_WEST, "cw8");
    expect(timeline.kind).toBe("order");
    const items = timeline.items!;
    const answer = timeline.answer!;
    expect(new Set(answer).size).toBe(items.length);
    const sortedLabels = answer.map((i) => items[i].t);
    expect(sortedLabels).toEqual(["1830 Railroads", "1841 Oregon Trail", "1848 Gold found", "1862 Homestead Act"]);
    // The authored answer really is ascending-year order.
    const years = sortedLabels.map((t) => Number(t.slice(0, 4)));
    expect([...years].sort((a, b) => a - b)).toEqual(years);
  });

  it("the show check carries the design's ok/retry feedback verbatim", () => {
    const check = step(CHRONO_WEST, "cw9");
    expect(check.prompt).toBe("Why did people move west in the 1840s?");
    expect(check.feedbackRight).toBe(
      "You connected the letter to the gold discovery — historians call that corroboration.",
    );
    expect(check.hints[0]).toBe("Check 1848 on the timeline — something shiny changed everything.");
  });
});

// ---------------------------------------------------------------------------
// Pixel §5.5 — run it, watch the output, fix the bug
// ---------------------------------------------------------------------------

describe("Pixel §5.5: the turtle's square", () => {
  const PIXEL = getTutorShell("pixel")!;

  it("the error-coach box copy and the repeat 3 → repeat 4 fix are carried verbatim", () => {
    const fix = step(PIXEL_BUG, "px6");
    expect(fix.prompt).toContain(
      "🔍 Your loop runs 3 times, but the star needs 4 turns. Try changing “repeat 3” to “repeat 4”.",
    );
    expect(fix.choices?.find((c) => c.correct)?.t).toBe("Change “repeat 3” to “repeat 4”");
    // Design ok-feedback, verbatim.
    expect(fix.feedbackRight).toBe("repeat 4 — the turtle drew a perfect square. You debugged like a pro.");
    // Design retry line rides as the first hint, verbatim.
    expect(fix.hints[0]).toBe(
      "The turtle turned 3 times. A square needs one more turn. Where's the number 3 in your code?",
    );
  });

  it("the console run output is carried (as reported output, in the teach step)", () => {
    const teach = step(PIXEL_BUG, "px4");
    const text = (teach.chunks ?? []).join("\n");
    expect(text).toContain("› running…");
    expect(text).toContain("› drew 3 sides 🐢");
    expect(text).toContain("› hmm — that's a triangle, not a square");
  });

  it("the loop body order step uses the design's block vocabulary in the code's order", () => {
    const body = step(PIXEL_BUG, "px5");
    expect(body.kind).toBe("order");
    const sorted = body.answer!.map((i) => body.items![i].t);
    expect(sorted).toEqual(["move forward", "turn right", "draw star"]);
  });

  describe("the CodeGrid debug scene: the bug is real and the fix is reachable", () => {
    const scene: SceneSpec = step(PIXEL_BUG, "px7").scene!;

    /**
     * CodeGrid's deterministic run, re-implemented from its own rules
     * (apps/web .../stage/CodeGrid.tsx): origin top-left, moves clamped to
     * the board. The scene authors no grid, so the renderer's fallback board
     * applies: 5×4, start [0,3], goal [2,1].
     */
    const GRID = { w: 5, h: 4, start: [0, 3] as [number, number], goal: [2, 1] as [number, number] };
    function runs(plan: Array<"u" | "d" | "l" | "r">): boolean {
      let [x, y] = GRID.start;
      for (const dir of plan) {
        if (dir === "u") y -= 1;
        else if (dir === "d") y += 1;
        else if (dir === "l") x -= 1;
        else x += 1;
        x = Math.max(0, Math.min(GRID.w - 1, x));
        y = Math.max(0, Math.min(GRID.h - 1, y));
      }
      return x === GRID.goal[0] && y === GRID.goal[1];
    }

    it("validates, and rides the order step kind CodeGrid dispatches on", () => {
      expect(validateSceneSpec(scene).issues).toEqual([]);
      expect(scene.primitive).toBe("code");
      expect(step(PIXEL_BUG, "px7").kind).toBe("order");
    });

    it("the seeded plan misses the goal (the learner has a real bug to fix)", () => {
      expect(scene.code?.seed?.length ?? 0).toBeGreaterThan(0);
      expect(runs(scene.code!.seed!)).toBe(false);
    });

    it("an edited plan reaches the goal, and that run scores correct through the real ladder", () => {
      // A plan the learner can build with the same arrow chips: two up, two
      // right, from [0,3] to the star at [2,1].
      expect(runs(["u", "u", "r", "r"])).toBe(true);

      // CodeGrid submits the RAW plan { sceneResponse: { plan } } on every
      // run; the server simulates it (C03). A client-asserted reachedGoal
      // is a self-report and never grades correct.
      const s = step(PIXEL_BUG, "px7");
      expect(evaluateSceneAnswer(scene, { plan: ["u", "u", "r", "r"] })).toBe("correct");
      expect(evaluateSceneAnswer(scene, { plan: scene.code!.seed! })).toBe("incorrect");
      expect(evaluateSceneAnswer(scene, { reachedGoal: true })).toBe("incorrect");
      expect(evaluateSceneAnswer(scene, {})).toBe("incorrect");
      const outcome = scoreAnswer({
        step: s,
        shell: PIXEL,
        answer: { sceneResponse: { plan: ["u", "u", "r", "r"] } },
        priorAttempts: 0,
        hintsUsed: 0,
      });
      expect(outcome.result).toBe("correct");
      expect(outcome.advance).toBe(true);
      expect(outcome.masteryDelta).toBe(s.masteryDelta);
    });
  });
});

// ---------------------------------------------------------------------------
// Harmony §5.7 — feelings are never graded, and privacy claims stay true
// ---------------------------------------------------------------------------

describe("Harmony §5.7: how are you feeling?", () => {
  const HARMONY = getTutorShell("harmony")!;
  const feelings = step(HARMONY_FEEL, "hf2");

  it("the four-feeling radiogroup is verbatim, with the Non-Verbal trim to three", () => {
    expect(feelings.choices?.map((c) => `${c.e} ${c.t}`)).toEqual(["😀 Happy", "😟 Worried", "😡 Frustrated", "😴 Tired"]);
    expect(feelings.reduced).toEqual([0, 1, 2]);
  });

  it("no feeling pick can ever be judged — asserted against the real scorer", () => {
    expect(feelings.kind).toBe("checkin");
    for (const s of [feelings, step(HARMONY_FEEL, "hf8"), step(HARMONY_FEEL, "hf9")]) {
      for (let i = 0; i < (s.choices?.length ?? 0); i++) {
        const outcome = scoreAnswer({ step: s, shell: HARMONY, answer: { choiceIndex: i }, priorAttempts: 0, hintsUsed: 0 });
        expect(outcome.result, `${s.id} pick "${s.choices![i].t}" was judged`).toBe("accepted");
        expect(outcome.advance).toBe(true);
      }
    }
    // The exit ticket is deliberately choice-correct-free: that is what makes
    // score.ts treat it as a check-in rather than a graded exit.
    expect((step(HARMONY_FEEL, "hf9").choices ?? []).some((c) => c.correct)).toBe(false);
  });

  it("the show check is a speak step that Harmony's gentle mode always accepts", () => {
    const check = step(HARMONY_FEEL, "hf7");
    expect(check.kind).toBe("speak");
    const outcome = scoreAnswer({ step: check, shell: HARMONY, answer: { transcript: "ehm" }, priorAttempts: 0, hintsUsed: 0 });
    expect(outcome.result).toBe("accepted");
    expect(outcome.starsDelta).toBe(1);
  });

  it("carries the design's per-feeling response copy verbatim", () => {
    const teach = step(HARMONY_FEEL, "hf3");
    expect(teach.chunks).toContain("Every feeling is okay. Feelings give us information. 💜");
    expect(teach.chunks).toContain("Happy is wonderful — let's carry it into a scenario.");
    expect(teach.chunks).toContain("Worried makes sense sometimes. Want to breathe together first?");
    expect(teach.chunks).toContain("Frustration means you care. Let's cool the engine, then look at what happened.");
    expect(teach.chunks).toContain("Tired is real. A slow activity might fit better right now.");
  });

  it("the scenario button became a real step carrying the design's scenario line", () => {
    const scenario = step(HARMONY_FEEL, "hf5");
    expect(scenario.kind).toBe("guided");
    expect(scenario.prompt).toContain("“Two friends want different games.”");
    expect((scenario.choices ?? []).some((c) => c.correct)).toBe(true);
  });

  it("'Breathe with me' points at the shell's REAL breathing surface, by its real label", () => {
    const breathe = step(HARMONY_FEEL, "hf4");
    const text = (breathe.chunks ?? []).join("\n");
    expect(text).toContain("“Take a break”");
    // The label must match the shipped support-item string, or the copy
    // points learners at a button that does not exist.
    const enJson = fileURLToPath(new URL("../../../apps/web/messages/en.json", import.meta.url));
    const messages = JSON.parse(readFileSync(enJson, "utf8")) as { learner: { lesson: { takeBreak: string } } };
    expect(messages.learner.lesson.takeBreak).toBe("Take a break");
  });

  it("TRUTH GUARD: the lesson never claims reflections are private or unshared", () => {
    // Step responses persist server-side (StepOutcome.response) and the
    // reflect-stage chip text surfaces to adults as SessionSummary.confidence
    // — so "never shared" / "stays yours" would be false. "Never scored" is
    // true and allowed; sharing claims are not.
    const all = learnerStrings(HARMONY_FEEL).join("\n");
    expect(/never shared|not shared|stays yours|stays between us|no one (else )?(can|will) see|private reflection/i.test(all)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Copy safety (same audits the rest of the store passes)
// ---------------------------------------------------------------------------

describe("workbench lesson copy", () => {
  const FORBIDDEN = /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning|remedial|below grade)\b/i;
  /** No invented learner history, counts, streaks or "students like you". */
  const FABRICATED =
    /\b(last (time|week)|yesterday|your streak|\d+ (other )?(students|learners|kids)|most (students|learners|kids)|students like you|\d+% of)\b/i;

  it("never leaks clinical or internal vocabulary, and never invents learner data", () => {
    for (const template of NEW_TEMPLATES) {
      for (const text of learnerStrings(template)) {
        expect(FORBIDDEN.test(text), `${template.id}: "${text}"`).toBe(false);
        expect(FABRICATED.test(text), `${template.id}: invented learner data in "${text}"`).toBe(false);
      }
    }
  });

  it("the whole batch survives a golden first-try-correct pass through the real scorer", () => {
    for (const template of NEW_TEMPLATES) {
      const shell = getTutorShell(template.tutorSlug as never)!;
      for (const s of template.lesson.steps) {
        const outcome = scoreAnswer({ step: s, shell, answer: correctAnswerFor(s), priorAttempts: 0, hintsUsed: 0 });
        expect(
          ["correct", "accepted"],
          `${template.id}/${s.id} (${s.kind}) scored ${outcome.result}`,
        ).toContain(outcome.result);
        expect(outcome.advance, `${template.id}/${s.id} did not advance`).toBe(true);
      }
    }
  });
});
