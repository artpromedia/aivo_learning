/**
 * Sage (Reading room) lesson templates.
 *
 * "Words & their meanings" is the production-quality deep script from the
 * design handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is
 * final design intent and must not be reworded casually.
 */
import type { LessonTemplate } from "../types.js";

export const SAGE_TEMPLATES: LessonTemplate[] = [
  {
    id: "sage.words-and-their-meanings.v1",
    tutorSlug: "sage",
    version: 1,
    skillCode: "ELA.3.R.7",
    difficultyBand: "on_grade",
    lesson: {
      title: "Words & their meanings",
      objective: "Use context clues to figure out new words.",
      why: "When you can unlock new words yourself, every book gets easier.",
      already: ["Reading Grade 3 sentences", "Retelling a story"],
      byEnd: "You’ll use clues in a sentence to figure out a word you’ve never seen.",
      skillCode: "ELA.3.R.7 — Context clues",
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "s2", stage: "ready", kind: "mcq",
          prompt: "Warm-up: which picture matches the word \"enormous\"?",
          simplePrompt: "Tap the picture for \"enormous\".",
          visual: { type: "scene", emoji: "📖", caption: "Word of the day: enormous" },
          choices: [{ t: "A tiny mouse", e: "🐭" }, { t: "A huge elephant", e: "🐘", correct: true }, { t: "A red apple", e: "🍎" }],
          reduced: [0, 1],
          hints: ["\"Enormous\" means really, really big.", "Which animal is really big?"],
          anotherWay: "Enormous = e-NOR-mous = HUGE. Bigger than big!",
          feedbackRight: "Yes — enormous means huge!",
          brainWhy: "You remembered \"gigantic\" last week. \"Enormous\" is its cousin.",
        },
        {
          id: "s3", stage: "learn", kind: "teach",
          title: "Words leave clues",
          prompt: "Authors hide hints about hard words right in the sentence.",
          vocab: ["context — the words around a word", "clue — a hint that helps you"],
          chunks: [
            "When you meet a word you don’t know, don’t stop — look around it.",
            "The other words in the sentence are clues. They point to the meaning.",
            "Read: \"The pumpkin was colossal — it barely fit in the wagon!\" The clue is \"barely fit\". Colossal must mean HUGE.",
          ],
          visual: {
            type: "sentence",
            words: ["The", "pumpkin", "was", "colossal", "—", "it", "barely", "fit", "in", "the", "wagon!"],
            hot: [3],
            clue: [6, 7],
          },
          readAloud:
            "When you meet a word you don’t know, look around it. The other words are clues. The pumpkin was colossal — it barely fit in the wagon. Barely fit tells us colossal means huge.",
          hints: [],
          brainWhy: "This story uses words from the pumpkin book you finished.",
        },
        {
          id: "s4", stage: "guided", kind: "guided",
          prompt:
            "Together now. \"Maya was famished, so she ate two whole sandwiches.\" I’ll find the clue: \"ate two whole sandwiches.\" Your turn — what does famished mean?",
          simplePrompt: "She ate two sandwiches. What does \"famished\" mean?",
          visual: {
            type: "sentence",
            words: ["Maya", "was", "famished,", "so", "she", "ate", "two", "whole", "sandwiches."],
            hot: [2],
            clue: [5, 6, 7, 8],
          },
          choices: [{ t: "Very hungry", correct: true }, { t: "Very sleepy" }, { t: "Very fast" }],
          reduced: [0, 1],
          hints: ["Why would someone eat TWO sandwiches?", "If you eat a lot, you must have been very…"],
          anotherWay: "Famished sounds like \"famine\" — no food! So famished = super hungry.",
          feedbackRight: "You used the clue like a detective. Famished = very hungry!",
          brainWhy: "We solve one together before you fly solo.",
        },
        {
          id: "s5", stage: "practice", kind: "mcq",
          prompt: "\"The gigantic wave crashed over the whole boat.\" What does gigantic mean?",
          simplePrompt: "What does \"gigantic\" mean?",
          visual: {
            type: "sentence",
            words: ["The", "gigantic", "wave", "crashed", "over", "the", "whole", "boat."],
            hot: [1],
            clue: [4, 5, 6, 7],
          },
          choices: [{ t: "Very big", correct: true }, { t: "Very cold" }, { t: "Very blue" }],
          reduced: [0, 1],
          hints: ["The wave went over the WHOLE boat. What size wave does that?", "Only a really big wave covers a whole boat."],
          anotherWay: "Gigantic has \"giant\" hiding inside it. A giant is…?",
          feedbackRight: "Clue found: \"over the whole boat\" = very big!",
          masteryDelta: 10,
        },
        {
          id: "s6", stage: "practice", kind: "speak",
          prompt: "Use it yourself! Say or type a sentence with the word \"enormous\".",
          simplePrompt: "Say a sentence with \"enormous\".",
          micSeed: "My dog made an enormous mess in the kitchen.",
          feedbackRight: "Beautiful sentence — \"enormous\" is officially yours now!",
          masteryDelta: 10,
          hints: [],
          brainWhy: "Using a word is how it moves into YOUR vocabulary.",
        },
        {
          id: "s7", stage: "show", kind: "mcq",
          prompt: "Show what you know: \"The soup was scalding, so Leo waited for it to cool.\" Scalding means…",
          simplePrompt: "Leo waited for the soup to cool. \"Scalding\" means…",
          visual: {
            type: "sentence",
            words: ["The", "soup", "was", "scalding,", "so", "Leo", "waited", "for", "it", "to", "cool."],
            hot: [3],
            clue: [6, 9, 10],
          },
          noHintPenalty: true,
          choices: [{ t: "Very hot", correct: true }, { t: "Very salty" }, { t: "Very old" }],
          reduced: [0, 1],
          hints: ["Why would Leo wait for it to cool?"],
          anotherWay: "You only wait for soup to cool if it’s too HOT to eat.",
          feedbackRight: "Detective work complete — scalding = very hot!",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "s8", stage: "reflect", kind: "reflect",
          prompt: "Which clue-finding trick will you use next time you read?",
          choices: [
            { t: "Look at nearby words", e: "🔍" },
            { t: "Find a hidden word inside", e: "🧩" },
            { t: "Picture the sentence", e: "🖼️" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "s9", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: \"context clues\" are…",
          choices: [
            { t: "Words around a hard word that hint at its meaning", correct: true },
            { t: "The pictures on the cover" },
            { t: "The page numbers" },
          ],
          hints: ["Context = the words AROUND a word."],
          anotherWay: "Clues in the sentence itself — like detective hints hiding in plain sight.",
          feedbackRight: "Exit ticket: perfect. Happy reading, word detective!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Prefixes that change meaning (un-, re-)",
      homeworkTie: "Reading log: find one new word and its clue tonight.",
    },
  },
];
