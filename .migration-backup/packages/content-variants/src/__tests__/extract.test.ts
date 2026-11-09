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
