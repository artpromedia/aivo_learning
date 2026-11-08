/**
 * Science, PreK — Fall 2026 (K12-5, Spark).
 *
 * The Discovery Tray: a low tray of safe materials (a smooth stone, a
 * pine cone, a sandpaper square, a silk scrap), a ball, a toy car, a soft
 * block, and picture cards. Three skills from `k12w5-prek-science`:
 *   1. aivo.science.prek.explore-with-senses — handle a material with two
 *      senses and place it in the rough or smooth tray;
 *   2. aivo.science.prek.push-pull-and-watch — push, pull, roll or drop an
 *      object and show what it did;
 *   3. aivo.science.prek.sort-living-not-living — sort picture cards into
 *      living and not-living.
 *
 * Observations are the learner's own: the adult never records a result the
 * learner did not indicate. All materials are non-toxic and above choke size.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sceneBoard, sealPreKPack } from "./prek-shared.js";

const senses = "aivo.science.prek.explore-with-senses";
const pushPull = "aivo.science.prek.push-pull-and-watch";
const living = "aivo.science.prek.sort-living-not-living";
const CTX = "discovery-tray";

const assets: Asset[] = [
  labeledCards("materials", [{ label: "Stone", fill: "#cfd3d8" }, { label: "Pine cone", fill: "#c98b4a" }, { label: "Sandpaper", fill: "#e9d2b4" }, { label: "Silk", fill: "#e2c2f0" }], "Four safe materials on the discovery tray: a smooth stone, a pine cone, a sandpaper square and a silk scrap."),
  sceneBoard("rough-smooth", "Rough or smooth?", [{ label: "Rough", fill: "#f3e3c3" }, { label: "Smooth", fill: "#dce9f7" }], "Two sorting trays labeled Rough and Smooth."),
  labeledCards("movers", [{ label: "Ball", fill: "#e05252" }, { label: "Car", fill: "#4a90d9" }, { label: "Soft block", fill: "#9c6" }], "Three things to move: a ball, a toy car and a soft block."),
  labeledCards("what-happened", [{ label: "Rolled", fill: "#eef4f1" }, { label: "Stopped", fill: "#eef4f1" }, { label: "Fell", fill: "#eef4f1" }], "Three outcome cards: rolled, stopped, fell."),
  sceneBoard("living-sort", "Living or not living?", [{ label: "Living", fill: "#d4edda" }, { label: "Not living", fill: "#e8e8e8" }], "Two sorting mats labeled Living and Not living."),
  labeledCards("sort-cards", [{ label: "Bird", fill: "#d4edda" }, { label: "Rock", fill: "#e8e8e8" }, { label: "Plant", fill: "#d4edda" }, { label: "Cup", fill: "#e8e8e8" }], "Four picture cards: a bird, a rock, a plant and a cup."),
];

const activities: Activity[] = [
  play({
    id: "science-prek-orient", title: "Welcome to the discovery tray",
    skillId: senses, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["materials"],
    prompt: "Adult: set the tray in front of the child. 'These are things to explore. You can touch, look and listen.' Today you only watch: does the child handle a material with more than one sense and put it in a tray, make an object move and show what it did, and sort living from not-living pictures? Record independent, prompted, partner-assisted or not observed. Not observed describes today, not the child.",
  }, [
    "Adult: tray in front of the child. 'Touch, look, listen.' Today we only watch.",
    "Adult: 'Explore.' Tray in reach.",
    "Adult: tray within reach; let the child touch or look. Nothing to answer yet.",
    "Set the tray on the mat and let the learner explore any material. Record engagement only.",
  ], CTX),

  // ── explore with senses ──
  play({
    id: "science-prek-senses-instruction", title: "Look, touch, listen, then sort",
    skillId: senses, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["materials", "rough-smooth"],
    prompt: "Adult: pick up the sandpaper. 'I look: it is speckled. I touch: scratchy! I listen: scritch-scratch when I rub it.' Put it in the Rough tray. Pick up the stone. 'I look: shiny. I touch: slippery and smooth. I listen: quiet.' Smooth tray. 'Two senses, then a tray.'",
  }, [
    "Adult: sandpaper: look, touch, listen, Rough tray. Stone: look, touch, listen, Smooth tray.",
    "Adult: 'Scratchy. Rough.' 'Smooth.'",
    "Adult: rub each material on your own hand, then place it in a tray, slowly.",
    "Rub the sandpaper and stone on your own hand, then place each in its tray. Offer each to the learner's hand only if they reach. Record engagement.",
  ], CTX),
  play({
    id: "science-prek-senses-guided", title: "Feel the pine cone",
    skillId: senses, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["materials", "rough-smooth"],
    prompt: "Adult: hand over the pine cone and say 'Feel it. Which tray?' Wait. If needed, rub it gently on the child's hand and name the feel, then record prompted.",
    choices: choices(["Rough", "Smooth"], 0),
  }, [
    "Adult: pine cone in hand. 'Which tray?' Wait. Rub and name only if needed.",
    "Adult: 'Feel. Which tray?'",
    "Adult: pine cone in the child's hand or lap; a look or reach toward a tray is the answer.",
    "Place the pine cone in reach; after the learner touches it, wait for a reach toward a tray. Record the level.",
  ], CTX),
  play({
    id: "science-prek-senses-independent", title: "Sort four materials",
    skillId: senses, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["materials", "rough-smooth"],
    prompt: "Adult: offer the four materials one at a time with only 'Which tray?' Record independent when the child explores each with two senses and places three of four correctly with no cue. Then ask which was the smoothest.",
    choices: choices(["Silk", "Pine cone", "Sandpaper"], 0),
  }, [
    "Adult: one material at a time. 'Which tray?' Wait.",
    "Adult: 'Which tray?' Four times.",
    "Adult: each material in reach, trays fixed; reach or gaze toward a tray counts.",
    "Offer each material in turn and wait for a reach toward a tray. Record each level.",
  ], CTX),
  play({
    id: "science-prek-senses-independent-match", title: "Match the feel word",
    skillId: senses, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["materials"],
    prompt: "Adult: after exploring, say a feel word, 'scratchy', 'soft', 'hard', and let the child place or point to the material that feels that way.",
    choices: [
      { id: "f-sand", label: "Scratchy", value: "Sandpaper", correct: true },
      { id: "f-silk", label: "Soft", value: "Silk", correct: true },
      { id: "f-stone", label: "Hard", value: "Stone", correct: true },
    ],
  }, [
    "Adult: 'Scratchy. Which one?' Then soft, then hard.",
    "Adult: 'Scratchy?'",
    "Adult: materials in fixed places; a reach or look is the answer.",
    "Say each feel word and wait for a reach toward a material. Record each level.",
  ], CTX),
  play({
    id: "science-prek-senses-formative", title: "Two senses, then a tray?",
    skillId: senses, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["rough-smooth"],
    prompt: "Adult: hand over the silk and wait. If the child looks and touches, then places it in Smooth alone, push-and-pull play comes next. If it goes in a tray without exploring, more sensory tray time first. Record the observation level.",
    choices: choices(["Explored, then Smooth alone", "Placed after I named the feel", "Did not touch it today"], 0),
    rubric: observationRubric(
      ["explores a material and sorts it by feel", "Handles or examines with two senses and places in the correct tray after 'which tray?' alone", "Places correctly after the adult rubs the material on their hand and names the feel."],
      ["sorted", "Materials placed in the matching tray.", "Fewer than two of four.", "Two of four.", "Three or four of four."],
    ),
  }, [
    "Adult: silk. 'Which tray?' Wait.",
    "Adult: 'Which tray?'",
    "Adult: silk in reach; wait for a reach toward a tray.",
    "Offer the silk and wait. Record the level.",
  ], CTX),
  play({
    id: "science-prek-senses-reteach", title: "Feel with your cheek",
    skillId: senses, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["materials"],
    prompt: "Adult: if hands are not telling the difference, try the cheek or the arm, where skin is more sensitive. Gently touch the silk to your own cheek: 'Smooth.' Then the sandpaper, lightly, to your arm: 'Rough.' Offer the same to the child, only if they lean in. Then back to hands and trays.",
  }, [
    "Adult: silk on your cheek, 'smooth'. Sandpaper on your arm, 'rough'. Offer only if the child leans in.",
    "Adult: cheek. 'Smooth.' Arm. 'Rough.'",
    "Adult: model cheek and arm slowly; offer without touching unless the child leans in.",
    "Touch each material to your own cheek or arm and name it; offer to the learner's arm only on their lean-in. Record engagement.",
  ], CTX),
  play({
    id: "science-prek-senses-transfer", title: "Rough or smooth at the park",
    skillId: senses, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:park-walk"],
    assetRefs: ["rough-smooth"],
    prompt: "Adult, on a walk: touch tree bark and a smooth bench together. 'Rough or smooth?' Wait for the child to say, sign or point to the matching card.",
    choices: choices(["Rough", "Smooth"], 0),
  }, [
    "Adult: bark. 'Rough or smooth?' Wait.",
    "Adult: 'Bark. Rough? Smooth?'",
    "Adult: two cards in hand; a look or reach is the answer.",
    "Guide to the bark only if the learner reaches; wait for a reach toward a card. Record the level.",
  ], CTX),
  play({
    id: "science-prek-senses-summative", title: "Sort the whole tray",
    skillId: senses, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["materials", "rough-smooth"],
    prompt: "Adult: offer all four materials one at a time with only 'Which tray?' Explored with two senses and three of four placed correctly with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Three or four sorted alone", "Two sorted", "Sorted only after I named the feel"], 0),
    rubric: observationRubric(
      ["explores and sorts the tray's materials", "Explores each with two senses and places three or four of four correctly after 'which tray?' alone", "Places correctly after the adult names the feel."],
      ["placed", "Materials in the matching tray.", "Fewer than two.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: four materials, one at a time. Wait each time.",
    "Adult: 'Which tray?' Four times.",
    "Adult: each in reach, trays fixed.",
    "Offer each in turn and wait; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── push, pull and watch ──
  play({
    id: "science-prek-push-instruction", title: "Push it and watch",
    skillId: pushPull, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["movers", "what-happened"],
    prompt: "Adult: put the ball on the table. 'I push.' Push it gently. 'It rolled!' Hold up the Rolled card. Put the soft block on the edge. 'I push.' It drops. 'It fell!' Fell card. Pull the car with a string. 'It came to me and stopped.' Stopped card. 'Make it move, then show what it did.'",
  }, [
    "Adult: push the ball, 'rolled', card. Push the block off the edge, 'fell', card. Pull the car, 'stopped', card.",
    "Adult: 'Push. Rolled!' 'Push. Fell!'",
    "Adult: do each action slowly and hold up the matching card each time.",
    "Push the ball, drop the block, pull the car, holding up each outcome card. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "science-prek-push-guided", title: "What did the ball do?",
    skillId: pushPull, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["what-happened"],
    prompt: "Adult: let the child push the ball (or push it together). 'What did it do?' Hold out the three cards and wait.",
    choices: choices(["Rolled", "Stopped", "Fell"], 0),
  }, [
    "Adult: push the ball together. 'What did it do?' Three cards.",
    "Adult: 'Push.' 'What did it do?'",
    "Adult: the ball is pushed; cards in fixed places; a look or reach is the answer.",
    "Place the ball under the learner's hand and let it roll; hold out the three cards and wait. Record the level.",
  ], CTX),
  play({
    id: "science-prek-push-independent", title: "Move it and tell me",
    skillId: pushPull, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["movers", "what-happened"],
    prompt: "Adult: set out the ball, the car and the block and say only 'Make one move. Then show me what it did.' Record independent when the child acts on an object and picks the card that matches what happened, with no cue, on two of three objects.",
    choices: choices(["Fell", "Rolled", "Stopped"], 0),
  }, [
    "Adult: 'Make one move. Show me what it did.' Wait. Repeat the action slowly only if needed and record prompted.",
    "Adult: 'Move it. What did it do?'",
    "Adult: objects and cards in reach; action plus a look at a card counts.",
    "Objects in reach; wait for an action, then hold out the cards. Record the level.",
  ], CTX),
  play({
    id: "science-prek-push-independent-match", title: "Match each thing to what it did",
    skillId: pushPull, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["movers", "what-happened"],
    prompt: "Adult: after the child has moved all three, lay out the outcome cards and let the child place each object (or its picture) on the card for what it did.",
    choices: [
      { id: "mv-ball", label: "Ball", value: "Rolled", correct: true },
      { id: "mv-block", label: "Soft block (off the edge)", value: "Fell", correct: true },
      { id: "mv-car", label: "Car (pulled to me)", value: "Stopped", correct: true },
    ],
  }, [
    "Adult: 'The ball... what did it do?' Place it on a card. Then the block and the car.",
    "Adult: 'Ball. Which card?'",
    "Adult: the child drags or points object-then-card for you to place.",
    "Lay the three outcome cards; offer each object and wait for a reach toward a card. Record each level.",
  ], CTX),
  play({
    id: "science-prek-push-formative", title: "Own action, own card?",
    skillId: pushPull, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["what-happened"],
    prompt: "Adult: hand over the car and wait. If the child pushes or pulls it and picks the matching card alone, light-and-shadow play comes next. If the card does not match, more move-and-watch turns first. Record the observation level.",
    choices: choices(["Moved it and matched the card alone", "Matched after I repeated the action", "Did not move it today"], 0),
    rubric: observationRubric(
      ["moves an object and shows what it did", "Acts on the object and selects the matching outcome card after 'show me' alone", "Selects the matching card after the adult repeats the action slowly."],
      ["match", "The card matches what the object did.", "No card or an unrelated card.", "Matches on one of three objects.", "Matches on two or three."],
    ),
  }, [
    "Adult: car. Wait. 'What did it do?'",
    "Adult: 'Car. What did it do?'",
    "Adult: car in reach; cards fixed.",
    "Car in reach; wait for an action, then the cards. Record the level.",
  ], CTX),
  play({
    id: "science-prek-push-reteach", title: "Slow it down on the ramp",
    skillId: pushPull, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["movers"],
    prompt: "Adult: if it happens too fast to see, slow it down. Prop a board as a low ramp. Set the ball at the top and let go: it rolls slowly to the bottom and stops. 'Rolled... stopped.' Do it twice, then let the child release the ball. The ramp makes the rolling long enough to watch and name.",
  }, [
    "Adult: low ramp. Ball rolls slowly, stops. 'Rolled... stopped.' Twice. Then the child's turn.",
    "Adult: ramp. 'Rolled. Stopped.'",
    "Adult: release the ball slowly on the ramp twice, then set it under the child's hand at the top.",
    "Set a low ramp and release the ball twice, naming each phase; then place the ball under the learner's hand at the top. Record engagement.",
  ], CTX),
  play({
    id: "science-prek-push-transfer", title: "Push the cart at the shop",
    skillId: pushPull, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-shopping-cart"],
    assetRefs: ["what-happened"],
    prompt: "Adult, at the shop or with a toy cart: let the child push the cart and stop. 'What did it do?' Rolled, stopped or fell, by word, sign or card.",
    choices: choices(["Rolled", "Fell", "Stopped"], 2),
  }, [
    "Adult: push the cart. 'What did it do?'",
    "Adult: 'Cart. What did it do?'",
    "Adult: two cards in hand; a look is the answer.",
    "Let the learner push a toy cart; hold out the cards and wait. Record the level.",
  ], CTX),
  play({
    id: "science-prek-push-summative", title: "Three movers, three outcomes",
    skillId: pushPull, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["movers", "what-happened"],
    prompt: "Adult: ball, car, block, one at a time: 'Make it move. Show me what it did.' An action and a matching card on two of three with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Two or three matched alone", "One matched", "Matched only after my repeat"], 0),
    rubric: observationRubric(
      ["acts on objects and shows the outcomes", "Acts on each object and selects the matching card on two or three of three after 'show me' alone", "Matches after the adult repeats the action."],
      ["matches", "Objects whose outcome card matched.", "None.", "One.", "Two or three."],
    ),
  }, [
    "Adult: three objects, one at a time. Wait each time.",
    "Adult: 'Move it. What did it do?' Three times.",
    "Adult: each object in reach, cards fixed.",
    "Offer each object, wait for the action, hold out the cards; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── living or not living ──
  play({
    id: "science-prek-living-instruction", title: "Does it grow or eat?",
    skillId: living, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["sort-cards", "living-sort"],
    prompt: "Adult: hold the bird card. 'A bird eats. A bird grows. A bird is living.' Living mat. Hold the rock. 'A rock does not eat. It does not grow. Not living.' Not-living mat. 'If it grows or eats, it goes on the Living mat.' Do the plant and the cup the same way.",
  }, [
    "Adult: bird: eats, grows, Living. Rock: no, Not living. Plant and cup the same way.",
    "Adult: 'Bird. Living.' 'Rock. Not living.'",
    "Adult: place each card slowly on its mat while saying one reason.",
    "Place each of the four cards on its mat slowly with one reason each. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "science-prek-living-guided", title: "Where does the plant go?",
    skillId: living, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["living-sort"],
    prompt: "Adult: hand over the plant card. 'Does a plant grow? Which mat?' Wait. If needed, point to the plant on the windowsill and record prompted.",
    choices: choices(["Living", "Not living"], 0),
  }, [
    "Adult: plant card. 'Does it grow? Which mat?' Wait.",
    "Adult: 'Plant. Which mat?'",
    "Adult: card in hand, mats fixed; a look or reach toward a mat is the answer.",
    "Place the plant card in reach beside the two mats and wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "science-prek-living-independent", title: "Sort four cards",
    skillId: living, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["sort-cards", "living-sort"],
    prompt: "Adult: hand over the four cards one at a time with only 'Which mat?' Record independent when three of four land correctly with no cue. Then ask which card was the one that eats.",
    choices: choices(["Bird", "Cup", "Rock"], 0),
  }, [
    "Adult: one card at a time. 'Which mat?' Wait. Ask 'does it grow or eat?' only if needed and record prompted.",
    "Adult: 'Which mat?' Four times.",
    "Adult: cards in reach, mats fixed; reach or gaze counts.",
    "Offer each card and wait for a reach toward a mat. Record each level.",
  ], CTX),
  play({
    id: "science-prek-living-independent-sort", title: "Drag them to the mats",
    skillId: living, type: "drag_drop", phase: "independent_practice", difficulty: "core",
    assetRefs: ["sort-cards", "living-sort"],
    prompt: "Adult: on the screen, say only 'Sort them.' The child drags each card to a mat.",
    choices: [
      { id: "l-bird", label: "Bird", value: "living", correct: true },
      { id: "l-plant", label: "Plant", value: "living", correct: true },
      { id: "l-rock", label: "Rock", value: "not-living", correct: true },
      { id: "l-cup", label: "Cup", value: "not-living", correct: true },
    ],
  }, [
    "Adult: 'Sort them.' Wait. Ask about one card only if needed.",
    "Adult: 'Sort.'",
    "Adult: the child drags, or points card-then-mat for you to move.",
    "Cards and mats on the table; wait for reaches. Record each level.",
  ], CTX),
  play({
    id: "science-prek-living-formative", title: "Did the plant land on Living?",
    skillId: living, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["living-sort"],
    prompt: "Adult: watch where the plant card goes. Living, alone, means animal families come next. Not living means more growing-and-eating talk at the class plant first. Record the observation level.",
    choices: choices(["Plant on Living alone", "Plant on Living after my question", "Plant on Not living"], 0),
    rubric: observationRubric(
      ["sorts pictures into living and not living", "Places three or four of four cards correctly after 'which mat?' alone", "Places correctly after the adult asks 'does it grow or eat?'"],
      ["sorted", "Cards on the right mat.", "Fewer than two.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: plant card. 'Which mat?' Wait.",
    "Adult: 'Plant?'",
    "Adult: card in reach, mats fixed.",
    "Offer the plant card and wait. Record the level.",
  ], CTX),
  play({
    id: "science-prek-living-reteach", title: "Real plant, real rock",
    skillId: living, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["living-sort"],
    prompt: "Adult: if pictures are too far from life, use the real things. Bring the class plant and a big smooth rock to the mats. Water the plant: 'It drinks. It grows.' Put it on Living. Hold the rock: 'No drinking. No growing.' Not living. Then back to the picture cards, starting with the plant and the rock pictures.",
  }, [
    "Adult: real plant drinks and grows, Living. Real rock, Not living. Then the pictures.",
    "Adult: 'Plant drinks. Living.' 'Rock. Not living.'",
    "Adult: water the plant and place it; place the rock; then offer the two matching picture cards.",
    "Bring the real plant and a large rock to the mats, water the plant, place both. Offer the matching cards. Record engagement.",
  ], CTX),
  play({
    id: "science-prek-living-transfer", title: "Living things at the park",
    skillId: living, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:park-walk"],
    assetRefs: ["living-sort"],
    prompt: "Adult, at the park: point to a dog, then a bench. 'Which one is living?' Wait for a point, word or sign.",
    choices: choices(["Dog", "Bench"], 0),
  }, [
    "Adult: dog and bench. 'Which one is living?' Wait.",
    "Adult: 'Dog? Bench? Living?'",
    "Adult: two cards in hand; a look is the answer.",
    "Hold out a dog card and a bench card and wait. Record the level.",
  ], CTX),
  play({
    id: "science-prek-living-summative", title: "Sort six cards",
    skillId: living, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["sort-cards", "living-sort"],
    prompt: "Adult: six cards (bird, plant, child, rock, cup, car), one at a time, 'Which mat?' Five of six correct with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six sorted alone", "Three or four sorted", "Sorted only after my questions"], 0),
    rubric: observationRubric(
      ["sorts living and not-living pictures", "Five or six of six cards placed correctly after 'which mat?' alone", "Placed correctly after the adult asks 'does it grow or eat?'"],
      ["correct", "Cards on the right mat.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six cards, one at a time. Wait each time.",
    "Adult: 'Which mat?' Six times.",
    "Adult: each card in reach, mats fixed.",
    "Offer each card and wait; record each level. Stop when the learner signals done.",
  ], CTX),
];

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
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("the Discovery Tray", "safe textured materials, a ball, a toy car, a soft block, sorting mats and picture cards"),
  assets,
  activities,
};

export const sciencePreKFall2026: ContentPack = sealPreKPack(draft, [senses, pushPull, living],
  "K12-5: first PRE_K-labelled Spark pack. The Discovery Tray: explore with two senses and sort by feel, make objects move and show the outcome, sort living from not living; observation-ladder rubrics, learner-indicated observations only.");
