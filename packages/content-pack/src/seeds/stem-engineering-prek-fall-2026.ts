/**
 * STEM engineering, PreK — Fall 2026 (K12-5 B09, Forge).
 *
 * First PRE_K-labelled Forge pack, on the draft `k12w5-prek-engineering`
 * repair graph (early-childhood specialist review pending). One play
 * routine, the Block Road: large stable blocks for a tower, a block road
 * with a piece missing, three spare pieces (one fits, one too short, one
 * too tall) and a toy car that shows whether the road works.
 *
 *   1. aivo.engineering.prek.stack-five-tower — stack five blocks into a
 *      tower that stands by itself;
 *   2. aivo.engineering.prek.spot-the-gap — point to where a piece is
 *      missing in a toy road or track;
 *   3. aivo.engineering.prek.choose-material-fix — pick one of three pieces
 *      and use it to close the gap.
 *
 * Blocks are large and stable; every build task may be done with the
 * learner directing a partner's hands when that is the learner's access,
 * and directing each placement by pointing counts as independent
 * direction. Falls and rebuilds are allowed. Checks are observations on
 * the PreK ladder (see prek-shared.ts). Nothing is timed.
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

const tower = "aivo.engineering.prek.stack-five-tower";
const spotGap = "aivo.engineering.prek.spot-the-gap";
const fixGap = "aivo.engineering.prek.choose-material-fix";

const TOWER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 220"><rect width="160" height="220" fill="#fff"/><rect x="0" y="200" width="160" height="20" fill="#d7ccc8"/><g stroke="#333" stroke-width="2"><rect x="50" y="160" width="60" height="40" fill="#e05252"/><rect x="50" y="120" width="60" height="40" fill="#4a90d9"/><rect x="50" y="80" width="60" height="40" fill="#f4d35e"/><rect x="50" y="40" width="60" height="40" fill="#66bb6a"/><rect x="50" y="0" width="60" height="40" fill="#ce93d8"/></g></svg>`;
const FALLEN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 120"><rect width="260" height="120" fill="#fff"/><rect x="0" y="100" width="260" height="20" fill="#d7ccc8"/><g stroke="#333" stroke-width="2"><rect x="20" y="60" width="60" height="40" fill="#e05252"/><rect x="90" y="60" width="60" height="40" fill="#4a90d9" transform="rotate(-12 120 80)"/><rect x="160" y="62" width="60" height="40" fill="#f4d35e" transform="rotate(20 190 82)"/><rect x="40" y="20" width="60" height="40" fill="#66bb6a" transform="rotate(35 70 40)"/></g></svg>`;
const ROAD_GAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 110"><rect width="320" height="110" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="60" width="90" height="30" fill="#8d6e63"/><rect x="100" y="60" width="60" height="30" fill="#8d6e63"/><rect x="220" y="60" width="90" height="30" fill="#8d6e63"/></g><rect x="160" y="60" width="60" height="30" fill="none" stroke="#d9534f" stroke-width="3" stroke-dasharray="6 4"/><rect x="25" y="35" width="40" height="18" rx="4" fill="#f4d35e" stroke="#9a7b10" stroke-width="2"/><circle cx="35" cy="56" r="5" fill="#333"/><circle cx="55" cy="56" r="5" fill="#333"/></svg>`;
const PIECES_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 110"><rect width="330" height="110" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="20" y="40" width="60" height="30" fill="#8d6e63"/><rect x="130" y="40" width="30" height="30" fill="#8d6e63"/><rect x="220" y="10" width="60" height="60" fill="#8d6e63"/></g><g font-family="sans-serif" font-size="11" text-anchor="middle" fill="#222"><text x="50" y="95">fits</text><text x="145" y="95">too short</text><text x="250" y="95">too tall</text></g></svg>`;
const CAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 70"><rect width="120" height="70" fill="#fff"/><rect x="15" y="28" width="90" height="26" rx="6" fill="#f4d35e" stroke="#9a7b10" stroke-width="3"/><rect x="35" y="12" width="45" height="18" rx="4" fill="#fff59d" stroke="#9a7b10" stroke-width="3"/><circle cx="35" cy="56" r="9" fill="#333"/><circle cx="85" cy="56" r="9" fill="#333"/></svg>`;

const assets: Asset[] = [
  { id: "tower-of-five", kind: "inline_svg", src: TOWER_SVG, alt: "A standing tower of five big blocks in red, blue, yellow, green and purple." },
  { id: "fallen-tower", kind: "inline_svg", src: FALLEN_SVG, alt: "Four big blocks tumbled on the floor after a tower fell." },
  { id: "road-with-gap", kind: "inline_svg", src: ROAD_GAP_SVG, alt: "A brown block road with a dashed red outline where one piece is missing, and a yellow toy car at the start." },
  { id: "three-pieces", kind: "inline_svg", src: PIECES_SVG, alt: "Three spare road pieces: one that fits, one too short and one too tall." },
  { id: "toy-car", kind: "inline_svg", src: CAR_SVG, alt: "A small yellow toy car." },
];

const play = preKPlayFactory({
  contextTag: "context:block-road",
  realObjects: "Large stable foam or wooden blocks, a block road with one piece out, three spare pieces and a chunky toy car too large to swallow are on the mat before each prompt",
});

const draft: Omit<ContentPack, "review"> = {
  id: "stem-engineering-prek-fall-2026",
  title: "STEM Engineering · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "stem_engineering",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-engineering"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult reads every prompt aloud at the block mat while the screen mirrors the real tower, road and pieces; the child answers by stacking, pointing, placing a piece or saying a word. Evidence is recorded on the observation ladder; directing a partner's hands by pointing counts as independent direction.",
      supports: ["adult-read prompts with real blocks beside the screen", "pointing to direct a partner's placement accepted as the build"],
    },
    SUPPORTED: {
      description: "One block, one gap or one piece at a time, with the adult modeling once before each new kind of task and then waiting; pieces never exceed three and a fallen tower is simply built again.",
      supports: ["model-then-wait on every new task type", "one block or piece at a time with unlimited rebuilds"],
    },
    LOW_VERBAL: {
      description: "Stacking, pointing or saying one word ('on', 'gap', 'this') is a complete answer; the adult names the pieces before the child responds and never asks for a sentence.",
      supports: ["single-word, pointing or building answers", "adult names each piece first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by stacking, pointing, eye gaze, reaching, placing a piece or pressing a picture on AAC; nothing requires speech, and the road, gap and pieces stay in fixed places.",
      supports: ["eye gaze and reaching recorded as pointing", "AAC buttons for 'on top', 'gap', 'this one' and 'again'"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs the mat with large stable blocks and a chunky car; the screen only mirrors the table. The learner's reach, gaze, placement, push or direction of a partner's hand is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available. Frustration is a regulation note, never a score.",
      supports: ["large stable blocks, road pieces and chunky car laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "stem-engineering-prek-orient", title: "Welcome to the block road",
      skillId: tower, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:block-road"],
      assetRefs: ["tower-of-five", "road-with-gap"],
      prompt: "Blocks for a tower and a road for the car. Adult: this first lesson only watches what the child already does with blocks. Set out five big blocks, the road with one piece out, the three spare pieces and the car. Watch for three things: does the child stack blocks into a tower that stands, point to the gap in the road, and try a piece in the gap? Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: set out the blocks, the road with a gap, the spare pieces and the car. Say 'tower, road, car'. Today we only watch what the child already does.",
      "Adult: 'Blocks. Road. Car.' Set out and watch.",
      "Adult: place the blocks, road and pieces within reach and let the child look, reach or build. Nothing to answer yet.",
      "Set the large blocks, the road and the chunky car on the mat and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · build a tower of five ──
    play({
      id: "stem-engineering-prek-tower-instruction", title: "One on top of one, five times",
      skillId: tower, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["tower-of-five"],
      prompt: "Adult: put the red block down. 'One.' Set the blue block right on top, slowly, lining up the edges: 'Two. On top.' Yellow: 'Three.' Green: 'Four.' Purple: 'Five!' Take your hands away: 'It stands by itself!' Say: 'Each block goes right on top of the last one. If it falls, we build it again. You can stack, or you can point and I stack where you say.'",
    }, [
      "Adult: red down, 'one'. Blue on top, edges lined up, 'two'. Yellow, green, purple: 'five!'. Hands away: 'it stands!'. 'Or you point and I stack.'",
      "Adult: one. Two, on top. Three. Four. Five! Stands.",
      "Adult: stack five blocks slowly, lining up each one and lifting your hands at the end. No words needed from the child.",
      "Stack five large blocks on the mat in the learner's view, lining each up, and lift your hands away. Knock it down gently and offer the first block to the learner's hands. The learner watches, reaches or passes.",
    ]),
    play({
      id: "stem-engineering-prek-tower-guided", title: "Where does the next block go?",
      skillId: tower, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["tower-of-five"],
      prompt: "Adult: two blocks already stacked. Hand the child the third and ask: 'Where does it go?' Tap the top of the stack as you ask. The child places it on top, points to the top, or taps it on the screen.",
      choices: preKChoices(["On top of the stack", "On the floor beside it"], 0),
    }, [
      "Adult: two stacked. Give the third. 'Where does it go?' Tap the top.",
      "Adult: two blocks. Third one. 'Where?' Tap top.",
      "Adult: hold the stack steady and the block within reach; placing, reaching for the top, a gaze or AAC 'on top' all count.",
      "Steady two large blocks and offer the third to the learner's hands. Record the placement, reach or gaze toward the top before guiding.",
    ]),
    play({
      id: "stem-engineering-prek-tower-independent", title: "Build a tower of five",
      skillId: tower, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["tower-of-five"],
      prompt: "Adult: five blocks in a pile. Say only: 'Build a tall tower.' Then wait. Falls are fine; the child may rebuild. Record independent if five blocks stand when hands are removed, with no cue, whether stacked by the child or placed by you exactly where the child points; prompted if you had to steady the base block; partner-assisted if placements were hand-under-hand.",
      choices: [
        { id: "block-1", label: "Red block", value: "tower", correct: true },
        { id: "block-2", label: "Blue block", value: "tower", correct: true },
        { id: "block-3", label: "Yellow block", value: "tower", correct: true },
        { id: "block-4", label: "Green block", value: "tower", correct: true },
        { id: "block-5", label: "Purple block", value: "tower", correct: true },
      ],
    }, [
      "Adult: five blocks in a pile. 'Build a tall tower.' Wait. Steady the base only if needed and record prompted.",
      "Adult: blocks. 'Tall tower.' Wait.",
      "Adult: blocks within reach; stacking, or pointing where each block goes for you to place, both count.",
      "Set five large blocks beside the learner and wait. The learner stacks, directs by pointing or passes; record the level before guiding.",
    ]),
    play({
      id: "stem-engineering-prek-tower-independent-stands", title: "Which tower stands?",
      skillId: tower, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["tower-of-five", "fallen-tower"],
      prompt: "Adult: build a straight tower and a leaning tower side by side, then say only: 'Which one will stand by itself?' Record independent if the child indicates the straight one with no cue, then let the child test by lifting your hands away.",
      choices: preKChoices(["The straight tower", "The leaning tower"], 0),
    }, [
      "Adult: a straight tower and a leaning one. 'Which one will stand?' Wait. Then test together.",
      "Adult: straight. Leaning. 'Which stands?' Wait.",
      "Adult: both towers steady in fixed places; a reach, gaze or button press counts. Then let go of each.",
      "Build a straight and a leaning tower of large blocks in reach and wait. Record the reach or gaze, then let the learner feel each one as you let go.",
    ]),
    play({
      id: "stem-engineering-prek-tower-formative", title: "Does it stand by itself?",
      skillId: tower, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["tower-of-five"],
      prompt: "Adult: after the child builds, say 'hands off' and watch. If five blocks stand with no help, the next step is rebuilding with a wider base. If the tower stands only when the base was steadied, or falls below five, more stacking play with three blocks comes next. Record the observation level.",
      choices: preKChoices(["Five blocks standing with no help", "Stood after the base was steadied", "Did not stack today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("builds a free-standing tower of five", "Stacks or directs at least five blocks so the tower stands when hands are removed, after 'build a tall tower' alone; falls and rebuilds allowed", "Tower stands after the adult steadies the base block."),
          preKAccuracyCriterion("five-standing", "Five blocks stand when hands are removed.", "No standing stack, or fewer than three blocks.", "Three or four blocks standing.", "Five or more blocks standing."),
        ],
      },
    }, [
      "Adult: 'Hands off.' Watch. Five standing?",
      "Adult: 'Hands off.' Stands?",
      "Adult: watch the stack when hands or your placing hand come away; count the standing blocks.",
      "Lift your placing hand away at the learner's signal and watch. Record the standing count and the level before any help. Not observed is a valid record.",
    ]),
    play({
      id: "stem-engineering-prek-tower-reteach", title: "Line up the edges",
      skillId: tower, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["tower-of-five", "fallen-tower"],
      prompt: "Adult: if the tower keeps falling, slow down the landing. Put a strip of tape on the floor as the tower's edge. Set each block with its edge on the tape: 'Edge on the line.' Run the child's finger down the flat side of the stack: 'All the same, all straight.' Edges that line up stand up. Then try without the tape.",
    }, [
      "Adult: tape line on the floor. Each block edge on the tape: 'edge on the line'. Finger down the flat side: 'all straight'. Then no tape.",
      "Adult: tape. Edge on the line. Straight. Then no tape.",
      "Adult: set each block's edge on a tape line slowly, then run a finger down the flat side. The child watches, feels or places.",
      "Lay a tape line and set each large block's edge on it, then guide the learner's hand down the flat side. Record watching, feeling or placing; nothing is scored.",
    ]),
    play({
      id: "stem-engineering-prek-tower-transfer", title: "Cups stacked tall",
      skillId: tower, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:kitchen-cups"],
      assetRefs: ["tower-of-five"],
      prompt: "Adult, in the kitchen: five plastic cups upside down. Say only: 'Build a tall tower.' The child stacks them or points where each goes; the screen card records whether it stood.",
      choices: preKChoices(["Cups stacked and standing", "Cups spread on the counter"], 0),
    }, [
      "Adult: five cups upside down. 'Build a tall tower.' Wait; steady the bottom cup only if needed.",
      "Adult: cups. 'Tall tower.' Wait.",
      "Adult: cups within reach; stacking or pointing where each goes counts.",
      "Set five large plastic cups beside the learner and wait. Record stacking or directing before helping.",
    ]),
    play({
      id: "stem-engineering-prek-tower-summative", title: "Two towers of five",
      skillId: tower, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["tower-of-five"],
      prompt: "Adult: two builds, one with the big blocks and one with different blocks (foam cubes), each with only 'build a tall tower'. Record the observation level for the set; both towers of five standing when hands are removed, with no cue, is the skill demonstrated.",
      choices: [
        { id: "cube-1", label: "Cube one", value: "tower", correct: true },
        { id: "cube-2", label: "Cube two", value: "tower", correct: true },
        { id: "cube-3", label: "Cube three", value: "tower", correct: true },
        { id: "cube-4", label: "Cube four", value: "tower", correct: true },
        { id: "cube-5", label: "Cube five", value: "tower", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("builds two free-standing towers of five", "Stacks or directs five blocks into a standing tower in both builds with no cue; falls and rebuilds allowed", "Towers stand after the adult steadies the base block."),
          preKAccuracyCriterion("two-towers", "Each build ends with five blocks standing.", "Neither build ends standing.", "One build ends with five standing.", "Both builds end with five standing."),
        ],
      },
    }, [
      "Adult: big blocks, then foam cubes. 'Build a tall tower.' Wait each time; steady the base only if needed and record prompted.",
      "Adult: blocks. 'Tall tower.' Cubes. 'Tall tower.'",
      "Adult: blocks within reach each time; stacking or pointing where each goes counts.",
      "Two builds with large blocks then foam cubes. Wait, record the standing count and the level each time before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · find the missing piece ──
    play({
      id: "stem-engineering-prek-gap-instruction", title: "The car cannot get across",
      skillId: spotGap, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["road-with-gap", "toy-car"],
      prompt: "Adult: build the road with one piece missing in the middle. Drive the car: 'Vroom, vroom... uh oh.' Stop it at the gap. 'A piece is missing. There is the gap!' Point to the empty space and run your finger around it. Say: 'When something is wrong with a road, we look for the gap. The car shows us where.'",
    }, [
      "Adult: road with a gap. Drive the car: 'vroom... uh oh'. Stop at the gap. 'There is the gap!' Point, finger around it.",
      "Adult: car. 'Uh oh.' Stop. 'Gap!' Point.",
      "Adult: drive the car to the gap, stop, point to the empty space and trace it. No words needed from the child.",
      "Build the large road with one piece out, push the chunky car to the gap and trace the empty space with a big gesture. Offer the car to the learner's hands. The learner watches, pushes or passes.",
    ]),
    play({
      id: "stem-engineering-prek-gap-guided", title: "Where is the gap?",
      skillId: spotGap, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["road-with-gap"],
      prompt: "Adult: the road with the gap in the middle. Ask: 'Something is wrong with our road. Where is the gap?' Roll the car slowly toward it as you ask. The child points to, touches or looks at the gap, or taps it on the screen.",
      choices: preKChoices(["In the middle", "At the start", "At the end"], 0),
    }, [
      "Adult: road, gap in the middle. 'Where is the gap?' Roll the car slowly toward it.",
      "Adult: 'Gap? Where?' Roll the car.",
      "Adult: road steady; a point, touch, gaze or AAC 'gap' toward the empty space all count.",
      "Set the large road with a gap in reach and roll the car slowly toward it. Record the reach, touch or gaze before pointing.",
    ]),
    play({
      id: "stem-engineering-prek-gap-independent", title: "What is wrong with the road?",
      skillId: spotGap, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["road-with-gap"],
      prompt: "Adult: build the road with the gap at the end this time. Say only: 'What is wrong?' Then wait. Record independent if the child points to, touches or looks at the gap with no cue; prompted if you had to roll the car until it stopped at the gap.",
      choices: preKChoices(["At the start", "At the end", "In the middle"], 1),
    }, [
      "Adult: gap at the end. 'What is wrong?' Wait. Roll the car to the gap only if needed and record prompted.",
      "Adult: 'What is wrong?' Wait.",
      "Adult: road steady; wait for a point, touch, gaze or button press toward the gap.",
      "Set the large road with the gap at the end in reach, say 'what is wrong' once and wait. Record the reach, touch or gaze before any help.",
    ]),
    play({
      id: "stem-engineering-prek-gap-formative", title: "Found the gap?",
      skillId: spotGap, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["road-with-gap"],
      prompt: "Adult: four roads with the gap in different places, each with only 'what is wrong'. If the child indicates the gap on three of four with no cue, the next step is picking a piece to close it. If the car had to stop at the gap first, more gap-spotting play with a wider gap comes next. Record the observation level.",
      choices: preKChoices(["Pointed to the gap with no cue", "Pointed after the car stopped at the gap", "Did not look at the road today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds the missing piece in a road", "Points to, looks at or touches the gap on three of four layouts after 'what is wrong' alone", "Finds the gap after the adult rolls a car that stops at it."),
          preKAccuracyCriterion("gap-found", "The place indicated is the gap.", "No place indicated, or a place away from the gap each time.", "The gap indicated on one or two of four layouts.", "The gap indicated on three or four of four layouts."),
        ],
      },
    }, [
      "Adult: four roads, gap in different places. 'What is wrong?' Wait each time. Roll the car only if needed.",
      "Adult: road. 'Wrong?' Wait. Four times.",
      "Adult: four layouts; a point, touch, gaze or button press toward the gap counts each time.",
      "Four large roads with the gap moved each time. Record the reach, touch or gaze each time before any help. Not observed is a valid record.",
    ]),
    play({
      id: "stem-engineering-prek-gap-reteach", title: "Make the gap big and bright",
      skillId: spotGap, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["road-with-gap"],
      prompt: "Adult: if the gap is hard to see, make it loud. Take two pieces out instead of one, and lay a bright red cloth under the road so the gap glows red. Drive the car and let it drop onto the cloth: 'Whoa! Red! That is the gap.' A gap you can fall into is a gap you can find. Shrink the gap and take the cloth away over a few tries.",
    }, [
      "Adult: two pieces out, red cloth under the road. Car drops onto the red: 'whoa, red, the gap!'. Shrink the gap and remove the cloth over tries.",
      "Adult: big gap. Red under it. Car drops. 'Gap!' Then smaller.",
      "Adult: make a wide gap over a red cloth, drive the car into it with a big reaction, point. The child watches, reaches or touches the cloth.",
      "Lay a red cloth under a wide gap in the large road and push the chunky car into it. Guide the learner's hand to the red if they reach. Record watching or reaching; nothing is scored.",
    ]),
    play({
      id: "stem-engineering-prek-gap-transfer", title: "The puzzle has a hole",
      skillId: spotGap, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:puzzle-table"],
      assetRefs: ["road-with-gap"],
      prompt: "Adult, at the puzzle table: a chunky puzzle with one piece missing. Say only: 'What is wrong?' The child points to, touches or looks at the empty space.",
      choices: preKChoices(["The empty space", "A full corner"], 0),
    }, [
      "Adult: puzzle with one piece missing. 'What is wrong?' Wait; tap the board only if needed.",
      "Adult: puzzle. 'Wrong?' Wait.",
      "Adult: puzzle steady; a point, touch or gaze toward the empty space counts.",
      "Set a chunky puzzle with one piece out in reach and wait. Record the reach, touch or gaze before helping.",
    ]),
    play({
      id: "stem-engineering-prek-gap-summative", title: "Gaps in road and track",
      skillId: spotGap, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["road-with-gap", "toy-car"],
      prompt: "Adult: four layouts, two block roads and two train tracks, each with one piece missing in a different place, each with only 'what is wrong'. Record the observation level for the set; three of four gaps indicated with no cue is the skill demonstrated.",
      choices: preKChoices(["Gap at the start", "Gap in the middle", "Gap at the end"], 2),
      rubric: {
        criteria: [
          preKObservationCriterion("finds gaps in roads and tracks", "Points to, looks at or touches the gap on at least three of four layouts after 'what is wrong' alone", "Finds gaps after the adult rolls a car that stops at them."),
          preKAccuracyCriterion("four-layouts", "The place indicated is the gap on each layout.", "Fewer than two of four gaps found.", "Two of four gaps found.", "Three or four of four gaps found."),
        ],
      },
    }, [
      "Adult: two roads, two tracks, one piece out each. 'What is wrong?' Wait each time; roll the car only if needed and record prompted.",
      "Adult: road. 'Wrong?' Track. 'Wrong?' Four times.",
      "Adult: four layouts; a point, touch, gaze or button press toward each gap counts.",
      "Four large layouts in turn. Record the reach, touch or gaze each time before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · pick a piece to close the gap ──
    play({
      id: "stem-engineering-prek-fix-instruction", title: "Try a piece in the gap",
      skillId: fixGap, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["road-with-gap", "three-pieces"],
      prompt: "Adult: the road with the gap and three pieces beside it. Pick up the too-short piece: 'Try it.' Drop it in; drive the car; it bumps. 'Not yet.' Take it out. Pick the fitting piece: 'Try this one.' It fills the gap; the car crosses: 'It works!' Say: 'We pick a piece, we try it, and the car tells us if it works. Trying is the job; the first try does not have to fit.'",
    }, [
      "Adult: too-short piece in: car bumps, 'not yet'. Fitting piece in: car crosses, 'it works!'. 'Pick, try, the car tells us.'",
      "Adult: try. Bump. 'Not yet.' Try. Cross. 'Works!'",
      "Adult: try one piece, drive the car, show the bump; try the fitting piece, show the crossing. No words needed from the child.",
      "Try the too-short piece in the large road and push the car to the bump, then try the fitting piece and push it across. Offer a piece to the learner's hands. The learner watches, places or passes.",
    ]),
    play({
      id: "stem-engineering-prek-fix-guided", title: "Which piece will fit?",
      skillId: fixGap, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["three-pieces", "road-with-gap"],
      prompt: "Adult: hold each piece over the gap in turn, slowly. Ask: 'Which piece will close the gap?' The child points to, picks up or taps a piece, then tries it.",
      choices: preKChoices(["The piece that fits", "The too-short piece", "The too-tall piece"], 0),
    }, [
      "Adult: hold each piece over the gap in turn. 'Which one will close it?' Then try it.",
      "Adult: this? This? This? 'Which?' Try.",
      "Adult: hold each piece over the gap, then set all three in fixed places; a reach, gaze or AAC 'this one' counts, then try it.",
      "Hold each large piece over the gap in turn, then set them in reach. Record the reach or gaze before guiding, then try the chosen piece together.",
    ]),
    play({
      id: "stem-engineering-prek-fix-independent", title: "Fix the road",
      skillId: fixGap, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["road-with-gap", "three-pieces", "toy-car"],
      prompt: "Adult: the road with the gap, three pieces beside it, the car at the start. Say only: 'Fix the road.' Then wait. Record independent if the child picks a piece, tries it in the gap and checks with the car, with no cue; choosing the fitting piece first is noted but not required. Prompted if you held each piece over the gap; partner-assisted if placement was hand-guided.",
      choices: [
        { id: "piece-fits", label: "Fitting piece", value: "gap", correct: true },
      ],
    }, [
      "Adult: road, gap, three pieces, car. 'Fix the road.' Wait. Hold pieces over the gap only if needed and record prompted.",
      "Adult: 'Fix the road.' Wait.",
      "Adult: pieces and car within reach; placing a piece, or pointing piece-then-gap for you to place, and then rolling the car, all count.",
      "Set the three large pieces beside the gap with the chunky car at the start and wait. The learner places, directs or passes; record the level before guiding.",
    ]),
    play({
      id: "stem-engineering-prek-fix-formative", title: "Tried a piece?",
      skillId: fixGap, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["road-with-gap", "three-pieces"],
      prompt: "Adult: watch one fix. If a piece was tried in the gap and the car was used to check, the next step is trying another way when the first piece does not fit. If pieces were tried only after being held over the gap, more one-piece fixing play comes next. Record the observation level; the first try does not have to fit.",
      choices: preKChoices(["Tried a piece in the gap with no cue", "Tried after each piece was held over the gap", "Did not try a piece today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("picks a piece and tries it in the gap", "Picks and places or directs a piece into the gap and checks with the car after 'fix the road' alone; the fitting piece on the first try is noted, not required", "Tries a piece after the adult holds each piece over the gap."),
          preKAccuracyCriterion("try-and-check", "A piece is tried in the gap and the car is used to check.", "No piece tried.", "A piece tried, but not checked with the car.", "A piece tried and checked with the car."),
        ],
      },
    }, [
      "Adult: watch one fix. A piece tried in the gap? Car used to check?",
      "Adult: watch. Try? Check?",
      "Adult: pieces and car in fixed places; watch for a piece placed or directed and the car rolled.",
      "Set the large pieces and the car in reach and wait. Record a try and a check before any help. Not observed is a valid record.",
    ]),
    play({
      id: "stem-engineering-prek-fix-reteach", title: "Two pieces only",
      skillId: fixGap, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["three-pieces"],
      prompt: "Adult: if three pieces are too many, offer two: the one that fits and the one that is far too tall. 'Which one?' A big difference makes the try easy and the car's answer clear. Celebrate the try either way: 'You tried it!' Then bring back the third piece.",
    }, [
      "Adult: two pieces only: the fit and the too-tall. 'Which one?' Celebrate any try. Then three pieces again.",
      "Adult: two pieces. 'Which?' Try. 'You tried it!'",
      "Adult: offer the fitting piece and the too-tall piece, wait, celebrate any try with the car. The child watches, reaches or places.",
      "Offer two large pieces, the fit and the too-tall, beside the gap and wait. Guide a try hand-under-hand if the learner reaches, then roll the car. Record reaching or trying; nothing is scored.",
    ]),
    play({
      id: "stem-engineering-prek-fix-transfer", title: "Fix the train track",
      skillId: fixGap, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:train-table"],
      assetRefs: ["three-pieces"],
      prompt: "Adult, at the train table: a track with a small gap and a track with a big gap, a short piece and a long piece beside them. Say only: 'Fix the tracks.' The child tries each piece in a gap and checks with the train; on the screen the child matches each piece to its gap.",
      choices: [
        { id: "short-small", label: "Short piece", value: "Small gap", correct: true },
        { id: "long-big", label: "Long piece", value: "Big gap", correct: true },
      ],
    }, [
      "Adult: two tracks, two gaps, two pieces. 'Fix the tracks.' Wait; hold a piece over a gap only if needed.",
      "Adult: 'Fix the tracks.' Wait.",
      "Adult: pieces within reach; placing or pointing piece-then-gap, then rolling the train, counts.",
      "Set the two large track pieces beside the two gaps and wait. Record a try and a check before helping.",
    ]),
    play({
      id: "stem-engineering-prek-fix-summative", title: "Three roads to fix",
      skillId: fixGap, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["road-with-gap", "three-pieces", "toy-car"],
      prompt: "Adult: three roads with gaps of different sizes, three pieces offered each time, each with only 'fix the road'. Record the observation level for the set; a piece tried and checked with the car on all three roads, with no cue, is the skill demonstrated. Fitting on the first try is noted, never required.",
      choices: [
        { id: "fix-1", label: "Piece for road one", value: "gap", correct: true },
        { id: "fix-2", label: "Piece for road two", value: "gap", correct: true },
        { id: "fix-3", label: "Piece for road three", value: "gap", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("tries pieces to close three gaps", "Picks, tries and checks a piece in the gap on all three roads after 'fix the road' alone", "Tries pieces after the adult holds each over the gap."),
          preKAccuracyCriterion("three-roads", "Each road gets a piece tried and the car rolled to check.", "No road gets a tried piece.", "One or two roads get a tried and checked piece.", "All three roads get a tried and checked piece."),
        ],
      },
    }, [
      "Adult: three roads, three pieces each time. 'Fix the road.' Wait; hold pieces over the gap only if needed and record prompted.",
      "Adult: 'Fix the road.' Three roads.",
      "Adult: pieces and car within reach each time; placing or directing, then rolling the car, counts.",
      "Three large roads in turn with pieces and the chunky car in reach. Record a try and a check each time before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const stemEngineeringPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [tower, spotGap, fixGap],
  "K12-5 B09: first PRE_K-labelled Forge pack. Teaches building a free-standing tower of five, finding the gap in a road or track, and picking and trying a piece to close the gap through the Block Road play routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; directing a partner's hands by pointing counts as independent direction and the first try never has to fit. Anchored on the draft k12w5-prek-engineering graph; early-childhood specialist review pending.",
);
