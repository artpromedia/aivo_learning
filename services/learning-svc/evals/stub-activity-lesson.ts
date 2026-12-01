/**
 * STUB GENERATION — not a model.
 *
 * Builds the JSON a model is asked for under a generated-activity plan: one
 * step per planned slot, each activity step naming its template and filling
 * that template's slots from a small canned content pack. It exists so the
 * generator, the realizer, the serving gates and the cache-read path can be
 * exercised without a model or a network (the eval dry run and the tests).
 *
 * A lesson built here proves the pipeline accepts a plan-conforming lesson
 * and rejects a broken one. It proves nothing about what a real model
 * writes: every consumer labels its results as stub generations.
 */
import { activityTemplateTag, type ActivitySlot, type LessonActivityPlan } from "@aivo/lesson-shell";

export const STUB_GENERATION_LABEL = "stub-generation (canned content, no model)";

interface StubQuestion {
  prompt: string;
  simple: string;
  correct: string;
  wrong: [string, string];
  hint: string;
}
interface StubSort {
  prompt: string;
  simple: string;
  hint: string;
  groups: [{ id: string; label: string }, { id: string; label: string }];
  items: Array<{ label: string; group: string }>;
}
interface StubOrder {
  prompt: string;
  simple: string;
  hint: string;
  /** Listed out of order; `answer` is the right order as indexes. */
  items: [string, string, string];
  answer: [number, number, number];
}
interface StubEvidence {
  prompt: string;
  simple: string;
  hint: string;
  claim: string;
  sentences: [string, string, string];
  correct: number;
}
interface StubResults {
  prompt: string;
  simple: string;
  hint: string;
  bars: Array<{ den: number; fill: number; label: string }>;
  correct: string;
  wrong: [string, string];
}
interface StubModel {
  prompt: string;
  simple: string;
  hint: string;
  parts: Array<{ label: string; role: string }>;
}

export interface StubContentPack {
  teach: string;
  already: [string, string];
  /** warm-up, two practice stand-ins, and the fresh check. */
  questions: [StubQuestion, StubQuestion, StubQuestion, StubQuestion];
  guided: { prompt: string; simple: string; correct: string; wrong: [string, string]; hints: [string, string]; anotherWay: string };
  /** [practice, fresh check]. */
  sort: [StubSort, StubSort];
  order: [StubOrder, StubOrder];
  evidence: [StubEvidence, StubEvidence];
  results: [StubResults, StubResults];
  model: [StubModel, StubModel];
  draw: { prompt: string; simple: string; hint: string; lookFor: string[]; describeInstead: string };
  explain: { prompt: string; simple: string; hint: string; frames: string[]; lookFor: string[] };
  predict: { prompt: string; choices: [string, string, string] };
  reflect: { prompt: string; choices: [string, string, string] };
}

/** Subject-neutral content: living things, a plant investigation, a short passage. */
export const GENERAL_PACK: StubContentPack = {
  teach: "Here is the big idea. Plants and animals grow and change. We go one small step at a time.",
  already: ["You can look closely.", "You can tell things apart."],
  questions: [
    { prompt: "Which of these is alive?", simple: "Which one is alive?", correct: "a tree", wrong: ["a rock", "a spoon"], hint: "Think about what can grow." },
    { prompt: "Which of these needs water to grow?", simple: "Which one needs water?", correct: "a flower", wrong: ["a chair", "a coin"], hint: "Think about what gets bigger over time." },
    { prompt: "Which of these can make its own food from light?", simple: "Which one makes food from light?", correct: "a green plant", wrong: ["a pencil", "a stone"], hint: "Think about what has leaves." },
    { prompt: "Which of these grows from something planted in soil?", simple: "Which one grows in soil?", correct: "a bean plant", wrong: ["a brick", "a cup"], hint: "Think about a garden." },
  ],
  guided: {
    prompt: "Let us check one together. A puppy eats, grows and moves. What can we say about it?",
    simple: "A puppy eats and grows. What can we say?",
    correct: "It is alive",
    wrong: ["It is not alive", "It is made of stone"],
    hints: ["Ask what the puppy does every day.", "Things that eat and grow belong together."],
    anotherWay: "Think of a kitten and a toy car. Only one of them eats and grows.",
  },
  sort: [
    {
      prompt: "Sort each thing: is it living or not living?",
      simple: "Living or not living?",
      hint: "Ask: does it grow?",
      groups: [{ id: "a", label: "Living" }, { id: "b", label: "Not living" }],
      items: [{ label: "a frog", group: "a" }, { label: "a rock", group: "b" }, { label: "a tree", group: "a" }, { label: "a spoon", group: "b" }],
    },
    {
      prompt: "Sort these new things: do they grow or not?",
      simple: "Does it grow or not?",
      hint: "Look at one thing at a time.",
      groups: [{ id: "a", label: "Grows" }, { id: "b", label: "Does not grow" }],
      items: [{ label: "a kitten", group: "a" }, { label: "a bottle", group: "b" }, { label: "a daisy", group: "a" }, { label: "a key", group: "b" }],
    },
  ],
  order: [
    { prompt: "Put the steps of a growing plant in order.", simple: "What comes first, next and last?", hint: "Think about what goes into the soil.", items: ["a small sprout", "a seed", "a tall plant"], answer: [1, 0, 2] },
    { prompt: "Put the steps of a growing frog in order.", simple: "First, next, last.", hint: "Think about where a frog starts its life.", items: ["a tadpole", "a frog", "an egg"], answer: [2, 0, 1] },
  ],
  evidence: [
    {
      prompt: "Which sentence best supports the claim about light?",
      simple: "Which sentence proves it?",
      hint: "Reread the claim. Then read each sentence.",
      claim: "Plants need light to stay healthy.",
      sentences: ["Two bean plants sat on a shelf.", "The plant by the window grew tall and green.", "The plant in the dark cupboard turned pale."],
      correct: 2,
    },
    {
      prompt: "Which sentence of the new passage best supports the claim about water?",
      simple: "Which new sentence proves it?",
      hint: "Find the sentence that tells what happened without water.",
      claim: "Seeds need water to sprout.",
      sentences: ["A class kept two trays of seeds.", "They watered the first tray every day.", "The seeds in the dry tray did not sprout."],
      correct: 2,
    },
  ],
  results: [
    {
      prompt: "Look at the results. What do they show?",
      simple: "What do the bars show?",
      hint: "Compare the two bars.",
      bars: [{ den: 10, fill: 8, label: "Plant in the light: 8 cm" }, { den: 10, fill: 3, label: "Plant in the dark: 3 cm" }],
      correct: "Light helped the plant grow",
      wrong: ["Dark helped the plant grow", "Light made no difference"],
    },
    {
      prompt: "Look at the new results. What do they tell us about water?",
      simple: "What do the new bars show?",
      hint: "Find the taller bar first.",
      bars: [{ den: 10, fill: 7, label: "Watered seeds: 7 sprouted" }, { den: 10, fill: 1, label: "Dry seeds: 1 sprouted" }],
      correct: "Water helped the seeds sprout",
      wrong: ["Dry soil helped the seeds sprout", "Water made no difference"],
    },
  ],
  model: [
    {
      prompt: "Build the model of a plant: match each part to its job.",
      simple: "Match each part to its job.",
      hint: "Start with the part under the ground.",
      parts: [{ label: "roots", role: "take in water from the soil" }, { label: "stem", role: "holds the plant up" }, { label: "leaves", role: "catch light to make food" }],
    },
    {
      prompt: "Build the new model of how a plant makes more plants: match each part to its job.",
      simple: "Match each new part to its job.",
      hint: "Start with the part you can plant.",
      parts: [{ label: "seed", role: "holds the start of a new plant" }, { label: "flower", role: "makes new seeds" }, { label: "fruit", role: "protects the seeds as they grow" }],
    },
  ],
  draw: {
    prompt: "Draw a plant and show what it needs to grow.",
    simple: "Draw a plant. Show what it needs.",
    hint: "Start with the stem and the leaves.",
    lookFor: ["The plant has a stem and leaves.", "The drawing shows light or water."],
    describeInstead: "Tell or type what a plant needs to grow.",
  },
  explain: {
    prompt: "Explain how you can tell that something is alive. Say it or type it.",
    simple: "Tell how you know it is alive.",
    hint: "Think about what animals and plants do.",
    frames: ["I know it is alive because ___."],
    lookFor: ["Names something that only living things do.", "Gives an example."],
  },
  predict: {
    prompt: "We will keep one plant in the light and one in the dark. What do you think will happen?",
    choices: ["The plant in the light grows more", "The plant in the dark grows more", "I am not sure yet"],
  },
  reflect: { prompt: "What helped you most today?", choices: ["The pictures", "Trying one together", "I want more practice"] },
};

/** Fraction content (mathematics default). */
export const FRACTIONS_PACK: StubContentPack = {
  ...GENERAL_PACK,
  teach: "Here is the big idea. A fraction names equal parts of one whole. More cuts make smaller parts.",
  already: ["You can count.", "You can share things."],
  questions: [
    { prompt: "Which part is the biggest piece of one whole pizza?", simple: "Which piece is biggest?", correct: "one half", wrong: ["one third", "one fourth"], hint: "Think of a pizza cut into parts." },
    { prompt: "Which part is the smallest piece of one whole pie?", simple: "Which piece is smallest?", correct: "one sixth", wrong: ["one half", "one third"], hint: "More cuts make smaller pieces." },
    { prompt: "Two friends share one cake fairly. How much does one friend get?", simple: "Two friends share a cake. What part is one share?", correct: "one half", wrong: ["one fourth", "one tenth"], hint: "Count the friends." },
    { prompt: "Four friends share one pizza fairly. How much does one friend get?", simple: "Four friends share a pizza. What part is one share?", correct: "one fourth", wrong: ["one half", "one third"], hint: "Count the friends first." },
  ],
  guided: {
    prompt: "Let us compare two parts of the same bar. Which part is bigger?",
    simple: "Which part is bigger?",
    correct: "one half",
    wrong: ["one fourth", "one eighth"],
    hints: ["Look at the size of each piece.", "Fewer cuts make bigger pieces."],
    anotherWay: "Fold one paper strip once and another strip twice. Compare the pieces.",
  },
  sort: [
    {
      prompt: "Sort each picture by how many equal parts it shows.",
      simple: "How many equal parts?",
      hint: "Count the pieces in each picture.",
      groups: [{ id: "a", label: "Two equal parts" }, { id: "b", label: "Four equal parts" }],
      items: [{ label: "a sandwich cut in two", group: "a" }, { label: "a pizza cut in four", group: "b" }, { label: "an apple cut in two", group: "a" }, { label: "a cake cut in four", group: "b" }],
    },
    {
      prompt: "Sort these new pictures by how many equal parts they show.",
      simple: "How many equal parts now?",
      hint: "Point to each piece as you count.",
      groups: [{ id: "a", label: "Two equal parts" }, { id: "b", label: "Four equal parts" }],
      items: [{ label: "a paper folded in two", group: "a" }, { label: "a pie cut in four", group: "b" }, { label: "a bar split in two", group: "a" }, { label: "a square cut in four", group: "b" }],
    },
  ],
  order: [
    { prompt: "Put the parts in order from smallest to biggest.", simple: "Small to big.", hint: "Start with the part from the most cuts.", items: ["one third", "one fourth", "one half"], answer: [1, 0, 2] },
    { prompt: "Put these parts in order from biggest to smallest.", simple: "Big to small.", hint: "Start with the part from the fewest cuts.", items: ["one sixth", "one half", "one third"], answer: [1, 2, 0] },
  ],
  draw: {
    prompt: "Draw one whole shape. Cut it into equal parts and color one part.",
    simple: "Draw a shape. Cut it in equal parts. Color one.",
    hint: "Start with a circle or a rectangle.",
    lookFor: ["The shape is cut into equal parts.", "One part is colored."],
    describeInstead: "Tell or type how you would cut a shape into equal parts and which part you would color.",
  },
  explain: {
    prompt: "Explain why a half is bigger than a fourth of the same whole. Say it or type it.",
    simple: "Tell why a half is bigger than a fourth.",
    hint: "Think about the number of pieces in each whole.",
    frames: ["A half is bigger because ___."],
    lookFor: ["Says that fewer equal parts make bigger parts.", "Uses the same whole for both."],
  },
  model: [
    {
      prompt: "Build the fraction model: match each part to what it does.",
      simple: "Match each part to what it does.",
      hint: "Start with the number on top.",
      parts: [{ label: "numerator", role: "counts the parts we take" }, { label: "denominator", role: "counts the equal parts in the whole" }, { label: "fraction bar", role: "separates the two numbers" }],
    },
    {
      prompt: "Build the new model of a shared shape: match each word to its meaning.",
      simple: "Match each new word to its meaning.",
      hint: "Start with the full shape.",
      parts: [{ label: "whole", role: "the full shape before any cut" }, { label: "equal part", role: "one piece when all pieces match in size" }, { label: "unit fraction", role: "one single piece named as a share" }],
    },
  ],
  predict: {
    prompt: "We will cut one bar into more and more equal parts. What do you think happens to the parts?",
    choices: ["The parts get smaller", "The parts get bigger", "I am not sure yet"],
  },
};

/** Whole-number word-problem content. */
export const WHOLE_NUMBERS_PACK: StubContentPack = {
  ...GENERAL_PACK,
  teach: "Here is the big idea. A word problem tells a story with whole numbers. We go one small step at a time.",
  already: ["You can count.", "You can add small numbers."],
  questions: [
    { prompt: "A box holds 4 red pens and 3 blue pens. How many pens are there in all?", simple: "4 pens and 3 pens. How many in all?", correct: "7", wrong: ["1", "43"], hint: "Put the two groups together." },
    { prompt: "A class has 15 pens. They get 6 more. How many pens are there altogether?", simple: "15 and 6 more. How many altogether?", correct: "21", wrong: ["9", "156"], hint: "Find the two numbers in the story." },
    { prompt: "A shelf has 18 books. A girl takes 5 away. How many books are left?", simple: "18 books. 5 go away. How many are left?", correct: "13", wrong: ["23", "185"], hint: "Books go away, so the number gets smaller." },
    { prompt: "A bus has 14 riders. Then 7 more riders get on. How many riders are there in all?", simple: "14 and 7 more. How many in all?", correct: "21", wrong: ["7", "147"], hint: "More riders get on, so the number grows." },
  ],
  guided: {
    prompt: "Let us solve one together. Sam has 12 apples. He buys 9 more. How many apples does Sam have in all?",
    simple: "12 and 9 more. How many in all?",
    correct: "21",
    wrong: ["3", "129"],
    hints: ["Find the two numbers in the story.", "Put the groups together."],
    anotherWay: "Draw 12 dots, then draw 9 more dots. Count every dot.",
  },
  order: [
    { prompt: "Put the totals in order from smallest to biggest.", simple: "Small to big.", hint: "Look at the tens first.", items: ["21", "3", "108"], answer: [1, 0, 2] },
    { prompt: "Put these new totals in order from biggest to smallest.", simple: "Big to small.", hint: "Find the number with the most digits.", items: ["16", "240", "75"], answer: [1, 2, 0] },
  ],
};

/** Which canned pack a request's topic asks for (read from the words, never from the skill code). */
export function stubPackForTopic(topic: string, tutorSlug?: string): StubContentPack {
  const words = topic.replace(/\(skill [^)]+\)\s*$/, "");
  if (/\bwhole[- ]numbers?\b|\b(?:word|story) problems?\b|\bfour operations\b|\bmulti-?digit\b/i.test(words)) return WHOLE_NUMBERS_PACK;
  if (/\bfractions?\b|\bhalves\b|\bnumerators?\b|\bdenominators?\b/i.test(words)) return FRACTIONS_PACK;
  return tutorSlug === "nova" ? FRACTIONS_PACK : GENERAL_PACK;
}

function choices(labels: readonly string[], cap: number, keyed: boolean): Array<{ t: string; correct?: boolean }> {
  return labels.slice(0, Math.max(2, cap)).map((t, index) => (keyed && index === 0 ? { t, correct: true } : { t }));
}

function reducedFor(count: number): { reduced?: number[] } {
  return count > 2 ? { reduced: [0, 1] } : {};
}

const DELTA: Record<string, number> = { warmup: 6, guided: 8, practice: 10, independent_check: 12 };

function activityStep(slot: ActivitySlot, plan: LessonActivityPlan, pack: StubContentPack, questionIndex: { next: number }): Record<string, unknown> {
  const tag = activityTemplateTag(slot.template!);
  const check = slot.role === "independent_check";
  const variant = check ? 1 : 0;
  const cap = plan.limits.maxChoices;
  const base: Record<string, unknown> = { id: slot.id, stage: slot.stage, kind: slot.kind };
  const tier = slot.tier ? { difficultyTier: slot.tier, ...(slot.tier === "challenge" ? { brainWhy: "You were ready for a stretch." } : {}) } : {};
  const delta = { masteryDelta: slot.tier === "challenge" ? 12 : (DELTA[slot.role ?? "practice"] ?? 10) };
  const marks = { ...tier, ...(check ? { isCheck: true } : {}) };

  switch (slot.template!.id) {
    case "choose-answer": {
      const q = check ? pack.questions[3] : slot.role === "warmup" ? pack.questions[0] : pack.questions[1 + (questionIndex.next++ % 2)]!;
      const list = choices([q.correct, ...q.wrong], cap, true);
      return { ...base, prompt: q.prompt, simplePrompt: q.simple, choices: list, ...reducedFor(list.length), hints: [q.hint], feedbackRight: "Yes. You found it.", ...delta, ...marks, activity: { template: tag } };
    }
    case "work-it-together": {
      const g = pack.guided;
      const list = choices([g.correct, ...g.wrong], cap, true);
      return { ...base, prompt: g.prompt, simplePrompt: g.simple, choices: list, ...reducedFor(list.length), hints: [...g.hints], anotherWay: g.anotherWay, ...delta, ...marks, activity: { template: tag } };
    }
    case "sort-into-groups": {
      const s = pack.sort[variant];
      return { ...base, prompt: s.prompt, simplePrompt: s.simple, hints: [s.hint], feedbackRight: "Every one is in its group.", ...delta, ...marks, activity: { template: tag, groups: s.groups, items: s.items } };
    }
    case "put-in-order": {
      const o = pack.order[variant];
      return { ...base, prompt: o.prompt, simplePrompt: o.simple, items: o.items.map((t) => ({ t })), answer: [...o.answer], hints: [o.hint], feedbackRight: "That is the right order.", ...delta, ...marks, activity: { template: tag } };
    }
    case "draw-to-show": {
      const d = pack.draw;
      return { ...base, prompt: d.prompt, simplePrompt: d.simple, hints: [d.hint], ...marks, activity: { template: tag, lookFor: d.lookFor, describeInstead: d.describeInstead } };
    }
    case "explain-your-thinking": {
      const e = pack.explain;
      return { ...base, prompt: e.prompt, simplePrompt: e.simple, hints: [e.hint], ...marks, activity: { template: tag, frames: e.frames, lookFor: e.lookFor } };
    }
    case "find-the-evidence": {
      const e = pack.evidence[variant];
      const ordered = [e.sentences[e.correct]!, ...e.sentences.filter((_, i) => i !== e.correct)];
      const list = choices(ordered, cap, true);
      return {
        ...base, prompt: e.prompt, simplePrompt: e.simple, visual: { type: "passage", sentences: [...e.sentences] },
        choices: list, ...reducedFor(list.length), hints: [e.hint], feedbackRight: "That sentence supports the claim.", ...delta, ...marks,
        activity: { template: tag, claim: e.claim },
      };
    }
    case "predict-first":
      return { ...base, prompt: pack.predict.prompt, choices: choices(pack.predict.choices, cap, false), hints: [], activity: { template: tag } };
    case "read-the-results": {
      const r = pack.results[variant];
      const list = choices([r.correct, ...r.wrong], cap, true);
      return {
        ...base, prompt: r.prompt, simplePrompt: r.simple, visual: { type: "bars", bars: r.bars },
        choices: list, ...reducedFor(list.length), hints: [r.hint], feedbackRight: "You read the results well.", ...delta, ...marks,
        activity: { template: tag },
      };
    }
    case "build-the-model": {
      const m = pack.model[variant];
      return { ...base, prompt: m.prompt, simplePrompt: m.simple, hints: [m.hint], feedbackRight: "Every part is matched.", ...delta, ...marks, activity: { template: tag, parts: m.parts } };
    }
    case "look-back":
      return { ...base, prompt: pack.reflect.prompt, choices: choices(pack.reflect.choices, cap, false), hints: [], activity: { template: tag } };
    default:
      throw new Error(`stub-activity-lesson: no canned content for template ${tag}`);
  }
}

export interface StubLessonOptions {
  /** Echoed as the lesson's own skillCode, as a prompted model does. */
  skillCode: string;
  gradeTarget: string;
  pack?: StubContentPack;
}

/**
 * STUB GENERATION: the raw lesson JSON for a plan (the shape a model
 * returns, before realization).
 */
export function stubLessonForPlan(plan: LessonActivityPlan, opts: StubLessonOptions): Record<string, unknown> {
  const pack = opts.pack ?? GENERAL_PACK;
  const questionIndex = { next: 0 };
  // A deep copy: a caller that breaks its lesson must never edit the pack.
  return structuredClone({
    title: "Practice time",
    objective: `Meet the grade ${opts.gradeTarget} objective for this skill.`,
    why: "This helps you every day.",
    already: [...pack.already],
    byEnd: "By the end you'll show what you know.",
    skillCode: opts.skillCode,
    steps: plan.slots.map((slot) => {
      if (slot.kind === "welcome") return { id: slot.id, stage: slot.stage, kind: "welcome", prompt: "", hints: [] };
      if (slot.kind === "teach") return { id: slot.id, stage: slot.stage, kind: "teach", prompt: pack.teach, hints: [] };
      const step = activityStep(slot, plan, pack, questionIndex);
      // The fuller ladder a learner's profile asks for: two hints and
      // another way on scored guided and practice steps.
      if (plan.profile.supportLadder === "full" && typeof step.masteryDelta === "number" && (slot.role === "guided" || slot.role === "practice")) {
        const hints = step.hints as string[];
        if (hints.length < 2) step.hints = [...hints, "Take one small step at a time."];
        step.anotherWay ??= "Say the task in your own words first, then try again.";
      }
      return step;
    }),
    nextUp: "Next we practice some more.",
    homeworkTie: null,
  });
}
