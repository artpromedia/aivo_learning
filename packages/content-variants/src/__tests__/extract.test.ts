import { describe, expect, it } from "vitest";
import {
  extractItemUnit,
  extractLessonUnit,
  extractPackUnit,
  extractSceneUnit,
  extractSkillUnit,
  type ItemSource,
  type LessonTemplateSource,
  type SceneSource,
} from "../server/extract.js";
import type { ContentUnit } from "../types.js";
import {
  ECHO_LESSON,
  LINGUA_LESSON,
  LINGUA_SCENE,
  MATH_PACK,
  NOVA_LESSON,
  NOVA_SCENE,
  OPTIONS,
  READING_SKILL,
  SAGE_SCENE,
  SKILL,
  SPARK_SCENE,
  V2_MATH_ITEM,
  V2_READING_ITEM,
  V3_CONSTRUCTED_ITEM,
  V3_MC_ITEM,
} from "./fixtures.js";

const roleOf = (unit: ContentUnit, path: string) => unit.fields.find((f) => f.path === path)?.role;
const fieldOf = (unit: ContentUnit, path: string) => {
  const field = unit.fields.find((f) => f.path === path);
  if (!field) throw new Error(`no field ${path} in ${unit.unitId}: ${unit.fields.map((f) => f.path).join(", ")}`);
  return field;
};
const translatablePaths = (unit: ContentUnit) => unit.fields.filter((f) => f.role === "translatable").map((f) => f.path);

describe("skills", () => {
  it("translates the title and the learner and adult descriptions; ids stay fixed", () => {
    const unit = extractSkillUnit(SKILL, "ccss.math.k.cc.a.1", OPTIONS);
    expect(unit.unitId).toBe("ccss.math.k.cc.a.1");
    expect(translatablePaths(unit)).toEqual(["title", "description"]);
    expect(roleOf(unit, "evidenceStatements[0]")).toBe("out_of_scope");
    expect(roleOf(unit, "frameworkRefs[0].code")).toBe("fixed");
    expect(unit.subject).toBe("math");
    expect(unit.draftable).toBe(true);

    const reading = extractSkillUnit(READING_SKILL, "ccss.ela.k.rf.3", OPTIONS);
    expect(fieldOf(reading, "adultDescription")).toMatchObject({ role: "translatable", audience: "adult" });
    expect(reading.subject).toBe("reading");
    expect(reading.scope).toBe("literacy");
    // Option A: quoted words in a literacy description stay English.
    expect(fieldOf(reading, "description").protected.map((s) => [s.kind, s.text, s.lang])).toEqual([
      ["target_language", "cat", "en"],
      ["target_language", "map", "en"],
    ]);
    expect(reading.markingRequired).toBe(true);
    expect(reading.draftable).toBe(false);
  });
});

describe("placement items", () => {
  it("v2: prompt, word choices and hints are translatable; ids, keys and review are not", () => {
    const unit = extractItemUnit(V2_MATH_ITEM as ItemSource, "baseline-core", OPTIONS);
    expect(unit.unitId).toBe("baseline-core/math-k-add-ducks-04");
    expect(translatablePaths(unit)).toEqual(["prompt", "choices[#b].label", "hints[0]", "hints[1]"]);
    expect(roleOf(unit, "choices[#a].label")).toBe("fixed"); // "1" has no text to translate
    expect(roleOf(unit, "answerKey")).toBe("fixed");
    expect(roleOf(unit, "review.rationale")).toBe("out_of_scope");
    expect(fieldOf(unit, "prompt").protected.map((s) => s.text)).toEqual(["2 + 1", "="]);
  });

  it("v2 reading (option A): answer options are English learning text; the prompt is support with the target word protected", () => {
    const unit = extractItemUnit(V2_READING_ITEM as ItemSource, "baseline-core", OPTIONS);
    expect(fieldOf(unit, "choices[#a].label")).toMatchObject({ role: "learning_text", targetLanguage: "en" });
    expect(fieldOf(unit, "prompt").protected.map((s) => s.text)).toEqual(["map"]);
    expect(unit.scope).toBe("literacy");
  });

  it("v3 records extract from exactly the curriculum validator's fields, with no change to them", () => {
    const before = JSON.stringify(V3_MC_ITEM);
    const mc = extractItemUnit(V3_MC_ITEM as ItemSource, "assessment-bank-v3", OPTIONS);
    expect(JSON.stringify(V3_MC_ITEM)).toBe(before);
    expect(mc.unitId).toBe("assessment-bank-v3/k12.v3.ccss.math.4.nbt.a.1.e0.easier");
    expect(translatablePaths(mc)).toEqual(["prompt", "choices[#a].label", "choices[#b].label", "choices[#c].label", "choices[#d].label"]);
    expect(mc.fields.filter((f) => f.role === "unclassified")).toEqual([]);

    const constructed = extractItemUnit(V3_CONSTRUCTED_ITEM as ItemSource, "assessment-bank-v3", OPTIONS);
    expect(translatablePaths(constructed)).toEqual(["prompt"]);
    expect(roleOf(constructed, "response.exemplar")).toBe("out_of_scope");
    expect(roleOf(constructed, "response.criteria[1]")).toBe("out_of_scope");
    expect(roleOf(constructed, "provenance")).toBe("fixed");
  });

  it("accessible alternatives are translatable when an item carries them", () => {
    const unit = extractItemUnit(
      { ...V2_MATH_ITEM, accessibility: { altText: "Three ducks on a pond.", captions: "Ducks quack." } } as ItemSource,
      "baseline-core",
      OPTIONS,
    );
    expect(roleOf(unit, "accessibility.altText")).toBe("translatable");
    expect(roleOf(unit, "accessibility.captions")).toBe("translatable");
  });
});

describe("lesson templates", () => {
  const nova = extractLessonUnit(NOVA_LESSON as LessonTemplateSource, OPTIONS);

  it("addresses steps by id and covers lesson copy, step text, scaffold rungs, checks and feedback", () => {
    expect(translatablePaths(nova)).toEqual([
      "lesson.title",
      "lesson.objective",
      "lesson.why",
      "lesson.already[0]",
      "lesson.byEnd",
      "lesson.steps[#n2].prompt",
      "lesson.steps[#n2].hints[0]",
      "lesson.steps[#n2].hints[1]",
      "lesson.steps[#n2].feedbackRight",
      "lesson.steps[#n2].visual.bars[0].label",
      "lesson.steps[#n3].prompt",
      "lesson.steps[#n4].prompt",
      "lesson.steps[#n4].choices[0].t",
      "lesson.nextUp",
    ]);
    expect(fieldOf(nova, "lesson.steps[#n2].hints[1]").context).toMatchObject({ stepId: "n2", stepKind: "mcq", stage: "practice" });
    // "1/2" and "3/4" have no words to translate.
    expect(fieldOf(nova, "lesson.steps[#n2].choices[1].t")).toMatchObject({ role: "fixed", reason: "no_text" });
  });

  it("embedded scenes belong to their scene unit", () => {
    expect(nova.sceneRefs).toEqual(["nova-scene-1"]);
    expect(nova.fields.some((f) => f.path.includes(".scene."))).toBe(false);
  });

  it("teaching-program worked models: beat copy and skin nouns translate; the renderer's structure stays fixed", () => {
    const unit = extractLessonUnit(
      {
        ...NOVA_LESSON,
        teaching: { programId: "nova.unit-fractions" },
        lesson: {
          ...NOVA_LESSON.lesson,
          teaching: {
            schema: "teaching-program/v1",
            programId: "nova.unit-fractions",
            programVersion: 1,
            programDigest: "sha256:abc",
            compilerVersion: "teaching-compiler/1",
            targetSkillId: "ccss-math.3.NF.A.1",
            realization: { contextId: "neutral-bar", version: 1, register: "child", quiet: false, digest: "sha256:def" },
          },
          steps: [
            {
              id: "m1",
              stage: "model",
              kind: "explain",
              prompt: "Watch the bar.",
              teachingModel: {
                schema: "worked-model/v1",
                mode: "demonstration",
                programId: "nova.unit-fractions",
                programVersion: 1,
                nodeId: "uf-model",
                representation: "area_bar",
                skin: { contextId: "neutral-bar", art: "plain", wholeNoun: "bar", partNoun: "part" },
                beats: [
                  {
                    id: "uf-b1",
                    action: "show_whole",
                    state: { shape: "bar", parts: 1, shaded: [] },
                    narration: "Here is one whole bar.",
                    caption: "One whole",
                    why: "Every fraction starts from one whole.",
                    staticEquivalent: "A bar that is not cut.",
                    focus: ["whole"],
                  },
                  {
                    id: "uf-i1.s0",
                    action: "show",
                    state: { shape: "bar", parts: 4, shaded: [0] },
                    tag: "A",
                    narration: "",
                    caption: "",
                    why: "",
                    staticEquivalent: "Bar A: one of four equal parts shaded.",
                    focus: [],
                  },
                ],
              },
            },
          ],
        },
      } as LessonTemplateSource,
      OPTIONS,
    );
    expect(unit.fields.filter((f) => f.role === "unclassified")).toEqual([]);
    const model = "lesson.steps[#m1].teachingModel";
    for (const path of [
      `${model}.skin.wholeNoun`,
      `${model}.skin.partNoun`,
      `${model}.beats[#uf-b1].narration`,
      `${model}.beats[#uf-b1].caption`,
      `${model}.beats[#uf-b1].why`,
      `${model}.beats[#uf-b1].staticEquivalent`,
      `${model}.beats[#uf-i1.s0].tag`,
    ]) {
      expect(roleOf(unit, path), path).toBe("translatable");
    }
    for (const path of [
      "teaching.programId",
      "lesson.teaching.schema",
      "lesson.teaching.programId",
      "lesson.teaching.programDigest",
      "lesson.teaching.compilerVersion",
      "lesson.teaching.targetSkillId",
      "lesson.teaching.realization.contextId",
      "lesson.teaching.realization.register",
      "lesson.teaching.realization.digest",
      `${model}.schema`,
      `${model}.mode`,
      `${model}.programId`,
      `${model}.nodeId`,
      `${model}.representation`,
      `${model}.skin.contextId`,
      `${model}.skin.art`,
      `${model}.beats[#uf-b1].id`,
      `${model}.beats[#uf-b1].action`,
      `${model}.beats[#uf-b1].state.shape`,
      `${model}.beats[#uf-b1].focus[0]`,
    ]) {
      expect(roleOf(unit, path), path).toBe("fixed");
    }
  });

  it("teaching-segment/v1: demonstration, tries, misconception and picture-variant copy translate; ids and tokens stay fixed", () => {
    const unit = extractLessonUnit(
      {
        ...NOVA_LESSON,
        lesson: {
          ...NOVA_LESSON.lesson,
          steps: [
            {
              id: "n4",
              stage: "teach",
              kind: "teach",
              teaching: {
                version: "teaching-segment/v1",
                segmentId: "nova.comparing-fractions.v1#n4/unit-fractions",
                domain: "math",
                path: "First we'll check equal parts.",
                model: {
                  kind: "fraction_area",
                  construct: "area_part_whole",
                  beats: [{ id: "split4", action: "split", wholes: [{ parts: 4, shaded: [] }], caption: "I split the {whole} into 4 equal {parts}.", why: "Fractions need equal parts." }],
                  guided: { id: "make-third", prompt: "Choose one {part}.", parts: 3, hints: ["Any one is a third."], right: "Yes. That is 1/3.", choices: [{ label: "one part" }, { label: "two parts" }], correct: 0 },
                  misconception: {
                    id: "unequal-thirds",
                    prompt: "Is the shaded {part} one third?",
                    whole: { parts: 3, weights: [2, 1, 1], shaded: [1] },
                    claimHolds: false,
                    feedbackYes: "Look again: the parts are not equal.",
                    feedbackNo: "Right. The parts are not equal.",
                    reteach: [{ id: "fold-check", action: "compare", aligned: true, wholes: [], caption: "Equal {parts} are how we check.", why: "A third is one of three equal parts." }],
                    fresh: { id: "make-quarter", prompt: "Choose one {part} to show a quarter.", parts: 4, hints: ["Pick any one."], right: "Yes. That is 1/4.", choices: [{ label: "one slice" }], correct: 0 },
                  },
                  variants: [{ variant: "orange", label: "Oranges", intro: "Here is one orange.", nouns: { whole: "orange", wholes: "oranges", part: "slice", parts: "slices" } }],
                },
              },
            },
          ],
        },
      } as LessonTemplateSource,
      OPTIONS,
    );
    expect(unit.fields.filter((f) => f.role === "unclassified")).toEqual([]);
    const t = "lesson.steps[#n4].teaching";
    const m = `${t}.model`;
    for (const p of [`${t}.version`, `${t}.segmentId`, `${t}.domain`, `${m}.kind`, `${m}.construct`, `${m}.beats[#split4].id`, `${m}.beats[#split4].action`, `${m}.guided.id`, `${m}.misconception.id`, `${m}.misconception.reteach[#fold-check].action`, `${m}.misconception.fresh.id`, `${m}.variants[0].variant`]) {
      expect(roleOf(unit, p), p).toBe("fixed");
    }
    for (const p of [`${t}.path`, `${m}.beats[#split4].caption`, `${m}.beats[#split4].why`, `${m}.guided.prompt`, `${m}.guided.hints[0]`, `${m}.guided.right`, `${m}.guided.choices[1].label`, `${m}.misconception.prompt`, `${m}.misconception.feedbackYes`, `${m}.misconception.feedbackNo`, `${m}.misconception.reteach[#fold-check].caption`, `${m}.misconception.reteach[#fold-check].why`, `${m}.misconception.fresh.prompt`, `${m}.misconception.fresh.hints[0]`, `${m}.misconception.fresh.right`, `${m}.misconception.fresh.choices[0].label`, `${m}.variants[0].label`, `${m}.variants[0].intro`, `${m}.variants[0].nouns.whole`, `${m}.variants[0].nouns.wholes`, `${m}.variants[0].nouns.part`, `${m}.variants[0].nouns.parts`]) {
      expect(roleOf(unit, p), p).toBe("translatable");
    }
  });

  it("misconception reteach steps are classified by the step rules against the nested step", () => {
    const unit = extractLessonUnit(
      {
        ...NOVA_LESSON,
        lesson: {
          ...NOVA_LESSON.lesson,
          steps: [
            {
              id: "g2",
              stage: "practice",
              kind: "mcq",
              prompt: "Which bar shows one fourth?",
              choices: [{ t: "the first bar", correct: true }, { t: "the second bar" }],
              misconceptionReteach: {
                misconceptionId: "uf.unequal-parts",
                steps: [
                  {
                    id: "g2~reteach-followup",
                    stage: "practice",
                    kind: "mcq",
                    prompt: "Try again: which bar has equal parts?",
                    hints: ["Equal parts are the same size."],
                    choices: [{ t: "the top bar", correct: true }, { t: "the bottom bar" }],
                    micSeed: "the top bar",
                  },
                ],
              },
            },
          ],
        },
      } as LessonTemplateSource,
      OPTIONS,
    );
    expect(unit.fields.filter((f) => f.role === "unclassified")).toEqual([]);
    const reteach = "lesson.steps[#g2].misconceptionReteach";
    const nested = `${reteach}.steps[#g2~reteach-followup]`;
    expect(roleOf(unit, `${reteach}.misconceptionId`)).toBe("fixed");
    expect(roleOf(unit, `${nested}.id`)).toBe("fixed");
    expect(roleOf(unit, `${nested}.kind`)).toBe("fixed");
    expect(roleOf(unit, `${nested}.prompt`)).toBe("translatable");
    expect(roleOf(unit, `${nested}.hints[0]`)).toBe("translatable");
    expect(roleOf(unit, `${nested}.choices[0].t`)).toBe("translatable");
    expect(roleOf(unit, `${nested}.micSeed`)).toBe("answer_bound");
  });

  it("keeps the expected spoken answer and ids out of translation, and protects math", () => {
    expect(fieldOf(nova, "lesson.steps[#n2].micSeed")).toMatchObject({ role: "answer_bound" });
    expect(roleOf(nova, "lesson.skillCode")).toBe("fixed");
    expect(roleOf(nova, "lesson.steps[#n2].visual.bars[0].label")).toBe("translatable");
    expect(fieldOf(nova, "lesson.objective").protected.map((s) => s.text)).toEqual([">", "<", "="]);
    expect(fieldOf(nova, "lesson.steps[#n2].hints[1]").protected.map((s) => `${s.kind}:${s.text}`)).toEqual([
      "variable:x",
      "math:x + 3 = 7",
    ]);
    expect(fieldOf(nova, "lesson.why").protected.map((s) => `${s.kind}:${s.text}`)).toEqual(["glossary:Nova"]);
    expect(nova.markingRequired).toBe(false);
  });

  it("option A (speech): articulation targets, the modelled word, scored answer options and passages stay English", () => {
    const echo = extractLessonUnit(ECHO_LESSON as LessonTemplateSource, OPTIONS);
    expect(echo.scope).toBe("literacy");
    expect(fieldOf(echo, "lesson.steps[#e4].micSeed")).toMatchObject({ role: "learning_text", targetLanguage: "en" });
    expect(fieldOf(echo, "lesson.steps[#e4].mouthCue.sound")).toMatchObject({ role: "learning_text", targetLanguage: "en" });
    expect(roleOf(echo, "lesson.steps[#e4].mouthCue.tip")).toBe("translatable");
    expect(roleOf(echo, "lesson.steps[#e6].choices[0].t")).toBe("learning_text");
    expect(roleOf(echo, "lesson.steps[#e7].visual.sentences[0]")).toBe("learning_text");
    expect(roleOf(echo, "lesson.steps[#e7].visual.terms[0].term")).toBe("learning_text");
    expect(roleOf(echo, "lesson.steps[#e7].visual.terms[0].gloss")).toBe("translatable");
    // Check-in feelings are support copy, not the learning.
    expect(roleOf(echo, "lesson.steps[#e1].choices[0].t")).toBe("translatable");
    expect(fieldOf(echo, "lesson.steps[#e4].prompt").protected.map((s) => s.text)).toEqual(["sun"]);
    expect(fieldOf(echo, "lesson.homeworkTie").protected.map((s) => s.text)).toEqual(["sun, star"]);
    expect(echo.draftable).toBe(false);
  });

  it("course scope is planner metadata: tokens and ids are fixed, course names and the grade decision are for adults, nothing translates", () => {
    const unit = extractLessonUnit(
      {
        ...NOVA_LESSON,
        courseScope: {
          courseNames: ["Algebra I", "Integrated Math I"],
          pathways: ["traditional", "integrated"],
          prerequisiteSkillIds: ["ccss-math.HSF.IF.B.4", "ccss-math.8.F.B.4"],
          courseAssignmentStatus: "assigned_course_required",
          gradeDecision: "Targets Algebra I or Integrated Math I when assigned; the grade band alone never implies enrollment.",
        },
      } as LessonTemplateSource,
      OPTIONS,
    );
    for (const path of ["courseScope.pathways[0]", "courseScope.pathways[1]", "courseScope.prerequisiteSkillIds[0]", "courseScope.prerequisiteSkillIds[1]", "courseScope.courseAssignmentStatus"]) {
      expect(fieldOf(unit, path), path).toMatchObject({ role: "fixed", reason: "identifier" });
    }
    for (const path of ["courseScope.courseNames[0]", "courseScope.courseNames[1]", "courseScope.gradeDecision"]) {
      expect(fieldOf(unit, path), path).toMatchObject({ role: "out_of_scope", reason: "course_scope_metadata" });
    }
    expect(unit.fields.some((f) => f.role === "unclassified")).toBe(false);
    // The learner-facing copy of the lesson is exactly what it was without the field.
    expect(translatablePaths(unit)).toEqual(translatablePaths(nova));
  });

  it("Lingua: the target language comes from speechTarget; target words are protected", () => {
    const lingua = extractLessonUnit(LINGUA_LESSON as LessonTemplateSource, OPTIONS);
    expect(lingua.scope).toBe("world_language");
    expect(lingua.targetLanguage).toBe("es");
    expect(fieldOf(lingua, "lesson.steps[#l6].micSeed")).toMatchObject({ role: "learning_text", targetLanguage: "es" });
    expect(fieldOf(lingua, "lesson.steps[#l4].prompt").protected.map((s) => [s.text, s.lang])).toEqual([
      ["Hola", "es"],
      ["¡Hola!", "es"],
    ]);
    expect(fieldOf(lingua, "lesson.steps[#l4].vocab[0]").protected.map((s) => s.text)).toEqual(["hola"]);
    expect(fieldOf(lingua, "lesson.steps[#l6].prompt").protected.map((s) => s.text)).toEqual(["¡Hola, Lingua!"]);
  });
});

describe("content packs", () => {
  it("covers activity copy and functioning-level variants; facilitator and teacher metadata are out of scope", () => {
    const unit = extractPackUnit(MATH_PACK, OPTIONS);
    expect(translatablePaths(unit)).toEqual([
      "assets[#img-apples].alt",
      "activities[#math-k-01].title",
      "activities[#math-k-01].prompt",
      "activities[#math-k-01].choices[#c2].label",
      "activities[#math-k-01].adaptations.variants.NON_VERBAL.prompt",
      "activities[#math-k-02].title",
      "activities[#math-k-02].prompt",
    ]);
    expect(fieldOf(unit, "activities[#math-k-01].adaptations.variants.NON_VERBAL.prompt").context.functioningLevel).toBe("NON_VERBAL");
    expect(roleOf(unit, "activities[#math-k-01].adaptations.variants.NON_VERBAL.supports[0]")).toBe("out_of_scope");
    expect(roleOf(unit, "activities[#math-k-01].rubric.criteria[#count].levels[0].descriptor")).toBe("out_of_scope");
    expect(roleOf(unit, "activities[#math-k-02].expectedAnswer")).toBe("answer_bound");
    expect(roleOf(unit, "title")).toBe("out_of_scope");
    expect(roleOf(unit, "levelAdaptations.STANDARD.responseModes[0]")).toBe("fixed");
  });

  it("phoneme notation is fixed and an unclaimed-level reason is pack metadata", () => {
    const pack = {
      ...MATH_PACK,
      unclaimedLevels: { PRE_SYMBOLIC: "Needs letters to stand for sounds." },
      activities: MATH_PACK.activities.map((a, i) => (i === 0 ? { ...a, targetPhonemes: ["/f/", "/r/"] } : a)),
    };
    const unit = extractPackUnit(pack, OPTIONS);
    expect(roleOf(unit, "activities[#math-k-01].targetPhonemes[0]")).toBe("fixed");
    expect(roleOf(unit, "unclaimedLevels.PRE_SYMBOLIC")).toBe("out_of_scope");
    expect(unit.fields.some((f) => f.role === "unclassified")).toBe(false);
  });

  it("an agent-checked v2 variant: its answer options are copy; type, scoring, review and topic tags are fixed", () => {
    const pack = {
      ...MATH_PACK,
      activities: MATH_PACK.activities.map((a, i) =>
        i === 0
          ? {
              ...a,
              topics: ["food_and_eating"],
              adaptations: {
                ...(a as { adaptations?: Record<string, unknown> }).adaptations,
                variants: {
                  NON_VERBAL: {
                    prompt: "Which plate has 3 apples?",
                    type: "multiple_choice",
                    scoring: "accuracy",
                    authoredBy: "agent_checked",
                    assetRefs: ["img-apples"],
                    choices: [
                      { id: "a", label: "Plate A", correct: true },
                      { id: "b", label: "Plate B" },
                    ],
                    agentReview: {
                      writer: "writer-run",
                      reviewer: "review-run",
                      reviewedAt: "2026-12-07T14:00:00Z",
                      batch: "batch-1",
                    },
                  },
                },
              },
            }
          : a,
      ),
    };
    const unit = extractPackUnit(pack, OPTIONS);
    const v = "activities[#math-k-01].adaptations.variants.NON_VERBAL";
    expect(roleOf(unit, `${v}.choices[#a].label`)).toBe("translatable");
    for (const path of [
      `${v}.type`, `${v}.scoring`, `${v}.authoredBy`, `${v}.assetRefs[0]`, `${v}.choices[#a].id`,
      `${v}.agentReview.writer`, `${v}.agentReview.reviewer`, `${v}.agentReview.reviewedAt`, `${v}.agentReview.batch`,
      "activities[#math-k-01].topics[0]",
    ]) {
      expect(fieldOf(unit, path), path).toMatchObject({ role: "fixed", reason: "identifier" });
    }
    expect(unit.fields.some((f) => f.role === "unclassified")).toBe(false);
  });
});

describe("scenes", () => {
  it("covers the copy block, labels and captions; emoji, ids and the answer key stay fixed", () => {
    const unit = extractSceneUnit(NOVA_SCENE as SceneSource, OPTIONS);
    expect(translatablePaths(unit)).toEqual(["prompt", "greet", "win", "zones[0].label"]);
    expect(roleOf(unit, "sources[0].label")).toBe("fixed");
    expect(roleOf(unit, "skill")).toBe("fixed");
    expect(roleOf(unit, "title")).toBe("out_of_scope");
    expect(roleOf(unit, "answer.kind")).toBe("fixed");
  });

  it("option A literacy scene: word chips are English learning text", () => {
    const unit = extractSceneUnit(SAGE_SCENE as SceneSource, OPTIONS);
    expect(fieldOf(unit, "sources[0].label")).toMatchObject({ role: "learning_text", targetLanguage: "en" });
    expect(roleOf(unit, "zones[0].label")).toBe("translatable");
    expect(unit.markingRequired).toBe(true);
  });

  it("Lingua scene: sources marked lang are target-language words in that language", () => {
    const unit = extractSceneUnit(LINGUA_SCENE as SceneSource, OPTIONS);
    expect(unit.targetLanguage).toBe("es");
    expect(fieldOf(unit, "sources[0].label")).toMatchObject({ role: "learning_text", targetLanguage: "es" });
    expect(roleOf(unit, "zones[0].label")).toBe("translatable");
  });

  it("text an answer is checked against is answer-bound, wherever it appears", () => {
    const unit = extractSceneUnit(SPARK_SCENE as SceneSource, OPTIONS);
    expect(roleOf(unit, "answer.options[0]")).toBe("answer_bound");
    expect(roleOf(unit, "answer.correct")).toBe("answer_bound");
    expect(roleOf(unit, "answer.question")).toBe("translatable");
    expect(fieldOf(unit, "scienceActivity.options[1]")).toMatchObject({ role: "answer_bound", reason: "equals_answer_value" });
    expect(roleOf(unit, "scienceActivity.claims[0]")).toBe("translatable");
    expect(roleOf(unit, "scienceActivity.mode")).toBe("fixed");
  });

  it("an unknown string is unclassified, never silently translatable", () => {
    const unit = extractSceneUnit({ ...NOVA_SCENE, newLearnerCopy: "Surprise!" } as SceneSource, OPTIONS);
    expect(fieldOf(unit, "newLearnerCopy")).toMatchObject({ role: "unclassified" });
  });
});
