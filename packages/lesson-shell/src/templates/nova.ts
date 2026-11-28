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
          choices: [{ t: "Bar A", correct: true }, { t: "Bar B" }, { t: "Both bars" }],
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
          // teaching-segment/v1: Nova DEMONSTRATES before anyone is asked to
          // answer. Starts from one whole (no assumed mastery of equal parts),
          // builds 1/4 and 1/3 as unit fractions, then aligns the two same-size
          // wholes to compare. Labels come from the math engine; captions name
          // the change on screen. Guided picks are participation only.
          teaching: {
            version: "teaching-segment/v1",
            segmentId: "nova.comparing-fractions.v1#n4/unit-fractions",
            domain: "math",
            path: "First we'll check equal parts, then we'll use them to compare fractions.",
            model: {
              kind: "fraction_area",
              construct: "area_part_whole",
              beats: [
                {
                  id: "whole", action: "show_whole",
                  wholes: [{ parts: 1, shaded: [] }],
                  caption: "Here is one whole {whole}. Everything today starts with one whole.",
                },
                {
                  id: "split4", action: "split",
                  wholes: [{ parts: 4, shaded: [] }],
                  caption: "I split the {whole} into 4 equal {parts}. Equal means every {part} is exactly the same size.",
                  why: "Fractions only work when the parts are equal.",
                },
                {
                  id: "quarter", action: "highlight",
                  wholes: [{ parts: 4, shaded: [0], label: true }],
                  caption: "One of 4 equal {parts} is one quarter. We write 1/4: the 4 says how many equal {parts}, the 1 says how many we take.",
                  why: "The bottom number counts the equal parts in one whole.",
                },
                {
                  id: "split3", action: "split",
                  wholes: [{ parts: 4, shaded: [0], label: true }, { parts: 3, shaded: [] }],
                  caption: "Here is a second {whole}, exactly the same size. This time I split it into 3 equal {parts}.",
                  why: "To compare, both wholes must be the same size.",
                },
                {
                  id: "third", action: "highlight",
                  wholes: [{ parts: 4, shaded: [0], label: true }, { parts: 3, shaded: [0], label: true }],
                  caption: "One of 3 equal {parts} is one third, 1/3.",
                },
                {
                  id: "align", action: "align", aligned: true,
                  wholes: [{ parts: 4, shaded: [0], label: true }, { parts: 3, shaded: [0], label: true }],
                  caption: "Line them up. Cutting into 3 makes bigger {parts} than cutting into 4, so 1/3 is bigger than 1/4.",
                  why: "Same whole: fewer equal parts means bigger parts.",
                },
              ],
              guided: {
                id: "make-third",
                prompt: "Your turn. This {whole} is split into 3 equal {parts}. Choose one {part} to show one third.",
                parts: 3,
                hints: ["Every {part} here is the same size, so any one of them is one third.", "Choose just one {part}."],
                right: "Yes. One of 3 equal {parts} is 1/3.",
              },
              misconception: {
                id: "unequal-thirds",
                prompt: "Someone cut this {whole} into 3 {parts}. Is the shaded {part} one third?",
                whole: { parts: 3, weights: [2, 1, 1], shaded: [1] },
                claimHolds: false,
                feedbackYes: "Look again: these {parts} are not the same size, so the shaded one is not one third.",
                feedbackNo: "Right. The {parts} are not equal, so none of them is one third.",
                reteach: [
                  {
                    id: "unequal-vs-equal", action: "overlay", aligned: true,
                    wholes: [{ parts: 3, weights: [2, 1, 1], shaded: [1] }, { parts: 3, shaded: [0], label: true }],
                    caption: "Put the two {wholes} side by side. On top the 3 {parts} are different sizes. Below, 3 equal {parts}: each one is 1/3.",
                    why: "A third is one of three EQUAL parts.",
                  },
                  {
                    id: "fold-check", action: "compare", aligned: true,
                    wholes: [{ parts: 3, weights: [2, 1, 1], shaded: [0] }, { parts: 3, shaded: [0], label: true }],
                    caption: "The big {part} on top covers more than 1/3. Equal {parts} are how we check.",
                  },
                ],
                fresh: {
                  id: "make-quarter",
                  prompt: "Now a new one. This {whole} has 4 equal {parts}. Choose one {part} to show one quarter.",
                  parts: 4,
                  hints: ["All 4 {parts} are equal. Pick any one.", "Choose just one {part}."],
                  right: "Yes. One of 4 equal {parts} is 1/4.",
                },
              },
              variants: [
                { variant: "plain", label: "Plain bars", nouns: { whole: "bar", wholes: "bars", part: "part", parts: "parts" } },
                {
                  variant: "train_cargo", label: "Train cargo",
                  intro: "This train carries one long cargo panel. Let's share its space fairly.",
                  nouns: { whole: "cargo panel", wholes: "cargo panels", part: "section", parts: "sections" },
                },
                {
                  variant: "orange", label: "Oranges",
                  intro: "Here is one orange, the same size every time.",
                  nouns: { whole: "orange", wholes: "oranges", part: "slice", parts: "slices" },
                },
                {
                  variant: "apple", label: "Apples",
                  intro: "Here is one apple, the same size every time.",
                  nouns: { whole: "apple", wholes: "apples", part: "slice", parts: "slices" },
                },
              ],
            },
          },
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
          brainWhy: "This is the exact skill on your path this week.",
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
          brainWhy: "You were ready for a challenge — this one is a stretch.",
          difficultyTier: "challenge",
        },
        {
          id: "n7a", stage: "practice", kind: "order",
          prompt: "Line them up: tap the unit fractions from smallest to biggest.",
          simplePrompt: "Tap smallest to biggest: 1/5, 1/10, 1/8.",
          items: [{ t: "1/5" }, { t: "1/10" }, { t: "1/8" }],
          answer: [1,  2,  0],
          hints: ["More pieces means smaller pieces.", "Tenths are the smallest pieces, fifths the biggest."],
          feedbackRight: "Tenths, then eighths, then fifths. More pieces, smaller pieces!",
          masteryDelta: 10,
        },
        {
          id: "n7b", stage: "practice", kind: "order",
          prompt: "Same-size pieces now: tap 3/8, 7/8 and 1/8 from smallest to biggest.",
          simplePrompt: "Tap smallest to biggest: 3/8, 7/8, 1/8.",
          items: [{ t: "3/8" }, { t: "7/8" }, { t: "1/8" }],
          answer: [2,  0,  1],
          hints: ["Same pieces, so count how many are shaded.", "1 piece, then 3 pieces, then 7 pieces."],
          feedbackRight: "1/8 < 3/8 < 7/8. Same-size pieces: more pieces means more.",
          masteryDelta: 10,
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
          prompt: "Exit ticket: which one is true?",
          choices: [{ t: "1/4 > 1/3" }, { t: "1/4 < 1/3", correct: true }, { t: "1/4 = 1/3" }],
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
