/**
 * Sage (Reading room) lesson templates.
 *
 * "Words & their meanings" is the production-quality deep script from the
 * design handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is
 * final design intent and must not be reworded casually. Its sentence-level
 * `hot`/`clue` visuals ARE the pedagogy of that lesson (context clues), so it
 * is never converted to a passage.
 *
 * "Reading for meaning" is the redesign's reading workbench (W2 §5.2): a
 * continuous passage with the narrator-follow highlight and a reading mode,
 * glossed words, and a free-response comprehension question. Its passage,
 * glossed terms, question and hint ladder are the design's authored copy.
 */
import type { LessonTemplate, StepVisual } from "../types.js";

/**
 * The design's authored passage (W2 §5.2), verbatim. `narrated` marks the
 * sentence the design highlights — the highlight says where the reading voice
 * is, so it stays on the sentence the lesson actually authored as narrated
 * rather than implying live word-tracking of audio nobody is playing. Shared
 * by the read-together, spot-the-signal and answer-it steps so the learner
 * keeps ONE story on screen while the questions get harder.
 */
const FOX_PASSAGE: StepVisual = {
  type: "passage",
  sentences: [
    "The fox waited by the river until the moon rose.",
    "She was patient, because patience had fed her before.",
  ],
  narrated: [0],
  terms: [
    { term: "patient", gloss: "Waiting calmly, even when the waiting is long." },
    { term: "rose (the moon)", gloss: "Came up. When the moon rose, it climbed into the sky." },
    { term: "fed", gloss: "Gave food. Patience had fed her — waiting got her a meal before." },
  ],
};

/** A second short story for the show-what-you-know check: same job, new text. */
const CAT_PASSAGE: StepVisual = {
  type: "passage",
  sentences: [
    "The cat sat by the door all afternoon.",
    "He was hopeful, because the door had opened for him before.",
  ],
  narrated: [0],
  terms: [{ term: "hopeful", gloss: "Believing the good thing might happen." }],
};

export const SAGE_TEMPLATES: LessonTemplate[] = [
  {
    id: "sage.words-and-their-meanings.v1",
    tutorSlug: "sage",
    version: 1,
    skillCode: "ELA.3.R.7",
    graphSkillIds: ["ccss-ela.3.RI.7"],
    difficultyBand: "on_grade",
    gradeBand: "3",
    lesson: {
      title: "Words & their meanings",
      objective: "Use context clues to figure out new words.",
      why: "When you can unlock new words yourself, every book gets easier.",
      already: ["Reading short sentences", "Retelling a story"],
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
          id: "s5b", stage: "practice", kind: "order",
          prompt: "Be a word detective: tap the steps in order.",
          simplePrompt: "Detective steps, in order.",
          items: [{ t: "Guess what the word means" }, { t: "Find the clue words nearby" }, { t: "Read the whole sentence" }, { t: "Check your guess in the sentence" }],
          answer: [2,  1,  0,  3],
          hints: ["Start by reading everything around the word.", "Read, find the clue, guess, then check."],
          feedbackRight: "Read, clue, guess, check. That is how detectives solve new words.",
          masteryDelta: 10,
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
  {
    id: "sage.reading-for-meaning.v1",
    tutorSlug: "sage",
    version: 1,
    skillCode: "ELA.3.R.1",
    graphSkillIds: ["ccss-ela.3.RL.2"],
    difficultyBand: "on_grade",
    gradeBand: "3",
    lesson: {
      title: "Reading for meaning",
      objective: "Find the reason a character does something — right there in the text.",
      why: "“Why did they do that?” is the question every book asks you. The answer is usually written down.",
      already: ["Reading a short story on your own", "Telling what happened first, next, last"],
      byEnd: "You’ll read a short story and say — in your own words — why the fox waited.",
      skillCode: "ELA.3.R.1 — Reasons in the text",
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "s2", stage: "ready", kind: "mcq",
          prompt: "Warm-up before we read: which one shows someone being patient?",
          simplePrompt: "Tap the one that shows being patient.",
          visual: { type: "scene", emoji: "🦊", caption: "Tonight’s story: a fox, a river, and the moon" },
          choices: [
            { t: "Waiting quietly for your turn", e: "⏳", correct: true },
            { t: "Pushing to go first", e: "🏃" },
            { t: "Giving up right away", e: "🙈" },
          ],
          reduced: [0, 1],
          hints: ["Patient people wait calmly, even when it takes a while."],
          anotherWay: "Patient = waiting without getting upset. Like waiting for cookies to finish baking.",
          feedbackRight: "That’s patience — waiting calmly. Keep it in your pocket; you’ll meet it in the story.",
          brainWhy: "One word from tonight’s story, warmed up before you meet it in print.",
        },
        {
          id: "s3", stage: "learn", kind: "teach",
          title: "The reason hides in the story",
          prompt: "When a story tells you WHY, it leaves a signal word behind.",
          vocab: [
            "because — the word that points to a reason",
            "reason — the why behind what someone does",
          ],
          chunks: [
            "Stories are full of “why”. Why did she wait? Why did he pack boots?",
            "The biggest signal word is because. It points straight at the reason, like an arrow.",
            "Read: “Ben packed his boots, because the trail was muddy.” Why boots? Because — the trail was muddy. The reason was right there.",
          ],
          visual: {
            type: "sentence",
            words: ["Ben", "packed", "his", "boots,", "because", "the", "trail", "was", "muddy."],
            hot: [4],
            clue: [5, 6, 7, 8],
          },
          readAloud:
            "Stories are full of why. The biggest signal word is because — it points straight at the reason. Ben packed his boots, because the trail was muddy. Why boots? Because the trail was muddy.",
          hints: [],
          brainWhy: "One idea at a time, then we take it straight to tonight’s story.",
        },
        {
          id: "s4", stage: "guided", kind: "guided",
          prompt:
            "Here’s tonight’s story — the highlight shows the sentence I’m reading with you. Easy part first: what was the fox waiting for?",
          simplePrompt: "What was the fox waiting for?",
          visual: FOX_PASSAGE,
          choices: [
            { t: "The moon to come up", correct: true },
            { t: "The sun to come up" },
            { t: "A boat on the river" },
          ],
          reduced: [0, 1],
          hints: [
            "Read the first sentence again — it says “until”.",
            "“Until the moon rose” — rose means came up.",
          ],
          anotherWay: "“Until the moon rose” = she stopped waiting the moment the moon came up into the sky.",
          feedbackRight: "Right there in sentence one. Now for the harder question — the why.",
          brainWhy: "We read it together first, so the words are familiar before the big question.",
        },
        {
          id: "s5", stage: "practice", kind: "mcq",
          prompt: "Which word in this story points at the reason?",
          simplePrompt: "Which word points at the reason?",
          visual: FOX_PASSAGE,
          choices: [{ t: "because", correct: true }, { t: "until" }, { t: "river" }],
          reduced: [0, 1],
          hints: [
            "Look at sentence two. One word in it is a signal word.",
            "A signal word is the one that points at a why.",
          ],
          anotherWay: "“She was patient, BECAUSE patience had fed her before.” Cover up because — the reason stops being a reason.",
          feedbackRight: "You spotted the signal. Because always points at the reason.",
          masteryDelta: 10,
        },
        {
          id: "s6", stage: "practice", kind: "speak",
          prompt: "Read the story, then answer in your own words. Why did the fox wait?",
          simplePrompt: "Why did the fox wait by the river?",
          visual: FOX_PASSAGE,
          micLabel: "Why did the fox wait?",
          micSeed: "Because being patient helped her catch food before.",
          hints: [
            "Restate it: what was the fox doing, and when did she stop?",
            "You know: she waited until the moon rose.",
            "The second sentence tells you WHY. Read it once more.",
          ],
          anotherWay:
            "Similar example: “He trained daily because practice had won him races” — the “because” holds the why.",
          feedbackRight: "You found the “because” in the text and said it your way. Strong reading.",
          masteryDelta: 10,
          brainWhy: "Saying it in your own words is how reading turns into thinking.",
        },
        {
          id: "s5b", stage: "practice", kind: "order",
          prompt: "Answer a why question: tap the steps in order.",
          simplePrompt: "Steps for a why question.",
          items: [{ t: "Say the reason in your own words" }, { t: "Find the signal word because" }, { t: "Read the sentence again" }],
          answer: [2,  1,  0],
          hints: ["Go back to the story first.", "Read again, find because, then say the reason."],
          feedbackRight: "Read, find the signal, say the reason. That is how readers answer why.",
          masteryDelta: 10,
        },
        {
          id: "s7", stage: "show", kind: "mcq",
          prompt: "Show what you know. New story, same job: find the reason.",
          simplePrompt: "Why did the cat sit by the door?",
          visual: CAT_PASSAGE,
          noHintPenalty: true,
          choices: [
            { t: "Because the door had opened for him before", correct: true },
            { t: "Because he was sleepy" },
            { t: "Because it was afternoon" },
          ],
          reduced: [0, 1],
          hints: ["Sentence two carries the signal word. What comes right after it?"],
          anotherWay: "“He was hopeful, because the door had opened for him before.” After because → the reason.",
          feedbackRight: "Two stories, two reasons, both found in the text. That’s reading for meaning.",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "s8", stage: "reflect", kind: "reflect",
          prompt: "What helped you find the reason?",
          choices: [
            { t: "Looking for “because”", e: "🔎" },
            { t: "Reading the second sentence again", e: "🔁" },
            { t: "Hearing the story read along", e: "🔊" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "s9", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: when a story says “because”, the words right after it are…",
          choices: [
            { t: "The reason why", correct: true },
            { t: "The name of the character" },
            { t: "The end of the story" },
          ],
          hints: ["Because points straight at the why."],
          anotherWay: "“I wore boots because it was muddy.” After because comes the reason, every time.",
          feedbackRight: "Exit ticket: perfect. Every word you learn is yours to keep.",
          masteryDelta: 6,
        },
      ],
      nextUp: "Retelling a whole story in your own words",
      homeworkTie: "Reading log: find one “because” in tonight’s book and write what it explains.",
    },
  },
];
