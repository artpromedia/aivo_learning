/**
 * Physical education and health, PreK — Fall 2026 (K12-5 B09, Vigor).
 *
 * First PRE_K-labelled Vigor pack, on the draft `k12w5-prek-physical-education`
 * repair graph (early-childhood AND adapted-PE specialist review pending).
 * One play routine, Spot Markers and the Big Ball: spot markers in an open
 * space with soft obstacles, a large ball to roll to a partner, and a
 * rabbit card and a turtle card for fast and slow.
 *
 *   1. aivo.physical-education.prek.travel-open-space — move across the
 *      room in my own way without bumping into people or things;
 *   2. aivo.physical-education.prek.roll-ball-target — roll or push a big
 *      ball toward a partner or a wide target;
 *   3. aivo.physical-education.prek.fast-slow-cues — change between fast
 *      and slow moving when shown the picture or hand signal.
 *
 * Every movement statement names the learner's own mode of travel
 * (walking, crawling, wheeling, walker, supported standing) as the form;
 * nothing is inferred from a screen tap and no movement the care plan
 * excludes is required. The screen only mirrors the cards; the adult
 * observes the movement. Checks are observations on the PreK ladder (see
 * prek-shared.ts). Nothing is timed and speed is relative to the learner's
 * own pace.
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

const travel = "aivo.physical-education.prek.travel-open-space";
const rollBall = "aivo.physical-education.prek.roll-ball-target";
const fastSlow = "aivo.physical-education.prek.fast-slow-cues";

const SPOTS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 140"><rect width="320" height="140" fill="#fff8e1"/><g stroke="#333" stroke-width="2"><ellipse cx="40" cy="110" rx="26" ry="10" fill="#2e8b57"/><ellipse cx="280" cy="30" rx="26" ry="10" fill="#4a90d9"/></g><g fill="#f4a3a3" stroke="#8a2a2a" stroke-width="2"><rect x="120" y="40" width="40" height="40" rx="10"/><rect x="190" y="80" width="40" height="40" rx="10"/></g><path d="M60 100 q60 -40 70 -40 q60 10 130 -40" stroke="#2e8b57" stroke-width="4" stroke-dasharray="10 8" fill="none"/></svg>`;
const BALL_PARTNER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120"><rect width="300" height="120" fill="#fff"/><circle cx="40" cy="40" r="18" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><rect x="22" y="60" width="36" height="40" rx="8" fill="#4a90d9"/><circle cx="260" cy="40" r="18" fill="#e8c39e" stroke="#b18a63" stroke-width="2"/><rect x="242" y="60" width="36" height="40" rx="8" fill="#e05252"/><circle cx="130" cy="90" r="24" fill="#f4d35e" stroke="#9a7b10" stroke-width="3"/><path d="M160 90 h50" stroke="#333" stroke-width="3"/><path d="M205 82 l10 8 l-10 8" stroke="#333" stroke-width="3" fill="none"/></svg>`;
const RABBIT_TURTLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 120"><rect width="230" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="120" y="10" width="100" height="100" rx="8" fill="#fff"/></g><ellipse cx="60" cy="70" rx="26" ry="18" fill="#bdbdbd" stroke="#616161" stroke-width="2"/><circle cx="82" cy="52" r="12" fill="#bdbdbd" stroke="#616161" stroke-width="2"/><path d="M76 42 l-4 -22 l8 4z M86 42 l4 -22 l-8 4z" fill="#bdbdbd" stroke="#616161" stroke-width="2"/><path d="M20 70 q-8 -4 -4 -12 M18 80 q-10 0 -8 -8" stroke="#616161" stroke-width="2" fill="none"/><ellipse cx="170" cy="72" rx="30" ry="18" fill="#66bb6a" stroke="#2e7d32" stroke-width="2"/><circle cx="203" cy="72" r="9" fill="#a5d6a7" stroke="#2e7d32" stroke-width="2"/><rect x="150" y="84" width="10" height="12" fill="#a5d6a7"/><rect x="180" y="84" width="10" height="12" fill="#a5d6a7"/></svg>`;
const CONES_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><rect width="300" height="100" fill="#fff"/><g fill="#ff8c00" stroke="#9a4f00" stroke-width="2"><path d="M30 80 l12 -45 l12 45z"/><path d="M110 80 l12 -45 l12 45z"/><path d="M190 80 l12 -45 l12 45z"/><path d="M270 80 l12 -45 l12 45z"/></g><path d="M0 88 h300" stroke="#9a4f00" stroke-width="3" stroke-dasharray="8 6"/></svg>`;
const GO_SIGNAL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100" fill="#fff"/><path d="M40 70 v-25 q0 -8 8 -8 q8 0 8 8 v-15 q0 -8 8 -8 q8 0 8 8 v-8 q0 -8 8 -8 q8 0 8 8 v12 q0 -8 8 -8 q8 0 8 8 v36 q0 16 -16 16 h-24 q-16 0 -16 -16z" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><circle cx="150" cy="50" r="30" fill="#2e8b57"/><text x="150" y="56" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#fff">GO</text></svg>`;

const assets: Asset[] = [
  { id: "spot-markers", kind: "inline_svg", src: SPOTS_SVG, alt: "An open floor with a green spot marker at one end, a blue spot marker at the other, two soft pink obstacles in between and a dashed path curving around them." },
  { id: "ball-to-partner", kind: "inline_svg", src: BALL_PARTNER_SVG, alt: "Two children sitting apart facing each other with a big yellow ball rolling from one toward the other." },
  { id: "rabbit-turtle-cards", kind: "inline_svg", src: RABBIT_TURTLE_SVG, alt: "Two picture cards: a grey rabbit with motion lines for fast, and a green turtle for slow." },
  { id: "cone-boundary", kind: "inline_svg", src: CONES_SVG, alt: "Four orange cones in a row with a dashed line marking the edge of the play space." },
  { id: "go-signal", kind: "inline_svg", src: GO_SIGNAL_SVG, alt: "A raised open hand beside a green circle that says GO." },
];

const play = preKPlayFactory({
  contextTag: "context:spot-markers",
  realObjects: "Real spot markers, soft foam obstacles, a large light ball or ramp, big laminated rabbit and turtle cards and the learner's own mobility equipment are in place before each prompt",
  supports: {
    SUPPORTED: ["adult shows the card or signal, says the word once and waits", "one crossing, roll or cue at a time"],
    LOW_VERBAL: ["doing the movement, pointing or one word is a complete answer", "adult names the two cards before asking"],
    NON_VERBAL: ["the learner's own movement, a turn, a gaze or a reach is the answer", "cards stay in fixed positions; AAC for fast, slow, go and stop"],
  },
});

const draft: Omit<ContentPack, "review"> = {
  id: "pe-health-prek-fall-2026",
  title: "Physical Education & Health · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "pe_health",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-physical-education"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult leads the movement in the real space while the screen mirrors the cards; the child answers by moving in their own way, rolling the ball, pointing or saying a word. The adult observes the movement; nothing is inferred from a tap. Evidence is recorded on the observation ladder and speed is relative to the child's own pace.",
      supports: ["adult-led movement in the real space with cards beside the screen", "the learner's own mode of travel is the form; pointing accepted in place of spoken answers"],
    },
    SUPPORTED: {
      description: "One crossing, one roll or one speed cue at a time, with the adult modeling once before each new kind of task and then waiting; the path is short and a model can be repeated on request.",
      supports: ["model-then-wait on every new task type", "short paths and single cues with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Doing the movement, pointing to a card or saying one word ('fast', 'slow', 'roll') is a complete answer; the adult names the cards before the child responds and never asks for a sentence.",
      supports: ["movement, single-word or pointing answers", "adult names each card first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by moving, turning, pointing, eye gaze, a push on a ramp or AAC; nothing requires speech, and the cards, markers and ball stay in fixed places.",
      supports: ["movement, eye gaze and reaching recorded as answers", "AAC buttons for fast, slow, go and stop; ramp release as the roll"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs the routine in the real space with the learner's own mobility equipment, a ramp for the ball and large cards; the screen only mirrors the cards. Any movement of any body part, a turn, a gaze or a release on the ramp is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available. The care plan governs every form.",
      supports: ["ramp, large light ball, big cards and the learner's equipment in place before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "pe-health-prek-orient", title: "Welcome to spot markers and the big ball",
      skillId: travel, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:spot-markers"],
      assetRefs: ["spot-markers", "ball-to-partner"],
      prompt: "Spot markers, a big ball and two speed cards. Adult: this first lesson only watches how the child already moves in play. Set out two spot markers with soft obstacles between, the big ball and the rabbit and turtle cards. Watch for three things: does the child travel from one marker to the other in their own way without bumping, roll the ball toward you, and change speed when you show a card? Record each as independent, prompted, partner-assisted or not observed, and note the mode of travel. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: set out the markers, soft obstacles, the ball and the two cards. Say 'move, roll, fast and slow'. Today we only watch how the child already moves.",
      "Adult: 'Spots. Ball. Fast, slow.' Set out and watch.",
      "Adult: set out the markers, ball and cards within view and let the child move, reach or look. Nothing to answer yet.",
      "Set the markers, the large light ball on its ramp and the big cards in the learner's space and let them explore in their own way. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · move through open space ──
    play({
      id: "pe-health-prek-travel-instruction", title: "Green spot to blue spot, no bumps",
      skillId: travel, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["spot-markers"],
      prompt: "Adult: stand on the green spot. 'I am going to the blue spot.' Look at the soft blocks in the way: 'I go around, not through.' Travel slowly around them, hands to yourself, and stop on the blue spot: 'No bumps!' Say: 'We look for the open path and we go around our friends and the blocks. Walking, crawling or wheeling, it is your way of going.'",
    }, [
      "Adult: on the green spot. 'Going to the blue spot.' Look at the blocks: 'around, not through'. Travel around, stop on blue: 'no bumps!'.",
      "Adult: green spot. Look. Around. Blue spot. 'No bumps.'",
      "Adult: travel slowly from spot to spot around the obstacles, pointing at the open path first. No words needed from the child.",
      "Travel from the green marker to the blue one around the soft blocks, pointing at the open path first, in a way the learner can see. Offer to go together on the second pass. The learner watches, moves or passes.",
    ]),
    play({
      id: "pe-health-prek-travel-guided", title: "Which way is clear?",
      skillId: travel, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["spot-markers"],
      prompt: "Adult: at the green spot with two soft blocks ahead, ask: 'Which way is clear? Show me.' Sweep your hand toward both routes. The child points to the open path, taps it on the screen or starts along it.",
      choices: preKChoices(["Around the blocks", "Through the blocks"], 0),
    }, [
      "Adult: at the green spot. 'Which way is clear? Show me.' Sweep your hand toward both ways.",
      "Adult: 'Clear way? Show me.' Sweep.",
      "Adult: hold still at the spot; a point, a gaze, a turn toward the open path or AAC 'around' all count.",
      "At the green marker with the learner, sweep your hand toward both routes and wait. Record the gaze, reach or turn toward the open path before guiding.",
    ]),
    play({
      id: "pe-health-prek-travel-independent", title: "Go to the blue spot",
      skillId: travel, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["spot-markers"],
      prompt: "Adult: three or four children or soft blocks in the space. Say only: 'Go to the blue spot.' Watch the crossing. Record independent if the child reaches the blue spot in their own way with no contact and no cue; prompted if you pointed out the clear path; partner-assisted if your hand was on the chair or shoulder. The screen card is for the adult's record only.",
      choices: preKChoices(["Blue spot", "Green spot"], 0),
    }, [
      "Adult: blocks or friends in the space. 'Go to the blue spot.' Watch. Point out the clear path only if needed and record prompted.",
      "Adult: 'Blue spot. Go.' Watch.",
      "Adult: say the cue once; watch the crossing in the learner's own way of travel.",
      "Say 'blue spot' once and wait, keeping a hand near but not on the learner's equipment. Record the crossing and any contact before helping; a hand on the chair is partner-assisted.",
    ]),
    play({
      id: "pe-health-prek-travel-formative", title: "Two crossings, no bumps?",
      skillId: travel, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["spot-markers"],
      prompt: "Adult: watch three crossings. If two of three are made with no contact and no cue, the next step is holding a steady balance or rolling the ball. If crossings need the path pointed out, more open-space travel with fewer obstacles comes next. Record the observation level and the mode of travel.",
      choices: preKChoices(["Crossed with no bumps on two of three, no cue", "Crossed after the clear path was pointed out", "Did not cross today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("travels through open space without colliding", "Travels from one marked spot to another in their own way without contact on two of three crossings after 'go to the ... spot' alone", "Crosses without contact after the adult points out the clear path."),
          preKAccuracyCriterion("no-contact", "Crossings end on the spot with no contact with people or obstacles.", "No crossing completed, or contact on every crossing.", "One of three crossings with no contact.", "Two or three of three crossings with no contact."),
        ],
      },
    }, [
      "Adult: three crossings. Watch each. No bumps on two of three without a cue?",
      "Adult: three crossings. Watch. Bumps?",
      "Adult: three cues, one per crossing; watch the learner's own travel for contact.",
      "Three crossings in the learner's own way of travel. Record contact and the level each time before any help. Not observed is a valid record.",
    ]),
    play({
      id: "pe-health-prek-travel-reteach", title: "Follow the tape path",
      skillId: travel, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["spot-markers"],
      prompt: "Adult: if bumps keep happening, draw the path on the floor with tape. A wide tape line curves from the green spot around each block to the blue spot. 'Stay on the road.' Travel the tape together, then let the child go alone. A road on the floor shows the open path before the eyes can find it. Peel up a piece of tape each day until the road is gone.",
    }, [
      "Adult: tape a wide road from green around the blocks to blue. 'Stay on the road.' Go together, then alone. Peel up tape each day.",
      "Adult: tape road. 'Stay on the road.' Together. Alone.",
      "Adult: tape a wide path around the obstacles and travel it slowly with the child. The child watches or follows.",
      "Tape a wide path the learner's equipment can follow around the soft blocks and travel it together. Record following or watching; nothing is scored.",
    ]),
    play({
      id: "pe-health-prek-travel-transfer", title: "Around the chairs at home",
      skillId: travel, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-hallway"],
      assetRefs: ["spot-markers"],
      prompt: "Adult, at home: 'Go to the kitchen door.' Two chairs are in the way. The child travels around them in their own way with no bumps.",
      choices: preKChoices(["Around the chairs", "Into the chairs"], 0),
    }, [
      "Adult: 'Go to the kitchen door.' Watch. Point out the way around only if needed.",
      "Adult: 'Kitchen door. Go.' Watch.",
      "Adult: one cue; watch the travel around the chairs.",
      "Say 'kitchen door' once and wait, hand near the equipment. Record the crossing and any contact before helping.",
    ]),
    play({
      id: "pe-health-prek-travel-summative", title: "Three spots in a busy room",
      skillId: travel, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["spot-markers", "cone-boundary"],
      prompt: "Adult: three crossings in a room with three or four other children moving (green to blue, blue to red, red to green), each with only 'go to the ... spot'. Record the observation level for the set and the mode of travel; two of three crossings with no contact and no cue is the skill demonstrated.",
      choices: preKChoices(["Clear path", "Blocked path"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("travels through a busy space without colliding", "Travels between marked spots in their own way without contact on at least two of three crossings after the cue alone", "Crosses without contact after the adult points out the clear path."),
          preKAccuracyCriterion("three-crossings", "Each crossing ends on the spot with no contact.", "Contact on every crossing, or no crossing.", "One of three with no contact.", "Two or three of three with no contact."),
        ],
      },
    }, [
      "Adult: three crossings with friends moving. 'Go to the ... spot.' Watch each; point out the path only if needed and record prompted.",
      "Adult: 'Spot. Go.' Three times. Watch.",
      "Adult: one cue per crossing; watch the learner's own travel for contact each time.",
      "Three crossings in the learner's own way among moving peers, hand near the equipment. Record contact and the level each time before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · roll the ball to a partner ──
    play({
      id: "pe-health-prek-roll-instruction", title: "Roll it to me",
      skillId: rollBall, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["ball-to-partner"],
      prompt: "Adult: sit about a metre from a helper, legs wide. Put both hands on the big ball: 'Push!' Roll it to the helper. 'It went to you!' The helper rolls it back. Say: 'We push the ball toward our partner. Hands, feet or a ramp: the ball goes toward the person.' Roll once more, slowly, with the child's hands on yours if they like.",
    }, [
      "Adult: sit a metre from a helper. Hands on the ball: 'push!'. It rolls to them. They roll it back. 'Toward our partner.' Again slowly.",
      "Adult: 'Push!' Roll. Back. Again.",
      "Adult: push the ball slowly to the helper and watch it come back, pointing to the partner first. No words needed from the child.",
      "Sit facing a helper with the large light ball on the ramp between you; release it toward the helper and let it return. Offer the ball to the learner's hands on the second round. The learner watches, pushes or passes.",
    ]),
    play({
      id: "pe-health-prek-roll-guided", title: "Who do we roll to?",
      skillId: rollBall, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["ball-to-partner"],
      prompt: "Adult: put the ball in front of the child and sit opposite with open hands. Ask: 'Who do we roll to? Roll it to me.' Pat your knees as you ask. The child pushes the ball toward you, points to you or taps the partner on the screen.",
      choices: preKChoices(["My partner", "The wall"], 0),
    }, [
      "Adult: ball in front of the child, you opposite with open hands. 'Roll it to me.' Pat your knees.",
      "Adult: 'Roll to me.' Pat knees.",
      "Adult: sit opposite with open hands; a push, a kick, a ramp release, a point or gaze toward you all count.",
      "Sit opposite the learner with the ball on the ramp aimed at you and open hands. Record the push, release, reach or gaze before guiding.",
    ]),
    play({
      id: "pe-health-prek-roll-independent", title: "Roll the ball to your partner",
      skillId: rollBall, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["ball-to-partner"],
      prompt: "Adult: a partner sits about a metre away. Say only: 'Roll the ball to your partner.' Then wait. Record independent if the ball travels toward the partner with no cue (hands, feet or ramp); prompted if you pointed to the partner and said 'roll to me'; partner-assisted if the push was hand-under-hand. The screen drag is the adult's record.",
      choices: [
        { id: "ball-partner", label: "Big ball", value: "partner", correct: true },
      ],
    }, [
      "Adult: partner a metre away. 'Roll the ball to your partner.' Wait. Point and say 'roll to me' only if needed and record prompted.",
      "Adult: partner. 'Roll.' Wait.",
      "Adult: ball within reach of hands, feet or the ramp; any push or release toward the partner counts.",
      "Set the large light ball on the ramp aimed at the partner within the learner's reach and wait. Record the release or push before helping; hand-under-hand is partner-assisted.",
    ]),
    play({
      id: "pe-health-prek-roll-independent-target", title: "Roll to the big box",
      skillId: rollBall, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["ball-to-partner", "cone-boundary"],
      prompt: "Adult: a wide box or a partner, about a metre away. Say only: 'Roll it there.' Either target is right; record independent if the ball travels toward the target with no cue.",
      choices: [
        { id: "target-box", label: "Big box", correct: true },
        { id: "target-partner", label: "Partner", correct: true },
      ],
    }, [
      "Adult: box or partner a metre away. 'Roll it there.' Wait; point only if needed.",
      "Adult: 'Roll there.' Wait.",
      "Adult: ball within reach; any push, kick or ramp release toward either target counts.",
      "Aim the ramp toward the wide box within the learner's reach and wait. Record the release or push before helping.",
    ]),
    play({
      id: "pe-health-prek-roll-formative", title: "Did the ball go toward the partner?",
      skillId: rollBall, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["ball-to-partner"],
      prompt: "Adult: watch three rolls. If two of three travel toward the partner with no cue, the next step is taking a turn with equipment and passing it on. If rolls need 'roll to me' and a point, more partner-rolling play from closer comes next. Record the observation level. Accuracy beyond 'toward' is not scored.",
      choices: preKChoices(["Rolled toward the partner on two of three, no cue", "Rolled after 'roll to me' and a point", "Did not roll today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("rolls a big ball toward a partner or target", "Rolls or pushes the ball so it travels toward the partner or target on two of three rolls after 'roll the ball to your partner' alone", "Rolls toward the target after the adult points to it and says 'roll to me'."),
          preKAccuracyCriterion("toward-target", "The ball travels toward the partner or target.", "No roll, or the ball travels away from the target every time.", "One of three rolls toward the target.", "Two or three of three rolls toward the target."),
        ],
      },
    }, [
      "Adult: three rolls. Watch each. Toward the partner on two of three without a cue?",
      "Adult: three rolls. Watch. Toward?",
      "Adult: three cues; watch each push, kick or release for direction.",
      "Three rolls from the ramp or by hand. Record direction and the level each time before any help. Not observed is a valid record.",
    ]),
    play({
      id: "pe-health-prek-roll-reteach", title: "Legs make a road",
      skillId: rollBall, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["ball-to-partner"],
      prompt: "Adult: if the ball wanders, make a road for it. Sit very close, both of you with legs wide, feet touching, so the ball cannot escape. 'Push!' It arrives every time. Cheer. Slide back a hand's width each round. A ball that always arrives teaches the push; the distance can grow later. A ramp between two chairs makes the same road for a learner who uses one.",
    }, [
      "Adult: sit very close, legs wide, feet touching. 'Push!' It arrives every time. Slide back a little each round.",
      "Adult: close. Legs wide. 'Push.' Arrives. Back a little.",
      "Adult: make a road with legs or a ramp so the ball always arrives; cheer each arrival. The child watches or pushes.",
      "Set the ramp between two chairs so the large light ball always arrives at the partner. Offer it to the learner's hands and cheer each release. Record releasing or watching; nothing is scored.",
    ]),
    play({
      id: "pe-health-prek-roll-transfer", title: "Backyard bucket roll",
      skillId: rollBall, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:backyard"],
      assetRefs: ["ball-to-partner"],
      prompt: "Adult, in the yard: a big bucket on its side and a hoop on the grass, a metre away. Say only: 'Roll the ball to the bucket. Now roll the beanbag to the hoop.' The child rolls or pushes each toward its target.",
      choices: [
        { id: "ball-bucket", label: "Big ball", value: "Bucket", correct: true },
        { id: "beanbag-hoop", label: "Beanbag", value: "Hoop", correct: true },
      ],
    }, [
      "Adult: bucket and hoop a metre away. 'Roll the ball to the bucket.' 'Roll the beanbag to the hoop.' Wait; point only if needed.",
      "Adult: 'Ball, bucket.' 'Beanbag, hoop.' Wait.",
      "Adult: items within reach; any push, kick or release toward each target counts.",
      "Aim the ramp at the bucket within the learner's reach and wait, then the beanbag toward the hoop by hand or slide. Record direction before helping.",
    ]),
    play({
      id: "pe-health-prek-roll-summative", title: "Three rolls to a friend",
      skillId: rollBall, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["ball-to-partner"],
      prompt: "Adult: three rolls to a peer sitting about a metre away, each with only 'roll the ball to [name]'. Record the observation level for the set; two of three travelling toward the peer with no cue is the skill demonstrated.",
      choices: [
        { id: "roll-1", label: "Roll one", value: "friend", correct: true },
        { id: "roll-2", label: "Roll two", value: "friend", correct: true },
        { id: "roll-3", label: "Roll three", value: "friend", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("rolls a big ball toward a peer", "Rolls or pushes the ball toward the peer on at least two of three rolls after 'roll the ball to [name]' alone", "Rolls toward the peer after the adult points and says 'roll to me'."),
          preKAccuracyCriterion("three-rolls", "Each roll travels toward the peer.", "No roll travels toward the peer.", "One of three toward the peer.", "Two or three of three toward the peer."),
        ],
      },
    }, [
      "Adult: three rolls to a friend. 'Roll the ball to [name].' Wait; point only if needed and record prompted.",
      "Adult: 'Roll to [name].' Three times.",
      "Adult: ball within reach each time; any push, kick or release toward the friend counts.",
      "Three releases from the ramp aimed at the peer. Record direction and the level each time before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · fast and slow on cue ──
    play({
      id: "pe-health-prek-speed-instruction", title: "Rabbit means fast, turtle means slow",
      skillId: fastSlow, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["rabbit-turtle-cards"],
      prompt: "Adult: hold up the rabbit card and move quickly on the spot: 'Rabbit! Fast, fast, fast!' Hold up the turtle card and move very slowly: 'Turtle... slow... slow.' Swap cards a few times. Say: 'The card tells us how to go. Fast for you is your fast; slow for you is your slow. A hand signal works too.' Show the quick-wiggle hand and the slow-wave hand.",
    }, [
      "Adult: rabbit card, move fast on the spot: 'fast, fast!'. Turtle card, move slowly: 'slow... slow'. Swap. 'Your fast, your slow.' Show the hand signals.",
      "Adult: rabbit. Fast. Turtle. Slow. Swap.",
      "Adult: show each card and move at that speed, then show the matching hand signal. No words needed from the child.",
      "Show the big rabbit card and move your arms quickly; the turtle card and move slowly, in the learner's view. Offer your hands for the learner's to rest on and feel the change. The learner watches, moves or passes.",
    ]),
    play({
      id: "pe-health-prek-speed-guided", title: "Rabbit card: how do we go?",
      skillId: fastSlow, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["rabbit-turtle-cards"],
      prompt: "Adult: hold up the rabbit card while the child is moving and ask: 'Rabbit! How do we go?' Wiggle your hand quickly as you ask. The child speeds up in their own way, says the word or taps the card.",
      choices: preKChoices(["Fast", "Slow"], 0),
    }, [
      "Adult: rabbit card up while moving. 'Rabbit! How do we go?' Quick hand wiggle.",
      "Adult: rabbit. 'How?' Quick wiggle.",
      "Adult: show the rabbit card and the quick signal; a speed-up of any body part, a point or AAC 'fast' all count.",
      "Show the big rabbit card while the learner moves and wait. Record any speed-up of any body part, reach or gaze before guiding.",
    ]),
    play({
      id: "pe-health-prek-speed-independent", title: "Turtle card: show me",
      skillId: fastSlow, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["rabbit-turtle-cards"],
      prompt: "Adult: while the child travels, hold up the turtle card and say nothing. Record independent if the child slows within a few moments from the card alone; prompted if you also said 'slow' and modelled. Speed is relative to the child's own pace and mode of travel.",
      choices: preKChoices(["Slow", "Fast"], 0),
    }, [
      "Adult: turtle card up, silent. Wait. Say 'slow' and model only if needed and record prompted.",
      "Adult: turtle. Wait.",
      "Adult: show the turtle card silently; a slow-down of any body part, a point or button press counts.",
      "Show the big turtle card while the learner moves and wait. Record any slowing of any body part first; model only afterward if needed.",
    ]),
    play({
      id: "pe-health-prek-speed-formative", title: "Four card changes",
      skillId: fastSlow, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["rabbit-turtle-cards"],
      prompt: "Adult: four card changes during travel (rabbit, turtle, rabbit, turtle), each shown silently. If the child changes speed on three of four from the card alone, the next step is stopping and looking on a signal. If changes need the word and a model, more fast-and-slow play with music comes next. Record the observation level.",
      choices: preKChoices(["Changed speed from the card alone on three of four", "Changed after the word and a model", "Kept one speed throughout"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("changes speed on a visual cue", "Speeds up for the rabbit card and slows for the turtle card, in their own way of travel, on three of four cue changes from the card alone", "Changes speed after the adult also says the word and models."),
          preKAccuracyCriterion("matches-the-card", "The speed change matches the card shown.", "No change in speed at any card.", "A matching change on one or two of four cards.", "A matching change on three or four of four cards."),
        ],
      },
    }, [
      "Adult: four silent card changes while moving. Change on three of four from the card alone?",
      "Adult: four cards. Watch. Change?",
      "Adult: four silent card changes; any matching change of any body part counts.",
      "Four big-card changes while the learner moves in their own way. Record any matching change each time before any help. Not observed is a valid record.",
    ]),
    play({
      id: "pe-health-prek-speed-reteach", title: "Fast drum, slow drum",
      skillId: fastSlow, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["rabbit-turtle-cards"],
      prompt: "Adult: if the card alone is not enough, let a drum carry the speed. Tap fast while showing the rabbit: 'fast, fast, fast.' Tap slow while showing the turtle: 'slow... slow.' Move with the drum together. The sound makes the speed something to feel, and the card rides along with it. Fade the drum to a tap on the knee, then to the card alone.",
    }, [
      "Adult: fast drum with the rabbit card, slow drum with the turtle card. Move together with the drum. Fade the drum to a knee tap, then the card alone.",
      "Adult: drum fast, rabbit. Drum slow, turtle. Move. Fade the drum.",
      "Adult: drum at each speed while showing the card and moving. The child watches, moves or feels the drum.",
      "Tap a drum the learner can feel at each speed while showing the big card and moving your arms. Record watching, moving or feeling; nothing is scored.",
    ]),
    play({
      id: "pe-health-prek-speed-transfer", title: "Turtle walk to the car",
      skillId: fastSlow, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:parking-lot"],
      assetRefs: ["rabbit-turtle-cards"],
      prompt: "Adult, walking to the car: show the turtle card. The child slows in their own way of travel and stays with you.",
      choices: preKChoices(["Slow", "Fast"], 0),
    }, [
      "Adult: turtle card on the way to the car. Wait for the slow-down; say 'slow' only if needed.",
      "Adult: turtle. Wait.",
      "Adult: show the turtle card; a slow-down of any body part or a point counts.",
      "Show the big turtle card on the way to the car and wait. Record any slowing before helping.",
    ]),
    play({
      id: "pe-health-prek-speed-summative", title: "Rabbit and turtle around the room",
      skillId: fastSlow, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["rabbit-turtle-cards", "spot-markers"],
      prompt: "Adult: a trip around the room with four silent card changes (turtle, rabbit, turtle, rabbit). Record the observation level for the set and the mode of travel; three of four changes matching the card, from the card alone, is the skill demonstrated.",
      choices: preKChoices(["Fast", "Slow"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("changes speed on four visual cues", "Changes speed to match the card on at least three of four cue changes from the card alone, in their own way of travel", "Changes speed after the adult also says the word and models."),
          preKAccuracyCriterion("four-changes", "Each speed change matches the card shown.", "Fewer than two of four matched.", "Two of four matched.", "Three or four of four matched."),
        ],
      },
    }, [
      "Adult: a trip around the room, four silent card changes. Say the word and model only if needed and record prompted.",
      "Adult: turtle. Rabbit. Turtle. Rabbit. Watch.",
      "Adult: four silent card changes; any matching change of any body part counts each time.",
      "A trip around the room in the learner's own way with four big-card changes. Record any matching change each time before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const peHealthPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [travel, rollBall, fastSlow],
  "K12-5 B09: first PRE_K-labelled Vigor pack. Teaches moving through open space without bumping, rolling a big ball toward a partner and changing speed on a rabbit or turtle card through the Spot Markers and the Big Ball play routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; the learner's own mode of travel is the form and nothing is inferred from a screen tap. Anchored on the draft k12w5-prek-physical-education graph; early-childhood and adapted-PE specialist review pending.",
);
