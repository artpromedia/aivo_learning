/**
 * Synthetic English content shaped like the real schemas. No learner data.
 */
import type { FieldVariant } from "../types.js";
import { sourceHash } from "../server/hash.js";
import type { ExtractOptions } from "../server/extract.js";

export const GLOSSARY = {
  doNotTranslate: { terms: ["AIVO", "AIVO Learning", "IEP"] },
  tutorNames: { terms: ["Nova", "Lingua", "Echo", "Compass"], brandCharacters: ["AIVO", "Cloud"] },
};

export const OPTIONS: ExtractOptions = {
  glossaryTerms: ["AIVO Learning", "Compass", "Lingua", "Cloud", "AIVO", "Echo", "Nova", "IEP"],
};

export const SKILL = {
  id: "ccss-math.K.CC.A.1",
  title: "Count to 100",
  description: "I can count to 100 by ones and by tens.",
  subject: "math",
  gradeBand: "K",
  frameworkRefs: [{ framework: "CCSS-Math", code: "K.CC.A.1" }],
  prerequisites: [],
  evidenceStatements: ["Counts aloud from 1 to 100."],
  entryPoint: true,
};

export const READING_SKILL = {
  id: "ccss-ela.K.RF.3",
  title: "Read short-a words",
  description: "I can read words like \"cat\" and \"map\".",
  adultDescription: "Decodes consonant-vowel-consonant words with a short a.",
  subject: "ela",
  gradeBand: "K",
  frameworkRefs: [],
  prerequisites: [],
};

export const V2_MATH_ITEM = {
  itemKey: "math-k-add-ducks-04",
  skillId: "math.addition.k",
  gradeBand: "K",
  standardCode: "CCSS.MATH.CONTENT.K.OA.A.2",
  prompt: "🦆🦆 and 🦆 swim together.\n2 + 1 = how many ducks?",
  choices: [
    { id: "a", label: "1" },
    { id: "b", label: "two ducks" },
    { id: "c", label: "4" },
    { id: "d", label: "3" },
  ],
  answerKey: "d",
  hints: ["Count all the ducks together.", "Start with 2, then count 1 more."],
  modalities: ["visual"],
  lightReading: true,
  irt: { a: 0.95, b: -2.11, c: 0.2 },
  calibrationMethod: "authored_provisional",
  calibrationSampleSize: 0,
  review: { status: "approved", authoredBy: "synthetic", rationale: "1: counts one group.", reviewedBy: "Synthetic Reviewer", reviewedAt: "2026-08-14T00:00:00.000Z" },
  subject: "math",
};

export const V2_READING_ITEM = {
  itemKey: "read-1-cvc-02",
  skillId: "reading.decoding.1",
  gradeBand: "1",
  prompt: "Read the word: \"map\". Which picture shows it?",
  choices: [
    { id: "a", label: "map" },
    { id: "b", label: "mop" },
    { id: "c", label: "cap" },
    { id: "d", label: "nap" },
  ],
  answerKey: "a",
  hints: ["Say each sound: m-a-p."],
  modalities: ["visual"],
  subject: "reading",
};

/** v3 record: exactly the fields the curriculum-branch validator allows. */
export const V3_MC_ITEM = {
  itemKey: "k12.v3.ccss.math.4.nbt.a.1.e0.easier",
  skillId: "ccss.math.4.nbt.a.1",
  evidenceStatement: 0,
  difficulty: "easier",
  gradeBand: "4",
  subject: "math",
  provenance: "ai_drafted",
  reviewer: null,
  prompt: "In 4,520 the digit 5 is in which place?",
  choices: [
    { id: "a", label: "ones" },
    { id: "b", label: "tens" },
    { id: "c", label: "hundreds" },
    { id: "d", label: "thousands" },
  ],
  answerKey: "c",
};

export const V3_CONSTRUCTED_ITEM = {
  itemKey: "k12.v3.ccss.math.4.nbt.a.1.e0.harder",
  skillId: "ccss.math.4.nbt.a.1",
  evidenceStatement: 0,
  difficulty: "harder",
  gradeBand: "4",
  subject: "math",
  provenance: "ai_drafted",
  reviewer: null,
  prompt: "Explain why the 5 in 4,520 is worth ten times the 5 in 4,052.",
  response: {
    kind: "constructed",
    exemplar: "The first 5 is in the hundreds place and the second is in the tens place.",
    criteria: ["Names both places", "States the ten-times relationship"],
  },
};

export const NOVA_LESSON = {
  id: "nova.compare.v1",
  tutorSlug: "nova",
  version: 1,
  skillCode: "3.NF.d",
  graphSkillIds: ["ccss-math.3.NF.A.3"],
  difficultyBand: "on_grade",
  gradeBand: "3",
  lesson: {
    title: "Comparing fractions",
    objective: "Compare two fractions using >, < or =.",
    why: "Comparing helps Nova share pizza fairly.",
    already: ["Equal parts"],
    byEnd: "You'll compare 1/2 and 3/4.",
    skillCode: "3.NF.d — Compare fractions",
    steps: [
      { id: "n1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "n2",
        stage: "practice",
        kind: "mcq",
        prompt: "Which is bigger: 1/2 or 3/4?",
        choices: [{ t: "1/2", e: "🍕" }, { t: "3/4", correct: true }],
        hints: ["Look at the bars.", "Solve for x: x + 3 = 7."],
        feedbackRight: "Yes! 3/4 > 1/2.",
        isCheck: true,
        micSeed: "three fourths is bigger",
        visual: { type: "bars", bars: [{ den: 2, fill: 1, label: "A", color: "#7C3AED" }] },
      },
      {
        id: "n3",
        stage: "learn",
        kind: "manipulate",
        prompt: "Build it.",
        hints: [],
        scene: { sceneId: "nova-scene-1", tutor: "nova", prompt: "Inner scene copy" },
      },
      { id: "n4", stage: "reflect", kind: "exit", prompt: "How did that feel?", choices: [{ t: "Great" }], hints: [] },
    ],
    nextUp: "Fractions on a number line",
    homeworkTie: null,
  },
};

export const ECHO_LESSON = {
  id: "echo.s.v1",
  tutorSlug: "echo",
  version: 1,
  skillCode: "SLP.2",
  difficultyBand: "on_grade",
  gradeBand: "K-2",
  lesson: {
    title: "The S sound",
    objective: "Say the S sound clearly.",
    why: "S starts so many words.",
    already: [],
    byEnd: "You'll say three S-words.",
    skillCode: "SLP goal 2",
    steps: [
      { id: "e1", stage: "ready", kind: "checkin", prompt: "How is your voice today?", choices: [{ t: "Ready" }], hints: [] },
      {
        id: "e4",
        stage: "guided",
        kind: "speak",
        prompt: "Say it with me: \"sun\". Your turn.",
        micSeed: "sun",
        mouthCue: { glyph: "👄", sound: "s", tip: "Teeth almost together." },
        hints: [],
      },
      { id: "e6", stage: "show", kind: "mcq", prompt: "Tap the word that starts with S.", choices: [{ t: "Sock", correct: true }, { t: "Ball" }], hints: [] },
      {
        id: "e7",
        stage: "learn",
        kind: "teach",
        prompt: "Read with me.",
        visual: { type: "passage", sentences: ["Sam sees the sun."], terms: [{ term: "sees", gloss: "looks at something" }] },
        hints: [],
      },
    ],
    nextUp: "S in the middle of words",
    homeworkTie: "Say \"sun, star\" to a grown-up tonight.",
  },
};

export const LINGUA_LESSON = {
  id: "lingua.greet.v1",
  tutorSlug: "lingua",
  version: 1,
  skillCode: "WL.SP.1",
  difficultyBand: "on_grade",
  gradeBand: "K-8",
  lesson: {
    title: "Greetings in Spanish",
    objective: "Say hola and adiós.",
    why: "Two little words.",
    already: [],
    byEnd: "You'll greet Lingua.",
    skillCode: "WL.SP.1",
    steps: [
      {
        id: "l4",
        stage: "learn",
        kind: "teach",
        prompt: "\"Hola\" means hello. Say it: OH-la. ¡Hola!",
        vocab: ["hola — hello"],
        hints: [],
      },
      {
        id: "l6",
        stage: "practice",
        kind: "speak",
        prompt: "Say \"¡Hola, Lingua!\"",
        micSeed: "hola",
        speechTarget: { lang: "es-ES" },
        hints: [],
      },
    ],
    nextUp: "Numbers",
    homeworkTie: null,
  },
};

export const MATH_PACK = {
  id: "math-k-fall-2026",
  title: "Math · Kindergarten · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "K",
  skillGraphRefs: ["ccss-math-k"],
  publisher: { name: "AIVO Curriculum Team" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  assets: [{ id: "img-apples", kind: "image", src: "https://cdn.example/apples.png", alt: "Three red apples." }],
  activities: [
    {
      id: "math-k-01",
      title: "Counting one at a time",
      skillId: "ccss-math.K.CC.B.4",
      type: "multiple_choice",
      prompt: "How many apples?",
      choices: [{ id: "c1", label: "3", correct: true }, { id: "c2", label: "four" }],
      difficulty: "intro",
      phase: "instruction",
      adaptations: {
        functioningLevels: ["STANDARD", "NON_VERBAL"],
        variants: { NON_VERBAL: { prompt: "Tap each apple as it lights up.", responseMode: "pointing", supports: ["tap-along highlighting"] } },
      },
      rubric: { criteria: [{ id: "count", description: "Counts each apple once", levels: [{ score: 1, label: "Emerging", descriptor: "Skips one." }] }] },
    },
    { id: "math-k-02", title: "Say it", skillId: "ccss-math.K.CC.B.4", type: "voice", prompt: "Say the number.", expectedAnswer: "three|3", difficulty: "core" },
  ],
  levelAdaptations: { STANDARD: { description: "Full prompts.", supports: ["read-aloud"], responseModes: ["selection"] } },
};

export const NOVA_SCENE = {
  sceneId: "nova-scene-1",
  tutor: "nova",
  band: "k5",
  theme: "space",
  skill: "K.OA.A.2",
  title: "Add within 5",
  primitive: "manipulate",
  prompt: "3 astronauts are here. 2 more land. How many now?",
  greet: "Load them into the cargo bay.",
  win: "5 astronauts!",
  sources: [{ label: "🧑‍🚀", category: "a" }],
  zones: [{ accepts: "*", label: "Cargo bay" }],
  answer: { kind: "count", target: 5 },
  scaffolds: ["ten-frame"],
};

export const SAGE_SCENE = {
  sceneId: "sage-rhyme",
  tutor: "sage",
  band: "k5",
  theme: "forest",
  skill: "RF.K.2",
  primitive: "manipulate",
  prompt: "Sort the words by their rhyme.",
  sources: [{ label: "hat", category: "at" }, { label: "bun", category: "un" }],
  zones: [{ accepts: "at", label: "rhymes with cat" }],
  answer: { kind: "placement" },
  scaffolds: [],
};

export const LINGUA_SCENE = {
  sceneId: "lingua-words",
  tutor: "lingua",
  band: "k5",
  theme: "cafe",
  skill: "WL.1",
  primitive: "manipulate",
  targetVoice: "es-ES",
  prompt: "Match each word to its picture.",
  sources: [{ label: "gato", category: "cat", lang: "es" }],
  zones: [{ accepts: "cat", label: "Cat" }],
  answer: { kind: "placement" },
  scaffolds: [],
};

export const SPARK_SCENE = {
  sceneId: "spark-pedigree",
  tutor: "spark",
  band: "9-12",
  theme: "lab",
  skill: "HS-LS3-3",
  primitive: "manipulate",
  prompt: "Which inheritance pattern fits?",
  scienceActivity: { kind: "genetics", mode: "pedigree", options: ["autosomal dominant", "autosomal recessive"], claims: ["Two carriers can have an affected child."] },
  answer: { kind: "choice", options: ["autosomal dominant", "autosomal recessive"], correct: "autosomal recessive", question: "Pick the pattern." },
  scaffolds: [],
};

/** A synthetic machine draft of `source` (never a real provider call). */
export function machineDraft(text: string, source: string, overrides: Partial<FieldVariant> = {}): FieldVariant {
  return {
    text,
    sourceHash: sourceHash(source),
    status: "machine_draft",
    origin: "machine",
    provider: "fake-gateway",
    model: "fake-model-1",
    draftedAt: "2026-11-06T10:00:00.000Z",
    reviewer: null,
    reviewedAt: null,
    ...overrides,
  };
}

/** A synthetic reviewed variant, as the review console would record it (tests only). */
export function reviewedVariant(text: string, source: string, overrides: Partial<FieldVariant> = {}): FieldVariant {
  return machineDraft(text, source, {
    status: "reviewed",
    reviewer: "synthetic-reviewer@example.test",
    reviewedAt: "2026-11-06T12:00:00.000Z",
    ...overrides,
  });
}
