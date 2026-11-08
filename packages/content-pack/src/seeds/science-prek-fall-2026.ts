/**
 * Science, PreK — Fall 2026 (K12-5 B09, Spark).
 *
 * First PRE_K-labelled Spark pack, on the draft `k12w5-prek-science` repair
 * graph (early-childhood specialist review pending). One play routine, the
 * Feely Tray and Roll Table: a tray of safe materials (sandpaper square,
 * silk scrap, pine cone, smooth stone), two sorting trays, a big ball, a
 * toy car and a soft block, and three outcome cards.
 *
 *   1. aivo.science.prek.explore-with-senses — handle a material with two
 *      senses, then put it in the rough or smooth tray;
 *   2. aivo.science.prek.push-pull-and-watch — push, pull, roll or drop a
 *      safe object and show what it did with an outcome card;
 *   3. aivo.science.prek.sort-by-feel — sort six everyday objects into the
 *      hard bin and the soft bin.
 *
 * Every prompt is read aloud by an adult beside real objects; the screen
 * mirrors the table. Checks are observations on the PreK ladder (see
 * prek-shared.ts); the learner's own observation is recorded and the adult
 * never records a result the learner did not indicate. Declining to touch
 * a material is "not observed", never failure. Nothing is timed.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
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

const senses = "aivo.science.prek.explore-with-senses";
const pushPull = "aivo.science.prek.push-pull-and-watch";
const sortFeel = "aivo.science.prek.sort-by-feel";

const TRAYS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><rect width="320" height="120" fill="#fff"/><rect x="10" y="20" width="140" height="80" rx="10" fill="#f6e7c1" stroke="#8a6d3b" stroke-width="3"/><rect x="170" y="20" width="140" height="80" rx="10" fill="#dcecf9" stroke="#3b6d8a" stroke-width="3"/><g fill="#8a6d3b"><circle cx="40" cy="50" r="3"/><circle cx="60" cy="70" r="3"/><circle cx="90" cy="45" r="3"/><circle cx="110" cy="75" r="3"/><circle cx="75" cy="58" r="3"/><circle cx="125" cy="55" r="3"/></g><path d="M190 60 q30 -20 60 0 t60 0" stroke="#3b6d8a" stroke-width="3" fill="none"/></svg>`;
const MATERIALS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 110"><rect width="320" height="110" fill="#fff"/><rect x="15" y="25" width="60" height="60" fill="#c9a66b" stroke="#6b4e1e" stroke-width="2"/><g fill="#6b4e1e"><circle cx="30" cy="40" r="2"/><circle cx="50" cy="55" r="2"/><circle cx="65" cy="40" r="2"/><circle cx="35" cy="70" r="2"/><circle cx="60" cy="75" r="2"/></g><path d="M95 30 q30 -15 60 0 q-10 30 0 55 q-30 15 -60 0 q10 -25 0 -55z" fill="#d8b4e2" stroke="#7a4e8a" stroke-width="2"/><path d="M200 85 l25 -60 l25 60z" fill="#8b5a2b" stroke="#4a2e10" stroke-width="2"/><g fill="#5c3a16"><circle cx="225" cy="55" r="4"/><circle cx="215" cy="70" r="4"/><circle cx="235" cy="70" r="4"/></g><ellipse cx="285" cy="62" rx="25" ry="18" fill="#9aa5ad" stroke="#4d5861" stroke-width="2"/></svg>`;
const ROLL_TOYS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 110"><rect width="320" height="110" fill="#fff"/><circle cx="60" cy="60" r="34" fill="#e05252" stroke="#8a2a2a" stroke-width="3"/><path d="M30 50 q30 20 60 0" stroke="#8a2a2a" stroke-width="3" fill="none"/><rect x="120" y="48" width="80" height="30" rx="6" fill="#4a90d9" stroke="#1f4e85" stroke-width="3"/><rect x="138" y="30" width="44" height="20" rx="4" fill="#9cc4ee" stroke="#1f4e85" stroke-width="3"/><circle cx="140" cy="82" r="10" fill="#333"/><circle cx="180" cy="82" r="10" fill="#333"/><rect x="235" y="30" width="60" height="60" rx="12" fill="#f4d35e" stroke="#9a7b10" stroke-width="3"/></svg>`;
const OUTCOME_CARDS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 120"><rect width="330" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="115" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="220" y="10" width="100" height="100" rx="8" fill="#fff"/></g><circle cx="40" cy="60" r="14" fill="#e05252"/><path d="M60 60 h30" stroke="#333" stroke-width="3"/><path d="M85 52 l10 8 l-10 8" stroke="#333" stroke-width="3" fill="none"/><circle cx="150" cy="60" r="14" fill="#4a90d9"/><rect x="185" y="30" width="8" height="60" fill="#333"/><rect x="255" y="30" width="30" height="30" rx="6" fill="#f4d35e"/><path d="M270 65 v25" stroke="#333" stroke-width="3"/><path d="M262 82 l8 10 l8 -10" stroke="#333" stroke-width="3" fill="none"/></svg>`;
const BINS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><rect width="320" height="120" fill="#fff"/><path d="M20 30 h120 l-10 80 h-100z" fill="#b8c4ce" stroke="#4d5861" stroke-width="3"/><rect x="55" y="48" width="50" height="30" rx="4" fill="#5c6f7f" stroke="#2d3a44" stroke-width="2"/><path d="M180 30 h120 l-10 80 h-100z" fill="#f7d9e3" stroke="#8a3b5a" stroke-width="3"/><ellipse cx="240" cy="65" rx="32" ry="18" fill="#f2a7c0" stroke="#8a3b5a" stroke-width="2"/></svg>`;

const assets: Asset[] = [
  { id: "rough-smooth-trays", kind: "inline_svg", src: TRAYS_SVG, alt: "Two sorting trays side by side: a tan tray dotted with grit for rough things, and a pale blue tray with a smooth wave for smooth things." },
  { id: "feely-materials", kind: "inline_svg", src: MATERIALS_SVG, alt: "Four safe materials in a row: a sandpaper square, a purple silk scrap, a brown pine cone and a grey smooth stone." },
  { id: "roll-toys", kind: "inline_svg", src: ROLL_TOYS_SVG, alt: "Three toys in a row: a big red ball, a blue toy car and a yellow soft block." },
  { id: "outcome-cards", kind: "inline_svg", src: OUTCOME_CARDS_SVG, alt: "Three outcome cards: a ball with an arrow for rolled, a ball against a wall for stopped, and a block with a down arrow for fell." },
  { id: "hard-soft-bins", kind: "inline_svg", src: BINS_SVG, alt: "Two bins: a grey bin with a picture of a hard block, and a pink bin with a picture of a soft cushion." },
];

const play = preKPlayFactory({
  contextTag: "context:feely-tray",
  realObjects: "Real sandpaper, silk, a pine cone, a smooth stone, a big ball, a toy car and a soft block too large to swallow are laid out on the mat before each prompt",
});

const draft: Omit<ContentPack, "review"> = {
  id: "science-prek-fall-2026",
  title: "Science · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "science",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-science"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult reads every prompt aloud at the feely tray while the screen mirrors the real materials, toys and cards; the child answers by touching, placing, pointing or saying a word. Evidence is recorded on the observation ladder and the child's own observation is what gets recorded.",
      supports: ["adult-read prompts with real materials beside the screen", "outcome cards accepted in place of spoken descriptions"],
    },
    SUPPORTED: {
      description: "One material or toy at a time, with the adult modeling the action once before each new kind of task and then waiting; choices never exceed three and any action can be repeated on request.",
      supports: ["model-then-wait on every new task type", "one material at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Pointing to a tray, bin or card or saying one word ('rough', 'soft', 'fell') is a complete answer; the adult names the choices before the child responds and never asks for a sentence.",
      supports: ["single-word or pointing answers", "adult names each choice first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by placing an object, pointing, eye gaze, reaching or pressing a picture on AAC; nothing requires speech and the trays, bins and cards stay in fixed places.",
      supports: ["eye gaze and reaching recorded as pointing", "AAC buttons for rough, smooth, hard, soft, rolled, stopped, fell"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs the tray with large, mouth-safe materials and the screen only mirrors the table. The learner's reach, touch, push or placement is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and declining to touch is recorded as not observed.",
      supports: ["large mouth-safe materials and toys laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "science-prek-orient", title: "Welcome to the feely tray",
      skillId: senses, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:feely-tray"],
      assetRefs: ["feely-materials", "roll-toys"],
      prompt: "Today we touch, roll and sort. Adult: this first lesson only watches what the child already does in play. Set out the sandpaper, silk, pine cone and stone, then the ball, car and block. Watch for three things: does the child explore a material with more than one sense, make a toy move and look at what happened, and put things into bins by how they feel? Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: set out the four materials and the three toys. Say 'touch, roll, sort'. Today we only watch what the child already does.",
      "Adult: 'Feely tray. Touch. Roll. Sort.' Set things out and watch.",
      "Adult: place the materials and toys within reach and let the child look, reach or touch. Nothing to answer yet.",
      "Set the large materials and toys on the mat and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · explore with my senses ──
    play({
      id: "science-prek-senses-instruction", title: "Look, touch, listen, then choose a tray",
      skillId: senses, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["feely-materials", "rough-smooth-trays"],
      prompt: "Adult: pick up the sandpaper. Look at it closely: 'I see little bumps.' Rub it: 'It feels rough. Scratchy.' Hold it by your ear and rub it: 'I hear it scratch.' Put it in the rough tray. Now the silk: 'I see it shine. It feels smooth. Quiet.' Put it in the smooth tray. Tell the child: 'Your eyes, hands and ears can all find out about things. Then we choose a tray.'",
    }, [
      "Adult: show the sandpaper, rub it, say 'rough', put it in the rough tray. Then the silk: 'smooth', smooth tray. 'Eyes, hands, ears find out.'",
      "Adult: rub. 'Rough.' Rough tray. Rub. 'Smooth.' Smooth tray.",
      "Adult: rub each material slowly against your hand and then place it in its tray, pointing to the tray picture. No words needed from the child.",
      "Lay the two trays on the mat. Rub the sandpaper on your own palm, then on the back of the learner's hand if they allow it, and place it in the rough tray. Repeat with the silk. The learner watches, reaches or passes.",
    ]),
    play({
      id: "science-prek-senses-guided", title: "Which tray for the pine cone?",
      skillId: senses, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["rough-smooth-trays"],
      prompt: "Adult: hand the child the pine cone. 'Look at it. Touch it. Which tray does it go in?' Let the child feel it, then tap the tray on the screen or place it in the real tray.",
      choices: preKChoices(["Rough tray", "Smooth tray"], 0),
    }, [
      "Adult: give the pine cone. 'Feel it. Which tray?' Point to the two trays.",
      "Adult: pine cone. 'Feel. Which tray?'",
      "Adult: put the pine cone in the child's hand or on the mat, then hold the two trays steady. Reach, gaze or AAC 'rough' all count.",
      "Offer the pine cone to the learner's hand. Slide the two trays within reach and record the reach, gaze or hand-over before naming a tray.",
    ]),
    play({
      id: "science-prek-senses-independent", title: "Where does the stone go?",
      skillId: senses, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["rough-smooth-trays"],
      prompt: "Adult: put the smooth stone in front of the child and say only: 'Find out about it, then choose a tray.' Record independent if the child explores it with two senses and places it in the smooth tray with no cue; prompted if you had to rub it on their hand and name the feel.",
      choices: preKChoices(["Smooth tray", "Rough tray"], 0),
    }, [
      "Adult: stone in front of the child. 'Find out, then choose a tray.' Wait. Rub it on their hand only if needed and record prompted.",
      "Adult: stone. 'Feel. Tray?' Wait.",
      "Adult: stone within reach, two trays in fixed places. Wait for a placement, reach, gaze or button press.",
      "Place the large smooth stone in reach and wait. Record the exploring touch and the placement level before any help.",
    ]),
    play({
      id: "science-prek-senses-formative", title: "Two senses, then a tray",
      skillId: senses, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["feely-materials", "rough-smooth-trays"],
      prompt: "Adult: offer the silk scrap and say 'find out about it'. Watch what the child does before choosing a tray. If the child looks and touches (or touches and listens) and places it in the smooth tray, the next step is pushing and rolling. If the child only glances or will not touch, more feely play with favorite textures comes next. Record the observation level.",
      choices: preKChoices(["Looked and touched, then smooth tray", "Glanced only, then rough tray", "Did not touch it today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("explores a material with two senses and chooses a tray", "Handles or examines the material with at least two senses and places it in the matching tray after 'find out about it' alone", "Places it in the matching tray after the adult rubs the material on the learner's hand and names the feel."),
          preKAccuracyCriterion("two-senses", "The material was explored with at least two senses before the tray was chosen.", "The material was not explored, or only glanced at.", "One sense was used (touch only or look only).", "Two or more senses were used before the tray choice."),
        ],
      },
    }, [
      "Adult: offer the silk. 'Find out about it.' Watch for look-and-touch, then the tray choice.",
      "Adult: silk. 'Find out.' Watch. Tray?",
      "Adult: silk within reach, trays steady. Watch for touch and look, then a reach, gaze or button press toward a tray.",
      "Offer the silk to the learner's hand and wait. Record touching and looking, then the placement level, before any help. Not observed is a valid record.",
    ]),
    play({
      id: "science-prek-senses-reteach", title: "Feely bag peek",
      skillId: senses, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["feely-materials"],
      prompt: "Adult: if touching is hard, make it a game with a bag. Put the stone in a cloth bag. Reach in: 'Ooh, smooth and cool!' Peek: 'A stone!' Hold it to the child's cheek if they like. Then the sandpaper: 'Scratchy!' Peek. Reaching into a bag makes one sense come first, then the eyes check. Then try the tray again with the stone.",
    }, [
      "Adult: stone in a cloth bag. Reach in, 'smooth!', peek, 'a stone!'. Then sandpaper, 'scratchy!'. Then try the tray again.",
      "Adult: bag. Reach. 'Smooth.' Peek. 'Scratchy.' Peek. Then the tray.",
      "Adult: reach into the bag, show your surprised face, then peek and point to the matching tray. The child watches, reaches or feels.",
      "Use a large cloth bag with the stone inside. Reach in and show the stone, then offer the bag to the learner's hand. Record reaching and watching; nothing is scored.",
    ]),
    play({
      id: "science-prek-senses-transfer", title: "Rough or smooth on our walk?",
      skillId: senses, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:outdoor-walk"],
      assetRefs: ["rough-smooth-trays"],
      prompt: "Adult, on a walk or in the garden: find tree bark and a smooth leaf. 'Find out about the bark.' The child looks and touches, then shows rough or smooth by pointing to a tray card, saying the word or pressing a button.",
      choices: preKChoices(["Rough", "Smooth"], 0),
    }, [
      "Adult: tree bark. 'Find out about it.' Wait. 'Rough or smooth? Show me.'",
      "Adult: bark. 'Feel. Rough or smooth?'",
      "Adult: guide the child's hand near the bark and wait for a touch; then hold the two tray cards steady for a reach, gaze or button press.",
      "Bring a large piece of bark and a big smooth leaf to the learner. Offer each to the hand and record touching, then the reach or gaze toward a tray card.",
    ]),
    play({
      id: "science-prek-senses-summative", title: "Four materials, four trays",
      skillId: senses, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["feely-materials", "rough-smooth-trays"],
      prompt: "Adult: offer the four materials one at a time (sandpaper, silk, pine cone, stone) with only 'find out about it, then choose a tray'. Wait each time. Record the observation level for the set; three of four explored with two senses and placed in the matching tray independently is the skill demonstrated.",
      choices: preKChoices(["Rough tray", "Smooth tray"], 1),
      rubric: {
        criteria: [
          preKObservationCriterion("explores and sorts four materials by feel", "Explores at least three of four materials with two senses and places each in the matching tray after 'find out about it' alone", "Places materials after the adult rubs each on the learner's hand and names the feel."),
          preKAccuracyCriterion("tray-matches", "The tray chosen matches how the material feels.", "Fewer than two of four in the matching tray.", "Two of four in the matching tray.", "Three or four of four in the matching tray."),
        ],
      },
    }, [
      "Adult: four materials, one at a time. 'Find out, then choose a tray.' Wait and record each; cue only if needed.",
      "Adult: material. 'Feel. Tray?' Wait. Four times.",
      "Adult: each material within reach in turn, trays in fixed places; wait for a placement, reach, gaze or button press each time.",
      "Offer the four large materials one at a time and wait. Record exploring and placement level for each before any help. Stop whenever the learner signals done.",
    ]),

    // ── Skill 2 · push, pull and watch ──
    play({
      id: "science-prek-push-instruction", title: "Push the ball, watch what happens",
      skillId: pushPull, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["roll-toys", "outcome-cards"],
      prompt: "Adult: put the ball on the floor. 'Watch.' Push it gently: 'It rolled!' Hold up the rolled card. Push the car into the wall: 'It stopped!' Hold up the stopped card. Lift the soft block and let go: 'It fell!' Hold up the fell card. Say: 'When we push, pull or drop something, we watch. Then we show what happened with a card.'",
    }, [
      "Adult: push the ball, 'rolled!', show the card. Car into the wall, 'stopped!', card. Drop the block, 'fell!', card. 'We watch, then we show.'",
      "Adult: push. 'Rolled.' Card. Push. 'Stopped.' Card. Drop. 'Fell.' Card.",
      "Adult: do each action slowly and hold up the matching outcome card right after, pointing from the toy to the card.",
      "Roll the big ball across the mat, stop the car at a block wall, drop the soft block, holding up the matching card each time. Offer the ball to the learner's hands. Record watching or joining; nothing is scored.",
    ]),
    play({
      id: "science-prek-push-guided", title: "What did the ball do?",
      skillId: pushPull, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["outcome-cards"],
      prompt: "Adult: push the ball together, hand over hand if the child likes. 'Watch it go.' When it stops, ask: 'What did the ball do?' The child taps the card, points to it or presses the button.",
      choices: preKChoices(["Rolled", "Stopped", "Fell"], 0),
    }, [
      "Adult: push the ball together. 'What did it do?' Point to the three cards.",
      "Adult: push together. 'Ball did what?' Cards.",
      "Adult: push the ball together, then hold the three cards in fixed places and wait for a reach, gaze or button press.",
      "Guide the learner's hands on the ball for one push, then slide the three large cards within reach and record the reach or gaze before naming a card.",
    ]),
    play({
      id: "science-prek-push-independent", title: "Drop the block and show me",
      skillId: pushPull, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["roll-toys", "outcome-cards"],
      prompt: "Adult: hand the child the soft block and say only: 'Make it do something, then show me what happened.' Record independent if the child acts on the block and chooses the card that matches with no cue; prompted if you had to redo the action slowly before the card was chosen.",
      choices: preKChoices(["Fell", "Rolled", "Stopped"], 0),
    }, [
      "Adult: give the soft block. 'Make it do something. Show me what happened.' Wait. Redo the action slowly only if needed and record prompted.",
      "Adult: block. 'Do something. Show me.' Wait.",
      "Adult: block within reach, cards in fixed places; the child drops or pushes, then reaches, looks or presses.",
      "Place the large soft block in the learner's hands and wait. Record the action and the card reach or gaze before any help.",
    ]),
    play({
      id: "science-prek-push-independent-cards", title: "A card for each toy",
      skillId: pushPull, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["roll-toys", "outcome-cards"],
      prompt: "Adult: after the child has rolled the ball, pushed the car to the wall and dropped the block, say only: 'Put the card with the toy that did it.' The child drags or places each outcome card next to its toy. Record the observation level.",
      choices: [
        { id: "card-rolled", label: "Rolled card", value: "ball", correct: true },
        { id: "card-stopped", label: "Stopped card", value: "car", correct: true },
        { id: "card-fell", label: "Fell card", value: "block", correct: true },
      ],
    }, [
      "Adult: 'Put the card with the toy that did it.' Wait. Point to a toy without a card only if needed and record prompted.",
      "Adult: 'Card to toy.' Wait.",
      "Adult: keep the toys in fixed places; the child drags, or points card-then-toy for you to move.",
      "Lay the three large cards beside the three toys and wait. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "science-prek-push-formative", title: "Car into the wall",
      skillId: pushPull, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["outcome-cards"],
      prompt: "Adult: set the car in front of the block wall. 'Push the car. Then show me what happened.' If the child pushes and chooses the stopped card, the next step is sorting by feel. If the child pushes but chooses no card, or chooses one before looking, more push-and-watch play with one toy comes next. Record the observation level.",
      choices: preKChoices(["Stopped", "Rolled", "Fell"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("acts on an object and shows what it did", "Pushes, pulls, rolls or drops the object and then chooses the matching outcome card after 'show me what happened' alone", "Chooses the matching card after the adult repeats the action slowly."),
          preKAccuracyCriterion("own-observation", "The card chosen matches what the object actually did, and the learner looked at the result before choosing.", "No card chosen, or chosen without looking at the result.", "Looked at the result but chose a card that does not match.", "Looked at the result and chose the matching card."),
        ],
      },
    }, [
      "Adult: car at the wall. 'Push. Then show me.' Watch for the look, then the card.",
      "Adult: 'Push. Show me.' Watch. Card?",
      "Adult: car within reach, cards steady; watch for the push and the look, then a reach, gaze or button press.",
      "Set the car and the block wall in reach and wait. Record the push, the look and the card reach before any help. Not observed is a valid record.",
    ]),
    play({
      id: "science-prek-push-reteach", title: "Ramp time",
      skillId: pushPull, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["roll-toys"],
      prompt: "Adult: if watching is hard, make the result bigger and slower. Prop a board into a ramp. Set the car at the top and let it go: 'Down, down, down... stopped!' Hold the stopped card at the bottom where the car ends. Do it with the ball: 'Rolled all the way!' A ramp gives the eyes time to follow. Then try the push without the ramp.",
    }, [
      "Adult: make a ramp. Let the car go: 'down... stopped!'. Hold the card where it ends. Then the ball. Then try without the ramp.",
      "Adult: ramp. Car. 'Stopped.' Ball. 'Rolled.' Then no ramp.",
      "Adult: release each toy down the ramp slowly and hold the matching card where it ends, pointing from toy to card.",
      "Use a wide ramp and the big ball. Guide the learner's hand to release the ball, then hold the rolled card where it ends. Record watching and releasing; nothing is scored.",
    ]),
    play({
      id: "science-prek-push-transfer", title: "The orange on the kitchen floor",
      skillId: pushPull, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-kitchen"],
      assetRefs: ["outcome-cards"],
      prompt: "Adult, at home: put an orange on the floor and say 'push it, then show me what happened'. The child pushes, watches, then points to a card, says the word or presses a button.",
      choices: preKChoices(["Rolled", "Fell"], 0),
    }, [
      "Adult: orange on the floor. 'Push it. Show me what happened.' Wait.",
      "Adult: orange. 'Push. Show me.' Wait.",
      "Adult: orange within reach, two cards steady; wait for the push and then a reach, gaze or button press.",
      "Set a large orange in reach on the floor and wait. Record the push and the card reach before helping.",
    ]),
    play({
      id: "science-prek-push-summative", title: "Three toys, three happenings",
      skillId: pushPull, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["roll-toys", "outcome-cards"],
      prompt: "Adult: three turns. Ball: 'make it go, then show me'. Car at the wall: the same. Soft block held up: the same. Wait each time and record the observation level for the set; two of three turns with the action done and the matching card chosen independently is the skill demonstrated.",
      choices: [
        { id: "sum-rolled", label: "Rolled card", value: "ball", correct: true },
        { id: "sum-stopped", label: "Stopped card", value: "car", correct: true },
        { id: "sum-fell", label: "Fell card", value: "block", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("acts on three objects and shows what each did", "Acts on each object and places the matching card for at least two of three with no cue", "Places matching cards after the adult repeats an action slowly."),
          preKAccuracyCriterion("three-turns", "Each turn ends with an action and a matching card.", "No turn ends with a matching card.", "One turn ends with a matching card.", "Two or three turns end with a matching card."),
        ],
      },
    }, [
      "Adult: ball, car, block. 'Make it go, then show me.' Wait each time; redo slowly only if needed and record prompted.",
      "Adult: ball. Car. Block. 'Go. Show me.' Wait.",
      "Adult: each toy within reach in turn, cards steady; the child acts, then places or points card-then-toy.",
      "Three turns with the large toys. Offer each, wait, record the action and the card level before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · sort hard and soft ──
    play({
      id: "science-prek-sort-instruction", title: "Hard bin, soft bin",
      skillId: sortFeel, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["hard-soft-bins"],
      prompt: "Adult: show the two bins. Tap the grey bin: 'Hard things go here.' Squeeze the pink cushion on the pink bin: 'Soft things go here.' Pick up a wooden block, press it to your palm: 'Hard. It does not squish.' Drop it in the grey bin. Pick up a sock, squeeze it: 'Soft. It squishes.' Pink bin. 'We feel, then we choose a bin.'",
    }, [
      "Adult: tap the grey bin, 'hard things here'. Squeeze the cushion on the pink bin, 'soft things here'. Block: 'hard', grey. Sock: 'soft', pink.",
      "Adult: 'Hard bin.' 'Soft bin.' Block, 'hard'. Sock, 'soft'.",
      "Adult: press each object to your palm, then place it in its bin, pointing to the bin picture. No words needed from the child.",
      "Set the two large bins on the mat. Press the block to your palm and then to the back of the learner's hand if allowed, place it in the grey bin; squeeze the sock and place it in the pink bin. The learner watches, reaches or passes.",
    ]),
    play({
      id: "science-prek-sort-guided", title: "Is the spoon hard or soft?",
      skillId: sortFeel, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["hard-soft-bins"],
      prompt: "Adult: hand the child a metal spoon. 'Feel it. Hard or soft?' Let the child squeeze or tap it, then tap a bin on the screen or drop it in the real bin.",
      choices: preKChoices(["Hard bin", "Soft bin"], 0),
    }, [
      "Adult: give the spoon. 'Feel it. Hard or soft?' Point to the two bins.",
      "Adult: spoon. 'Feel. Hard? Soft?'",
      "Adult: spoon in the child's hand or on the mat, two bins steady. Reach, gaze or AAC 'hard' all count.",
      "Offer the big-handled spoon to the learner's hand. Slide the two bins within reach and record the reach, gaze or hand-over before naming a bin.",
    ]),
    play({
      id: "science-prek-sort-independent", title: "Sort all six",
      skillId: sortFeel, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["hard-soft-bins"],
      prompt: "Adult: put six objects on the mat (block, spoon, stone, sock, cushion, pom-pom) and say only: 'Feel each one and put it in a bin.' Wait. Record independent if all six are felt and placed with no cue; prompted if you had to press an object to the child's hand and name hard or soft.",
      choices: [
        { id: "item-block", label: "Block", value: "hard", correct: true },
        { id: "item-spoon", label: "Spoon", value: "hard", correct: true },
        { id: "item-stone", label: "Stone", value: "hard", correct: true },
        { id: "item-sock", label: "Sock", value: "soft", correct: true },
        { id: "item-cushion", label: "Cushion", value: "soft", correct: true },
        { id: "item-pompom", label: "Pom-pom", value: "soft", correct: true },
      ],
    }, [
      "Adult: six objects on the mat. 'Feel each one and put it in a bin.' Wait. Press one to their hand only if needed and record prompted.",
      "Adult: six things. 'Feel. Bin.' Wait.",
      "Adult: objects within reach, bins in fixed places; the child places, or points object-then-bin for you to move.",
      "Set six large objects beside the two bins and wait. The learner places, hands over or passes; record the level before guiding. Objects the learner will not touch are recorded as not observed.",
    ]),
    play({
      id: "science-prek-sort-formative", title: "Did every object get a bin by feel?",
      skillId: sortFeel, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["hard-soft-bins"],
      prompt: "Adult: after the child sorts, look at the bins together. If every object is in a bin and the bins match hard and soft, the child is ready for new materials next time. If objects were sorted by color, or some stayed on the mat, more feel-first play with two objects comes next. Record the observation level.",
      choices: preKChoices(["All six in a bin, sorted by feel", "Some objects left on the mat", "Sorted by color instead of feel"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("sorts six objects into hard and soft bins by feel", "Feels each of six objects and places it in the matching bin after 'feel each one and put it in a bin' alone", "Places objects after the adult presses each to the learner's hand and names hard or soft."),
          preKAccuracyCriterion("by-feel", "Every object is in a bin and the bins match hard and soft.", "Objects left on the mat, or bins mixed throughout.", "Four or five of six in the matching bin.", "All six in the matching bin."),
        ],
      },
    }, [
      "Adult: look at the bins together. Every object in a bin? Hard with hard, soft with soft?",
      "Adult: bins. All in? Hard here, soft here?",
      "Adult: point to each bin slowly and wait for a nod, a gaze at a stray object, or a tap on the yes or no cards.",
      "Touch each bin and each remaining object in turn and wait. Record the learner's reach or gaze toward any stray object; nothing is required.",
    ]),
    play({
      id: "science-prek-sort-reteach", title: "Squish test",
      skillId: sortFeel, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["hard-soft-bins"],
      prompt: "Adult: if the bins get mixed, slow it down to one question: does it squish? Hold the sock, squeeze it big in front of the child: 'Squish! Soft!' Pink bin. Hold the block, squeeze hard, nothing moves: 'No squish. Hard!' Grey bin. Let the child squeeze each one with you. One squeeze, one question, one bin. Then try two objects alone.",
    }, [
      "Adult: squeeze the sock, 'squish, soft!', pink bin. Squeeze the block, 'no squish, hard!', grey bin. Squeeze together. Then two objects alone.",
      "Adult: 'Squish? Soft.' 'No squish? Hard.' Together. Then alone.",
      "Adult: squeeze each object with a big gesture, then place it in its bin while pointing. The child watches, squeezes or points.",
      "Use the large sock and block. Squeeze each in front of the learner, then guide a squeeze hand-under-hand if they reach. Record watching or joining.",
    ]),
    play({
      id: "science-prek-sort-transfer", title: "Hard and soft at bath time",
      skillId: sortFeel, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:bath-time"],
      assetRefs: ["hard-soft-bins"],
      prompt: "Adult, at bath time: a plastic cup, a sponge, a rubber duck and a washcloth. Say only: 'Feel it, then hard side or soft side.' The child places or points each item to the hard side or the soft side of the tub edge.",
      choices: [
        { id: "bath-cup", label: "Plastic cup", value: "Hard side", correct: true },
        { id: "bath-sponge", label: "Sponge", value: "Soft side", correct: true },
        { id: "bath-duck", label: "Rubber duck", value: "Hard side", correct: true },
        { id: "bath-cloth", label: "Washcloth", value: "Soft side", correct: true },
      ],
    }, [
      "Adult: cup, sponge, duck, washcloth. 'Feel it, then hard side or soft side.' Wait; squeeze one with them only if needed.",
      "Adult: four things. 'Feel. Hard side? Soft side?' Wait.",
      "Adult: items within reach, two sides marked with the bin pictures; placing or pointing item-then-side both count.",
      "Offer each bath item to the learner's hand and wait. Record the squeeze and the placement or reach before helping.",
    ]),
    play({
      id: "science-prek-sort-summative", title: "New things for the bins",
      skillId: sortFeel, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["hard-soft-bins", "feely-materials"],
      prompt: "Adult: six objects the child has not sorted before (a key, a bottle cap, a crayon, a mitten, a teddy, a scarf). Say only: 'Feel each one and put it in a bin.' Wait and record the observation level; all six felt and placed in the matching bin independently is the skill demonstrated.",
      choices: [
        { id: "new-key", label: "Key", value: "hard", correct: true },
        { id: "new-cap", label: "Bottle cap", value: "hard", correct: true },
        { id: "new-crayon", label: "Crayon", value: "hard", correct: true },
        { id: "new-mitten", label: "Mitten", value: "soft", correct: true },
        { id: "new-teddy", label: "Teddy", value: "soft", correct: true },
        { id: "new-scarf", label: "Scarf", value: "soft", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("sorts six new objects by feel", "Feels each of six new objects and places it in the matching bin with no cue", "Places objects after the adult presses one to the learner's hand and names hard or soft."),
          preKAccuracyCriterion("new-objects", "The new objects end in the bins that match how they feel.", "Fewer than four of six in the matching bin.", "Four or five of six in the matching bin.", "All six in the matching bin."),
        ],
      },
    }, [
      "Adult: six new objects. 'Feel each one and put it in a bin.' Wait; cue only if needed and record prompted.",
      "Adult: new things. 'Feel. Bin.' Wait.",
      "Adult: set the new objects in reach and wait; placing or pointing counts.",
      "Six large new objects beside the bins. Set out, wait, record the level for each before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const sciencePreKFall2026: ContentPack = sealPreKPack(
  draft,
  [senses, pushPull, sortFeel],
  "K12-5 B09: first PRE_K-labelled Spark pack. Teaches exploring with two senses, push-pull-and-watch with outcome cards, and sorting hard and soft by feel through the Feely Tray and Roll Table play routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring. Anchored on the draft k12w5-prek-science graph; early-childhood specialist review pending.",
);
