/**
 * Coding, PreK — Fall 2026 (K12-5, Pixel).
 *
 * Rosie's Button Box: Rosie is a cause-and-effect toy robot with one big
 * button (lights and a tune) and a switch jack; beside her sit a drum, a
 * bell and a sorting box. Three skills from `k12w5-prek-coding`:
 *   1. aivo.coding.prek.copy-action-pattern — copy "tap the drum, then
 *      shake the bell" in the same order and repeat it;
 *   2. aivo.coding.prek.activate-cause-effect-toy — press Rosie's button or
 *      switch on purpose and attend to what happens;
 *   3. aivo.coding.prek.sort-by-one-feature — sort objects into two bins by
 *      one feature, placing every item.
 *
 * Unplugged and cause-and-effect only: no reading, no screen task without a
 * switch-access equivalent, and the learner's own access method is the form.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sceneBoard, sealPreKPack, sequenceStrip } from "./prek-shared.js";

const pattern = "aivo.coding.prek.copy-action-pattern";
const causeEffect = "aivo.coding.prek.activate-cause-effect-toy";
const sortFeature = "aivo.coding.prek.sort-by-one-feature";
const CTX = "rosies-button-box";

const assets: Asset[] = [
  labeledCards("rosie", [{ label: "Rosie", fill: "#bde0fe" }, { label: "Big button", fill: "#e05252" }, { label: "Switch", fill: "#f7e07a" }], "Rosie the toy robot with a big red button on her chest and a yellow switch plugged in beside her."),
  sequenceStrip("action-strip", ["Tap drum", "Shake bell"], "A two-step action strip: tap the drum, then shake the bell."),
  labeledCards("instruments", [{ label: "Drum", fill: "#c98b4a" }, { label: "Bell", fill: "#f7e07a" }, { label: "Shaker", fill: "#9c6" }], "Three instruments: a hand drum, a bell and a shaker."),
  sceneBoard("sort-bins", "Red or blue?", [{ label: "Red bin", fill: "#f7c5b8" }, { label: "Blue bin", fill: "#cfe3f5" }], "Two sorting bins, one marked with a red example block and one with a blue example block."),
  labeledCards("blocks", [{ label: "Red", fill: "#e05252" }, { label: "Blue", fill: "#4a90d9" }, { label: "Red", fill: "#e05252" }, { label: "Blue", fill: "#4a90d9" }], "Four large blocks, two red and two blue, mixed up."),
];

const activities: Activity[] = [
  play({
    id: "coding-prek-orient", title: "Meet Rosie",
    skillId: causeEffect, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["rosie"],
    prompt: "Adult: set Rosie on the table. 'This is Rosie. Rosie has a button.' Today you only watch: does the child make Rosie go on purpose and look at what happens, copy two actions in order, and sort blocks into two bins? Record independent, prompted, partner-assisted or not observed. The child's own access (hand, head switch, foot) is the form.",
  }, [
    "Adult: Rosie on the table. 'Rosie has a button.' Today we only watch.",
    "Adult: 'Rosie.' Button in reach.",
    "Adult: Rosie and the switch within the child's reach; nothing to answer yet.",
    "Set Rosie and the plugged-in switch within reach of the learner's access point. Record engagement only.",
  ], CTX),

  // ── activate a cause-and-effect toy ──
  play({
    id: "coding-prek-cause-instruction", title: "Press and watch",
    skillId: causeEffect, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["rosie"],
    prompt: "Adult: press Rosie's button. Lights, tune. 'I pressed, and Rosie went!' Wait for her to stop. Press the switch instead: she goes again. 'The button and the switch both make Rosie go. When she stops, press again and she goes again.'",
  }, [
    "Adult: press the button, Rosie goes. Press the switch, Rosie goes. 'Press again, she goes again.'",
    "Adult: press. 'Rosie goes!' Press.",
    "Adult: press slowly where the child can see both the press and the lights.",
    "Press the button, then the switch, pausing for Rosie to finish each time. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "coding-prek-cause-guided", title: "Your press",
    skillId: causeEffect, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["rosie"],
    prompt: "Adult: slide the switch under the child's hand (or by their access point). 'Make Rosie go.' Wait. Then ask 'What made her go?'",
    choices: choices(["The press", "Looking at her", "Saying her name"], 0),
  }, [
    "Adult: switch under the child's hand. 'Make Rosie go.' Wait. Tap the switch yourself only if needed.",
    "Adult: 'Rosie. Go?' Wait.",
    "Adult: switch at the access point; any press, head or foot counts.",
    "Place the switch at the learner's access point and wait. Hand-under-hand only if the learner reaches for your hand. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-cause-independent", title: "Make Rosie go twice",
    skillId: causeEffect, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["rosie"],
    prompt: "Adult: Rosie and the switch in reach. Say nothing. Record independent when the child presses, looks toward or reacts to Rosie, and presses again after she stops, with no cue.",
    choices: choices(["Pressed, watched, pressed again", "Pressed once after my tap", "Did not press today"], 0),
  }, [
    "Adult: in reach, say nothing, wait. Tap the switch once only if needed.",
    "Adult: wait.",
    "Adult: switch at the access point; wait for two purposeful presses with attention.",
    "Switch at the access point; wait. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-cause-independent-which", title: "Which part makes her go?",
    skillId: causeEffect, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["rosie"],
    prompt: "Adult: point to Rosie and ask 'Which part makes her go?' Wait for a point, look or tap on the button or switch.",
    choices: choices(["Big button", "Her feet", "Her hat"], 0),
  }, [
    "Adult: 'Which part makes her go?' Wait.",
    "Adult: 'Go part?'",
    "Adult: Rosie steady; a look or reach toward the button or switch is the answer.",
    "Hold Rosie steady and wait for a reach or gaze toward the button. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-cause-formative", title: "On purpose, with attention?",
    skillId: causeEffect, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["rosie"],
    prompt: "Adult: watch two presses. Pressing and then looking at Rosie means tablet taps come next. Pressing without looking, or only after your tap, means more Rosie time. Record the observation level.",
    choices: choices(["Pressed and looked, twice, alone", "Pressed after my tap", "No press today"], 0),
    rubric: observationRubric(
      ["activates the toy on purpose and attends to the effect", "Two purposeful presses each followed by attention to Rosie, with no cue", "Presses after the adult taps the switch."],
      ["attention", "Presses followed by looking or reacting.", "No presses or presses without attention.", "One of two.", "Both."],
    ),
  }, [
    "Adult: watch two presses.",
    "Adult: watch.",
    "Adult: watch for press plus attention.",
    "Watch two presses; record the level.",
  ], CTX),
  play({
    id: "coding-prek-cause-reteach", title: "Bigger effect, closer switch",
    skillId: causeEffect, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["rosie"],
    prompt: "Adult: if the link between press and effect is not landing, make the effect bigger and the wait shorter. Plug the switch into a fan with ribbons or a bubble machine so the effect is immediate and big, and hold the switch right against the hand. Then back to Rosie.",
  }, [
    "Adult: switch into a ribbon fan or bubble machine. Immediate, big. Then back to Rosie.",
    "Adult: press. Bubbles!",
    "Adult: hold the switch against the hand; the effect starts at once.",
    "Plug the switch into the bubble machine and hold it at the access point; wait for a press. Record engagement.",
  ], CTX),
  play({
    id: "coding-prek-cause-transfer", title: "Make the light go at home",
    skillId: causeEffect, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-touch-lamp"],
    assetRefs: ["rosie"],
    prompt: "Adult, at home: a touch lamp or a music toy. Put it in reach and wait for a purposeful press and a look.",
    choices: choices(["Pressed and looked", "Did not press"], 0),
  }, [
    "Adult: lamp in reach. Wait.",
    "Adult: wait.",
    "Adult: at the access point; wait.",
    "Lamp at the access point; wait. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-cause-summative", title: "Three toys, three presses",
    skillId: causeEffect, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["rosie"],
    prompt: "Adult: Rosie, a music box and a spinning top, one at a time in reach. Purposeful activation with attention on two of three with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Two or three toys activated alone", "One toy", "Only after my tap"], 0),
    rubric: observationRubric(
      ["activates different cause-and-effect toys", "Purposeful press with attention on two or three of three toys, no cue", "After the adult taps the control."],
      ["toys", "Toys activated on purpose.", "None.", "One.", "Two or three."],
    ),
  }, [
    "Adult: three toys, one at a time. Wait each time.",
    "Adult: wait. Three toys.",
    "Adult: each at the access point.",
    "Each toy at the access point in turn; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── copy a two-action pattern ──
  play({
    id: "coding-prek-pattern-instruction", title: "Drum, then bell",
    skillId: pattern, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["action-strip", "instruments"],
    prompt: "Adult: tap the drum once, 'drum', then shake the bell once, 'bell'. 'Drum, then bell. Watch again.' Do it again, touching the strip card for each. 'Two things, in order. First drum, then bell. Your turn after me.'",
  }, [
    "Adult: drum, then bell. Again, touching the strip. 'First drum, then bell.'",
    "Adult: 'Drum. Bell.' Again.",
    "Adult: do the two actions slowly, touching the strip cards.",
    "Tap the drum and shake the bell slowly twice, touching the strip each time. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "coding-prek-pattern-guided", title: "Copy me: drum, bell",
    skillId: pattern, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["action-strip"],
    prompt: "Adult: model drum then bell once and say 'your turn'. Wait. Point to the drum only if needed and record prompted. Then ask 'What came first?'",
    choices: choices(["Tap drum", "Shake bell"], 0),
  }, [
    "Adult: drum, bell. 'Your turn.' Wait. Point to the drum only if needed.",
    "Adult: 'Drum. Bell. Your turn.'",
    "Adult: instruments in fixed places; the child's two actions, or directing you, count.",
    "Model once and slide the drum and bell in reach; wait. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-pattern-independent", title: "Copy and do it again",
    skillId: pattern, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["instruments"],
    prompt: "Adult: model drum then bell once. 'Your turn.' Then 'again'. Record independent when both performances keep the order after the single model. Then ask what came second.",
    choices: choices(["Shake bell", "Tap drum", "Shaker"], 0),
  }, [
    "Adult: model once. 'Your turn.' 'Again.'",
    "Adult: 'Your turn. Again.'",
    "Adult: two actions in order, twice; directing you counts.",
    "Model once; instruments in reach; wait for two performances. Record each level.",
  ], CTX),
  play({
    id: "coding-prek-pattern-independent-order", title: "Put the action cards in order",
    skillId: pattern, type: "drag_drop", phase: "independent_practice", difficulty: "core",
    assetRefs: ["action-strip"],
    prompt: "Adult: after copying, hand over the two action cards mixed. 'What did we do first? Then?' The child places them on the strip.",
    choices: [
      { id: "o-drum", label: "Tap drum", value: "first", correct: true },
      { id: "o-bell", label: "Shake bell", value: "then", correct: true },
    ],
  }, [
    "Adult: two cards mixed. 'First? Then?' Place them.",
    "Adult: 'First?'",
    "Adult: the child drags or points card-then-slot.",
    "Lay the strip and two cards; wait for reaches. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-pattern-formative", title: "Same order twice?",
    skillId: pattern, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["action-strip"],
    prompt: "Adult: model once, then 'your turn' and 'again'. Same order both times with no cue means two-card picture directions come next. Order lost means more two-action copy games. Record the observation level.",
    choices: choices(["Same order twice alone", "Right order after I pointed", "Order swapped"], 0),
    rubric: observationRubric(
      ["copies a two-action sequence in order", "Both actions in order on two performances after one model", "In order after the adult points to the first instrument."],
      ["order", "Performances in the modeled order.", "Neither.", "One of two.", "Both."],
    ),
  }, [
    "Adult: model once. 'Your turn. Again.'",
    "Adult: 'Your turn. Again.'",
    "Adult: watch two performances.",
    "Model once; wait for two performances. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-pattern-reteach", title: "Say it, then do it",
    skillId: pattern, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["instruments"],
    prompt: "Adult: if the order slips, give each action a sound word and chant it before doing it. 'BOOM, ding. BOOM, ding.' Chant twice with no instruments, then chant and do. The words carry the order before the hands do. A learner who does not speak can point to each card while you chant.",
  }, [
    "Adult: 'BOOM, ding' twice with no instruments, then chant and do.",
    "Adult: 'BOOM, ding.' Do it.",
    "Adult: chant while pointing to each card, then do the actions.",
    "Chant 'BOOM, ding' while touching the two cards, then do it; offer the drum. Record engagement.",
  ], CTX),
  play({
    id: "coding-prek-pattern-transfer", title: "Clap, then stomp",
    skillId: pattern, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-clap-stomp"],
    assetRefs: ["action-strip"],
    prompt: "Adult, at home: clap once, then stomp once. 'Your turn.' Wait. Then 'again'.",
    choices: choices(["Clap, then stomp, twice", "Stomp first", "One action only"], 0),
  }, [
    "Adult: clap, stomp. 'Your turn. Again.'",
    "Adult: 'Clap. Stomp. Your turn.'",
    "Adult: any two body actions the child can make count as substitutes.",
    "Model clap-stomp once; wait for two performances. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-pattern-summative", title: "Two new pairs",
    skillId: pattern, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["instruments", "action-strip"],
    prompt: "Adult: model 'bell, then shaker', wait for two copies; then 'shaker, then drum', wait for two copies. Both pairs kept in order on both performances with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Both pairs in order alone", "One pair in order", "Order kept only after my point"], 0),
    rubric: observationRubric(
      ["copies new two-action sequences", "Both new pairs performed in order twice after one model each", "After the adult points to the first instrument."],
      ["pairs", "Pairs kept in order both times.", "Neither.", "One.", "Both."],
    ),
  }, [
    "Adult: two new pairs, model once each, two copies each.",
    "Adult: 'Your turn. Again.' Two pairs.",
    "Adult: instruments in fixed places each pair.",
    "Model each pair once; wait for two performances; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── sort by one feature ──
  play({
    id: "coding-prek-sort-instruction", title: "Red bin, blue bin",
    skillId: sortFeature, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["sort-bins", "blocks"],
    prompt: "Adult: hold a red block next to the red example on the bin. 'Same red. In.' Drop it in. Blue block to the blue bin. 'Same blue. In.' 'We look at one thing, the colour, and put it with the same. Every block gets a bin.'",
  }, [
    "Adult: red block, red bin. Blue block, blue bin. 'Same colour. Every block gets a bin.'",
    "Adult: 'Red. In.' 'Blue. In.'",
    "Adult: hold each block next to the bin's example before dropping it in.",
    "Hold each large block beside its bin's example, then drop it in. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "coding-prek-sort-guided", title: "Where does this one go?",
    skillId: sortFeature, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["sort-bins"],
    prompt: "Adult: hand over a blue block. 'Where does it go?' Wait. Hold it beside each bin only if needed and record prompted.",
    choices: choices(["Blue bin", "Red bin"], 0),
  }, [
    "Adult: blue block. 'Where does it go?' Wait.",
    "Adult: 'Which bin?'",
    "Adult: block in hand, bins fixed; a look or reach is the answer.",
    "Place a blue block in reach beside the two bins; wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-sort-independent", title: "Sort six blocks",
    skillId: sortFeature, type: "drag_drop", phase: "independent_practice", difficulty: "core",
    assetRefs: ["sort-bins", "blocks"],
    prompt: "Adult: six blocks mixed and two bins. Say only 'Sort them.' Record independent when all six land in the right bin with no cue; blocks left out are noted, not scored as wrong.",
    choices: [
      { id: "s-r1", label: "Red", value: "red", correct: true },
      { id: "s-r2", label: "Red", value: "red", correct: true },
      { id: "s-r3", label: "Red", value: "red", correct: true },
      { id: "s-b1", label: "Blue", value: "blue", correct: true },
      { id: "s-b2", label: "Blue", value: "blue", correct: true },
      { id: "s-b3", label: "Blue", value: "blue", correct: true },
    ],
  }, [
    "Adult: 'Sort them.' Wait. Hold one block beside each bin only if needed and record prompted.",
    "Adult: 'Sort.'",
    "Adult: the child drags or points block-then-bin for you to drop.",
    "Six blocks and two bins in reach; wait for reaches. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-sort-independent-new", title: "A new block comes",
    skillId: sortFeature, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["sort-bins"],
    prompt: "Adult: after sorting, hold up one more red block. 'Where does this one go?' Wait.",
    choices: choices(["Red bin", "Blue bin"], 0),
  }, [
    "Adult: one more red block. 'Where?' Wait.",
    "Adult: 'Which bin?'",
    "Adult: block in hand, bins fixed.",
    "Hold up a red block and wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-sort-formative", title: "Every block in a bin?",
    skillId: sortFeature, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["sort-bins"],
    prompt: "Adult: watch the sort. All six in the right bin with no cue means point-to-more games come next. Mixed bins means more two-colour sorting with fewer blocks. Record the observation level.",
    choices: choices(["All six right, alone", "Right after I held one up", "Bins mixed"], 0),
    rubric: observationRubric(
      ["sorts objects by one feature into two bins", "All six blocks in the matching bin after 'sort them' alone", "Correct after the adult holds one block beside each bin."],
      ["sorted", "Blocks in the matching bin.", "Fewer than four.", "Four or five.", "All six."],
    ),
  }, [
    "Adult: watch the sort.",
    "Adult: watch.",
    "Adult: watch the reaches.",
    "Watch the reaches; record the level.",
  ], CTX),
  play({
    id: "coding-prek-sort-reteach", title: "Two blocks, big difference",
    skillId: sortFeature, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["sort-bins"],
    prompt: "Adult: if six is too many, start with two blocks that differ as much as possible: one big red, one small blue. 'Red... in the red bin. Blue... in the blue bin.' Then hand over one red and one blue. Two first, then four, then six.",
  }, [
    "Adult: two blocks only, very different. Then four, then six.",
    "Adult: 'Red. Blue.' Two blocks.",
    "Adult: sort two slowly, then hand over two.",
    "Two very different blocks; sort them, then offer two. Record engagement.",
  ], CTX),
  play({
    id: "coding-prek-sort-transfer", title: "Socks and shirts",
    skillId: sortFeature, type: "drag_drop", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-laundry-sort"],
    assetRefs: ["sort-bins"],
    prompt: "Adult, at home: a sock basket and a shirt basket, four items mixed. 'Sort them.' Wait.",
    choices: [
      { id: "l-sock1", label: "Sock", value: "socks", correct: true },
      { id: "l-sock2", label: "Sock", value: "socks", correct: true },
      { id: "l-shirt1", label: "Shirt", value: "shirts", correct: true },
      { id: "l-shirt2", label: "Shirt", value: "shirts", correct: true },
    ],
  }, [
    "Adult: 'Sort them.' Wait.",
    "Adult: 'Sort.'",
    "Adult: the child drags or points item-then-basket.",
    "Four items and two baskets in reach; wait. Record the level.",
  ], CTX),
  play({
    id: "coding-prek-sort-summative", title: "Sort by colour, then by size",
    skillId: sortFeature, type: "drag_drop", phase: "summative", difficulty: "core",
    assetRefs: ["sort-bins", "blocks"],
    prompt: "Adult: round one, six blocks by colour. Round two, six blocks by size (big and small) with the bin examples swapped. All six placed correctly in both rounds with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: [
      { id: "z-big1", label: "Big block", value: "big", correct: true },
      { id: "z-big2", label: "Big block", value: "big", correct: true },
      { id: "z-big3", label: "Big block", value: "big", correct: true },
      { id: "z-small1", label: "Small block", value: "small", correct: true },
      { id: "z-small2", label: "Small block", value: "small", correct: true },
      { id: "z-small3", label: "Small block", value: "small", correct: true },
    ],
    rubric: observationRubric(
      ["sorts by one feature across two rounds", "All six blocks correct in both rounds after 'sort them' alone", "Correct after the adult holds one block beside each bin."],
      ["rounds", "Rounds with all six correct.", "Neither.", "One.", "Both."],
    ),
  }, [
    "Adult: colour round, then size round. 'Sort them.' Wait each round.",
    "Adult: 'Sort.' Two rounds.",
    "Adult: the child drags or points each round.",
    "Two rounds with the bin examples swapped; wait each round; record each level. Stop when the learner signals done.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "coding-prek-fall-2026",
  title: "Coding · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-coding"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("Rosie's Button Box", "a switch-adapted cause-and-effect robot, a drum, a bell, a shaker and two sorting bins of large blocks"),
  assets,
  activities,
};

export const codingPreKFall2026: ContentPack = sealPreKPack(draft, [pattern, causeEffect, sortFeature],
  "K12-5: first PRE_K-labelled Pixel pack. Rosie's Button Box: purposeful cause-and-effect activation, two-action sequences in order, and one-feature sorting; unplugged and switch-accessible, observation-ladder rubrics.");
