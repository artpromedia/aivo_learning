/**
 * Echo (Voice room) lesson templates.
 *
 * "The S sound" is the production-quality deep script from the design
 * handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is final
 * design intent and must not be reworded casually.
 */
import type { LessonTemplate } from "../types.js";

export const ECHO_TEMPLATES: LessonTemplate[] = [
  {
    id: "echo.the-s-sound.v1",
    tutorSlug: "echo",
    version: 1,
    skillCode: "SLP.2.s-initial",
    graphSkillIds: ["asha.early.artic.initial"],
    difficultyBand: "on_grade",
    gradeBand: "K-2",
    lesson: {
      title: "The S sound",
      objective: "Say the S sound clearly at the start of words.",
      why: "S starts so many words you love — sun, star, smile.",
      already: ["Making the S sound in play"],
      byEnd: "You'll say three S-words clearly, at your own speed.",
      skillCode: "SLP goal 2 — /s/ initial position",
      steps: [
        { id: "e1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "e2", stage: "ready", kind: "checkin",
          prompt: "Hi! How is your voice feeling today?",
          choices: [{ t: "Ready", e: "😄" }, { t: "A little quiet", e: "🙂" }, { t: "Not sure", e: "😌" }],
          hints: [],
          brainWhy: "Whatever you pick is okay. We go at YOUR speed.",
        },
        {
          id: "e3", stage: "learn", kind: "teach",
          title: "The snake sound",
          prompt: "S sounds like a friendly snake: ssss.",
          chunks: [
            "Watch my mouth: teeth almost together, lips in a smile.",
            "Air slides out slowly over your tongue: ssssss.",
            "Try it quietly with me first. No rush: ssssss.",
          ],
          visual: { type: "scene", emoji: "🐍", caption: "ssss — like a friendly snake" },
          readAloud: "S sounds like a friendly snake. Teeth almost together, lips in a smile. Air slides out slowly: ssssss.",
          hints: [],
          brainWhy: "I always show you first. You never have to go first.",
        },
        {
          id: "e4", stage: "guided", kind: "speak",
          prompt: "Say it with me: \"sun\". I'll go first… sun. Your turn — press the big button and say \"sun\".",
          micSeed: "sun",
          micLabel: "Press and say \"sun\"",
          // W2 §5.6 mouth cue. The tip repeats e3's teach chunks word for word
          // ("teeth almost together, lips in a smile" / "air slides out
          // slowly") so the cue and the teaching never drift apart — and so a
          // learner who cannot hear the modelled audio still gets the
          // placement, which is the whole of articulation practice.
          mouthCue: { glyph: "👄", sound: "s", tip: "Teeth almost together, lips in a smile — air slides out slowly." },
          feedbackRight: "I heard your S — smooth like a snake! 🌟",
          masteryDelta: 12,
          hints: [],
          brainWhy: "One word at a time. That's the whole job right now.",
        },
        {
          id: "e5", stage: "practice", kind: "speak",
          prompt: "You choose the next word: star ⭐ or soup 🍜. Press the button and say it.",
          micSeed: "star",
          micLabel: "Say your word",
          mouthCue: { glyph: "👄", sound: "s", tip: "Teeth almost together, lips in a smile — air slides out slowly." },
          feedbackRight: "Beautiful S! Your snake sound is getting stronger.",
          masteryDelta: 12,
          hints: [],
        },
        {
          id: "e6", stage: "show", kind: "mcq",
          prompt: "Which words start with your S sound? Tap all you hear it in… well, tap the one that starts with S!",
          simplePrompt: "Tap the word that starts with S.",
          choices: [{ t: "Sock", e: "🧦", correct: true }, { t: "Ball", e: "⚽" }],
          hints: ["Say them slowly. Which one starts with ssss?"],
          anotherWay: "Ssss-ock. B-all. Hear the snake at the start of one?",
          feedbackRight: "Yes — sock starts with S!",
          masteryDelta: 10,
          isCheck: true,
        },
        {
          id: "e7", stage: "reflect", kind: "exit",
          prompt: "You practiced S three times today. How does your voice feel now?",
          choices: [{ t: "Proud", e: "😄" }, { t: "Okay", e: "🙂" }, { t: "Tired", e: "😌" }],
          hints: [],
          feedbackRight: "Thank you for telling me. Your voice did great work today. 💗",
        },
      ],
      nextUp: "S in the middle of words (dinosaur!)",
      homeworkTie: "Practice card: say \"sun, star, soup\" to a grown-up tonight.",
    },
  },
];
