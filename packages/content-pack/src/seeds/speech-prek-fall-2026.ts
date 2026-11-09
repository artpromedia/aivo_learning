/**
 * Speech and communication, PreK — Fall 2026 (K12-5, Echo).
 *
 * Snack Choices: a clear snack box with two things in it, a juice cup and
 * a two-symbol board. This pack sits beside `speech-early-fall-2026` (the
 * ASHA early-childhood pack) and teaches three skills from the PreK repair
 * graph `k12w5-prek-speech`:
 *   1. aivo.speech.prek.find-named-things — look at or point to a named
 *      object, person or picture;
 *   2. aivo.speech.prek.request-with-words — ask for a wanted item with one
 *      word, a sign or one AAC symbol;
 *   3. aivo.speech.prek.choose-between-two — choose between two real
 *      objects or symbols to request a snack or toy.
 *
 * Educational communication evidence only: nothing here supports a
 * clinical judgement; every request is honoured at once, articulation is
 * never scored, and AAC, sign and gaze are first-class responses.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sealPreKPack } from "./prek-shared.js";

const findThings = "aivo.speech.prek.find-named-things";
const requestWord = "aivo.speech.prek.request-with-words";
const chooseTwo = "aivo.speech.prek.choose-between-two";
const CTX = "snack-choices";

const assets: Asset[] = [
  labeledCards("snack-box", [{ label: "Cracker", fill: "#f5e6c8" }, { label: "Apple", fill: "#f7c5b8" }, { label: "Juice", fill: "#fff3b0" }], "A clear snack box with a cracker and an apple slice, and a juice cup beside it."),
  labeledCards("symbol-board", [{ label: "MORE", fill: "#d4edda" }, { label: "HELP", fill: "#cfe3f5" }, { label: "OPEN", fill: "#e2c2f0" }], "A three-symbol AAC board: MORE, HELP, OPEN."),
  labeledCards("two-choice", [{ label: "Cracker", fill: "#f5e6c8" }, { label: "Apple", fill: "#f7c5b8" }], "A two-choice board: cracker or apple."),
  labeledCards("people-things", [{ label: "Ms. Lee", fill: "#e9d2b4" }, { label: "Ball", fill: "#e05252" }, { label: "Cup", fill: "#cfe3f5" }], "Three familiar things in the room: the teacher Ms. Lee, a ball and a cup."),
];

const activities: Activity[] = [
  play({
    id: "speech-prek-orient", title: "Snack choices",
    skillId: findThings, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["snack-box"],
    prompt: "Adult: set the snack box, the juice and the symbol board on the table. 'Snack time. You can tell me what you want.' Today you only watch: does the child look at or point to what you name, ask for something with a word, sign or symbol, and choose between two? Record independent, prompted, partner-assisted or not observed. Every request is honoured at once, whatever its form.",
  }, [
    "Adult: box, juice, board on the table. 'Tell me what you want.' Today we only watch.",
    "Adult: 'Snack. Tell me.'",
    "Adult: box, cup and board in reach; nothing to answer yet.",
    "Set the snack box, cup and board within reach. Record engagement only.",
  ], CTX),

  // ── find named things ──
  play({
    id: "speech-prek-find-instruction", title: "Look at what I say",
    skillId: findThings, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["people-things"],
    prompt: "Adult: 'Where is the cup?' Look at the cup and point: 'There is the cup.' 'Where is the ball?' Look and point. 'Where is Ms. Lee?' Look at her and point. 'When you hear a name, you can find it with your eyes or your finger.'",
  }, [
    "Adult: 'Where is the cup?' Look and point. Ball. Ms. Lee. 'Find it with your eyes or finger.'",
    "Adult: 'Cup. There.' 'Ball. There.'",
    "Adult: name and point to each thing slowly, turning your head clearly.",
    "Name and point to the cup, ball and teacher in turn, turning your whole head. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "speech-prek-find-guided", title: "Where is the ball?",
    skillId: findThings, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["people-things"],
    prompt: "Adult: with the cup, ball and a picture of Ms. Lee in view, say 'Where is the ball?' and wait. Narrow to two only if needed and record prompted.",
    choices: choices(["Ball", "Cup", "Ms. Lee"], 0),
  }, [
    "Adult: 'Where is the ball?' Wait. Narrow to two only if needed.",
    "Adult: 'Ball. Where?'",
    "Adult: three things in fixed places; a look or reach is the answer.",
    "Three objects in reach; say 'ball' once and wait for a gaze or reach. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-find-independent", title: "Find five named things",
    skillId: findThings, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["people-things"],
    prompt: "Adult: across the room, name five familiar things or people one at a time, with no gesture, and wait. Record independent when four of five are located by look or point after the name alone.",
    choices: choices(["Cup", "Ball", "Ms. Lee"], 0),
  }, [
    "Adult: five names, one at a time, no gesture. Wait each time.",
    "Adult: 'Cup?' Wait. Five names.",
    "Adult: name once; a gaze shift or reach counts.",
    "Name five things in reach or view, one at a time; record each level.",
  ], CTX),
  play({
    id: "speech-prek-find-independent-match", title: "Match the word to the thing",
    skillId: findThings, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["people-things"],
    prompt: "Adult: say each name and let the child place or point to the matching picture card: 'cup', 'ball', 'Ms. Lee'.",
    choices: [
      { id: "n-cup", label: "cup", value: "Cup", correct: true },
      { id: "n-ball", label: "ball", value: "Ball", correct: true },
      { id: "n-lee", label: "Ms. Lee", value: "Ms. Lee", correct: true },
    ],
  }, [
    "Adult: 'Cup.' Which card? Then ball, then Ms. Lee.",
    "Adult: 'Cup?'",
    "Adult: the child drags or points word-then-card.",
    "Say each name with the three cards in reach; wait for a reach. Record each level.",
  ], CTX),
  play({
    id: "speech-prek-find-formative", title: "Found it from the word alone?",
    skillId: findThings, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["people-things"],
    prompt: "Adult: say 'Where is Ms. Lee?' with no gesture. Found alone means one-step directions come next. Needing a point or a narrowed choice means more naming games. Record the observation level.",
    choices: choices(["Found from the word alone", "Found after I narrowed to two", "Did not look today"], 0),
    rubric: observationRubric(
      ["locates named things", "Four of five named things located by look, point or touch after the name alone", "Located after the adult narrows the choices to two."],
      ["located", "Named things located.", "Fewer than two of five.", "Two or three.", "Four or five."],
    ),
  }, [
    "Adult: 'Where is Ms. Lee?' No gesture. Wait.",
    "Adult: 'Ms. Lee?'",
    "Adult: name once; wait.",
    "Say the name once and wait for a gaze. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-find-reteach", title: "Name it as it moves",
    skillId: findThings, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["people-things"],
    prompt: "Adult: if a still object is hard to find, make it move while you name it. Roll the ball slowly across the table: 'ball... ball... ball'. Then stop it and say 'ball' once more. Movement pulls the eyes to the word. Then name it still.",
  }, [
    "Adult: roll the ball slowly saying 'ball' each time. Stop it. 'Ball.' Then still.",
    "Adult: 'Ball... ball.' Roll.",
    "Adult: move the object slowly while naming it, then stop and name once.",
    "Roll the ball slowly in view, naming it; stop and name once. Record engagement.",
  ], CTX),
  play({
    id: "speech-prek-find-transfer", title: "Where is the dog?",
    skillId: findThings, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-pet-and-toys"],
    assetRefs: ["people-things"],
    prompt: "Adult, at home: with the dog, a toy and a cup in view, say 'Where is the dog?' and wait.",
    choices: choices(["Dog", "Toy"], 0),
  }, [
    "Adult: 'Where is the dog?' Wait.",
    "Adult: 'Dog?'",
    "Adult: name once; a gaze shift counts.",
    "Say 'dog' once and wait. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-find-summative", title: "Eight names across the room",
    skillId: findThings, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["people-things"],
    prompt: "Adult: name eight familiar things or people across the session, no gestures, waiting after each. Six of eight located after the name alone is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Six or more located alone", "Three to five located", "Located only after my point"], 0),
    rubric: observationRubric(
      ["locates named things across a session", "Six or more of eight located after the name alone", "After the adult narrows or points."],
      ["located", "Names located.", "Fewer than three.", "Three to five.", "Six to eight."],
    ),
  }, [
    "Adult: eight names, wait each time.",
    "Adult: one name. Wait. Eight times.",
    "Adult: name once each; gaze counts.",
    "Name eight things in view across the session; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── request with a word ──
  play({
    id: "speech-prek-request-instruction", title: "One word gets it",
    skillId: requestWord, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["snack-box", "symbol-board"],
    prompt: "Adult: hold the closed snack box. Another adult says 'open' and you open it at once. They say 'cracker' and you hand one over. They press MORE on the board and you give more. 'One word, one sign or one button, and you get what you asked for.'",
  }, [
    "Adult: a grown-up says 'open', you open. 'Cracker', you give. Presses MORE, you give more. 'One word gets it.'",
    "Adult: 'Open.' Opens. 'Cracker.' Gives.",
    "Adult: model the word and the button press, each followed at once by the item.",
    "Have another adult model 'open' and a MORE press, each honoured at once. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "speech-prek-request-guided", title: "Say or press for the cracker",
    skillId: requestWord, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["snack-box", "symbol-board"],
    prompt: "Adult: hold a cracker in view. Wait with an expectant look. If nothing comes, model 'cracker' or touch the symbol once and record prompted. Give the cracker at once either way. Then ask which way the child asked.",
    choices: choices(["Said or signed a word", "Pressed a symbol", "Reached"], 0),
  }, [
    "Adult: cracker in view. Wait. Model once only if needed. Give it.",
    "Adult: wait. 'Cracker?' Give.",
    "Adult: symbol board in reach; a press or sign is the request; give at once.",
    "Hold the cracker in view with the board in reach; wait. Honour any request. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-request-independent", title: "Ask for what you want",
    skillId: requestWord, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["snack-box", "symbol-board"],
    prompt: "Adult: over snack, create four moments where something wanted is in view but out of reach, and wait each time. Record independent when a word-level request (word, approximation, sign or one symbol) comes on three of four after the pause alone. Reaching alone is honoured and recorded as not yet.",
    choices: choices(["Word-level request on three or four", "Requests only after my model", "Reached each time"], 0),
  }, [
    "Adult: four moments, wait each time. Model once only if needed.",
    "Adult: wait. Four times.",
    "Adult: board in reach each time; a press or sign counts.",
    "Four moments with the board in reach; wait each time; honour every request. Record each level.",
  ], CTX),
  play({
    id: "speech-prek-request-independent-which", title: "Which symbol asks for more?",
    skillId: requestWord, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["symbol-board"],
    prompt: "Adult: after one cracker is eaten, ask 'Which one asks for more?' and wait for a point or press.",
    choices: choices(["MORE", "HELP", "OPEN"], 0),
  }, [
    "Adult: 'Which one asks for more?' Wait.",
    "Adult: 'More?'",
    "Adult: board fixed; a look or press is the answer.",
    "Board in reach; ask once; wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-request-formative", title: "A word, or a reach?",
    skillId: requestWord, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["symbol-board"],
    prompt: "Adult: at the next wanted moment, wait. A word, sign or symbol alone means labeling games come next. A reach alone means more modeled single words at snack. Record the observation level; the request is honoured either way.",
    choices: choices(["Word, sign or symbol alone", "After my model", "Reach only"], 0),
    rubric: observationRubric(
      ["requests a wanted item at word level", "Word, approximation, sign or single symbol on three of four opportunities after the pause alone", "After the adult models the word or touches the symbol."],
      ["word-level", "Requests at word level.", "None.", "One or two of four.", "Three or four."],
    ),
  }, [
    "Adult: wait at the next wanted moment.",
    "Adult: wait.",
    "Adult: board in reach; wait.",
    "Board in reach; wait; honour the request. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-request-reteach", title: "Say it with the hand-over",
    skillId: requestWord, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["two-choice"],
    prompt: "Adult: if a word is not coming, make the request a hand-over. Put the cracker picture card in the child's hand. Hold out your open palm. When the card lands in your palm, say 'cracker!' and give the cracker at once. The card exchange is the word for now; the spoken word, sign or button comes alongside it later.",
  }, [
    "Adult: picture card in the child's hand, your palm open. Card lands, 'cracker!', give.",
    "Adult: card. Palm. 'Cracker!'",
    "Adult: card in hand, palm open and close; accept the hand-over or a look at your palm.",
    "Place the card by the learner's hand and hold your open palm close; accept any hand-over or gaze. Give the cracker. Record engagement.",
  ], CTX),
  play({
    id: "speech-prek-request-transfer", title: "Ask for the bubbles",
    skillId: requestWord, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-bubbles"],
    assetRefs: ["symbol-board"],
    prompt: "Adult, at home: blow bubbles once, then hold the wand still and wait. 'More', 'bubbles', a sign or a button press is the request.",
    choices: choices(["Word, sign or button", "Reach only"], 0),
  }, [
    "Adult: one round of bubbles, then wait.",
    "Adult: wait.",
    "Adult: button in reach; wait.",
    "Blow once, hold still, button in reach; wait. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-request-summative", title: "Requests across snack and play",
    skillId: requestWord, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["snack-box", "symbol-board"],
    prompt: "Adult: six wanted moments across snack and play, waiting each time. Word-level requests on four of six after the pause alone is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Four or more word-level alone", "Two or three", "Only after my model"], 0),
    rubric: observationRubric(
      ["requests at word level across routines", "Word, sign or single symbol on four or more of six moments after the pause alone", "After the adult models or touches the symbol."],
      ["requests", "Word-level requests.", "Fewer than two.", "Two or three.", "Four to six."],
    ),
  }, [
    "Adult: six moments, wait each time.",
    "Adult: wait. Six times.",
    "Adult: board in reach each time.",
    "Six moments with the board in reach; honour every request; record each level.",
  ], CTX),

  // ── choose between two ──
  play({
    id: "speech-prek-choose-instruction", title: "This one or this one?",
    skillId: chooseTwo, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["two-choice"],
    prompt: "Adult: hold up the cracker in one hand and the apple in the other. 'Cracker... or apple?' Another adult looks at the apple and reaches. You give the apple at once: 'Apple!' 'Look at it, reach for it, or touch its picture. You choose, and you get it.'",
  }, [
    "Adult: cracker in one hand, apple in the other. 'Cracker or apple?' A grown-up reaches for the apple; you give it.",
    "Adult: 'Cracker? Apple?' Give.",
    "Adult: model the two-hand offer and an eye-gaze choice, honoured at once.",
    "Offer two items to another adult who chooses by gaze and receives it at once. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "speech-prek-choose-guided", title: "Cracker or apple?",
    skillId: chooseTwo, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["two-choice"],
    prompt: "Adult: hold up both. 'Cracker or apple?' Wait. Bring each closer in turn only if needed and record prompted. Give whichever is chosen.",
    choices: choices(["Cracker", "Apple"], 1),
  }, [
    "Adult: both up. 'Cracker or apple?' Wait. Bring each closer only if needed.",
    "Adult: 'Cracker? Apple?'",
    "Adult: both held steady; a look or reach is the choice.",
    "Hold both items steady in reach; wait for a reach or gaze. Give it. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-choose-independent", title: "Four choices at snack",
    skillId: chooseTwo, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["two-choice"],
    prompt: "Adult: offer four two-item choices across snack (food, drink, toy, song), waiting each time. Record independent when a clear selection comes on three of four with no cue. Which item is chosen is never scored.",
    choices: choices(["Clear choice on three or four", "Chose after I brought each closer", "No choice today"], 0),
  }, [
    "Adult: four two-item offers. Wait each time.",
    "Adult: 'This? This?' Four times.",
    "Adult: items or symbols held steady; gaze, reach or two-switch scan counts.",
    "Four two-item offers held steady; honour each choice; record each level.",
  ], CTX),
  play({
    id: "speech-prek-choose-independent-symbols", title: "Choose with symbols",
    skillId: chooseTwo, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["two-choice", "snack-box"],
    prompt: "Adult: with the real cracker and apple out of reach, offer the two symbols. The child touches a symbol and you give the matching item at once.",
    choices: [
      { id: "c-cracker", label: "Cracker symbol", value: "Cracker", correct: true },
      { id: "c-apple", label: "Apple symbol", value: "Apple", correct: true },
    ],
  }, [
    "Adult: two symbols. 'Which?' Give the matching item.",
    "Adult: 'Which?' Give.",
    "Adult: symbols fixed; a touch or look is the choice.",
    "Two symbols in reach; wait; give the matching item. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-choose-formative", title: "Chose alone?",
    skillId: chooseTwo, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["two-choice"],
    prompt: "Adult: offer two and wait. A clear choice alone means one-button greetings come next. Needing each item brought closer means more two-item offers through the day. Record the observation level.",
    choices: choices(["Chose alone", "Chose after I brought each closer", "No choice"], 0),
    rubric: observationRubric(
      ["chooses between two offered items", "Clear selection by touch, gaze, reach or scan on three of four offers after the offer alone", "Selection after the adult presents each item in turn."],
      ["selections", "Clear selections.", "None.", "One or two of four.", "Three or four."],
    ),
  }, [
    "Adult: offer two. Wait.",
    "Adult: 'This? This?'",
    "Adult: hold steady; wait.",
    "Hold two items steady; wait; honour the choice. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-choose-reteach", title: "Something loved and something not",
    skillId: chooseTwo, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["two-choice"],
    prompt: "Adult: if the choice is unclear, make the two options very different: a favourite snack and a plain napkin. 'Cracker... or napkin?' The reach for the cracker is obvious. Honour it. Then two snacks that are both liked. Big contrast first, then real choices.",
  }, [
    "Adult: favourite snack versus a napkin. Then two liked snacks.",
    "Adult: 'Cracker? Napkin?'",
    "Adult: hold the two very different items steady.",
    "Offer a favourite and a napkin; wait for a reach or gaze; honour it. Record engagement.",
  ], CTX),
  play({
    id: "speech-prek-choose-transfer", title: "Which song?",
    skillId: chooseTwo, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-song-choice"],
    assetRefs: ["two-choice"],
    prompt: "Adult, at home: hold up two song cards (or play two seconds of each). 'This one or this one?' Wait and play the chosen song.",
    choices: choices(["Chose a song", "No choice"], 0),
  }, [
    "Adult: two song cards. 'Which?' Play it.",
    "Adult: 'Which?'",
    "Adult: cards steady; gaze counts.",
    "Hold two cards steady; wait; play the chosen song. Record the level.",
  ], CTX),
  play({
    id: "speech-prek-choose-summative", title: "Eight choices in a day",
    skillId: chooseTwo, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["two-choice"],
    prompt: "Adult: eight two-item offers across a day (snack, drink, toy, book, song, seat, colour, game). Six clear selections with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Six or more clear choices alone", "Three to five", "Only after I brought each closer"], 0),
    rubric: observationRubric(
      ["chooses between two across the day", "Six or more of eight offers answered with a clear selection after the offer alone", "After the adult presents each item in turn."],
      ["choices", "Clear selections.", "Fewer than three.", "Three to five.", "Six to eight."],
    ),
  }, [
    "Adult: eight offers across the day. Wait each time.",
    "Adult: 'Which?' Eight times.",
    "Adult: hold steady each time.",
    "Eight offers held steady; honour each; record each level.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "speech-prek-fall-2026",
  title: "Speech and Communication · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-speech"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 2, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("Snack Choices", "a clear snack box, cup, picture cards and a three-symbol board"),
  assets,
  activities,
};

export const speechPreKFall2026: ContentPack = sealPreKPack(draft, [findThings, requestWord, chooseTwo],
  "K12-5: Echo PRE_K pack on the PreK repair graph, beside speech-early-fall-2026. Snack Choices: locate named things, request with one word or symbol, choose between two; every request honoured, articulation never scored, no clinical inference.");
