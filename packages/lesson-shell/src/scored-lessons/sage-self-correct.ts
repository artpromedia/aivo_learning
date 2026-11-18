/**
 * Sage: "Does that word make sense here?" (CCSS RF.1.4c, `ccss-ela.1.RF.4c`).
 *
 * The skill: use the rest of the sentence to notice that a word came out
 * wrong, go back, and fix it. The graph's two evidence statements are the
 * two things the lesson asks for:
 *   0. "After a miscue that breaks the meaning, pauses, rereads, and
 *      corrects the word, or picks the word that fits the sentence"
 *   1. "Explains or shows how the rest of the sentence proves which word is
 *      right"
 *
 * How an item works. The learner reads a short sentence in which one word
 * is the miscue: a real word that looks like the right one and breaks the
 * meaning ("I drink milk from a cap."). Three look-alike words are offered.
 * Only one fits the sentence, so the letters alone cannot settle it: the
 * learner has to use what the sentence means. Each wrong choice shows a
 * different habit, and each gets its own reply:
 *   - keeping the miscue (did not notice the meaning broke);
 *   - taking another look-alike (looked at letters, did not check meaning).
 *
 * Why the read-aloud is directions only. The construct is word recognition
 * confirmed by context. Audio that reads the sentence or the choices does
 * the word recognition for the learner, so every scored step here declares
 * `readAloudScope: "directions_only"` and its script speaks only what to do.
 * Audio of the sentence or the choices is recorded as exposure by the server
 * and the answer is guided practice. The worked model and the guided step
 * are read aloud in full: hearing a sentence sound wrong is the teaching.
 *
 * Words. Every target, miscue and look-alike is a one-syllable word within
 * grade 1 phonics (short vowels, blends, final e). The six scored sentences
 * share no target word with each other or with the model.
 *
 * Authored content. Not reviewed by a reading specialist or by learners.
 */
import type { Step, StepVisual } from "../types.js";
import type { ScoredForm, ScoredLessonDefinition } from "./forms.js";

const TARGET = "ccss-ela.1.RF.4c";
const KEY = "sage.self-correct-with-context";
const VERSION = 1;

/** A sentence the learner reads. `miscue` is highlighted; `clue` words light up on a hint or the answer. */
function sentence(words: string[], miscue: number, clue: number[]): StepVisual {
  return { type: "sentence", words, hot: [miscue], clue };
}

const DIRECTIONS = "Read the sentence yourself. One word does not fit. Tap the word that makes the sentence make sense.";
const KEPT = "kept_the_miscue";
const LOOKALIKE = "chose_a_look_alike";

interface FixItem {
  id: string;
  stage: Step["stage"];
  kind: "guided" | "mcq";
  purpose: NonNullable<Step["purpose"]>;
  prompt: string;
  simplePrompt: string;
  visual: StepVisual;
  target: string;
  /** Where the key sits among the three words. It moves from item to item, so position never answers one. */
  keyAt: 0 | 1 | 2;
  miscue: { word: string; reply: string };
  lookAlike: { word: string; reply: string };
  hints: string[];
  anotherWay: string;
  feedbackRight: string;
  masteryDelta: number;
  isCheck?: boolean;
  noHintPenalty?: boolean;
  brainWhy?: string;
  /** The guided item is read aloud in full; every other item is directions only. */
  readAloud?: string;
}

/** A "pick the word that fits" step: the miscue, a look-alike and the key, with the key at `keyAt`. */
function fixItem(item: FixItem): Step {
  const choices: NonNullable<Step["choices"]> = [
    { t: item.miscue.word, misconception: { id: KEPT, feedback: item.miscue.reply } },
    { t: item.lookAlike.word, misconception: { id: LOOKALIKE, feedback: item.lookAlike.reply } },
  ];
  choices.splice(item.keyAt, 0, { t: item.target, correct: true });
  return {
    id: item.id,
    stage: item.stage,
    kind: item.kind,
    prompt: item.prompt,
    simplePrompt: item.simplePrompt,
    visual: item.visual,
    choices,
    hints: item.hints,
    anotherWay: item.anotherWay,
    feedbackRight: item.feedbackRight,
    masteryDelta: item.masteryDelta,
    ...(item.isCheck ? { isCheck: true } : {}),
    ...(item.noHintPenalty ? { noHintPenalty: true } : {}),
    ...(item.brainWhy ? { brainWhy: item.brainWhy } : {}),
    purpose: item.purpose,
    objectiveRole: "target",
    constructId: TARGET,
    ...(item.readAloud ? { readAloud: item.readAloud } : { readAloud: DIRECTIONS, readAloudScope: "directions_only" as const }),
  };
}

// --- The reteach branch of the guided item (served only when it is missed) ---

const RETEACH_MODEL: Step = {
  id: "sc-guided~reteach-model",
  stage: "learn",
  kind: "teach",
  title: "Picture it first",
  prompt: "Let's try it another way. This time we make a picture in our heads.",
  chunks: [
    "Close your eyes for a moment. Picture someone digging. What could they be digging in?",
    "It has to be something you can dig in. A picture in your head tells you what kind of word to look for.",
    "Now look at the word again and say each sound. Does the word you see match your picture? When the word and the picture agree, you have it.",
  ],
  visual: { type: "scene", emoji: "🏖️", caption: "A child digging with a small spade." },
  readAloud:
    "Let's try it another way. Picture someone digging. What could they be digging in? It has to be something you can dig in. Now look at the word again and say each sound. When the word and the picture agree, you have it.",
  hints: [],
  brainWhy: "A picture in your head is another way to check a word.",
  purpose: "teaching",
  objectiveRole: "target",
  constructId: TARGET,
};

const RETEACH_FOLLOWUP: Step = fixItem({
  id: "sc-fresh-lamp~reteach-followup",
  stage: "guided",
  kind: "guided",
  purpose: "practice",
  prompt: "A new one, together. Picture it first. Then read the sentence and tap the word that fits.",
  simplePrompt: "Picture it. Which word fits?",
  visual: sentence(["Lee", "lit", "the", "lap."], 3, [1]),
  target: "lamp",
  keyAt: 2,
  miscue: { word: "lap", reply: "Picture it. Can you light a lap? Say each sound in the word and try again." },
  lookAlike: { word: "limp", reply: "That word looks close. Picture what Lee is lighting, then check every letter." },
  hints: ["Picture what someone can light.", "The word begins with l and ends with p. One more sound hides in the middle."],
  anotherWay: "Something you light gives off a glow. Say the sounds slowly: l, a, m, p.",
  feedbackRight: "Yes. You can light a lamp. The picture and the word agree.",
  masteryDelta: 0,
  brainWhy: "A new one, together. The next one is yours.",
});

// --- Reserve forms: never part of the lesson script ---

const RECHECK: Step = fixItem({
  id: "sc-recheck-bike",
  stage: "show",
  kind: "mcq",
  purpose: "independent_check",
  prompt: DIRECTIONS,
  simplePrompt: "Which word fits?",
  visual: sentence(["Meg", "has", "a", "bell", "on", "her", "bake."], 6, [3, 4, 5]),
  target: "bike",
  keyAt: 1,
  miscue: { word: "bake", reply: "Read the sentence again. Where would Meg put a bell? Look at the middle of the word." },
  lookAlike: { word: "bite", reply: "That word looks close. Think about where a bell goes, then check every letter." },
  hints: ["Read the whole sentence again. Think about where a bell can go."],
  anotherWay: "A bell rings when you ride. What do you ride that has a bell on it?",
  feedbackRight: "Yes. A bell goes on a bike. You used the sentence to fix the word.",
  masteryDelta: 12,
  isCheck: true,
  noHintPenalty: true,
});

const DELAYED: Step = fixItem({
  id: "sc-delayed-cake",
  stage: "show",
  kind: "mcq",
  purpose: "retention",
  prompt: DIRECTIONS,
  simplePrompt: "Which word fits?",
  visual: sentence(["Nan", "will", "bake", "a", "big", "cape."], 5, [2]),
  target: "cake",
  keyAt: 0,
  miscue: { word: "cape", reply: "Read the sentence again. What can someone bake? Look at the last sounds of the word." },
  lookAlike: { word: "cane", reply: "That word looks close. Think about what goes in an oven, then check every letter." },
  hints: ["Read the whole sentence again. Think about what someone can bake."],
  anotherWay: "Baking happens in an oven, and what comes out is good to eat. Which word names something to eat?",
  feedbackRight: "Yes. Nan will bake a cake. You still know how to fix a word.",
  masteryDelta: 12,
  isCheck: true,
  noHintPenalty: true,
});

// --- The lesson ---

const STEPS: Step[] = [
  { id: "sc-welcome", stage: "ready", kind: "welcome", prompt: "", hints: [] },
  {
    id: "sc-checkin",
    stage: "ready",
    kind: "checkin",
    prompt: "Before we start: has a word ever come out mixed up when you were reading? Any answer is fine.",
    simplePrompt: "Has a word ever come out mixed up?",
    choices: [{ t: "Yes, lots of times", e: "🙂" }, { t: "Sometimes", e: "🤔" }, { t: "I'm not sure. Show me", e: "🌱" }],
    hints: [],
    brainWhy: "Nothing here is marked. It only tells me where to begin.",
    purpose: "entry_check",
    objectiveRole: "target",
    constructId: TARGET,
  },
  {
    id: "sc-model",
    stage: "learn",
    kind: "teach",
    title: "Stop, go back, fix it",
    prompt: "Watch how I fix a word that comes out mixed up.",
    vocab: ["make sense: the words fit together and mean something"],
    chunks: [
      "Every reader says a mixed-up word now and then. Good readers listen for it.",
      "I read this one: “Sam fed his pet dish.” Wait. A dish is not a pet. That does not make sense.",
      "So I stop and go back. I look at the whole word and say each sound: f, i, sh. Fish!",
      "Now I read it again: “Sam fed his pet fish.” The words “fed” and “pet” tell me I have it. Now it makes sense.",
    ],
    visual: sentence(["Sam", "fed", "his", "pet", "fish."], 4, [1, 3]),
    readAloud:
      "Every reader says a mixed-up word now and then. Good readers listen for it. I read this one: Sam fed his pet dish. Wait. A dish is not a pet. That does not make sense. So I stop and go back. I look at the whole word and say each sound. Fish! Sam fed his pet fish. Now it makes sense.",
    hints: [],
    brainWhy: "First you watch one. Then we do one together.",
    purpose: "teaching",
    objectiveRole: "target",
    constructId: TARGET,
  },
  {
    ...fixItem({
      id: "sc-guided",
      stage: "guided",
      kind: "guided",
      purpose: "practice",
      prompt: "Let's do one together. I read: “Jen can dig in the sad.” That sounds mixed up. Read it again with me. Which word makes it make sense?",
      simplePrompt: "“Jen can dig in the sad.” Which word fits?",
      visual: sentence(["Jen", "can", "dig", "in", "the", "sad."], 5, [2, 3]),
      target: "sand",
  keyAt: 1,
      miscue: { word: "sad", reply: "That is the word I said. Read the sentence again: can you dig in something sad? Look at every letter of the word." },
      lookAlike: { word: "send", reply: "That word looks close. Think about what Jen can dig in, then check every letter." },
      hints: ["Read the whole sentence again. Think about what someone can dig in.", "The word begins with s and ends with d. Say the sounds in the middle."],
      anotherWay: "You dig with a spade at the beach. What is all over the beach?",
      feedbackRight: "Yes. Jen can dig in the sand. You went back and fixed it.",
      masteryDelta: 0,
      brainWhy: "We do this one together before you try one on your own.",
      readAloud: "Let's do one together. I read: Jen can dig in the sad. That sounds mixed up. Read it again with me. Which word makes it make sense?",
    }),
    misconceptionReteach: { misconceptionId: KEPT, steps: [RETEACH_MODEL, RETEACH_FOLLOWUP] },
  },
  {
    id: "sc-prove",
    stage: "practice",
    kind: "mcq",
    prompt: "A reader said “hot” here, then went back and read “hat”. Which words in the sentence show that “hat” is right?",
    simplePrompt: "Which words show that “hat” is right?",
    visual: sentence(["Kim", "put", "the", "hat", "on", "her", "head."], 3, []),
    choices: [
      { t: "Kim put", misconception: { id: "clue_not_located", feedback: "Those words tell who did it. Look for the words that tell where the hat went." } },
      { t: "on her head", correct: true },
      { t: "the hat", misconception: { id: "clue_not_located", feedback: "That is the word itself. Look for the other words that tell where it went." } },
    ],
    hints: ["Read past the word. What comes after it?", "Find the words that tell where the hat went."],
    anotherWay: "Cover the word with your finger and read the rest. The words that help you guess the covered word are the clue.",
    feedbackRight: "Yes. “On her head” is the clue. A hat goes on a head.",
    masteryDelta: 8,
    purpose: "practice",
    objectiveRole: "target",
    constructId: TARGET,
    readAloud: "A reader fixed one word in this sentence. Read the sentence yourself. Then tap the words that show the fixed word is right.",
    readAloudScope: "directions_only",
    brainWhy: "Finding the clue is how you know your fix is right.",
  },
  fixItem({
    id: "sc-check",
    stage: "show",
    kind: "mcq",
    purpose: "independent_check",
    prompt: `On your own. ${DIRECTIONS}`,
    simplePrompt: "Which word fits?",
    visual: sentence(["I", "drink", "milk", "from", "a", "cap."], 5, [1, 2]),
    target: "cup",
  keyAt: 0,
    miscue: { word: "cap", reply: "Read the sentence again. What do you drink from? Look at the middle of the word." },
    lookAlike: { word: "cub", reply: "That word looks close. Think about what holds milk, then check every letter." },
    hints: ["Read the whole sentence again. Think about what holds a drink."],
    anotherWay: "Milk needs something to hold it. Which word names something that holds a drink?",
    feedbackRight: "Yes. You drink milk from a cup. You fixed it on your own.",
    masteryDelta: 12,
    isCheck: true,
    noHintPenalty: true,
    brainWhy: "The first hint costs nothing here. Asking is part of showing what you can do.",
  }),
  fixItem({
    id: "sc-transfer",
    stage: "show",
    kind: "mcq",
    purpose: "transfer",
    prompt: "This time the clue is in the other sentence. Read both sentences yourself. One word does not fit. Tap the word that makes it make sense.",
    simplePrompt: "Read both sentences. Which word fits?",
    visual: sentence(["It", "is", "hot.", "Tess", "sat", "in", "the", "shape."], 7, [2]),
    target: "shade",
  keyAt: 2,
    miscue: { word: "shape", reply: "Read the first sentence again. Where would you sit on a hot day? Look at the last sounds of the word." },
    lookAlike: { word: "shake", reply: "That word looks close. Think about a cool place to sit, then check every letter." },
    hints: ["Read the first sentence again. It tells you about the day."],
    anotherWay: "On a hot day people look for a cool spot under a tree. What is that cool spot called?",
    feedbackRight: "Yes. On a hot day Tess sat in the shade. The first sentence gave you the clue.",
    masteryDelta: 8,
    brainWhy: "Sometimes the clue is one sentence away.",
  }),
  {
    id: "sc-reflect",
    stage: "reflect",
    kind: "reflect",
    prompt: "What helped you fix a word today?",
    choices: [{ t: "Reading it again", e: "🔁" }, { t: "Thinking about what makes sense", e: "💭" }, { t: "Looking at every letter", e: "🔎" }],
    hints: [],
    purpose: "reflection",
    objectiveRole: "target",
  },
];

const FAMILY = "read.fix-the-miscue.one-sentence";

function fixForm(input: {
  formId: string;
  role: ScoredForm["role"];
  target: string;
  context: string;
  words: number;
  family?: string;
  variants?: string[];
}): ScoredForm {
  return {
    formId: input.formId,
    role: input.role,
    construct: TARGET,
    evidenceStatement: 0,
    family: input.family ?? FAMILY,
    parameters: { sentenceWords: input.words, targetIsLastWord: true, targetSyllables: 1, choices: 3, lookAlikesDifferByOneLetterOrSound: true },
    context: input.context,
    stimulusFingerprint: `fix:${input.target}`,
    scoring: {
      rule: "choice_key",
      description: `Correct when the learner selects “${input.target}”, the only offered word that fits the sentence.`,
      acceptableVariants: input.variants ?? [],
    },
    disclosure: [[input.target]],
  };
}

export const SAGE_SELF_CORRECT: ScoredLessonDefinition = {
  schema: "scored-lesson/v1",
  key: KEY,
  version: VERSION,
  tutorSlug: "sage",
  subjectKey: "reading",
  subjectName: "reading",
  targetSkillId: TARGET,
  standardCode: "RF.1.4c",
  gradeBand: "1",
  locale: "en",
  goal: {
    learner: "I can catch a reading mistake because the sentence stops making sense, and go back to fix it.",
    evidenceStatements: [
      "After a miscue that breaks the meaning, pauses, rereads, and corrects the word, or picks the word that fits the sentence",
      "Explains or shows how the rest of the sentence proves which word is right",
    ],
  },
  representations: {
    model: "think-aloud on a printed sentence: hear the meaning break, reread, say each sound",
    reteach: "picture the meaning first, then match the picture to the printed word",
  },
  template: {
    id: `${KEY}.v${VERSION}`,
    tutorSlug: "sage",
    version: VERSION,
    skillCode: "RF.1.4c",
    graphSkillIds: [TARGET],
    difficultyBand: "on_grade",
    gradeBand: "1",
    scoredLesson: { key: KEY, version: VERSION },
    lesson: {
      title: "Does that word make sense here?",
      objective: "Notice when a word does not make sense, go back, and fix it.",
      why: "When you fix your own mixed-up words, the story stays clear.",
      already: [],
      byEnd: "You'll read a sentence, spot the word that does not fit, and choose the one that does.",
      skillCode: "RF.1.4c: use the sentence to confirm or fix a word",
      steps: STEPS,
      nextUp: "Reading a whole page and fixing words as you go",
      homeworkTie: null,
    },
  },
  forms: [
    fixForm({ formId: "sc-guided", role: "guided", target: "sand", context: "one sentence, read with the tutor", words: 6 }),
    fixForm({ formId: "sc-fresh-lamp~reteach-followup", role: "guided_reteach", target: "lamp", context: "one sentence, after picturing the meaning", words: 4 }),
    {
      formId: "sc-prove",
      role: "practice",
      construct: TARGET,
      evidenceStatement: 1,
      family: "read.find-the-clue.one-sentence",
      parameters: { sentenceWords: 7, clueFollowsTheWord: true, choices: 3 },
      context: "one sentence with the fixed word given",
      stimulusFingerprint: "clue:hat:on-her-head",
      scoring: {
        rule: "choice_key",
        description: "Correct when the learner selects “on her head”, the words that show a hat is meant.",
        acceptableVariants: [],
      },
      disclosure: [["on her head"]],
    },
    fixForm({ formId: "sc-check", role: "independent", target: "cup", context: "one sentence, read alone", words: 6 }),
    fixForm({
      formId: "sc-transfer",
      role: "transfer",
      target: "shade",
      context: "two sentences, the clue is in the other sentence",
      words: 8,
      family: "read.fix-the-miscue.clue-in-another-sentence",
    }),
    fixForm({ formId: "sc-recheck-bike", role: "recheck", target: "bike", context: "one sentence, read alone", words: 7 }),
    fixForm({ formId: "sc-delayed-cake", role: "delayed", target: "cake", context: "one sentence, read alone", words: 6 }),
  ],
  reserve: { recheck: [RECHECK], delayed: [DELAYED] },
  misconceptions: [
    {
      id: KEPT,
      description: "Keeps the miscue: reads on without noticing that the sentence stopped making sense.",
      nextAction: "Reteach by picturing the meaning before looking at the word, then a fresh supported sentence, then the independent check on a fresh sentence.",
    },
    {
      id: LOOKALIKE,
      description: "Picks another word that looks similar: attends to the letters and does not check the meaning.",
      nextAction: "Prompt to check meaning and then every letter; if it recurs on the check, reteach and return on the reserve form.",
    },
    {
      id: "clue_not_located",
      description: "Cannot yet point to the words that confirm a fixed word.",
      nextAction: "Cover-the-word routine in the alternative explanation; more clue-finding practice before the next check.",
    },
  ],
  aids: {
    preserveIndependence: [
      { aid: "Spoken directions, repeated as often as the learner asks", effect: "The directions say what to do and speak neither the sentence nor a choice." },
      { aid: "Large text, a dyslexia-friendly font, a line focus or reading ruler", effect: "They change how the print looks, not who reads it." },
      { aid: "A break, with the place kept", effect: "The lesson has no timer; the learner returns to the same step." },
      { aid: "Answering by touch, keyboard, switch scanning or an AAC selection", effect: "Each selects one of the same three printed words." },
      { aid: "One penalty-free hint on the independent check", effect: "The first hint restates the strategy and names no word." },
    ],
    changeEvidence: [
      { aid: "Audio that reads the sentence or the choices", effect: "The word recognition is supplied. The server records the exposure and the answer is guided practice (target_read_aloud), never independent evidence." },
      { aid: "A second hint, or the alternative explanation", effect: "The answer is supported practice at half credit." },
      { aid: "Solve-together or show-me", effect: "The key is shown. The item is exposed; a later answer to it is guided at the shown tier, and the return check uses the reserve form." },
      { aid: "An adult or partner reading or pointing", effect: "Recorded as partner-assisted through co-learning; never independent evidence." },
    ],
  },
  responseMethods: {
    supported: ["touch or click a word", "keyboard selection", "switch scanning over the three words", "AAC selection of a word"],
    notSupported: [
      { method: "saying the word aloud", reason: "No qualified speech scorer exists for this item; a spoken answer is recorded as participation and gives no evidence." },
      { method: "eye gaze", reason: "No lesson-shell renderer for gaze selection has been verified on a device." },
      { method: "braille or a tactile word card", reason: "No braille or tactile form of the sentences exists." },
    ],
  },
  replacesStudioPractice: "sage.studio-practice.phrase_reader.v1",
};
