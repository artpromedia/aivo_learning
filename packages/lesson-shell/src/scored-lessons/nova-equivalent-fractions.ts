/**
 * Nova: "Equal fractions: same amount, same point" (CCSS 3.NF.A.3a,
 * `ccss-math.3.NF.A.3a`).
 *
 * The skill: two fractions are equal when they cover the same amount of the
 * same-size whole, or land on the same point of a number line. The graph's
 * two evidence statements:
 *   0. "Shows with two number lines or two same-size models that a pair of
 *      fractions sits at the same point or covers the same amount"
 *   1. "Sorts fraction pairs into equivalent and not equivalent, using size
 *      reasoning rather than a rule"
 *
 * Shape of the lesson.
 *   model     1/2 and 2/4 on two same-size bars, then as one point on a line
 *   guided    the number-line tool, with Nova: find 1/3 on a line cut in sixths
 *     reteach (if missed): the same pair as two same-size paper strips with
 *             every part folded in two, then a fresh pair on strips
 *   practice  two wholes of different sizes: is a half of each the same amount?
 *   practice  a pair that is NOT equal, judged by size and not by a rule
 *   check     alone, on a fresh line: find 3/4 on a line cut in eighths
 *   transfer  a ribbon marked in sixths: where is 2/3 of it?
 *
 * The number-line items. The line is cut into more parts than the fraction
 * names, so the learner cannot count the fraction's own parts: the tick has
 * to be found by size. Every item is chosen so that its key differs from
 * the two answers a learner reaches by a known error:
 *   - taking as many hops as the top number says (hops are the smaller part);
 *   - taking as many hops as the bottom number says.
 * A learner who makes either error is never marked right by accident, and
 * each error gets its own reply.
 *
 * Pairs. Within denominators 2, 3, 4, 6 and 8 there are ten equal pairs. The
 * lesson spends one on the model (1/2, 2/4), one on the guided item (1/3,
 * 2/6), one on the reteach (1/4, 2/8), one on the check (3/4, 6/8) and one
 * on the transfer (2/3, 4/6). The reserve recheck (1/2 on eighths) and the
 * delayed form (1/2 on sixths) use pairs the lesson never states.
 *
 * Authored content. Not reviewed by a mathematics specialist or by learners.
 */
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import { SERIES_A, SERIES_B } from "../templates/nova.js";
import type { Step } from "../types.js";
import type { ScoredForm, ScoredLessonDefinition } from "./forms.js";

const TARGET = "ccss-math.3.NF.A.3a";
const KEY = "nova.equivalent-fractions";
const VERSION = 1;

const TOP = "took_the_top_number_of_hops";
const BOTTOM = "took_the_bottom_number_of_hops";

const WORDS: Record<number, string> = { 2: "halves", 3: "thirds", 4: "fourths", 6: "sixths", 8: "eighths" };
const ONE: Record<number, string> = { 2: "half", 3: "third", 4: "fourth", 6: "sixth", 8: "eighth" };

interface LineItem {
  id: string;
  sceneId: string;
  /** Parts the line is cut into. */
  lineParts: number;
  /** The fraction to place. */
  numerator: number;
  denominator: number;
  title: string;
  prompt: string;
  simplePrompt: string;
  greet: string;
  nudge: string;
  another: string;
  win: string;
  stage: Step["stage"];
  purpose: NonNullable<Step["purpose"]>;
  masteryDelta: number;
  isCheck?: boolean;
  noHintPenalty?: boolean;
  brainWhy?: string;
}

/** The tick that is the same point as numerator/denominator on a line cut into `lineParts`. */
function keyTick(item: Pick<LineItem, "lineParts" | "numerator" | "denominator">): number {
  return (item.numerator * item.lineParts) / item.denominator;
}

/** A number-line step: tap the tick at the same point as a fraction named in fewer, larger parts. */
function lineItem(item: LineItem): Step {
  const small = WORDS[item.lineParts]!;
  const oneSmall = ONE[item.lineParts]!;
  const big = WORDS[item.denominator]!;
  const scene: SceneSpec = {
    sceneId: item.sceneId,
    tutor: "nova",
    band: "k5",
    theme: "nova-world",
    skill: "Fractions",
    title: item.title,
    primitive: "manipulate",
    bandActivity: { kind: "fracline", denominator: item.lineParts, numerator: item.numerator, displayDenominator: item.denominator },
    prompt: item.prompt,
    greet: item.greet,
    nudge: item.nudge,
    oops: "That tick is not the same point yet. Start again from 0.",
    another: item.another,
    win: item.win,
    answer: { kind: "count", target: keyTick(item) },
    scaffolds: [],
  };
  return {
    id: item.id,
    stage: item.stage,
    kind: "manipulate",
    prompt: item.prompt,
    simplePrompt: item.simplePrompt,
    scene,
    hints: [],
    masteryDelta: item.masteryDelta,
    ...(item.isCheck ? { isCheck: true } : {}),
    ...(item.noHintPenalty ? { noHintPenalty: true } : {}),
    ...(item.brainWhy ? { brainWhy: item.brainWhy } : {}),
    purpose: item.purpose,
    objectiveRole: "target",
    constructId: TARGET,
    responseMisconceptions: [
      {
        value: item.numerator,
        id: TOP,
        feedback: `You took as many hops as the top number. On this line one hop is one ${oneSmall}, and ${small} are smaller than ${big}. Think how many ${small} fit inside one ${ONE[item.denominator]}.`,
      },
      {
        value: item.denominator,
        id: BOTTOM,
        feedback: `You took as many hops as the bottom number. The bottom number tells how many equal parts make the whole. It does not tell how far to go.`,
      },
    ],
  };
}

function lineForm(item: LineItem, role: ScoredForm["role"], context: string, family = "nf3a.find-equal-point.line-cut-finer"): ScoredForm {
  const tick = keyTick(item);
  const count = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"][tick]!;
  return {
    formId: item.id,
    role,
    construct: TARGET,
    evidenceStatement: 0,
    family,
    parameters: {
      lineParts: item.lineParts,
      fraction: `${item.numerator}/${item.denominator}`,
      partsPerNamedPart: item.lineParts / item.denominator,
      unitFraction: item.numerator === 1,
      keyDiffersFromTopAndBottomNumber: tick !== item.numerator && tick !== item.denominator,
    },
    context,
    stimulusFingerprint: `line:${item.numerator}/${item.denominator}@${item.lineParts}`,
    scoring: {
      rule: "scene_count",
      description: `Correct when the learner selects tick ${tick} of ${item.lineParts} (counting hops from 0), the point of ${item.numerator}/${item.denominator}. Scored by the scene's count rule on the server.`,
      acceptableVariants: [],
    },
    disclosure: [[`${tick}/${item.lineParts}`], [`${count} ${WORDS[item.lineParts]}`], [`${tick} hops`], [`${count} hops`], [`tick ${tick}`]],
  };
}

const GUIDED: LineItem = {
  id: "ef-guided",
  sceneId: "ef-line-third-on-sixths",
  lineParts: 6,
  numerator: 1,
  denominator: 3,
  title: "Same point, smaller hops",
  prompt: "Together now. This line is cut into sixths. Tap the tick that is the same point as 1/3. Think: how many sixths fit inside one third?",
  simplePrompt: "Find the same point as 1/3 on the sixths line.",
  greet: "One third is one of 3 equal parts. The hops on this line are smaller.",
  nudge: "Cut each third into two equal pieces and you get sixths. So how many sixths make one third?",
  another: "Picture a bar cut into 3 parts with 1 shaded. Cut every part in two. Count the small shaded parts: that is how many hops to take.",
  win: "Yes. Two sixths ends at the same point as one third. Same point, same number.",
  stage: "guided",
  purpose: "practice",
  masteryDelta: 0,
  brainWhy: "We use the line together first. The next one is yours.",
};

const CHECK: LineItem = {
  id: "ef-check",
  sceneId: "ef-line-three-fourths-on-eighths",
  lineParts: 8,
  numerator: 3,
  denominator: 4,
  title: "Find the equal point",
  prompt: "On your own. This line is cut into eighths. Tap the tick that is the same point as 3/4, then check it.",
  simplePrompt: "Find the same point as 3/4 on the eighths line.",
  greet: "Eighths are smaller than fourths. Find where 3/4 ends.",
  nudge: "Think how many eighths fit inside one fourth. Then count that many for each fourth.",
  another: "Picture a bar cut into 4 parts with 3 shaded. Cut every part in two. Count the small shaded parts: that is how many hops to take.",
  win: "Yes. That tick is the same point as three fourths. You showed two fractions are the same number.",
  stage: "show",
  purpose: "independent_check",
  masteryDelta: 12,
  isCheck: true,
  noHintPenalty: true,
  brainWhy: "The first hint costs nothing here. Asking is part of showing what you can do.",
};

const TRANSFER: LineItem = {
  id: "ef-transfer",
  sceneId: "ef-ribbon-two-thirds-on-sixths",
  lineParts: 6,
  numerator: 2,
  denominator: 3,
  title: "Cut the ribbon",
  prompt: "A ribbon has marks that cut it into sixths. The pattern says to cut at 2/3 of the ribbon. Tap the mark where the cut goes.",
  simplePrompt: "The ribbon is marked in sixths. Where is 2/3?",
  greet: "The ribbon is one whole. Its marks are sixths.",
  nudge: "Think how many sixths fit inside one third. Then count that many for each third.",
  another: "Picture the ribbon folded into 3 equal parts, with 2 of them coloured. Fold every part in two. Count the small coloured parts.",
  win: "Yes. That mark is the same point as two thirds of the ribbon. The idea works on a ribbon too.",
  stage: "show",
  purpose: "transfer",
  masteryDelta: 8,
  brainWhy: "Same idea, new place: a ribbon instead of a number line.",
};

const RECHECK: LineItem = {
  id: "ef-recheck-half-on-eighths",
  sceneId: "ef-line-half-on-eighths",
  lineParts: 8,
  numerator: 1,
  denominator: 2,
  title: "Find the equal point",
  prompt: "A fresh line. This one is cut into eighths. Tap the tick that is the same point as 1/2, then check it.",
  simplePrompt: "Find the same point as 1/2 on the eighths line.",
  greet: "Eighths are much smaller than halves. Find where 1/2 ends.",
  nudge: "Think how many eighths fit inside one half.",
  another: "Picture a bar cut into 2 parts with 1 shaded. Cut every part into four. Count the small shaded parts: that is how many hops to take.",
  win: "Yes. That tick is the same point as one half. Same point, same number.",
  stage: "show",
  purpose: "independent_check",
  masteryDelta: 12,
  isCheck: true,
  noHintPenalty: true,
};

const DELAYED: LineItem = {
  id: "ef-delayed-half-on-sixths",
  sceneId: "ef-line-half-on-sixths",
  lineParts: 6,
  numerator: 1,
  denominator: 2,
  title: "Find the equal point",
  prompt: "This line is cut into sixths. Tap the tick that is the same point as 1/2, then check it.",
  simplePrompt: "Find the same point as 1/2 on the sixths line.",
  greet: "Sixths are smaller than halves. Find where 1/2 ends.",
  nudge: "Think how many sixths fit inside one half.",
  another: "Picture a bar cut into 2 parts with 1 shaded. Cut every part into three. Count the small shaded parts: that is how many hops to take.",
  win: "Yes. That tick is the same point as one half. You still know how to find an equal fraction.",
  stage: "show",
  purpose: "retention",
  masteryDelta: 12,
  isCheck: true,
  noHintPenalty: true,
};

// --- The reteach branch of the guided item (served only when it is missed) ---

const RETEACH_MODEL: Step = {
  id: "ef-guided~reteach-model",
  stage: "learn",
  kind: "teach",
  title: "Two strips, same size",
  prompt: "Let's look at it with two paper strips instead of a line.",
  chunks: [
    "Here are two strips of paper. They are exactly the same length. That matters: we can only compare parts of same-size wholes.",
    "The top strip is folded into 3 equal parts, and 1 part is coloured. That is 1/3 of the strip.",
    "The bottom strip starts the same way. Then every part is folded in two. Now it has 6 equal parts, and the coloured piece is 2 of them.",
    "The colour covers the same amount on both strips. So 1/3 and 2/6 are the same amount. They are equal.",
  ],
  visual: {
    type: "bars",
    bars: [
      { den: 3, fill: 1, label: "1/3", color: SERIES_A },
      { den: 6, fill: 2, label: "2/6", color: SERIES_B },
    ],
  },
  readAloud:
    "Here are two strips of paper, exactly the same length. The top strip is folded into three equal parts, and one part is coloured. The bottom strip starts the same way, then every part is folded in two. Now it has six equal parts and the coloured piece is two of them. The colour covers the same amount on both strips. So one third and two sixths are equal.",
  hints: [],
  brainWhy: "A strip you can fold is another way to see the same idea.",
  purpose: "teaching",
  objectiveRole: "target",
  constructId: TARGET,
};

const RETEACH_FOLLOWUP: Step = {
  id: "ef-fresh-strips~reteach-followup",
  stage: "guided",
  kind: "guided",
  prompt: "A new one, together. The top strip shows 1/4. The bottom strip is the same size, folded into eighths. How much of the bottom strip covers the same amount?",
  simplePrompt: "Which amount of eighths equals 1/4?",
  visual: {
    type: "bars",
    bars: [
      { den: 4, fill: 1, label: "1/4", color: SERIES_A },
      { den: 8, fill: 0, label: "eighths", color: SERIES_B },
    ],
  },
  choices: [
    { t: "1/8", misconception: { id: TOP, feedback: "You kept the top number. One eighth is a smaller piece than one fourth. Look how many small parts sit under the coloured part." } },
    { t: "4/8", misconception: { id: BOTTOM, feedback: "You used the bottom number. That many small parts covers much more of the strip. Look only at the parts under the coloured part." } },
    { t: "2/8", correct: true },
  ],
  hints: ["Each fourth is folded in two to make eighths.", "Count the small parts that sit under the coloured fourth."],
  anotherWay: "Fold one fourth in half and you get two small parts. Those small parts are eighths.",
  feedbackRight: "Yes. Two eighths covers the same amount as one fourth.",
  masteryDelta: 0,
  brainWhy: "A new one, together. The next one is yours.",
  purpose: "practice",
  objectiveRole: "target",
  constructId: TARGET,
};

const STEPS: Step[] = [
  { id: "ef-welcome", stage: "ready", kind: "welcome", prompt: "", hints: [] },
  {
    id: "ef-checkin",
    stage: "ready",
    kind: "checkin",
    prompt: "Before we start: have you seen two fractions that look different but mean the same amount? Any answer is fine.",
    simplePrompt: "Have you seen two fractions that mean the same amount?",
    choices: [{ t: "Yes, I have", e: "🙂" }, { t: "A little", e: "🤔" }, { t: "I'm new to this. Show me", e: "🌱" }],
    hints: [],
    brainWhy: "Nothing here is marked. It only tells me where to begin.",
    purpose: "entry_check",
    objectiveRole: "target",
    constructId: TARGET,
  },
  {
    id: "ef-model",
    stage: "learn",
    kind: "teach",
    title: "Same amount, same point",
    prompt: "Watch how two different fractions can be the same number.",
    vocab: ["equal fractions: fractions that name the same amount", "whole: the one thing we cut into parts"],
    chunks: [
      "Here are two bars. They are the same size. That matters: we can only compare parts of same-size wholes.",
      "The top bar is cut into 2 equal parts, and 1 part is shaded. That is 1/2.",
      "The bottom bar is cut into 4 equal parts, and 2 parts are shaded. That is 2/4. Look: the shading covers the same amount on both bars.",
      "Now the number line. One hop of a half and two hops of a fourth stop at the very same point. Same amount, same point: 1/2 and 2/4 are equal.",
    ],
    visual: {
      type: "bars",
      bars: [
        { den: 2, fill: 1, label: "1/2", color: SERIES_A },
        { den: 4, fill: 2, label: "2/4", color: SERIES_B },
      ],
      numberline: { fromLabel: "0", toLabel: "1", points: [{ at: 1 / 2, label: "1/2 and 2/4" }] },
    },
    readAloud:
      "Here are two bars, the same size. The top bar is cut into two equal parts and one part is shaded. That is one half. The bottom bar is cut into four equal parts and two parts are shaded. That is two fourths. The shading covers the same amount on both bars. On the number line, one hop of a half and two hops of a fourth stop at the very same point. So one half and two fourths are equal.",
    hints: [],
    brainWhy: "First you watch one. Then we use the number line together.",
    purpose: "teaching",
    objectiveRole: "target",
    constructId: TARGET,
  },
  { ...lineItem(GUIDED), misconceptionReteach: { misconceptionId: TOP, steps: [RETEACH_MODEL, RETEACH_FOLLOWUP] } },
  {
    id: "ef-wholes",
    stage: "practice",
    kind: "mcq",
    prompt: "A long paper strip and a short paper strip each have 1/2 coloured. Is the coloured part the same amount of paper on both?",
    simplePrompt: "Long strip, short strip, half of each coloured. Same amount?",
    visual: { type: "scene", emoji: "📏", caption: "A long strip and a short strip. Half of each strip is coloured." },
    choices: [
      { t: "Yes. One half is always the same amount.", misconception: { id: "ignored_the_size_of_the_whole", feedback: "Half of a long strip is longer than half of a short strip. Look at how big each whole strip is." } },
      { t: "No. The strips are different sizes, so the halves are different amounts.", correct: true },
      { t: "Yes. Each strip has one part coloured.", misconception: { id: "ignored_the_size_of_the_whole", feedback: "Both have one part coloured, but the parts are not the same size. Look at how big each whole strip is." } },
    ],
    // A reduced_choices access plan keeps the key and the misconception the
    // item targets (the scaffold-rungs gate requires a subset on every step
    // with more than two choices).
    reduced: [0, 1],
    hints: ["Picture half of a long strip next to half of a short strip.", "We can only compare fractions of wholes that are the same size."],
    anotherWay: "Half of a big pizza is more pizza than half of a small pizza. The fraction is the same, the whole is not.",
    feedbackRight: "Yes. Fractions are equal only when the wholes are the same size.",
    masteryDelta: 8,
    purpose: "practice",
    objectiveRole: "target",
    constructId: TARGET,
    brainWhy: "Equal fractions need same-size wholes. This checks that idea.",
  },
  {
    id: "ef-size",
    stage: "practice",
    kind: "mcq",
    prompt: "Lena says 1/3 and 1/6 are the same point on a number line, because both have a 1 on top. Is Lena right?",
    simplePrompt: "Are 1/3 and 1/6 the same point?",
    choices: [
      { t: "No. Sixths are smaller than thirds, so 1/6 stops before 1/3.", correct: true },
      { t: "Yes. The top numbers match.", misconception: { id: "matched_the_top_numbers", feedback: "The top number counts parts. It does not tell how big each part is. Compare the size of a sixth with the size of a third." } },
      { t: "Yes. 6 is double 3, so they match.", misconception: { id: "used_a_rule_without_size", feedback: "Doubling only the bottom number makes each part smaller. Picture both fractions on one line and see where each one stops." } },
    ],
    // The key and Lena's error, the misconception the item is about.
    reduced: [0, 1],
    hints: ["Picture one line cut into thirds and the same line cut into sixths.", "Which is the longer hop: one third or one sixth?"],
    anotherWay: "Cut a bar into 3 parts and shade 1. Cut the same bar into 6 parts and shade 1. The second shaded part is half as big.",
    feedbackRight: "Yes. One sixth is a smaller hop than one third, so they are not the same point.",
    masteryDelta: 8,
    purpose: "practice",
    objectiveRole: "target",
    constructId: TARGET,
    brainWhy: "Size decides whether two fractions are equal, not a quick rule.",
  },
  lineItem(CHECK),
  lineItem(TRANSFER),
  {
    id: "ef-reflect",
    stage: "reflect",
    kind: "reflect",
    prompt: "What helped you see that two fractions can be equal?",
    choices: [{ t: "The two bars", e: "📊" }, { t: "The number line", e: "📏" }, { t: "Cutting parts in two", e: "✂️" }],
    hints: [],
    purpose: "reflection",
    objectiveRole: "target",
  },
];

export const NOVA_EQUIVALENT_FRACTIONS: ScoredLessonDefinition = {
  schema: "scored-lesson/v1",
  key: KEY,
  version: VERSION,
  tutorSlug: "nova",
  subjectKey: "math",
  subjectName: "mathematics",
  targetSkillId: TARGET,
  standardCode: "3.NF.A.3a",
  gradeBand: "3",
  locale: "en",
  goal: {
    learner: "I can show that two fractions are equal when they cover the same amount or land on the same spot.",
    evidenceStatements: [
      "Shows with two number lines or two same-size models that a pair of fractions sits at the same point or covers the same amount",
      "Sorts fraction pairs into equivalent and not equivalent, using size reasoning rather than a rule",
    ],
  },
  representations: {
    model: "two same-size bars and one point on a number line",
    reteach: "two same-size paper strips with every part folded in two",
  },
  template: {
    id: `${KEY}.v${VERSION}`,
    tutorSlug: "nova",
    version: VERSION,
    skillCode: "3.NF.A.3a",
    graphSkillIds: [TARGET],
    difficultyBand: "on_grade",
    gradeBand: "3",
    scoredLesson: { key: KEY, version: VERSION },
    lesson: {
      title: "Equal fractions: same amount, same point",
      objective: "Show that two fractions are equal when they cover the same amount or land on the same point.",
      why: "Half a glass and two quarter glasses fill the same space. Knowing that lets you measure, share and compare.",
      already: [],
      byEnd: "You'll find the point on a number line where a second fraction equals the first.",
      skillCode: "3.NF.A.3a: equal fractions are the same size or the same point",
      steps: STEPS,
      nextUp: "Making your own equal fractions",
      homeworkTie: null,
    },
  },
  forms: [
    lineForm(GUIDED, "guided", "a number line, with the tutor"),
    {
      formId: "ef-fresh-strips~reteach-followup",
      role: "guided_reteach",
      construct: TARGET,
      evidenceStatement: 0,
      family: "nf3a.equal-amount.two-strips",
      parameters: { fraction: "1/4", partsOfSecondStrip: 8, choices: 3 },
      context: "two same-size paper strips",
      stimulusFingerprint: "strips:1/4@8",
      scoring: { rule: "choice_key", description: "Correct when the learner selects 2/8, the amount of the eighths strip that covers the same as 1/4.", acceptableVariants: [] },
      disclosure: [["2/8"], ["two eighths"]],
    },
    {
      formId: "ef-wholes",
      role: "practice",
      construct: TARGET,
      evidenceStatement: 0,
      family: "nf3a.same-size-wholes",
      parameters: { wholes: "different sizes", fraction: "1/2", choices: 3 },
      context: "two paper strips of different lengths",
      stimulusFingerprint: "wholes:long-short:1/2",
      scoring: { rule: "choice_key", description: "Correct when the learner selects the statement that the halves are different amounts because the strips are different sizes.", acceptableVariants: [] },
      disclosure: [["different sizes", "different amounts"]],
    },
    {
      formId: "ef-size",
      role: "practice",
      construct: TARGET,
      evidenceStatement: 1,
      family: "nf3a.judge-pair-by-size",
      parameters: { pair: "1/3 and 1/6", equal: false, choices: 3 },
      context: "a classmate's claim about two fractions",
      stimulusFingerprint: "judge:1/3~1/6",
      scoring: { rule: "choice_key", description: "Correct when the learner selects the statement that 1/6 stops before 1/3 because sixths are smaller.", acceptableVariants: [] },
      disclosure: [["sixths are smaller", "stops before"]],
    },
    lineForm(CHECK, "independent", "a number line, alone"),
    lineForm(TRANSFER, "transfer", "a ribbon marked in equal parts", "nf3a.find-equal-point.measured-object"),
    lineForm(RECHECK, "recheck", "a number line, alone"),
    lineForm(DELAYED, "delayed", "a number line, alone"),
  ],
  reserve: { recheck: [lineItem(RECHECK)], delayed: [lineItem(DELAYED)] },
  misconceptions: [
    {
      id: TOP,
      description: "Takes as many hops (or parts) as the numerator, treating the line's smaller parts as if they were the named parts: a denominator error.",
      nextAction: "Reteach with two same-size strips, every part folded in two, then a fresh pair on strips; return to a fresh number line.",
    },
    {
      id: BOTTOM,
      description: "Takes as many hops (or parts) as the denominator: reads the bottom number as a distance.",
      nextAction: "Reply that the bottom number counts the parts of the whole; if it recurs on the check, reteach and return on the reserve form. If it persists, teach the prerequisite: placing a fraction on a line by stepping off unit fractions (ccss-math.3.NF.A.2b).",
    },
    {
      id: "ignored_the_size_of_the_whole",
      description: "Judges two fractions equal without checking that the wholes are the same size: the unequal-whole error.",
      nextAction: "Alternative explanation with two pizzas of different sizes; the model is replayed with attention on the same-size bars.",
    },
    {
      id: "matched_the_top_numbers",
      description: "Calls two fractions equal because their numerators match.",
      nextAction: "Compare the size of one part of each fraction on one line.",
    },
    {
      id: "used_a_rule_without_size",
      description: "Applies a number rule (doubling one term) without reasoning about size.",
      nextAction: "Return to the picture: both fractions on one bar or one line.",
    },
  ],
  aids: {
    preserveIndependence: [
      { aid: "Spoken directions, including the fraction read aloud, repeated as often as the learner asks", effect: "Reading the words is not what is measured; the directions name the fraction to place and never the tick." },
      { aid: "Large text and high-contrast ticks", effect: "They change how the line looks, not where the point is." },
      { aid: "Counting hops aloud or with a finger, and the hop arcs the tool draws", effect: "The tool counts the hops the learner chose; it never marks the target." },
      { aid: "A break, with the place kept", effect: "The lesson has no timer; the learner returns to the same step." },
      { aid: "Answering by touch, keyboard, or the one-tick-at-a-time stepper on a phone or tablet", effect: "Each selects a tick on the same line." },
      { aid: "One penalty-free hint on the independent check", effect: "The first hint restates the strategy and names no tick." },
    ],
    changeEvidence: [
      { aid: "A second hint, or the alternative explanation", effect: "The answer is supported practice at half credit." },
      { aid: "Solve-together or show-me", effect: "The key is shown. The item is exposed; a later answer to it is guided at the shown tier, and the return check uses the reserve form." },
      { aid: "An adult or partner pointing to or choosing the tick", effect: "Recorded as partner-assisted through co-learning; never independent evidence." },
    ],
  },
  responseMethods: {
    supported: ["touch or click a tick", "keyboard selection of a tick", "stepper buttons (one tick at a time) in the native app", "touch, keyboard, switch scanning or AAC selection on the choice items"],
    notSupported: [
      { method: "saying or writing the equal fraction", reason: "No qualified speech or handwriting scorer is bound to these items; the number-line response is the scored one." },
      { method: "switch scanning or AAC selection on the number-line tool", reason: "The tool's tick targets have not been verified with a switch or an AAC device." },
      { method: "physical fraction strips judged by an adult", reason: "No adult-observation route exists for this lesson; such work can be recorded through co-learning as partner-assisted." },
    ],
  },
  replacesStudioPractice: "nova.studio-practice.fraction_ops.v1",
};
