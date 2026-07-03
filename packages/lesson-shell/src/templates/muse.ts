/**
 * Muse (Art studio) lesson templates.
 *
 * "Shapes become animals" is authored to the Art-studio shell archetype in
 * `specs/02-TUTOR-SHELLS.md`: Muse never grades creative work — the engine
 * runs it unscored and reflection replaces scoring. The warm-up step is the
 * design-handoff muse warm-up (`lesson-data.js` shallowLesson) verbatim and
 * must not be reworded. `correct` flags and mastery deltas mark structural
 * choices only so the shell can celebrate — the copy never says "wrong".
 */
import type { LessonTemplate } from "../types.js";

export const MUSE_TEMPLATES: LessonTemplate[] = [
  {
    id: "muse.shapes-become-animals.v1",
    tutorSlug: "muse",
    version: 1,
    skillCode: "ART.K2.C1",
    difficultyBand: "on_grade",
    lesson: {
      title: "Shapes become animals",
      objective: "Turn simple shapes into an animal drawing.",
      why: "There’s no wrong way to make art — and shapes make every drawing easy to start.",
      already: ["Drawing circles, squares and triangles", "Naming the shapes you see"],
      byEnd: "You’ll know the artist’s order and have your own shape-animal idea to draw.",
      skillCode: "ART.K2.C1 — Shapes become pictures",
      steps: [
        { id: "m1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "m2", stage: "ready", kind: "checkin",
          prompt: "The studio is open! How is your imagination feeling today?",
          simplePrompt: "How is your imagination today?",
          choices: [{ t: "Full of ideas", e: "💡" }, { t: "A little quiet", e: "🙂" }, { t: "Still waking up", e: "😌" }],
          hints: [],
          brainWhy: "Every answer is a good one. The studio is ready whenever you are.",
        },
        {
          id: "m3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: a circle plus two triangles on top makes a…",
          simplePrompt: "Circle + two triangles on top. What does it make?",
          choices: [{ t: "Cat face", e: "🐱", correct: true }, { t: "Rocket", e: "🚀" }, { t: "Mistake", e: "❌" }],
          reduced: [0, 1],
          hints: ["Triangles on a circle… like little ears."],
          anotherWay: "Circle = head, triangles = ears. Meow! Shapes become animals.",
          feedbackRight: "Shapes become animals — you’re seeing like an artist!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "m4", stage: "learn", kind: "teach",
          title: "Shapes hide inside every drawing",
          prompt: "Here’s the artist’s secret for today.",
          vocab: ["shape — a circle, square or triangle", "details — the small touches that make a drawing yours"],
          chunks: [
            "Look closely at any drawing — a cat, a truck, a dragon. Shapes are hiding inside every one.",
            "A circle can be a head. A triangle can be an ear, a wing, or a party hat.",
            "Artists start with the big shape, add small shapes, then add the details. That’s the whole secret!",
          ],
          visual: { type: "scene", emoji: "🎨", caption: "Big shapes first — the details come last" },
          readAloud:
            "Shapes hide inside every drawing. A circle can be a head. A triangle can be an ear or a wing. Artists start with the big shape, add small shapes, then add the details.",
          hints: [],
          brainWhy: "Seeing the secret first makes your own drawing feel easy.",
        },
        {
          id: "m5", stage: "guided", kind: "guided",
          prompt:
            "Let’s spot shapes together. I’ll go first: a snowman’s body is round — a big snowball on the bottom, smaller ones on top. Your turn: which shapes make a snowman?",
          simplePrompt: "Which shapes make a snowman?",
          visual: { type: "scene", emoji: "⛄", caption: "A snowman is hiding in the shapes" },
          choices: [{ t: "Three circles, stacked up", e: "⚪", correct: true }, { t: "Ten pointy triangles", e: "🔺" }, { t: "One long rectangle", e: "📏" }],
          reduced: [0, 1],
          hints: ["Look at a snowman’s body — is it round or pointy?", "Round bottom, round middle, round head. Which shape is round?"],
          anotherWay: "Roll three snowballs: big, medium, small. Stack them up — that’s three circles wearing a scarf!",
          feedbackRight: "You spotted it — a snowman is three circles all along!",
          masteryDelta: 8,
          brainWhy: "We spot shapes together before you build your own. That’s the plan every time.",
        },
        {
          id: "m6", stage: "practice", kind: "order",
          prompt: "Now the artist’s order. You’re drawing a cat. Tap the steps in the order an artist would do them.",
          simplePrompt: "Tap the drawing steps in order.",
          items: [{ t: "Add the small shapes", e: "🔺" }, { t: "Draw the big shape", e: "⭕" }, { t: "Add the details", e: "✨" }],
          answer: [1, 0, 2],
          hints: ["Which shape gives the whole drawing a place to live?", "Big shape first. Then the small shapes. Then…"],
          anotherWay: "Build it like a snowman: the big circle is the head, the little triangles are the ears, and the whiskers come last.",
          feedbackRight: "That’s the artist’s order — big shape, small shapes, details. Meow!",
          runLine: "⭕ → 🔺🔺 → ✨ = 🐱",
          masteryDelta: 12,
          brainWhy: "An order to follow makes a blank page feel friendly.",
        },
        {
          id: "m7", stage: "practice", kind: "speak",
          prompt: "Free-create time! If YOU could turn shapes into any animal, what would you make? Say or type your idea — every idea belongs in the studio.",
          simplePrompt: "What animal would you make from shapes?",
          micSeed: "I would draw a dog with circles",
          micLabel: "Tell me your idea",
          feedbackRight: "What an idea! That animal is yours — nobody else would have made it just like that.",
          masteryDelta: 10,
          hints: [],
          brainWhy: "Your own idea is the most important part of art. The shapes just help it out.",
        },
        {
          id: "m8", stage: "show", kind: "mcq",
          prompt: "Artist’s eye — just for fun, no pressure: you want to draw a bird. Which shape would you draw FIRST?",
          simplePrompt: "Drawing a bird — which shape comes first?",
          visual: { type: "scene", emoji: "🐦", caption: "A bird is waiting inside the shapes" },
          noHintPenalty: true,
          choices: [{ t: "A big circle for the body", e: "⭕", correct: true }, { t: "The tiny eye dots", e: "👀" }, { t: "Every feather, one by one", e: "🪶" }],
          reduced: [0, 1],
          hints: ["Remember the artist’s order — what comes first?"],
          anotherWay: "Details are the last stop. The big shape is the whole bird’s home — start there.",
          feedbackRight: "Artist’s eye confirmed — big shape first, every time!",
          masteryDelta: 12,
          isCheck: true,
          brainWhy: "You’ve been seeing like an artist all lesson — this is just a chance to notice it.",
        },
        {
          id: "m9", stage: "reflect", kind: "reflect",
          prompt: "Studio reflection: what part of making art felt best today?",
          choices: [
            { t: "Spotting the hidden shapes", e: "🔍" },
            { t: "Learning the artist’s order", e: "🪜" },
            { t: "Dreaming up my own animal", e: "💭" },
            { t: "All of it", e: "🎨" },
          ],
          reduced: [0, 2],
          hints: [],
        },
        {
          id: "m10", stage: "reflect", kind: "exit",
          prompt: "Your shape-animal idea is up on the studio wall. Want to draw it on real paper after this?",
          choices: [{ t: "Yes — I’ll draw it", e: "✏️", correct: true }, { t: "I’ll dream about it first", e: "💭", correct: true }],
          hints: ["Pick the one that sounds like you — both are artist answers."],
          anotherWay: "Some artists draw right away. Some let the idea grow overnight. Both are real artist moves.",
          feedbackRight: "Either way, that idea is yours forever. See you next time, artist!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Follow-along drawing: your shape animal, step by step",
      homeworkTie: null,
    },
  },
];
