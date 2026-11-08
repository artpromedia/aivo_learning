/**
 * Life skills, PreK — Fall 2026 (K12-5, Compass).
 *
 * Snack and Cubby: two offered snacks, a wanted toy on a high shelf, and a
 * first-then board for the tidy-up-then-music routine. Three skills from
 * `k12w5-prek-life`:
 *   1. aivo.life.prek.choose-between-two — choose one of two by pointing,
 *      reaching or looking;
 *   2. aivo.life.prek.request-preferred-item — ask for a wanted item by
 *      pointing, picture exchange, sign or button;
 *   3. aivo.life.prek.first-then-board — finish the first pictured activity,
 *      then start the second.
 *
 * Every choice and request is honoured at once; the "then" activity is never
 * withheld to override distress or an unmet access need; which item is
 * chosen is never scored.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sealPreKPack, sequenceStrip } from "./prek-shared.js";

const chooseTwo = "aivo.life.prek.choose-between-two";
const requestItem = "aivo.life.prek.request-preferred-item";
const firstThen = "aivo.life.prek.first-then-board";
const CTX = "snack-and-cubby";

const assets: Asset[] = [
  labeledCards("two-snacks", [{ label: "Banana", fill: "#fff3b0" }, { label: "Cracker", fill: "#f5e6c8" }], "Two offered snacks: a banana slice and a cracker."),
  labeledCards("shelf-toy", [{ label: "Bubbles (high shelf)", fill: "#cfe3f5" }, { label: "Picture card", fill: "#eef4f1" }, { label: "WANT button", fill: "#d4edda" }], "A bottle of bubbles on a high shelf, a picture card of the bubbles, and a WANT AAC button."),
  sequenceStrip("first-then", ["Tidy blocks", "Music"], "A first-then board: first tidy the blocks, then music."),
  labeledCards("done-signals", [{ label: "Blocks in the bin", fill: "#e9c46a" }, { label: "Music on", fill: "#e2c2f0" }], "Two cards: blocks in the bin (first is done) and the music player on (then)."),
];

const activities: Activity[] = [
  play({
    id: "life-prek-orient", title: "Snack and cubby time",
    skillId: chooseTwo, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["two-snacks"],
    prompt: "Adult: set out two snacks, put the bubbles on the high shelf and show the first-then board. 'You choose, you ask, we do first and then.' Today you only watch: does the child choose one of two, ask for the bubbles in any way, and move from the first picture to the second? Record independent, prompted, partner-assisted or not observed. Every choice and request is honoured at once.",
  }, [
    "Adult: two snacks, bubbles up high, first-then board. Today we only watch.",
    "Adult: 'Choose. Ask. First, then.'",
    "Adult: everything in view; nothing to answer yet.",
    "Lay out the snacks, show the shelf and the board. Record engagement only.",
  ], CTX),

  // ── choose between two ──
  play({
    id: "life-prek-choose-instruction", title: "Banana or cracker?",
    skillId: chooseTwo, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["two-snacks"],
    prompt: "Adult: hold the banana in one hand and the cracker in the other. 'Banana... or cracker?' Another adult looks at the cracker and reaches. You give it at once: 'Cracker!' 'Look at it, reach for it or touch it. You choose, and you get it.'",
  }, [
    "Adult: banana in one hand, cracker in the other. A grown-up reaches for the cracker; you give it.",
    "Adult: 'Banana? Cracker?' Give.",
    "Adult: model the two-hand offer and an eye-gaze choice, honoured at once.",
    "Offer two items to a partner who chooses by gaze and receives it at once. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "life-prek-choose-guided", title: "Your pick",
    skillId: chooseTwo, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["two-snacks"],
    prompt: "Adult: hold up both. 'Banana or cracker?' Wait. Bring each closer in turn only if needed and record prompted. Give whichever is chosen. Then ask 'Which did you pick?'",
    choices: choices(["Banana", "Cracker"], 0),
  }, [
    "Adult: both up. 'Banana or cracker?' Wait. Bring each closer only if needed.",
    "Adult: 'Banana? Cracker?'",
    "Adult: both held steady; a look or reach is the choice.",
    "Hold both steady in reach; wait for a reach or gaze; give it. Record the level.",
  ], CTX),
  play({
    id: "life-prek-choose-independent", title: "Four choices today",
    skillId: chooseTwo, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["two-snacks"],
    prompt: "Adult: offer four two-item choices across the day (snack, cup colour, book, song), waiting each time. Record independent when a clear selection comes on three of four with no cue. Which item is picked is never scored.",
    choices: choices(["Clear choice on three or four", "Chose after I brought each closer", "No choice today"], 0),
  }, [
    "Adult: four offers. Wait each time.",
    "Adult: 'This? This?' Four times.",
    "Adult: items held steady; gaze, reach or switch scan counts.",
    "Four offers held steady; honour each; record each level.",
  ], CTX),
  play({
    id: "life-prek-choose-independent-match", title: "Choose with cards",
    skillId: chooseTwo, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["two-snacks"],
    prompt: "Adult: with the real snacks out of reach, offer the two picture cards. The child touches or hands over a card and gets the matching snack at once.",
    choices: [
      { id: "c-banana", label: "Banana card", value: "Banana", correct: true },
      { id: "c-cracker", label: "Cracker card", value: "Cracker", correct: true },
    ],
  }, [
    "Adult: two cards. 'Which?' Give the matching snack.",
    "Adult: 'Which?' Give.",
    "Adult: cards fixed; a touch or look is the choice.",
    "Two cards in reach; wait; give the matching snack. Record the level.",
  ], CTX),
  play({
    id: "life-prek-choose-formative", title: "Chose alone?",
    skillId: chooseTwo, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["two-snacks"],
    prompt: "Adult: offer two and wait. A clear choice alone means asking for a wanted item comes next. Needing each brought closer means more two-item offers through the day. Record the observation level.",
    choices: choices(["Chose alone", "After I brought each closer", "No choice"], 0),
    rubric: observationRubric(
      ["chooses one of two offered items", "Clear selection by pointing, reaching or gaze on three of four offers after the offer alone", "After the adult brings each item closer in turn."],
      ["selections", "Clear selections.", "None.", "One or two of four.", "Three or four."],
    ),
  }, [
    "Adult: offer two. Wait.",
    "Adult: 'This? This?'",
    "Adult: hold steady; wait.",
    "Hold two items steady; wait; honour the choice. Record the level.",
  ], CTX),
  play({
    id: "life-prek-choose-reteach", title: "A favourite and a plain one",
    skillId: chooseTwo, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["two-snacks"],
    prompt: "Adult: if the choice is unclear, make the two very different: a favourite snack and a plain napkin. 'Cracker... or napkin?' The reach for the cracker is obvious; honour it. Then two liked snacks. Big contrast first, then real choices.",
  }, [
    "Adult: favourite versus napkin. Then two liked snacks.",
    "Adult: 'Cracker? Napkin?'",
    "Adult: two very different items held steady.",
    "Offer a favourite and a napkin; wait; honour the reach. Record engagement.",
  ], CTX),
  play({
    id: "life-prek-choose-transfer", title: "Which cup?",
    skillId: chooseTwo, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-cup-choice"],
    assetRefs: ["two-snacks"],
    prompt: "Adult, at home: hold up the red cup and the blue cup. 'This one or this one?' Wait and pour into the chosen cup.",
    choices: choices(["Chose a cup", "No choice"], 0),
  }, [
    "Adult: two cups. 'Which?' Pour into it.",
    "Adult: 'Which?'",
    "Adult: cups steady; gaze counts.",
    "Hold two cups steady; wait; pour into the chosen one. Record the level.",
  ], CTX),
  play({
    id: "life-prek-choose-summative", title: "Eight choices in a day",
    skillId: chooseTwo, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["two-snacks"],
    prompt: "Adult: eight two-item offers across the day. Six clear selections with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Six or more clear choices alone", "Three to five", "Only after I brought each closer"], 0),
    rubric: observationRubric(
      ["chooses between two across the day", "Six or more of eight offers answered with a clear selection after the offer alone", "After the adult presents each item in turn."],
      ["choices", "Clear selections.", "Fewer than three.", "Three to five.", "Six to eight."],
    ),
  }, [
    "Adult: eight offers. Wait each time.",
    "Adult: 'Which?' Eight times.",
    "Adult: hold steady each time.",
    "Eight offers; honour each; record each level.",
  ], CTX),

  // ── request a preferred item ──
  play({
    id: "life-prek-request-instruction", title: "Ask for the bubbles",
    skillId: requestItem, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["shelf-toy"],
    prompt: "Adult: the bubbles sit on the high shelf. Another adult points to them; you take them down at once and blow. Put them back. They hand you the bubbles picture card; you blow again. They press the WANT button; bubbles again. 'Point, give the card, sign or press, and the thing you want comes to you.'",
  }, [
    "Adult: a grown-up points to the bubbles, you get them. Hands the card, bubbles. Presses WANT, bubbles. 'Ask any way.'",
    "Adult: point. Bubbles! Card. Bubbles!",
    "Adult: model point, card and button, each honoured at once.",
    "Have a partner model each way of asking and honour each at once. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "life-prek-request-guided", title: "How do you ask?",
    skillId: requestItem, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["shelf-toy"],
    prompt: "Adult: bubbles on the shelf in view. Wait with an expectant look. If nothing comes, hold up the card or touch the button and record prompted. Blow bubbles at once either way. Then ask which way the child asked.",
    choices: choices(["Pointed", "Gave the card", "Pressed WANT"], 0),
  }, [
    "Adult: bubbles in view. Wait. Hold up the card only if needed. Blow bubbles.",
    "Adult: wait. 'Bubbles?' Blow.",
    "Adult: card and button in reach; a point, hand-over or press is the request; honour at once.",
    "Bubbles in view, card and button in reach; wait. Honour any request. Record the level.",
  ], CTX),
  play({
    id: "life-prek-request-independent", title: "Ask four times",
    skillId: requestItem, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["shelf-toy"],
    prompt: "Adult: over play, create four moments where a wanted item is in view but out of reach, and wait each time. Record independent when a directed request (point, card exchange, sign or button) comes on three of four after the pause alone. Reaching alone is honoured and recorded as not yet.",
    choices: choices(["Directed request on three or four", "Requests only after my cue", "Reached each time"], 0),
  }, [
    "Adult: four moments, wait each time. Hold up the card only if needed.",
    "Adult: wait. Four times.",
    "Adult: card and button in reach each time.",
    "Four moments with card and button in reach; wait; honour each request. Record each level.",
  ], CTX),
  play({
    id: "life-prek-request-independent-match", title: "Which card asks for what?",
    skillId: requestItem, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["shelf-toy"],
    prompt: "Adult: hold up the bubbles card and the ball card. 'Which card asks for the bubbles?' The child touches or hands over a card and gets that item.",
    choices: [
      { id: "r-bubbles", label: "Bubbles card", value: "Bubbles", correct: true },
      { id: "r-ball", label: "Ball card", value: "Ball", correct: true },
    ],
  }, [
    "Adult: two cards. 'Which asks for the bubbles?' Give it.",
    "Adult: 'Bubbles? Which card?'",
    "Adult: cards fixed; a touch, hand-over or look is the request.",
    "Two cards in reach; wait; give the matching item. Record the level.",
  ], CTX),
  play({
    id: "life-prek-request-formative", title: "A request, or a reach?",
    skillId: requestItem, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["shelf-toy"],
    prompt: "Adult: at the next wanted moment, wait. A point, card, sign or button alone means the first-then board comes next. A reach alone means more modeled asking at play. Record the observation level; the request is honoured either way.",
    choices: choices(["Point, card, sign or button alone", "After my cue", "Reach only"], 0),
    rubric: observationRubric(
      ["requests a wanted item", "Point, picture exchange, sign or button on three of four opportunities after the pause alone", "After the adult holds up the card or touches the button."],
      ["directed", "Directed requests.", "None.", "One or two of four.", "Three or four."],
    ),
  }, [
    "Adult: wait at the next wanted moment.",
    "Adult: wait.",
    "Adult: card and button in reach; wait.",
    "Card and button in reach; wait; honour the request. Record the level.",
  ], CTX),
  play({
    id: "life-prek-request-reteach", title: "Card in the hand, hand to mine",
    skillId: requestItem, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["shelf-toy"],
    prompt: "Adult: if asking is not starting, make it a hand-over. Put the bubbles card in the child's hand and hold out your open palm just below it. When the card lands in your palm, 'Bubbles!' and blow at once. The card exchange is the request for now; the point, sign or button comes alongside it later.",
  }, [
    "Adult: card in the child's hand, your palm just below. Card lands, 'bubbles!', blow.",
    "Adult: card. Palm. 'Bubbles!'",
    "Adult: card in hand, palm open and close; accept the hand-over or a look at your palm.",
    "Place the card by the learner's hand and hold your open palm close; accept any hand-over or gaze; blow bubbles. Record engagement.",
  ], CTX),
  play({
    id: "life-prek-request-transfer", title: "Ask for the juice",
    skillId: requestItem, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-juice-request"],
    assetRefs: ["shelf-toy"],
    prompt: "Adult, at home: the juice is on the counter in view. Wait. A point, card, sign or button is the request; pour at once.",
    choices: choices(["Point, card, sign or button", "Reach only"], 0),
  }, [
    "Adult: juice in view. Wait. Pour on the request.",
    "Adult: wait.",
    "Adult: card or button in reach; wait.",
    "Juice in view; wait; honour the request. Record the level.",
  ], CTX),
  play({
    id: "life-prek-request-summative", title: "Requests across the day",
    skillId: requestItem, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["shelf-toy"],
    prompt: "Adult: six wanted moments across the day, waiting each time. Directed requests on four of six after the pause alone is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Four or more directed alone", "Two or three", "Only after my cue"], 0),
    rubric: observationRubric(
      ["requests wanted items across the day", "Directed request on four or more of six moments after the pause alone", "After the adult holds up the card or touches the button."],
      ["requests", "Directed requests.", "Fewer than two.", "Two or three.", "Four to six."],
    ),
  }, [
    "Adult: six moments, wait each time.",
    "Adult: wait. Six times.",
    "Adult: card and button in reach each time.",
    "Six moments; honour every request; record each level.",
  ], CTX),

  // ── first-then board ──
  play({
    id: "life-prek-firstthen-instruction", title: "First tidy, then music",
    skillId: firstThen, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["first-then", "done-signals"],
    prompt: "Adult: show the board. 'First: tidy the blocks.' Point to the first picture. Drop three blocks in the bin. 'Done!' Turn the first picture over. 'Then: music!' Point to the second picture and start the music. 'First is short. Then is the good part. The board shows both.'",
  }, [
    "Adult: point to first, tidy three blocks, turn it over. Point to then, music on. 'First is short, then is the good part.'",
    "Adult: 'First, tidy. Then, music!'",
    "Adult: do the first picture slowly, turn it over, start the music.",
    "Show the board, drop three blocks in the bin, turn the first picture over, start the music. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "life-prek-firstthen-guided", title: "What comes first?",
    skillId: firstThen, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["first-then"],
    prompt: "Adult: show the board. 'What comes first?' Wait for a point, look or tap on the first picture. Then tidy three blocks together and start the music.",
    choices: choices(["Tidy blocks", "Music"], 0),
  }, [
    "Adult: board. 'What comes first?' Wait. Tidy together. Music.",
    "Adult: 'First?'",
    "Adult: board at eye level; a look or reach toward the first picture is the answer.",
    "Board in reach; wait for a gaze or reach toward the first picture. Record the level.",
  ], CTX),
  play({
    id: "life-prek-firstthen-independent", title: "First, then, on your own",
    skillId: firstThen, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["first-then", "done-signals"],
    prompt: "Adult: show the board and say only 'First tidy, then music.' Wait. Record independent when the child does the short first activity (three blocks in the bin, or directs it) and moves to or asks for the music with no cue beyond the board. The music is never withheld over distress or an access need.",
    choices: choices(["Did first, then asked for or went to music", "Needed me to point to 'then'", "Did not start today"], 0),
  }, [
    "Adult: 'First tidy, then music.' Wait. Point to 'then' only if needed and record prompted.",
    "Adult: 'First. Then.' Wait.",
    "Adult: blocks and bin in reach; placing or directing counts; a look at the music picture counts as asking.",
    "Board, three blocks and the bin in reach; wait. Record the level.",
  ], CTX),
  play({
    id: "life-prek-firstthen-independent-match", title: "Done or not yet?",
    skillId: firstThen, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["done-signals", "first-then"],
    prompt: "Adult: show a photo of blocks still on the floor and a photo of blocks in the bin. 'Which one means first is done?' The child places the 'done' card on the finished photo.",
    choices: [
      { id: "d-done", label: "Blocks in the bin", value: "Done", correct: true },
      { id: "d-notyet", label: "Blocks on the floor", value: "Not yet", correct: true },
    ],
  }, [
    "Adult: two photos. 'Which means done?' Place the card.",
    "Adult: 'Done? Which?'",
    "Adult: the child drags or points photo-then-card.",
    "Two photos and two cards in reach; wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "life-prek-firstthen-formative", title: "Moved to 'then' alone?",
    skillId: firstThen, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["first-then"],
    prompt: "Adult: show the board and wait. First done and 'then' reached from the board alone means a two-photo routine comes next. Needing 'then' pointed out means more first-then with a very short first. Record the observation level.",
    choices: choices(["First done, then reached alone", "After I pointed to 'then'", "Did not start"], 0),
    rubric: observationRubric(
      ["completes the first pictured activity and moves to the second", "Both parts from the board alone", "After the adult points to the 'then' picture when the first part ends."],
      ["parts", "Parts of the board completed.", "Neither.", "First only.", "Both."],
    ),
  }, [
    "Adult: board. Wait.",
    "Adult: 'First. Then.'",
    "Adult: materials in reach; wait.",
    "Board and blocks in reach; wait; record the level.",
  ], CTX),
  play({
    id: "life-prek-firstthen-reteach", title: "A one-block first",
    skillId: firstThen, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["first-then"],
    prompt: "Adult: if the first part feels too long, shrink it to one block. 'First: one block in the bin.' Drop it. 'Done! Then: music!' Music at once. When one block works three times, make it two, then three. The board stays the same; only the first gets shorter.",
  }, [
    "Adult: first is one block. Done! Music at once. Then two blocks, then three.",
    "Adult: 'One block. Done! Music!'",
    "Adult: one block in reach; drop or direct; music at once.",
    "One block in reach by the bin; wait for a placement or direction; music at once. Record engagement.",
  ], CTX),
  play({
    id: "life-prek-firstthen-transfer", title: "First shoes, then park",
    skillId: firstThen, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-shoes-then-park"],
    assetRefs: ["first-then"],
    prompt: "Adult, at home: a first-then board with shoes, then park. 'First shoes, then park.' Wait and watch.",
    choices: choices(["Did shoes, then headed for the door", "Needed me to point to 'then'"], 0),
  }, [
    "Adult: 'First shoes, then park.' Wait.",
    "Adult: 'First. Then.'",
    "Adult: shoes in reach; pushing feet in or directing counts.",
    "Board and shoes in reach; wait; record the level.",
  ], CTX),
  play({
    id: "life-prek-firstthen-summative", title: "Three first-then routines",
    skillId: firstThen, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["first-then", "done-signals"],
    prompt: "Adult: three different first-then boards across the day (tidy then music; cup to table then snack; coat on hook then outside). Both parts from the board alone on two of three is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Both parts on two or three boards alone", "Both parts once", "Needed 'then' pointed each time"], 0),
    rubric: observationRubric(
      ["follows first-then boards across routines", "Both parts completed from the board alone on two or three of three boards", "After the adult points to 'then'."],
      ["boards", "Boards completed from the board alone.", "None.", "One.", "Two or three."],
    ),
  }, [
    "Adult: three boards across the day. Wait each time.",
    "Adult: 'First. Then.' Three times.",
    "Adult: materials in reach each time.",
    "Three boards with materials in reach; record each level.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "life-skills-prek-fall-2026",
  title: "Life Skills · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "life_skills",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-life"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 2, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("Snack and Cubby time", "two snacks, a wanted toy on a shelf, picture cards, a WANT button and a first-then board"),
  assets,
  activities,
};

export const lifeSkillsPreKFall2026: ContentPack = sealPreKPack(draft, [chooseTwo, requestItem, firstThen],
  "K12-5: first PRE_K-labelled Compass life-skills pack. Snack and Cubby: choose one of two, request a wanted item, follow a first-then board; every choice and request honoured, the 'then' never withheld, observation-ladder rubrics.");
