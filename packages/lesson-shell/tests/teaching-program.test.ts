/**
 * teaching-program/v1 — the Nova unit-fractions vertical slice.
 *
 * Covers the pedagogical gate (positive and negative), the compiled lesson
 * the runtimes serve, the client projection, profile-interest realization
 * and its cache identity, and the runtime evidence path (guided vs
 * independent, misconception reteach, rehearsal/participation, exposure).
 */
import { describe, expect, it } from "vitest";
import {
  NOVA_UNIT_FRACTIONS_PROGRAM as PROGRAM,
  NOVA_UNIT_FRACTIONS_REALIZATIONS as REALIZATIONS,
  chooseRealization,
  classifyTeachingOutcome,
  clearTeachingCompileCache,
  compileTeachingLesson,
  compileTeachingLessonCached,
  checkAreaFractionState,
  fractionNameOf,
  partsAreEqual,
  realizationCacheKey,
  realizationsAreDistinct,
  realizeTeachingTemplate,
  registerForGrade,
  teachingPracticeFor,
  validateRealization,
  validateTeachingProgram,
  type TeachingProgram,
  type TeachingRealization,
  type WorkedModel,
} from "../src/teaching/index.js";
import { TeachingCompileError } from "../src/teaching/compile.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import { scoreAnswer } from "../src/score.js";
import { planContinuation } from "../src/reteach.js";
import { TUTOR_SHELLS } from "../src/registry.js";
import { projectLessonForClient, stepCopyPaths } from "../src/answer-key.js";
import { selectLesson } from "../src/select.js";
import { getTemplatesForTutor } from "../src/templates/index.js";
import { lessonSchema, type Lesson, type LessonShellState, type Step } from "../src/types.js";
import { standardRenderProfile } from "../src/adaptation.js";

const clone = <T>(v: T): T => structuredClone(v);
const byId = (id: string) => REALIZATIONS.find((r) => r.contextId === id)!;
const NEUTRAL = byId("neutral.bar");
const TRAINS = byId("trains.cargo-panel");
const RAIL = byId("trains.rail-logistics");
const ORANGES = byId("oranges.sectors");
const APPLES = byId("apples.tart");
const T0 = new Date("2026-11-08T15:00:00.000Z");

function compile(r: TeachingRealization, register: "early" | "child" | "teen" = "child", evidenced: string[] = []) {
  return compileTeachingLesson(PROGRAM, r, { register, evidencedPrerequisites: evidenced, prerequisiteLabels: { "equal-shares": "Equal parts" } });
}
const stepOf = (lesson: Lesson, id: string) => lesson.steps.find((s) => s.id === id)!;
const codes = (issues: Array<{ code: string }>) => issues.map((i) => i.code);

describe("teaching gate — the authored program and every realization qualify", () => {
  it("the program passes", () => {
    expect(validateTeachingProgram(PROGRAM).issues).toEqual([]);
  });
  it.each(REALIZATIONS.map((r) => [r.contextId, r] as const))("%s passes", (_id, r) => {
    expect(validateRealization(PROGRAM, r).issues).toEqual([]);
  });
});

describe("teaching gate — rejects what is not teaching", () => {
  const mutate = (fn: (p: TeachingProgram) => void) => {
    const p = clone(PROGRAM);
    fn(p);
    return codes(validateTeachingProgram(p).issues);
  };

  it("a program without a worked model (a bare quiz) fails", () => {
    expect(mutate((p) => (p.nodes = p.nodes.filter((n) => n.role !== "model")))).toContain("missing_phase");
  });
  it("independent evidence before the explanation fails", () => {
    expect(
      mutate((p) => {
        const i = p.nodes.findIndex((n) => n.role === "independent");
        const [node] = p.nodes.splice(i, 1);
        p.nodes.splice(1, 0, node!);
      }),
    ).toContain("phase_out_of_order");
  });
  it("an independent item that was already demonstrated is not fresh", () => {
    expect(
      mutate((p) => {
        const ind = p.nodes.find((n) => n.role === "independent")!;
        if (ind.role !== "independent") throw new Error();
        // Re-skin the modeled 1/4 as the "independent" item.
        ind.item.stimulus = [{ model: "area_fraction", wholeSize: 1, parts: [0.25, 0.25, 0.25, 0.25], shaded: [0], label: null }];
        ind.item.choices = [{ key: "1/4", correct: true }, { key: "4/1" }];
        ind.item.answerFingerprint = "eq:1/4";
      }),
    ).toContain("independent_item_exposed");
  });
  it("a picture that prints the answer fails", () => {
    expect(
      mutate((p) => {
        const ind = p.nodes.find((n) => n.role === "independent")!;
        if (ind.role === "independent") ind.item.stimulus[0]!.label = "1/6";
      }),
    ).toContain("answer_on_stimulus");
  });
  it("naming unequal parts as a fraction fails", () => {
    expect(
      mutate((p) => {
        const m = p.nodes.find((n) => n.role === "model")!;
        if (m.role === "model") m.beats[3]!.post = { ...m.beats[3]!.post, parts: [0.4, 0.3, 0.2, 0.1] };
      }),
    ).toContain("label_on_unequal_parts");
  });
  it("a key that disagrees with the picture fails", () => {
    expect(
      mutate((p) => {
        const g = p.nodes.find((n) => n.id === "uf-guided-1")!;
        if (g.role === "guided") g.item.choices = [{ key: "1/3" }, { key: "1/2", correct: true }, { key: "3/1" }];
      }),
    ).toContain("key_disagrees_with_stimulus");
  });
  it("a reteach that repeats the model's representation fails", () => {
    expect(
      mutate((p) => {
        const g = p.nodes.find((n) => n.id === "uf-guided-2")!;
        if (g.role === "guided" && g.reteach) g.reteach.representation = "partition_sequence";
      }),
    ).toContain("reteach_same_representation");
  });
  it("compared wholes of different sizes fail", () => {
    expect(
      mutate((p) => {
        const g = p.nodes.find((n) => n.id === "uf-guided-2")!;
        if (g.role === "guided" && g.reteach) g.reteach.followUp.stimulus[1]!.wholeSize = 2;
      }),
    ).toContain("unequal_wholes");
  });
  it("a partition beat that does not actually partition fails", () => {
    expect(
      mutate((p) => {
        const m = p.nodes.find((n) => n.role === "model")!;
        if (m.role === "model") m.beats[1]!.post = { ...m.beats[1]!.post, parts: null };
      }),
    ).toEqual(expect.arrayContaining(["action_state_mismatch"]));
  });

  const mutateR = (r: TeachingRealization, fn: (r: TeachingRealization) => void) => {
    const c = clone(r);
    fn(c);
    return codes(validateRealization(PROGRAM, c).issues);
  };
  it("narration that disagrees with the beat's facts fails", () => {
    expect(mutateR(NEUTRAL, (r) => (r.beats["uf-b2"]!.narration = "Now I cut the bar into 3 equal parts."))).toContain(
      "narration_disagrees_with_fact",
    );
    expect(mutateR(NEUTRAL, (r) => (r.beats["uf-b2"]!.caption = "4 parts."))).not.toContain("narration_disagrees_with_fact");
  });
  it("learner-visible text that states the key fails (notation and words)", () => {
    expect(mutateR(TRAINS, (r) => (r.items["uf-i1"]!.prompt += " Hint: it's 1/6."))).toContain("answer_leak");
    expect(mutateR(ORANGES, (r) => (r.items["uf-i1"]!.hints = ["It is one sixth."]))).toContain("answer_leak");
    expect(mutateR(NEUTRAL, (r) => (r.items["uf-t1"]!.simplePrompt = "3 fourths are shaded. Which fraction?"))).toContain("answer_leak");
  });
  it("a decorative theme (neutral words, train label) fails", () => {
    const fake = clone(NEUTRAL);
    fake.contextId = "trains.fake";
    fake.interestSlugs = ["trains"];
    fake.lexicon = ["train", "cargo"];
    expect(codes(validateRealization(PROGRAM, fake).issues)).toContain("decorative_theme");
  });
  it("a quiet realization with sound words fails", () => {
    expect(mutateR(TRAINS, (r) => (r.beats["uf-b1"]!.narration += " Toot toot!"))).toContain("quiet_violation");
  });
  it("an unevidenced 'you already know' claim fails", () => {
    expect(mutateR(NEUTRAL, (r) => (r.lesson.welcomeCheck = "You already know equal parts."))).toContain("unevidenced_prior_knowledge");
  });
  it("a check without an I'm-new route fails", () => {
    expect(mutateR(NEUTRAL, (r) => (r.prerequisiteCheck.choices = ["Yes", "No", "Maybe"]))).toContain("missing_novice_route");
  });
  it("a context shape the construct does not admit fails", () => {
    const p = clone(PROGRAM);
    p.objective.allowedShapes = ["bar"];
    expect(codes(validateRealization(p, ORANGES).issues)).toContain("construct_shape_mismatch");
  });
  it("realizations that differ only by a noun are not distinct contexts", () => {
    const renamed = clone(TRAINS);
    renamed.contextId = "trains.renamed";
    expect(realizationsAreDistinct(TRAINS, renamed).ok).toBe(false);
  });
});

describe("compiled lesson — teaching before evidence, on the existing Lesson contract", () => {
  const { template, teaching } = compile(NEUTRAL);
  const lesson = template.lesson;

  it("parses as a Lesson and is bound to the canonical target", () => {
    expect(lessonSchema.safeParse(lesson).success).toBe(true);
    expect(template.graphSkillIds).toEqual(["ccss-math.3.NF.A.1"]);
    expect(teaching.targetSkillId).toBe("ccss-math.3.NF.A.1");
    for (const s of lesson.steps.filter((s) => s.kind !== "welcome")) {
      expect(s.objectiveRole, s.id).toBe("target");
    }
  });

  it("nothing scored happens before Learn — Get Ready is a no-penalty check with an I'm-new route", () => {
    const ready = lesson.steps.filter((s) => s.stage === "ready");
    expect(ready.map((s) => s.kind)).toEqual(["welcome", "checkin"]);
    expect(ready[1]!.purpose).toBe("entry_check");
    expect(ready[1]!.choices!.map((c) => c.t)).toContain("I'm new — teach me");
    expect(ready[1]!.choices!.some((c) => c.correct)).toBe(false);
  });

  it("the worked model is whole → 4 equal parts → 1 shaded → 1/4, with narration, why and a static equivalent", () => {
    const model = stepOf(lesson, "uf-model");
    const wm = model.teachingModel as WorkedModel;
    expect(wm.mode).toBe("demonstration");
    expect(wm.beats.map((b) => b.action)).toEqual(["show_whole", "partition", "highlight", "name"]);
    expect(wm.beats[0]!.state.parts).toBeNull();
    expect(wm.beats[1]!.state.parts).toHaveLength(4);
    expect(partsAreEqual(wm.beats[1]!.state.parts!)).toBe(true);
    expect(wm.beats[2]!.state.shaded).toEqual([0]);
    expect(wm.beats[3]!.state.label).toBe("1/4");
    for (const b of wm.beats) {
      expect(b.narration.length).toBeGreaterThan(10);
      expect(b.caption.length).toBeGreaterThan(3);
      expect(b.why.length).toBeGreaterThan(5);
      expect(b.staticEquivalent.length).toBeGreaterThan(5);
    }
    // Compatible instruction for a client without the renderer: one chunk
    // per beat plus a truthful bars drawing of the result.
    expect(model.chunks).toHaveLength(4);
    expect(model.visual).toEqual({ type: "bars", bars: [{ den: 4, fill: 1, label: "1/4" }] });
    // Explanation precedes the model.
    const ids = lesson.steps.map((s) => s.id);
    expect(ids.indexOf("uf-explain")).toBeLessThan(ids.indexOf("uf-model"));
    expect(ids.indexOf("uf-model")).toBeLessThan(ids.indexOf("uf-guided-1"));
    expect(ids.indexOf("uf-guided-2")).toBeLessThan(ids.indexOf("uf-show"));
  });

  it("evidence purposes: guided earns nothing, rehearsal is participation, only the fresh check is an independent check", () => {
    expect(stepOf(lesson, "uf-guided-1")).toMatchObject({ kind: "guided", purpose: "practice", masteryDelta: 0 });
    expect(stepOf(lesson, "uf-guided-2")).toMatchObject({ kind: "guided", purpose: "practice", masteryDelta: 0 });
    expect(stepOf(lesson, "uf-say")).toMatchObject({ kind: "speak", purpose: "practice", masteryDelta: 0 });
    expect(stepOf(lesson, "uf-say").isCheck).toBeUndefined();
    expect(stepOf(lesson, "uf-show")).toMatchObject({ kind: "mcq", stage: "show", purpose: "independent_check", isCheck: true });
    expect(lesson.steps.filter((s) => s.purpose === "independent_check").map((s) => s.id)).toEqual(["uf-show"]);
  });

  it("no comparison item substitutes for the target; comparing is the labelled next objective", () => {
    for (const s of lesson.steps) expect(`${s.prompt} ${s.simplePrompt ?? ""}`).not.toMatch(/[<>]|bigger|compare/i);
    expect(lesson.nextUp).toBe("Comparing unit fractions");
  });

  it("'You already know' is empty without evidence and lists only evidenced prerequisites", () => {
    expect(lesson.already).toEqual([]);
    expect(lesson.byEnd).toMatch(/We'll check equal parts/);
    const withEvidence = compile(NEUTRAL, "child", ["equal-shares"]).template.lesson;
    expect(withEvidence.already).toEqual(["Equal parts"]);
  });

  it("item pictures never carry the answer label; unequal parts are never drawn as legacy bars", () => {
    for (const s of lesson.steps.filter((s) => s.teachingModel?.mode === "stimulus")) {
      for (const b of s.teachingModel!.beats) expect(b.state.label, s.id).toBeNull();
    }
    expect(stepOf(lesson, "uf-guided-2").visual).toEqual({
      type: "scene",
      emoji: "📏",
      caption: "A bar cut into 4 parts of different sizes, with the smallest part shaded.",
    });
    expect(stepOf(lesson, "uf-guided-2").readAloud).toMatch(/different sizes/);
  });

  it("every drawn state holds the area-fraction invariants", () => {
    const all = lesson.steps.flatMap((s) => [s, ...((s.misconceptionReteach?.steps ?? []) as Step[])]);
    for (const s of all) {
      for (const b of s.teachingModel?.beats ?? []) {
        expect(checkAreaFractionState({ model: "area_fraction", wholeSize: 1, ...b.state }), `${s.id}/${b.id}`).toEqual([]);
        if (b.state.label) expect(fractionNameOf(b.state)).toBe(b.state.label);
      }
    }
  });
});

describe("client projection — no keys, no server-held reteach", () => {
  const lesson = compile(TRAINS).template.lesson;
  const wire = projectLessonForClient(lesson);
  const json = JSON.stringify(wire);

  it("strips keys and the misconception branch, keeps the worked model", () => {
    expect(json).not.toContain('"correct":true');
    expect(json).not.toContain("misconceptionReteach");
    expect(json).not.toContain("uf-guided-2~reteach");
    expect(stepCopyPaths(wire)).toEqual([]);
    expect(wire.steps.find((s) => s.id === "uf-model")!.teachingModel!.beats).toHaveLength(4);
  });
  it("carries only safe teaching provenance", () => {
    expect(wire.teaching).toMatchObject({ programId: "nova.unit-fractions", realization: { contextId: "trains.cargo-panel" } });
    expect(json).not.toMatch(/learnerId|profileRevision|caregiver|iep/i);
  });
});

describe("profile-interest personalization (I7/B7)", () => {
  const trains = compile(TRAINS).template.lesson;
  const oranges = compile(ORANGES).template.lesson;

  it("same objective, items and keys; genuinely different context, model, narration, guided work and reteach", () => {
    expect(trains.teaching!.targetSkillId).toBe(oranges.teaching!.targetSkillId);
    expect(trains.steps.map((s) => s.id)).toEqual(oranges.steps.map((s) => s.id));
    for (let i = 0; i < trains.steps.length; i++) {
      const a = trains.steps[i]!;
      const b = oranges.steps[i]!;
      expect(a.kind).toBe(b.kind);
      expect(a.purpose).toBe(b.purpose);
      expect(a.masteryDelta).toBe(b.masteryDelta);
      expect(a.choices?.map((c) => Boolean(c.correct))).toEqual(b.choices?.map((c) => Boolean(c.correct)));
      // Same semantic states, different drawing shape.
      const sa = a.teachingModel?.beats.map((x) => ({ parts: x.state.parts, shaded: x.state.shaded, label: x.state.label }));
      const sb = b.teachingModel?.beats.map((x) => ({ parts: x.state.parts, shaded: x.state.shaded, label: x.state.label }));
      expect(sa).toEqual(sb);
    }
    const model = (l: Lesson) => stepOf(l, "uf-model").teachingModel!;
    expect(model(trains).skin.art).toBe("cargo_panel");
    expect(model(oranges).skin.art).toBe("orange");
    expect(model(trains).beats[0]!.state.shape).toBe("bar");
    expect(model(oranges).beats[0]!.state.shape).toBe("circle");
    for (let i = 0; i < 4; i++) expect(model(trains).beats[i]!.narration).not.toBe(model(oranges).beats[i]!.narration);
    for (const id of ["uf-guided-1", "uf-guided-2", "uf-build", "uf-show"]) {
      expect(stepOf(trains, id).prompt).not.toBe(stepOf(oranges, id).prompt);
    }
    const reteach = (l: Lesson) => (stepOf(l, "uf-guided-2").misconceptionReteach!.steps as Step[])[0]!;
    expect(reteach(trains).teachingModel!.beats[0]!.narration).not.toBe(reteach(oranges).teachingModel!.beats[0]!.narration);
    expect(realizationsAreDistinct(TRAINS, ORANGES).ok).toBe(true);
    expect(realizationsAreDistinct(ORANGES, APPLES).ok).toBe(true);
  });

  it("trains are ONE cargo panel (area whole), never counted cars", () => {
    const wm = stepOf(trains, "uf-model").teachingModel!;
    expect(wm.skin.wholeNoun).toBe("cargo panel");
    expect(JSON.stringify(trains)).not.toMatch(/\bfour (train )?cars\b|count the cars/i);
  });

  it("chooses deterministically from the governed decision", () => {
    expect(chooseRealization(REALIZATIONS, { slug: null, source: "none" }, "child")).toMatchObject({ realization: NEUTRAL, reason: "no_interest" });
    expect(chooseRealization(REALIZATIONS, { slug: "trains", source: "profile", optedOut: true }, "child")).toMatchObject({ realization: NEUTRAL, reason: "opted_out" });
    expect(chooseRealization(REALIZATIONS, { slug: "dinosaurs", source: "profile" }, "child")).toMatchObject({ realization: NEUTRAL, reason: "interest_unqualified", requestedSlug: "dinosaurs" });
    expect(chooseRealization(REALIZATIONS, { slug: "trains", source: "profile" }, "child")!.realization).toBe(TRAINS);
    expect(chooseRealization(REALIZATIONS, { slug: "oranges", source: "profile" }, "child")!.realization).toBe(ORANGES);
    expect(chooseRealization(REALIZATIONS, { slug: "apples", source: "learner_choice" }, "child")).toMatchObject({ realization: APPLES, reason: "learner_choice" });
    // Older learner on foundational content: still trains, age-respectful.
    expect(chooseRealization(REALIZATIONS, { slug: "trains", source: "profile" }, "teen")!.realization).toBe(RAIL);
    // Sound-sensitive: a quiet train representation, not "no trains".
    const quiet = chooseRealization(REALIZATIONS, { slug: "trains", source: "profile", needsQuiet: true }, "child")!;
    expect(quiet.realization.interestSlugs).toContain("trains");
    expect(quiet.realization.quiet).toBe(true);
    // Oranges have no teen copy → honest neutral fallback with the reason.
    expect(chooseRealization(REALIZATIONS, { slug: "oranges", source: "profile" }, "teen")).toMatchObject({ reason: "register_unavailable", realization: NEUTRAL });
    // Quarantined content is never served.
    const quarantined = REALIZATIONS.map((r) => (r === TRAINS ? { ...r, status: "quarantined" as const } : r));
    expect(chooseRealization(quarantined, { slug: "trains", source: "profile" }, "child")).toMatchObject({ reason: "realization_quarantined", realization: NEUTRAL });
  });

  it("registers presentation from grade without touching the concept level", () => {
    expect(registerForGrade("PRE_K")).toBe("early");
    expect(registerForGrade("K")).toBe("early");
    expect(registerForGrade("3")).toBe("child");
    expect(registerForGrade("7")).toBe("teen");
    expect(compile(RAIL, "teen").template.lesson.teaching!.targetSkillId).toBe("ccss-math.3.NF.A.1");
  });

  it("the cache key carries every content identity and nothing about the learner; no cross-learner contamination", async () => {
    clearTeachingCompileCache();
    const kT = realizationCacheKey(PROGRAM, TRAINS, { register: "child" });
    const kO = realizationCacheKey(PROGRAM, ORANGES, { register: "child" });
    expect(kT).not.toBe(kO);
    expect(realizationCacheKey(PROGRAM, TRAINS, { register: "teen" })).not.toBe(kT);
    expect(realizationCacheKey({ ...PROGRAM, version: 2 }, TRAINS, { register: "child" })).not.toBe(kT);
    expect(realizationCacheKey(PROGRAM, { ...TRAINS, version: 2 }, { register: "child" })).not.toBe(kT);

    const template = getTemplatesForTutor("nova").find((t) => t.id === "nova.unit-fractions.v1")!;
    const run = (slug: string, rev: string) =>
      Promise.resolve().then(() => realizeTeachingTemplate(template, { decision: { slug, source: "profile", profileRevision: rev }, register: "child" })!);
    // Concurrent, in both orders.
    const [a1, b1] = await Promise.all([run("trains", "rev-1"), run("oranges", "rev-9")]);
    clearTeachingCompileCache();
    const [b2, a2] = await Promise.all([run("oranges", "rev-2"), run("trains", "rev-7")]);
    expect(a1.template.lesson).toEqual(a2.template.lesson);
    expect(b1.template.lesson).toEqual(b2.template.lesson);
    expect(a1.template.lesson.teaching!.realization.contextId).toBe("trains.cargo-panel");
    expect(b1.template.lesson.teaching!.realization.contextId).toBe("oranges.sectors");
    // A different profile revision is provenance, not cache identity.
    expect(a1.cacheKey).toBe(a2.cacheKey);
    // Same template id → no-repeat tracking and resume stay keyed to the program.
    expect(a1.template.id).toBe(template.id);
    // A caller mutating its copy cannot poison the next learner's hit.
    a1.template.lesson.steps[0]!.prompt = "POISON";
    const again = run("trains", "rev-3");
    expect((await again).template.lesson.steps[0]!.prompt).not.toBe("POISON");
  });

  it("compiles deterministically (resume reproduces the same variant)", () => {
    expect(compileTeachingLessonCached(PROGRAM, TRAINS, { register: "child" })).toEqual(compile(TRAINS));
  });
});

describe("runtime evidence (I3/I6/B5/B8)", () => {
  const shell = TUTOR_SHELLS.nova;
  const lesson = compile(TRAINS).template.lesson;
  const idx = (id: string) => lesson.steps.findIndex((s) => s.id === id);

  function at(id: string, over: Partial<LessonShellState> = {}): LessonShellState {
    return { ...initShellState({ now: T0, mode: "lesson", masteryStart: 40 }), stepIndex: idx(id), ...over };
  }
  function answer(state: LessonShellState, id: string, choiceIndex: number, key: string, extra: { hintsUsed?: number; answerExposed?: boolean } = {}) {
    const step = stepOf(lesson, id);
    const outcome = scoreAnswer({
      step,
      shell,
      answer: { choiceIndex },
      priorAttempts: state.attempts,
      hintsUsed: extra.hintsUsed ?? state.hintLevel,
      answerExposed: extra.answerExposed,
    });
    const applied = applyAnswer({
      state,
      lesson,
      step,
      clientEventId: key,
      now: T0,
      outcome,
      response: { choiceIndex },
      hintsUsedThisStep: extra.hintsUsed ?? state.hintLevel,
      skillCode: lesson.skillCode,
      practice: teachingPracticeFor(step),
    });
    return { outcome, applied, step };
  }
  const correctIndex = (id: string) => stepOf(lesson, id).choices!.findIndex((c) => c.correct);
  const wrongIndex = (id: string) => stepOf(lesson, id).choices!.findIndex((c) => !c.correct);

  it("viewing / Got it on the worked model is exposure only", () => {
    const step = stepOf(lesson, "uf-model");
    const outcome = scoreAnswer({ step, shell, answer: { acknowledged: true }, priorAttempts: 0, hintsUsed: 0 });
    expect(outcome).toMatchObject({ result: "accepted", masteryDelta: 0 });
    expect(classifyTeachingOutcome(step, { ...outcome, attempts: 1, hintsUsed: 0 }).kind).toBe("instructional_exposure");
  });

  it("guided one-of-three: valid feedback, guided practice, zero mastery", () => {
    const { outcome, applied, step } = answer(at("uf-guided-1"), "uf-guided-1", correctIndex("uf-guided-1"), "g1");
    expect(outcome.result).toBe("correct");
    expect(outcome.feedback).toMatch(/1\/3/);
    expect(outcome.masteryDelta).toBe(0);
    const o = applied.state.outcomes.at(-1)!;
    expect(o).toMatchObject({ practice: "guided", practiceReason: "teaching_guided_phase" });
    expect(classifyTeachingOutcome(step, o)).toEqual({ kind: "guided_practice", masteryEligible: false });
  });

  it("guided one-of-three, wrong first: a hint, not a penalty spiral", () => {
    const { outcome } = answer(at("uf-guided-1"), "uf-guided-1", wrongIndex("uf-guided-1"), "g1w");
    expect(outcome).toMatchObject({ result: "incorrect", advance: false });
    expect(outcome.revealHint).toMatch(/Count all the equal sections/);
  });

  it("unequal-parts misconception → a DIFFERENT model and a FRESH supported item", () => {
    let state = at("uf-guided-2");
    const wrong = answer(state, "uf-guided-2", wrongIndex("uf-guided-2"), "g2a");
    state = wrong.applied.state;
    const right = answer(state, "uf-guided-2", correctIndex("uf-guided-2"), "g2b");
    const plan = planContinuation({ lesson, state: right.applied.state, step: right.step, result: right.outcome.result, now: T0 });
    expect(plan?.kind).toBe("reteach");
    expect(plan!.diagnosis!.type).toBe("misconception");
    const [model, followUp] = plan!.steps;
    expect(model!.id).toBe("uf-guided-2~reteach-model");
    expect(model!.teachingModel!.representation).toBe("overlay_recut");
    expect(model!.teachingModel!.representation).not.toBe(stepOf(lesson, "uf-model").teachingModel!.representation);
    expect(followUp!.id).toBe("uf-guided-2~reteach-followup");
    expect(followUp!.prompt).not.toBe(stepOf(lesson, "uf-guided-2").prompt);
    expect(followUp!.masteryDelta).toBe(0);
    expect(plan!.state.reteach!.entries[0]).toMatchObject({ diagnosis: "misconception", recheckStepId: followUp!.id, passed: null });
    // The original first error is retained on the durable outcome.
    expect(right.applied.state.outcomes.at(-1)).toMatchObject({ stepId: "uf-guided-2", attempts: 2 });
    // The branch is server-held until inserted; once inserted it projects without keys.
    const wire = JSON.stringify(projectLessonForClient({ ...lesson, steps: plan!.steps }));
    expect(wire).not.toContain('"correct":true');
  });

  it("first-try success on the misconception check does not branch", () => {
    const r = answer(at("uf-guided-2"), "uf-guided-2", correctIndex("uf-guided-2"), "g2c");
    expect(planContinuation({ lesson, state: r.applied.state, step: r.step, result: r.outcome.result, now: T0 })).toBeNull();
  });

  it("fresh independent unit-fraction task: first try earns independent evidence; help or exposure never does", () => {
    const clean = answer(at("uf-show"), "uf-show", correctIndex("uf-show"), "i1");
    expect(clean.outcome).toMatchObject({ result: "correct", masteryDelta: 12 });
    expect(classifyTeachingOutcome(clean.step, clean.applied.state.outcomes.at(-1)!)).toEqual({ kind: "independent", masteryEligible: true });

    const hinted = answer(at("uf-show"), "uf-show", correctIndex("uf-show"), "i1h", { hintsUsed: 1 });
    expect(hinted.outcome.masteryDelta).toBe(6);
    expect(classifyTeachingOutcome(hinted.step, hinted.applied.state.outcomes.at(-1)!).kind).toBe("supported");

    const shown = answer(at("uf-show"), "uf-show", correctIndex("uf-show"), "i1s", { answerExposed: true });
    expect(shown.outcome.creditBasis).toBe("shown");
    expect(classifyTeachingOutcome(shown.step, { ...shown.applied.state.outcomes.at(-1)!, hintsUsed: 1 }).kind).toBe("supported");
  });

  it("say-it-with-me rehearsal is participation: 'I said it' and typed text earn no mastery", () => {
    const step = stepOf(lesson, "uf-say");
    for (const ans of [{ saidAloud: true }, { text: "one section of four equal sections is one fourth" }]) {
      const o = scoreAnswer({ step, shell, answer: ans, priorAttempts: 0, hintsUsed: 0 });
      expect(o).toMatchObject({ result: "accepted", masteryDelta: 0 });
      expect(classifyTeachingOutcome(step, { ...o, attempts: 1, hintsUsed: 0 })).toEqual({ kind: "participation", masteryEligible: false });
    }
  });

  it("the Get Ready check never scores, whatever is picked", () => {
    const step = stepOf(lesson, "uf-check");
    for (let i = 0; i < 3; i++) {
      expect(scoreAnswer({ step, shell, answer: { choiceIndex: i }, priorAttempts: 0, hintsUsed: 0 })).toMatchObject({
        result: "accepted",
        masteryDelta: 0,
      });
    }
  });

  it("a theme change cannot clear exposure: the item identity is the same across contexts", () => {
    const o = compile(ORANGES).template.lesson;
    expect(stepOf(o, "uf-show").id).toBe(stepOf(lesson, "uf-show").id);
  });
});

describe("selection (I1/B2): the target is taught, not substituted", () => {
  const adaptation = {
    subject: "math",
    difficultyBand: "on_grade" as const,
    masteryBySkill: {},
    renderProfile: standardRenderProfile(),
  } as unknown as Parameters<typeof selectLesson>[0]["adaptation"];
  const target = { id: "ccss-math.3.NF.A.1", title: "Understand unit fractions", gradeBand: "3", standardCode: "3.NF.A.1" };

  it("a validated 3.NF.A.1 target serves the unit-fractions teaching program first", () => {
    const r = selectLesson({ tutorSlug: "nova", adaptation, mode: "lesson", teachingPrograms: true, objective: { targetSkill: target, bridgeSkills: [], targetStatus: "validated" } })!;
    expect(r.template.id).toBe("nova.unit-fractions.v1");
    expect(r.context.objectiveBinding).toBe("target");
  });
  it("after it, the next fresh target-bound template is served (no immediate repeat)", () => {
    const r = selectLesson({
      tutorSlug: "nova",
      adaptation,
      mode: "lesson",
      teachingPrograms: true,
      recentTemplateIds: ["nova.unit-fractions.v1"],
      objective: { targetSkill: target, bridgeSkills: [], targetStatus: "validated" },
    })!;
    expect(r.template.id).toBe("nova.comparing-fractions.v1");
  });
  it("with the rollout gate off, teaching programs are not eligible and the authored rotation is unchanged", () => {
    const objective = { targetSkill: target, bridgeSkills: [], targetStatus: "validated" as const };
    const off = selectLesson({ tutorSlug: "nova", adaptation, mode: "lesson", objective })!;
    expect(off.template.id).toBe("nova.comparing-fractions.v1");
    const band = selectLesson({ tutorSlug: "nova", adaptation, mode: "lesson", recentTemplateIds: ["nova.comparing-fractions.v1", "nova.fractions-number-line.v1"] })!;
    expect(band.template.teaching).toBeUndefined();
  });
});

/**
 * Promotion. A realization is content under review until it is qualified;
 * only then may it be compiled into a served lesson. The session then pins
 * the qualified identity it was served (`lesson.teaching`), so a later
 * revision of the realization never rewrites what an existing session saw.
 */
describe("draft-to-qualified promotion", () => {
  it("a realization that is not qualified cannot be compiled, whatever else is right about it", () => {
    for (const status of ["needs_review", "quarantined"] as const) {
      let thrown: unknown = null;
      try {
        compile({ ...clone(TRAINS), status });
      } catch (err) {
        thrown = err;
      }
      expect(thrown, status).toBeInstanceOf(TeachingCompileError);
      expect(codes((thrown as TeachingCompileError).issues)).toContain("realization_not_qualified");
    }
  });

  it("selection never chooses an unqualified realization; the qualified neutral one serves", () => {
    for (const status of ["needs_review", "quarantined"] as const) {
      const pool = REALIZATIONS.map((r) => (r === TRAINS ? { ...r, status } : r));
      const choice = chooseRealization(pool, { slug: "trains", source: "profile" }, "child")!;
      expect(choice.realization).toBe(NEUTRAL);
      expect(choice.realization.status).toBe("qualified");
    }
  });

  it("promotion makes it servable, and a served lesson pins the qualified identity it used", () => {
    const draft = { ...clone(TRAINS), status: "needs_review" as const };
    expect(() => compile(draft)).toThrow(TeachingCompileError);
    const promoted = { ...draft, status: "qualified" as const };
    const served = compile(promoted).template.lesson;
    expect(served.teaching).toMatchObject({
      schema: "teaching-program/v1", programId: PROGRAM.id, programVersion: PROGRAM.version,
      realization: { contextId: promoted.contextId, version: promoted.version },
    });
    // A later revision is a new version with a new digest; the lesson
    // already served keeps the identity it was compiled with.
    const revised = { ...promoted, version: promoted.version + 1 };
    const next = compile(revised).template.lesson;
    expect(next.teaching!.realization.version).toBe(promoted.version + 1);
    expect(next.teaching!.realization.digest).not.toBe(served.teaching!.realization.digest);
    expect(served.teaching!.realization.version).toBe(promoted.version);
  });
});
