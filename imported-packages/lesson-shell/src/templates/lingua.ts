/**
 * Lingua (Language café) lesson templates.
 *
 * "Greetings in Spanish" is a full six-stage script authored to the Language
 * café shell archetype (`specs/02-TUTOR-SHELLS.md`): listen-say-match loops,
 * every Spanish word paired with its meaning, and speak steps with a tap
 * fallback. The ready-stage warm-up is the demo warm-up from the design
 * handoff (`lesson-data.js`) — that copy is final design intent and must not
 * be reworded casually.
 *
 * "El gato bebe leche" (Phase 5) is the W2 §5.11 workbench lesson: the word
 * card (el gato · el GAH-toh · the cat), the say-it step (micSeed "El gato
 * bebe leche" — the speak path carries an always-available type/tap answer),
 * and the tap-to-build sentence as a Stage tile scene whose word chips speak
 * with the Spanish voice (`lang: "es"` + `targetVoice: "es-ES"`). The
 * design notes the prototype never word-checked the sentence; here the
 * scene's placement answer IS checked deterministically — a deliberate
 * production improvement. One honest limitation, recorded: the speak step's
 * "hear it" model line rides the shell read-aloud with no voice-locale
 * override (only Stage scenes carry `targetVoice`), so the modelled sentence
 * may play in the UI-locale voice.
 */
import { getSeedScene } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { LessonTemplate } from "../types.js";

/** A vetted seed, or a loud failure at import time (nova-band pattern). */
function workbenchScene(sceneId: string): SceneSpec {
  const scene = getSeedScene(sceneId);
  if (!scene) throw new Error(`lingua: seed scene "${sceneId}" is missing from the content pack`);
  return scene;
}

const CAT_DRINKS_MILK = workbenchScene("lingua-cat-drinks-milk");

export const LINGUA_TEMPLATES: LessonTemplate[] = [
  {
    id: "lingua.greetings-in-spanish.v1",
    tutorSlug: "lingua",
    version: 1,
    skillCode: "WL.SP.1",
    graphSkillIds: ["actfl.nl.com.greet", "actfl.world-languages.K.communication"],
    difficultyBand: "on_grade",
    gradeBand: "K-8",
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
          speechTarget: { lang: "es-ES" },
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
  {
    id: "lingua.cat-drinks-milk.v1",
    tutorSlug: "lingua",
    version: 1,
    skillCode: "WL.SP.2",
    graphSkillIds: ["actfl.world-languages.2.communication"],
    difficultyBand: "on_grade",
    gradeBand: "K-8",
    lesson: {
      title: "El gato bebe leche",
      objective: "Say and build the Spanish sentence “El gato bebe leche” — the cat drinks milk.",
      why: "One little sentence and you’re really speaking Spanish — who, does, what. ¡Vamos!",
      already: ["Saying hola and gracias", "Naming animals you know"],
      byEnd: "You’ll say a whole Spanish sentence out loud and build it word by word.",
      skillCode: "WL.SP.2 — Spanish · Unit 2: Animals",
      steps: [
        { id: "cm1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "cm2", stage: "ready", kind: "checkin",
          prompt: "Welcome back to the language café! Ready to meet today’s animal?",
          simplePrompt: "Ready to meet today’s animal?",
          choices: [{ t: "¡Sí! Let’s go", e: "😄" }, { t: "A little curious", e: "🙂" }, { t: "Just looking today", e: "🌱" }],
          hints: [],
          brainWhy: "Every answer is a good answer — the café is open either way.",
        },
        {
          id: "cm3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: “el gato” names an animal that purrs. Which one?",
          simplePrompt: "“El gato” is which animal?",
          choices: [{ t: "The cat", e: "🐱", correct: true }, { t: "The dog", e: "🐶" }, { t: "The duck", e: "🦆" }],
          reduced: [0, 1],
          hints: ["Say it out loud: el GAH-toh. It purrs and chases yarn."],
          anotherWay: "el gato = the cat. Try it: “el GAH-toh”.",
          feedbackRight: "¡Sí! El gato — the cat.",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "cm4", stage: "learn", kind: "teach",
          title: "Today’s word card",
          prompt: "Pull up a chair — here’s today’s word card. Listen first.",
          vocab: ["el gato — the cat", "bebe — drinks", "leche — milk"],
          chunks: [
            "“el gato” means the cat. Say it slowly: el GAH-toh.",
            "Cats DO things! “bebe” means drinks — BEH-beh. And “leche” means milk — LEH-cheh. 🏠 Home language hint: “leche = milk”.",
            "Put them together and you get a whole sentence: “El gato bebe leche” — The cat drinks milk. Who, does, what.",
          ],
          visual: { type: "scene", emoji: "🐱", caption: "el gato · el GAH-toh · the cat" },
          readAloud:
            "El gato means the cat. Bebe means drinks. Leche means milk. El gato bebe leche — the cat drinks milk. Who, does, what.",
          hints: [],
          brainWhy: "We listen first, then speak, then build — that’s how the café works.",
        },
        {
          id: "cm5", stage: "guided", kind: "guided",
          prompt:
            "Let’s line one up together. Spanish sentences walk the same road: WHO, then DOES, then WHAT. In “The cat drinks milk”, who is the sentence about?",
          simplePrompt: "Who is the sentence about?",
          choices: [{ t: "El gato — the cat", e: "🐱", correct: true }, { t: "La leche — the milk", e: "🥛" }, { t: "Bebe — drinks", e: "💧" }],
          reduced: [0, 1],
          hints: ["The sentence starts with WHO. Who does the drinking?", "Milk can’t drink and “drinks” is a doing word — so who’s left?"],
          anotherWay: "Worked example: 'El perro come pan' = the dog eats bread — same shape: who, does, what.",
          feedbackRight: "¡Sí! El gato leads the sentence — who comes first.",
          masteryDelta: 8,
          brainWhy: "We line one up together before you build your own. That’s the plan every time.",
        },
        {
          id: "cm6", stage: "practice", kind: "speak",
          prompt: "Time to say it! I’ll go first… “El gato bebe leche.” Your turn — say the whole sentence.",
          simplePrompt: "Say: “El gato bebe leche.”",
          micSeed: "El gato bebe leche",
          micLabel: "Say it: “El gato bebe leche.”",
          speechTarget: { lang: "es-ES" },
          hints: ["Listen once more: el GAH-toh BEH-beh LEH-cheh. Nice and slow is perfect."],
          anotherWay: "Not a talking moment? Tap the words instead — both count.",
          feedbackRight: "¡Muy bien dicho! Your first whole Spanish sentence is out in the world.",
          masteryDelta: 10,
          brainWhy: "Saying the whole sentence helps the shape stick — and any way you answer counts.",
        },
        {
          id: "cm7", stage: "practice", kind: "manipulate",
          prompt: "Now build it with the word chips: “The cat drinks milk.”",
          simplePrompt: "Build: El gato bebe leche.",
          scene: CAT_DRINKS_MILK,
          hints: [],
          feedbackRight: "¡Muy bien! Your sentence has all three parts: who, does, what.",
          masteryDelta: 12,
          brainWhy: "Building the sentence chip by chip lets your eyes and hands team up with your voice.",
        },
        {
          id: "cm8", stage: "show", kind: "mcq",
          prompt: "Show what you know: “El gato bebe leche” means…",
          simplePrompt: "What does “El gato bebe leche” mean?",
          noHintPenalty: true,
          choices: [
            { t: "The cat drinks milk", e: "🥛", correct: true },
            { t: "The cat eats bread", e: "🍞" },
            { t: "The dog drinks milk", e: "🐶" },
          ],
          reduced: [0, 1],
          hints: ["“Bebe” is drinks and “leche” is milk — 🏠 leche = milk."],
          anotherWay: "'El perro come pan' is the dog eats bread — so 'El gato bebe leche' must be the cat drinks milk.",
          feedbackRight: "¡Perfecto! Who, does, what — and you knew every part.",
          masteryDelta: 12,
          isCheck: true,
        },
        {
          id: "cm9", stage: "reflect", kind: "reflect",
          prompt: "What helped you most today?",
          choices: [
            { t: "Hearing the words first", e: "👂" },
            { t: "Saying the whole sentence", e: "🗣️" },
            { t: "Building it chip by chip", e: "🧩" },
            { t: "The home-language hints", e: "🏠" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "cm10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: “bebe” means…",
          simplePrompt: "“Bebe” means…",
          choices: [{ t: "Drinks", correct: true }, { t: "Milk" }, { t: "Cat" }],
          reduced: [0, 1],
          hints: ["'Drinks' in Spanish starts with 'b' — bebe."],
          anotherWay: "El gato BEBE leche — the cat DRINKS milk. The middle word is the doing word.",
          feedbackRight: "Exit ticket: ¡muy bien! El gato is proud of you. ¡Adiós!",
          masteryDelta: 6,
        },
      ],
      nextUp: "El perro come pan — the dog eats bread",
      homeworkTie: "Practice card: say “El gato bebe leche” to someone at home tonight.",
    },
  },
];
