/**
 * Coding, PreK — Fall 2026 (K12-5 B09, Pixel).
 *
 * First PRE_K-labelled Pixel pack, on the draft `k12w5-prek-coding` repair
 * graph (early-childhood specialist review pending). PreK computing is
 * unplugged or cause-and-effect: one play routine, Drum, Bell and the Go
 * Button — a hand drum, a wrist bell, two picture cards for a pouring
 * routine, and a big-button toy that lights up and sings.
 *
 *   1. aivo.coding.prek.copy-action-pattern — copy "tap the drum, then
 *      shake the bell" in the same order;
 *   2. aivo.coding.prek.follow-two-step-cards — do what two picture cards
 *      show, in order (get the cup, pour);
 *   3. aivo.coding.prek.activate-cause-effect-toy — press the button or
 *      switch on purpose and look at what it did.
 *
 * No screen task requires reading, every device task has a switch-access
 * equivalent, and any two actions the learner can make are acceptable
 * substitutes for drum and bell. Checks are observations on the PreK ladder
 * (see prek-shared.ts). Nothing is timed.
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

const copyPattern = "aivo.coding.prek.copy-action-pattern";
const twoCards = "aivo.coding.prek.follow-two-step-cards";
const goButton = "aivo.coding.prek.activate-cause-effect-toy";

const DRUM_BELL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect width="240" height="120" fill="#fff"/><ellipse cx="70" cy="45" rx="45" ry="14" fill="#f4d35e" stroke="#9a7b10" stroke-width="3"/><path d="M25 45 v40 a45 14 0 0 0 90 0 v-40" fill="#e0a800" stroke="#9a7b10" stroke-width="3"/><path d="M170 30 q-25 10 -25 50 h60 q0 -40 -25 -50z" fill="#4a90d9" stroke="#1f4e85" stroke-width="3"/><circle cx="180" cy="86" r="7" fill="#1f4e85"/><rect x="176" y="18" width="8" height="12" rx="3" fill="#1f4e85"/></svg>`;
const ACTION_CARDS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 120"><rect width="230" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="120" y="10" width="100" height="100" rx="8" fill="#fff"/></g><ellipse cx="60" cy="55" rx="30" ry="10" fill="#f4d35e" stroke="#9a7b10" stroke-width="2"/><path d="M30 55 v25 a30 10 0 0 0 60 0 v-25" fill="#e0a800" stroke="#9a7b10" stroke-width="2"/><path d="M60 25 v22" stroke="#333" stroke-width="3"/><path d="M170 35 q-18 8 -18 38 h36 q0 -30 -18 -38z" fill="#4a90d9" stroke="#1f4e85" stroke-width="2"/><circle cx="170" cy="78" r="5" fill="#1f4e85"/><path d="M140 40 q-8 10 0 20 M200 40 q8 10 0 20" stroke="#333" stroke-width="2" fill="none"/></svg>`;
const CUP_POUR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 120"><rect width="230" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="120" y="10" width="100" height="100" rx="8" fill="#fff"/></g><path d="M40 40 h40 l-5 45 h-30z" fill="#e56b6f" stroke="#7a2e30" stroke-width="2"/><path d="M150 30 l35 15 l-12 40 l-35 -15z" fill="#bde0fe" stroke="#336699" stroke-width="2"/><path d="M185 45 q10 10 8 30" stroke="#4a90d9" stroke-width="4" fill="none"/><path d="M175 75 h30 l-4 25 h-22z" fill="#e56b6f" stroke="#7a2e30" stroke-width="2"/></svg>`;
const GO_TOY_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140"><rect width="200" height="140" fill="#fff"/><rect x="40" y="50" width="120" height="70" rx="14" fill="#8fa3bf" stroke="#3b4a63" stroke-width="3"/><circle cx="100" cy="85" r="26" fill="#e05252" stroke="#8a2a2a" stroke-width="4"/><circle cx="100" cy="30" r="14" fill="#fff59d" stroke="#f9a825" stroke-width="3"/><path d="M100 8 v8 M80 14 l5 6 M120 14 l-5 6" stroke="#f9a825" stroke-width="3"/><circle cx="60" cy="70" r="5" fill="#333"/><circle cx="140" cy="70" r="5" fill="#333"/></svg>`;
const ROUTINE_STRIP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 90"><rect width="230" height="90" fill="#fff"/><rect x="10" y="10" width="210" height="70" rx="10" fill="#f5f5f5" stroke="#666" stroke-width="2"/><g stroke="#666" stroke-width="2" stroke-dasharray="6 4" fill="#fff"><rect x="22" y="20" width="86" height="50" rx="6"/><rect x="122" y="20" width="86" height="50" rx="6"/></g><g font-family="sans-serif" font-size="12" text-anchor="middle" fill="#444"><text x="65" y="50">first</text><text x="165" y="50">then</text></g></svg>`;

const assets: Asset[] = [
  { id: "drum-and-bell", kind: "inline_svg", src: DRUM_BELL_SVG, alt: "A yellow hand drum and a blue bell side by side." },
  { id: "action-cards", kind: "inline_svg", src: ACTION_CARDS_SVG, alt: "Two picture cards: a drum with a tapping stick, and a bell with shake marks." },
  { id: "cup-pour-cards", kind: "inline_svg", src: CUP_POUR_SVG, alt: "Two picture cards: a red cup on its own, and a jug pouring water into a red cup." },
  { id: "go-toy", kind: "inline_svg", src: GO_TOY_SVG, alt: "A grey toy with two eyes, a big red button in the middle and a yellow light on top." },
  { id: "first-then-strip", kind: "inline_svg", src: ROUTINE_STRIP_SVG, alt: "A strip with two empty dashed boxes labelled first and then." },
];

const play = preKPlayFactory({
  contextTag: "context:drum-bell-button",
  realObjects: "A real hand drum, a large wrist bell, big laminated cards, a small jug with a little water on a tray and a switch-adapted big-button toy are on the mat before each prompt",
});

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
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult reads every prompt aloud with the real drum, bell, cards and button toy on the mat while the screen mirrors them; the child answers by doing the action, placing a card, pressing the button, pointing or saying a word. Evidence is recorded on the observation ladder.",
      supports: ["adult-read prompts with real instruments and toys beside the screen", "doing the action accepted in place of spoken answers"],
    },
    SUPPORTED: {
      description: "One action, card or press at a time, with the adult modeling once before each new kind of task and then waiting; two cards never become three, and a model can be repeated on request.",
      supports: ["model-then-wait on every new task type", "one card or action at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Doing the action, pointing to a card or saying one word ('drum', 'bell', 'go') is a complete answer; the adult names the choices before the child responds and never asks for a sentence.",
      supports: ["single-word, action or pointing answers", "adult names each choice first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by doing the action, placing a card, pressing a button or switch, pointing, eye gaze or AAC; nothing requires speech, and the instruments, cards and toy stay in fixed places.",
      supports: ["eye gaze, reaching and switch presses recorded as pointing", "AAC buttons for drum, bell, cup, pour and go"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs the routine with a large drum, a wrist bell, a switch-adapted toy and big cards; the screen only mirrors the mat. The learner's action, reach, gaze or press is the response, made with whatever access method is their own; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available.",
      supports: ["large drum, wrist bell, big cards and switch-adapted toy laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "coding-prek-orient", title: "Welcome to drum, bell and the go button",
      skillId: copyPattern, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:drum-bell-button"],
      assetRefs: ["drum-and-bell", "go-toy"],
      prompt: "A drum, a bell and a toy with a big button. Adult: this first lesson only watches what the child already does. Set out the drum, the bell, the two cup cards and the button toy. Watch for three things: does the child copy two actions in the order you showed, do what two picture cards show in order, and press the button on purpose and look at what happened? Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: set out the drum, bell, cards and button toy. Say 'drum, bell, go'. Today we only watch what the child already does.",
      "Adult: 'Drum. Bell. Go button.' Set things out and watch.",
      "Adult: place the drum, bell and toy within reach and let the child look, reach or press. Nothing to answer yet.",
      "Set the large drum, the wrist bell and the switch-adapted toy on the mat and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · copy two actions in order ──
    play({
      id: "coding-prek-copy-instruction", title: "Tap the drum, then shake the bell",
      skillId: copyPattern, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["drum-and-bell", "action-cards"],
      prompt: "Adult: put the drum on the left and the bell on the right. 'Watch me.' Tap the drum once: 'Drum.' Shake the bell once: 'Bell.' Lay the drum card, then the bell card, left to right. 'Drum, then bell. Same order every time.' Do it once more, slowly, pointing at each card as you do the action. Then say: 'Your turn soon.'",
    }, [
      "Adult: tap the drum, 'drum'. Shake the bell, 'bell'. Lay the two cards in order. 'Drum, then bell.' Again slowly.",
      "Adult: tap. 'Drum.' Shake. 'Bell.' Cards in order.",
      "Adult: do the two actions slowly and lay the two cards left to right, pointing from action to card. No words needed from the child.",
      "Set the large drum and the wrist bell on the mat. Tap the drum, shake the bell, lay the big cards in order. Offer your hands for the learner's to rest on during a second round. The learner watches, reaches or passes.",
    ]),
    play({
      id: "coding-prek-copy-guided", title: "Which did I do first?",
      skillId: copyPattern, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["action-cards"],
      prompt: "Adult: do the pattern once more: tap the drum, shake the bell. Then ask: 'Which did I do first?' and hold up both cards. The child taps the drum card, points to the drum or taps the drum itself.",
      choices: preKChoices(["Tap the drum", "Shake the bell"], 0),
    }, [
      "Adult: drum then bell. 'Which did I do first?' Hold up both cards.",
      "Adult: drum, bell. 'First?' Cards up.",
      "Adult: do the pattern, then hold the two cards in fixed places and wait for a reach, gaze or AAC 'drum'.",
      "Do the pattern on the large drum and bell, then set the two big cards within reach. Record the reach or gaze before naming a card.",
    ]),
    play({
      id: "coding-prek-copy-independent", title: "Your turn: same order",
      skillId: copyPattern, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["drum-and-bell", "first-then-strip"],
      prompt: "Adult: show the pattern once (tap drum, shake bell) and then say only: 'Your turn.' Wait. The child does both actions or places the two cards on the first-then strip in that order. Record independent if the order matches with no cue; prompted if you had to point to the drum first.",
      choices: [
        { id: "copy-drum", label: "Drum card", value: "first", correct: true },
        { id: "copy-bell", label: "Bell card", value: "then", correct: true },
      ],
    }, [
      "Adult: show the pattern once. 'Your turn.' Wait. Point to the drum only if needed and record prompted.",
      "Adult: drum, bell. 'Your turn.' Wait.",
      "Adult: instruments and cards within reach; the child does the actions, places the cards, or points card-then-box for you to move.",
      "Show the pattern on the large instruments and set them in reach with the cards. The learner acts, places, hands over or passes; record the level before guiding. Any two actions the learner can make count.",
    ]),
    play({
      id: "coding-prek-copy-independent-next", title: "After the drum comes...",
      skillId: copyPattern, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["action-cards"],
      prompt: "Adult: tap the drum once yourself and stop. Say only: 'What comes next?' Record independent if the child shakes the bell or indicates the bell card with no cue.",
      choices: preKChoices(["Shake the bell", "Tap the drum again"], 0),
    }, [
      "Adult: tap the drum once and stop. 'What comes next?' Wait.",
      "Adult: tap. 'Next?' Wait.",
      "Adult: tap the drum, then hold the bell and the drum in fixed places; wait for a reach, gaze or button press.",
      "Tap the large drum once and wait with the wrist bell in reach. Record the reach, shake or gaze before any help.",
    ]),
    play({
      id: "coding-prek-copy-formative", title: "Same order, twice",
      skillId: copyPattern, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["drum-and-bell"],
      prompt: "Adult: show the pattern once, say 'your turn', then 'again'. If the child does drum then bell both times, the next step is two picture cards for a real routine. If the order flips or only one action happens, more copy play with one action comes next. Record the observation level.",
      choices: preKChoices(["Drum then bell, both times", "Bell then drum", "Only the drum"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("copies a two-action sequence in order and repeats it", "Performs or directs both actions in the modelled order, twice, after a single model and 'your turn' alone", "Performs the order after the adult points to the first instrument."),
          preKAccuracyCriterion("same-order", "Both actions happen in the modelled order on both performances.", "One action only, or a different order both times.", "The right order once of two.", "The right order both times."),
        ],
      },
    }, [
      "Adult: show once. 'Your turn.' Then 'again'. Watch the order both times.",
      "Adult: show. 'Your turn.' 'Again.' Watch.",
      "Adult: instruments in fixed places; watch for two actions, or two card placements, in order, twice.",
      "Show the pattern once on the large instruments and wait, twice. Record the order each time before any help. Not observed is a valid record.",
    ]),
    play({
      id: "coding-prek-copy-reteach", title: "One action, then add one",
      skillId: copyPattern, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["drum-and-bell"],
      prompt: "Adult: if two actions blur, start with one. Tap the drum: 'Drum. Your turn.' Wait for the tap. 'Yes! Drum.' Now add the bell: 'Drum... bell. Your turn.' Rest your hand on the drum, then move it to the bell as a path for the eyes to follow. One action that works, then one more. Then try the pattern again without the hand path.",
    }, [
      "Adult: one action first: tap the drum, 'your turn'. Then add the bell with your hand as a path. Then try without the path.",
      "Adult: drum. 'Your turn.' Then drum, bell. Hand path. Then no path.",
      "Adult: tap the drum and wait, then tap the drum and move your hand to the bell slowly. The child watches, taps or reaches.",
      "Tap the large drum and offer it to the learner's hand. Then tap the drum and slide your hand to the bell, guiding hand-under-hand if they reach. Record watching or joining.",
    ]),
    play({
      id: "coding-prek-copy-transfer", title: "Stir the spoon, then tap the pot",
      skillId: copyPattern, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:play-kitchen"],
      assetRefs: ["first-then-strip"],
      prompt: "Adult, at the play kitchen: stir a spoon in a pot, then tap the pot lid. Say 'your turn'. The child does both in the same order, or points to which came first.",
      choices: preKChoices(["Stir the spoon, then tap the pot", "Tap the pot, then stir"], 0),
    }, [
      "Adult: stir, then tap the lid. 'Your turn.' Wait.",
      "Adult: stir, tap. 'Your turn.' Wait.",
      "Adult: spoon and pot in fixed places; wait for two actions in order or a point to which came first.",
      "Stir a big spoon in a pot and tap the lid, then set them in the learner's reach and wait. Record the actions or reach before helping.",
    ]),
    play({
      id: "coding-prek-copy-summative", title: "Two new patterns",
      skillId: copyPattern, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["drum-and-bell", "first-then-strip"],
      prompt: "Adult: two new two-action patterns (bell then drum; clap then drum), each shown once with 'your turn' and then 'again'. Record the observation level for the set; both patterns copied in order on both tries, with no cue, is the skill demonstrated.",
      choices: [
        { id: "sum-bell", label: "Bell card", value: "first", correct: true },
        { id: "sum-drum", label: "Drum card", value: "then", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("copies two new two-action patterns in order", "Performs or directs both actions in the modelled order, twice, for both new patterns after a single model each", "Performs the order after the adult points to the first action."),
          preKAccuracyCriterion("two-patterns", "Each pattern is copied in order on both tries.", "Neither pattern copied in order.", "One pattern copied in order on both tries.", "Both patterns copied in order on both tries."),
        ],
      },
    }, [
      "Adult: bell then drum, 'your turn', 'again'. Then clap then drum. Point to the first action only if needed and record prompted.",
      "Adult: show. 'Your turn.' 'Again.' Two patterns.",
      "Adult: instruments and cards in fixed places; actions, card placements or pointing card-then-box all count.",
      "Two new patterns on the large instruments, each shown once. Wait, record the order each time before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · follow two picture cards ──
    play({
      id: "coding-prek-cards-instruction", title: "Get the cup, then pour",
      skillId: twoCards, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["cup-pour-cards", "first-then-strip"],
      prompt: "Adult: put the cup card in the first box and the pour card in the then box. Touch the cup card: 'Get the cup.' Pick up the cup. Touch the pour card: 'Pour.' Pour a little water from the jug into the cup on the tray. 'Card one, card two. The cards tell me what to do and when.' Empty the cup and say: 'Your turn soon.'",
    }, [
      "Adult: cup card first, pour card then. Touch, 'get the cup', get it. Touch, 'pour', pour a little. 'The cards tell me what and when.'",
      "Adult: touch. 'Cup.' Get it. Touch. 'Pour.' Pour.",
      "Adult: touch each card and do its action slowly, pointing from card to action. No words needed from the child.",
      "Lay the two big cards on the strip, touch the first, pick up the cup, touch the second, pour a little water on the tray. Offer the cup to the learner's hands during a second round. The learner watches, reaches or passes.",
    ]),
    play({
      id: "coding-prek-cards-guided", title: "Which card do we do first?",
      skillId: twoCards, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["cup-pour-cards"],
      prompt: "Adult: point along the two cards left to right and ask: 'Which card do we do first?' The child taps the cup card, points to it or picks up the cup.",
      choices: preKChoices(["Get the cup", "Pour the water"], 0),
    }, [
      "Adult: finger along the two cards. 'Which do we do first?' Wait.",
      "Adult: two cards. 'First?' Wait.",
      "Adult: hold the two cards in fixed places and wait for a reach, gaze or AAC 'cup'.",
      "Set the two big cards within reach, run a finger along them and wait. Record the reach or gaze before naming a card.",
    ]),
    play({
      id: "coding-prek-cards-independent", title: "Do what the cards say",
      skillId: twoCards, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["cup-pour-cards", "first-then-strip"],
      prompt: "Adult: cards on the strip, cup and jug on the tray. Say only: 'Do what the cards say.' Wait. The child does each step in order, turning each card to its done side or moving it to the done spot. Record independent if both steps happen in order with the cards alone; prompted if you had to point to the next card.",
      choices: [
        { id: "step-cup", label: "Get the cup", value: "done-1", correct: true },
        { id: "step-pour", label: "Pour", value: "done-2", correct: true },
      ],
    }, [
      "Adult: cards on the strip, cup and jug out. 'Do what the cards say.' Wait. Point to the next card only if needed and record prompted.",
      "Adult: cards. 'Do them.' Wait.",
      "Adult: cards, cup and jug within reach; the child does the steps, or points card-then-item for you to carry out.",
      "Set the big cards, the cup and a small jug on the tray within reach and wait. The learner acts, directs or passes; record the level before guiding. Water stays small and on the tray.",
    ]),
    play({
      id: "coding-prek-cards-formative", title: "Cup first, then pour?",
      skillId: twoCards, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["cup-pour-cards"],
      prompt: "Adult: watch one run of the two cards. If the cup was taken and then the water poured, the next step is three cards for hand washing. If pouring came first or only one step happened, more two-card play with a favorite routine comes next. Record the observation level.",
      choices: preKChoices(["Got the cup, then poured", "Poured before getting the cup", "Did one step only"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("follows two picture cards in order", "Does or directs both pictured steps in order with the cards alone", "Does the steps after the adult points to the next card."),
          preKAccuracyCriterion("two-steps-in-order", "Both steps happen, in the order the cards show.", "No step, or one step only.", "Both steps, out of order.", "Both steps in order."),
        ],
      },
    }, [
      "Adult: watch one run. Cup first? Then pour?",
      "Adult: watch. Cup? Pour?",
      "Adult: cards, cup and jug in fixed places; watch for the two steps in order, done or directed.",
      "Set the cards, cup and jug within reach and wait. Record the steps and their order before any help. Not observed is a valid record.",
    ]),
    play({
      id: "coding-prek-cards-reteach", title: "Flip the card when it is done",
      skillId: twoCards, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["cup-pour-cards", "first-then-strip"],
      prompt: "Adult: if the second card gets skipped, flip each card face down the moment its step is done. Get the cup: flip. 'Done!' Now only the pour card is showing. 'What is left? Pour!' One card showing at a time keeps the next step obvious. Then try again with both cards face up.",
    }, [
      "Adult: get the cup, flip its card, 'done!'. Only the pour card shows: 'pour!'. Then try with both face up.",
      "Adult: cup. Flip. 'Done.' Pour card. 'Pour.' Then both up.",
      "Adult: do the first step and flip its card with a clear gesture, then point to the one left. The child watches, flips or points.",
      "Do the first step with the big cards and flip the card over with a big gesture, then touch the one left. Guide a flip hand-under-hand if the learner reaches. Record watching or joining.",
    ]),
    play({
      id: "coding-prek-cards-transfer", title: "Get the can, then water the plant",
      skillId: twoCards, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:garden"],
      assetRefs: ["first-then-strip"],
      prompt: "Adult, at the plant: two new cards, watering can and plant. Say only: 'Do what the cards say.' The child gets the can, then waters the plant, or matches each card to its done spot in order.",
      choices: [
        { id: "garden-can", label: "Get the can", value: "First done spot", correct: true },
        { id: "garden-water", label: "Water the plant", value: "Then done spot", correct: true },
      ],
    }, [
      "Adult: can card, plant card. 'Do what the cards say.' Wait; point to the next card only if needed.",
      "Adult: two cards. 'Do them.' Wait.",
      "Adult: cards, can and plant in fixed places; doing the steps or pointing card-then-item counts.",
      "Set the two big cards and a small watering can within reach of the plant and wait. Record the steps or directions before helping.",
    ]),
    play({
      id: "coding-prek-cards-summative", title: "Two routines, two cards each",
      skillId: twoCards, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["cup-pour-cards", "first-then-strip"],
      prompt: "Adult: two familiar two-card routines (cup then pour; bowl then spoon), each with only 'do what the cards say'. Wait each time and record the observation level for the set; both routines done in order with the cards alone is the skill demonstrated.",
      choices: [
        { id: "sum-bowl", label: "Get the bowl", value: "done-1", correct: true },
        { id: "sum-spoon", label: "Put in the spoon", value: "done-2", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("follows two two-card routines in order", "Does or directs both steps in order for both routines with the cards alone", "Does the steps after the adult points to the next card."),
          preKAccuracyCriterion("two-routines", "Each routine's steps happen in the order the cards show.", "Neither routine in order.", "One routine in order.", "Both routines in order."),
        ],
      },
    }, [
      "Adult: cup then pour; bowl then spoon. 'Do what the cards say.' Wait; point to the next card only if needed and record prompted.",
      "Adult: cards. 'Do them.' Two routines.",
      "Adult: cards and items in fixed places; doing the steps or pointing card-then-item counts.",
      "Two routines with big cards and real items on the tray. Wait, record the order each time before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · make the toy go ──
    play({
      id: "coding-prek-go-instruction", title: "Press the button, watch the light",
      skillId: goButton, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["go-toy"],
      prompt: "Adult: put the button toy in front of you. 'Watch.' Press the big red button and look up at the light: 'It lit up! It sang!' Wait for it to stop. 'I press, it goes. I press again...' Press. '...it goes again!' Point from the button to the light. Say: 'The button makes it go. Your hand, your foot or your switch can press it.'",
    }, [
      "Adult: press the button, look at the light: 'it lit up!'. Wait. Press again: 'again!'. 'The button makes it go.'",
      "Adult: press. 'Go!' Press. 'Again!'",
      "Adult: press the button slowly and look at the light with a big face, twice, pointing from button to light. No words needed from the child.",
      "Set the switch-adapted toy on the mat. Press the big button, look at the light, wait, press again. Offer the switch at the learner's own access point (hand, head, foot). The learner watches, reaches or passes.",
    ]),
    play({
      id: "coding-prek-go-guided", title: "Where do I press?",
      skillId: goButton, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["go-toy"],
      prompt: "Adult: hold the toy still and ask: 'Where do I press to make it go?' Tap near the button as you ask. The child taps the button on the screen, points to the real button or presses it.",
      choices: preKChoices(["The big red button", "The light on top"], 0),
    }, [
      "Adult: toy still. 'Where do I press?' Tap near the button.",
      "Adult: 'Press where?' Tap near the button.",
      "Adult: hold the toy steady and wait for a reach, gaze or switch press toward the button.",
      "Hold the switch-adapted toy steady within reach of the learner's access point and wait. Record the reach, gaze or press before guiding.",
    ]),
    play({
      id: "coding-prek-go-independent", title: "Make it go",
      skillId: goButton, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["go-toy"],
      prompt: "Adult: put the toy within reach and say only: 'Make it go.' Wait. Record independent if the child presses the button on purpose and looks toward the light or reacts to the song, then presses again, with no cue; prompted if you had to tap the button first.",
      choices: preKChoices(["Big red button", "Toy's eyes"], 0),
    }, [
      "Adult: toy in reach. 'Make it go.' Wait. Tap the button yourself only if needed and record prompted.",
      "Adult: toy. 'Go.' Wait.",
      "Adult: toy or switch in reach; wait for a press and a look toward the light, then another press.",
      "Set the switch at the learner's access point and wait. Record the press, the look and the repeat before any help; hand-over-hand pressing is partner-assisted.",
    ]),
    play({
      id: "coding-prek-go-formative", title: "Press, look, press again",
      skillId: goButton, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["go-toy"],
      prompt: "Adult: watch two presses. If the child presses, looks at or reacts to the effect, and presses again, the next step is finding the go part on other toys. If the child presses once and looks away, or does not press, more cause-and-effect play with a favorite toy comes next. Record the observation level.",
      choices: preKChoices(["Pressed and looked at the light, twice", "Pressed once and looked away", "Did not press today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("presses a button or switch on purpose and attends to the effect", "Makes two purposeful presses each followed by looking toward or reacting to the effect, after 'make it go' alone", "Presses after the adult taps the button."),
          preKAccuracyCriterion("press-and-look", "Each press is followed by attention to what the toy did.", "No press, or presses with no attention to the effect.", "One press followed by attention.", "Two presses each followed by attention."),
        ],
      },
    }, [
      "Adult: watch two presses. Press, look at the light, press again?",
      "Adult: watch. Press? Look? Again?",
      "Adult: toy or switch in reach; watch for a press, a look, and a second press.",
      "Set the switch at the learner's access point and wait. Record presses and attention before any help. Not observed is a valid record.",
    ]),
    play({
      id: "coding-prek-go-reteach", title: "Bubbles from a button",
      skillId: goButton, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["go-toy"],
      prompt: "Adult: if the light is not exciting, change the effect to something the child loves. Plug the switch into a bubble machine or a fan. Press: bubbles! Stop. Hold the switch near the child's hand and wait. The bigger the wanted effect, the clearer the press-makes-it-go idea. Then go back to the button toy.",
    }, [
      "Adult: switch into a bubble machine. Press: bubbles! Hold the switch near the child's hand and wait. Then back to the button toy.",
      "Adult: switch. Bubbles! Wait. Then the toy.",
      "Adult: press the switch for bubbles with a big face, then hold it within reach and wait. The child watches or presses.",
      "Connect the switch to a bubble machine, press once, then place the switch at the learner's access point and wait. Record watching, reaching or pressing; nothing is scored.",
    ]),
    play({
      id: "coding-prek-go-transfer", title: "The lamp switch",
      skillId: goButton, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-lamp"],
      assetRefs: ["go-toy"],
      prompt: "Adult, at home with a safe touch lamp or big rocker switch: 'Make the light go.' The child presses on purpose and looks at the lamp, then presses again.",
      choices: preKChoices(["The switch", "The lampshade"], 0),
    }, [
      "Adult: touch lamp. 'Make the light go.' Wait. Tap the switch only if needed.",
      "Adult: lamp. 'Go.' Wait.",
      "Adult: switch within reach; wait for a press and a look at the lamp.",
      "Place a large safe rocker switch within the learner's access and wait. Record the press and the look before helping.",
    ]),
    play({
      id: "coding-prek-go-summative", title: "Three toys that go",
      skillId: goButton, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["go-toy", "drum-and-bell"],
      prompt: "Adult: three different cause-and-effect toys in turn (button toy, pull-string toy, switch-adapted spinner), each with only 'make it go'. Wait each time and record the observation level for the set; two of three toys activated on purpose with attention to the effect and a repeat, with no cue, is the skill demonstrated.",
      choices: preKChoices(["The button", "The wheel"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("activates three cause-and-effect toys on purpose", "Activates at least two of three toys with a purposeful press or pull, attends to the effect and repeats, after 'make it go' alone", "Activates after the adult taps the control."),
          preKAccuracyCriterion("three-toys", "Each toy is activated on purpose with attention to the effect and a repeat.", "No toy activated on purpose.", "One of three activated with attention and a repeat.", "Two or three of three activated with attention and a repeat."),
        ],
      },
    }, [
      "Adult: three toys, one at a time. 'Make it go.' Wait; tap the control only if needed and record prompted.",
      "Adult: toy. 'Go.' Three times.",
      "Adult: each toy or its switch in reach in turn; wait for a press, a look and a repeat.",
      "Three switch-adapted toys at the learner's access point, one at a time. Wait, record the level for each before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const codingPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [copyPattern, twoCards, goButton],
  "K12-5 B09: first PRE_K-labelled Pixel pack. Teaches copying a two-action sequence, following two picture cards in order and activating a cause-and-effect toy on purpose through the Drum, Bell and the Go Button play routine, unplugged and switch-accessible, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring. Anchored on the draft k12w5-prek-coding graph; early-childhood specialist review pending.",
);
