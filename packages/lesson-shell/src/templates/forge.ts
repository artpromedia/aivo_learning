/**
 * Forge (Maker bench) lesson templates.
 *
 * "Build a strong bridge" is authored to the Forge shell archetype in
 * `specs/02-TUTOR-SHELLS.md`: a design → build → test → improve loop that
 * celebrates iteration ("sag = data!") — success is a better version, not a
 * right answer. The warm-up step carries the design-handoff copy from
 * `lesson-data.js` verbatim and must not be reworded.
 */
import type { LessonTemplate } from "../types.js";

export const FORGE_TEMPLATES: LessonTemplate[] = [
  {
    id: "forge.build-a-strong-bridge.v1",
    tutorSlug: "forge",
    version: 1,
    skillCode: "STEM.3.E1",
    difficultyBand: "on_grade",
    lesson: {
      title: "Build a strong bridge",
      objective: "Use the engineering loop to make a wobbly bridge strong.",
      why: "Every strong bridge started as a wobbly first try. Wobble is welcome here.",
      already: ["Folding paper", "Stacking and building with blocks"],
      byEnd: "You'll use the loop — design, build, test, improve — to make a bridge stronger.",
      skillCode: "STEM.3.E1 — Engineering design: test & improve",
      steps: [
        { id: "f1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "f2", stage: "ready", kind: "checkin",
          prompt: "Builder check-in first: how does making things feel today?",
          simplePrompt: "How does building feel today?",
          choices: [{ t: "Ready to build", e: "🔨" }, { t: "A little wobbly", e: "😬" }, { t: "Not sure yet", e: "🤔" }],
          hints: [],
          brainWhy: "Wobbly is welcome at the maker bench. Every build starts somewhere.",
        },
        {
          id: "f3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: Your paper bridge sags in the middle. A real engineer would…",
          simplePrompt: "Your bridge sags. What would an engineer do?",
          choices: [
            { t: "Test a new fold and try again", e: "🔁", correct: true },
            { t: "Give up", e: "🚫" },
            { t: "Blame the paper", e: "📄" },
          ],
          reduced: [0, 1],
          hints: ["Engineers expect the first try to wobble."],
          anotherWay: "Sag = data! Fold a triangle rib underneath and test again.",
          feedbackRight: "Test, tweak, retry — that's real engineering!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you've seen before.",
        },
        {
          id: "f4", stage: "learn", kind: "teach",
          title: "Triangles are strong shapes",
          prompt: "Time for the builder's secret.",
          vocab: ["engineer — a person who designs, builds and tests things", "test — trying your build to see what it can do"],
          chunks: [
            "Push on a square and it leans over into a droopy diamond. Squares wobble.",
            "Push on a triangle and it keeps its shape. Its three sides hold each other up.",
            "That's why real bridges are full of triangles — engineers use them to make weak spots strong!",
          ],
          visual: { type: "scene", emoji: "🌉", caption: "Look close — real bridges are full of triangles" },
          readAloud:
            "Push on a square and it wobbles into a droopy diamond. Push on a triangle and it keeps its shape. That's why real bridges are full of triangles.",
          hints: [],
          brainWhy: "Watch first, then build — that's how the maker bench works.",
        },
        {
          id: "f5", stage: "guided", kind: "guided",
          prompt:
            "Let's run a shape test together. I'll push on the square first — whoa, it leans sideways! Your turn: push on each shape in your mind. Which one keeps its shape?",
          simplePrompt: "Which shape stays strong when you push it?",
          visual: { type: "scene", emoji: "🔺", caption: "The push test: which shape holds?" },
          choices: [{ t: "The square", e: "🟥" }, { t: "The triangle", e: "🔺", correct: true }, { t: "The circle", e: "⚪" }],
          reduced: [0, 1],
          hints: ["The square leaned when I pushed it. Cross it off!", "Which shape has three sides that hold each other up?"],
          anotherWay:
            "Make a triangle with your fingers and press down on the top. It doesn't squish — every side gets help from the other two.",
          feedbackRight: "The triangle wins the push test! Engineers use it everywhere.",
          masteryDelta: 10,
          brainWhy: "We test one together before you build solo — that's the bench rule.",
        },
        {
          id: "f6", stage: "practice", kind: "order",
          prompt: "Your turn at the bench: put the engineering loop in order. Tap the steps the way a real engineer works.",
          simplePrompt: "Tap in order: design, build, test, improve.",
          items: [{ t: "test it", e: "🔍" }, { t: "design it", e: "✏️" }, { t: "improve it", e: "🔁" }, { t: "build it", e: "🔨" }],
          answer: [1, 3, 0, 2],
          hints: [
            "Engineers draw a plan before they touch the paper.",
            "You can't test something that isn't built yet.",
            "Testing shows you what to fix — improving comes last.",
          ],
          anotherWay:
            "Think of your paper bridge: draw it, fold it, load it with coins, then fix the saggy spot. Design, build, test, improve.",
          feedbackRight: "That's the loop! Design, build, test, improve — around and around until it's strong.",
          runLine: "✏️ → 🔨 → 🔍 → 🔁 … version 2 is stronger!",
          masteryDelta: 12,
          brainWhy: "This loop is the whole secret of the maker bench. Every project uses it.",
        },
        {
          id: "f7", stage: "practice", kind: "mcq",
          prompt: "Improve it: your paper bridge held 5 coins, then the middle started to sag. Which fix uses the builder's secret?",
          simplePrompt: "The middle sags. Which fix adds a strong shape?",
          visual: { type: "scene", emoji: "🪙", caption: "Coin 5 goes on… and the middle starts to sag" },
          choices: [
            { t: "Take the coins off and never test again", e: "🚫" },
            { t: "Fold a triangle rib under the middle", e: "🔺", correct: true },
            { t: "Ask the paper to try harder", e: "🗣️" },
          ],
          reduced: [0, 1],
          hints: ["Which shape won the push test?", "The sag is in the middle — put your strong shape right under it."],
          anotherWay: "Sag = data! The bridge just showed you its weak spot. A triangle rib braces the middle so it can't droop.",
          feedbackRight: "Version 2 unlocked! A triangle rib turns a saggy middle into a strong one.",
          masteryDelta: 12,
          brainWhy: "Sag isn't a fail — it's your bridge handing you a clue.",
        },
        {
          id: "f8", stage: "show", kind: "mcq",
          prompt: "Show what you know: a builder's tower leans after its first test. What would a real engineer do next?",
          simplePrompt: "The tower leans. What does an engineer do next?",
          noHintPenalty: true,
          choices: [
            { t: "Look at the lean, add a triangle brace, test again", e: "🔺", correct: true },
            { t: "Knock it down and quit", e: "🚫" },
            { t: "Hide it so no one sees", e: "🙈" },
          ],
          reduced: [0, 1],
          hints: ["The lean is a clue. What is it pointing to?"],
          anotherWay: "Wobble is welcome — it shows you the weak spot. Brace it and run the loop again.",
          feedbackRight: "That's engineer thinking — the lean was data, and you used it!",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "f9", stage: "reflect", kind: "reflect",
          prompt: "What was your favorite part of the maker bench today?",
          choices: [
            { t: "The shape push test", e: "🔺" },
            { t: "Ordering the loop", e: "🔁" },
            { t: "Fixing the saggy bridge", e: "🌉" },
            { t: "The hints", e: "💡" },
          ],
          reduced: [0, 2],
          hints: [],
        },
        {
          id: "f10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: your very first build wobbles. What does the wobble mean?",
          simplePrompt: "Your build wobbles. What does that mean?",
          choices: [
            { t: "It's time to give up", e: "🚫" },
            { t: "It's data — test and improve!", e: "🔍", correct: true },
            { t: "The paper is bad", e: "📄" },
          ],
          reduced: [0, 1],
          hints: ["Remember the bench rule: sag = data. So wobble = …?"],
          anotherWay: "Every strong bridge started as a wobbly version 1. The wobble points at what to improve next.",
          feedbackRight: "Exit ticket: nailed it. Go build version 2, engineer!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Build a tower that doesn't tip",
      homeworkTie: "Home build: lay paper across two books and test your bridge with coins.",
    },
  },
];
