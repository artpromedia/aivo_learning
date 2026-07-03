/**
 * Pixel (Code studio) lesson templates.
 *
 * "Putting steps in order" is the production-quality deep script from the
 * design handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is
 * final design intent and must not be reworded casually. The handoff's six
 * steps skip the "show" stage, so the solo-build check (p5, isCheck) moves to
 * "show" and one additive practice step (p4b, predict-the-output — a Pixel
 * activity named in specs/02) fills the practice stage. All handoff strings
 * are verbatim.
 */
import type { LessonTemplate } from "../types.js";

export const PIXEL_TEMPLATES: LessonTemplate[] = [
  {
    id: "pixel.putting-steps-in-order.v1",
    tutorSlug: "pixel",
    version: 1,
    skillCode: "CS.K2.A",
    difficultyBand: "on_grade",
    lesson: {
      title: "Putting steps in order",
      objective: "Arrange code blocks so the cat does a trick.",
      why: "Computers only do EXACTLY what you say — in exactly your order.",
      already: ["Following 2-step directions"],
      byEnd: "You’ll sequence 3 blocks and run your first program.",
      skillCode: "CS.K2.A — Sequences",
      steps: [
        { id: "p1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "p2", stage: "ready", kind: "mcq",
          prompt: "Warm-up: a program is…",
          choices: [{ t: "A list of steps the computer follows", correct: true }, { t: "A TV show" }, { t: "A kind of snack" }],
          reduced: [0, 1],
          hints: ["Think: steps, in order, that a computer follows."],
          anotherWay: "A program is like a recipe — steps in order, no skipping!",
          feedbackRight: "Exactly — a list of steps in order!",
          brainWhy: "You’re great with routines. Coding is just routines for computers.",
        },
        {
          id: "p3", stage: "learn", kind: "teach",
          title: "Order matters",
          prompt: "Watch what happens when steps swap.",
          chunks: [
            "Put on socks, THEN shoes. Works great.",
            "Put on shoes, THEN socks?! Disaster. Same steps — wrong order.",
            "Computers are the same. Your blocks run top to bottom, one at a time.",
          ],
          visual: { type: "scene", emoji: "🧦", caption: "Socks → shoes. Never shoes → socks." },
          readAloud:
            "Order matters. Socks then shoes works. Shoes then socks is a disaster. Blocks run top to bottom, one at a time.",
          hints: [],
          brainWhy: "Short steps, then you build. Watching first works for you.",
        },
        {
          id: "p4", stage: "guided", kind: "order",
          prompt: "Build with me: make the cat walk to the fish and eat it. Tap the blocks in the right order.",
          simplePrompt: "Tap the blocks in order: walk, then eat.",
          items: [{ t: "walk to fish", e: "🚶" }, { t: "eat fish", e: "😋" }],
          answer: [0, 1],
          hints: ["Can the cat eat the fish before reaching it?"],
          anotherWay: "The cat can’t eat what it can’t reach — moving comes first.",
          feedbackRight: "Program complete! Walk, then eat. Watch it run! 🐱",
          runLine: "🐱 → → 🐟 → 😋",
          masteryDelta: 14,
        },
        // Additive practice step (the 6-step handoff script skips the practice
        // stage): predict-the-output is a named Pixel activity in specs/02.
        {
          id: "p4b", stage: "practice", kind: "mcq",
          prompt: "Predict the output: the blocks say jump, then spin. What does the cat do?",
          simplePrompt: "Blocks: jump, then spin. What happens?",
          choices: [
            { t: "Jumps first, then spins", e: "🐱", correct: true },
            { t: "Spins first, then jumps", e: "🌀" },
            { t: "Takes a nap", e: "😴" },
          ],
          reduced: [0, 1],
          hints: ["Blocks run top to bottom — which block is on top?"],
          anotherWay: "Read the blocks like a list: first line first, second line second.",
          feedbackRight: "You predicted it — top block runs first, every time!",
          runLine: "🐱 ⬆️ … 🌀",
          masteryDelta: 12,
          brainWhy: "Predicting before running is how programmers think ahead.",
        },
        {
          // Adjusted from the handoff (which marked p5 stage "practice"): the solo build IS the show-what-you-know check.
          id: "p5", stage: "show", kind: "order",
          prompt: "Solo build: make the cat wake up, stretch, and meow. Three blocks — tap them in order.",
          simplePrompt: "Tap in order: wake, stretch, meow.",
          items: [{ t: "stretch", e: "🙆" }, { t: "wake up", e: "🌅" }, { t: "meow", e: "🔊" }],
          answer: [1, 0, 2],
          hints: ["What has to happen before the cat can do anything?", "Wake up first. Then stretch. Then…"],
          anotherWay: "Think about YOUR morning: wake up → stretch → talk.",
          feedbackRight: "You’re programming! The cat did your morning routine.",
          runLine: "🌅 🐱 🙆 … meow! 🔊",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "p6", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: why did \"wake up\" have to be first?",
          choices: [
            { t: "The cat can’t do anything while asleep", correct: true },
            { t: "It’s the longest block" },
            { t: "Cats love mornings" },
          ],
          hints: ["What can a sleeping cat do? Nothing yet!"],
          anotherWay: "Every step needs the one before it. Sleeping cats can’t stretch.",
          feedbackRight: "Programmer brain: unlocked. 🎉",
          masteryDelta: 8,
        },
      ],
      nextUp: "Loops — making the cat dance 4 times",
      homeworkTie: null,
    },
  },
];
