/**
 * Nova (Math workspace) lesson templates.
 *
 * "Comparing fractions" is the production-quality deep script from the design
 * handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is final
 * design intent and must not be reworded casually.
 */
import type { LessonTemplate } from "../types.js";

/**
 * The two compared series, W2 §5.1: the first quantity in the Nova violet,
 * the second in the teal. Applied to EVERY step that puts two fractions
 * side by side, so "the violet one" and "the teal one" mean the same thing
 * on every screen of the lesson. A step showing a single quantity omits
 * `color` and renders in the tutor color.
 *
 * On the teal, and why it is not the design's `#0891B2`:
 *
 * W2 §5.1 authors TWO colors per bar — the cells fill with `#0891B2` and
 * the label above them is `#5B4B8A`. `StepVisualView` carries one token per
 * bar and paints BOTH the cells and the 12.5px extrabold label with it, so
 * `#0891B2` here would not reproduce the design: it would produce a label
 * the design never specified, at 3.09–3.68:1 against the learner surfaces
 * (white card, warm, and the `data-sensory="focus"` low-stimulation
 * surface) — under the 4.5:1 floor for small text on every one of them.
 *
 * `#0F766E` is the same spec's teal for TEXT (W2 §5.8 uses it for exactly
 * this: small bold labels), clears 4.5:1 on every learner surface
 * (4.59:1 at worst), and holds a wider hue separation from the violet than
 * the cyan does — which is what carries the pairing for a learner who does
 * not read the two hues apart. Pinned by `tests/nova-visuals.test.ts`; if
 * the renderer ever splits fill from label, the fill can go back to
 * `#0891B2` and this comment is the reason it moved.
 */
export const SERIES_A = "#7C3AED";
export const SERIES_B = "#0F766E";

export const NOVA_TEMPLATES: LessonTemplate[] = [
  {
    id: "nova.comparing-fractions.v1",
    tutorSlug: "nova",
    version: 1,
    skillCode: "3.NF.d",
    graphSkillIds: ["ccss-math.3.NF.A.1"],
    difficultyBand: "on_grade",
    gradeBand: "3",
    lesson: {
      title: "Comparing fractions",
      objective: "Compare two fractions using >, < or =.",
      why: "Comparing helps you share fairly, measure, and win at pizza night.",
      already: ["Equal parts", "Naming fractions like 1/2 and 3/4"],
      byEnd: "You'll compare two fractions and explain how you know.",
      skillCode: "3.NF.d — Compare fractions",
      steps: [
        { id: "n1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "n2", stage: "ready", kind: "checkin",
          prompt: "Quick warm-up first. How do fractions feel today?",
          simplePrompt: "How do fractions feel today?",
          choices: [{ t: "Got it", e: "😄" }, { t: "Sort of", e: "🙂" }, { t: "Not yet", e: "😕" }],
          hints: [],
          brainWhy: "A tiny check-in helps me pick the right first question for you.",
        },
        {
          id: "n3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: which bar shows 1/2 shaded?",
          simplePrompt: "Tap the bar that shows 1/2.",
          // Two bars to compare → the authored series colors. No number line
          // here on purpose: the bars are deliberately labelled "A"/"B" so the
          // learner has to read the pieces, and a number line would have to
          // print "1/2" and "1/4" beside the markers — handing over the answer.
          visual: {
            type: "bars",
            bars: [
              { den: 2, fill: 1, label: "A", color: SERIES_A },
              { den: 4, fill: 1, label: "B", color: SERIES_B },
            ],
          },
          choices: [{ t: "Bar A", correct: true }, { t: "Bar B" }],
          reduced: [0, 1],
          hints: ["1/2 means the whole is cut into 2 equal parts.", "Count the pieces in each bar. Which has just 2?"],
          anotherWay: "Imagine a sandwich cut into 2 equal halves. One half is 1/2. Bar A is cut into 2 — one piece shaded.",
          feedbackRight: "Yes! 1/2 means 1 out of 2 equal parts.",
          brainWhy: "You got equal parts right last time, so we start from what you know.",
        },
        {
          id: "n4", stage: "learn", kind: "teach",
          title: "Same whole, different pieces",
          prompt: "Here's the big idea for today.",
          vocab: ["numerator — the top number", "denominator — the bottom number"],
          chunks: [
            "When we compare fractions, both wholes must be the same size. Same candy bar, same pizza.",
            "More pieces means each piece is smaller. Cut a bar into 4, and each piece is smaller than if you cut it into 3.",
            "So 1/3 is bigger than 1/4 — thirds are bigger pieces than fourths!",
          ],
          // Deliberately UNcolored: this is Nova explaining, not the learner
          // comparing. Keeping violet/teal for the steps where the learner has
          // to decide keeps the pair meaning one thing — "these two are your
          // comparison" — instead of being decoration everywhere.
          visual: { type: "bars", bars: [{ den: 3, fill: 1, label: "1/3" }, { den: 4, fill: 1, label: "1/4" }] },
          readAloud:
            "When we compare fractions, both wholes must be the same size. More pieces means each piece is smaller. So one third is bigger than one fourth.",
          hints: [],
          brainWhy: "Pictures first, then numbers — that order works well for you.",
        },
        {
          id: "n5", stage: "guided", kind: "guided",
          prompt:
            "Let's do one together. I'll start: 2/4 and 3/4 have the SAME size pieces — fourths. So I just count the shaded pieces. Your turn: which is bigger?",
          simplePrompt: "Same size pieces. Count the shaded ones. Which is bigger?",
          // Same denominator, so the number line reads cleanly: both markers
          // sit on fourth-ticks and the bigger one is plainly further right.
          // at = fill/den exactly: 2/4 = 0.5, 3/4 = 0.75.
          visual: {
            type: "bars",
            bars: [
              { den: 4, fill: 2, label: "2/4", color: SERIES_A },
              { den: 4, fill: 3, label: "3/4", color: SERIES_B },
            ],
            numberline: {
              fromLabel: "0",
              toLabel: "1",
              points: [
                { at: 2 / 4, label: "2/4", color: SERIES_A },
                { at: 3 / 4, label: "3/4", color: SERIES_B },
              ],
            },
          },
          choices: [{ t: "2/4 is bigger" }, { t: "3/4 is bigger", correct: true }, { t: "They're equal" }],
          reduced: [0, 1],
          hints: ["The pieces are the same size, so count how many are shaded.", "3 shaded pieces or 2 shaded pieces — which is more?"],
          anotherWay: "3 slices of pizza is more than 2 slices of the same pizza. 3/4 > 2/4.",
          feedbackRight: "Exactly. Same size pieces — just count them!",
          brainWhy: "We try one together before you go solo. That's the plan every time.",
        },
        {
          id: "n6", stage: "practice", kind: "mcq",
          prompt: "Your turn: compare 1/3 and 1/2. Which symbol makes it true?  1/3 ▢ 1/2",
          simplePrompt: "Which is bigger: 1/3 or 1/2?",
          // Different denominators: the bars make the PIECE size visible, the
          // line makes the DISTANCE from 0 visible. Same two numbers, two ways
          // in. at = fill/den exactly: 1/3 = 0.333…, 1/2 = 0.5.
          visual: {
            type: "bars",
            bars: [
              { den: 3, fill: 1, label: "1/3", color: SERIES_A },
              { den: 2, fill: 1, label: "1/2", color: SERIES_B },
            ],
            numberline: {
              fromLabel: "0",
              toLabel: "1",
              points: [
                { at: 1 / 3, label: "1/3", color: SERIES_A },
                { at: 1 / 2, label: "1/2", color: SERIES_B },
              ],
            },
          },
          choices: [{ t: "1/3 > 1/2" }, { t: "1/3 < 1/2", correct: true }, { t: "1/3 = 1/2" }],
          reduced: [0, 1],
          hints: ["Look at the bars — which shaded piece is longer?", "Halves are bigger pieces than thirds. So 1/2 is…"],
          anotherWay: "Would you rather have 1/2 of a cookie or 1/3 of the same cookie? The half is more — so 1/3 < 1/2.",
          feedbackRight: "Yes! Halves are bigger pieces than thirds.",
          masteryDelta: 10,
          brainWhy: "This is the exact skill on your Grade 3 path this week.",
        },
        {
          id: "n7", stage: "practice", kind: "mcq",
          prompt: "Tricky one: compare 3/6 and 1/2.",
          simplePrompt: "Is 3/6 the same as 1/2?",
          // The equal pair. 3/6 and 1/2 are the SAME position on the line —
          // 3/6 = 0.5 = 1/2 — which is the whole idea of the step: different
          // cuts, same distance from 0.
          //
          // Authored as ONE point naming both fractions rather than two
          // points stacked on the same tick: the renderer places markers by
          // `at`, so two coincident points would draw one marker on top of
          // the other and print both labels in the same spot, unreadable.
          // One marker at 0.5 labelled with both is the honest drawing of
          // what is actually true here.
          visual: {
            type: "bars",
            bars: [
              { den: 6, fill: 3, label: "3/6", color: SERIES_A },
              { den: 2, fill: 1, label: "1/2", color: SERIES_B },
            ],
            numberline: {
              fromLabel: "0",
              toLabel: "1",
              points: [{ at: 3 / 6, label: "3/6 and 1/2", color: SERIES_A }],
            },
          },
          choices: [{ t: "3/6 > 1/2" }, { t: "3/6 < 1/2" }, { t: "3/6 = 1/2", correct: true }],
          reduced: [1, 2],
          hints: ["Look at where the shading ends on both bars.", "3 out of 6 is exactly half of the pieces…"],
          anotherWay: "6 pieces, and you shade 3 — that's half of them. Different cuts, same amount. Equal!",
          feedbackRight: "Whoa — you spotted an equal pair. Different pieces, same amount!",
          masteryDelta: 12,
          brainWhy: "You were ready for a challenge — this one usually appears in Grade 4.",
          difficultyTier: "challenge",
        },
        {
          id: "n8", stage: "show", kind: "mcq",
          prompt: "Show what you know (1 of 2): 2/3 ▢ 2/4",
          simplePrompt: "Which is bigger: 2/3 or 2/4?",
          // Same numerator, different pieces. On the line the gap is plain:
          // at = fill/den exactly — 2/3 = 0.666…, 2/4 = 0.5.
          visual: {
            type: "bars",
            bars: [
              { den: 3, fill: 2, label: "2/3", color: SERIES_A },
              { den: 4, fill: 2, label: "2/4", color: SERIES_B },
            ],
            numberline: {
              fromLabel: "0",
              toLabel: "1",
              points: [
                { at: 2 / 3, label: "2/3", color: SERIES_A },
                { at: 2 / 4, label: "2/4", color: SERIES_B },
              ],
            },
          },
          noHintPenalty: true,
          choices: [{ t: "2/3 > 2/4", correct: true }, { t: "2/3 < 2/4" }, { t: "2/3 = 2/4" }],
          reduced: [0, 1],
          hints: ["Same number of pieces shaded — but which pieces are bigger?"],
          anotherWay: "2 big pieces (thirds) beat 2 smaller pieces (fourths).",
          feedbackRight: "Strong! Same count, bigger pieces wins.",
          masteryDelta: 12,
          isCheck: true,
        },
        {
          id: "n9", stage: "show", kind: "speak",
          prompt: "Last check: say or type — which is bigger, 1/4 or 1/3? Tell me how you know.",
          simplePrompt: "Say it: which is bigger, 1/4 or 1/3?",
          micSeed: "1/3 is bigger because thirds are bigger pieces than fourths.",
          feedbackRight: "That's mathematician talk — you compared the size of the pieces!",
          masteryDelta: 10,
          isCheck: true,
          hints: [],
          brainWhy: "Explaining out loud locks the idea in. Your words count as much as your taps.",
        },
        {
          id: "n10", stage: "reflect", kind: "reflect",
          prompt: "What helped you most today?",
          choices: [
            { t: "The fraction bars", e: "📊" },
            { t: "Trying one together", e: "🤝" },
            { t: "The hints", e: "💡" },
            { t: "Saying it out loud", e: "🗣️" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "n11", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: true or false — 1/4 > 1/3?",
          choices: [{ t: "True" }, { t: "False", correct: true }],
          hints: ["Fourths are smaller pieces than thirds."],
          anotherWay: "Cut one sandwich into 4 and one into 3. The 4-cut pieces are smaller. So 1/4 is NOT bigger.",
          feedbackRight: "Exit ticket: perfect. See you next time, mathematician!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Comparing fractions on a number line",
      homeworkTie: "Worksheet 12, questions 3–6 use this exact skill.",
    },
  },
];
