/**
 * Executive function, PreK — Fall 2026 (K12-5 B09, Compass).
 *
 * First PRE_K-labelled Compass executive-function pack, on the draft
 * `k12w5-prek-executive-function` repair graph (early-childhood specialist
 * review pending). One play routine, Hide and Sort: a ball and a bin with a
 * pointing cue, two cups and a small toy to hide, and two picture-labelled
 * bins for blocks and cars.
 *
 *   1. aivo.executive-function.prek.follow-one-step — carry out one
 *      direction given with a gesture or picture ("ball in the bin");
 *   2. aivo.executive-function.prek.find-hidden-object — find the toy under
 *      one of two cups after watching it being hidden;
 *   3. aivo.executive-function.prek.sort-two-bins — sort toys into two
 *      labelled bins by type.
 *
 * Regulation targets here concern useful decisions in routines, never
 * stillness, eye contact or obedience; a direction is always a routine
 * action the learner benefits from, and the count to three before lifting
 * a cup is a game rhythm, not a timed criterion. Checks are observations on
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

const oneStep = "aivo.executive-function.prek.follow-one-step";
const hidden = "aivo.executive-function.prek.find-hidden-object";
const sortBins = "aivo.executive-function.prek.sort-two-bins";

const BALL_BIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 130"><rect width="240" height="130" fill="#fff"/><circle cx="50" cy="80" r="26" fill="#e05252" stroke="#8a2a2a" stroke-width="3"/><path d="M90 80 h50" stroke="#333" stroke-width="3"/><path d="M135 72 l10 8 l-10 8" stroke="#333" stroke-width="3" fill="none"/><path d="M160 50 h60 l-6 60 h-48z" fill="#b8c4ce" stroke="#4d5861" stroke-width="3"/><path d="M110 30 v-15 q0 -6 6 -6 q6 0 6 6 v10 l6 -2 q6 0 6 6 l-10 14 h-14z" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/></svg>`;
const TWO_CUPS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect width="240" height="120" fill="#fff"/><path d="M40 40 h60 l-6 55 h-48z" fill="#e05252" stroke="#8a2a2a" stroke-width="3"/><path d="M140 40 h60 l-6 55 h-48z" fill="#4a90d9" stroke="#1f4e85" stroke-width="3"/><circle cx="70" cy="30" r="10" fill="#f4d35e" stroke="#9a7b10" stroke-width="2"/><path d="M60 22 q10 -12 20 0" stroke="#333" stroke-width="2" fill="none"/></svg>`;
const TWO_BINS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 130"><rect width="320" height="130" fill="#fff"/><path d="M20 40 h120 l-10 80 h-100z" fill="#c5e1a5" stroke="#558b2f" stroke-width="3"/><rect x="55" y="60" width="50" height="30" fill="#66bb6a" stroke="#2e7d32" stroke-width="2"/><path d="M180 40 h120 l-10 80 h-100z" fill="#ffe0b2" stroke="#ef6c00" stroke-width="3"/><rect x="215" y="65" width="50" height="18" rx="4" fill="#f4d35e" stroke="#9a7b10" stroke-width="2"/><circle cx="225" cy="88" r="5" fill="#333"/><circle cx="255" cy="88" r="5" fill="#333"/></svg>`;
const MIXED_TOYS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 100"><rect width="330" height="100" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="15" y="40" width="40" height="40" fill="#66bb6a"/><rect x="70" y="50" width="50" height="18" rx="4" fill="#e05252"/><rect x="135" y="35" width="40" height="40" fill="#4a90d9"/><rect x="190" y="50" width="50" height="18" rx="4" fill="#f4d35e"/><rect x="255" y="40" width="40" height="40" fill="#ce93d8"/></g><circle cx="80" cy="72" r="5" fill="#333"/><circle cx="110" cy="72" r="5" fill="#333"/><circle cx="200" cy="72" r="5" fill="#333"/><circle cx="230" cy="72" r="5" fill="#333"/></svg>`;
const DIRECTION_CARD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 130"><rect width="160" height="130" fill="#fff"/><rect x="10" y="10" width="140" height="110" rx="8" fill="#fff" stroke="#333" stroke-width="2"/><circle cx="50" cy="55" r="18" fill="#e05252"/><path d="M75 55 h20" stroke="#333" stroke-width="3"/><path d="M90 48 l8 7 l-8 7" stroke="#333" stroke-width="3" fill="none"/><path d="M105 40 h35 l-4 40 h-27z" fill="#b8c4ce" stroke="#4d5861" stroke-width="2"/></svg>`;

const assets: Asset[] = [
  { id: "ball-and-bin", kind: "inline_svg", src: BALL_BIN_SVG, alt: "A red ball with an arrow pointing to a grey bin, and a hand pointing at the bin." },
  { id: "two-cups", kind: "inline_svg", src: TWO_CUPS_SVG, alt: "A red cup and a blue cup upside down, with a small yellow toy about to be hidden under the red one." },
  { id: "two-bins", kind: "inline_svg", src: TWO_BINS_SVG, alt: "Two bins with picture labels: a green bin showing a block, and an orange bin showing a car." },
  { id: "mixed-toys", kind: "inline_svg", src: MIXED_TOYS_SVG, alt: "A row of mixed toys: green block, red car, blue block, yellow car, purple block." },
  { id: "direction-card", kind: "inline_svg", src: DIRECTION_CARD_SVG, alt: "A picture card showing a red ball with an arrow into a grey bin." },
];

const play = preKPlayFactory({
  contextTag: "context:hide-and-sort",
  realObjects: "A large ball, a sturdy bin, two big opaque cups with a chunky toy too large to swallow, two picture-labelled bins and six large blocks and cars are on the mat before each prompt",
});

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
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult gives every direction aloud with a gesture or picture at the play mat while the screen mirrors the cups, bins and toys; the child answers by doing the action, lifting a cup, placing a toy, pointing or saying a word. Evidence is recorded on the observation ladder; every direction is a useful routine action, never a compliance test.",
      supports: ["adult-given directions with a gesture or picture and real objects beside the screen", "doing the action or directing a partner accepted in place of spoken answers"],
    },
    SUPPORTED: {
      description: "One direction, one hide or one toy at a time, with the adult modeling once with a second object before each new kind of task and then waiting; hides are shown slowly and a round can be replayed on request.",
      supports: ["model-then-wait with a second object on every new task type", "one direction or toy at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Doing the action, pointing to a cup or bin, or saying one word ('bin', 'there', 'car') is a complete answer; the adult names the choices before the child responds and never asks for a sentence.",
      supports: ["single-word, pointing or action answers", "adult names each choice first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by doing the action, lifting or pointing to a cup, placing a toy, eye gaze, reaching or pressing a picture on AAC; nothing requires speech, and the cups, bins and toys stay in fixed places.",
      supports: ["eye gaze, reaching and directing a partner recorded as answers", "AAC buttons for bin, cup, block, car and 'again'"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs the routine with large objects and big opaque cups; the screen only mirrors the mat. The learner's reach, gaze, lift, placement or direction of a partner's hand is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available. A learner who did not watch the hide is recorded not observed, never not yet.",
      supports: ["large ball, bin, big cups, chunky toy and labelled bins laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "executive-function-prek-orient", title: "Welcome to hide and sort",
      skillId: oneStep, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:hide-and-sort"],
      assetRefs: ["two-cups", "two-bins"],
      prompt: "A ball, a bin, two cups and a little toy, and two bins with pictures. Adult: this first lesson only watches what the child already does. Set out the ball and bin, the two cups and the toy, and the two labelled bins with mixed toys. Watch for three things: does the child put the ball in the bin when you say it with a point, find the toy under the cup it went under, and put blocks and cars in their own bins? Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: set out the ball and bin, the two cups and toy, and the labelled bins with mixed toys. Say 'hide and sort'. Today we only watch what the child already does.",
      "Adult: 'Ball, bin. Cups, toy. Two bins.' Set out and watch.",
      "Adult: place everything within reach and let the child look, reach or play. Nothing to answer yet.",
      "Set the large ball, bin, big cups, chunky toy and labelled bins on the mat and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · do one thing I am shown ──
    play({
      id: "executive-function-prek-onestep-instruction", title: "Ball in the bin",
      skillId: oneStep, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["ball-and-bin", "direction-card"],
      prompt: "Adult: hold the ball. Say 'ball in the bin' and point to the bin at the same time, holding the point. Put the ball in. 'Ball in the bin. Done!' Show the picture card of the ball going into the bin: 'The card says the same thing.' Take the ball out and say: 'When I hear one thing and see where, I do it. Then I am done.'",
    }, [
      "Adult: hold the ball. 'Ball in the bin' and point to the bin. Put it in. 'Done!' Show the card: 'same thing'.",
      "Adult: 'Ball in the bin.' Point. In. 'Done.'",
      "Adult: say the direction while pointing, do it slowly, show the matching card. No words needed from the child.",
      "Hold the large ball, point to the bin while saying the direction, put the ball in, show the big card. Offer the ball to the learner's hands on a second round. The learner watches, reaches or passes.",
    ]),
    play({
      id: "executive-function-prek-onestep-guided", title: "Where does the ball go?",
      skillId: oneStep, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["ball-and-bin"],
      prompt: "Adult: hand the child the ball. Say 'ball in the bin' and point to the bin. Ask: 'Where does it go?' The child puts it in the bin, points to the bin or taps it on the screen.",
      choices: preKChoices(["In the bin", "On the chair"], 0),
    }, [
      "Adult: give the ball. 'Ball in the bin' and point. 'Where does it go?'",
      "Adult: ball. 'In the bin.' Point.",
      "Adult: say the direction with a point and hold the bin steady; placing, reaching, a gaze or AAC 'bin' all count.",
      "Offer the large ball to the learner's hands, say the direction while pointing to the bin within reach, and wait. Record the placement, reach or gaze before guiding.",
    ]),
    play({
      id: "executive-function-prek-onestep-independent", title: "Car on the mat",
      skillId: oneStep, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["direction-card", "mixed-toys"],
      prompt: "Adult: a new direction. Hand the child a toy car and say 'car on the mat' while pointing to the mat, then wait. Record independent if the child does or directs the action from the word plus the point alone; prompted if you had to model with a second car; partner-assisted if the action was hand-under-hand.",
      choices: preKChoices(["On the mat", "In the bin"], 0),
    }, [
      "Adult: give a car. 'Car on the mat' and point. Wait. Model with a second car only if needed and record prompted.",
      "Adult: car. 'On the mat.' Point. Wait.",
      "Adult: say the direction with a point; placing the car, reaching or gazing toward the mat, or pointing car-then-mat for you, all count.",
      "Offer the chunky car, say the direction while pointing to the mat and wait. Record the placement, reach or direction before helping.",
    ]),
    play({
      id: "executive-function-prek-onestep-formative", title: "Four directions, one at a time",
      skillId: oneStep, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["direction-card"],
      prompt: "Adult: four single directions across play, each said once with a gesture or picture (ball in the bin, cup on the table, book on the shelf, car to Sam). If three of four are carried out from the word plus cue alone, the next step is finding a toy under a cup. If each needs a model with a second object, more one-direction play with the ball and bin comes next. Record the observation level.",
      choices: preKChoices(["Carried out three of four from the word plus the cue", "Carried out after a model with a second object", "Did not act on a direction today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("carries out one direction given with a gesture or picture", "Does or directs the action on three of four single directions from the word plus a gesture or picture cue, with no physical help", "Does the action after the adult models it with a second object."),
          preKAccuracyCriterion("direction-done", "The action done matches the direction given.", "No action, or an action unrelated to the direction.", "The matching action on one or two of four directions.", "The matching action on three or four of four directions."),
        ],
      },
    }, [
      "Adult: four single directions across play, each with a cue. Three of four done from the word plus cue?",
      "Adult: direction. Point. Four times. Watch.",
      "Adult: four directions with a cue each; doing, reaching toward, or directing a partner counts.",
      "Four single directions with a point or big card each. Record the action or direction each time before any help. Not observed is a valid record.",
    ]),
    play({
      id: "executive-function-prek-onestep-reteach", title: "Say it, show it, do it together",
      skillId: oneStep, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["ball-and-bin"],
      prompt: "Adult: if a direction does not land, give it three ways at once and then fade. Say 'ball in the bin', hold the picture card, and point to the bin. Do it together, your hand under the child's. Next time, drop the picture. Next time, drop your hand and keep the point. The direction gets shorter as the doing gets surer.",
    }, [
      "Adult: say it, show the card, point, do it together hand-under-hand. Next time drop the card. Then drop your hand, keep the point.",
      "Adult: say. Card. Point. Together. Then less.",
      "Adult: give the direction with word, card and point, then do it together. The child watches, moves or is guided.",
      "Say the direction with the big card and a point, then guide the learner's hands to place the ball. Record joining or watching; nothing is scored.",
    ]),
    play({
      id: "executive-function-prek-onestep-transfer", title: "Shoes by the door",
      skillId: oneStep, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-doorway"],
      assetRefs: ["direction-card"],
      prompt: "Adult, at home: hand over the shoes, say 'shoes by the door' and point to the door. The child puts them there or points the way.",
      choices: preKChoices(["By the door", "On the table"], 0),
    }, [
      "Adult: shoes. 'Shoes by the door' and point. Wait; model only if needed.",
      "Adult: 'Shoes. By the door.' Point. Wait.",
      "Adult: direction with a point; placing, reaching or pointing toward the door counts.",
      "Offer the shoes, say the direction while pointing to the door, and wait. Record the placement or direction before helping.",
    ]),
    play({
      id: "executive-function-prek-onestep-summative", title: "Four new directions",
      skillId: oneStep, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["ball-and-bin", "mixed-toys"],
      prompt: "Adult: four new single directions in play, each said once with a gesture or picture (block in the basket, cup to the sink, hat on the hook, ball to Ana). Record the observation level for the set; three of four carried out from the word plus cue alone is the skill demonstrated.",
      choices: preKChoices(["In the basket", "On the chair"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("carries out four new single directions", "Does or directs the action on at least three of four new directions from the word plus a gesture or picture cue", "Does the action after the adult models it with a second object."),
          preKAccuracyCriterion("four-directions", "Each action done matches its direction.", "Fewer than two of four matched.", "Two of four matched.", "Three or four of four matched."),
        ],
      },
    }, [
      "Adult: four new directions, each with a cue. Wait after each; model with a second object only if needed and record prompted.",
      "Adult: direction. Point. Four times.",
      "Adult: four directions; doing, reaching or directing a partner counts each time.",
      "Four new single directions with a point or big card each. Record the action or direction each time before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · find the hidden toy ──
    play({
      id: "executive-function-prek-hidden-instruction", title: "Under which cup?",
      skillId: hidden, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["two-cups"],
      prompt: "Adult: two cups upside down. Hold up the little toy: 'Watch the toy.' Slide it under the red cup slowly. 'Under the red cup.' Count: 'one... two... three.' Lift the red cup: 'There it is!' Say: 'I watch where it goes, I keep it in my head, and I find it.' Hide it under the blue cup and do it again.",
    }, [
      "Adult: 'Watch the toy.' Under the red cup. 'One, two, three.' Lift: 'there it is!'. 'I watch, I keep it in my head, I find it.' Again under blue.",
      "Adult: watch. Under red. One, two, three. Lift. Found!",
      "Adult: hide the toy slowly, count on your fingers, lift the cup with a big gesture. No words needed from the child.",
      "Hide the chunky toy under one big cup slowly in the learner's view, count on your fingers, lift the cup. Offer the toy to the learner's hands. The learner watches, reaches or passes.",
    ]),
    play({
      id: "executive-function-prek-hidden-guided", title: "Which cup has the toy?",
      skillId: hidden, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["two-cups"],
      prompt: "Adult: hide the toy under the red cup while the child watches, count to three, then ask: 'Which cup?' Tap the table between the cups as you ask. The child lifts, points to or looks at the red cup, or taps it on the screen.",
      choices: preKChoices(["Red cup", "Blue cup"], 0),
    }, [
      "Adult: hide under red, count to three. 'Which cup?' Tap the table between them.",
      "Adult: hide. Count. 'Which?' Tap.",
      "Adult: hide the toy and count, then hold the cups in fixed places; a lift, reach, gaze or AAC 'red' all count.",
      "Hide the chunky toy under one big cup in the learner's view, count, and wait with the cups in reach. Record the lift, reach or gaze before guiding.",
    ]),
    play({
      id: "executive-function-prek-hidden-independent", title: "Find the toy",
      skillId: hidden, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["two-cups"],
      prompt: "Adult: hide the toy under the blue cup while the child watches, count slowly to three, then say only: 'Find it.' Record independent if the child lifts, points to or looks at the blue cup with no cue; prompted if you had to tap the table near the cups to bring attention back. Record not observed if the child did not watch the hide.",
      choices: preKChoices(["Blue cup", "Red cup"], 0),
    }, [
      "Adult: hide under blue, count to three. 'Find it.' Wait. Tap the table only if needed and record prompted.",
      "Adult: hide. Count. 'Find it.' Wait.",
      "Adult: hide, count, wait; a lift, reach, gaze or button press toward the blue cup counts.",
      "Hide the chunky toy under the blue cup in the learner's view, count, and wait. Record the lift, reach or gaze first; not observed if the hide was not watched.",
    ]),
    play({
      id: "executive-function-prek-hidden-independent-rounds", title: "Two hides, two cups",
      skillId: hidden, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["two-cups"],
      prompt: "Adult: two rounds. Round one, hide under red; round two, hide under blue, each with a count to three and 'find it'. The child finds each; on the screen the child matches each round's toy to its cup. Record independent when both rounds are found with no cue.",
      choices: [
        { id: "round-red", label: "First hide", value: "Red cup", correct: true },
        { id: "round-blue", label: "Second hide", value: "Blue cup", correct: true },
      ],
    }, [
      "Adult: hide under red, count, 'find it'. Then under blue, the same. Tap the table only if needed and record prompted.",
      "Adult: hide red. 'Find.' Hide blue. 'Find.'",
      "Adult: two hides with the cups in fixed places; lifts, reaches, gazes or matching on the screen count.",
      "Two hides with the big cups in reach. Record the lift, reach or gaze each time before guiding.",
    ]),
    play({
      id: "executive-function-prek-hidden-formative", title: "Found it on three of four?",
      skillId: hidden, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["two-cups"],
      prompt: "Adult: four hides, switching cups unpredictably, each with a count and 'find it'. If the right cup is lifted or indicated on three of four with no cue, the next step is sorting into two bins. If attention needs a tap on the table each time, more one-cup peek-a-boo play comes next. Record the observation level; a hide the child did not watch is not observed.",
      choices: preKChoices(["Lifted or looked at the right cup on three of four", "Found it after the table was tapped", "Did not watch the hide today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds a toy hidden under one of two cups", "Lifts, points to or looks at the correct cup on three of four hides after watching the hide and a count to three, with no cue", "Finds the correct cup after the adult taps the table to redirect attention."),
          preKAccuracyCriterion("right-cup", "The cup indicated is the one the toy went under.", "No cup indicated, or the wrong cup every time.", "The right cup on one or two of four hides.", "The right cup on three or four of four hides."),
        ],
      },
    }, [
      "Adult: four hides, switching cups. Right cup on three of four with no cue?",
      "Adult: hide. Count. 'Find.' Four times.",
      "Adult: four hides with the cups in fixed places; lifts, reaches, gazes or button presses count.",
      "Four hides with the big cups in reach. Record the lift, reach or gaze each time before any help; not observed for any hide not watched.",
    ]),
    play({
      id: "executive-function-prek-hidden-reteach", title: "Peek-a-boo with one cup",
      skillId: hidden, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["two-cups"],
      prompt: "Adult: if two cups are too many, play with one. Put the toy under the red cup: 'Where did it go?' Lift it together: 'Peek-a-boo!' Many times, fast and giggly. Then bring the blue cup near but keep hiding under red. Only when the red cup is a sure thing, start switching. One cup first makes the hiding idea itself the game.",
    }, [
      "Adult: one cup. Toy under it. 'Where did it go?' Lift together: 'peek-a-boo!'. Many times. Then add the blue cup nearby.",
      "Adult: under red. 'Where?' Lift. 'Boo!' Again.",
      "Adult: hide under one cup and lift it together with a big peek-a-boo, many times. The child watches, reaches or lifts.",
      "Hide the chunky toy under one big cup and lift it together hand-under-hand with a big peek-a-boo. Record watching, reaching or lifting; nothing is scored.",
    ]),
    play({
      id: "executive-function-prek-hidden-transfer", title: "Duck under the bowl",
      skillId: hidden, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:bath-time"],
      assetRefs: ["two-cups"],
      prompt: "Adult, at bath time: two upside-down bowls floating or on the tub edge. Hide the rubber duck under the big bowl while the child watches, count to three, say 'find it'. The child lifts or points to the big bowl.",
      choices: preKChoices(["Big bowl", "Small bowl"], 0),
    }, [
      "Adult: duck under the big bowl, count to three. 'Find it.' Wait; tap the tub edge only if needed.",
      "Adult: hide. Count. 'Find.' Wait.",
      "Adult: hide and count; a lift, reach or gaze toward the big bowl counts.",
      "Hide the duck under a big bowl in the learner's view, count, and wait. Record the lift, reach or gaze before helping.",
    ]),
    play({
      id: "executive-function-prek-hidden-summative", title: "Four hides with a friend",
      skillId: hidden, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["two-cups"],
      prompt: "Adult: a peer or the adult hides the toy four times under either cup, each with a count to three and 'find it'. Record the observation level for the set; the right cup indicated on three of four watched hides with no cue is the skill demonstrated.",
      choices: preKChoices(["Red cup", "Blue cup"], 1),
      rubric: {
        criteria: [
          preKObservationCriterion("finds the hidden toy across four hides", "Lifts, points to or looks at the correct cup on at least three of four watched hides with no cue", "Finds the correct cup after the adult taps the table to redirect attention."),
          preKAccuracyCriterion("four-hides", "The cup indicated matches the hide each time.", "Fewer than two of four matched.", "Two of four matched.", "Three or four of four matched."),
        ],
      },
    }, [
      "Adult: four hides by a friend, either cup. Count, 'find it', wait; tap the table only if needed and record prompted.",
      "Adult: hide. Count. 'Find.' Four times.",
      "Adult: four hides with the cups in fixed places; lifts, reaches, gazes or button presses count.",
      "Four hides with the big cups in reach. Record the lift, reach or gaze each time before any help; not observed for any hide not watched. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · sort into two bins ──
    play({
      id: "executive-function-prek-sort-instruction", title: "Blocks here, cars there",
      skillId: sortBins, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["two-bins", "mixed-toys"],
      prompt: "Adult: show the two bins. Tap the block picture: 'Blocks go here.' Tap the car picture: 'Cars go there.' Pick up a block, hold it beside the block picture: 'Same! Block bin.' Drop it in. Pick up a car: 'Car... car bin.' Drop it in. Say: 'Every toy has a bin with its picture. We look, we match, we put it in.'",
    }, [
      "Adult: tap the block picture, 'blocks here'. Tap the car picture, 'cars there'. Block beside its picture: 'same!'. In. Car: in. 'Look, match, put it in.'",
      "Adult: 'Blocks here. Cars there.' Block, in. Car, in.",
      "Adult: hold each toy beside its bin picture, then drop it in, pointing to the picture first. No words needed from the child.",
      "Set the two labelled bins on the mat, hold a large block beside its picture and drop it in, then a car. Offer a block to the learner's hands on the second round. The learner watches, reaches or passes.",
    ]),
    play({
      id: "executive-function-prek-sort-guided", title: "Which bin for the car?",
      skillId: sortBins, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["two-bins"],
      prompt: "Adult: hand the child a car and hold it beside each bin picture in turn. Ask: 'Which bin?' The child drops it in the car bin, points to it or taps it on the screen.",
      choices: preKChoices(["Car bin", "Block bin"], 0),
    }, [
      "Adult: give a car, hold it beside each picture. 'Which bin?'",
      "Adult: car. Beside each. 'Which?'",
      "Adult: car in the child's hand or on the mat, bins steady; placing, reaching, a gaze or AAC 'car' all count.",
      "Offer the chunky car to the learner's hand with the two bins in reach and wait. Record the placement, reach or gaze before guiding.",
    ]),
    play({
      id: "executive-function-prek-sort-independent", title: "Sort all six toys",
      skillId: sortBins, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["two-bins", "mixed-toys"],
      prompt: "Adult: six mixed toys (three blocks, three cars) on the mat and the two bins. Say only: 'Put the toys in their bins.' Wait. Record independent if all six go into the right bin with no cue; prompted if you had to hold one toy beside each label; partner-assisted if placements were hand-guided.",
      choices: [
        { id: "block-green", label: "Green block", value: "block-bin", correct: true },
        { id: "block-blue", label: "Blue block", value: "block-bin", correct: true },
        { id: "block-purple", label: "Purple block", value: "block-bin", correct: true },
        { id: "car-red", label: "Red car", value: "car-bin", correct: true },
        { id: "car-yellow", label: "Yellow car", value: "car-bin", correct: true },
        { id: "car-white", label: "White car", value: "car-bin", correct: true },
      ],
    }, [
      "Adult: six toys, two bins. 'Put the toys in their bins.' Wait. Hold one toy beside each label only if needed and record prompted.",
      "Adult: toys. 'In their bins.' Wait.",
      "Adult: toys within reach, bins in fixed places; the child places, or points toy-then-bin for you to move.",
      "Set six large blocks and cars beside the two labelled bins and wait. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "executive-function-prek-sort-formative", title: "Every toy in the right bin?",
      skillId: sortBins, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["two-bins"],
      prompt: "Adult: after the child sorts, look in the bins together. If all six are in the right bin with no cue, the next step is putting things back in their picture spot at cleanup. If toys were mixed or left out, more two-toy sorting play with very different toys comes next. Record the observation level.",
      choices: preKChoices(["All six in the right bin with no cue", "Sorted after one toy was held beside each bin", "Toys left on the mat"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("sorts six toys into two labelled bins", "Places or directs every one of six toys into the bin with its picture after 'put the toys in their bins' alone", "Sorts after the adult holds one toy beside each label."),
          preKAccuracyCriterion("by-type", "Every toy is in the bin that matches its picture.", "Toys left on the mat, or bins mixed throughout.", "Four or five of six in the right bin.", "All six in the right bin."),
        ],
      },
    }, [
      "Adult: look in the bins together. All six in the right bin?",
      "Adult: bins. All in? Right ones?",
      "Adult: point into each bin slowly and wait for a nod, a gaze at a stray toy, or a tap on the yes or no cards.",
      "Touch each bin and each remaining toy in turn and wait. Record the learner's reach or gaze toward any stray toy; nothing is required.",
    ]),
    play({
      id: "executive-function-prek-sort-reteach", title: "Same or different?",
      skillId: sortBins, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["two-bins", "mixed-toys"],
      prompt: "Adult: if the bins get mixed, put a real block on top of the block bin and a real car on top of the car bin. Hold the next toy up against each one: 'Same? No. Same? Yes!' In it goes. A real toy to match against is easier than a picture. Take the samples off once the sorting is sure.",
    }, [
      "Adult: a real block on the block bin, a real car on the car bin. Hold each toy against them: 'same? no. same? yes!'. In. Remove the samples later.",
      "Adult: block on bin. Car on bin. 'Same?' In.",
      "Adult: set a sample toy on each bin, hold each toy against them in turn, then drop it in. The child watches, touches or places.",
      "Set a large sample toy on each bin and hold each toy against them in turn, guiding a touch hand-under-hand if the learner reaches. Record watching or joining; nothing is scored.",
    ]),
    play({
      id: "executive-function-prek-sort-transfer", title: "Socks and shirts",
      skillId: sortBins, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:laundry-basket"],
      assetRefs: ["two-bins"],
      prompt: "Adult, with the laundry: two baskets, one with a sock picture and one with a shirt picture. Say only: 'Put the clothes in their baskets.' The child sorts socks and shirts, or matches them on the screen.",
      choices: [
        { id: "sock-basket", label: "Socks", value: "Sock basket", correct: true },
        { id: "shirt-basket", label: "Shirts", value: "Shirt basket", correct: true },
      ],
    }, [
      "Adult: two baskets with pictures. 'Put the clothes in their baskets.' Wait; hold one item beside each picture only if needed.",
      "Adult: baskets. 'Clothes in.' Wait.",
      "Adult: clothes within reach, baskets fixed; placing or pointing item-then-basket counts.",
      "Set a few socks and shirts beside two labelled baskets and wait. Record placement or direction before helping.",
    ]),
    play({
      id: "executive-function-prek-sort-summative", title: "New toys, same bins",
      skillId: sortBins, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["two-bins", "mixed-toys"],
      prompt: "Adult: six new mixed toys (three animals, three balls) and two bins relabelled with an animal picture and a ball picture. Say only: 'Put the toys in their bins.' Wait and record the observation level; all six in the right bin with no cue is the skill demonstrated.",
      choices: [
        { id: "animal-1", label: "Toy dog", value: "animal-bin", correct: true },
        { id: "animal-2", label: "Toy cow", value: "animal-bin", correct: true },
        { id: "animal-3", label: "Toy duck", value: "animal-bin", correct: true },
        { id: "ball-1", label: "Red ball", value: "ball-bin", correct: true },
        { id: "ball-2", label: "Blue ball", value: "ball-bin", correct: true },
        { id: "ball-3", label: "Yellow ball", value: "ball-bin", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("sorts six new toys into two labelled bins", "Places or directs every one of six new toys into the bin with its picture with no cue", "Sorts after the adult holds one toy beside each label."),
          preKAccuracyCriterion("new-toys", "Every new toy is in the bin that matches its picture.", "Fewer than four of six in the right bin.", "Four or five of six in the right bin.", "All six in the right bin."),
        ],
      },
    }, [
      "Adult: six new toys, relabelled bins. 'Put the toys in their bins.' Wait; hold one beside each label only if needed and record prompted.",
      "Adult: new toys. 'In their bins.' Wait.",
      "Adult: toys within reach, bins fixed; placing or pointing toy-then-bin counts.",
      "Six large new toys beside the relabelled bins. Set out, wait, record the level before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const executiveFunctionPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [oneStep, hidden, sortBins],
  "K12-5 B09: first PRE_K-labelled Compass executive-function pack. Teaches carrying out one direction given with a gesture or picture, finding a toy hidden under one of two cups, and sorting toys into two labelled bins through the Hide and Sort play routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; directions are useful routine actions, never compliance tests, and a hide not watched is not observed. Anchored on the draft k12w5-prek-executive-function graph; early-childhood specialist review pending.",
);
