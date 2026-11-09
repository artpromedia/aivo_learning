/**
 * Physical education and health, PreK — Fall 2026 (K12-5, Vigor).
 *
 * The Movement Mat: spot markers, two cones, a large soft ball, a wide
 * target and the adult's stop signal. Three skills from
 * `k12w5-prek-physical-education`:
 *   1. aivo.physical-education.prek.travel-open-space — travel across the
 *      room in the learner's own way without bumping into people or things;
 *   2. aivo.physical-education.prek.roll-ball-target — roll or push a large
 *      ball toward a partner or wide target;
 *   3. aivo.physical-education.prek.stop-look-adult — stop and turn toward
 *      the adult when the stop signal comes.
 *
 * Movement is observed by an adult, never inferred from a screen; walking,
 * crawling, wheeling and walker use are all "travel"; nothing the care plan
 * excludes is ever asked for, and speed is never scored.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sceneBoard, sealPreKPack } from "./prek-shared.js";

const travel = "aivo.physical-education.prek.travel-open-space";
const rollBall = "aivo.physical-education.prek.roll-ball-target";
const stopLook = "aivo.physical-education.prek.stop-look-adult";
const CTX = "movement-mat";

const assets: Asset[] = [
  sceneBoard("mat-path", "Across the mat", [{ label: "Start spot", fill: "#d4edda" }, { label: "Open space", fill: "#eef4f1" }, { label: "End spot", fill: "#f7c5b8" }], "The movement mat: a green start spot, open space in the middle with two soft cones, and a red end spot."),
  labeledCards("ways-to-travel", [{ label: "Walk", fill: "#fff3b0" }, { label: "Crawl", fill: "#e9d2b4" }, { label: "Wheel", fill: "#cfe3f5" }], "Three ways to travel: walking, crawling and wheeling."),
  labeledCards("ball-target", [{ label: "Big soft ball", fill: "#e05252" }, { label: "Partner's hands", fill: "#e9d2b4" }, { label: "Wide goal", fill: "#d4edda" }], "A big soft ball, a partner with open hands, and a wide floor goal made of two cones."),
  labeledCards("signals", [{ label: "Raised hand", fill: "#f7c5b8" }, { label: "Drum beat", fill: "#c98b4a" }, { label: "Flash light", fill: "#fff3b0" }], "Three stop signals: a raised hand, one drum beat, and a flashed light."),
];

const activities: Activity[] = [
  play({
    id: "pe-prek-orient", title: "Welcome to the movement mat",
    skillId: travel, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["mat-path"],
    prompt: "Adult: show the start spot, the open space and the end spot. 'This is our moving place. We travel, we roll the ball, and we stop on the signal.' Today you only watch: does the child cross the mat without bumping, roll the ball toward the goal, and stop and look when you signal? Record independent, prompted, partner-assisted or not observed. The child's own way of moving is the form; nothing the care plan excludes is asked for.",
  }, [
    "Adult: show the spots. 'We travel, roll, and stop on the signal.' Today we only watch.",
    "Adult: 'Our moving place.'",
    "Adult: mat in view; nothing to answer yet.",
    "Bring the learner to the mat edge and show the spots. Record engagement only.",
  ], CTX),

  // ── travel open space ──
  play({
    id: "pe-prek-travel-instruction", title: "Cross without bumping",
    skillId: travel, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["mat-path", "ways-to-travel"],
    prompt: "Adult: stand on the start spot. 'I look where I am going. I see the cone, so I go around it. I see Maya, so I leave her space.' Walk to the end spot, curving round the cone. 'Across, with no bumps. You can walk, crawl or wheel, your way.'",
  }, [
    "Adult: start spot, look ahead, go round the cone, leave space, end spot. 'Your way of moving is fine.'",
    "Adult: 'Look. Go around. No bumps.'",
    "Adult: cross slowly, exaggerating the look-ahead and the curve round the cone.",
    "Cross the mat slowly round the cone while the learner watches from the start spot. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "pe-prek-travel-guided", title: "Cross with me",
    skillId: travel, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["mat-path"],
    prompt: "Adult: 'Let's go to the end spot.' Travel alongside the child, pointing out the clear path only if needed and recording prompted. Then ask 'What did we go around?'",
    choices: choices(["The cone", "The ball", "The door"], 0),
  }, [
    "Adult: travel alongside. Point out the path only if needed. 'What did we go around?'",
    "Adult: 'To the end spot.' 'Around what?'",
    "Adult: travel alongside in the child's own way; a look at the cone counts for the question.",
    "Move alongside with a hand near the chair or shoulder only if needed; record the level.",
  ], CTX),
  play({
    id: "pe-prek-travel-independent", title: "Three crossings",
    skillId: travel, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["mat-path"],
    prompt: "Adult: with three or four other children or soft obstacles on the mat, say only 'Go to the end spot.' Three times. Record independent when two of three crossings have no contact with people or objects and no cue from you.",
    choices: choices(["Two or three clear crossings alone", "Clear after I pointed the path", "Bumped each time"], 0),
  }, [
    "Adult: 'Go to the end spot.' Three times. Point only if needed.",
    "Adult: 'Go.' Three times.",
    "Adult: the child's own way of moving; watch for contact.",
    "Three crossings; record contact and the level each time.",
  ], CTX),
  play({
    id: "pe-prek-travel-independent-choice", title: "Which way around?",
    skillId: travel, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["mat-path"],
    prompt: "Adult: a cone sits in the middle of the path and a friend stands on one side. 'Which way around?' Wait for a point or move toward the clear side.",
    choices: choices(["Around the empty side", "Straight through the cone", "Past the friend"], 0),
  }, [
    "Adult: cone and friend. 'Which way around?' Wait.",
    "Adult: 'Which way?'",
    "Adult: a look or move toward the clear side is the answer.",
    "Set the cone and a soft toy on one side; wait for a gaze or move toward the clear side. Record the level.",
  ], CTX),
  play({
    id: "pe-prek-travel-formative", title: "No bumps on their own?",
    skillId: travel, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["mat-path"],
    prompt: "Adult: one crossing with others on the mat. No contact and no cue means the ball roll comes next. Contact, or needing the path pointed out, means more open-space travel with fewer people first. Record the observation level.",
    choices: choices(["No contact, no cue", "Clear after I pointed", "Bumped"], 0),
    rubric: observationRubric(
      ["travels across open space without bumping", "Two of three crossings with no contact and no cue", "Clear crossings after the adult points out the path."],
      ["crossings", "Crossings without contact.", "None.", "One of three.", "Two or three."],
    ),
  }, [
    "Adult: one crossing. Watch for contact.",
    "Adult: 'Go.' Watch.",
    "Adult: watch for contact.",
    "One crossing; record contact and the level.",
  ], CTX),
  play({
    id: "pe-prek-travel-reteach", title: "Follow the tape road",
    skillId: travel, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["mat-path"],
    prompt: "Adult: if bumps keep happening, draw the path. Tape a wide road on the floor from start to end, curving round the cone. 'Stay on the road.' The road shows where the clear space is. As crossings get clear, peel up sections of tape until only the spots remain.",
  }, [
    "Adult: tape a wide road round the cone. 'Stay on the road.' Peel it up gradually.",
    "Adult: 'On the road.'",
    "Adult: travel the road slowly first.",
    "Tape a wide road and travel it slowly with the learner alongside. Record engagement.",
  ], CTX),
  play({
    id: "pe-prek-travel-transfer", title: "Across the playground",
    skillId: travel, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:playground-crossing"],
    assetRefs: ["mat-path"],
    prompt: "Adult, at the playground: 'Go to the bench.' Watch the crossing past other children and equipment.",
    choices: choices(["Crossed with no bumps", "Bumped or needed my point"], 0),
  }, [
    "Adult: 'Go to the bench.' Watch.",
    "Adult: 'Go.'",
    "Adult: own way of moving; watch for contact.",
    "One playground crossing; record the level.",
  ], CTX),
  play({
    id: "pe-prek-travel-summative", title: "Five crossings in a busy room",
    skillId: travel, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["mat-path"],
    prompt: "Adult: five crossings across the session with others moving on the mat. Four of five with no contact and no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Four or five clear alone", "Two or three", "Clear only with my path pointed"], 0),
    rubric: observationRubric(
      ["travels through a busy space without contact", "Four or five of five crossings with no contact and no cue", "After the adult points out the path."],
      ["clear", "Crossings without contact.", "Fewer than two.", "Two or three.", "Four or five."],
    ),
  }, [
    "Adult: five crossings. Watch.",
    "Adult: 'Go.' Five times.",
    "Adult: watch each crossing.",
    "Five crossings; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── roll the ball to a target ──
  play({
    id: "pe-prek-roll-instruction", title: "Roll it to me",
    skillId: rollBall, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["ball-target"],
    prompt: "Adult: sit facing another adult a metre away, legs wide. 'I look at Sam's hands. I push the ball with both hands. Roll!' The ball rolls to Sam. Sam rolls it back. 'Look at the target, then push. A partner's hands or the big goal, either one.'",
  }, [
    "Adult: sit facing a partner. 'Look at the hands. Push. Roll!' Partner rolls it back.",
    "Adult: 'Look. Push. Roll!'",
    "Adult: roll slowly, showing the look and the two-hand push; a ramp release is shown too.",
    "Roll the ball slowly to a partner, then show the ramp: the ball released at the top rolls to the goal. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "pe-prek-roll-guided", title: "Roll to the goal with me",
    skillId: rollBall, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["ball-target"],
    prompt: "Adult: put the ball in front of the child facing the wide goal. 'Roll it to the goal.' Wait. Point to the goal only if needed and record prompted. Then ask 'Where did it go?'",
    choices: choices(["To the goal", "Behind us", "Up in the air"], 0),
  }, [
    "Adult: ball in front, goal ahead. 'Roll it to the goal.' Wait. Point only if needed.",
    "Adult: 'Roll. Goal.'",
    "Adult: ball at the hands, feet or ramp; any push toward the goal counts.",
    "Place the ball at the learner's hands or on the ramp top; wait. Hand-under-hand only if the learner reaches for your hand. Record the level.",
  ], CTX),
  play({
    id: "pe-prek-roll-independent", title: "Three rolls",
    skillId: rollBall, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["ball-target"],
    prompt: "Adult: three rolls toward a partner or the wide goal with only 'Roll.' Record independent when two of three travel toward the target with no cue. Then ask what the ball rolled toward.",
    choices: choices(["The goal", "The door", "The ceiling"], 0),
  }, [
    "Adult: 'Roll.' Three times. Point only if needed.",
    "Adult: 'Roll.' Three times.",
    "Adult: hands, feet or ramp release; toward counts.",
    "Three rolls with the ramp or hands; record each level.",
  ], CTX),
  play({
    id: "pe-prek-roll-independent-match", title: "Which target did it reach?",
    skillId: rollBall, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["ball-target"],
    prompt: "Adult: set up the partner on one side and the goal on the other. Before each roll, ask 'Which one?' and after the roll let the child place a ball card on the target it reached.",
    choices: [
      { id: "t-partner", label: "Ball rolled to Sam", value: "Partner's hands", correct: true },
      { id: "t-goal", label: "Ball rolled between the cones", value: "Wide goal", correct: true },
    ],
  }, [
    "Adult: 'Which one?' Roll. 'Where did it go?' Place the card.",
    "Adult: 'Which?' Roll.",
    "Adult: a look toward a target before the roll counts as choosing.",
    "Hold the ball still and wait for a gaze toward a target, then release toward it. Record the level.",
  ], CTX),
  play({
    id: "pe-prek-roll-formative", title: "Toward the target alone?",
    skillId: rollBall, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["ball-target"],
    prompt: "Adult: one roll with only 'Roll.' Toward the target alone means stop-on-signal games come next. Needing the goal pointed out, or your hands on the ball, means more rolling play. Record the observation level.",
    choices: choices(["Toward the target alone", "Toward after I pointed", "Hands guided"], 0),
    rubric: observationRubric(
      ["rolls a large ball toward a target", "Two of three rolls travel toward the partner or goal after 'roll' alone", "After the adult points to the target."],
      ["toward", "Rolls that travelled toward the target.", "None.", "One of three.", "Two or three."],
    ),
  }, [
    "Adult: 'Roll.' Watch.",
    "Adult: 'Roll.'",
    "Adult: watch the direction.",
    "One roll; record direction and the level.",
  ], CTX),
  play({
    id: "pe-prek-roll-reteach", title: "Ramp to the goal",
    skillId: rollBall, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["ball-target"],
    prompt: "Adult: if the push is hard to aim, let a ramp aim it. Prop a board toward the goal. The child only has to let go of the ball at the top. 'Let go... roll... goal!' Then lower the ramp, then no ramp and a two-hand push from sitting.",
  }, [
    "Adult: ramp aimed at the goal. Let go at the top. Then lower it. Then no ramp.",
    "Adult: 'Let go. Goal!'",
    "Adult: ramp top at the hands; release is the roll.",
    "Set the ramp toward the goal with the ball under the learner's hand at the top; wait for the release. Record engagement.",
  ], CTX),
  play({
    id: "pe-prek-roll-transfer", title: "Roll to grandma",
    skillId: rollBall, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-living-room-roll"],
    assetRefs: ["ball-target"],
    prompt: "Adult, at home: sit a metre apart. 'Roll it to me.' Watch the direction.",
    choices: choices(["Rolled toward me", "Rolled away or needed my hands"], 0),
  }, [
    "Adult: 'Roll it to me.' Watch.",
    "Adult: 'Roll.'",
    "Adult: toward counts.",
    "Ball at the hands; wait; record the level.",
  ], CTX),
  play({
    id: "pe-prek-roll-summative", title: "Six rolls, two targets",
    skillId: rollBall, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["ball-target"],
    prompt: "Adult: six rolls, alternating partner and goal, with only 'Roll.' Four of six toward the named target with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Four or more toward the target alone", "Two or three", "Only with my hands"], 0),
    rubric: observationRubric(
      ["rolls toward alternating targets", "Four or more of six rolls toward the named target after 'roll' alone", "After the adult points to the target."],
      ["toward", "Rolls toward the named target.", "Fewer than two.", "Two or three.", "Four to six."],
    ),
  }, [
    "Adult: six rolls, alternating. Watch.",
    "Adult: 'Roll.' Six times.",
    "Adult: hands, feet or ramp.",
    "Six rolls with the ramp or hands; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── stop and look on the signal ──
  play({
    id: "pe-prek-stop-instruction", title: "When the hand goes up, we stop and look",
    skillId: stopLook, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["signals"],
    prompt: "Adult: another adult moves about the mat. You raise your hand. They stop and turn toward you. 'Hand up: stop, and look at me.' Do it again with one drum beat, and once with the flashed light for a learner who does not hear the drum. 'Stop means I need your eyes or your face my way.'",
  }, [
    "Adult: a grown-up moves; hand up; they stop and turn to you. Again with a drum beat and the light.",
    "Adult: hand up. 'Stop. Look.'",
    "Adult: show all three signals; the partner stops and turns.",
    "Raise your hand, beat the drum once, flash the light, each time with the partner stopping and turning. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "pe-prek-stop-guided", title: "Stop with me",
    skillId: stopLook, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["signals"],
    prompt: "Adult: move about the mat together. Raise your hand and stop. Wait. Say the child's name only if needed and record prompted. Then ask 'Which signal did I use?'",
    choices: choices(["Raised hand", "Drum beat", "Flash light"], 0),
  }, [
    "Adult: move together. Hand up. Wait. Name only if needed.",
    "Adult: hand up. Wait.",
    "Adult: use the signal the child can perceive; a stop and a turn of the body or gaze count.",
    "Move alongside; give the signal; wait. Record the level before saying the name.",
  ], CTX),
  play({
    id: "pe-prek-stop-independent", title: "Four signals",
    skillId: stopLook, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["signals"],
    prompt: "Adult: during free movement, give the agreed signal four times with no words. Record independent when the child stops within a few seconds and turns toward you on three of four. Then ask what the drum beat means.",
    choices: choices(["Stop and look", "Go faster", "Sit down"], 0),
  }, [
    "Adult: four signals, no words. Watch.",
    "Adult: signal. Watch. Four times.",
    "Adult: the perceivable signal each time; body or gaze orienting counts.",
    "Four signals during free movement; record each level.",
  ], CTX),
  play({
    id: "pe-prek-stop-independent-match", title: "Match the signal to what we do",
    skillId: stopLook, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["signals"],
    prompt: "Adult: show the raised-hand card and the GO music card and let the child place 'stop and look' and 'move' on the matching card.",
    choices: [
      { id: "sig-hand", label: "Stop and look", value: "Raised hand", correct: true },
      { id: "sig-music", label: "Move", value: "Music playing", correct: true },
    ],
  }, [
    "Adult: 'Which card means stop and look?' Place it.",
    "Adult: 'Stop. Which?'",
    "Adult: the child drags or points card-then-card.",
    "Hold the two cards; wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "pe-prek-stop-formative", title: "Stopped on the signal alone?",
    skillId: stopLook, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["signals"],
    prompt: "Adult: one signal with no words. A stop and a turn within a few seconds means waiting for the go signal comes next. Needing the name said means more stop-and-look games. Record the observation level.",
    choices: choices(["Stopped and turned alone", "After I said the name", "Kept moving"], 0),
    rubric: observationRubric(
      ["stops and orients to the adult on the signal", "Stops within a few seconds and turns body or gaze toward the adult on three of four signals, signal alone", "After the adult also says the child's name."],
      ["signals", "Signals met with a stop and a turn.", "None or one of four.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: signal. Watch.",
    "Adult: signal.",
    "Adult: perceivable signal; watch.",
    "Give the signal once; record the level.",
  ], CTX),
  play({
    id: "pe-prek-stop-reteach", title: "Stop on the spot",
    skillId: stopLook, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["signals"],
    prompt: "Adult: if stopping mid-movement is hard, give the stop a place. Scatter spot markers. 'When the hand goes up, find a spot and stop on it.' The spot gives the body somewhere to land, and from the spot the turn toward you is easy. Later, fewer spots, then none.",
  }, [
    "Adult: spots on the floor. 'Hand up: find a spot, stop on it.' Fewer spots later.",
    "Adult: 'Hand up. Spot.'",
    "Adult: spots within reach of the child's travel; stopping on one is the stop.",
    "Scatter spots; give the signal; wait for a stop on a spot. Record engagement.",
  ], CTX),
  play({
    id: "pe-prek-stop-transfer", title: "Stop at the car park",
    skillId: stopLook, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-car-park-edge"],
    assetRefs: ["signals"],
    prompt: "Adult, walking to the car with a hand on or near the child: give the agreed stop signal at the kerb and watch. This is a practice of the signal; the adult's hand is the safety.",
    choices: choices(["Stopped and looked", "Kept going"], 0),
  }, [
    "Adult: hand near the child. Signal at the kerb. Watch.",
    "Adult: signal.",
    "Adult: perceivable signal; hand near.",
    "Signal at the kerb with a hand on the chair or shoulder; record the level.",
  ], CTX),
  play({
    id: "pe-prek-stop-summative", title: "Six signals across play",
    skillId: stopLook, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["signals"],
    prompt: "Adult: six agreed signals across active play, no words. Five of six met with a stop and a turn toward you is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six alone", "Three or four", "Only with my name"], 0),
    rubric: observationRubric(
      ["stops and orients across a play session", "Five or six of six signals met with a stop within a few seconds and a turn toward the adult, signal alone", "After the adult also says the name."],
      ["met", "Signals met.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six signals. Watch.",
    "Adult: signal. Six times.",
    "Adult: perceivable signal each time.",
    "Six signals; record each level. Stop when the learner signals done.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "pe-health-prek-fall-2026",
  title: "PE and Health · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "pe_health",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-physical-education"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("the Movement Mat", "spot markers, soft cones, a large soft ball, a ramp and the stop signals"),
  assets,
  activities,
};

export const peHealthPreKFall2026: ContentPack = sealPreKPack(draft, [travel, rollBall, stopLook],
  "K12-5: first PRE_K-labelled Vigor pack. The Movement Mat: travel open space without bumping, roll a ball toward a target, stop and look on the signal; adult-observed, own mode of travel, no speed scoring, care plan governs.");
