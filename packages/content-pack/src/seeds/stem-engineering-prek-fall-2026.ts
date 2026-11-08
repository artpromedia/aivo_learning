/**
 * Engineering, PreK — Fall 2026 (K12-5, Forge).
 *
 * The Block Road: large wooden blocks, a toy road with removable pieces,
 * a toy car and three "fix" pieces. Three skills from
 * `k12w5-prek-engineering`:
 *   1. aivo.engineering.prek.stack-five-tower — stack five blocks into a
 *      tower that stands by itself;
 *   2. aivo.engineering.prek.spot-the-gap — point to where a piece is
 *      missing in a toy road or track;
 *   3. aivo.engineering.prek.choose-material-fix — pick one of three pieces
 *      and use it to close the gap.
 *
 * Blocks are large and stable; directing a partner's hands counts as
 * independent direction; falls are part of building, never a failure.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sceneBoard, sealPreKPack } from "./prek-shared.js";

const tower = "aivo.engineering.prek.stack-five-tower";
const spotGap = "aivo.engineering.prek.spot-the-gap";
const fixGap = "aivo.engineering.prek.choose-material-fix";
const CTX = "block-road";

const TOWER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200"><rect width="160" height="200" fill="#fff"/><g stroke="#5a3b1a" stroke-width="2"><rect x="40" y="160" width="80" height="34" fill="#e9c46a"/><rect x="40" y="126" width="80" height="34" fill="#f4a261"/><rect x="40" y="92" width="80" height="34" fill="#e76f51"/><rect x="40" y="58" width="80" height="34" fill="#2a9d8f"/><rect x="40" y="24" width="80" height="34" fill="#8ab17d"/></g></svg>`;
const ROAD_GAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 100"><rect width="360" height="100" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="35" width="90" height="30" fill="#8d8d8d"/><rect x="100" y="35" width="90" height="30" fill="#8d8d8d"/><rect x="190" y="35" width="70" height="30" fill="#fff" stroke-dasharray="6 4"/><rect x="260" y="35" width="90" height="30" fill="#8d8d8d"/></g><text x="225" y="88" font-family="sans-serif" font-size="11" text-anchor="middle" fill="#8a3b12">gap</text></svg>`;

const assets: Asset[] = [
  { id: "tower-five", kind: "inline_svg", src: TOWER_SVG, alt: "A tower of five large blocks stacked straight, each a different colour." },
  { id: "road-gap", kind: "inline_svg", src: ROAD_GAP_SVG, alt: "A grey toy road with one piece missing, the gap shown with a dashed outline and labeled 'gap'." },
  labeledCards("fix-pieces", [{ label: "Fits", fill: "#d4edda" }, { label: "Too short", fill: "#fff3b0" }, { label: "Too tall", fill: "#f7c5b8" }], "Three fix pieces beside the road: one that fits the gap, one too short, and one that stands too tall."),
  sceneBoard("build-mat", "Build mat", [{ label: "Blocks", fill: "#e9c46a" }, { label: "Build here", fill: "#eef4f1" }, { label: "Car", fill: "#4a90d9" }], "The build mat: a pile of blocks on one side, a clear build space in the middle, and a toy car waiting on the other side."),
];

const activities: Activity[] = [
  play({
    id: "eng-prek-orient", title: "Welcome to the block road",
    skillId: tower, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["build-mat"],
    prompt: "Adult: lay out the blocks, the road with a gap and the car. 'We build towers and fix roads today.' Today you only watch: does the child stack blocks into a tower, point to where a piece is missing, and pick a piece to close the gap? Record independent, prompted, partner-assisted or not observed. Directing your hands to place a block counts as the child's own building.",
  }, [
    "Adult: blocks, road, car out. 'We build and fix.' Today we only watch.",
    "Adult: 'Blocks. Road. Car.'",
    "Adult: materials in reach; nothing to answer yet.",
    "Set large blocks and the road within reach. Record engagement only.",
  ], CTX),

  // ── stack a five-block tower ──
  play({
    id: "eng-prek-tower-instruction", title: "Five blocks up",
    skillId: tower, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["tower-five"],
    prompt: "Adult: 'I put the big flat one down first. Flat side down.' Place it. 'Next one right on top, in the middle.' Place slowly, lining up the edges. Keep going to five. Take your hands away: 'It stands by itself! Five blocks.' Knock it down on purpose: 'And if it falls, we build again.'",
  }, [
    "Adult: flat one first, each one in the middle, up to five. Hands away: 'it stands!'. Knock it down: 'we build again'.",
    "Adult: 'One on top. In the middle. Five!'",
    "Adult: stack slowly, exaggerating the line-up of edges; then hands away.",
    "Stack five large blocks slowly within the learner's view, then take your hands away. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "eng-prek-tower-guided", title: "Build up with me",
    skillId: tower, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["tower-five"],
    prompt: "Adult: place the base block and hand the child the next one. 'On top.' Wait. Steady the base with a finger only if needed and record prompted. Keep handing blocks to five. Then ask 'How many blocks?' and let the child tap the tower card or show fingers.",
    choices: choices(["Five", "Two", "Eight"], 0),
  }, [
    "Adult: base down, hand over blocks one at a time. 'On top.' Steady only if needed.",
    "Adult: 'On top.' Wait.",
    "Adult: hand over each block or let the child point where you place it.",
    "Place the base; offer each block within reach; let the learner place or direct. Record the level.",
  ], CTX),
  play({
    id: "eng-prek-tower-independent", title: "Your own tower",
    skillId: tower, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["tower-five", "build-mat"],
    prompt: "Adult: blocks in a pile. Say only 'Build a tall tower.' Record independent when a tower of at least five stands by itself with no cue; falls and rebuilds are allowed. Then ask whether it stood by itself.",
    choices: choices(["It stood by itself", "I held it", "It fell and we stopped"], 0),
  }, [
    "Adult: 'Build a tall tower.' Wait. Steady the base only if needed and record prompted.",
    "Adult: 'Tall tower.' Wait.",
    "Adult: the child places or directs each block; a standing tower is the answer.",
    "Blocks in reach; wait for placements or pointed directions. Record the level.",
  ], CTX),
  play({
    id: "eng-prek-tower-independent-order", title: "Which block goes first?",
    skillId: tower, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["tower-five"],
    prompt: "Adult: hold up a big flat block and a small round one. 'Which one goes first, at the bottom?' Wait.",
    choices: choices(["Big flat block", "Small round block"], 0),
  }, [
    "Adult: big flat, small round. 'Which goes first?' Wait.",
    "Adult: 'First?'",
    "Adult: both in fixed places; a look or reach is the answer.",
    "Hold both steady; wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "eng-prek-tower-formative", title: "Five standing alone?",
    skillId: tower, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["tower-five"],
    prompt: "Adult: 'Build a tall tower.' Five standing with no cue means gap-spotting comes next. Fewer, or needing the base steadied, means more free block play. Record the observation level.",
    choices: choices(["Five or more standing alone", "Standing with my finger on the base", "Fewer than five"], 0),
    rubric: observationRubric(
      ["stacks a tower that stands on its own", "Five or more blocks standing with hands away, no cue; rebuilds allowed", "Standing after the adult steadies the base."],
      ["height", "Blocks in the standing tower.", "Two or fewer.", "Three or four.", "Five or more."],
    ),
  }, [
    "Adult: 'Tall tower.' Wait.",
    "Adult: 'Build.'",
    "Adult: placements or directions count.",
    "Blocks in reach; wait; record the level.",
  ], CTX),
  play({
    id: "eng-prek-tower-reteach", title: "Towers on the tape line",
    skillId: tower, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["tower-five"],
    prompt: "Adult: if towers lean and fall early, give the blocks a guide. Stick a strip of tape on the table and stand a wall or a book beside it. 'Each block touches the line.' The line and the wall keep the edges lined up. Then take the wall away, then the tape.",
  }, [
    "Adult: tape line and a book as a wall. 'Each block touches the line.' Then no wall, then no tape.",
    "Adult: 'Touch the line.'",
    "Adult: stack against the wall slowly, then offer the blocks.",
    "Set a tape line and a book wall; stack two against it; offer blocks. Record engagement.",
  ], CTX),
  play({
    id: "eng-prek-tower-transfer", title: "Stack the cups",
    skillId: tower, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-cup-stack"],
    assetRefs: ["tower-five"],
    prompt: "Adult, at home: five plastic cups or boxes. 'Build a tall tower.' Watch whether it stands by itself.",
    choices: choices(["Five stood by themselves", "Fewer or needed my hand"], 0),
  }, [
    "Adult: five cups. 'Tall tower.' Watch.",
    "Adult: 'Tall tower.'",
    "Adult: placements or directions count.",
    "Cups in reach; wait; record the level.",
  ], CTX),
  play({
    id: "eng-prek-tower-summative", title: "Two towers",
    skillId: tower, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["tower-five"],
    prompt: "Adult: two tower builds in the session with only 'Build a tall tower.' Both standing at five or more with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Both stood at five alone", "One stood", "Needed my hand both times"], 0),
    rubric: observationRubric(
      ["builds standing five-block towers", "Both towers stand at five or more with hands away and no cue", "After the adult steadies the base."],
      ["towers", "Towers standing at five or more.", "Neither.", "One.", "Both."],
    ),
  }, [
    "Adult: two builds. Wait each time.",
    "Adult: 'Tall tower.' Twice.",
    "Adult: placements or directions each time.",
    "Two builds; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── spot the gap ──
  play({
    id: "eng-prek-gap-instruction", title: "Where is the road missing?",
    skillId: spotGap, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["road-gap"],
    prompt: "Adult: build the road with one piece out. Drive the car along: 'Brrrm... oh! The car stops. Why?' Point to the gap. 'Here. A piece is missing. The road has a gap.' Put the piece in; drive through. Take it out again: 'Gap!' Point.",
  }, [
    "Adult: drive the car to the gap, it stops. 'Why? A piece is missing. Gap!' Point. Fix it, then take it out again.",
    "Adult: car stops. 'Gap!' Point.",
    "Adult: drive slowly to the gap and point clearly; fix and unfix.",
    "Drive the car to the gap and stop it; point to the gap; put the piece in and out. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "eng-prek-gap-guided", title: "Show me the gap",
    skillId: spotGap, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["road-gap"],
    prompt: "Adult: a new road with one piece out. 'What is wrong with the road? Show me.' Wait. Drive the car to the gap only if needed and record prompted.",
    choices: choices(["The gap", "The car", "The end of the road"], 0),
  }, [
    "Adult: 'What is wrong? Show me.' Wait. Drive the car there only if needed.",
    "Adult: 'Gap? Where?'",
    "Adult: road in view; a look or reach toward the gap is the answer.",
    "Road with a gap in reach; wait for a gaze or reach toward it. Record the level.",
  ], CTX),
  play({
    id: "eng-prek-gap-independent", title: "Four roads, four gaps",
    skillId: spotGap, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["road-gap"],
    prompt: "Adult: four roads or tracks, each with the gap in a different place. 'What is wrong? Show me.' Record independent when three of four gaps are pointed to, touched or looked at with no cue.",
    choices: choices(["Three or four gaps found alone", "Found after the car stopped there", "Did not find them"], 0),
  }, [
    "Adult: four layouts. 'Show me.' Wait each time.",
    "Adult: 'Gap?' Four times.",
    "Adult: a gaze or reach toward the gap counts.",
    "Four layouts; wait for a gaze or reach each time. Record each level.",
  ], CTX),
  play({
    id: "eng-prek-gap-independent-match", title: "Gap or no gap?",
    skillId: spotGap, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["road-gap"],
    prompt: "Adult: show a whole road and a road with a gap. 'Which one has a gap? Which one is whole?' Let the child place the 'gap' and 'whole' cards.",
    choices: [
      { id: "g-gap", label: "Road with a piece missing", value: "Gap", correct: true },
      { id: "g-whole", label: "Road with every piece", value: "Whole", correct: true },
    ],
  }, [
    "Adult: two roads. 'Which has a gap?' Place the cards.",
    "Adult: 'Gap? Which?'",
    "Adult: the child drags or points road-then-card.",
    "Two roads in view with two cards; wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "eng-prek-gap-formative", title: "Found the gap alone?",
    skillId: spotGap, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["road-gap"],
    prompt: "Adult: one new road, 'Show me what is wrong.' The gap found alone means choosing a fix piece comes next. Needing the car to stop there means more gap games. Record the observation level.",
    choices: choices(["Gap found alone", "After the car stopped there", "Not today"], 0),
    rubric: observationRubric(
      ["locates a gap in a toy road or track", "Points to, touches or looks at the gap on three of four layouts with no cue", "After the adult drives the car to the gap."],
      ["gaps", "Gaps located.", "None or one of four.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: new road. 'Show me.' Wait.",
    "Adult: 'Gap?'",
    "Adult: road in view; wait.",
    "Road in reach; wait for a gaze or reach. Record the level.",
  ], CTX),
  play({
    id: "eng-prek-gap-reteach", title: "Feel along the road",
    skillId: spotGap, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["road-gap"],
    prompt: "Adult: if the gap is hard to see, feel it. Run your finger along the road pieces: 'bump, bump, bump... drop!' The finger falls into the gap. Take the child's finger along the same way, or let them run the car with their hand on it. Felt first, then seen.",
  }, [
    "Adult: finger along the road, 'bump, bump, drop!'. The child's finger next, or the car under their hand.",
    "Adult: 'Bump, bump, drop!'",
    "Adult: run the car slowly with the child's hand on it; the drop is the gap.",
    "Run the car under the learner's hand along the road to the gap. Record engagement.",
  ], CTX),
  play({
    id: "eng-prek-gap-transfer", title: "The puzzle with a piece missing",
    skillId: spotGap, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-puzzle-gap"],
    assetRefs: ["road-gap"],
    prompt: "Adult, at home: a simple puzzle with one piece out. 'What is missing? Show me.' Wait.",
    choices: choices(["Pointed to the empty space", "Did not find it"], 0),
  }, [
    "Adult: puzzle with one piece out. 'Show me.' Wait.",
    "Adult: 'Missing?'",
    "Adult: a gaze or reach toward the hole counts.",
    "Puzzle in reach; wait; record the level.",
  ], CTX),
  play({
    id: "eng-prek-gap-summative", title: "Six gaps",
    skillId: spotGap, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["road-gap"],
    prompt: "Adult: six layouts across the session, including two with the gap near the end. 'Show me what is wrong.' Five of six located with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six found alone", "Three or four", "Found only after the car stopped"], 0),
    rubric: observationRubric(
      ["locates gaps across layouts", "Five or six of six gaps located with no cue", "After the adult drives the car to the gap."],
      ["located", "Gaps located.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six layouts. Wait each time.",
    "Adult: 'Gap?' Six times.",
    "Adult: gaze or reach each time.",
    "Six layouts; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── choose a material to fix the gap ──
  play({
    id: "eng-prek-fix-instruction", title: "Try a piece in the gap",
    skillId: fixGap, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["fix-pieces", "road-gap"],
    prompt: "Adult: three pieces beside the gap. 'This one.' Try the short piece: the car drops. 'Too short. Try another.' The tall piece: the car bumps. 'Too tall.' The flat piece: the car drives through. 'It fits! Try a piece, drive the car, see.'",
  }, [
    "Adult: try short, car drops. Try tall, car bumps. Try flat, car drives through. 'Try, drive, see.'",
    "Adult: 'Try. Drive. Fits!'",
    "Adult: try each piece slowly and drive the car after each.",
    "Try each of the three pieces in the gap and drive the car after each. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "eng-prek-fix-guided", title: "Pick a piece",
    skillId: fixGap, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["fix-pieces"],
    prompt: "Adult: a new gap and the three pieces. 'Pick one and try it.' Wait. Hold each piece over the gap only if needed and record prompted. Drive the car after the try. Then ask 'Did the car get across?'",
    choices: choices(["Yes, it fit", "No, too short", "No, too tall"], 0),
  }, [
    "Adult: 'Pick one and try it.' Wait. Hold pieces over the gap only if needed. Drive the car.",
    "Adult: 'Pick. Try.'",
    "Adult: pieces in fixed places; a reach toward one is the pick; you place it where the child points.",
    "Three pieces in reach by the gap; wait for a reach; place it; drive the car. Record the level.",
  ], CTX),
  play({
    id: "eng-prek-fix-independent", title: "Fix three gaps",
    skillId: fixGap, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["fix-pieces", "road-gap"],
    prompt: "Adult: three gaps in turn with three pieces each time. 'Fix the road.' Record independent when a piece is tried in the gap on each with no cue; choosing the fitting piece first is noted but not required. Then ask which piece let the car through.",
    choices: choices(["Fits", "Too short", "Too tall"], 0),
  }, [
    "Adult: 'Fix the road.' Wait. Three gaps.",
    "Adult: 'Fix.' Three times.",
    "Adult: a reach for a piece and a placement or pointed direction counts.",
    "Three gaps with pieces in reach; wait; record each level.",
  ], CTX),
  play({
    id: "eng-prek-fix-independent-match", title: "Which piece did what?",
    skillId: fixGap, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["fix-pieces"],
    prompt: "Adult: after trying all three, let the child place each piece on the card for what happened: fits, too short, too tall.",
    choices: [
      { id: "fx-fit", label: "The flat piece", value: "Fits", correct: true },
      { id: "fx-short", label: "The short piece", value: "Too short", correct: true },
      { id: "fx-tall", label: "The tall piece", value: "Too tall", correct: true },
    ],
  }, [
    "Adult: 'The flat one... what happened?' Place it. Then the others.",
    "Adult: 'This one?'",
    "Adult: the child drags or points piece-then-card.",
    "Lay the three cards; offer each piece; wait for a reach. Record each level.",
  ], CTX),
  play({
    id: "eng-prek-fix-formative", title: "Tried a piece alone?",
    skillId: fixGap, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["fix-pieces"],
    prompt: "Adult: a new gap and three pieces, 'Fix the road.' A piece tried with no cue means try-another-way comes next. Needing each piece held over the gap means more fix play. Record the observation level.",
    choices: choices(["Tried a piece alone", "After I held pieces over the gap", "Did not try"], 0),
    rubric: observationRubric(
      ["chooses a piece and tries it in the gap", "A piece picked and tried in the gap on each of three gaps with no cue", "After the adult holds each piece over the gap."],
      ["tries", "Gaps where a piece was tried.", "None.", "One of three.", "Two or three."],
    ),
  }, [
    "Adult: 'Fix the road.' Wait.",
    "Adult: 'Fix.'",
    "Adult: pieces in reach; wait.",
    "Pieces by the gap; wait for a reach; record the level.",
  ], CTX),
  play({
    id: "eng-prek-fix-reteach", title: "Two pieces, one obvious",
    skillId: fixGap, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["fix-pieces"],
    prompt: "Adult: if three pieces are too many, offer two that are very different: one that fits and one far too big to go anywhere near the gap. 'Which one?' Try the one chosen; drive the car. Then three pieces again.",
  }, [
    "Adult: two pieces, one fits, one huge. 'Which one?' Try it. Then three again.",
    "Adult: 'Which? Try.'",
    "Adult: two pieces in reach; a reach is the pick.",
    "Two very different pieces in reach; wait for a reach; place and drive. Record engagement.",
  ], CTX),
  play({
    id: "eng-prek-fix-transfer", title: "Fix the train track",
    skillId: fixGap, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-train-track"],
    assetRefs: ["fix-pieces"],
    prompt: "Adult, at home: a train track with a gap and three loose pieces. 'Fix the track.' Watch for a piece tried in the gap.",
    choices: choices(["Tried a piece", "Did not try"], 0),
  }, [
    "Adult: 'Fix the track.' Wait.",
    "Adult: 'Fix.'",
    "Adult: a reach and placement or direction counts.",
    "Pieces by the gap; wait; record the level.",
  ], CTX),
  play({
    id: "eng-prek-fix-summative", title: "Fix four gaps",
    skillId: fixGap, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["fix-pieces", "road-gap"],
    prompt: "Adult: four gaps across the session, three pieces each. A piece tried in the gap with no cue on all four, and the car across on at least three, is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Tried alone on all four", "On two or three", "Only after I held pieces up"], 0),
    rubric: observationRubric(
      ["chooses and tries fix pieces across gaps", "A piece tried with no cue on all four gaps", "After the adult holds pieces over the gap."],
      ["across", "Gaps where the car finally got across.", "None or one.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: four gaps. 'Fix the road.' Wait each time.",
    "Adult: 'Fix.' Four times.",
    "Adult: reach and placement or direction each time.",
    "Four gaps; record each level. Stop when the learner signals done.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "stem-engineering-prek-fall-2026",
  title: "Engineering · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "stem_engineering",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-engineering"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("the Block Road", "large wooden blocks, a toy road with removable pieces, a toy car and three fix pieces"),
  assets,
  activities,
};

export const stemEngineeringPreKFall2026: ContentPack = sealPreKPack(draft, [tower, spotGap, fixGap],
  "K12-5: first PRE_K-labelled Forge pack. The Block Road: a standing five-block tower, spotting the gap in a road, choosing and trying a fix piece; directing a partner counts, falls are part of building, observation-ladder rubrics.");
