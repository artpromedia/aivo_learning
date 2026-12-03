/**
 * Nova (Math workspace) — lessons built around the flagship band interfaces.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * `FractionLine`, `AngleTool`, `BalanceAlgebra`, `CoordinatePlane` and
 * `FunctionGrapher` are complete, tested, deterministic activities
 * (`apps/web/src/components/learner/stage/band/`), and the SceneSpecs that
 * drive them are vetted seeds (`@aivo/content-pack/scenes` → `band.ts`).
 * But `StepActivity` only ever mounts one when a lesson step carries
 * `kind: "manipulate"` with a `scene.bandActivity` — and no lesson template
 * composed one. Five finished interfaces were unreachable by construction:
 * shipped, maintained, and impossible for a learner to open.
 *
 * These five lessons compose them. One lesson per interface Nova owns
 * (EvidenceHighlighter is reading, so it belongs to Sage, not here).
 *
 * HOW THEY ARE BUILT
 * ------------------
 *  - the band activity is the PRACTICE step: the learner has met the idea in
 *    the teach step and done one with Nova before touching the tool;
 *  - each `scene` is a vetted seed, not a fresh authoring: the seeds are
 *    schema-validated at module load and their `answer` rules are exactly
 *    what the components submit against, so the authored correct response
 *    is reachable (asserted in `tests/nova-band.test.ts`);
 *  - the band step carries no `hints` — the scene's own support ladder
 *    (nudge → another → encouragement, `useSupportLadder`) is the scaffold
 *    inside the tool, and a second hint stack beside it would just be two
 *    voices talking over each other;
 *  - the six stages, the welcome/reflect frame, the check step and the exit
 *    ticket follow `nova.comparing-fractions.v1` exactly.
 *
 * DIFFICULTY BAND
 * ---------------
 * `SceneBand` ("k5" | "6-8" | "9-12") is a GRADE band; `DifficultyBand` is
 * relative to the learner's own grade. They are different axes, and the
 * template contract only carries the second one. The Nova pack's on-grade
 * anchor is Grade 3 (`nova.comparing-fractions.v1`), which sits in k5, so
 * the honest mapping from a scene's grade band to the template's difficulty
 * band is `BAND_TO_DIFFICULTY` below. Its one real limitation: 6-8 and 9-12
 * both land on "above_grade" because the enum has no fifth rung — the
 * registration order in `templates/index.ts` is what then separates them
 * (nearest grade first).
 */
import { getSeedScene } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { DifficultyBand, LessonTemplate, Step } from "../types.js";

/**
 * Scene grade band → template difficulty band, relative to this pack's
 * Grade-3 on-grade anchor. Exported so the test asserts the mapping rather
 * than trusting five hand-typed literals.
 */
export const BAND_TO_DIFFICULTY: Record<SceneSpec["band"], DifficultyBand> = {
  k5: "on_grade",
  "6-8": "above_grade",
  "9-12": "above_grade",
};

/**
 * A vetted seed, or a loud failure at import time. A missing scene would
 * otherwise reach a learner as a `manipulate` step with no activity in it —
 * a blank workbench, scored as wrong.
 */
function bandScene(sceneId: string): SceneSpec {
  const scene = getSeedScene(sceneId);
  if (!scene) throw new Error(`nova-band: seed scene "${sceneId}" is missing from the content pack`);
  if (!scene.bandActivity) throw new Error(`nova-band: seed scene "${sceneId}" carries no bandActivity`);
  return scene;
}

const welcome = (id: string): Step => ({ id, stage: "ready", kind: "welcome", prompt: "", hints: [] });

interface BandLessonInput {
  id: string;
  skillCode: string;
  /** BX01: skill-graph ids this lesson gives evidence for (first = primary). */
  graphSkillIds: string[];
  /** Grade span of the lesson's content (B23/C2 guard; `parseGradeSpan` syntax). */
  gradeBand: string;
  /** Optional secondary course assignment and prerequisite metadata. */
  courseScope?: LessonTemplate["courseScope"];
  scene: SceneSpec;
  title: string;
  objective: string;
  why: string;
  already: string[];
  byEnd: string;
  nextUp: string;
  /** Everything after the welcome step, in stage order. */
  steps: Step[];
}

function bandLesson(input: BandLessonInput): LessonTemplate {
  return {
    id: input.id,
    tutorSlug: "nova",
    version: 1,
    skillCode: input.skillCode,
    graphSkillIds: input.graphSkillIds,
    difficultyBand: BAND_TO_DIFFICULTY[input.scene.band],
    gradeBand: input.gradeBand,
    ...(input.courseScope ? { courseScope: input.courseScope } : {}),
    lesson: {
      title: input.title,
      objective: input.objective,
      why: input.why,
      already: input.already,
      byEnd: input.byEnd,
      skillCode: input.skillCode,
      steps: [welcome(`${input.id}-0`), ...input.steps],
      nextUp: input.nextUp,
      homeworkTie: null,
    },
  };
}

// ---------------------------------------------------------------------------
// 1 · FractionLine — "Fractions on a number line" (k5 · Grade 3)
// This is the `nextUp` the comparing-fractions lesson already promises.
// ---------------------------------------------------------------------------

const FRACLINE = bandScene("band-fracline");

const FRACTIONS_ON_A_LINE = bandLesson({
  id: "nova.fractions-number-line.v1",
  gradeBand: "3",
  skillCode: "3.NF.A.2 — Fractions on a number line",
  graphSkillIds: ["ccss-math.3.NF.A.1"],
  scene: FRACLINE,
  title: "Fractions on a number line",
  objective: "Place a fraction on a number line by counting equal hops from 0.",
  why: "Rulers, measuring tapes and thermometers all hold fractions on a line.",
  already: ["Naming fractions like 1/2 and 3/4", "Cutting a whole into equal parts"],
  byEnd: "You'll find a fraction on a number line and say how many hops it took.",
  nextUp: "Equivalent fractions on the number line",
  steps: [
    {
      id: "nl1", stage: "ready", kind: "checkin",
      prompt: "Before we start: have you used a number line before?",
      simplePrompt: "Have you used a number line?",
      choices: [{ t: "Lots", e: "😄" }, { t: "A little", e: "🙂" }, { t: "Not yet", e: "🤔" }],
      hints: [],
      brainWhy: "Nothing here is marked. It's a place to say where you're starting from.",
    },
    {
      id: "nl2", stage: "ready", kind: "mcq",
      prompt: "Warm-up: this bar is cut into 4 equal pieces. What is ONE piece called?",
      simplePrompt: "One piece of 4. What is it called?",
      visual: { type: "bars", bars: [{ den: 4, fill: 1, label: "one piece" }] },
      choices: [{ t: "1/4", correct: true }, { t: "4/1" }, { t: "1/2" }],
      reduced: [0, 1],
      hints: ["The bottom number counts the equal pieces in the whole."],
      anotherWay: "Four equal pieces, and you have one of them: one out of four, written 1/4.",
      feedbackRight: "Yes — one of four equal pieces is 1/4.",
      brainWhy: "We start on a bar, because that's where fractions usually start. Then we stretch it into a line.",
    },
    {
      id: "nl3", stage: "learn", kind: "teach",
      title: "A bar, stretched out",
      prompt: "Here's the idea for today.",
      vocab: ["hop — one equal step along the line", "tick — a mark where a hop lands"],
      chunks: [
        "A fraction bar and a number line hold the same idea. The bar shows how much is filled. The line shows how far you have travelled from 0.",
        "Cut the space between 0 and 1 into 4 equal parts, and each part is one hop of 1/4.",
        "So 3/4 is three hops of 1/4, starting at 0. Count the hops you take, not the marks you pass.",
      ],
      // One quantity shown two ways — the bar and the same number on the line.
      // No series colors here: nothing is being compared, so the tutor color
      // is right. at = fill/den exactly: 3/4 = 0.75.
      visual: {
        type: "bars",
        bars: [{ den: 4, fill: 3, label: "3/4" }],
        numberline: { fromLabel: "0", toLabel: "1", points: [{ at: 3 / 4, label: "3/4" }] },
      },
      readAloud:
        "A fraction bar and a number line hold the same idea. Cut the space between zero and one into four equal parts, and each part is one hop of one fourth. So three fourths is three hops from zero.",
      hints: [],
      brainWhy: "The picture comes first, then the line, then the tool. One idea at a time.",
    },
    {
      id: "nl4", stage: "guided", kind: "guided",
      prompt: "Let's read one together. The line is cut into fourths. I start at 0 and hop twice. Where do I land?",
      simplePrompt: "Two hops of 1/4. Where do you land?",
      visual: {
        type: "bars",
        bars: [{ den: 4, fill: 2, label: "2/4" }],
        numberline: { fromLabel: "0", toLabel: "1", points: [{ at: 2 / 4, label: "2/4" }] },
      },
      choices: [{ t: "1/4" }, { t: "2/4", correct: true }, { t: "4/2" }],
      reduced: [0, 1],
      hints: ["Each hop is 1/4. Count the hops, starting from 0.", "Two hops of one fourth — how many fourths is that?"],
      anotherWay: "Two hops of 1/4 is the same as shading two pieces of the bar: 2/4.",
      feedbackRight: "That's it — two hops of 1/4 land you on 2/4.",
      masteryDelta: 10,
      brainWhy: "One together, then one on your own. That's the plan every time.",
    },
    {
      id: "nl5", stage: "practice", kind: "manipulate",
      prompt: "Your turn on the real line. Find 3/4 — count your hops from 0, then check it.",
      simplePrompt: "Find 3/4 on the line.",
      scene: FRACLINE,
      hints: [],
      feedbackRight: "Three hops of one fourth. You counted the hops, not the marks — that's the trick.",
      masteryDelta: 12,
      brainWhy: "You've seen it and read it. Now you move it yourself.",
    },
    {
      id: "nl5b", stage: "practice", kind: "order",
      prompt: "Put them on the line: tap the fractions in order from 0 to 1.",
      simplePrompt: "Tap from 0 to 1: 3/4, 1/4, 4/4, 2/4.",
      items: [{ t: "3/4" }, { t: "1/4" }, { t: "4/4" }, { t: "2/4" }],
      answer: [1,  3,  0,  2],
      hints: ["Count the hops: one fourth is one hop from 0.", "1/4, then 2/4, then 3/4, then 4/4 at the end."],
      feedbackRight: "One hop at a time, all the way to 4/4 = 1.",
      masteryDelta: 10,
    },
    {
      id: "nl6", stage: "show", kind: "mcq",
      prompt: "Show what you know: on a line cut into fourths, how many hops from 0 is 4/4?",
      simplePrompt: "How many hops is 4/4?",
      choices: [{ t: "3 hops" }, { t: "4 hops", correct: true }, { t: "1 hop" }],
      reduced: [0, 1],
      hints: ["The bottom number says how many equal hops fit between 0 and 1."],
      anotherWay: "Four hops of 1/4 uses up the whole space from 0 to 1 — so 4/4 lands right on 1.",
      feedbackRight: "Four hops — and that lands exactly on 1. 4/4 is a whole.",
      masteryDelta: 12,
      noHintPenalty: true,
      isCheck: true,
      brainWhy: "The first hint costs you nothing here — asking is part of showing what you know.",
    },
    {
      id: "nl7", stage: "reflect", kind: "reflect",
      prompt: "What made the line click for you?",
      choices: [
        { t: "Counting the hops", e: "🐇" },
        { t: "Seeing the bar first", e: "📊" },
        { t: "Moving it myself", e: "👆" },
      ],
      reduced: [0, 1],
      hints: [],
    },
    {
      id: "nl8", stage: "reflect", kind: "exit",
      prompt: "Exit ticket: on a line cut into fourths, how many hops from 0 is 3/4?",
      choices: [{ t: "3 hops", correct: true }, { t: "4 hops" }, { t: "1 hop" }],
      hints: ["Count them out: 1/4, 2/4, 3/4."],
      anotherWay: "Say the hops out loud from 0: one fourth, two fourths, three fourths. That's three hops.",
      feedbackRight: "Exit ticket: done. See you on the line next time.",
      masteryDelta: 6,
    },
  ],
});

// ---------------------------------------------------------------------------
// 2 · AngleTool — "Right angles" (k5 · Grade 4)
// ---------------------------------------------------------------------------

const ANGLE = bandScene("band-angle");

const RIGHT_ANGLES = bandLesson({
  id: "nova.right-angles.v1",
  gradeBand: "4",
  skillCode: "4.MD.C.5 — Angle measure",
  // No graph annotation on purpose: the math graph holds no angle-measure
  // node near grade 4, and the launch red-team review confirmed that the
  // earlier ccss-math.2.G.A.1 annotation (grade-2 "recognise shapes") put
  // this lesson's evidence on a node two grades below the work and outside
  // every on-grade walk window. An honest unbound serve beats mis-keyed
  // evidence; annotate when a real angle node lands in the graph.
  graphSkillIds: [],
  scene: ANGLE,
  title: "Right angles",
  objective: "Recognise a right angle and build one at exactly 90 degrees.",
  why: "Right angles are why doors shut, tiles line up and walls stand straight.",
  already: ["Corners and straight lines", "Turning to face a different way"],
  byEnd: "You'll turn a ray to a right angle yourself and name one when you see it.",
  nextUp: "Angles bigger and smaller than a right angle",
  steps: [
    {
      id: "ra1", stage: "ready", kind: "checkin",
      prompt: "Quick look around you: can you spot a square corner from where you're sitting?",
      simplePrompt: "Can you spot a square corner?",
      choices: [{ t: "Found one", e: "👀" }, { t: "Still looking", e: "🔍" }, { t: "Not sure what to look for", e: "🤔" }],
      hints: [],
      brainWhy: "Starting from something in the room makes the new word stick to something real.",
    },
    {
      id: "ra2", stage: "ready", kind: "mcq",
      prompt: "Warm-up: which of these makes a perfect square corner?",
      simplePrompt: "Which one makes a square corner?",
      choices: [{ t: "The corner of a book", e: "📕", correct: true }, { t: "The rim of a plate", e: "🍽️" }, { t: "A piece of string", e: "🧵" }],
      reduced: [0, 1],
      hints: ["A square corner is flat on two sides and does not curve."],
      anotherWay: "Put a book corner against a plate rim. The book fits a corner; the plate curves away.",
      feedbackRight: "Yes — a book corner is square on both sides.",
      brainWhy: "Names are easier once you have already picked the thing out.",
    },
    {
      id: "ra3", stage: "learn", kind: "teach",
      title: "A quarter turn",
      prompt: "Here's the idea for today.",
      vocab: ["degree — the unit we measure a turn in", "right angle — a quarter turn, exactly 90°"],
      chunks: [
        "An angle measures a turn. Face the door, then turn to face the wall next to it — that turn is a right angle.",
        "A full turn all the way round is 360°. Half a turn is 180°. So a quarter turn is 90°.",
        "Every square corner you have ever met is 90°: paper, windows, floor tiles, this screen.",
      ],
      visual: { type: "scene", emoji: "📐", caption: "A right angle: a quarter turn, exactly 90 degrees." },
      readAloud:
        "An angle measures a turn. A full turn is three hundred and sixty degrees. Half a turn is one hundred and eighty. So a quarter turn is ninety degrees — a right angle.",
      hints: [],
      brainWhy: "Turn it with your body first, then measure it. The number lands better second.",
    },
    {
      id: "ra4", stage: "guided", kind: "guided",
      prompt: "Together first: a full turn is 360°, and half a turn is 180°. So a quarter turn is…",
      simplePrompt: "Half of 180 is…",
      choices: [{ t: "45°" }, { t: "90°", correct: true }, { t: "180°" }],
      reduced: [0, 1],
      hints: ["Half of 360 is 180. Halve it once more.", "A quarter turn is half of a half turn."],
      anotherWay: "Fold a square of paper in half, then in half again. The folded corner is 90°.",
      feedbackRight: "Exactly — halve 180 and you get 90. That's the right angle.",
      masteryDelta: 10,
      brainWhy: "One together, then one on your own. That's the plan every time.",
    },
    {
      id: "ra5", stage: "practice", kind: "manipulate",
      prompt: "Your turn to build one. Turn the ray until the corner is square, then check it.",
      simplePrompt: "Turn the ray until the corner is square.",
      scene: ANGLE,
      hints: [],
      feedbackRight: "A square corner, built by you. That's the angle everything else is measured against.",
      masteryDelta: 12,
      brainWhy: "Reading an angle and making one are different skills. This is the making one.",
    },
    {
      id: "ra5b", stage: "practice", kind: "order",
      prompt: "Tap the turns from smallest to biggest.",
      simplePrompt: "Smallest turn first.",
      items: [{ t: "Half turn (180°)" }, { t: "Quarter turn (90°)" }, { t: "Full turn (360°)" }],
      answer: [1,  0,  2],
      hints: ["A right angle is the smallest of these.", "Quarter, then half, then full."],
      feedbackRight: "90° < 180° < 360°. The quarter turn is your right angle.",
      masteryDelta: 10,
    },
    {
      id: "ra6", stage: "show", kind: "mcq",
      prompt: "Show what you know: a right angle measures…",
      simplePrompt: "A right angle is…",
      choices: [{ t: "90°", correct: true }, { t: "9°" }, { t: "180°" }],
      reduced: [0, 1],
      hints: ["A quarter of a full 360° turn."],
      anotherWay: "180° is a straight line — flat, no corner. A corner is half of that.",
      feedbackRight: "90° it is. You can measure a whole room with that one fact.",
      masteryDelta: 12,
      noHintPenalty: true,
      isCheck: true,
      brainWhy: "The first hint costs you nothing here — asking is part of showing what you know.",
    },
    {
      id: "ra7", stage: "reflect", kind: "reflect",
      prompt: "Where will you spot a right angle next?",
      choices: [{ t: "A window", e: "🪟" }, { t: "A book", e: "📕" }, { t: "The floor tiles", e: "🧱" }],
      reduced: [0, 1],
      hints: [],
    },
    {
      id: "ra8", stage: "reflect", kind: "exit",
      prompt: "Exit ticket: a right angle is what part of a full turn?",
      choices: [{ t: "A half turn" }, { t: "A quarter turn", correct: true }, { t: "A full turn" }],
      hints: ["A quarter turn, not a half turn."],
      anotherWay: "Half a turn is 180° — that's a straight line, not a corner.",
      feedbackRight: "A quarter turn, not a half. You knew it.",
      masteryDelta: 6,
    },
  ],
});

// ---------------------------------------------------------------------------
// 3 · BalanceAlgebra — "Keeping the equation balanced" (6-8 · Grade 6)
// ---------------------------------------------------------------------------

const BALANCE = bandScene("band-balance");

const BALANCE_EQUATIONS = bandLesson({
  id: "nova.balance-equations.v1",
  gradeBand: "6",
  skillCode: "6.EE.B.7 — Solve one-step equations",
  graphSkillIds: ["ccss-math.6.EE.B.5"],
  scene: BALANCE,
  title: "Keeping the equation balanced",
  objective: "Solve x + a = b by taking the same amount from both sides.",
  why: "Every equation you will ever solve rests on this one move.",
  already: ["Addition and subtraction facts", "Reading an equals sign"],
  byEnd: "You'll solve x + 3 = 7 by keeping a scale level — and say why it stays level.",
  nextUp: "Equations that take away instead of add",
  steps: [
    {
      id: "ba1", stage: "ready", kind: "checkin",
      prompt: "First, honestly: what does the equals sign mean to you right now?",
      simplePrompt: "What does = mean to you?",
      choices: [{ t: "The same as", e: "⚖️" }, { t: "The answer comes next", e: "➡️" }, { t: "Not sure", e: "🤔" }],
      hints: [],
      brainWhy: "Both readings are common. Today's lesson is about which one keeps working.",
    },
    {
      id: "ba2", stage: "ready", kind: "mcq",
      prompt: "Warm-up: 5 + 3 = 8 is true. If I take 3 away from the left side, what must I take from the right to keep it true?",
      simplePrompt: "Take 3 off the left. What comes off the right?",
      choices: [{ t: "3", correct: true }, { t: "5" }, { t: "Nothing" }],
      reduced: [0, 1],
      hints: ["Both sides have to stay the same size as each other."],
      anotherWay: "5 + 3 = 8 becomes 5 = 5 only if 3 leaves both sides. Take 3 off one side and it tips.",
      feedbackRight: "Right — 3 off both sides, and it's still true.",
      brainWhy: "This is the whole lesson in one small number sentence.",
    },
    {
      id: "ba3", stage: "learn", kind: "teach",
      title: "An equation is a level scale",
      prompt: "Here's the idea for today.",
      vocab: ["variable — a letter standing in for an unknown amount", "equation — two sides that weigh the same"],
      chunks: [
        "An equals sign does not mean 'the answer comes next'. It says the two sides weigh the same.",
        "Picture a balance scale. Left pan: an x block and 3 ones. Right pan: 7 ones. The scale is level.",
        "Take 3 ones off the LEFT and 3 ones off the RIGHT and it is still level — but now x stands alone. That is what solving is.",
      ],
      visual: { type: "scene", emoji: "⚖️", caption: "x + 3 = 7 — both pans weigh the same." },
      readAloud:
        "An equals sign says the two sides weigh the same. Picture a balance scale: an x block and three ones on the left, seven ones on the right. Take three off both sides and the scale stays level, but x stands alone.",
      hints: [],
      brainWhy: "The scale picture is the reason the rule works, not just a way to remember it.",
    },
    {
      id: "ba4", stage: "guided", kind: "guided",
      prompt: "Let's do one together: x + 2 = 5. I take 2 ones off the left pan. What do I take off the right?",
      simplePrompt: "x + 2 = 5. Take 2 off the left. What comes off the right?",
      choices: [{ t: "2", correct: true }, { t: "5" }, { t: "3" }],
      reduced: [0, 1],
      hints: ["Whatever leaves one pan has to leave the other.", "The same amount, both sides — that is the entire rule."],
      anotherWay: "Written down it looks like this: x + 2 − 2 = 5 − 2, so x = 3.",
      feedbackRight: "2 off both sides. The scale never tips, and x is left holding 3.",
      masteryDelta: 10,
      brainWhy: "One together, then one on your own. That's the plan every time.",
    },
    {
      id: "ba5", stage: "practice", kind: "manipulate",
      prompt: "Your turn on the scale: x + 3 = 7. Take ones off until x stands alone, then lock in what x is worth.",
      simplePrompt: "Take ones off both sides until x is alone.",
      scene: BALANCE,
      hints: [],
      feedbackRight: "x = 4, and the scale stayed level the whole way. That is algebra working exactly as designed.",
      masteryDelta: 12,
      brainWhy: "The scale won't let you break the rule. Feel how the move works before you write it.",
    },
    {
      id: "ba5b", stage: "practice", kind: "order",
      prompt: "Solve x + 4 = 10: tap the steps in order.",
      simplePrompt: "Steps for x + 4 = 10.",
      items: [{ t: "Check: 6 + 4 = 10" }, { t: "Take 4 from both sides" }, { t: "x = 6" }],
      answer: [1,  2,  0],
      hints: ["First get x alone on its side.", "Take 4 from both sides, write x, then check it."],
      feedbackRight: "Take the same from both sides, then check. That is solving.",
      masteryDelta: 10,
    },
    {
      id: "ba6", stage: "show", kind: "mcq",
      prompt: "Show what you know: x + 5 = 9. What do you do to BOTH sides?",
      simplePrompt: "x + 5 = 9. What do you do to both sides?",
      choices: [{ t: "Subtract 5", correct: true }, { t: "Add 5" }, { t: "Subtract 9" }],
      reduced: [0, 1],
      hints: ["Undo the +5 — and do it to both sides at once."],
      anotherWay: "x + 5 − 5 = 9 − 5. The left pan empties down to x, the right pan down to 4.",
      feedbackRight: "Subtract 5 from both. That's the move, every time.",
      masteryDelta: 12,
      noHintPenalty: true,
      isCheck: true,
      brainWhy: "The first hint costs you nothing here — asking is part of showing what you know.",
    },
    {
      id: "ba7", stage: "reflect", kind: "reflect",
      prompt: "What are you taking out of this one?",
      choices: [{ t: "Both sides, always", e: "⚖️" }, { t: "The scale picture", e: "🖼️" }, { t: "Equals means same", e: "🟰" }],
      reduced: [0, 1],
      hints: [],
    },
    {
      id: "ba8", stage: "reflect", kind: "exit",
      prompt: "Exit ticket: solve x + 6 = 11 and check by substitution. What is x?",
      simplePrompt: "x + 6 = 11. x = ?",
      choices: [{ t: "5", correct: true }, { t: "17" }, { t: "6" }],
      reduced: [0, 1],
      hints: ["Take 6 off both sides, then check if your value plus 6 equals 11."],
      anotherWay: "11 with 6 taken away leaves 5, and checking 5 + 6 = 11 confirms both sides stay equal.",
      feedbackRight: "x = 5, and 5 + 6 = 11 verifies it. Exit ticket: clean.",
      masteryDelta: 6,
    },
  ],
});

// ---------------------------------------------------------------------------
// 4 · CoordinatePlane — "Points on the coordinate plane" (6-8 · Grade 6)
//
// Three rectangles, one per task, and none shared (Deploy — Staging #1266:
// the served review rejected this lesson on transfer_novelty and
// resource_content_accessibility):
//   - guided (cp4):   (1, 2), (4, 2), (4, 6), solved together;
//   - practice (cp5): the scene's own corners, on the grid;
//   - check (cp6):    x 2..9 by y 3..7, a fresh one.
// The check used to ask for the area of the practice rectangle, which the
// learner had just entered, and the guided step gave away the x of the
// practice corner. The practice prompt names the plotted corners in words,
// from the scene, so the task does not depend on seeing the grid.
//
// The practice and the check both ask for an area from coordinates, so the
// teach step works one: a fourth rectangle, 6 by 3, whose sides come from
// subtracting addresses (cp3). Its area, 18, is neither the practice's (12)
// nor the check's (28). The corner rule is stated for rectangles whose sides
// run along the grid lines, which is the only kind the lesson uses.
//
// The check's key must need the subtraction. With x 3..8 by y 2..5 the area,
// 15, was also 3 × 5, the first and last numbers of the prompt, so a learner
// who multiplied two printed numbers was marked right. With 2..9 by 3..7 no
// sum or product of two printed numbers is 28, and the two wrong choices are
// the two usual slips: adding the side lengths (11) and multiplying the end
// values (63).
// ---------------------------------------------------------------------------

const COORDPLOT = bandScene("band-coordplot");

/** The scene's plotted corners in words: "(2, 1), (6, 1) and (6, 4)". */
function plottedCorners(scene: SceneSpec): string {
  const activity = scene.bandActivity;
  if (activity?.kind !== "coordplot") throw new Error(`nova-band: scene "${scene.sceneId}" is not a coordinate plot`);
  const points = activity.given.map(([x, y]) => `(${x}, ${y})`);
  return `${points.slice(0, -1).join(", ")} and ${points[points.length - 1]}`;
}

const COORDINATE_PLANE = bandLesson({
  id: "nova.coordinate-plane.v1",
  gradeBand: "6",
  skillCode: "6.G.A.3 — Polygons in the coordinate plane",
  graphSkillIds: ["ccss-math.5.G.A.1"],
  scene: COORDPLOT,
  title: "Points on the coordinate plane",
  objective: "Read and plot points as (x, y), then use them to find a rectangle's area.",
  why: "Graphs and map grids find a spot the same way: across first, then up.",
  already: ["Number lines", "Area of a rectangle as length × width"],
  byEnd: "You'll complete a rectangle from three corners and work out its area.",
  nextUp: "Distance between two points on the plane",
  steps: [
    {
      id: "cp1", stage: "ready", kind: "checkin",
      prompt: "Quick check-in: how do (x, y) pairs feel today?",
      simplePrompt: "How do (x, y) pairs feel today?",
      choices: [{ t: "Comfortable", e: "😄" }, { t: "Half sure", e: "🙂" }, { t: "New to me", e: "🤔" }],
      hints: [],
      brainWhy: "No score on this one. Say it however it is.",
    },
    {
      id: "cp2", stage: "ready", kind: "mcq",
      prompt: "Warm-up: in the point (3, 5), which number tells you how far ACROSS to go?",
      simplePrompt: "In (3, 5), which number is across?",
      choices: [{ t: "3", correct: true }, { t: "5" }, { t: "Both of them" }],
      reduced: [0, 1],
      hints: ["Across comes first, then up — x before y, like the alphabet."],
      anotherWay: "Try a different point first: (6, 8) reads as walk 6 across, then 8 up. Now read (3, 5) the same way.",
      feedbackRight: "The first number is the across one. Order matters here.",
      brainWhy: "Everything else today rests on reading the pair in the right order.",
    },
    {
      id: "cp3", stage: "learn", kind: "teach",
      title: "Across, then up",
      prompt: "Here's the idea for today.",
      vocab: [
        "coordinate plane — the grid you plot points on",
        "coordinate — one number of a point's address",
        "origin — the point (0, 0), where counting across and counting up both begin",
      ],
      chunks: [
        "Every point has an address: a pair of numbers written (x, y). The first number, x, walks you across from 0. The second number, y, walks you up.",
        "Today's rectangles sit straight on the grid: their sides run along the grid lines. So two corners one above the other share an x. Two corners side by side on the same level share a y.",
        "That means a missing corner is never a guess: it takes its x from the corner above or below it, and its y from the corner beside it.",
        "The addresses give the side lengths too. A side from (1, 5) to (7, 5) is 7 − 1 = 6 units long: only the x changes, so subtract the x values. The next side, from (7, 5) to (7, 8), is 8 − 5 = 3 units long: there only the y changes.",
        "Area is length × width: one side length times the other. So that rectangle covers 6 × 3 = 18 square units.",
      ],
      visual: { type: "scene", emoji: "📍", caption: "The point (3, 1): three across, one up." },
      readAloud:
        "Every point has an address: a pair of numbers, written x then y. The first number, x, walks you across from zero. The second number, y, walks you up. On a rectangle that sits straight on the grid, two corners one above the other share an x, and two corners side by side share a y. So a missing corner is never a guess: it takes its x from the corner above or below it, and its y from the corner beside it. A side's length comes from its two ends. The side from 1 across to 7 across is 7 minus 1, which is 6 units long. The next side, from 5 up to 8 up, is 8 minus 5, which is 3 units long. Multiply the two side lengths for the area: 6 times 3 is 18 square units.",
      hints: [],
      brainWhy: "One rule about order, one about corners, one about side lengths. Then you do the plotting.",
    },
    {
      id: "cp4", stage: "guided", kind: "guided",
      prompt: "Let's find one together. Three corners of a rectangle sit at (1, 2), (4, 2) and (4, 6). The missing corner is straight above (1, 2). What is its x?",
      simplePrompt: "A rectangle has corners at (1, 2), (4, 2) and (4, 6). The missing corner is straight above (1, 2). What is its x?",
      choices: [{ t: "1", correct: true }, { t: "4" }, { t: "6" }],
      reduced: [0, 1],
      hints: ["Straight above means you never moved across.", "Two corners one above the other share an x."],
      anotherWay: "Picture the grid, or sketch it on paper. Go straight up from the first corner and straight across from the last one. Where the two paths cross is the missing corner.",
      feedbackRight: "x stays at 1 — moving straight up never changes how far across you are. Its y is 6, level with (4, 6), so the corner is (1, 6).",
      masteryDelta: 10,
      brainWhy: "One together, then one on your own. That's the plan every time.",
    },
    {
      id: "cp5", stage: "practice", kind: "manipulate",
      prompt: `Your turn on the grid. Three corners of a rectangle are plotted at ${plottedCorners(COORDPLOT)}. Place the missing corner, then enter the rectangle's area in square units.`,
      simplePrompt: `A rectangle has corners at ${plottedCorners(COORDPLOT)}. Place the missing corner, then enter the area.`,
      scene: COORDPLOT,
      hints: [],
      feedbackRight: "Corner placed and area worked out. You read the grid the way a mapmaker does.",
      masteryDelta: 12,
      brainWhy: "Plotting a point and using it are two steps. This one asks for both.",
    },
    {
      id: "cp5b", stage: "practice", kind: "order",
      prompt: "Plot (4, 3) the way you read it, first number first. Tap the moves in order.",
      simplePrompt: "Plot (4, 3), first number first. Tap the moves in order.",
      items: [{ t: "Go up 3" }, { t: "Start at (0, 0)" }, { t: "Go across 4" }, { t: "Mark the point" }],
      answer: [1,  2,  0,  3],
      hints: ["Across comes first, up comes second.", "You start at (0, 0) and you mark the point last. Which move does the first number, 4, give you?"],
      feedbackRight: "Across, then up, then mark. That is (4, 3).",
      masteryDelta: 10,
    },
    {
      id: "cp6", stage: "show", kind: "mcq",
      prompt: "Show what you know: a rectangle runs from x = 2 to x = 9, and from y = 3 to y = 7. What is its area?",
      simplePrompt: "Rectangle: x from 2 to 9, y from 3 to 7. What is its area?",
      choices: [{ t: "28 square units", correct: true }, { t: "11 square units" }, { t: "63 square units" }],
      reduced: [0, 1],
      hints: [
        "The x values show where one side starts and ends. The y values do the same for the other side. Find each side length, then multiply.",
        "One side is 9 − 2 long. The other is 7 − 3 long. Multiply the two side lengths.",
      ],
      anotherWay: "Picture the rectangle on the grid, filled with the grid's little squares. One side length tells you how many squares are in a row. The other tells you how many rows. Count the squares row by row.",
      feedbackRight: "9 − 2 = 7 and 7 − 3 = 4, so the area is 7 × 4 = 28 square units. You got each side length by subtracting.",
      masteryDelta: 12,
      noHintPenalty: true,
      isCheck: true,
      brainWhy: "The first hint costs you nothing here — asking is part of showing what you know.",
    },
    {
      id: "cp7", stage: "reflect", kind: "reflect",
      prompt: "Which part did the work for you?",
      choices: [{ t: "Across, then up", e: "➡️" }, { t: "Corners sharing an x or a y", e: "🔲" }, { t: "Subtracting to get a side length", e: "📏" }],
      reduced: [0, 1],
      hints: [],
    },
    {
      id: "cp8", stage: "reflect", kind: "exit",
      prompt: "Exit ticket: which point is 5 across and 2 up?",
      choices: [{ t: "(5, 2)", correct: true }, { t: "(2, 5)" }, { t: "(5, 0)" }],
      hints: ["Across is the first number."],
      anotherWay: "Try a different point first: 7 across and 3 up is written (7, 3). Write yours the same way.",
      feedbackRight: "(5, 2). Exit ticket: clean.",
      masteryDelta: 6,
    },
  ],
});

// ---------------------------------------------------------------------------
// 5 · FunctionGrapher — "Fitting a line to two points" (9-12 · Algebra I)
// ---------------------------------------------------------------------------

const FUNCGRAPH = bandScene("band-funcgraph");

const LINEAR_FUNCTIONS = bandLesson({
  id: "nova.linear-functions.v1",
  gradeBand: "9-12",
  skillCode: "A-CED.A.2 — Create equations in two variables",
  graphSkillIds: ["ccss-math.HSF.BF.A.1"],
  courseScope: {
    courseNames: ["Algebra I", "Integrated Math I"],
    pathways: ["traditional", "integrated"],
    prerequisiteSkillIds: ["ccss-math.HSF.IF.B.4", "ccss-math.8.F.B.4"],
    courseAssignmentStatus: "assigned_course_required",
    gradeDecision:
      "Targets Algebra I or Integrated Math I linear-function modeling (grades 9–10 when assigned); never assume gradeBand '9-12' implies enrollment for Geometry, Algebra II, Calculus, or Statistics learners.",
  },
  scene: FUNCGRAPH,
  title: "Fitting a line to two points",
  objective: "Find the slope and intercept of the line through two given points.",
  why: "A line through two points is the first model you ever fit — and the shape of every steady rate of change.",
  already: ["Plotting points as (x, y)", "Reading y = mx + b as a straight line"],
  byEnd: "You'll get a slope from two points, solve for the intercept, and see the line land on both.",
  nextUp: "Writing the equation from a graph alone",
  steps: [
    {
      id: "lf1", stage: "ready", kind: "checkin",
      prompt: "Where are you with y = mx + b right now?",
      simplePrompt: "How is y = mx + b sitting with you?",
      choices: [{ t: "Solid", e: "😄" }, { t: "Rusty", e: "🙂" }, { t: "Just met it", e: "🤔" }],
      hints: [],
      brainWhy: "Nothing is marked here. \"Rusty\" is a perfectly good answer.",
    },
    {
      id: "lf2", stage: "ready", kind: "mcq",
      prompt: "Warm-up: in y = mx + b, which letter is the slope?",
      simplePrompt: "Which letter is the slope?",
      choices: [{ t: "m", correct: true }, { t: "b" }, { t: "y" }],
      reduced: [0, 1],
      hints: ["b is where the line crosses the y-axis."],
      anotherWay: "m multiplies x, so it controls how fast y changes as x moves. That is slope.",
      feedbackRight: "m is the slope. b is where the line starts on the y-axis.",
      brainWhy: "Naming the parts before we solve for them keeps the algebra readable.",
    },
    {
      id: "lf3", stage: "learn", kind: "teach",
      title: "Two points fix a line",
      prompt: "Here's the idea for today.",
      vocab: ["slope — the climb per step across", "y-intercept — the y value where the line crosses x = 0"],
      chunks: [
        "Slope is rise over run: how far the line climbs for every step it takes across.",
        "From (1, 1) to (3, 5) the line climbs 4 while it runs 2. So m = 4 ÷ 2 = 2.",
        "Then the intercept: put a known point back into y = mx + b. 1 = 2 × 1 + b, so b = −1, and the line is y = 2x − 1.",
      ],
      visual: { type: "scene", emoji: "📈", caption: "Rise 4 over run 2 — a slope of 2." },
      readAloud:
        "Slope is rise over run. From the point one, one to the point three, five, the line climbs four while it runs two, so the slope is two. Then substitute a point back in to find the intercept.",
      hints: [],
      brainWhy: "Slope first, intercept second. The second step needs the first one's answer.",
    },
    {
      id: "lf4", stage: "guided", kind: "guided",
      prompt: "Together: from (0, 2) to (2, 8) the rise is 6 and the run is 2. What is the slope?",
      simplePrompt: "Rise 6, run 2. What is the slope?",
      choices: [{ t: "3", correct: true }, { t: "6" }, { t: "1/3" }],
      reduced: [0, 1],
      hints: ["Slope is rise divided by run.", "6 divided by 2."],
      anotherWay: "Walk it: two steps right buys six steps up, so every one step right buys three up. Slope 3.",
      feedbackRight: "m = 3. Rise over run, nothing more.",
      masteryDelta: 10,
      brainWhy: "One together, then one on your own. That's the plan every time.",
    },
    {
      id: "lf5", stage: "practice", kind: "manipulate",
      prompt: "Your turn on the grapher: set m and b until the line runs through both stars, then check it.",
      simplePrompt: "Set the slope and intercept to hit both points.",
      scene: FUNCGRAPH,
      hints: [],
      feedbackRight: "y = 2x − 1, straight through both points. You just fitted a function to data.",
      masteryDelta: 12,
      brainWhy: "Moving m and b and watching the line respond is what the algebra is describing.",
    },
    {
      id: "lf5b", stage: "practice", kind: "order",
      prompt: "Find the line through (1, 3) and (3, 7): tap the steps in order.",
      simplePrompt: "Steps for the line through (1, 3) and (3, 7).",
      items: [{ t: "Use a point to find b: 3 = 2·1 + b, so b = 1" }, { t: "Write the line: y = 2x + 1" }, { t: "Find the slope: (7 − 3) ÷ (3 − 1) = 2" }],
      answer: [2,  0,  1],
      hints: ["You need the slope before you can find b.", "Slope first, then b, then write y = mx + b."],
      feedbackRight: "Slope 2, intercept 1: y = 2x + 1.",
      masteryDelta: 10,
    },
    {
      id: "lf6", stage: "show", kind: "mcq",
      prompt: "Show what you know: a line with slope 3 passes through (1, 7). What is b?",
      simplePrompt: "Slope 3, through (1, 7). What is b?",
      choices: [{ t: "4", correct: true }, { t: "7" }, { t: "3" }],
      reduced: [0, 1],
      hints: ["Substitute the point: 7 = 3(1) + b."],
      anotherWay: "3 × 1 is 3, and the point sits at y = 7. The line starts 4 units up on the y-axis, so b = 4.",
      feedbackRight: "b = 4. Check it: 3(1) + 4 = 7 — you substituted a fresh point and solved.",
      masteryDelta: 12,
      noHintPenalty: true,
      isCheck: true,
      brainWhy: "The first hint costs you nothing here — asking is part of showing what you know.",
    },
    {
      id: "lf7", stage: "reflect", kind: "reflect",
      prompt: "What clicked today?",
      choices: [{ t: "Rise over run", e: "📈" }, { t: "Substituting a point back in", e: "✏️" }, { t: "Watching the line move", e: "👀" }],
      reduced: [0, 1],
      hints: [],
    },
    {
      id: "lf8", stage: "reflect", kind: "exit",
      prompt: "Exit ticket: where does y = 3x + 5 cross the y-axis?",
      simplePrompt: "y = 3x + 5 crosses the y-axis at…",
      choices: [{ t: "5", correct: true }, { t: "3" }, { t: "8" }],
      reduced: [0, 1],
      hints: ["Set x = 0 and read what y has to be."],
      anotherWay: "At x = 0 the 3x term vanishes, leaving y = 5.",
      feedbackRight: "5, the intercept itself. Exit ticket: clean.",
      masteryDelta: 6,
    },
  ],
});

/**
 * Registered alongside `NOVA_TEMPLATES` in `templates/index.ts`, in
 * ascending grade order so the selector's registration-order tie-break puts
 * the nearest-grade lesson first within a difficulty band.
 */
export const NOVA_BAND_TEMPLATES: LessonTemplate[] = [
  FRACTIONS_ON_A_LINE,
  RIGHT_ANGLES,
  BALANCE_EQUATIONS,
  COORDINATE_PLANE,
  LINEAR_FUNCTIONS,
];
