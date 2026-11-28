/**
 * Deterministic Story and Game step sets + templates (WS7 §4).
 *
 * Adds two additional lesson archetypes on top of the Learning Studio envelope:
 *   - Story lesson (`buildDeterministicStoryTemplate`): uses `"story"` episode
 *     beats woven into the six-stage arc, paired with scored comprehension
 *     checks so mastery evidence stays grounded.
 *   - Game lesson (`buildDeterministicGameTemplate`): uses `"game"` structured
 *     challenge rounds (match/target/path mechanics with deterministic keys,
 *     hints, and reducedChoices support) across the six-stage arc.
 *
 * Both templates pass the exact same schema, stage-order, reduced-choices,
 * unique-id, and learner-safe-copy gates as every other authored template
 * (`gateStoryOrGameLesson`).
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import {
  isScoredKind,
  LESSON_STAGES,
  lessonSchema,
  type DifficultyBand,
  type Lesson,
  type LessonTemplate,
  type StepKind,
} from "../types.js";

/** Step kinds that characterize the story lesson step set. */
export const STORY_STEP_SET_KINDS: readonly StepKind[] = [
  "welcome",
  "story",
  "guided",
  "mcq",
  "exit",
  "reflect",
];

/** Step kinds that characterize the game lesson step set. */
export const GAME_STEP_SET_KINDS: readonly StepKind[] = [
  "welcome",
  "teach",
  "game",
  "exit",
  "reflect",
];

/** Clinical / internal vocabulary that must never appear in learner-facing copy. */
const FORBIDDEN_LEARNER_COPY =
  /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning level|low.verbal|non.verbal|pre.symbolic|remedial|below grade)\b/i;

export interface DeterministicTemplateOptions {
  id?: string;
  tutorSlug?: TutorKey;
  skillCode?: string;
  graphSkillIds?: string[];
  difficultyBand?: DifficultyBand;
  gradeBand?: string;
  interestTheme?: string;
}

/**
 * Deterministic Story Lesson template:
 * An interactive narrative arc about fractions at a community soccer picnic,
 * opening with `welcome`, progressing through `"story"` beats and scored
 * comprehension checks (`guided`, `mcq`, `exit`), and closing with `reflect`.
 */
export function buildDeterministicStoryTemplate(
  opts: DeterministicTemplateOptions = {},
): LessonTemplate {
  const theme = opts.interestTheme?.trim() || "soccer";
  const lesson: Lesson = {
    title: `Story Adventure: Halftime Shares (${theme})`,
    objective: "Compare simple fractions with unlike denominators using story clues and visual bars.",
    why: "Stories help us picture how equal parts work when people share snacks and time.",
    already: ["Splitting a whole into equal pieces", "Reading halves, thirds, and fourths"],
    byEnd: "You will compare two fractions in a story and explain which share is larger.",
    skillCode: opts.skillCode ?? "MATH.4.NF.A.2",
    steps: [
      {
        id: "story-s1",
        stage: "ready",
        kind: "welcome",
        prompt: "",
        hints: [],
      },
      {
        id: "story-s2",
        stage: "learn",
        kind: "story",
        title: "Chapter 1: Halftime Oranges",
        prompt: "Read the opening scene and picture each equal share.",
        simplePrompt: "Read Chapter 1 and look at the orange shares.",
        storyBeat: {
          episodeTitle: "Chapter 1: Halftime Oranges",
          narrator: "Sage",
          paragraphs: [
            `At halftime of the ${theme} match, Maya and Leo each opened a fruit tray of the exact same size.`,
            "Maya cut her tray into 3 equal strips and gave 2 strips to her teammates (2/3).",
            "Leo cut his tray into 4 equal strips and gave 2 strips to his teammates (2/4).",
          ],
          choicePrompt: "Ready to see who shared more?",
        },
        visual: {
          type: "bars",
          bars: [
            { den: 3, fill: 2, label: "Maya: 2/3", color: "#6D28D9" },
            { den: 4, fill: 2, label: "Leo: 2/4", color: "#0F766E" },
          ],
        },
        readAloud:
          "Chapter 1: Halftime Oranges. Maya cut her tray into 3 equal strips and shared 2 thirds. Leo cut his tray into 4 equal strips and shared 2 fourths.",
        hints: [],
      },
      {
        id: "story-s3",
        stage: "guided",
        kind: "guided",
        prompt: "Both Maya and Leo shared 2 strips. Why is Maya's 2/3 share larger than Leo's 2/4 share?",
        simplePrompt: "Why is 2/3 bigger than 2/4?",
        visual: {
          type: "bars",
          bars: [
            { den: 3, fill: 2, label: "2/3", color: "#6D28D9" },
            { den: 4, fill: 2, label: "2/4", color: "#0F766E" },
          ],
        },
        choices: [
          { t: "Thirds are bigger pieces than fourths", e: "📏", correct: true },
          { t: "Four is a larger number than three", e: "🔢" },
          { t: "Both shares are always the same", e: "⚖️" },
        ],
        reduced: [0, 1],
        hints: [
          "Cutting the same tray into fewer pieces makes each piece bigger.",
          "Compare one third to one fourth on the bar picture.",
        ],
        anotherWay: "Think of sharing 1 pizza among 3 friends vs 4 friends — fewer slices means bigger slices.",
        feedbackRight: "Nice work! Thirds are bigger pieces than fourths, so 2/3 is greater than 2/4.",
        purpose: "practice",
      },
      {
        id: "story-s4",
        stage: "practice",
        kind: "story",
        title: "Chapter 2: Water Bottle Refill",
        prompt: "Follow Chapter 2 before making the next decision in the story.",
        simplePrompt: "Read Chapter 2 about the water jugs.",
        storyBeat: {
          episodeTitle: "Chapter 2: Water Bottle Refill",
          narrator: "Sage",
          paragraphs: [
            "After the second whistle, the coach set out two identical water jugs.",
            "The blue jug was 3/4 full, and the green jug was 2/3 full.",
          ],
          choicePrompt: "Let's check which jug holds more water.",
        },
        visual: {
          type: "bars",
          bars: [
            { den: 4, fill: 3, label: "Blue jug: 3/4", color: "#2563EB" },
            { den: 3, fill: 2, label: "Green jug: 2/3", color: "#0F766E" },
          ],
        },
        hints: [],
      },
      {
        id: "story-s5",
        stage: "practice",
        kind: "mcq",
        prompt: "Which water jug in Chapter 2 has more water?",
        simplePrompt: "Tap the jug with more water.",
        choices: [
          { t: "Blue jug (3/4)", e: "💧", correct: true },
          { t: "Green jug (2/3)", e: "🌿" },
          { t: "They are exactly equal", e: "⚖️" },
        ],
        reduced: [0, 1],
        hints: [
          "Rewrite both using twelfths: 3/4 = 9/12 and 2/3 = 8/12.",
          "Which is closer to a full jug: missing 1/4 or missing 1/3?",
        ],
        anotherWay: "3/4 is only 1/4 away from full, while 2/3 is 1/3 away from full.",
        feedbackRight: "Yes! 3/4 is 9/12, which is greater than 2/3 (8/12).",
        purpose: "practice",
      },
      {
        id: "story-s6",
        stage: "show",
        kind: "exit",
        isCheck: true,
        purpose: "independent_check",
        prompt: "Final story check: which fraction of the field is larger, 5/6 or 3/4?",
        simplePrompt: "Which is larger: 5/6 or 3/4?",
        choices: [
          { t: "5/6", e: "⭐", correct: true },
          { t: "3/4", e: "🔷" },
          { t: "They are equal", e: "⚖️" },
        ],
        reduced: [0, 1],
        hints: ["Compare how far each fraction is from 1 whole: 1/6 vs 1/4."],
        feedbackRight: "Spot on! 5/6 is only 1/6 away from 1 whole, so 5/6 > 3/4.",
      },
      {
        id: "story-s7",
        stage: "reflect",
        kind: "reflect",
        prompt: "How did picturing the story help you compare fractions?",
        choices: [
          { t: "The bars made the piece sizes clear", e: "👀" },
          { t: "I want one more story round next time", e: "📖" },
        ],
        hints: [],
        purpose: "reflection",
      },
    ],
    nextUp: "Comparing fractions on a number line",
    homeworkTie: null,
  };

  return {
    id: opts.id ?? "ws7.story.halftime-shares.v1",
    tutorSlug: opts.tutorSlug ?? "sage",
    version: 1,
    skillCode: opts.skillCode ?? "MATH.4.NF.A.2",
    graphSkillIds: opts.graphSkillIds ?? ["ccss-math.4.NF.A.2"],
    difficultyBand: opts.difficultyBand ?? "on_grade",
    gradeBand: opts.gradeBand ?? "4",
    lesson,
  };
}

/**
 * Deterministic Game Lesson template:
 * A structured multi-round challenge ("Fraction Relay") built from `"game"`
 * steps with explicit rules, keyed choices, hints, and `reduced` subsets,
 * gated identically to every other lesson template.
 */
export function buildDeterministicGameTemplate(
  opts: DeterministicTemplateOptions = {},
): LessonTemplate {
  const theme = opts.interestTheme?.trim() || "soccer";
  const lesson: Lesson = {
    title: `Game Challenge: Fraction Relay (${theme})`,
    objective: "Identify equivalent fractions and pick the larger fraction across timed-free game rounds.",
    why: "Short game rounds build quick, confident fraction sense without any countdown pressure.",
    already: ["Recognizing halves, thirds, fourths, and sixths"],
    byEnd: "You will clear three Fraction Relay rounds by matching and comparing fractions.",
    skillCode: opts.skillCode ?? "MATH.4.NF.A.1",
    steps: [
      {
        id: "game-s1",
        stage: "ready",
        kind: "welcome",
        prompt: "",
        hints: [],
      },
      {
        id: "game-s2",
        stage: "learn",
        kind: "teach",
        title: "How Fraction Relay Works",
        prompt: "Each round gives you a target fraction. Pick the tile that wins the relay pass.",
        chunks: [
          "Equivalent fractions show the exact same amount using different piece sizes.",
          "Multiply top and bottom by the same number to build an equivalent fraction: 1/2 = 2/4 = 3/6.",
        ],
        visual: {
          type: "bars",
          bars: [
            { den: 2, fill: 1, label: "1/2", color: "#6D28D9" },
            { den: 4, fill: 2, label: "2/4", color: "#0F766E" },
          ],
        },
        hints: [],
      },
      {
        id: "game-s3",
        stage: "guided",
        kind: "game",
        title: "Round 1: Match the Relay Pass",
        prompt: "Round 1: Pick the tile that is equivalent to 1/2.",
        simplePrompt: "Round 1: Which tile equals 1/2?",
        gameRound: {
          mechanic: "match_pair",
          roundNumber: 1,
          totalRounds: 3,
          goalLabel: `Pass the ${theme} ball to an equivalent fraction`,
          scoreTarget: 1,
          rules: [
            "No timer — take all the time you need.",
            "Choose the fraction equal to 1/2.",
          ],
        },
        choices: [
          { t: "3/6", e: "🎯", correct: true },
          { t: "2/6", e: "🔹" },
          { t: "3/4", e: "🔸" },
        ],
        reduced: [0, 1],
        hints: [
          "Half of 6 is 3.",
          "Multiply top and bottom of 1/2 by 3.",
        ],
        anotherWay: "If a bar has 6 equal parts, shading 3 parts fills exactly half.",
        feedbackRight: "Round 1 cleared! 3/6 equals 1/2.",
        purpose: "practice",
      },
      {
        id: "game-s4",
        stage: "practice",
        kind: "game",
        title: "Round 2: Pick the Longer Kick",
        prompt: "Round 2: Which fraction tile moves the ball farther down the field?",
        simplePrompt: "Round 2: Tap the larger fraction.",
        gameRound: {
          mechanic: "path_choice",
          roundNumber: 2,
          totalRounds: 3,
          goalLabel: "Choose the greater fraction to advance",
          scoreTarget: 2,
          rules: [
            "Compare the two tiles to 1/2 as a benchmark.",
            "Tap the larger fraction to advance.",
          ],
        },
        choices: [
          { t: "5/8", e: "⚽", correct: true },
          { t: "3/8", e: "👟" },
          { t: "1/4", e: "🚩" },
        ],
        reduced: [0, 1],
        hints: [
          "Compare each choice to 4/8 (which equals 1/2).",
          "5/8 is more than half, while 3/8 and 1/4 are less than half.",
        ],
        anotherWay: "When denominators match (5/8 vs 3/8), the larger top number wins.",
        feedbackRight: "Round 2 cleared! 5/8 is greater than 1/2.",
        purpose: "practice",
      },
      {
        id: "game-s5",
        stage: "show",
        kind: "game",
        isCheck: true,
        purpose: "independent_check",
        title: "Round 3: Championship Equivalence",
        prompt: "Final Round: Pick the fraction that is equivalent to 2/3.",
        simplePrompt: "Final Round: Which tile equals 2/3?",
        gameRound: {
          mechanic: "target_builder",
          roundNumber: 3,
          totalRounds: 3,
          goalLabel: "Match 2/3 to win the Fraction Relay",
          scoreTarget: 3,
          rules: [
            "Use the same multiplier on the numerator and denominator.",
            "Pick the equivalent fraction to finish the relay.",
          ],
        },
        choices: [
          { t: "4/6", e: "🏆", correct: true },
          { t: "3/6", e: "🔹" },
          { t: "4/9", e: "🔸" },
        ],
        reduced: [0, 1],
        hints: ["Double both numbers in 2/3: 2 × 2 = 4 and 3 × 2 = 6."],
        feedbackRight: "Relay complete! 2/3 and 4/6 represent the same value.",
      },
      {
        id: "game-s6",
        stage: "reflect",
        kind: "reflect",
        prompt: "Which strategy helped you most during Fraction Relay?",
        choices: [
          { t: "Using 1/2 as a benchmark", e: "🧭" },
          { t: "Multiplying top and bottom by the same number", e: "✖️" },
        ],
        hints: [],
        purpose: "reflection",
      },
    ],
    nextUp: "Adding fractions with like denominators",
    homeworkTie: null,
  };

  return {
    id: opts.id ?? "ws7.game.fraction-relay.v1",
    tutorSlug: opts.tutorSlug ?? "nova",
    version: 1,
    skillCode: opts.skillCode ?? "MATH.4.NF.A.1",
    graphSkillIds: opts.graphSkillIds ?? ["ccss-math.4.NF.A.1"],
    difficultyBand: opts.difficultyBand ?? "on_grade",
    gradeBand: opts.gradeBand ?? "4",
    lesson,
  };
}

export interface StoryOrGameGateResult {
  passed: boolean;
  errors: string[];
}

/**
 * Gate a story or game lesson with the exact same invariants enforced on all
 * authored templates: `lessonSchema`, six-stage monotonic roadmap, unique step
 * ids, at least one scored step, valid `reduced` choice subsets, and
 * learner-safe copy.
 */
export function gateStoryOrGameLesson(lesson: Lesson): StoryOrGameGateResult {
  const errors: string[] = [];
  const parsed = lessonSchema.safeParse(lesson);
  if (!parsed.success) {
    errors.push(...parsed.error.issues.map((i) => `schema:${i.path.join(".")}:${i.message}`));
  }

  const stages = lesson.steps.map((s) => s.stage);
  const stageSet = new Set(stages);
  for (const stage of LESSON_STAGES) {
    if (!stageSet.has(stage)) errors.push(`missing_stage:${stage}`);
  }
  const order = stages.map((s) => LESSON_STAGES.indexOf(s));
  for (let i = 1; i < order.length; i++) {
    if (order[i]! < order[i - 1]!) errors.push(`stage_regression_at:${i}`);
  }

  const ids = lesson.steps.map((s) => s.id);
  if (new Set(ids).size !== ids.length) errors.push("duplicate_step_ids");

  if (!lesson.steps.some((s) => isScoredKind(s.kind))) {
    errors.push("no_scored_step");
  }

  for (const step of lesson.steps) {
    if (step.reduced && step.choices) {
      const correctIdx = step.choices.flatMap((c, i) => (c.correct ? [i] : []));
      if (correctIdx.length > 0 && !step.reduced.some((i) => correctIdx.includes(i))) {
        errors.push(`reduced_drops_correct:${step.id}`);
      }
      for (const idx of step.reduced) {
        if (idx >= step.choices.length) errors.push(`reduced_out_of_range:${step.id}`);
      }
    }
  }

  const learnerStrings: string[] = [
    lesson.title,
    lesson.objective,
    lesson.why,
    lesson.byEnd,
    lesson.nextUp,
    ...(lesson.homeworkTie ? [lesson.homeworkTie] : []),
    ...lesson.already,
    ...lesson.steps.flatMap((s) => [
      s.prompt,
      s.simplePrompt ?? "",
      s.title ?? "",
      s.brainWhy ?? "",
      s.readAloud ?? "",
      s.feedbackRight ?? "",
      s.anotherWay ?? "",
      ...s.hints,
      ...(s.chunks ?? []),
      ...(s.vocab ?? []),
      ...(s.choices ?? []).map((c) => c.t),
      ...(s.items ?? []).map((i) => i.t),
      ...(s.storyBeat?.paragraphs ?? []),
      s.storyBeat?.episodeTitle ?? "",
      ...(s.gameRound?.rules ?? []),
      s.gameRound?.goalLabel ?? "",
    ]),
  ];
  for (const text of learnerStrings) {
    if (FORBIDDEN_LEARNER_COPY.test(text)) {
      errors.push(`forbidden_learner_copy:${text.slice(0, 60)}`);
    }
  }

  return { passed: errors.length === 0, errors };
}
