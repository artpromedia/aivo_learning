/**
 * Lingua (Language café) lesson templates.
 *
 * "Greetings in Spanish" is a full six-stage script authored to the Language
 * café shell archetype (`specs/02-TUTOR-SHELLS.md`): listen-say-match loops,
 * every Spanish word paired with its meaning, and speak steps with a tap
 * fallback. The ready-stage warm-up is the demo warm-up from the design
 * handoff (`lesson-data.js`) — that copy is final design intent and must not
 * be reworded casually.
 */
import type { LessonTemplate } from "../types.js";

export const LINGUA_TEMPLATES: LessonTemplate[] = [
  {
    id: "lingua.greetings-in-spanish.v1",
    tutorSlug: "lingua",
    version: 1,
    skillCode: "WL.SP.1",
    difficultyBand: "on_grade",
    lesson: {
      title: "Greetings in Spanish",
      objective: "Say hola, adiós and gracias at just the right moments.",
      why: "Three little Spanish words let you greet the whole world. ¡Vamos!",
      already: ["Saying hello and goodbye in English", "Copying sounds you hear"],
      byEnd: "You’ll say hola, adiós and gracias — and know exactly when to use each one.",
      skillCode: "WL.SP.1 — Spanish greetings",
      steps: [
        { id: "l1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "l2", stage: "ready", kind: "checkin",
          prompt: "Welcome to the language café! Have you heard any Spanish words before?",
          simplePrompt: "Have you heard Spanish words before?",
          choices: [{ t: "Yes — a few!", e: "😄" }, { t: "Maybe one or two", e: "🙂" }, { t: "Not yet", e: "🌱" }],
          hints: [],
          brainWhy: "Every answer is a good answer — it just helps me pick our first words.",
        },
        {
          id: "l3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: \"Hola\" means…",
          simplePrompt: "Tap what \"hola\" means.",
          choices: [{ t: "Hello", e: "👋", correct: true }, { t: "Goodbye", e: "🚪" }, { t: "Pizza", e: "🍕" }],
          reduced: [0, 1],
          hints: ["You say it when you MEET someone."],
          anotherWay: "Hola = hello. Try it: \"¡Hola, Lingua!\"",
          feedbackRight: "¡Perfecto! Hola = hello.",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "l4", stage: "learn", kind: "teach",
          title: "Three café words",
          prompt: "Here are today’s three little words. Pull up a chair and listen first.",
          vocab: ["hola — hello", "adiós — goodbye", "gracias — thank you"],
          chunks: [
            "\"Hola\" means hello. Say it when someone arrives: OH-la. \"¡Hola!\"",
            "\"Adiós\" means goodbye. Say it when someone leaves: ah-dee-OHS. \"¡Adiós!\"",
            "\"Gracias\" means thank you. A friend hands you a warm taco — \"¡gracias!\" GRAH-see-ahs.",
          ],
          visual: { type: "scene", emoji: "☕", caption: "The language café — hola, adiós, gracias" },
          readAloud:
            "Hola means hello. Adiós means goodbye. Gracias means thank you. Three little words — and you can use them today.",
          hints: [],
          brainWhy: "We listen first, then speak — that’s how the café works.",
        },
        {
          id: "l5", stage: "guided", kind: "guided",
          prompt:
            "Let’s match one together. I’ll start: \"hola\" is for when someone ARRIVES — it means hello. Your turn: what does \"adiós\" mean?",
          simplePrompt: "\"Adiós\" means…",
          choices: [{ t: "Goodbye", e: "🚪", correct: true }, { t: "Hello", e: "👋" }, { t: "Thank you", e: "🙏" }],
          reduced: [0, 1],
          hints: ["You say \"adiós\" when someone LEAVES.", "Arriving is hola. Leaving is…"],
          anotherWay: "Think of a door: \"hola\" when it opens, \"adiós\" when it closes.",
          feedbackRight: "¡Sí! Adiós = goodbye. You matched it!",
          masteryDelta: 8,
          brainWhy: "We match one together before you try one on your own.",
        },
        {
          id: "l6", stage: "practice", kind: "speak",
          prompt: "Time to speak! I’ll go first… \"¡Hola, Lingua!\" Your turn — press the big button and say \"¡Hola, Lingua!\"",
          simplePrompt: "Press the button and say \"¡Hola, Lingua!\"",
          micSeed: "hola",
          micLabel: "Press and say ¡Hola!",
          hints: ["Hola sounds like OH-la. Nice and slow is perfect."],
          anotherWay: "Not a talking moment? No problem — tap the words \"¡Hola, Lingua!\" instead. It still counts.",
          feedbackRight: "¡Hola to you too! Your first Spanish hello is out in the world.",
          masteryDelta: 10,
          brainWhy: "Saying a word out loud helps it stick — and any way you answer counts.",
        },
        {
          id: "l7", stage: "practice", kind: "mcq",
          prompt: "Your turn: a friend at the café hands you a warm taco. What do you say?",
          simplePrompt: "A friend hands you a taco. What do you say?",
          visual: { type: "scene", emoji: "🌮", caption: "A warm taco, just for you" },
          choices: [{ t: "¡Gracias!", e: "🙏", correct: true }, { t: "¡Adiós!", e: "🚪" }, { t: "¡Hola!", e: "👋" }],
          reduced: [0, 1],
          hints: ["Someone GAVE you something. Which word says thank you?", "GRAH-see-ahs — the thank-you word."],
          anotherWay: "Gift → gracias. They both start with G — that’s your clue!",
          feedbackRight: "¡Gracias! Perfect manners in two languages.",
          masteryDelta: 10,
          brainWhy: "This is the exact café moment where gracias belongs.",
        },
        {
          id: "l8", stage: "show", kind: "mcq",
          prompt: "Show what you know: your friend waves and heads out the café door. What do you say?",
          simplePrompt: "Your friend is leaving. What do you say?",
          noHintPenalty: true,
          choices: [{ t: "¡Adiós!", e: "🚪", correct: true }, { t: "¡Gracias!", e: "🙏" }, { t: "¡Hola!", e: "👋" }],
          reduced: [0, 1],
          hints: ["Leaving time — which word waves goodbye?"],
          anotherWay: "Door opens, someone arrives: hola. Door closes, someone leaves: adiós.",
          feedbackRight: "¡Adiós! You picked the leaving word — strong work.",
          masteryDelta: 12,
          isCheck: true,
        },
        {
          id: "l9", stage: "reflect", kind: "reflect",
          prompt: "What helped you most today?",
          choices: [
            { t: "Hearing the words first", e: "👂" },
            { t: "Saying it out loud", e: "🗣️" },
            { t: "The café pictures", e: "☕" },
            { t: "Matching word to meaning", e: "🧩" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "l10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: \"gracias\" means…",
          simplePrompt: "\"Gracias\" means…",
          choices: [{ t: "Thank you", correct: true }, { t: "Hello" }, { t: "Goodbye" }],
          reduced: [0, 1],
          hints: ["You say it when someone hands you something."],
          anotherWay: "Taco arrives → \"¡gracias!\" Gift and gracias both start with G.",
          feedbackRight: "Exit ticket: ¡perfecto! Adiós — see you at the café next time.",
          masteryDelta: 6,
        },
      ],
      nextUp: "¿Cómo estás? — asking how someone feels",
      homeworkTie: "Practice card: say ¡hola! and gracias to a grown-up tonight.",
    },
  },
];
