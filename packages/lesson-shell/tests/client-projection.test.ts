/**
 * A06 / C03: the lesson a learner client receives carries NO answer key —
 * not on ordinary steps and not inside scene subtrees — and the only way a
 * client learns a right answer is the server-authorized `reveal` built from
 * the STORED step.
 *
 * These assertions run over every authored template and every content-pack
 * scene, not a hand-picked fixture: the failure mode being guarded is a
 * new step kind, authored field or scene answer kind that quietly
 * reintroduces a key. Scene blocks are NOT exempt: `sceneKeyPaths` is the
 * kind-aware scanner from `@aivo/content-pack/scene-client` (a `range`
 * target is a visible teaching target; a `count` target is the key).
 */
import { describe, expect, it } from "vitest";
import { evaluateSceneAnswer } from "@aivo/content-pack/scene-answer";
import {
  SCENE_SERVER_HELD_ANSWER_FIELDS,
  SCENE_SERVER_HELD_COPY_FIELDS,
  SCENE_VISIBLE_TARGETS,
  sceneKeyPaths,
  type ClientSceneSpec,
} from "@aivo/content-pack/scene-client";
import { ALL_TUTORS_SCENES, BAND_SCENES, SEED_SCENES } from "@aivo/content-pack/scenes";
import type { SceneAnswer, SceneSpec } from "@aivo/content-pack/scene-spec";
import {
  correctAnswerFor,
  correctSceneResponse,
  projectLessonForClient,
  projectStepForClient,
  projectStepsForClient,
  revealFor,
  stepCopyPaths,
  teachingWireForClient,
} from "../src/answer-key.js";
import { generateTeachingSegment } from "../src/teaching-generators.js";
import { applyTeachingEvent, teachingLedgerOf, validateTeachingEvent } from "../src/teaching-runtime.js";
import { effectiveScaffolds, scoreAnswer } from "../src/score.js";
import { getTutorShell, HOMEWORK_SHELL, TUTOR_SHELLS } from "../src/registry.js";
import { planContinuation } from "../src/reteach.js";
import { initShellState } from "../src/machine.js";
import { sceneToStep } from "../src/scene-steps.js";
import { getAllTemplates, HOMEWORK_TEMPLATE } from "../src/templates/index.js";
import { STEP_SERVER_HELD_COPY_FIELDS, isScoredKind, type ClientLesson, type ClientStep, type Lesson, type Step } from "../src/types.js";

const ALL_SCENES: SceneSpec[] = [...SEED_SCENES, ...ALL_TUTORS_SCENES, ...BAND_SCENES];
const TEMPLATES = [...getAllTemplates(), HOMEWORK_TEMPLATE];
const SCENE_KINDS = Object.keys(SCENE_SERVER_HELD_ANSWER_FIELDS) as Array<SceneAnswer["kind"]>;

/**
 * Deep scan for EVERY server-held field anywhere in a wire payload: the
 * step-level keys, the step's server-served scaffold copy (feedbackRight /
 * anotherWay / hints — C03 fix-3) plus, inside scene subtrees, the
 * kind-aware scene keys and the scene's win/nudge/another copy. Local answer
 * indexes in unscored teaching choices are intentionally client-visible.
 */
function keyLeaks(value: unknown, path = ""): string[] {
  const stepLevel = (v: unknown, p: string): string[] => {
    if (Array.isArray(v)) return v.flatMap((x, i) => stepLevel(x, `${p}[${i}]`));
    if (!v || typeof v !== "object") return [];
    const found: string[] = [];
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      const here = p ? `${p}.${k}` : k;
      if (k === "scene") {
        // Scene subtrees are scanned by the scene-aware scanner below —
        // `answer` and `correct` mean different things inside a scene.
        continue;
      }
      const localTeachingChoice = k === "correct" &&
        /\.teaching\.model\.(?:guided|misconception\.fresh)\.correct$/.test(here);
      if ((k === "correct" && !localTeachingChoice) || k === "answer" || k === "masteryDelta") found.push(here);
      found.push(...stepLevel(x, here));
    }
    return found;
  };
  return [...stepLevel(value, path), ...stepCopyPaths(value, path), ...sceneKeyPaths(value, path)];
}

/** The scene steps every template serves, with their stored scene. */
function templateSceneSteps(): Array<{ templateId: string; step: Step; scene: SceneSpec }> {
  return TEMPLATES.flatMap((t) =>
    t.lesson.steps.flatMap((step) => (step.scene ? [{ templateId: t.id, step, scene: step.scene }] : [])),
  );
}

describe("projectLessonForClient strips every server-held key, including inside scene subtrees", () => {
  it.each([
    "gen-nova-ccss-math-4-g-a-1-g4-d4#s2/auto",
    "gen-nova-ccss-math-4-nbt-b-4-g4-d3#s2/auto",
    "nova.comparing-fractions.v1#n4/auto",
  ])("keeps teaching identities opaque and stable on every projection: %s", (segmentId) => {
    const teaching = generateTeachingSegment(
      { kind: "fraction_area", numerator: 2, denominator: 5 },
      { segmentId },
    )!;
    const step: Step = { id: "s2", kind: "teach", stage: "learn", prompt: "Explore fractions.", hints: [], teaching };
    const lesson: Lesson = { ...HOMEWORK_TEMPLATE.lesson, steps: [step] };
    const before = JSON.stringify(lesson);
    const projected = projectStepForClient(step);
    const publicId = projected.teaching!.segmentId;
    expect(publicId).toMatch(/^teach-[a-f0-9]{64}$/);
    expect(publicId).not.toBe(segmentId);
    expect(projected.teaching).toEqual({ ...teaching, segmentId: publicId });
    expect(projectLessonForClient(lesson).steps[0]).toEqual(projected);
    expect(projectStepsForClient([step])[0]).toEqual(projected);
    expect(projectStepForClient({ ...step, teaching: { ...teaching, segmentId: `${segmentId}-other` } }).teaching!.segmentId).not.toBe(publicId);

    const at = "2026-11-09T10:00:00.000Z";
    const legacy = applyTeachingEvent(teachingLedgerOf({}), "teaching_cursor", step.id, {
      segmentId, stage: "model", beat: 2,
    }, at);
    const wire = teachingWireForClient({ teaching: legacy });
    expect(wire.teachingCursor).toEqual({ ...legacy.cursor, segmentId: publicId });
    expect(legacy.cursor!.segmentId).toBe(segmentId);
    const payload = { segmentId: publicId, stage: "model", beat: 2 };
    expect(validateTeachingEvent("teaching_cursor", step.id, payload).ok).toBe(true);
    const roundTrip = applyTeachingEvent(legacy, "teaching_cursor", step.id, payload, at);
    expect(teachingWireForClient({ teaching: roundTrip })).toEqual(wire);
    expect(JSON.stringify(lesson)).toBe(before);
  });

  it("preserves absent teaching cursors and cursors without a segment", () => {
    expect(teachingWireForClient({}).teachingCursor).toBeNull();
    const teaching = applyTeachingEvent(teachingLedgerOf({}), "teaching_cursor", "s2", {
      stage: "model", beat: 0,
    }, "2026-11-09T10:00:00.000Z");
    expect(teachingWireForClient({ teaching }).teachingCursor).toEqual(teaching.cursor);
  });

  it("from every step of every authored template (no scene exemption)", () => {
    let checked = 0;
    let sceneSteps = 0;
    for (const template of TEMPLATES) {
      const wire = projectLessonForClient(template.lesson);
      expect(keyLeaks(wire), template.id).toEqual([]);
      expect(wire.steps.length).toBe(template.lesson.steps.length);
      for (const step of wire.steps) {
        expect(step.choices?.some((c) => "correct" in c) ?? false).toBe(false);
        expect(step.subjects?.some((c) => "correct" in c) ?? false).toBe(false);
        expect("answer" in step).toBe(false);
        expect("masteryDelta" in step).toBe(false);
        // C03 fix-3: scaffold copy is served on the verdict / by the ladder,
        // never before the answer; the client keeps the rung count only.
        for (const field of STEP_SERVER_HELD_COPY_FIELDS) expect(field in step, `${template.id}/${step.id}: ${field}`).toBe(false);
        expect(typeof step.hintCount).toBe("number");
        expect(typeof step.hasAnotherWay).toBe("boolean");
        if (step.teaching?.model.kind !== "fraction_area" && step.teaching) {
          expect(Number.isInteger(step.teaching.model.guided.correct)).toBe(true);
        }
        if (step.scene) {
          sceneSteps += 1;
          for (const field of SCENE_SERVER_HELD_ANSWER_FIELDS[step.scene.answer.kind]) {
            expect(field in step.scene.answer, `${template.id}/${step.id}: scene.answer.${field}`).toBe(false);
          }
          expect("missing" in (step.scene.bandActivity ?? {})).toBe(false);
          for (const field of SCENE_SERVER_HELD_COPY_FIELDS) expect(field in step.scene, `${template.id}/${step.id}: scene.${field}`).toBe(false);
        }
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(sceneSteps).toBeGreaterThan(10);
  });

  it("from every scene in the content pack played as a step — every answer kind", () => {
    const kindsSeen = new Set<string>();
    for (const scene of ALL_SCENES) {
      const stored = sceneToStep(scene);
      const wire = projectStepForClient(stored);
      kindsSeen.add(scene.answer.kind);
      expect(keyLeaks({ steps: [wire] }), scene.sceneId).toEqual([]);
      // The stored step still leaks exactly its keys (the scanner is not blind).
      const storedLeaks = keyLeaks({ steps: [stored] });
      const expectedSceneKeys = SCENE_SERVER_HELD_ANSWER_FIELDS[scene.answer.kind]
        .filter((field) => Object.prototype.hasOwnProperty.call(scene.answer, field))
        .map((f) => `steps[0].scene.answer.${f}`);
      if (scene.bandActivity?.kind === "coordplot") expectedSceneKeys.unshift("steps[0].scene.bandActivity.missing");
      for (const key of expectedSceneKeys) expect(storedLeaks, scene.sceneId).toContain(key);
    }
    for (const kind of SCENE_KINDS) expect(kindsSeen.has(kind), `no scene with answer kind "${kind}"`).toBe(true);
  });

  it("keeps everything a renderer needs (ids, prompts, choices text, hint COUNT, scene stimulus, a11y) — scaffold copy itself is server-served", () => {
    for (const template of TEMPLATES) {
      const wire = projectLessonForClient(template.lesson);
      expect(wire.title).toBe(template.lesson.title);
      expect(wire.skillCode).toBe(template.lesson.skillCode);
      template.lesson.steps.forEach((stored, i) => {
        const step = wire.steps[i];
        expect(step.id).toBe(stored.id);
        expect(step.kind).toBe(stored.kind);
        expect(step.stage).toBe(stored.stage);
        expect(step.prompt).toBe(stored.prompt);
        // C03 fix-3: the ladder UI needs the rung count and whether another
        // way exists; the lines themselves arrive from the server (charged).
        // The count is what the SERVER will serve: the step's own rungs, else
        // its scene's nudge / another (hand-authored scene steps carry `hints: []`).
        const served = effectiveScaffolds(stored);
        expect(step.hintCount).toBe(served.hints.length);
        expect(step.hasAnotherWay).toBe(Boolean(served.anotherWay));
        expect("hints" in step).toBe(false);
        expect("anotherWay" in step).toBe(false);
        expect("feedbackRight" in step).toBe(false);
        expect(step.micSeed).toBe(stored.micSeed);
        expect(step.isCheck).toBe(stored.isCheck);
        expect(step.noHintPenalty).toBe(stored.noHintPenalty);
        expect(step.items).toEqual(stored.items);
        // `reduced` is an accommodation payload: absent unless the session's
        // render profile has reducedChoices on (an index subset that is
        // guaranteed to contain the key is an elimination hint otherwise).
        expect(step.reduced, `${step.id}: reduced off the wire without the flag`).toBeUndefined();
        expect(projectStepForClient(stored, { reducedChoices: true }).reduced).toEqual(stored.reduced);
        expect(step.visual).toEqual(stored.visual);
        expect(step.moves).toBe(stored.moves);
        expect((step.choices ?? []).map((c) => c.t)).toEqual((stored.choices ?? []).map((c) => c.t));
        expect((step.choices ?? []).map((c) => c.e)).toEqual((stored.choices ?? []).map((c) => c.e));
        if (stored.scene) {
          const scene = step.scene!;
          // Everything but the scoring rule and the server-served copy
          // (win / nudge / another — C03 fix-3) is byte-identical …
          const { answer: sa, bandActivity: sb, win: _w, nudge: _n, another: _a, ...storedRest } = stored.scene;
          const { answer: wa, bandActivity: wb, ...wireRest } = scene;
          expect(wireRest).toEqual(storedRest);
          // … the rule keeps its kind and its visible teaching target …
          expect(wa.kind).toBe(sa.kind);
          for (const field of SCENE_VISIBLE_TARGETS[sa.kind]) {
            expect((wa as Record<string, unknown>)[field], `${step.id}: scene.answer.${field}`).toEqual(
              (sa as Record<string, unknown>)[field],
            );
          }
          if (sa.kind === "choice" && wa.kind === "choice") {
            expect(wa.question).toBe(sa.question);
            expect(wa.reduced, `${step.id}: scene reduced off the wire without the flag`).toBeUndefined();
            const accommodated = projectStepForClient(stored, { reducedChoices: true }).scene!.answer;
            expect(accommodated.kind === "choice" ? accommodated.reduced : null).toEqual(sa.reduced);
          }
          // … and the band payload keeps its stimulus (points, claim, sentences, given corners).
          if (sb && sb.kind !== "coordplot") expect(wb).toEqual(sb);
          if (sb?.kind === "coordplot") expect(wb).toEqual({ kind: "coordplot", given: sb.given });
        } else {
          expect(step.scene).toBeUndefined();
        }
      });
    }
  });

  it("does not mutate the stored lesson (the server still grades from it) — ordinary and scene steps", () => {
    for (const template of TEMPLATES) {
      const before = JSON.stringify(template.lesson);
      projectLessonForClient(template.lesson);
      projectStepsForClient(template.lesson.steps);
      expect(JSON.stringify(template.lesson), template.id).toBe(before);
    }
    const template = TEMPLATES.find((t) => t.lesson.steps.some((s) => s.kind === "mcq"))!;
    const mcq = template.lesson.steps.find((s) => s.kind === "mcq")!;
    const shell = getTutorShell(template.tutorSlug) ?? HOMEWORK_SHELL;
    expect(
      scoreAnswer({ step: mcq, shell, answer: correctAnswerFor(mcq), priorAttempts: 0, hintsUsed: 0 }).result,
    ).toBe("correct");
    for (const { templateId, step, scene } of templateSceneSteps()) {
      projectStepForClient(step);
      const tutorShell = TUTOR_SHELLS[scene.tutor] ?? HOMEWORK_SHELL;
      const outcome = scoreAnswer({ step, shell: tutorShell, answer: correctAnswerFor(step), priorAttempts: 0, hintsUsed: 0 });
      expect(["correct", "accepted"], `${templateId}/${step.id}`).toContain(outcome.result);
    }
  });

  it("a projected scored step can no longer be self-graded from its own fields", () => {
    for (const template of TEMPLATES) {
      for (const stored of template.lesson.steps) {
        if (!isScoredKind(stored.kind) || stored.scene) continue;
        // The canonical inverse of the scorer finds nothing to key on: it
        // falls back to index 0 / an empty order, exactly what an attacker
        // reading the wire payload would be reduced to. (`as Step` is the
        // attacker's cast — the type system refuses a ClientStep here.)
        const guess = correctAnswerFor(projectStepForClient(stored) as unknown as Step);
        if (stored.kind === "mcq" || stored.kind === "guided" || stored.kind === "exit") {
          expect(guess).toEqual({ choiceIndex: 0 });
        } else if (stored.kind === "order" || stored.kind === "pads") {
          expect(guess).toEqual({ order: [] });
        }
      }
    }
  });

  it("a projected scene cannot be self-graded: a wire-derived guess cannot earn credit for a keyed answer", () => {
    const keyedKinds = new Set<string>();
    for (const scene of ALL_SCENES) {
      const wire = projectStepForClient(sceneToStep(scene)).scene!;
      const kind = scene.answer.kind;
      if (kind === "range") {
        // The target is the INSTRUCTION ("make a 90° angle") — a visible
        // teaching target by design; only the tolerance is server-held, so
        // a client can aim at the target but never learn how close counts.
        expect("tolerance" in wire.answer).toBe(false);
        expect((wire.answer as { target: number }).target).toBe((scene.answer as { target: number }).target);
        continue;
      }
      if (SCENE_SERVER_HELD_ANSWER_FIELDS[kind].length === 0 && scene.bandActivity?.kind !== "coordplot") continue;
      keyedKinds.add(kind);
      // The attacker runs the canonical inverse over the WIRE scene: the key
      // fields are absent, so the response carries `undefined` in their place.
      const guess = correctSceneResponse(wire as unknown as SceneSpec);
      expect(evaluateSceneAnswer(scene, guess), `${scene.sceneId} (${kind})`).toBe("incorrect");
      const shell = TUTOR_SHELLS[scene.tutor] ?? HOMEWORK_SHELL;
      const step = sceneToStep(scene);
      const outcome = scoreAnswer({ step, shell, answer: { sceneResponse: guess }, priorAttempts: 0, hintsUsed: 0 });
      if (step.kind === "move" || (shell.scoringMode === "gentle" && step.kind === "speak")) {
        // Gentle tutors never issue a correctness verdict on speech (design
        // §3 credit ladder: accepted half-weight), and a movement counter is
        // participation in every shell (C7: accepted, no credit). Either
        // way the guess lands exactly like any other attempt — no advantage
        // from the wire.
        expect(outcome.result, scene.sceneId).toBe("accepted");
        expect(outcome.masteryDelta).toBe(
          scoreAnswer({ step, shell, answer: { sceneResponse: {} }, priorAttempts: 0, hintsUsed: 0 }).masteryDelta,
        );
      } else if (shell.scoringMode === "gentle") {
        // The evaluator rejected the guess above. A gentle receipt cannot
        // award credit or expose a key, even for a complete guess.
        expect(outcome, scene.sceneId).toMatchObject({
          result: "accepted", masteryDelta: 0, starsDelta: 0,
          revealHint: null, revealAnotherWay: null,
        });
        if (outcome.advance) {
          expect(outcome.responseInterpretation).toMatchObject({ status: "unscored", reason: "tried" });
        } else {
          expect(outcome.responseInterpretation?.status).toBe("needs_clarification");
        }
      } else {
        expect(outcome.result, scene.sceneId).toBe("incorrect");
        expect(outcome.masteryDelta).toBe(0);
      }
    }
    expect([...keyedKinds].sort()).toEqual(["assign", "assignments", "choice", "count", "path", "program", "sequence", "values"]);
  });

  it("names the visible teaching targets explicitly — and nothing else survives on a keyed answer", () => {
    // echo: the beat the learner hears; range: the named target. Everything
    // else a keyed answer carried is gone. This pins the contract so a new
    // field on the scene schema has to be classified here on purpose.
    const echo = ALL_SCENES.find((s) => s.answer.kind === "echo")!;
    const range = ALL_SCENES.find((s) => s.answer.kind === "range")!;
    const count = ALL_SCENES.find((s) => s.answer.kind === "count")!;
    const values = ALL_SCENES.find((s) => s.answer.kind === "values")!;
    const choice = ALL_SCENES.find((s) => s.answer.kind === "choice" && s.answer.reduced)!;
    const wire = (s: SceneSpec): ClientSceneSpec => projectStepForClient(sceneToStep(s)).scene!;
    expect(wire(echo).answer).toEqual({ kind: "echo", pattern: (echo.answer as { pattern: number[] }).pattern });
    expect(wire(range).answer).toEqual({ kind: "range", target: (range.answer as { target: number }).target });
    expect(wire(count).answer).toEqual({ kind: "count" });
    expect(wire(values).answer).toEqual({ kind: "values" });
    expect(Object.keys(wire(choice).answer).sort()).toEqual(["kind", "options", "question"].filter((k) => k !== "question" || (choice.answer as { question?: string }).question !== undefined).sort());
    // Under the reducedChoices accommodation the subset travels, and only then.
    const accommodated = projectStepForClient(sceneToStep(choice), { reducedChoices: true }).scene!.answer;
    expect(accommodated.kind === "choice" ? accommodated.reduced : null).toEqual((choice.answer as { reduced: number[] }).reduced);
  });

  it("reduced-choice subsets travel ONLY under the reducedChoices render flag — ordinary steps and scenes alike", () => {
    // 177 authored subsets exist; each is guaranteed to contain the key, so
    // for a learner WITHOUT the accommodation it would eliminate options.
    let ordinary = 0;
    let scenes = 0;
    for (const template of TEMPLATES) {
      const off = projectLessonForClient(template.lesson);
      const on = projectLessonForClient(template.lesson, { reducedChoices: true });
      template.lesson.steps.forEach((stored, i) => {
        if (stored.reduced) {
          ordinary += 1;
          expect(off.steps[i].reduced, `${template.id}/${stored.id}`).toBeUndefined();
          expect(on.steps[i].reduced, `${template.id}/${stored.id}`).toEqual(stored.reduced);
        }
        if (stored.scene?.answer.kind === "choice" && stored.scene.answer.reduced) {
          scenes += 1;
          const offAnswer = off.steps[i].scene!.answer;
          const onAnswer = on.steps[i].scene!.answer;
          expect("reduced" in offAnswer, `${template.id}/${stored.id}: scene`).toBe(false);
          expect(onAnswer.kind === "choice" ? onAnswer.reduced : null).toEqual(stored.scene.answer.reduced);
        }
      });
    }
    for (const scene of ALL_SCENES) {
      if (scene.answer.kind !== "choice" || !scene.answer.reduced) continue;
      scenes += 1;
      expect("reduced" in projectStepForClient(sceneToStep(scene)).scene!.answer, scene.sceneId).toBe(false);
    }
    expect(ordinary).toBeGreaterThan(20);
    expect(scenes).toBeGreaterThan(0);
    // The stored steps still carry theirs (the server renders the accommodation from them).
    expect(TEMPLATES.some((t) => t.lesson.steps.some((s) => s.reduced))).toBe(true);
  });

  it("reteach replacementSteps for a scene-backed check are projected like the lesson (the re-check keeps no key)", () => {
    // A failed Show check on a scene step: the continuation re-checks the
    // same scene, and the wire copy of that branch carries no scene key.
    const scene = ALL_SCENES.find((s) => s.answer.kind === "choice")!;
    const check: Step = { ...sceneToStep(scene, { id: "chk", stage: "show" }), isCheck: true, hints: ["look again", "count on"] };
    const lesson: Lesson = {
      title: "t",
      objective: "o",
      why: "w",
      already: [],
      byEnd: "b",
      skillCode: "K.OA.A",
      steps: [
        { id: "w", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        { id: "teach", stage: "learn", kind: "teach", prompt: "Count on from the bigger number.", hints: [] },
        check,
        { id: "r", stage: "reflect", kind: "reflect", prompt: "How did it go?", choices: [{ t: "Great" }], hints: [] },
      ],
      nextUp: "n",
      homeworkTie: null,
    };
    let state = initShellState({ now: new Date("2026-09-21T10:00:00Z"), mode: "lesson", masteryStart: 50 });
    state = { ...state, stepIndex: 3, outcomes: [{ stepId: "chk", kind: "manipulate", stage: "show", result: "support", attempts: 2, hintsUsed: 1, masteryDelta: 2, starsDelta: 0, response: {}, isCheck: true, skillCode: "K.OA.A", answeredAt: "2026-09-21T10:01:00Z" }] };
    const plan = planContinuation({ lesson, state, step: check, result: "support", now: new Date("2026-09-21T10:02:00Z") });
    expect(plan?.kind).toBe("reteach");
    const recheck = plan!.steps.find((s) => s.id === "chk~recheck")!;
    expect(recheck.scene?.answer).toEqual(scene.answer); // the stored branch keeps the key…
    const wire = projectStepsForClient(plan!.steps);
    expect(keyLeaks(wire)).toEqual([]); // …the wire branch does not
    expect(wire.find((s) => s.id === "chk~recheck")!.scene!.answer).toEqual({ kind: "choice", options: (scene.answer as { options: unknown[] }).options, ...((scene.answer as { question?: string }).question ? { question: (scene.answer as { question?: string }).question } : {}) });
    // …and under the reducedChoices accommodation the re-check keeps its subset (no key either way).
    const accommodated = projectStepsForClient(plan!.steps, { reducedChoices: true });
    expect(keyLeaks(accommodated)).toEqual([]);
    const recheckAnswer = accommodated.find((s) => s.id === "chk~recheck")!.scene!.answer;
    expect(recheckAnswer.kind === "choice" ? recheckAnswer.reduced : null).toEqual((scene.answer as { reduced?: number[] }).reduced);
  });
});

describe("revealFor is the only route to the right answer, and it is honest", () => {
  it("names exactly the correct choices / ordering of the STORED step", () => {
    let checked = 0;
    for (const template of TEMPLATES) {
      for (const stored of template.lesson.steps) {
        const reveal = revealFor(stored);
        if (stored.scene) continue; // covered below
        if (stored.kind === "mcq" || stored.kind === "guided") {
          expect(reveal?.choiceIndexes, `${template.id}/${stored.id}`).toBeDefined();
          for (const i of reveal!.choiceIndexes!) expect(stored.choices![i].correct).toBe(true);
          expect(reveal!.choiceIndexes!.length).toBe(stored.choices!.filter((c) => c.correct).length);
          checked += 1;
        } else if (stored.kind === "order" || stored.kind === "pads") {
          expect(reveal?.order, `${template.id}/${stored.id}`).toEqual(stored.answer);
          checked += 1;
        } else if (stored.kind === "exit") {
          if (stored.choices?.some((c) => c.correct)) expect(reveal?.choiceIndexes).toBeDefined();
          else expect(reveal).toBeNull(); // feelings exit ticket: nothing to reveal
        } else {
          expect(reveal, `${template.id}/${stored.id} (${stored.kind}) must not reveal`).toBeNull();
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it("scene-backed steps reveal a response the scene rule accepts, and `none` scenes reveal nothing", () => {
    for (const scene of ALL_SCENES) {
      const step = sceneToStep(scene);
      const reveal = revealFor(step);
      if (scene.answer.kind === "none") {
        expect(reveal, scene.sceneId).toBeNull();
        continue;
      }
      expect(reveal?.sceneResponse, scene.sceneId).toBeDefined();
      expect(evaluateSceneAnswer(scene, reveal!.sceneResponse!), scene.sceneId).not.toBe("incorrect");
      const shell = TUTOR_SHELLS[scene.tutor] ?? HOMEWORK_SHELL;
      expect(
        scoreAnswer({ step, shell, answer: { sceneResponse: reveal!.sceneResponse }, priorAttempts: 0, hintsUsed: 0 }).result,
      ).not.toBe("incorrect");
      // goal reveals are a PLAN (raw snapshot), never a self-reported verdict.
      if (scene.answer.kind === "goal") {
        expect(reveal!.sceneResponse!.plan?.length).toBeGreaterThan(0);
        expect(reveal!.sceneResponse!.reachedGoal).toBeUndefined();
      }
    }
  });

  it("the reveal is built from the stored step, never recoverable from the projected one", () => {
    const keyed: Step = {
      id: "p1",
      stage: "practice",
      kind: "mcq",
      prompt: "Which is bigger: 1/3 or 1/2?",
      choices: [{ t: "1/3" }, { t: "1/2", correct: true }],
      hints: ["Halves are bigger pieces."],
      masteryDelta: 10,
    };
    expect(revealFor(keyed)).toEqual({ choiceIndexes: [1] });
    expect(revealFor(projectStepForClient(keyed) as unknown as Step)).toBeNull();

    const order: Step = {
      id: "o1",
      stage: "practice",
      kind: "order",
      prompt: "Order the steps",
      items: [{ t: "stretch" }, { t: "wake up" }, { t: "meow" }],
      answer: [1, 0, 2],
      hints: [],
    };
    expect(revealFor(order)).toEqual({ order: [1, 0, 2] });
    expect(revealFor(projectStepForClient(order) as unknown as Step)).toBeNull();

    // Scene steps: the stored reveal is the keyed value; the projected scene
    // yields a response the stored rule rejects (choice / count / values) —
    // the client must wait for the server's `reveal` on a support verdict.
    for (const kind of ["choice", "count", "values"] as const) {
      const scene = ALL_SCENES.find((s) => s.answer.kind === kind)!;
      const stored = sceneToStep(scene);
      const wire = projectStepForClient(stored);
      expect(evaluateSceneAnswer(scene, revealFor(stored)!.sceneResponse!)).toBe("correct");
      expect(evaluateSceneAnswer(scene, revealFor(wire as unknown as Step)!.sceneResponse!), scene.sceneId).toBe("incorrect");
    }
  });

  it("projection composes with the client types (a projected lesson is a ClientLesson, and a stored Lesson is one too)", () => {
    const lesson: Lesson = TEMPLATES[0].lesson;
    const wire: ClientLesson = projectLessonForClient(lesson);
    expect(wire.steps[0].id).toBe(lesson.steps[0].id);
    // A stored lesson is assignable to the client type (it has more) …
    const widened: ClientLesson = lesson;
    expect(widened.steps.length).toBe(lesson.steps.length);
    // … and a projected step is a ClientStep whose scene is a ClientSceneSpec.
    const sceneStep: ClientStep = projectStepForClient(sceneToStep(ALL_SCENES[0]));
    expect(sceneStep.scene?.sceneId).toBe(ALL_SCENES[0].sceneId);
  });
});
