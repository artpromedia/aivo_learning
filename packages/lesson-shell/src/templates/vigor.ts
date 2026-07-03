/**
 * Vigor (Movement mat) lesson templates.
 *
 * "Move & freeze" is authored to the Vigor shell archetype in
 * `specs/02-TUTOR-SHELLS.md`: every move names a seated variant inline, and
 * movement itself never has a failure state — only the game rules are checked.
 * The warm-up step is the design-handoff copy from `lesson-data.js`
 * (`shallowLesson` vigor entry) and must not be reworded casually.
 */
import type { LessonTemplate } from "../types.js";

export const VIGOR_TEMPLATES: LessonTemplate[] = [
  {
    id: "vigor.move-and-freeze.v1",
    tutorSlug: "vigor",
    version: 1,
    skillCode: "PE.K2.M1",
    difficultyBand: "on_grade",
    lesson: {
      title: "Move & freeze",
      objective: "Play move & freeze: move your body, stop it, and take one calm breath.",
      why: "Moving wakes up your body — and freezing shows your brain is the boss.",
      already: ["Wiggling, stretching and dancing", "Stopping when a game says stop"],
      byEnd: "You’ll move, freeze like a statue, and take one calm breath — standing or sitting.",
      skillCode: "PE.K2.M1 — Move & freeze (body control)",
      steps: [
        { id: "v1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "v2", stage: "ready", kind: "checkin",
          prompt: "Quick check-in first. How is your body feeling today?",
          simplePrompt: "How does your body feel today?",
          choices: [{ t: "Full of wiggles", e: "⚡" }, { t: "Kind of sleepy", e: "😴" }, { t: "Just right", e: "🙂" }],
          hints: [],
          brainWhy: "Every answer is a good one — it helps me pick the right amount of moving.",
        },
        {
          id: "v3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: Freeze dance rule: when the music stops, you…",
          simplePrompt: "When the music stops, what do you do?",
          choices: [{ t: "Freeze like a statue", e: "🗽", correct: true }, { t: "Run faster", e: "💨" }, { t: "Sit down", e: "🪑" }],
          reduced: [0, 1],
          hints: ["The game is called move & FREEZE."],
          anotherWay: "Music on = move. Music off = statue. That’s the whole game!",
          feedbackRight: "Statue mode: perfect. Your body listened to your brain!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "v4", stage: "learn", kind: "teach",
          title: "Your body listens to your brain",
          prompt: "Here’s the big idea for today.",
          vocab: ["freeze — stop your whole body and hold still", "statue — a stone person that never moves"],
          chunks: [
            "Your brain is the boss of your body. When your brain says GO, your body moves — arms, legs, even eyebrows!",
            "When your brain says FREEZE, everything stops. Try it: wiggle your arms — or wiggle just your fingers if you’re sitting — then hold still like a statue.",
            "Stopping is a real skill. Every time you freeze, your brain and body get better at working as a team.",
          ],
          visual: { type: "scene", emoji: "🏃", caption: "Brain says GO — brain says FREEZE" },
          readAloud:
            "Your brain is the boss of your body. When your brain says go, your body moves. When your brain says freeze, everything stops, like a statue. Stopping is a real skill, and you get better every time you try.",
          hints: [],
          brainWhy: "We try the idea with our bodies first — moving helps it stick.",
        },
        {
          id: "v5", stage: "guided", kind: "guided",
          prompt:
            "Let’s do one together. I’ll freeze first: feet still, hands still, face still — I’m a statue! Your turn to be the judge: which one shows a real freeze?",
          simplePrompt: "Which one shows a real freeze?",
          visual: { type: "scene", emoji: "🗽", caption: "Freeze check: what does a statue look like?" },
          choices: [
            { t: "Feet still but arms flapping", e: "👋" },
            { t: "Whole body still — hands, feet and face", e: "🧍", correct: true },
            { t: "Running in a circle", e: "🌀" },
          ],
          reduced: [0, 1],
          hints: ["A statue doesn’t move ANY part — not even hands.", "Which one has every part holding still?"],
          anotherWay: "Could a flapping-arm statue fool anyone? A real freeze means every part rests — and you can freeze sitting down too.",
          feedbackRight: "Yes! A real freeze is your whole body holding still — standing or sitting.",
          masteryDelta: 10,
          brainWhy: "We judge one together before you play the whole game.",
        },
        {
          id: "v6", stage: "practice", kind: "order",
          prompt:
            "Game time! The moves go: wiggle your arms — or just your fingers if you’re sitting — then freeze, then take one slow breath. Tap the cards in that order.",
          simplePrompt: "Tap in order: wiggle, freeze, breathe.",
          items: [
            { t: "Freeze like a statue", e: "🗽" },
            { t: "Wiggle your arms (or just your fingers)", e: "👐" },
            { t: "Take one slow breath", e: "🌬️" },
          ],
          answer: [1, 0, 2],
          hints: ["The game starts with moving. What comes first?", "Wiggle first. Then freeze. Then…"],
          anotherWay: "Say it like a chant: wiggle, wiggle… FREEZE… breeeathe. Move, stop, rest — in that order.",
          feedbackRight: "That’s the whole game — wiggle, freeze, breathe. Now play it with your body, your way!",
          masteryDelta: 12,
          brainWhy: "Putting the steps in order helps your body remember them.",
        },
        {
          id: "v7", stage: "practice", kind: "mcq",
          prompt: "Healthy-choice round: after lots of moving, your body feels thirsty. What helps it most?",
          simplePrompt: "After moving, what helps a thirsty body?",
          choices: [
            { t: "Holding your breath", e: "😤" },
            { t: "A big drink of water", e: "💧", correct: true },
            { t: "Never resting again", e: "🌀" },
          ],
          reduced: [1, 2],
          hints: ["Thirsty means your body wants a drink.", "Which one puts water back in your body?"],
          anotherWay: "Moving makes you sweat, and sweat is water leaving your body. A drink of water puts it right back!",
          feedbackRight: "Yes — water is your body’s favorite drink after moving!",
          masteryDelta: 10,
          brainWhy: "Strong bodies need moves AND healthy choices — that’s the Vigor way.",
        },
        {
          id: "v8", stage: "show", kind: "mcq",
          prompt:
            "Show what you know: the music stops in move & freeze, but your friend keeps dancing. What does a freeze champion do?",
          simplePrompt: "Music stops. What does a freeze champion do?",
          noHintPenalty: true,
          choices: [
            { t: "Hold my own freeze — still as a statue", e: "🗽", correct: true },
            { t: "Keep dancing too", e: "💃" },
            { t: "Shout at my friend", e: "📣" },
          ],
          reduced: [0, 1],
          hints: ["You’re the boss of YOUR body. What does your brain say when the music stops?"],
          anotherWay: "Eyes on your own statue! Music off means your body stops — standing tall or sitting, both count.",
          feedbackRight: "Champion freeze! You steered your own body — that’s real body control.",
          masteryDelta: 12,
          isCheck: true,
        },
        {
          id: "v9", stage: "reflect", kind: "reflect",
          prompt: "What was your favorite part of moving today?",
          choices: [
            { t: "The wiggling", e: "👐" },
            { t: "Freezing like a statue", e: "🗽" },
            { t: "The slow breath", e: "🌬️" },
            { t: "Doing it my own way", e: "⭐" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "v10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: in move & freeze, when does your body stop?",
          simplePrompt: "When does your body stop in move & freeze?",
          choices: [{ t: "When the music stops", correct: true }, { t: "Never — you keep moving forever" }],
          reduced: [0, 1],
          hints: ["Music on = move. Music off = …"],
          anotherWay: "The music is your brain’s helper: sound on, body on. Sound off, statue on!",
          feedbackRight: "Exit ticket: perfect. Strong body, happy brain — see you next time, mover!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Animal moves — hop, stomp and glide (or do them with your hands)",
      homeworkTie: null,
    },
  },
];
