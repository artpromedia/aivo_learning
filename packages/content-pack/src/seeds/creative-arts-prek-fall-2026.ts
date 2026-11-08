/**
 * Creative arts, PreK — Fall 2026 (K12-5, Muse).
 *
 * The Art Table: big paper, three tools, three colour pots and a lump of
 * dough. Three skills from `k12w5-prek-art`:
 *   1. aivo.art.prek.mark-with-tools — make marks with three different
 *      tools on big paper;
 *   2. aivo.art.prek.point-named-color — point to red, blue or yellow when
 *      the colour is named;
 *   3. aivo.art.prek.squeeze-roll-dough — squeeze, pat and roll dough into
 *      balls and snakes.
 *
 * The artwork is the artifact and is kept with the learner's consent;
 * evidence names what the adult saw the learner do with the materials,
 * never a mark count or a judgement of beauty. Muse scoring is reflective.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sealPreKPack } from "./prek-shared.js";

const markTools = "aivo.art.prek.mark-with-tools";
const namedColor = "aivo.art.prek.point-named-color";
const dough = "aivo.art.prek.squeeze-roll-dough";
const CTX = "art-table";

const assets: Asset[] = [
  labeledCards("tools", [{ label: "Crayon", fill: "#f7c59f" }, { label: "Marker", fill: "#bde0fe" }, { label: "Chunky brush", fill: "#e2c2f0" }], "Three art tools: a chunky crayon, a marker and a chunky paintbrush."),
  labeledCards("colors", [{ label: "Red", fill: "#e05252" }, { label: "Blue", fill: "#4a90d9" }, { label: "Yellow", fill: "#f7e07a" }], "Three colour pots: red, blue and yellow."),
  labeledCards("dough-shapes", [{ label: "Ball", fill: "#c9a0dc" }, { label: "Snake", fill: "#c9a0dc" }, { label: "Pancake", fill: "#c9a0dc" }], "Three dough shapes: a rolled ball, a long snake and a flat pancake."),
  labeledCards("big-paper", [{ label: "Big paper, taped down", fill: "#fffdf5" }], "A large sheet of paper taped flat to the table."),
];

const activities: Activity[] = [
  play({
    id: "art-prek-orient", title: "Welcome to the art table",
    skillId: markTools, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["big-paper", "tools"],
    prompt: "Adult: tape the big paper down and set out the crayon, the marker and the brush with three colour pots and a lump of dough. 'This is our art table. Anything you make is yours.' Today you only watch: does the child make marks with the tools, point to a colour you name, and squeeze and roll the dough? Record independent, prompted, partner-assisted or not observed. Nothing is judged for how it looks.",
  }, [
    "Adult: paper, tools, colours, dough. 'Anything you make is yours.' Today we only watch.",
    "Adult: 'Art table. Yours.'",
    "Adult: everything in reach; nothing to answer yet.",
    "Set the materials within reach and let the learner explore. Record engagement only.",
  ], CTX),

  // ── mark with three tools ──
  play({
    id: "art-prek-marks-instruction", title: "Three tools, three kinds of marks",
    skillId: markTools, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["tools", "big-paper"],
    prompt: "Adult: pick up the crayon and make a bold wobbly line: 'Crayon marks.' The marker: a row of dots: 'Marker marks.' The chunky brush dipped in paint: one wide stroke: 'Brush marks. Each tool makes its own kind of mark. Try any one, then another.'",
  }, [
    "Adult: crayon line, marker dots, brush stroke. 'Each tool makes its own mark. Try one, then another.'",
    "Adult: 'Crayon.' Line. 'Marker.' Dots. 'Brush.' Stroke.",
    "Adult: make one mark with each tool slowly, then slide the tools within reach.",
    "Make one mark with each of the three tools on the taped paper, then offer the tools. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "art-prek-marks-guided", title: "Marks with me",
    skillId: markTools, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["tools"],
    prompt: "Adult: hand the child the crayon and make one mark of your own beside them. Wait. Then offer the marker, then the brush. Ask 'Which tool did you use last?'",
    choices: choices(["Chunky brush", "Crayon", "Marker"], 0),
  }, [
    "Adult: hand over each tool in turn, make one mark of your own beside them, wait.",
    "Adult: 'Crayon.' Marks? 'Marker.' Marks?",
    "Adult: offer each tool in reach; a switch-operated spinner or a sponge stamp counts as a tool.",
    "Offer each tool in turn within reach; hand-under-hand only if the learner reaches for your hand. Record the level.",
  ], CTX),
  play({
    id: "art-prek-marks-independent", title: "Your marks with three tools",
    skillId: markTools, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["tools", "big-paper"],
    prompt: "Adult: all three tools and the paper in reach. Say only 'Make some marks.' Record independent when marks are made with at least two different tools while looking at the paper, with no model. Then ask which tools were used.",
    choices: choices(["Two or three tools", "One tool", "None"], 0),
  }, [
    "Adult: 'Make some marks.' Wait. Make one mark first only if needed and record prompted.",
    "Adult: 'Marks.' Wait.",
    "Adult: tools in reach; marks with any two count.",
    "Tools and paper in reach; wait. Record the level before touching the learner's hand.",
  ], CTX),
  play({
    id: "art-prek-marks-independent-match", title: "Which tool made this mark?",
    skillId: markTools, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["tools"],
    prompt: "Adult: point to three marks on the paper (a crayon line, marker dots, a brush stroke) and let the child place or point to the tool that made each.",
    choices: [
      { id: "m-crayon", label: "Wobbly waxy line", value: "Crayon", correct: true },
      { id: "m-marker", label: "Row of bright dots", value: "Marker", correct: true },
      { id: "m-brush", label: "Wide wet stroke", value: "Chunky brush", correct: true },
    ],
  }, [
    "Adult: 'Which tool made this?' Point to each mark.",
    "Adult: 'This mark. Which tool?'",
    "Adult: the child drags or points mark-then-tool.",
    "Point to each mark with the tools in reach; wait for a reach. Record each level.",
  ], CTX),
  play({
    id: "art-prek-marks-formative", title: "Marks with more than one tool?",
    skillId: markTools, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["tools"],
    prompt: "Adult: watch a few minutes of free marking. Marks with two or more tools while looking means colour naming comes next. One tool only, or marks without looking, means more free art-table time. Record the observation level.",
    choices: choices(["Two or more tools, looking", "One tool", "No marks today"], 0),
    rubric: observationRubric(
      ["makes marks with different tools on big paper", "Marks with at least two different tools while looking at the paper, after the materials alone", "After the adult makes one mark with each tool first."],
      ["tools", "Tools used with looking marks.", "None.", "One.", "Two or three."],
    ),
  }, [
    "Adult: watch the marking. How many tools?",
    "Adult: watch.",
    "Adult: watch for gaze at the paper and tools used.",
    "Watch a few minutes of marking; record the level.",
  ], CTX),
  play({
    id: "art-prek-marks-reteach", title: "Marks you can feel first",
    skillId: markTools, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["tools"],
    prompt: "Adult: if the tools are hard to hold or watch, start with marks you can feel. A tray of thin salt: drag a finger, poke a dot. Then finger paint on the paper. Then the chunky brush, then the crayon. Feel first, then see, then the tool.",
  }, [
    "Adult: salt tray with a finger, then finger paint, then brush, then crayon.",
    "Adult: 'Line! Dot!' in the salt.",
    "Adult: make a line and a dot in the salt tray slowly, then slide it within reach.",
    "Shallow salt tray in reach; make a line and a dot; offer the tray. Record engagement.",
  ], CTX),
  play({
    id: "art-prek-marks-transfer", title: "Chalk on the pavement",
    skillId: markTools, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-pavement-chalk"],
    assetRefs: ["tools"],
    prompt: "Adult, outside: chalk and a paintbrush with a pot of water. 'Make some marks.' Wait.",
    choices: choices(["Marks with both", "Marks with one", "No marks"], 0),
  }, [
    "Adult: chalk and water brush. 'Make some marks.' Wait.",
    "Adult: 'Marks.'",
    "Adult: both in reach; any marks count.",
    "Chalk and water brush in reach; wait; record the level.",
  ], CTX),
  play({
    id: "art-prek-marks-summative", title: "A whole page with three tools",
    skillId: markTools, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["tools", "big-paper"],
    prompt: "Adult: a fresh big paper and the three tools. 'Your marks.' Marks with all three tools while looking at the paper, with no model, is the skill demonstrated. The page is kept as the artifact with the child's consent. Record the observation level.",
    choices: choices(["All three tools alone", "Two tools", "One tool or hand-under-hand"], 0),
    rubric: observationRubric(
      ["makes marks with three tools on one page", "Marks with all three tools while looking at the paper, after 'your marks' alone", "After the adult makes the first mark with each tool."],
      ["tools", "Tools used with looking marks.", "None or one.", "Two.", "Three."],
    ),
  }, [
    "Adult: fresh paper, three tools. 'Your marks.' Wait.",
    "Adult: 'Your marks.'",
    "Adult: tools in reach; any three marks count.",
    "Fresh paper and tools in reach; wait; record the level. Keep the page with consent.",
  ], CTX),

  // ── point to the named colour ──
  play({
    id: "art-prek-color-instruction", title: "Red, blue, yellow",
    skillId: namedColor, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["colors"],
    prompt: "Adult: touch the red pot. 'Red.' Dip a finger and make a red dab. Touch the blue pot. 'Blue.' Blue dab. Yellow: 'Yellow.' Dab. 'Three colours. When I say a colour, you can find its pot with your finger or your eyes.'",
  }, [
    "Adult: touch red, 'red', dab. Blue. Yellow. 'Find the colour I say.'",
    "Adult: 'Red.' Dab. 'Blue.' Dab.",
    "Adult: touch and dab each colour slowly in a fixed order.",
    "Touch and dab each pot while naming it; pots stay in fixed places. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "art-prek-color-guided", title: "Where is blue?",
    skillId: namedColor, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["colors"],
    prompt: "Adult: 'Where is blue?' Wait. Narrow to two pots only if needed and record prompted. Then dab blue on the paper together.",
    choices: choices(["Blue", "Red", "Yellow"], 0),
  }, [
    "Adult: 'Where is blue?' Wait. Narrow to two only if needed.",
    "Adult: 'Blue. Where?'",
    "Adult: pots fixed; a look or reach is the answer.",
    "Three pots in reach; say 'blue' once; wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "art-prek-color-independent", title: "Find five colours",
    skillId: namedColor, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["colors"],
    prompt: "Adult: name a colour five times in mixed order (red, yellow, blue, red, yellow) and wait after each. Record independent when four of five are found by point, touch or gaze with no cue. Colour-vision differences are noted and the task adapted.",
    choices: choices(["Four or five found alone", "Found after I narrowed", "Not today"], 0),
  }, [
    "Adult: five colour names, mixed. Wait each time.",
    "Adult: 'Red?' Wait. Five times.",
    "Adult: pots fixed; gaze or reach counts.",
    "Five names with the pots in reach; record each level.",
  ], CTX),
  play({
    id: "art-prek-color-independent-match", title: "Match the object to its colour",
    skillId: namedColor, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["colors"],
    prompt: "Adult: a red block, a blue cup and a yellow duck. Say the colour and let the child place the object on the matching pot.",
    choices: [
      { id: "c-red", label: "Red block", value: "Red", correct: true },
      { id: "c-blue", label: "Blue cup", value: "Blue", correct: true },
      { id: "c-yellow", label: "Yellow duck", value: "Yellow", correct: true },
    ],
  }, [
    "Adult: 'Red.' Put the red one by the red pot. Then blue, yellow.",
    "Adult: 'Red?'",
    "Adult: the child drags or points object-then-pot.",
    "Three objects and three pots in reach; say each colour; wait for a reach. Record each level.",
  ], CTX),
  play({
    id: "art-prek-color-formative", title: "Found the colour alone?",
    skillId: namedColor, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["colors"],
    prompt: "Adult: 'Where is yellow?' and wait. Found alone means matching colour objects comes next. Needing two pots means more colour naming at the table. Record the observation level.",
    choices: choices(["Found alone", "After I narrowed to two", "Not today"], 0),
    rubric: observationRubric(
      ["points to the named colour", "Four of five named colours found by point, touch or gaze after the name alone", "After the adult narrows to two pots."],
      ["found", "Colours found.", "Fewer than two of five.", "Two or three.", "Four or five."],
    ),
  }, [
    "Adult: 'Where is yellow?' Wait.",
    "Adult: 'Yellow?'",
    "Adult: pots fixed; wait.",
    "Say 'yellow' once; wait; record the level.",
  ], CTX),
  play({
    id: "art-prek-color-reteach", title: "One colour, everywhere",
    skillId: namedColor, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["colors"],
    prompt: "Adult: if three colours blur, live with one for a day. Red day: red pot, red block, red scarf, red dab on everyone's hand. 'Red, red, red.' Tomorrow blue. The name sticks to one colour at a time; then two pots side by side, then three.",
  }, [
    "Adult: red day, everything red. Tomorrow blue. Then two pots, then three.",
    "Adult: 'Red. Red. Red.'",
    "Adult: one colour's objects gathered; name it while touching each.",
    "Gather red objects in reach and name each while touching it. Record engagement.",
  ], CTX),
  play({
    id: "art-prek-color-transfer", title: "Find red at the shop",
    skillId: namedColor, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-grocery-colours"],
    assetRefs: ["colors"],
    prompt: "Adult, at the shop: by the fruit, 'Where is red?' Wait for a point or look.",
    choices: choices(["Found red", "Did not find it"], 0),
  }, [
    "Adult: 'Where is red?' Wait.",
    "Adult: 'Red?'",
    "Adult: gaze counts.",
    "Say 'red' once by the fruit; wait; record the level.",
  ], CTX),
  play({
    id: "art-prek-color-summative", title: "Six colour names",
    skillId: namedColor, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["colors"],
    prompt: "Adult: six colour names in mixed order across the session, waiting after each. Five of six found with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six found alone", "Three or four", "Only after I narrowed"], 0),
    rubric: observationRubric(
      ["finds named colours across a session", "Five or six of six colours found after the name alone", "After the adult narrows to two pots."],
      ["found", "Colours found.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six names, mixed. Wait each time.",
    "Adult: 'Blue?' Six times.",
    "Adult: pots fixed each time.",
    "Six names with the pots in reach; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── squeeze and roll dough ──
  play({
    id: "art-prek-dough-instruction", title: "Squeeze, pat, roll",
    skillId: dough, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["dough-shapes"],
    prompt: "Adult: take a lump of dough. 'Squeeze!' Squeeze it in your fist. 'Pat, pat, pat.' Pat it flat into a pancake. 'Roll.' Roll it between your palms into a ball, then on the table into a snake. 'Squeeze, pat, roll. Three things hands can do with dough.'",
  }, [
    "Adult: squeeze, pat flat, roll a ball, roll a snake. 'Three things hands do with dough.'",
    "Adult: 'Squeeze. Pat. Roll.'",
    "Adult: do each action slowly where the child can see the dough change.",
    "Squeeze, pat and roll a lump of dough slowly in view, then offer a lump. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "art-prek-dough-guided", title: "Squeeze with me",
    skillId: dough, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["dough-shapes"],
    prompt: "Adult: hand over a lump. 'Squeeze!' Squeeze yours alongside. Then 'pat', then 'roll'. Hand-under-hand only if the child reaches for your hand, and record partner-assisted. Then ask 'What did we make?'",
    choices: choices(["Ball", "Snake", "Pancake"], 0),
  }, [
    "Adult: lump in hand. 'Squeeze.' 'Pat.' 'Roll.' Alongside.",
    "Adult: 'Squeeze!' 'Roll!'",
    "Adult: lump in the child's hands or on a tray; any squeeze, pat or roll counts.",
    "Place a lump in reach; model each action alongside; hand-under-hand only on the learner's reach. Record the level.",
  ], CTX),
  play({
    id: "art-prek-dough-independent", title: "Your dough, your shapes",
    skillId: dough, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["dough-shapes"],
    prompt: "Adult: a lump of dough in reach. Say only 'Dough time.' Record independent when at least two of squeeze, pat and roll happen with no model. Then ask what shape came out.",
    choices: choices(["Snake", "Ball", "Pancake"], 0),
  }, [
    "Adult: 'Dough time.' Wait. Model one action only if needed and record prompted.",
    "Adult: 'Dough.' Wait.",
    "Adult: lump in reach; any two actions count.",
    "Lump in reach; wait. Record the level before touching the learner's hand.",
  ], CTX),
  play({
    id: "art-prek-dough-independent-match", title: "Which hands made which shape?",
    skillId: dough, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["dough-shapes"],
    prompt: "Adult: show the three shapes and ask 'Which one did rolling on the table make? Which one did patting make?' Let the child place or point to the shape.",
    choices: [
      { id: "d-ball", label: "Rolling between palms", value: "Ball", correct: true },
      { id: "d-snake", label: "Rolling on the table", value: "Snake", correct: true },
      { id: "d-pancake", label: "Patting flat", value: "Pancake", correct: true },
    ],
  }, [
    "Adult: 'Rolling on the table made...?' Point to the shape.",
    "Adult: 'Roll. Which?'",
    "Adult: the child drags or points action-then-shape.",
    "Three shapes in reach; say each action with a gesture; wait for a reach. Record each level.",
  ], CTX),
  play({
    id: "art-prek-dough-formative", title: "Two actions alone?",
    skillId: dough, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["dough-shapes"],
    prompt: "Adult: 'Dough time' and wait. Two or more actions with no model means tear-and-stick collage comes next. One or none, or declining to touch, means more sensory play with softer dough. Record the observation level; declining to touch is not observed, never failure.",
    choices: choices(["Two or more actions alone", "After my model", "Did not touch today"], 0),
    rubric: observationRubric(
      ["squeezes, pats and rolls dough", "At least two of squeeze, pat and roll with no model", "After the adult models each action."],
      ["actions", "Actions produced.", "None.", "One.", "Two or three."],
    ),
  }, [
    "Adult: 'Dough time.' Wait.",
    "Adult: 'Dough.'",
    "Adult: lump in reach; wait.",
    "Lump in reach; wait; record the level.",
  ], CTX),
  play({
    id: "art-prek-dough-reteach", title: "Dough in a bag",
    skillId: dough, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["dough-shapes"],
    prompt: "Adult: if the dough feels too sticky to touch, put it in a clear zip bag. Squeeze the bag: the dough moves but the hands stay clean. Pat the bag flat. Roll the bag. When the bag is fun, open it a little, then take the dough out.",
  }, [
    "Adult: dough in a clear bag. Squeeze, pat, roll the bag. Then open it a little.",
    "Adult: 'Squeeze the bag!'",
    "Adult: bag in reach; squeezing the bag counts.",
    "Dough in a sealed bag in reach; model a squeeze; wait. Record engagement.",
  ], CTX),
  play({
    id: "art-prek-dough-transfer", title: "Bread dough in the kitchen",
    skillId: dough, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-bread-dough"],
    assetRefs: ["dough-shapes"],
    prompt: "Adult, at home: a small ball of bread or cookie dough. 'Your dough.' Watch for squeeze, pat or roll.",
    choices: choices(["Two or more actions", "One or none"], 0),
  }, [
    "Adult: 'Your dough.' Wait.",
    "Adult: 'Dough.'",
    "Adult: lump in reach; any actions count.",
    "Lump in reach; wait; record the level.",
  ], CTX),
  play({
    id: "art-prek-dough-summative", title: "A ball and a snake",
    skillId: dough, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["dough-shapes"],
    prompt: "Adult: a fresh lump. 'Make a ball. Now make a snake.' Both shapes made (roughly) with no model, after squeezing and patting along the way, is the skill demonstrated. The shapes are kept or photographed with the child's consent. Record the observation level.",
    choices: choices(["Ball and snake alone", "One shape", "Only hand-under-hand"], 0),
    rubric: observationRubric(
      ["shapes dough on request", "A rough ball and a rough snake made after the request alone", "After the adult models each shape."],
      ["shapes", "Shapes made.", "None.", "One.", "Both."],
    ),
  }, [
    "Adult: 'Make a ball. Make a snake.' Wait.",
    "Adult: 'Ball.' 'Snake.'",
    "Adult: lump in reach; rough shapes count.",
    "Lump in reach; ask once per shape; wait; record the level. Keep the shapes with consent.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "creative-arts-prek-fall-2026",
  title: "Creative Arts · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-art"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("the Art Table", "big taped paper, a chunky crayon, marker and brush, three colour pots, dough and a salt tray"),
  assets,
  activities,
};

export const creativeArtsPreKFall2026: ContentPack = sealPreKPack(draft, [markTools, namedColor, dough],
  "K12-5: first PRE_K-labelled Muse pack. The Art Table: marks with three tools, pointing to named colours, squeezing and rolling dough; the artwork is the artifact, nothing judged for looks, observation-ladder rubrics.");
