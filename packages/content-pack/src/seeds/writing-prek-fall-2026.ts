/**
 * Writing, PreK — Fall 2026 (K12-5, Sage).
 *
 * The Mark-Making Table: big paper taped to the table, chunky crayons,
 * markers with adapted grips, a slant board and a symbol board. Three
 * skills from `k12w5-prek-writing`:
 *   1. aivo.writing.prek.make-purposeful-marks — dots and lines on paper,
 *      looking at the paper;
 *   2. aivo.writing.prek.imitate-basic-strokes — a line down, a line
 *      across and a round shape right after a model;
 *   3. aivo.writing.prek.combine-two-symbols — an action plus a thing
 *      ("eat apple") as one message by speech, sign or two symbols.
 *
 * Grip, neatness and speed are never scored. A tool held in a fist, a
 * finger in paint, a stylus or a switch-operated spinner are all valid
 * forms of the behaviour; dictation and AAC are recorded as such.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sealPreKPack, sequenceStrip } from "./prek-shared.js";

const marks = "aivo.writing.prek.make-purposeful-marks";
const strokes = "aivo.writing.prek.imitate-basic-strokes";
const twoSymbols = "aivo.writing.prek.combine-two-symbols";
const CTX = "mark-making-table";

const STROKES_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><rect width="300" height="100" fill="#fff"/><g stroke="#1f3a68" stroke-width="8" stroke-linecap="round" fill="none"><line x1="50" y1="15" x2="50" y2="85"/><line x1="110" y1="50" x2="190" y2="50"/><circle cx="250" cy="50" r="32"/></g><g font-family="sans-serif" font-size="11" fill="#555" text-anchor="middle"><text x="50" y="98">down</text><text x="150" y="98">across</text><text x="250" y="98">round</text></g></svg>`;

const assets: Asset[] = [
  labeledCards("tools", [{ label: "Chunky crayon", fill: "#f7c59f" }, { label: "Marker", fill: "#bde0fe" }, { label: "Paint finger", fill: "#e2c2f0" }], "Three mark-making tools: a chunky crayon, a marker with an adapted grip, and a finger with paint on it."),
  { id: "strokes", kind: "inline_svg", src: STROKES_SVG, alt: "Three thick blue strokes: a line down, a line across, and a round shape." },
  labeledCards("marks-made", [{ label: "Dots", fill: "#eef4f1" }, { label: "Lines", fill: "#eef4f1" }, { label: "Zigzag", fill: "#eef4f1" }], "Three kinds of marks a child made: dots, lines and a zigzag."),
  labeledCards("symbols-actions", [{ label: "eat", fill: "#fde7d9" }, { label: "want", fill: "#fde7d9" }, { label: "go", fill: "#fde7d9" }], "Three action symbols: eat, want, go."),
  labeledCards("symbols-things", [{ label: "apple", fill: "#e6eef9" }, { label: "ball", fill: "#e6eef9" }, { label: "outside", fill: "#e6eef9" }], "Three thing symbols: apple, ball, outside."),
  sequenceStrip("message-strip", ["eat", "apple"], "A two-slot message strip reading 'eat apple'."),
];

const activities: Activity[] = [
  play({
    id: "writing-prek-orient", title: "Welcome to the mark-making table",
    skillId: marks, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["tools"],
    prompt: "Adult: tape big paper to the table and set out a chunky crayon, a marker and a paint tray. 'This is our mark table. You can make any marks you like.' Today you only watch: does the child make marks while looking at the paper, copy a stroke you draw, and put two symbols together to tell you something? Record independent, prompted, partner-assisted or not observed. Not observed describes today, not the child.",
  }, [
    "Adult: paper taped down, three tools out. 'Make any marks you like.' Today we only watch.",
    "Adult: 'Paper. Crayon. Your marks.'",
    "Adult: lay out the tools and paper within reach; let the child touch or try. Nothing to answer yet.",
    "Tape paper to the table, set out a chunky crayon and a paint tray, and let the learner explore. Record engagement only.",
  ], CTX),

  // ── make purposeful marks ──
  play({
    id: "writing-prek-marks-instruction", title: "Dots and lines on purpose",
    skillId: marks, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["tools", "marks-made"],
    prompt: "Adult: pick up the chunky crayon with your fingers, look at the paper, and say 'Dot. Dot. Dot.' as you make three dots. Then 'Line!' as you draw one long line. Say: 'I look at my paper and I make the mark I mean to make. Your turn with any tool you like.'",
  }, [
    "Adult: make three dots saying 'dot', then one line saying 'line'. 'I look at the paper. Your turn.'",
    "Adult: 'Dot, dot, dot. Line!'",
    "Adult: make the dots and line slowly where the child can see, then slide the tools within reach.",
    "Make three dots and a line on the taped paper slowly, then offer the crayon or the paint tray. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "writing-prek-marks-guided", title: "Make marks with me",
    skillId: marks, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["tools"],
    prompt: "Adult: hand the child a tool and make one dot yourself. 'Your dot?' Wait. Then one line. 'Your line?' Ask 'Which tool did you use?' and let the child tap it.",
    choices: choices(["Chunky crayon", "Marker", "Paint finger"], 0),
  }, [
    "Adult: one dot, 'your dot?'; one line, 'your line?'. Then 'which tool?'",
    "Adult: 'Dot?' 'Line?' 'Which tool?'",
    "Adult: make a dot, slide the tool over, wait; the child's mark or a look at a tool is the answer.",
    "Make one dot, then place the crayon in reach and wait. Hand-under-hand only if the learner reaches for your hand. Record the level.",
  ], CTX),
  play({
    id: "writing-prek-marks-independent", title: "Three marks on the big paper",
    skillId: marks, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["marks-made"],
    prompt: "Adult: offer the paper and tools and say only 'Make some marks.' Wait. Record independent when the child makes at least three separate marks while looking at the paper, with no model. Then ask 'What did you make?' and let the child tap dots, lines or zigzag.",
    choices: choices(["Dots", "Lines", "Zigzag"], 1),
  }, [
    "Adult: 'Make some marks.' Wait. Make one mark first only if needed and record prompted.",
    "Adult: 'Marks.' Wait.",
    "Adult: tools in reach; any three marks count, including with a stylus or switch spinner.",
    "Offer the paper and a paint tray; wait. Record the level before touching the learner's hand.",
  ], CTX),
  play({
    id: "writing-prek-marks-independent-choice", title: "Pick a tool and go",
    skillId: marks, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["tools"],
    prompt: "Adult: hold out two tools and ask 'Which one?' Then wait for marks with the chosen tool. Record the choice and whether marks followed with no model.",
    choices: choices(["Marker", "Chunky crayon"], 0),
  }, [
    "Adult: two tools. 'Which one?' Then wait for marks.",
    "Adult: 'Which?' Wait.",
    "Adult: hold both tools steady; a reach or look is the choice.",
    "Offer two tools and wait for a reach; place the chosen one in reach and wait for marks. Record both levels.",
  ], CTX),
  play({
    id: "writing-prek-marks-formative", title: "Looking while marking?",
    skillId: marks, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["marks-made"],
    prompt: "Adult: watch one minute of free marking. If the child looks at the paper and makes separate marks on purpose, copying strokes comes next. If marks happen without looking, more big-paper play first. Record the observation level.",
    choices: choices(["Looked and made separate marks", "Marked without looking", "Did not pick up a tool today"], 0),
    rubric: observationRubric(
      ["makes marks on purpose while looking at the paper", "Three or more separate marks made while looking at the paper, after the materials alone", "Marks made after the adult makes one mark first."],
      ["purposeful", "Marks are separate and placed while looking.", "No marks or one scribble without looking.", "Marks made but gaze mostly elsewhere.", "Three or more separate marks while looking."],
    ),
  }, [
    "Adult: watch the marking. Looking at the paper?",
    "Adult: watch. Looking?",
    "Adult: watch for gaze at the paper while marking; the tool does not matter.",
    "Watch one minute of marking with the paint tray; record the level.",
  ], CTX),
  play({
    id: "writing-prek-marks-reteach", title: "Marks you can feel",
    skillId: marks, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["tools"],
    prompt: "Adult: if the crayon is hard to hold or watch, make marks you can feel. Pour a thin layer of salt on a dark tray. Drag one finger: 'Line!' Poke: 'Dot!' The mark appears and the finger feels it. Then try finger paint on the paper, then the chunky crayon. Feel first, then see, then the tool.",
  }, [
    "Adult: salt tray. Finger line, finger dot. Then paint, then the crayon.",
    "Adult: 'Line!' 'Dot!' in the salt.",
    "Adult: make a line and a dot in the salt tray slowly, then slide it within reach.",
    "Set a shallow salt tray in reach and make one line and one dot. Offer the tray; hand-under-hand only if the learner reaches for your hand. Record engagement.",
  ], CTX),
  play({
    id: "writing-prek-marks-transfer", title: "Marks on the steamy window",
    skillId: marks, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-bath-window"],
    assetRefs: ["marks-made"],
    prompt: "Adult, at home: on a steamed-up window or in a tray of flour, say 'Make some marks.' Wait. Then ask what they made.",
    choices: choices(["Lines", "Circles"], 0),
  }, [
    "Adult: steamy window or flour tray. 'Make some marks.' Wait.",
    "Adult: 'Marks.' Wait.",
    "Adult: tray or window in reach; any marks count.",
    "Offer a flour tray and wait. Record the level.",
  ], CTX),
  play({
    id: "writing-prek-marks-summative", title: "Three tools, marks with each",
    skillId: marks, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["tools", "marks-made"],
    prompt: "Adult: offer the crayon, the marker and the paint tray one at a time with 'Your marks.' Marks with at least two tools, while looking, with no model, is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Marks with two or three tools alone", "Marks with one tool", "Marks only hand-under-hand"], 0),
    rubric: observationRubric(
      ["makes purposeful marks with offered tools", "Three or more separate marks with at least two tools while looking at the paper, after 'your marks' alone", "Marks after the adult makes the first mark with each tool."],
      ["tools", "Tools used with looking marks.", "None.", "One tool.", "Two or three tools."],
    ),
  }, [
    "Adult: one tool at a time. 'Your marks.' Wait each time.",
    "Adult: 'Your marks.' Three tools.",
    "Adult: each tool in reach in turn; any marks count.",
    "Offer each tool in turn and wait; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── imitate basic strokes ──
  play({
    id: "writing-prek-strokes-instruction", title: "Down, across, round",
    skillId: strokes, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["strokes"],
    prompt: "Adult: on the child's paper, draw a line down while saying 'dooown'. Hand over the crayon: 'Your turn.' Then a line across: 'acrooss.' Then a round shape: 'rooound.' Each time, draw it once and hand over. Any direction that matches counts; neatness does not matter.",
  }, [
    "Adult: draw down, say 'down', hand over. Across. Round. One at a time.",
    "Adult: 'Down.' Your turn. 'Across.' Your turn.",
    "Adult: draw each stroke slowly on the child's own paper, then slide the crayon over and wait.",
    "Draw one stroke on the learner's paper and place the crayon in reach. Hand-under-hand only if the learner reaches for your hand. Record engagement.",
  ], CTX),
  play({
    id: "writing-prek-strokes-guided", title: "Copy the line down",
    skillId: strokes, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["strokes"],
    prompt: "Adult: draw a line down and say 'your turn'. Wait. Then ask 'Which one did we make?' and let the child tap it.",
    choices: choices(["Down", "Across", "Round"], 0),
  }, [
    "Adult: line down. 'Your turn.' Wait. 'Which one?'",
    "Adult: 'Down.' Your turn.",
    "Adult: draw the line, hand over the tool, wait; the mark or a look at the card is the answer.",
    "Draw a line down, place the crayon in reach, wait. Record the level.",
  ], CTX),
  play({
    id: "writing-prek-strokes-independent", title: "Copy all three",
    skillId: strokes, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["strokes"],
    prompt: "Adult: one at a time, draw a stroke and say only 'your turn'. Record independent when the child's mark follows the direction or roundness of all three with no physical help. Then ask which was the round one.",
    choices: choices(["Round", "Down", "Across"], 0),
  }, [
    "Adult: draw, 'your turn', wait. Three strokes. Add a start dot only if needed and record prompted.",
    "Adult: 'Your turn.' Three times.",
    "Adult: draw each stroke; the child uses any tool, finger paint or a stylus.",
    "Draw each stroke on the paper and wait with the crayon in reach. Record each level.",
  ], CTX),
  play({
    id: "writing-prek-strokes-independent-match", title: "Match my stroke to yours",
    skillId: strokes, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["strokes"],
    prompt: "Adult: after the child copies the three strokes, cut them apart (or photograph them on the tablet) and let the child place each of their strokes next to your matching model stroke.",
    choices: [
      { id: "s-down", label: "My line down", value: "Down", correct: true },
      { id: "s-across", label: "My line across", value: "Across", correct: true },
      { id: "s-round", label: "My round shape", value: "Round", correct: true },
    ],
  }, [
    "Adult: 'Which of mine is like yours?' One stroke at a time.",
    "Adult: 'Same?' Point.",
    "Adult: the child drags or points stroke-then-model for you to place.",
    "Lay the model strokes and the learner's strokes; wait for a reach between a pair. Record the level.",
  ], CTX),
  play({
    id: "writing-prek-strokes-formative", title: "Did the mark follow the model?",
    skillId: strokes, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["strokes"],
    prompt: "Adult: draw a round shape and say 'your turn'. If the child's mark curves round with no help, the name mark comes next. If it is a line or needs your hand, more copying play first. Record the observation level.",
    choices: choices(["Round mark alone", "Round mark after a start dot", "Line instead of round"], 0),
    rubric: observationRubric(
      ["imitates a modeled stroke", "Mark follows the model's direction or roundness right after one model", "Follows after a second model or a start dot."],
      ["direction", "Direction or roundness matches the model.", "No relation to the model.", "One of three strokes matches.", "All three match."],
    ),
  }, [
    "Adult: round shape. 'Your turn.' Wait.",
    "Adult: 'Round.' Your turn.",
    "Adult: draw it once; wait.",
    "Draw a round shape and wait with the crayon in reach. Record the level.",
  ], CTX),
  play({
    id: "writing-prek-strokes-reteach", title: "Trace it in the air first",
    skillId: strokes, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["strokes"],
    prompt: "Adult: if the pencil version is hard, make the stroke big first. Stand and draw a line down in the air with your whole arm, 'dooown', and let the child copy with their arm. Then on the vertical slant board with a marker. Then on the table. Big arm, then board, then paper.",
  }, [
    "Adult: arm in the air 'down', child copies. Then slant board. Then paper.",
    "Adult: 'Down' in the air. Copy.",
    "Adult: trace the stroke in the air slowly, then on the slant board.",
    "Trace a line down in the air and on the slant board with a marker; offer the marker. Record engagement.",
  ], CTX),
  play({
    id: "writing-prek-strokes-transfer", title: "Copy a stroke in the sand",
    skillId: strokes, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-sand-tray"],
    assetRefs: ["strokes"],
    prompt: "Adult, at home: in a tray of sand or sugar, draw a line across with your finger and say 'your turn'. Wait.",
    choices: choices(["Across", "Round", "Down"], 0),
  }, [
    "Adult: line across in the sand. 'Your turn.' Wait.",
    "Adult: 'Across.' Your turn.",
    "Adult: draw it once; a finger stroke counts.",
    "Draw a line across in the sand tray and wait. Record the level.",
  ], CTX),
  play({
    id: "writing-prek-strokes-summative", title: "Three strokes, right after me",
    skillId: strokes, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["strokes"],
    prompt: "Adult: draw down, across and round, one at a time, each followed by 'your turn' and a wait. All three imitated in direction with no physical help is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["All three followed alone", "Two followed", "One or none followed"], 0),
    rubric: observationRubric(
      ["imitates the three basic strokes", "All three strokes imitated in direction or roundness after one model each", "Imitated after a second model or a start dot."],
      ["strokes", "Strokes whose direction matched.", "None or one.", "Two.", "Three."],
    ),
  }, [
    "Adult: draw, 'your turn', wait. Three strokes.",
    "Adult: 'Your turn.' Three times.",
    "Adult: each stroke drawn once; any tool counts.",
    "Draw each stroke and wait with the crayon in reach; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── combine two symbols ──
  play({
    id: "writing-prek-symbols-instruction", title: "Two symbols make a message",
    skillId: twoSymbols, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["symbols-actions", "symbols-things", "message-strip"],
    prompt: "Adult: at snack, hold up the EAT symbol and then the APPLE symbol, placing them on the strip: 'eat... apple. Eat apple!' Give a slice of apple. 'Two symbols told me what you want. An action, then a thing.' Then 'want ball' at play time, the same way, and roll the ball.",
  }, [
    "Adult: EAT then APPLE on the strip. 'Eat apple!' Give apple. Then 'want ball'.",
    "Adult: 'Eat. Apple. Eat apple!'",
    "Adult: place the two symbols slowly, say the message, give the apple; then leave the strip in reach.",
    "Lay the action and thing symbols beside the strip with a real apple slice. Place EAT then APPLE, say it, give the apple. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "writing-prek-symbols-guided", title: "Finish the message",
    skillId: twoSymbols, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["symbols-things", "message-strip"],
    prompt: "Adult: place EAT on the strip and hold out the thing symbols. 'Eat... what?' Wait for the child to point, place or say.",
    choices: choices(["apple", "ball", "outside"], 0),
  }, [
    "Adult: EAT on the strip. 'Eat... what?' Hold out the thing symbols.",
    "Adult: 'Eat... what?'",
    "Adult: EAT on the strip; the thing symbols in fixed places; a look or reach is the answer.",
    "Place EAT on the strip and the three thing symbols in reach with the apple visible. Wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "writing-prek-symbols-independent", title: "Tell me with two",
    skillId: twoSymbols, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["symbols-actions", "symbols-things"],
    prompt: "Adult: with the ball in sight but out of reach and the symbols on the table, wait. Record independent when the child combines an action and a thing (want ball, go outside) by speech, sign or two symbols with no model.",
    choices: choices(["want ball", "ball", "want"], 0),
  }, [
    "Adult: ball in sight, symbols out. Wait. Model once only if needed and record prompted.",
    "Adult: wait. 'Tell me.'",
    "Adult: symbols in fixed places; two selections in sequence or two signs count.",
    "Set the ball in view, symbols in reach, and wait. Record the level before modeling.",
  ], CTX),
  play({
    id: "writing-prek-symbols-independent-match", title: "Build two messages",
    skillId: twoSymbols, type: "drag_drop", phase: "independent_practice", difficulty: "core",
    assetRefs: ["message-strip", "symbols-actions", "symbols-things"],
    prompt: "Adult: show the apple and then the door. For each, say only 'tell me' and let the child drag an action and a thing onto the strip.",
    choices: [
      { id: "d-eat", label: "eat", value: "action", correct: true },
      { id: "d-apple", label: "apple", value: "thing", correct: true },
      { id: "d-go", label: "go", value: "action", correct: true },
      { id: "d-outside", label: "outside", value: "thing", correct: true },
    ],
  }, [
    "Adult: show the apple. 'Tell me.' Then the door. 'Tell me.'",
    "Adult: 'Tell me.'",
    "Adult: the child drags, or points action-then-thing for you to place.",
    "Show the apple, then the door; wait for reaches toward symbols. Record each level.",
  ], CTX),
  play({
    id: "writing-prek-symbols-formative", title: "One symbol or two?",
    skillId: twoSymbols, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["message-strip"],
    prompt: "Adult: at the next real moment, wait for the message. Two parts with no model means three-part messages come next. One part means more two-symbol modeling at snack and play. Record the observation level.",
    choices: choices(["Two parts alone", "Two parts after my model", "One part"], 0),
    rubric: observationRubric(
      ["combines an action and a thing into one message", "Two-part message by speech, sign or two symbols after an expectant pause alone", "Two parts after the adult models the message or offers the first symbol."],
      ["two-part", "The message has an action and a thing that fit the moment.", "Single word or no message.", "Two parts that do not fit the moment.", "Two parts that fit."],
    ),
  }, [
    "Adult: wait for the message at a real moment.",
    "Adult: wait.",
    "Adult: symbols in reach; wait.",
    "Symbols in reach at snack; wait. Record the level.",
  ], CTX),
  play({
    id: "writing-prek-symbols-reteach", title: "Hand me the two cards",
    skillId: twoSymbols, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["symbols-actions", "symbols-things"],
    prompt: "Adult: if combining is hard, make the two parts physical. Give the child two cards to hold, WANT in one hand and BALL in the other. 'Give me want... give me ball.' As each card lands in your hand you say it, then 'want ball!' and roll the ball. The two hands hold the two parts before the strip does.",
  }, [
    "Adult: WANT in one hand, BALL in the other. 'Give me want... give me ball. Want ball!' Roll it.",
    "Adult: 'Want.' 'Ball.' 'Want ball!'",
    "Adult: place a card in each of the child's hands or beside each hand; accept hand-overs or looks in turn.",
    "Place one card by each hand and hold out yours; accept each hand-over or gaze, say the message, roll the ball. Record engagement.",
  ], CTX),
  play({
    id: "writing-prek-symbols-transfer", title: "Two words at bath time",
    skillId: twoSymbols, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-bath-time"],
    assetRefs: ["symbols-actions"],
    prompt: "Adult, at bath time: hold the duck up out of reach and wait. 'Want duck', 'go water' or any action plus thing by speech, sign or two buttons counts.",
    choices: choices(["want duck", "duck", "want"], 0),
  }, [
    "Adult: duck out of reach. Wait. Model once only if needed.",
    "Adult: wait. 'Tell me.'",
    "Adult: two buttons in reach; a two-press sequence counts.",
    "Hold the duck in view and wait with two symbol cards in reach. Record the level.",
  ], CTX),
  play({
    id: "writing-prek-symbols-summative", title: "Three moments, three messages",
    skillId: twoSymbols, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["message-strip", "symbols-actions", "symbols-things"],
    prompt: "Adult: at snack, play and going-out time, wait for a message each time. Two-part messages at two of three moments with no model is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Two parts at two or three moments", "Two parts once", "One part each time"], 0),
    rubric: observationRubric(
      ["produces two-part messages across real moments", "Action plus thing at two or three of three moments after the pause alone", "Two parts after the adult models or offers the first symbol."],
      ["moments", "Moments with a two-part message.", "None.", "One.", "Two or three."],
    ),
  }, [
    "Adult: three moments, wait each time.",
    "Adult: wait. Three times.",
    "Adult: symbols in reach each time.",
    "Symbols in reach at each moment; record each level. Stop when the learner signals done.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "writing-prek-fall-2026",
  title: "Writing · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "writing",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-writing"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("the Mark-Making Table", "big paper, chunky crayons and adapted-grip markers, paint and salt trays, slant board and symbol cards"),
  assets,
  activities,
};

export const writingPreKFall2026: ContentPack = sealPreKPack(draft, [marks, strokes, twoSymbols],
  "K12-5: first PRE_K-labelled Sage writing pack. The Mark-Making Table: purposeful marks, imitated strokes and two-symbol messages, with grip, neatness and speed never scored and AAC composition recorded as such.");
