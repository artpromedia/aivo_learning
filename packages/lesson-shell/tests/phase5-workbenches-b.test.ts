/**
 * Phase 5 workbenches B — Atlas (W2 §5.8), Cadence (§5.9), Lingua (§5.11),
 * Muse (§5.14) authored as lesson content over the existing shell.
 *
 * Two failure classes this suite exists to prevent:
 *
 *  1. An activity a learner cannot pass. Every scene-backed step here is
 *     checked with the response shape its REAL renderer submits
 *     (RhythmPads `{echoed}`, StageScene `{placements}`, InkPanel `{}`),
 *     through `evaluateSceneAnswer` AND the real `scoreAnswer` ladder — and
 *     a plausible wrong response must be rejected, so none of it is a
 *     rubber stamp.
 *
 *  2. A dishonest claim. The Atlas map is an external blocker (backend
 *     dependency ledger, blocker 1): the lesson must carry the truthful
 *     "isn't ready yet" line and never a fake/interactive-map claim. The
 *     Cadence captions cannot render through RhythmPads, so no copy may
 *     claim captioning. Muse must stay unscored so "No grades in art" is a
 *     true sentence, and must not offer a camera it does not have.
 */
import { describe, expect, it } from "vitest";
import { evaluateSceneAnswer, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { validateSceneSpec } from "@aivo/content-pack/scene-spec";
import { getSeedScene } from "@aivo/content-pack/scenes";
import { correctAnswerFor } from "../src/answer-key.js";
import { getTutorShell } from "../src/registry.js";
import { scoreAnswer } from "../src/score.js";
import { getTemplateById, getTemplatesForTutor } from "../src/templates/index.js";
import { ATLAS_TEMPLATES } from "../src/templates/atlas.js";
import { CADENCE_TEMPLATES } from "../src/templates/cadence.js";
import { LINGUA_TEMPLATES } from "../src/templates/lingua.js";
import { MUSE_TEMPLATES } from "../src/templates/muse.js";
import { isScoredKind, LESSON_STAGES, lessonSchema } from "../src/types.js";
import type { LessonTemplate, Step } from "../src/types.js";

// ---------------------------------------------------------------------------
// The four workbench lessons under test
// ---------------------------------------------------------------------------

function mustFind(pack: LessonTemplate[], id: string): LessonTemplate {
  const found = pack.find((t) => t.id === id);
  if (!found) throw new Error(`template ${id} is missing from its pack`);
  return found;
}

const ATLAS = mustFind(ATLAS_TEMPLATES, "atlas.match-place-to-clue.v1");
const CADENCE = mustFind(CADENCE_TEMPLATES, "cadence.eight-count-beat.v1");
const LINGUA = mustFind(LINGUA_TEMPLATES, "lingua.cat-drinks-milk.v1");
const MUSE = mustFind(MUSE_TEMPLATES, "muse.morning-picture.v1");
const WORKBENCH_TEMPLATES = [ATLAS, CADENCE, LINGUA, MUSE];

/** Every learner-visible string of a lesson (mirrors templates.test.ts). */
function learnerStrings(template: LessonTemplate): string[] {
  const lesson = template.lesson;
  return [
    lesson.title, lesson.objective, lesson.why, lesson.byEnd, lesson.nextUp,
    ...(lesson.homeworkTie ? [lesson.homeworkTie] : []),
    ...lesson.already,
    ...lesson.steps.flatMap((s) => [
      s.prompt, s.simplePrompt ?? "", s.title ?? "", s.brainWhy ?? "", s.readAloud ?? "",
      s.feedbackRight ?? "", s.anotherWay ?? "",
      ...s.hints, ...(s.chunks ?? []), ...(s.vocab ?? []),
      ...(s.choices ?? []).map((c) => c.t),
      ...(s.items ?? []).map((i) => i.t),
      ...(s.scene ? [s.scene.prompt, s.scene.greet ?? "", s.scene.nudge ?? "", s.scene.oops ?? "", s.scene.win ?? ""] : []),
      ...(s.visual?.type === "scene" ? [s.visual.caption] : []),
    ]),
  ].filter(Boolean);
}

// ---------------------------------------------------------------------------
// Registration + structure
// ---------------------------------------------------------------------------

describe("registration", () => {
  it("all four workbench lessons are registered and reachable by id", () => {
    for (const template of WORKBENCH_TEMPLATES) {
      const slug = template.tutorSlug as "atlas" | "cadence" | "lingua" | "muse";
      expect(getTemplatesForTutor(slug).map((t) => t.id)).toContain(template.id);
      expect(getTemplateById(template.id)?.id).toBe(template.id);
    }
  });

  it("keeps each tutor's curated deep script first (selector ties break on registration order)", () => {
    expect(getTemplatesForTutor("atlas")[0].id).toBe("atlas.continents-and-oceans.v1");
    expect(getTemplatesForTutor("cadence")[0].id).toBe("cadence.copy-the-beat.v1");
    expect(getTemplatesForTutor("lingua")[0].id).toBe("lingua.greetings-in-spanish.v1");
    expect(getTemplatesForTutor("muse")[0].id).toBe("muse.shapes-become-animals.v1");
  });
});

describe("complete, valid lessons", () => {
  it.each(WORKBENCH_TEMPLATES.map((t) => [t.id, t] as const))("%s parses against lessonSchema", (_id, template) => {
    const parsed = lessonSchema.safeParse(template.lesson);
    expect(parsed.success ? "" : JSON.stringify(parsed.error.issues, null, 2)).toBe("");
  });

  it.each(WORKBENCH_TEMPLATES.map((t) => [t.id, t] as const))(
    "%s walks all six stages in order with unique step ids and a scored activity",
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
      expect(steps.filter((s) => isScoredKind(s.kind)).length).toBeGreaterThan(0);
    },
  );

  it("step ids are unique across the whole workbench pack", () => {
    const ids = WORKBENCH_TEMPLATES.flatMap((t) => t.lesson.steps.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every mcq/guided/exit step carries a correct choice and reduced subsets keep it", () => {
    for (const template of WORKBENCH_TEMPLATES) {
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

  it("show-stage checks are marked and carry a free first hint", () => {
    for (const template of WORKBENCH_TEMPLATES) {
      const checks = template.lesson.steps.filter((s) => s.stage === "show" && isScoredKind(s.kind));
      expect(checks.length, `${template.id}: no show-stage check`).toBeGreaterThan(0);
      for (const check of checks) {
        expect(check.isCheck, `${template.id}/${check.id}`).toBe(true);
        expect(check.noHintPenalty, `${template.id}/${check.id}`).toBe(true);
      }
    }
  });

  it("scene-backed steps defer scaffolding to the scene's own ladder (no second hint stack)", () => {
    for (const template of WORKBENCH_TEMPLATES) {
      for (const step of template.lesson.steps) {
        if (step.scene) expect(step.hints, `${template.id}/${step.id}`).toEqual([]);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// The one that matters: a learner can actually pass every step
// ---------------------------------------------------------------------------

describe("every authored step is winnable through the real scorer", () => {
  it.each(WORKBENCH_TEMPLATES.map((t) => [t.id, t] as const))("%s: correctAnswerFor scores correct/accepted and advances", (_id, template) => {
    const shell = getTutorShell(template.tutorSlug)!;
    for (const step of template.lesson.steps) {
      const outcome = scoreAnswer({
        step,
        shell,
        answer: correctAnswerFor(step),
        priorAttempts: 0,
        hintsUsed: 0,
      });
      expect(
        ["correct", "accepted"],
        `${template.id}/${step.id} (${step.kind}) scored ${outcome.result}`,
      ).toContain(outcome.result);
      expect(outcome.advance, `${template.id}/${step.id} did not advance`).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Atlas §5.8 — clue matching real, map truthfully absent
// ---------------------------------------------------------------------------

describe("Atlas — match the place to its clue", () => {
  const stepById = (id: string): Step => ATLAS.lesson.steps.find((s) => s.id === id)!;

  it("carries the design's three place/clue pairs as real answer-checked matches", () => {
    // Clue → correct place, with the design's exact copy.
    const guided = stepById("ea5");
    expect(guided.prompt).toContain("Africa's highest peak");
    expect(guided.choices!.find((c) => c.correct)!.t).toBe("Kilimanjaro");

    const nile = stepById("ea6");
    expect(nile.prompt).toContain("It flows north to the sea");
    expect(nile.choices!.find((c) => c.correct)!.t).toBe("The Nile");

    const zanzibar = stepById("ea7");
    expect(zanzibar.prompt).toContain("An island of spices");
    expect(zanzibar.choices!.find((c) => c.correct)!.t).toBe("Zanzibar");

    // FBOK lands exactly when the third place is matched (design §4.6).
    expect(zanzibar.feedbackRight).toBe("Three for three — you used the clue words like a real explorer.");
  });

  it("is a real matching interaction, not the prototype's cumulative check-off", () => {
    const shell = getTutorShell("atlas")!;
    const nile = stepById("ea6");
    const wrongIdx = nile.choices!.findIndex((c) => !c.correct);
    const wrong = scoreAnswer({ step: nile, shell, answer: { choiceIndex: wrongIdx }, priorAttempts: 0, hintsUsed: 0 });
    expect(wrong.result).toBe("incorrect");
    expect(wrong.advance).toBe(false);
    expect(wrong.revealHint).toBe(nile.hints[0]);
  });

  it("the map slot is the ledger's truthful absent state — never a fake map", () => {
    const teach = ATLAS.lesson.steps.find((s) => s.kind === "teach")!;
    const chunkText = (teach.chunks ?? []).join(" ").toLowerCase();
    // Backend dependency ledger, external blocker 1 — approved framing.
    expect(chunkText).toContain("map for this lesson isn't ready yet");
    // And nothing anywhere claims a map the lesson does not have.
    for (const text of learnerStrings(ATLAS)) {
      expect(/interactive map|on the map below|tap the map/i.test(text), `fake map claim: "${text}"`).toBe(false);
    }
  });

  it("ships the keyboard note only because it is true of the interaction used", () => {
    const teach = ATLAS.lesson.steps.find((s) => s.kind === "teach")!;
    const chunkText = (teach.chunks ?? []).join(" ");
    expect(chunkText).toContain("Tab moves between places, Enter picks");
    // The matching steps ARE choice steps (focusable buttons: Tab + Enter).
    for (const id of ["ea5", "ea6", "ea7", "ea8"]) {
      const step = stepById(id);
      expect(["mcq", "guided"]).toContain(step.kind);
      expect((step.choices ?? []).length).toBeGreaterThan(1);
    }
  });
});

// ---------------------------------------------------------------------------
// Cadence §5.9 — what RhythmPads can truthfully express
// ---------------------------------------------------------------------------

describe("Cadence — the eight-count beat", () => {
  const padsStep = CADENCE.lesson.steps.find((s) => s.kind === "pads")!;
  const scene = padsStep.scene!;

  it("the pads step rides the registered seed scene and validates", () => {
    expect(scene.sceneId).toBe("cadence-eight-count-echo");
    expect(getSeedScene("cadence-eight-count-echo")?.sceneId).toBe("cadence-eight-count-echo");
    const result = validateSceneSpec(scene);
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("expresses the design's 2 instruments and default pattern (drum 1&5, clap 3&7 → boom · clap · boom · clap)", () => {
    expect(scene.primitive).toBe("pads");
    expect(scene.pads?.map((p) => p.emoji)).toEqual(["🥁", "👏"]);
    expect(scene.pads?.map((p) => p.label)).toEqual(["drum", "clap"]);
    // The sounding beats of the §5.9 default pattern, in count order.
    expect(scene.answer).toEqual({ kind: "echo", pattern: [0, 1, 0, 1] });
  });

  it("the RhythmPads-shaped echo response evaluates correct; wrong or short echoes are rejected", () => {
    // RhythmPads submits { sceneResponse: { echoed } } once the pattern is
    // played back in full.
    expect(evaluateSceneAnswer(scene, { echoed: [0, 1, 0, 1] })).toBe("correct");
    expect(evaluateSceneAnswer(scene, { echoed: [1, 0, 1, 0] })).toBe("incorrect");
    expect(evaluateSceneAnswer(scene, { echoed: [0, 1] })).toBe("incorrect");
    expect(evaluateSceneAnswer(scene, {})).toBe("incorrect");

    const shell = getTutorShell("cadence")!;
    const outcome = scoreAnswer({
      step: padsStep,
      shell,
      answer: { sceneResponse: { echoed: [0, 1, 0, 1] } satisfies SceneResponse },
      priorAttempts: 0,
      hintsUsed: 0,
    });
    expect(outcome.result).toBe("correct");
    expect(outcome.advance).toBe(true);
    expect(outcome.masteryDelta).toBe(padsStep.masteryDelta);
  });

  it("never claims captions — RhythmPads renders none", () => {
    // §5.9's "Sound is captioned" line ships ONLY if captions render; they
    // do not on this path, so no copy may claim them.
    for (const text of learnerStrings(CADENCE)) {
      expect(/caption/i.test(text), `caption claim: "${text}"`).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Lingua §5.11 — say it, then build the checked sentence
// ---------------------------------------------------------------------------

describe("Lingua — el gato bebe leche", () => {
  const buildStep = LINGUA.lesson.steps.find((s) => s.kind === "manipulate")!;
  const scene = buildStep.scene!;
  const speakStep = LINGUA.lesson.steps.find((s) => s.kind === "speak")!;

  it("the sentence scene is the registered seed, valid, with the design's exact copy", () => {
    expect(scene.sceneId).toBe("lingua-cat-drinks-milk");
    expect(getSeedScene("lingua-cat-drinks-milk")?.sceneId).toBe("lingua-cat-drinks-milk");
    const result = validateSceneSpec(scene);
    expect(result.issues).toEqual([]);
    expect(scene.prompt).toBe("Build the sentence: “The cat drinks milk.”");
    expect(scene.win).toBe("¡Muy bien! Your sentence has all three parts: who, does, what.");
    expect(scene.oops).toBe("'Bebe' goes before 'leche' — who does it, then what they do.");
    expect(scene.nudge).toContain("leche = milk");
  });

  it("draws the design's sentence row: El · gato pre-placed, bank of bebe · leche · pan · come", () => {
    expect(scene.sources?.map((s) => s.label)).toEqual(["El", "gato", "bebe", "leche", "pan", "come"]);
    expect(scene.sources?.[0].prePlaced).toBe(0);
    expect(scene.sources?.[1].prePlaced).toBe(1);
    // pan / come are distractors — no slot accepts them, they stay home.
    expect(scene.sources?.[4].category).toBe("x");
    expect(scene.sources?.[5].category).toBe("x");
    // Target-language words keep their own script and their own voice.
    expect(scene.targetVoice).toBe("es-ES");
    for (const source of scene.sources ?? []) expect(source.lang).toBe("es");
  });

  it("checks the sentence deterministically — the deliberate improvement over the unchecked prototype", () => {
    // StageScene submits { placements } indexed by source. Correct build:
    // El→1st, gato→2nd, bebe→3rd, leche→4th; distractors stay home.
    expect(evaluateSceneAnswer(scene, { placements: [0, 1, 2, 3, -1, -1] })).toBe("correct");
    // 'bebe' and 'leche' swapped is NOT accepted.
    expect(evaluateSceneAnswer(scene, { placements: [0, 1, 3, 2, -1, -1] })).toBe("incorrect");
    // A distractor in a slot is NOT accepted.
    expect(evaluateSceneAnswer(scene, { placements: [0, 1, -1, 3, 2, -1] })).toBe("incorrect");
    // An unfinished sentence is NOT accepted.
    expect(evaluateSceneAnswer(scene, { placements: [0, 1, 2, -1, -1, -1] })).toBe("incorrect");

    const shell = getTutorShell("lingua")!;
    const outcome = scoreAnswer({
      step: buildStep,
      shell,
      answer: { sceneResponse: { placements: [0, 1, 2, 3, -1, -1] } },
      priorAttempts: 0,
      hintsUsed: 0,
    });
    expect(outcome.result).toBe("correct");
    expect(outcome.advance).toBe(true);
    expect(outcome.masteryDelta).toBe(buildStep.masteryDelta);
  });

  it("the say-it step seeds the sentence; speech and taps remain unscored participation", () => {
    expect(speakStep.micSeed).toBe("El gato bebe leche");
    const shell = getTutorShell("lingua")!;
    const spoken = scoreAnswer({ step: speakStep, shell, answer: { transcript: "el gato bebe leche" }, priorAttempts: 0, hintsUsed: 0 });
    expect(spoken.result).toBe("accepted");
    expect(spoken.masteryDelta).toBe(0);
    // "Tap the words instead — both count" must be true of the scorer.
    const tapped = scoreAnswer({ step: speakStep, shell, answer: { saidAloud: true }, priorAttempts: 0, hintsUsed: 0 });
    expect(tapped.result).toBe("accepted");
    expect(tapped.masteryDelta).toBe(0);
    expect(tapped.advance).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Muse §5.14 — unscored canvas, real inspiration, no camera pretense
// ---------------------------------------------------------------------------

describe("Muse — a picture that feels like morning", () => {
  const inkStep = MUSE.lesson.steps.find((s) => s.kind === "ink")!;
  const scene = inkStep.scene!;

  it("the canvas is the registered ink seed with the design's exact prompt, unscored by construction", () => {
    expect(scene.sceneId).toBe("muse-morning-picture");
    expect(getSeedScene("muse-morning-picture")?.sceneId).toBe("muse-morning-picture");
    expect(validateSceneSpec(scene).issues).toEqual([]);
    expect(scene.primitive).toBe("ink");
    expect(scene.prompt).toBe("Make a picture that feels like 'morning'.");
    // Design sub-line trimmed of "Any colors." — the greet renders beside a
    // fixed two-ink toolbar, so the inventory claim would be false.
    expect(scene.greet).toBe("Any idea is the right idea. No grades.");
    expect(scene.answer).toEqual({ kind: "none" });
    // InkPanel submits an empty acceptance — every drawing advances.
    expect(evaluateSceneAnswer(scene, {})).toBe("accepted");
  });

  it("'No grades in art' is literally true: Muse is unscored and the canvas grants no mastery", () => {
    const shell = getTutorShell("muse")!;
    expect(shell.scoringMode).toBe("unscored_reflective");
    const outcome = scoreAnswer({ step: inkStep, shell, answer: { sceneResponse: {} }, priorAttempts: 0, hintsUsed: 0 });
    expect(outcome.result).toBe("accepted");
    expect(outcome.masteryDelta).toBe(0);
    expect(outcome.advance).toBe(true);
  });

  it("ships the design's true lines: the no-grades promise and the inspiration card", () => {
    const strings = learnerStrings(MUSE);
    expect(strings.some((s) => s.includes("No grades in art — only your ideas."))).toBe(true);
    expect(strings.some((s) => s.includes("What color is the first sound you hear at breakfast?"))).toBe(true);
  });

  it("never offers the camera or a palette the renderer does not have", () => {
    // §5.14's "Photograph my real artwork" has no capture path in the shell,
    // and InkPanel's colors are fixed — so no copy may promise either.
    for (const text of learnerStrings(MUSE)) {
      expect(/photograph|camera|📸|palette|swatch/i.test(text), `unshippable claim: "${text}"`).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Copy safety
// ---------------------------------------------------------------------------

describe("workbench lesson copy", () => {
  const FORBIDDEN = /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning|remedial|below grade)\b/i;
  /** No invented learner history, counts, streaks or "students like you". */
  const FABRICATED =
    /\b(last (time|week)|yesterday|your streak|\d+ (other )?(students|learners|kids)|most (students|learners|kids)|students like you|\d+% of)\b/i;

  it("never leaks clinical or internal vocabulary, and never invents learner data", () => {
    for (const template of WORKBENCH_TEMPLATES) {
      for (const text of learnerStrings(template)) {
        expect(FORBIDDEN.test(text), `${template.id}: "${text}"`).toBe(false);
        expect(FABRICATED.test(text), `${template.id}: invented learner data in "${text}"`).toBe(false);
      }
    }
  });
});
