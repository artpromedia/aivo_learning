/**
 * Creative arts, PreK — Fall 2026 (K12-5 B09, Muse).
 *
 * First PRE_K-labelled Muse pack, on the draft `k12w5-prek-art` repair
 * graph (early-childhood specialist review pending). One play routine, the
 * Big Paper Studio: large paper taped to the table, a chunky crayon, a
 * marker and a fat brush, three color cards (red, blue, yellow) and two
 * colored hoops with objects to match.
 *
 *   1. aivo.art.prek.mark-with-tools — make marks on big paper with a
 *      crayon, a marker and a chunky brush;
 *   2. aivo.art.prek.point-named-color — point to red, blue or yellow when
 *      someone says the color;
 *   3. aivo.art.prek.match-color-objects — put red things in the red hoop
 *      and blue things in the blue hoop.
 *
 * The artwork itself is the artifact; evidence names what the adult saw
 * the learner do with materials, never a mark count or a judgement of
 * beauty. Adapted grips, sponges and switch-operated spinners are valid
 * tools, and colour-vision differences are noted and the task adapted.
 * Checks are observations on the PreK ladder (see prek-shared.ts). Nothing
 * is timed.
 */
import type { Asset, ContentPack } from "../types.js";
import {
  PREK_DEFAULT_ADAPTATIONS,
  PREK_K12W5_DATE,
  PREK_ORIENTATION_TAG,
  preKAccuracyCriterion,
  preKChoices,
  preKLevelAdaptations,
  preKObservationCriterion,
  preKPlayFactory,
  sealPreKPack,
} from "./prek-shared.js";

const markTools = "aivo.art.prek.mark-with-tools";
const namedColor = "aivo.art.prek.point-named-color";
const matchColor = "aivo.art.prek.match-color-objects";

const TOOLS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 110"><rect width="300" height="110" fill="#fff"/><rect x="20" y="40" width="80" height="24" rx="4" fill="#e05252" stroke="#8a2a2a" stroke-width="2"/><path d="M100 40 l18 12 l-18 12z" fill="#f4a3a3" stroke="#8a2a2a" stroke-width="2"/><rect x="130" y="40" width="80" height="24" rx="6" fill="#4a90d9" stroke="#1f4e85" stroke-width="2"/><rect x="210" y="46" width="14" height="12" fill="#1f4e85"/><rect x="240" y="48" width="40" height="10" rx="3" fill="#8d6e63"/><path d="M226 38 h16 v30 h-16z" fill="#f4d35e" stroke="#9a7b10" stroke-width="2"/><g font-family="sans-serif" font-size="11" text-anchor="middle" fill="#222"><text x="60" y="90">crayon</text><text x="170" y="90">marker</text><text x="255" y="90">brush</text></g></svg>`;
const BIG_PAPER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><rect width="300" height="200" fill="#d7ccc8"/><rect x="20" y="20" width="260" height="160" fill="#fff" stroke="#999" stroke-width="2"/><path d="M50 60 q30 40 60 10 t60 20" stroke="#e05252" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M60 130 h80" stroke="#4a90d9" stroke-width="6" stroke-linecap="round"/><circle cx="200" cy="120" r="6" fill="#f4d35e"/><circle cx="225" cy="135" r="6" fill="#f4d35e"/><circle cx="245" cy="110" r="6" fill="#f4d35e"/><path d="M180 60 l20 20 l20 -20 l20 20" stroke="#66bb6a" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`;
const COLOR_CARDS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 120"><rect width="330" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#e05252"/><rect x="115" y="10" width="100" height="100" rx="8" fill="#4a90d9"/><rect x="220" y="10" width="100" height="100" rx="8" fill="#f4d35e"/></g></svg>`;
const HOOPS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 130"><rect width="320" height="130" fill="#fff"/><ellipse cx="85" cy="70" rx="70" ry="45" fill="none" stroke="#e05252" stroke-width="8"/><ellipse cx="235" cy="70" rx="70" ry="45" fill="none" stroke="#4a90d9" stroke-width="8"/><circle cx="60" cy="65" r="12" fill="#e05252"/><rect x="90" y="60" width="26" height="20" fill="#e05252"/><rect x="205" y="55" width="28" height="28" fill="#4a90d9"/><circle cx="260" cy="75" r="12" fill="#4a90d9"/></svg>`;
const PAINT_POTS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#fff"/><path d="M30 30 h50 l-5 55 h-40z" fill="#fff" stroke="#333" stroke-width="2"/><ellipse cx="55" cy="30" rx="25" ry="7" fill="#e05252"/><path d="M120 30 h50 l-5 55 h-40z" fill="#fff" stroke="#333" stroke-width="2"/><ellipse cx="145" cy="30" rx="25" ry="7" fill="#4a90d9"/></svg>`;

const assets: Asset[] = [
  { id: "three-tools", kind: "inline_svg", src: TOOLS_SVG, alt: "Three mark-making tools in a row: a red chunky crayon, a blue marker and a fat brush with a yellow tip." },
  { id: "big-paper", kind: "inline_svg", src: BIG_PAPER_SVG, alt: "A large sheet of white paper taped to a table with a red wavy line, a blue straight line, yellow dots and a green zigzag on it." },
  { id: "color-cards", kind: "inline_svg", src: COLOR_CARDS_SVG, alt: "Three color cards side by side: red, blue and yellow." },
  { id: "color-hoops", kind: "inline_svg", src: HOOPS_SVG, alt: "A red hoop holding a red ball and a red block, and a blue hoop holding a blue block and a blue ball." },
  { id: "paint-pots", kind: "inline_svg", src: PAINT_POTS_SVG, alt: "Two paint pots, one with red paint and one with blue paint." },
];

const play = preKPlayFactory({
  contextTag: "context:big-paper-studio",
  realObjects: "Large paper taped down, a chunky crayon, a fat marker, a wide brush or sponge with adapted grips, big color cards and chunky colored objects too large to swallow are on the table before each prompt",
});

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
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult runs the studio at the real table with the big paper, tools, color cards and hoops while the screen mirrors them; the child answers by making marks, pointing, placing an object or saying a color word. Evidence is recorded on the observation ladder as what the adult saw the child do with materials, never as a judgement of the artwork.",
      supports: ["adult-run studio with real tools and paper beside the screen", "pointing and placing accepted in place of spoken color words"],
    },
    SUPPORTED: {
      description: "One tool, one color or one object at a time, with the adult modeling once before each new kind of task and then waiting; cards never exceed three and a model mark can be repeated on request.",
      supports: ["model-then-wait on every new task type", "one tool or object at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Making a mark, pointing to a card or saying one word ('red', 'brush') is a complete answer; the adult names the colors before the child responds and never asks for a sentence.",
      supports: ["single-word, pointing or mark-making answers", "adult names each color first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by making a mark with an adapted grip or switch-operated tool, pointing, eye gaze, reaching, placing an object or pressing a color on AAC; nothing requires speech, and the cards, hoops and objects stay in fixed places. Colour-vision differences are noted and the task adapted.",
      supports: ["eye gaze and reaching recorded as pointing; switch-operated spinner or sponge stamp as a valid tool", "AAC buttons for red, blue, yellow and 'more paper'"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs the studio with taped-down paper, adapted-grip tools and chunky colored objects; the screen only mirrors the table. A grasp, a mark of any kind, a reach, gaze or hand-over is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available. Declining to touch a material is not observed.",
      supports: ["taped paper, adapted-grip tools and chunky colored objects laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "creative-arts-prek-orient", title: "Welcome to the big paper studio",
      skillId: markTools, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:big-paper-studio"],
      assetRefs: ["big-paper", "three-tools"],
      prompt: "Big paper, three tools and lots of color. Adult: this first lesson only watches what the child already does with art materials. Tape the paper down, set out the crayon, marker and brush, the three color cards and the hoops with objects. Watch for three things: does the child make marks with the tools, point to a color you name, and put objects in the hoop of their color? Record each as independent, prompted, partner-assisted or not observed; note any colour-vision difference. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: tape the paper, set out the three tools, color cards and hoops. Say 'studio time'. Today we only watch what the child already does.",
      "Adult: 'Paper. Tools. Colors.' Set out and watch.",
      "Adult: place the paper, tools, cards and objects within reach and let the child look, reach or mark. Nothing to answer yet.",
      "Tape the large paper down and set the adapted-grip tools, big cards and chunky objects within reach; let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · make marks with three tools ──
    play({
      id: "creative-arts-prek-marks-instruction", title: "Crayon, marker, brush: each one makes a mark",
      skillId: markTools, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["three-tools", "big-paper"],
      prompt: "Adult: pick up the crayon, press it to the paper and drag: 'Crayon makes a mark!' Put it down. Marker: 'Marker makes a mark!' Brush dipped in paint: 'Brush makes a mark!' Look at the paper: 'Three tools, three marks, all mine.' Say: 'Every tool can make its own mark. You can hold it any way that works for your hand, or use the spinner or the sponge stamp.'",
    }, [
      "Adult: crayon on the paper, drag: 'crayon makes a mark!'. Marker: 'a mark!'. Brush: 'a mark!'. 'Hold it any way that works.'",
      "Adult: crayon. Mark. Marker. Mark. Brush. Mark.",
      "Adult: make one mark with each tool slowly, lifting it to show the mark each time. No words needed from the child.",
      "Make one mark with each adapted-grip tool on the taped paper in the learner's view, lifting the tool to show the mark. Offer the crayon to the learner's hand. The learner watches, grasps or passes.",
    ]),
    play({
      id: "creative-arts-prek-marks-guided", title: "Which tool will you try?",
      skillId: markTools, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["three-tools"],
      prompt: "Adult: hold out the three tools and ask: 'Which one will you try?' Any tool is right; the child takes one, points to one or taps one, then makes a mark with it while you watch the paper together.",
      choices: [
        { id: "try-crayon", label: "Crayon", correct: true },
        { id: "try-marker", label: "Marker", correct: true },
        { id: "try-brush", label: "Brush", correct: true },
      ],
    }, [
      "Adult: hold out the three tools. 'Which one will you try?' Any is right; then a mark together.",
      "Adult: tools out. 'Which?' Mark.",
      "Adult: hold the three tools steady in fixed places; a reach, gaze or AAC choice counts, then place that tool in the hand or in the switch spinner.",
      "Hold the three adapted-grip tools within reach and wait. Record the reach or gaze, then place that tool in the learner's hand or fit it to the spinner.",
    ]),
    play({
      id: "creative-arts-prek-marks-independent", title: "Make marks with all three",
      skillId: markTools, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["three-tools", "big-paper"],
      prompt: "Adult: lay the three tools beside the paper and say only: 'Make marks.' Wait. Record independent if the child makes marks with all three tools while looking at the paper, with no model; prompted if you had to make one mark with each tool first; partner-assisted if marks were hand-under-hand. A switch-operated spinner or sponge stamp is a valid tool and is recorded as such.",
      choices: [
        { id: "used-crayon", label: "Crayon", correct: true },
        { id: "used-marker", label: "Marker", correct: true },
        { id: "used-brush", label: "Brush", correct: true },
      ],
    }, [
      "Adult: three tools by the paper. 'Make marks.' Wait. Make one mark with each tool first only if needed and record prompted.",
      "Adult: tools. 'Make marks.' Wait.",
      "Adult: tools within reach, paper taped; marks with any grip, the spinner or the sponge stamp count.",
      "Lay the adapted-grip tools beside the taped paper and wait. Record grasping and marking before any help; hand-under-hand marks are partner-assisted.",
    ]),
    play({
      id: "creative-arts-prek-marks-formative", title: "Marks with three tools?",
      skillId: markTools, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["big-paper"],
      prompt: "Adult: look at the paper together. If marks were made with all three tools after they were simply offered, the next step is making dots, lines and zigzags. If marks came only after you modelled each tool, more free marking with a favorite tool comes next. Record the observation level; the look of the marks is never judged.",
      choices: preKChoices(["Made marks with all three tools after they were offered", "Made marks after one was modelled with each tool", "Did not pick up a tool today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("makes marks with three tools", "Makes marks with the crayon, the marker and the brush (or valid adapted tools) while looking at the paper after they are offered, with no model", "Makes marks after the adult makes one mark with each tool first."),
          preKAccuracyCriterion("three-tools-used", "Each of the three tools left a mark on the paper.", "No tool used, or no mark made.", "One or two tools left marks.", "All three tools left marks."),
        ],
      },
    }, [
      "Adult: look at the paper together. Marks from all three tools, offered only?",
      "Adult: paper. Three marks?",
      "Adult: look at the paper; marks from any grip, spinner or stamp count for each tool.",
      "Look at the taped paper together and touch each mark. Record which tools left marks before any help. Not observed is a valid record.",
    ]),
    play({
      id: "creative-arts-prek-marks-reteach", title: "Tool in the hand, hand on the paper",
      skillId: markTools, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["three-tools"],
      prompt: "Adult: if a tool stays untouched, bring the paper to it. Tape a small sheet right under the child's hand. Place the chunky crayon in the hand with an adapted grip, rest your hand over theirs and move once: 'Look, a mark!' Lift your hand away and wait. If the tool is dropped, try the sponge stamp: one press, one mark. The mark arriving under the hand makes the tool worth holding.",
    }, [
      "Adult: paper right under the hand. Crayon in an adapted grip, your hand over theirs, one move: 'a mark!'. Lift away, wait. Try the sponge stamp if needed.",
      "Adult: paper under the hand. Crayon in. One move. 'Mark!' Wait.",
      "Adult: tape paper under the child's hand, place the tool with a grip, guide one mark, lift away and wait. The child watches, holds or marks.",
      "Tape paper under the learner's hand, place the adapted-grip crayon or fit the switch spinner, guide one mark hand-under-hand, then wait. Record holding or marking; nothing is scored.",
    ]),
    play({
      id: "creative-arts-prek-marks-transfer", title: "Chalk on the sidewalk",
      skillId: markTools, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:sidewalk"],
      assetRefs: ["three-tools"],
      prompt: "Adult, outside: fat chalk and a wet brush on the sidewalk. Say only: 'Make marks.' The child makes marks with both while looking at the ground.",
      choices: [
        { id: "used-chalk", label: "Chalk", correct: true },
        { id: "used-wet-brush", label: "Wet brush", correct: true },
      ],
    }, [
      "Adult: chalk and a wet brush outside. 'Make marks.' Wait; model one mark only if needed.",
      "Adult: chalk. Brush. 'Make marks.' Wait.",
      "Adult: tools within reach on the ground; marks with any grip count.",
      "Set fat chalk and a wet brush within the learner's reach on the sidewalk and wait. Record grasping and marking before helping.",
    ]),
    play({
      id: "creative-arts-prek-marks-summative", title: "A new paper, three tools",
      skillId: markTools, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["three-tools", "big-paper"],
      prompt: "Adult: a fresh sheet and the three tools, offered with only 'make marks'. Record the observation level; marks with all three tools while looking at the paper, with no model, is the skill demonstrated. The paper is kept as the artifact with the child's consent.",
      choices: [
        { id: "sum-crayon", label: "Crayon", correct: true },
        { id: "sum-marker", label: "Marker", correct: true },
        { id: "sum-brush", label: "Brush", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("makes marks with three tools on a fresh sheet", "Makes marks with all three tools (or valid adapted tools) while looking at the paper after 'make marks' alone", "Makes marks after the adult makes one mark with each tool first."),
          preKAccuracyCriterion("fresh-sheet", "Each tool left a mark on the fresh sheet.", "No mark made.", "One or two tools left marks.", "All three tools left marks."),
        ],
      },
    }, [
      "Adult: fresh sheet, three tools. 'Make marks.' Wait; model one mark per tool only if needed and record prompted.",
      "Adult: new paper. Tools. 'Make marks.' Wait.",
      "Adult: tools within reach on the taped sheet; marks with any grip, spinner or stamp count.",
      "Tape a fresh sheet and lay the adapted-grip tools in reach, then wait. Record grasping and marking before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · point to the color I hear ──
    play({
      id: "creative-arts-prek-color-instruction", title: "Red, blue, yellow",
      skillId: namedColor, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["color-cards"],
      prompt: "Adult: lay out the three color cards. Touch the red card: 'Red.' Hold a red crayon on it: 'Red, like this crayon.' Touch the blue card: 'Blue.' The yellow card: 'Yellow.' Say: 'When I hear a color, my finger finds it.' Say each color once more and point, with the child's hand resting on yours if they like.",
    }, [
      "Adult: touch red, 'red', red crayon on it. Blue, 'blue'. Yellow, 'yellow'. 'I hear a color, my finger finds it.' Again with the child's hand on yours.",
      "Adult: 'Red.' Touch. 'Blue.' Touch. 'Yellow.' Touch.",
      "Adult: say each color and touch its card slowly, leaving your finger there. No words needed from the child.",
      "Lay the three big color cards in the learner's view, say each color and set a matching chunky object on it. Offer your hand for the learner's to rest on during a second round. The learner watches, reaches or passes.",
    ]),
    play({
      id: "creative-arts-prek-color-guided", title: "Point to red",
      skillId: namedColor, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["color-cards"],
      prompt: "Adult: with the three cards out, say: 'Point to red.' Run your finger along the row as you ask. The child points to, touches or looks at the red card, or taps it on the screen.",
      choices: preKChoices(["Red", "Blue", "Yellow"], 0),
    }, [
      "Adult: three cards. 'Point to red.' Run your finger along the row.",
      "Adult: 'Red? Point.' Finger along the row.",
      "Adult: cards steady in fixed places; a reach, gaze or AAC 'red' counts after you say the word.",
      "Set the big cards in reach, say 'red' once and wait. Record the reach or gaze before pointing.",
    ]),
    play({
      id: "creative-arts-prek-color-independent", title: "Find blue",
      skillId: namedColor, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["color-cards"],
      prompt: "Adult: three cards out. Say only: 'Blue.' Then wait. Record independent if the child points to, touches or looks at the blue card with no cue; prompted if you had to narrow the row to two cards.",
      choices: preKChoices(["Yellow", "Blue", "Red"], 1),
    }, [
      "Adult: cards out. 'Blue.' Wait. Narrow to two cards only if needed and record prompted.",
      "Adult: 'Blue.' Wait.",
      "Adult: cards steady; wait for a reach, gaze or button press toward blue.",
      "Set the big cards in reach, say 'blue' once and wait. Record the response level first; narrow the cards only afterward if needed.",
    ]),
    play({
      id: "creative-arts-prek-color-independent-match", title: "The color I say, the thing you touch",
      skillId: namedColor, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["color-hoops", "color-cards"],
      prompt: "Adult: a red block, a blue ball and a yellow cup on the table. Say one color at a time and wait each time. The child touches or looks at the object of that color, or matches the spoken color to the object on the screen. Record independent when all three are found with no cue.",
      choices: [
        { id: "say-red", label: "Red (said aloud)", value: "Red block", correct: true },
        { id: "say-blue", label: "Blue (said aloud)", value: "Blue ball", correct: true },
        { id: "say-yellow", label: "Yellow (said aloud)", value: "Yellow cup", correct: true },
      ],
    }, [
      "Adult: three colored objects. Say one color, wait. Narrow to two only if needed and record prompted.",
      "Adult: 'Red.' Wait. 'Blue.' Wait. 'Yellow.' Wait.",
      "Adult: objects in fixed places; a touch, reach, gaze or button press toward the named color counts each time.",
      "Set three chunky colored objects in reach and say one color at a time. Record the reach or gaze each time before pointing.",
    ]),
    play({
      id: "creative-arts-prek-color-formative", title: "Point to yellow",
      skillId: namedColor, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["color-cards"],
      prompt: "Adult: say 'yellow' and wait. If the child finds yellow (and has found four of five named colors across the session) with no cue, the next step is matching things of the same color. If the row has to be narrowed to two, more color play with favorite objects comes next. Note any colour-vision difference. Record the observation level.",
      choices: preKChoices(["Yellow", "Red", "Blue"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds a named color among three", "Points to, looks at or touches the named color on four of five names with no cue", "Finds the color after the adult narrows the row to two cards."),
          preKAccuracyCriterion("named-color", "The card or object indicated is the color named.", "No color indicated, or a different one each time.", "The named color on two or three of five.", "The named color on four or five of five."),
        ],
      },
    }, [
      "Adult: 'Yellow.' Wait. Narrow to two only if needed.",
      "Adult: 'Yellow.' Wait.",
      "Adult: cards steady; wait for a reach, gaze or button press toward yellow.",
      "Say 'yellow' once with the big cards in reach and wait. Record the level before any help. Not observed is a valid record.",
    ]),
    play({
      id: "creative-arts-prek-color-reteach", title: "Two colors, then three",
      skillId: namedColor, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["color-cards"],
      prompt: "Adult: if three colors blur, keep two. Red and blue cards only, far apart. 'Red.' Point and wait. 'Blue.' Point and wait. Then make red the color of the day: red crayon, red cup, red sock, naming it each time. One color lived with all day is a color the ear knows. Add yellow back when two are sure.",
    }, [
      "Adult: red and blue only, far apart. 'Red.' Point, wait. 'Blue.' Point, wait. Make red the color of the day. Add yellow later.",
      "Adult: two cards. 'Red.' 'Blue.' Red all day. Yellow later.",
      "Adult: two cards far apart, say and point to each, then name red things all day. The child watches, reaches or touches.",
      "Set two big cards far apart, say and touch each, then set a chunky red object in the learner's reach and name it. Record watching or reaching; nothing is scored.",
    ]),
    play({
      id: "creative-arts-prek-color-transfer", title: "Find your red sock",
      skillId: namedColor, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:getting-dressed"],
      assetRefs: ["color-cards"],
      prompt: "Adult, at dressing time: a red sock and a blue sock on the bed. 'Find your red sock.' The child points to, touches or looks at the red sock.",
      choices: preKChoices(["Red sock", "Blue sock"], 0),
    }, [
      "Adult: red sock, blue sock. 'Find your red sock.' Wait.",
      "Adult: 'Red sock?' Wait.",
      "Adult: socks in fixed places; a reach, gaze or button press toward the red sock counts.",
      "Hold a red sock and a blue sock within reach, say 'red' once and wait. Record the reach or gaze before helping.",
    ]),
    play({
      id: "creative-arts-prek-color-summative", title: "Five colors across the studio",
      skillId: namedColor, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["color-cards", "color-hoops"],
      prompt: "Adult: five color names across the session (blue, red, yellow, blue, red), each with cards or objects of all three colors in view and a wait. Record the observation level for the set; four of five found with no cue is the skill demonstrated. Note any colour-vision difference and the adaptation used.",
      choices: preKChoices(["Blue", "Yellow"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds five named colors", "Points to, looks at or touches the named color on at least four of five names with no cue", "Finds colors after the adult narrows the row to two."),
          preKAccuracyCriterion("five-colors", "The color indicated matches the word each time.", "Fewer than three of five matched.", "Three of five matched.", "Four or five of five matched."),
        ],
      },
    }, [
      "Adult: five color names across the session, three colors in view each time. Say the word once and wait. Narrow only if needed and record prompted.",
      "Adult: color. Wait. Five times.",
      "Adult: three colors in view each time; reaches, gazes or button presses count.",
      "Five color names with big cards or chunky objects in reach. Record the reach or gaze each time before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · match things of the same color ──
    play({
      id: "creative-arts-prek-match-instruction", title: "Red things in the red hoop",
      skillId: matchColor, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["color-hoops"],
      prompt: "Adult: lay out the red hoop and the blue hoop. Pick up a red block, hold it over the red hoop: 'Red block, red hoop. Same!' Drop it in. Blue ball over the blue hoop: 'Blue ball, blue hoop. Same!' In. Say: 'Things that are the same color go in the hoop of that color. We look at the thing, we look at the hoop, we match.'",
    }, [
      "Adult: red block over the red hoop: 'same!'. In. Blue ball over the blue hoop: 'same!'. In. 'Look at the thing, look at the hoop, match.'",
      "Adult: red, red hoop. In. Blue, blue hoop. In.",
      "Adult: hold each object over its hoop, then drop it in, pointing to the hoop first. No words needed from the child.",
      "Lay the two hoops on the table, hold a chunky red object over the red hoop and drop it in, then a blue one. Offer a red object to the learner's hand. The learner watches, reaches or passes.",
    ]),
    play({
      id: "creative-arts-prek-match-guided", title: "Which hoop for the red block?",
      skillId: matchColor, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["color-hoops"],
      prompt: "Adult: hand the child a red block and hold it beside each hoop in turn. Ask: 'Which hoop?' The child drops it in the red hoop, points to it or taps it on the screen.",
      choices: preKChoices(["Red hoop", "Blue hoop"], 0),
    }, [
      "Adult: give a red block, hold it beside each hoop. 'Which hoop?'",
      "Adult: red block. Beside each. 'Which?'",
      "Adult: block in the child's hand or on the table, hoops steady; placing, reaching, a gaze or AAC 'red' all count.",
      "Offer the chunky red block to the learner's hand with the two hoops in reach and wait. Record the placement, reach or gaze before guiding.",
    ]),
    play({
      id: "creative-arts-prek-match-independent", title: "Sort the six by color",
      skillId: matchColor, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["color-hoops"],
      prompt: "Adult: six objects (three red, three blue) on the table and the two hoops. Say only: 'Put each one in its hoop.' Wait. Record independent if all six go into the hoop of their color with no cue; prompted if you had to hold one object beside each hoop; partner-assisted if placements were hand-guided.",
      choices: [
        { id: "red-block", label: "Red block", value: "red-hoop", correct: true },
        { id: "red-ball", label: "Red ball", value: "red-hoop", correct: true },
        { id: "red-cup", label: "Red cup", value: "red-hoop", correct: true },
        { id: "blue-block", label: "Blue block", value: "blue-hoop", correct: true },
        { id: "blue-ball", label: "Blue ball", value: "blue-hoop", correct: true },
        { id: "blue-cup", label: "Blue cup", value: "blue-hoop", correct: true },
      ],
    }, [
      "Adult: six objects, two hoops. 'Put each one in its hoop.' Wait. Hold one beside each hoop only if needed and record prompted.",
      "Adult: objects. 'In its hoop.' Wait.",
      "Adult: objects within reach, hoops in fixed places; the child places, or points object-then-hoop for you to move.",
      "Set six chunky colored objects beside the two hoops and wait. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "creative-arts-prek-match-formative", title: "All in the hoop of their color?",
      skillId: matchColor, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["color-hoops"],
      prompt: "Adult: after the child sorts, look at the hoops together. If all six are in the hoop of their color with no cue, the next step is painting with a chosen color. If objects are mixed or left out, more two-object matching with very different colors comes next. Note any colour-vision difference. Record the observation level.",
      choices: preKChoices(["All six in the hoop of their color", "Four or five of six in the right hoop", "Objects left on the table"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("matches six objects to hoops by color", "Places or directs every one of six objects into the hoop of its color after 'put each one in its hoop' alone", "Places objects after the adult holds one beside each hoop."),
          preKAccuracyCriterion("by-color", "Every object is in the hoop of its color.", "Objects left out, or hoops mixed throughout.", "Four or five of six in the right hoop.", "All six in the right hoop."),
        ],
      },
    }, [
      "Adult: look at the hoops together. All six in the hoop of their color?",
      "Adult: hoops. All in? Right colors?",
      "Adult: point into each hoop slowly and wait for a nod, a gaze at a stray object, or a tap on the yes or no cards.",
      "Touch each hoop and each remaining object in turn and wait. Record the learner's reach or gaze toward any stray object; nothing is required.",
    ]),
    play({
      id: "creative-arts-prek-match-reteach", title: "Hold it against the hoop",
      skillId: matchColor, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["color-hoops"],
      prompt: "Adult: if colors get mixed, make the match touch. Hold the red block right against the red hoop: 'Same? Yes!' Against the blue hoop: 'Same? No.' Let the child hold the block against each hoop too. Touching the color to the color makes same and different something the hand can check. Then try the six objects again.",
    }, [
      "Adult: red block against the red hoop: 'same? yes!'. Against the blue hoop: 'same? no'. Let the child hold it against each. Then six objects again.",
      "Adult: against red. 'Same!' Against blue. 'No.' Child tries. Then six.",
      "Adult: hold each object against each hoop in turn with a yes or no face, then let the child hold it against them. The child watches, touches or places.",
      "Hold a chunky red object against each hoop in turn, then guide the learner's hand to hold it against each hoop. Record watching or joining; nothing is scored.",
    ]),
    play({
      id: "creative-arts-prek-match-transfer", title: "Red and blue blocks in their baskets",
      skillId: matchColor, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:block-corner"],
      assetRefs: ["color-hoops"],
      prompt: "Adult, at the block corner: a red basket and a blue basket, red and blue blocks on the floor. Say only: 'Blocks in their baskets.' The child sorts them by color, or matches them on the screen.",
      choices: [
        { id: "red-blocks", label: "Red blocks", value: "Red basket", correct: true },
        { id: "blue-blocks", label: "Blue blocks", value: "Blue basket", correct: true },
      ],
    }, [
      "Adult: red basket, blue basket, red and blue blocks. 'Blocks in their baskets.' Wait; hold one beside each basket only if needed.",
      "Adult: baskets. 'Blocks in.' Wait.",
      "Adult: blocks within reach, baskets fixed; placing or pointing block-then-basket counts.",
      "Set a few large red and blue blocks beside two colored baskets and wait. Record placement or direction before helping.",
    ]),
    play({
      id: "creative-arts-prek-match-summative", title: "New things, same hoops",
      skillId: matchColor, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["color-hoops", "paint-pots"],
      prompt: "Adult: six new objects the child has not sorted (red spoon, red sock, red car, blue spoon, blue sock, blue car) and the two hoops. Say only: 'Put each one in its hoop.' Wait and record the observation level; all six in the hoop of their color with no cue is the skill demonstrated.",
      choices: [
        { id: "new-red-spoon", label: "Red spoon", value: "red-hoop", correct: true },
        { id: "new-red-sock", label: "Red sock", value: "red-hoop", correct: true },
        { id: "new-red-car", label: "Red car", value: "red-hoop", correct: true },
        { id: "new-blue-spoon", label: "Blue spoon", value: "blue-hoop", correct: true },
        { id: "new-blue-sock", label: "Blue sock", value: "blue-hoop", correct: true },
        { id: "new-blue-car", label: "Blue car", value: "blue-hoop", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("matches six new objects to hoops by color", "Places or directs every one of six new objects into the hoop of its color with no cue", "Places objects after the adult holds one beside each hoop."),
          preKAccuracyCriterion("new-objects", "Every new object is in the hoop of its color.", "Fewer than four of six in the right hoop.", "Four or five of six in the right hoop.", "All six in the right hoop."),
        ],
      },
    }, [
      "Adult: six new objects. 'Put each one in its hoop.' Wait; hold one beside each hoop only if needed and record prompted.",
      "Adult: new things. 'In its hoop.' Wait.",
      "Adult: objects within reach, hoops fixed; placing or pointing object-then-hoop counts.",
      "Six chunky new objects beside the two hoops. Set out, wait, record the level before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const creativeArtsPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [markTools, namedColor, matchColor],
  "K12-5 B09: first PRE_K-labelled Muse pack. Teaches making marks with three tools, finding a named color and matching objects to hoops by color through the Big Paper Studio play routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; the artwork is never judged and adapted grips, sponges and switch-operated spinners are valid tools. Anchored on the draft k12w5-prek-art graph; early-childhood specialist review pending.",
);
