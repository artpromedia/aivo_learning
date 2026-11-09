/**
 * Executive function, PreK — Fall 2026 (K12-5, Compass).
 *
 * Choice-Board Morning: a choice board of three play photos, a basket and a
 * ball for one-step directions, and a help card on a lanyard. Three skills
 * from `k12w5-prek-executive-function`:
 *   1. aivo.executive-function.prek.follow-one-step — carry out one direction
 *      given with a gesture or picture cue;
 *   2. aivo.executive-function.prek.choice-board-pick — pick the next play
 *      activity by placing its photo on the board;
 *   3. aivo.executive-function.prek.show-help-card — show the help card,
 *      sign or gesture when stuck, before leaving the task.
 *
 * Regulation here means useful decisions in routines, never stillness, eye
 * contact or obedience; help is given immediately every time; nothing is
 * timed.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sceneBoard, sealPreKPack } from "./prek-shared.js";

const oneStep = "aivo.executive-function.prek.follow-one-step";
const choiceBoard = "aivo.executive-function.prek.choice-board-pick";
const helpCard = "aivo.executive-function.prek.show-help-card";
const CTX = "choice-board-morning";

const assets: Asset[] = [
  sceneBoard("choice-board", "What next?", [{ label: "Blocks", fill: "#e9c46a" }, { label: "Paint", fill: "#e2c2f0" }, { label: "Books", fill: "#cfe3f5" }], "A choice board with three play photos: blocks, paint and books, and a 'next' spot above them."),
  labeledCards("one-step", [{ label: "Ball → bin", fill: "#d4edda" }, { label: "Cup → table", fill: "#cfe3f5" }, { label: "Book → shelf", fill: "#fff3b0" }], "Three one-step direction cards: ball in the bin, cup on the table, book on the shelf."),
  labeledCards("help-card", [{ label: "HELP", fill: "#f7c5b8" }, { label: "Tap the adult", fill: "#eef4f1" }, { label: "HELP button", fill: "#d4edda" }], "Three ways to ask for help: a HELP card on a lanyard, tapping the adult, and a HELP AAC button."),
  labeledCards("stuck-moments", [{ label: "Lid stuck", fill: "#e8e8e8" }, { label: "Puzzle piece", fill: "#e8e8e8" }, { label: "Zip stuck", fill: "#e8e8e8" }], "Three stuck moments: a jar lid that will not open, a puzzle piece that will not fit, a zip that is stuck."),
];

const activities: Activity[] = [
  play({
    id: "ef-prek-orient", title: "Choice-board morning",
    skillId: choiceBoard, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["choice-board"],
    prompt: "Adult: show the choice board and the help card. 'This morning you pick what comes next, you do one thing when I show you, and you can always ask for help.' Today you only watch: does the child follow one cued direction, pick a photo for the board, and show the help card when stuck? Record independent, prompted, partner-assisted or not observed. Help is given at once every time.",
  }, [
    "Adult: board and help card. 'You pick, you do one thing, you can ask for help.' Today we only watch.",
    "Adult: 'Pick. Do. Help.'",
    "Adult: board and card in view; nothing to answer yet.",
    "Bring the board and the help card to the mat. Record engagement only.",
  ], CTX),

  // ── follow one step ──
  play({
    id: "ef-prek-step-instruction", title: "Ball in the bin",
    skillId: oneStep, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["one-step"],
    prompt: "Adult: hold the ball and point to the bin. 'Ball in the bin.' Walk it over and drop it in. 'One thing. I heard it, I saw the point, I did it.' Hold the cup and point to the table: 'Cup on the table.' Place it. 'One step at a time.'",
  }, [
    "Adult: ball, point to the bin, 'ball in the bin', drop it. Cup, point to the table, place it. 'One step.'",
    "Adult: 'Ball. Bin.' Drop. 'Cup. Table.'",
    "Adult: say and point, then do, slowly.",
    "Say each direction with a clear point and do it. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "ef-prek-step-guided", title: "Your turn: cup on the table",
    skillId: oneStep, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["one-step"],
    prompt: "Adult: hand over the cup and point to the table. 'Cup on the table.' Wait. Model with a second cup only if needed and record prompted. Then ask 'Where did the cup go?'",
    choices: choices(["Table", "Bin", "Shelf"], 0),
  }, [
    "Adult: cup in hand, point to the table. 'Cup on the table.' Wait. Model only if needed.",
    "Adult: 'Cup. Table.' Wait.",
    "Adult: cup in reach; the child places or directs you by pointing.",
    "Cup in reach; say and point; wait for a placement or direction. Record the level.",
  ], CTX),
  play({
    id: "ef-prek-step-independent", title: "Four one-step directions",
    skillId: oneStep, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["one-step"],
    prompt: "Adult: four directions across play, each a word plus a point or picture: ball in the bin, book on the shelf, cup on the table, hat on the hook. Record independent when three of four are carried out or directed after the word-plus-cue alone.",
    choices: choices(["Three or four done alone", "Done after my model", "Not today"], 0),
  }, [
    "Adult: four directions, word plus point. Wait each time.",
    "Adult: 'Ball. Bin.' Wait. Four times.",
    "Adult: object in reach each time; placing or directing counts.",
    "Four directions with the object in reach; record each level.",
  ], CTX),
  play({
    id: "ef-prek-step-independent-match", title: "Match the thing to its place",
    skillId: oneStep, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["one-step"],
    prompt: "Adult: lay out pictures of the bin, the table and the shelf. Hand over the ball, cup and book pictures one at a time with the direction, and let the child place each on its place picture.",
    choices: [
      { id: "s-ball", label: "Ball", value: "Bin", correct: true },
      { id: "s-cup", label: "Cup", value: "Table", correct: true },
      { id: "s-book", label: "Book", value: "Shelf", correct: true },
    ],
  }, [
    "Adult: 'Ball in the bin.' Place the picture. Then cup, then book.",
    "Adult: 'Ball. Bin.'",
    "Adult: the child drags or points thing-then-place.",
    "Three place pictures laid out; offer each thing picture; wait for a reach. Record each level.",
  ], CTX),
  play({
    id: "ef-prek-step-formative", title: "Did the step follow the cue?",
    skillId: oneStep, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["one-step"],
    prompt: "Adult: 'Book on the shelf' with a point. Done from the word-plus-point alone means the hidden-object game comes next. Needing a model means more one-step play. Record the observation level.",
    choices: choices(["Done from word plus point alone", "After I modeled", "Not done"], 0),
    rubric: observationRubric(
      ["carries out one cued direction", "Three of four directions done or directed after the word plus a gesture or picture cue, no physical help", "After the adult models with a second object."],
      ["directions", "Directions carried out.", "None or one of four.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: 'Book on the shelf.' Point. Wait.",
    "Adult: 'Book. Shelf.'",
    "Adult: book in reach; wait.",
    "Book in reach; say and point; wait; record the level.",
  ], CTX),
  play({
    id: "ef-prek-step-reteach", title: "Place first, then the word",
    skillId: oneStep, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["one-step"],
    prompt: "Adult: if the word and the point are not joining up, show the place first. Tap the bin three times so the eyes go there. Then hand over the ball: 'Ball... in the bin.' The place is already in mind when the thing arrives. Then the word and point together as usual.",
  }, [
    "Adult: tap the bin three times first, then hand over the ball with the words.",
    "Adult: tap, tap, tap. 'Ball. Bin.'",
    "Adult: tap the place, then offer the object.",
    "Tap the bin, then place the ball in the learner's hand or in reach; wait. Record engagement.",
  ], CTX),
  play({
    id: "ef-prek-step-transfer", title: "Shoes by the door",
    skillId: oneStep, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-shoes-by-door"],
    assetRefs: ["one-step"],
    prompt: "Adult, at home: hand over the shoes and point to the mat by the door. 'Shoes on the mat.' Wait.",
    choices: choices(["Done from word plus point", "Needed my model"], 0),
  }, [
    "Adult: 'Shoes on the mat.' Point. Wait.",
    "Adult: 'Shoes. Mat.'",
    "Adult: shoes in reach; placing or directing counts.",
    "Shoes in reach; say and point; wait; record the level.",
  ], CTX),
  play({
    id: "ef-prek-step-summative", title: "Six steps across the morning",
    skillId: oneStep, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["one-step"],
    prompt: "Adult: six one-step directions across the morning, each a word plus a gesture or picture. Five of six carried out or directed with no model is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six alone", "Three or four", "Only after my model"], 0),
    rubric: observationRubric(
      ["follows cued one-step directions across the morning", "Five or six of six directions done or directed after the word plus cue alone", "After the adult models."],
      ["steps", "Directions carried out.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six directions. Wait each time.",
    "Adult: word plus point. Six times.",
    "Adult: object in reach each time.",
    "Six directions; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── choice-board pick ──
  play({
    id: "ef-prek-board-instruction", title: "Pick what comes next",
    skillId: choiceBoard, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["choice-board"],
    prompt: "Adult: hold up the three photos. 'Blocks, paint or books. What next?' Look at the paint photo, pick it up and put it on the 'next' spot. 'Paint is next. I go to paint.' Go there. 'You pick a photo, put it on the spot, and that is where we go.'",
  }, [
    "Adult: three photos. 'What next?' Pick paint, put it on the spot, go to paint. 'You pick, we go.'",
    "Adult: 'Blocks? Paint? Books?' Pick. Go.",
    "Adult: pick a photo slowly, place it on the spot, go to the activity.",
    "Hold the three photos at eye level, place one on the spot, go to it. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "ef-prek-board-guided", title: "Your pick for next",
    skillId: choiceBoard, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["choice-board"],
    prompt: "Adult: hold up the three photos. 'What next?' Wait. Present two at a time only if needed and record prompted. Place the chosen photo on the spot together and go there. Which photo was chosen is never scored.",
    choices: choices(["Blocks", "Paint", "Books"], 1),
  }, [
    "Adult: three photos. 'What next?' Wait. Two at a time only if needed. Go there.",
    "Adult: 'Next?'",
    "Adult: photos in fixed places; a look or reach is the pick.",
    "Three photos in reach; wait for a reach or gaze; place it and go. Record the level.",
  ], CTX),
  play({
    id: "ef-prek-board-independent", title: "Three picks in a morning",
    skillId: choiceBoard, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["choice-board"],
    prompt: "Adult: at three transition points, offer the board with only 'What next?' Record independent when a clear pick (photo placed, pointed to or looked at) comes on three of three with no cue, and the child goes to or is taken to that activity.",
    choices: choices(["Three clear picks alone", "Picks after two-at-a-time", "No pick today"], 0),
  }, [
    "Adult: three times. 'What next?' Wait.",
    "Adult: 'Next?' Three times.",
    "Adult: photos fixed; gaze or reach counts.",
    "Three offers; honour each pick; record each level.",
  ], CTX),
  play({
    id: "ef-prek-board-independent-match", title: "Put the photo on the spot",
    skillId: choiceBoard, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["choice-board"],
    prompt: "Adult: on the screen or table, 'What next? Put it on the spot.' The child drags one photo to the 'next' spot and the others stay.",
    choices: [
      { id: "b-next", label: "My pick", value: "Next spot", correct: true },
      { id: "b-stay", label: "The other two", value: "Stay on the board", correct: true },
    ],
  }, [
    "Adult: 'What next? Put it on the spot.'",
    "Adult: 'Next. Spot.'",
    "Adult: the child drags or points photo-then-spot.",
    "Board in reach; wait for a reach and placement. Record the level.",
  ], CTX),
  play({
    id: "ef-prek-board-formative", title: "Picked alone?",
    skillId: choiceBoard, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["choice-board"],
    prompt: "Adult: offer the board and wait. A clear pick alone means the transition-cue routine comes next. Needing two-at-a-time means more board offers. Record the observation level.",
    choices: choices(["Picked alone", "After two-at-a-time", "No pick"], 0),
    rubric: observationRubric(
      ["picks the next activity on the choice board", "A clear pick on three of three offers after 'what next?' alone", "After the adult presents two photos at a time."],
      ["picks", "Clear picks.", "None.", "One or two of three.", "Three."],
    ),
  }, [
    "Adult: board. 'What next?' Wait.",
    "Adult: 'Next?'",
    "Adult: photos fixed; wait.",
    "Board in reach; wait; honour the pick. Record the level.",
  ], CTX),
  play({
    id: "ef-prek-board-reteach", title: "Two photos, far apart",
    skillId: choiceBoard, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["choice-board"],
    prompt: "Adult: if three photos blur, use two, held far apart. Blocks in your left hand by your left knee, books in your right hand by your right knee. 'Blocks... or books?' The reach is clear. Go there at once. Then three photos on the board again.",
  }, [
    "Adult: two photos, far apart. 'Blocks or books?' Go at once. Then three again.",
    "Adult: 'Blocks? Books?'",
    "Adult: two photos wide apart; a reach or gaze is the pick.",
    "Hold two photos wide apart; wait for a reach or gaze; go there. Record engagement.",
  ], CTX),
  play({
    id: "ef-prek-board-transfer", title: "What next at home?",
    skillId: choiceBoard, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-choice-board"],
    assetRefs: ["choice-board"],
    prompt: "Adult, at home: a board with bath, book and puzzle photos. 'What next?' Wait and do the chosen one.",
    choices: choices(["Picked a photo", "No pick"], 0),
  }, [
    "Adult: 'What next?' Wait. Do it.",
    "Adult: 'Next?'",
    "Adult: photos fixed; gaze counts.",
    "Board in reach; wait; do the chosen one. Record the level.",
  ], CTX),
  play({
    id: "ef-prek-board-summative", title: "Picks across two mornings",
    skillId: choiceBoard, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["choice-board"],
    prompt: "Adult: six transition points across two mornings, 'What next?' each time. Five clear picks with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six picks alone", "Three or four", "Only with two-at-a-time"], 0),
    rubric: observationRubric(
      ["picks the next activity across mornings", "Five or six of six offers answered with a clear pick after 'what next?' alone", "After the adult presents two at a time."],
      ["picks", "Clear picks.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six offers across two mornings. Wait.",
    "Adult: 'Next?' Six times.",
    "Adult: photos fixed each time.",
    "Six offers; honour each; record each level.",
  ], CTX),

  // ── show the help card ──
  play({
    id: "ef-prek-help-instruction", title: "Stuck? Show HELP",
    skillId: helpCard, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["help-card", "stuck-moments"],
    prompt: "Adult: try to open a jar with a tight lid. 'Hmm. Stuck.' Hold up the HELP card toward another adult, who opens the jar at once. 'When something is stuck, I show HELP, or tap a grown-up, or press the button, and help comes right away. Then I keep going.'",
  }, [
    "Adult: stuck lid. Hold up HELP. A grown-up opens it at once. 'Show HELP, help comes.'",
    "Adult: 'Stuck. HELP!' Opens.",
    "Adult: show the card, the tap and the button, each followed at once by help.",
    "Act out a stuck lid and hold up the HELP card; the partner helps at once. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "ef-prek-help-guided", title: "The lid is stuck",
    skillId: helpCard, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["help-card"],
    prompt: "Adult: give the child a jar with a lid they cannot open and a favourite thing inside. Wait with the HELP card in reach. Point to the card only if needed and record prompted. Open the jar at once when help is asked for in any way. Then ask 'How did you ask?'",
    choices: choices(["Showed the HELP card", "Tapped me", "Pressed the button"], 0),
  }, [
    "Adult: stuck jar, HELP card in reach. Wait. Point to the card only if needed. Open it at once.",
    "Adult: wait. 'HELP?' Open.",
    "Adult: card, tap or button all count; help at once.",
    "Stuck jar in hands, HELP card and button in reach; wait; help at once. Record the level.",
  ], CTX),
  play({
    id: "ef-prek-help-independent", title: "Three stuck moments",
    skillId: helpCard, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["stuck-moments", "help-card"],
    prompt: "Adult: across play, let three naturally stuck moments arise (a lid, a puzzle piece, a zip). Record independent when the help signal (card, sign, tap or button) comes before leaving the task or showing distress, on two of three, with no cue. Help is given at once every time.",
    choices: choices(["Asked for help on two or three", "Asked after I pointed to the card", "Left the task each time"], 0),
  }, [
    "Adult: three stuck moments. Card in reach. Wait. Help at once.",
    "Adult: wait. 'HELP?' Three times.",
    "Adult: card and button in reach each time.",
    "Three natural stuck moments with the card in reach; help at once; record each level.",
  ], CTX),
  play({
    id: "ef-prek-help-independent-match", title: "Which one is stuck?",
    skillId: helpCard, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["stuck-moments"],
    prompt: "Adult: show a photo of a jar open and a jar with the lid on tight. 'Which one needs HELP?' The child places the HELP card on the stuck one.",
    choices: [
      { id: "h-stuck", label: "Jar with the lid on tight", value: "Needs HELP", correct: true },
      { id: "h-open", label: "Jar already open", value: "No help needed", correct: true },
    ],
  }, [
    "Adult: two photos. 'Which needs HELP?' Place the card.",
    "Adult: 'Help? Which?'",
    "Adult: the child drags or points photo-then-card.",
    "Two photos and the HELP card in reach; wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "ef-prek-help-formative", title: "Asked before leaving?",
    skillId: helpCard, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["help-card"],
    prompt: "Adult: one stuck moment with the card in reach. A help signal before leaving the task means match-to-model play comes next. Leaving or distress first means more modeled help-asking with easy wins. Record the observation level.",
    choices: choices(["Signalled help before leaving", "After I pointed to the card", "Left the task"], 0),
    rubric: observationRubric(
      ["signals for help when stuck", "Card, sign, tap or button before leaving the task or showing distress on two of three stuck moments, no cue", "After the adult points to the help card."],
      ["moments", "Stuck moments with a help signal.", "None.", "One of three.", "Two or three."],
    ),
  }, [
    "Adult: stuck moment. Card in reach. Wait.",
    "Adult: wait.",
    "Adult: card and button in reach; wait.",
    "Card in reach at a stuck moment; wait; help at once. Record the level.",
  ], CTX),
  play({
    id: "ef-prek-help-reteach", title: "HELP on the wrist",
    skillId: helpCard, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["help-card"],
    prompt: "Adult: if the card is too far away when it is needed, put it on the body. A small HELP card on a wristband. The moment something is stuck, the card is already in the hand; lifting the wrist is the signal. Help comes at once. Later the card moves back to the lanyard, then the table.",
  }, [
    "Adult: HELP card on a wristband. Lifting the wrist is the signal. Help at once.",
    "Adult: wrist up. 'HELP.'",
    "Adult: wristband on; any lift or look at it counts.",
    "Put the wristband on (with consent); at a stuck moment wait for a lift or look; help at once. Record engagement.",
  ], CTX),
  play({
    id: "ef-prek-help-transfer", title: "Help with the zip",
    skillId: helpCard, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-coat-zip"],
    assetRefs: ["stuck-moments"],
    prompt: "Adult, at home: the coat zip sticks. Card or button in reach. Wait for the help signal and help at once.",
    choices: choices(["Signalled help", "Left or got upset first"], 0),
  }, [
    "Adult: stuck zip. Card in reach. Wait. Help at once.",
    "Adult: wait.",
    "Adult: card or button in reach; wait.",
    "Card in reach; wait; help at once. Record the level.",
  ], CTX),
  play({
    id: "ef-prek-help-summative", title: "Help signals across the week",
    skillId: helpCard, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["help-card", "stuck-moments"],
    prompt: "Adult: five natural stuck moments across the week with the card in reach. A help signal before leaving the task on four of five, with no cue, is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Four or five signals alone", "Two or three", "Only after my point"], 0),
    rubric: observationRubric(
      ["signals for help across the week", "Help signal before leaving the task on four or five of five stuck moments, no cue", "After the adult points to the card."],
      ["signals", "Stuck moments with a help signal.", "Fewer than two.", "Two or three.", "Four or five."],
    ),
  }, [
    "Adult: five stuck moments across the week. Help at once each time.",
    "Adult: wait. Five times.",
    "Adult: card and button in reach each time.",
    "Five moments; help at once; record each level.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "executive-function-prek-fall-2026",
  title: "Executive Function · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "executive_function",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-executive-function"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("Choice-Board Morning", "a three-photo choice board, everyday objects for one-step directions, a HELP card and button"),
  assets,
  activities,
};

export const executiveFunctionPreKFall2026: ContentPack = sealPreKPack(draft, [oneStep, choiceBoard, helpCard],
  "K12-5: first PRE_K-labelled Compass executive-function pack. Choice-Board Morning: follow one cued direction, pick the next activity, show the help card when stuck; help given at once, nothing timed, observation-ladder rubrics.");
