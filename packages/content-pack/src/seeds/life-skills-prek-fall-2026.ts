/**
 * Life skills, PreK — Fall 2026 (K12-5 B09, Compass).
 *
 * First PRE_K-labelled Compass life-skills pack, on the draft
 * `k12w5-prek-life` repair graph (early-childhood specialist review
 * pending). One play routine, Snack Time Helpers: two real items to choose
 * from, a wanted item in sight but out of reach with its picture card and
 * an AAC "want" button, and a first-then board (first the puzzle piece,
 * then the music).
 *
 *   1. aivo.life.prek.choose-between-two — choose one of two by pointing,
 *      reaching or looking;
 *   2. aivo.life.prek.request-preferred-item — ask for a wanted item by
 *      reaching, pointing, giving a picture or pressing a button;
 *   3. aivo.life.prek.first-then-board — finish the first pictured activity
 *      and then start the second.
 *
 * Which item a child chooses is never scored; every request is honoured at
 * once; the "then" activity is never withheld to override distress or an
 * unmet access need. Checks are observations on the PreK ladder (see
 * prek-shared.ts). Nothing is timed.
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

const chooseTwo = "aivo.life.prek.choose-between-two";
const request = "aivo.life.prek.request-preferred-item";
const firstThen = "aivo.life.prek.first-then-board";

const TWO_ITEMS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect width="240" height="120" fill="#fff"/><rect x="40" y="40" width="40" height="60" rx="6" fill="#4a90d9" stroke="#1f4e85" stroke-width="2"/><rect x="50" y="28" width="20" height="14" fill="#1f4e85"/><circle cx="95" cy="40" r="8" fill="none" stroke="#90caf9" stroke-width="2"/><circle cx="110" cy="25" r="5" fill="none" stroke="#90caf9" stroke-width="2"/><circle cx="170" cy="70" r="30" fill="#e05252" stroke="#8a2a2a" stroke-width="3"/><path d="M145 62 q25 16 50 0" stroke="#8a2a2a" stroke-width="3" fill="none"/></svg>`;
const SHELF_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150"><rect width="240" height="150" fill="#fff"/><rect x="20" y="30" width="200" height="10" fill="#8d6e63"/><circle cx="120" cy="18" r="12" fill="#a1887f"/><circle cx="110" cy="8" r="5" fill="#8d6e63"/><circle cx="130" cy="8" r="5" fill="#8d6e63"/><circle cx="60" cy="110" r="16" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><rect x="46" y="128" width="28" height="22" rx="6" fill="#2e8b57"/><path d="M74 118 l30 -50" stroke="#fcd7a1" stroke-width="6" stroke-linecap="round"/><rect x="160" y="90" width="50" height="40" rx="6" fill="#fff" stroke="#333" stroke-width="2"/><circle cx="185" cy="108" r="9" fill="#a1887f"/></svg>`;
const PICTURE_EXCHANGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect width="240" height="120" fill="#fff"/><path d="M20 100 v-35 q0 -8 8 -8 q8 0 8 8 v-15 q0 -8 8 -8 q8 0 8 8 v-8 q0 -8 8 -8 q8 0 8 8 v12 q0 -8 8 -8 q8 0 8 8 v36 q0 16 -16 16 h-24 q-16 0 -16 -16z" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><rect x="95" y="40" width="50" height="40" rx="5" fill="#fff" stroke="#333" stroke-width="2"/><circle cx="120" cy="60" r="12" fill="#e05252"/><path d="M150 60 h40" stroke="#333" stroke-width="3"/><path d="M185 52 l10 8 l-10 8" stroke="#333" stroke-width="3" fill="none"/><path d="M200 100 v-35 q0 -8 8 -8 q8 0 8 8 v10 q0 16 -16 16z" fill="#e8c39e" stroke="#b18a63" stroke-width="2"/></svg>`;
const FIRST_THEN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 120"><rect width="260" height="120" fill="#fff"/><rect x="10" y="10" width="240" height="100" rx="10" fill="#fffde7" stroke="#8a7a4a" stroke-width="3"/><rect x="25" y="30" width="90" height="65" rx="6" fill="#fff" stroke="#333" stroke-width="2"/><path d="M50 60 h20 v-10 a8 8 0 0 1 16 0 v10 h14 v30 h-50z" fill="#66bb6a" stroke="#2e7d32" stroke-width="2"/><rect x="145" y="30" width="90" height="65" rx="6" fill="#fff" stroke="#333" stroke-width="2"/><path d="M175 75 v-28 l25 -6 v28" stroke="#7b1fa2" stroke-width="3" fill="none"/><circle cx="170" cy="77" r="6" fill="#7b1fa2"/><circle cx="195" cy="71" r="6" fill="#7b1fa2"/><g font-family="sans-serif" font-size="11" text-anchor="middle" fill="#444"><text x="70" y="24">first</text><text x="190" y="24">then</text></g></svg>`;
const WANT_BUTTON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 110"><rect width="140" height="110" fill="#fff"/><rect x="20" y="15" width="100" height="80" rx="12" fill="#fff" stroke="#e0a800" stroke-width="4"/><path d="M70 30 v30 M55 45 h30" stroke="#e0a800" stroke-width="8" stroke-linecap="round"/><text x="70" y="85" font-family="sans-serif" font-size="14" text-anchor="middle" fill="#333">WANT</text></svg>`;

const assets: Asset[] = [
  { id: "two-items", kind: "inline_svg", src: TWO_ITEMS_SVG, alt: "Two toys to choose from: a bottle of bubbles with floating bubbles, and a red ball." },
  { id: "high-shelf", kind: "inline_svg", src: SHELF_SVG, alt: "A teddy on a high shelf, a child below reaching up toward it, and a picture card of the teddy on the table." },
  { id: "picture-exchange", kind: "inline_svg", src: PICTURE_EXCHANGE_SVG, alt: "A child's hand holding a picture card of a red ball, with an arrow pointing to an adult's open hand." },
  { id: "first-then-board", kind: "inline_svg", src: FIRST_THEN_SVG, alt: "A first-then board: a green puzzle piece in the first box and purple music notes in the then box." },
  { id: "want-button", kind: "inline_svg", src: WANT_BUTTON_SVG, alt: "A large AAC button with a plus sign labelled WANT." },
];

const play = preKPlayFactory({
  contextTag: "context:snack-time-helpers",
  realObjects: "Two real items, a wanted item on a visible shelf, a large laminated picture card, an AAC want button and a cloth first-then board are in place before each prompt",
});

const draft: Omit<ContentPack, "review"> = {
  id: "life-skills-prek-fall-2026",
  title: "Life Skills · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "life_skills",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-life"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult runs real choices, requests and first-then routines with real items while the screen mirrors them; the child answers by pointing, reaching, giving a picture, pressing a button or saying a word. Evidence is recorded on the observation ladder; which item is chosen is never scored and every request is honoured at once.",
      supports: ["adult-run real routines with items beside the screen", "reaching, pointing and picture exchange accepted in place of spoken requests"],
    },
    SUPPORTED: {
      description: "One choice, one request or one first-then at a time, with the adult modeling once before each new kind of task and then waiting; items are brought closer in turn when needed and a routine can be replayed on request.",
      supports: ["model-then-wait on every new task type", "items offered one at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Pointing, reaching, giving a picture or saying one word ('this', 'want', 'more') is a complete answer; the adult names the choices before the child responds and never asks for a sentence.",
      supports: ["single-word, pointing or picture-exchange answers", "adult names each choice first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by pointing, eye gaze, reaching, giving a picture card or pressing the want button on AAC; nothing requires speech, and the items, cards and board stay in fixed places.",
      supports: ["eye gaze and reaching recorded as choosing and asking", "AAC want button and picture cards for every wanted item"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs the routines with real items in the learner's view and the screen only mirrors the table. A reach, gaze, lean, hand-over of a card or press is the response and is honoured at once; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available. The then activity is never withheld to override distress.",
      supports: ["real items, large card and big want button in place before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "life-skills-prek-orient", title: "Welcome, snack time helpers",
      skillId: chooseTwo, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:snack-time-helpers"],
      assetRefs: ["two-items", "first-then-board"],
      prompt: "Choosing, asking and first-then at snack time. Adult: this first lesson only watches what the child already does. Offer two real items, put a favorite on a shelf the child can see, and set out the first-then board. Watch for three things: does the child choose one of two, ask for the wanted item in any way, and finish the first thing on the board then move to the second? Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: two items out, a favorite on the shelf, the first-then board ready. Say 'snack time helpers'. Today we only watch what the child already does.",
      "Adult: 'Two things. Shelf. First, then.' Set out and watch.",
      "Adult: place the two items, the shelf item and the board within view and let the child look, reach or touch. Nothing to answer yet.",
      "Set two real items, the wanted item on the shelf in view and the cloth board on the mat and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · choose one of two ──
    play({
      id: "life-skills-prek-choose-instruction", title: "Bubbles or ball: I choose",
      skillId: chooseTwo, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["two-items"],
      prompt: "Adult: hold the bubbles in one hand and the ball in the other, both where the child can see. 'Bubbles... or ball?' Look at each as you name it. Reach for the bubbles: 'I choose bubbles!' Blow one. Say: 'Choosing means I show which one I want: I can reach, I can point, I can look at it. Then I get it right away.'",
    }, [
      "Adult: bubbles in one hand, ball in the other. 'Bubbles or ball?' Reach for the bubbles: 'I choose bubbles!'. 'Reach, point or look. Then you get it.'",
      "Adult: 'Bubbles? Ball?' Reach. 'Bubbles!' Blow.",
      "Adult: hold both items up, look at each, then reach for one with a clear gesture and use it. No words needed from the child.",
      "Hold the two real items in the learner's view, look at each, reach for one with a big gesture and use it. Repeat once. The learner watches, reaches or passes.",
    ]),
    play({
      id: "life-skills-prek-choose-guided", title: "Which one do you want?",
      skillId: chooseTwo, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["two-items"],
      prompt: "Adult: hold up the bubbles and the ball in turn, naming each. 'Which one do you want?' The child reaches, points, looks or taps one. Either choice is right; give it straight away.",
      choices: [
        { id: "want-bubbles", label: "Bubbles", correct: true },
        { id: "want-ball", label: "Ball", correct: true },
      ],
    }, [
      "Adult: hold up each one and name it. 'Which one do you want?' Give the chosen one at once.",
      "Adult: 'Bubbles? Ball? Which?' Give it.",
      "Adult: hold both items steady in fixed places and wait for a reach, gaze or AAC 'this'. Give it at once.",
      "Offer the two real items within reach, bringing each a little closer in turn, and wait. Record the reach or gaze, then give that item at once.",
    ]),
    play({
      id: "life-skills-prek-choose-independent", title: "Choose one",
      skillId: chooseTwo, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["two-items"],
      prompt: "Adult: set out the bubbles and the ball and say only: 'Choose one.' Wait. Record independent if the child indicates one by pointing, reaching or eye gaze with no cue; prompted if you had to bring each item closer in turn. Give the chosen item immediately; which one is chosen is never scored.",
      choices: [
        { id: "choose-bubbles", label: "Bubbles", correct: true },
        { id: "choose-ball", label: "Ball", correct: true },
      ],
    }, [
      "Adult: bubbles and ball out. 'Choose one.' Wait. Bring each closer in turn only if needed and record prompted.",
      "Adult: two things. 'Choose.' Wait.",
      "Adult: both items in fixed places; wait for a reach, gaze or button press, then give that one.",
      "Set the two real items in reach and wait. Record the reach, lean or gaze first, then give that item at once.",
    ]),
    play({
      id: "life-skills-prek-choose-formative", title: "A clear choice?",
      skillId: chooseTwo, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["two-items"],
      prompt: "Adult: four two-item offers across snack and play. If the child makes a clear choice on three of four with no cue, the next step is asking for a wanted item that is out of reach. If choices come only when each item is brought closer, more two-choice play with very different items comes next. Record the observation level.",
      choices: preKChoices(["Pointed, reached or looked at one with no cue", "Chose after each item was brought closer", "Did not choose today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("chooses one of two real items", "Indicates one of two items by pointing, reaching or eye gaze on three of four offers with no cue", "Chooses after the adult brings each item closer in turn."),
          preKAccuracyCriterion("clear-choice", "The choice is clear enough to act on at once.", "No choice indicated on any offer.", "A clear choice on one or two of four offers.", "A clear choice on three or four of four offers."),
        ],
      },
    }, [
      "Adult: four two-item offers today. A clear choice on three of four with no cue?",
      "Adult: 'Choose one.' Four times. Watch.",
      "Adult: four offers with items in fixed places; reaches, gazes or button presses count.",
      "Four offers of two real items in reach. Record the reach, lean or gaze each time before any help and give the item at once. Not observed is a valid record.",
    ]),
    play({
      id: "life-skills-prek-choose-reteach", title: "A favorite and a nothing",
      skillId: chooseTwo, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["two-items"],
      prompt: "Adult: if no choice shows, make one item a clear favorite and the other a plain sock. 'Bubbles... or sock?' Wait. Any reach or look toward the bubbles is a choice; blow them at once. A choice between a wanted thing and a nothing is easy to show. Bring the two items closer in appeal over several days.",
    }, [
      "Adult: favorite bubbles and a plain sock. 'Bubbles or sock?' Wait. Any reach or look at the bubbles: blow them at once. Closer choices later.",
      "Adult: 'Bubbles? Sock?' Wait. Blow.",
      "Adult: hold the favorite and a sock, wait, honour any reach or look at once. The child watches or reaches.",
      "Offer the favorite and a sock within reach and wait. Record the reach, lean or gaze, then use the favorite at once. Nothing is scored.",
    ]),
    play({
      id: "life-skills-prek-choose-transfer", title: "This book or that book",
      skillId: chooseTwo, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:bedtime-story"],
      assetRefs: ["two-items"],
      prompt: "Adult, at bedtime: hold up two books. 'Which one?' The child reaches, points or looks at one; read that one.",
      choices: [
        { id: "book-a", label: "First book", correct: true },
        { id: "book-b", label: "Second book", correct: true },
      ],
    }, [
      "Adult: two books. 'Which one?' Read the one chosen.",
      "Adult: 'This? That?' Read it.",
      "Adult: hold both books steady and wait for a reach, gaze or button press; read that one.",
      "Hold two thick-page books within reach and wait. Record the reach or gaze, then read that one.",
    ]),
    play({
      id: "life-skills-prek-choose-summative", title: "Three choices today",
      skillId: chooseTwo, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["two-items"],
      prompt: "Adult: three real two-item choices across the day (snack, toy, song), each with only 'choose one'. Record the observation level for the set; a clear choice on all three with no cue is the skill demonstrated. Which item is chosen is never scored.",
      choices: [
        { id: "sum-a", label: "First item", correct: true },
        { id: "sum-b", label: "Second item", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("chooses one of two across three real choices", "Indicates one item by pointing, reaching or eye gaze on all three offers with no cue", "Chooses after the adult brings each item closer in turn."),
          preKAccuracyCriterion("three-choices", "Each offer gets a clear choice to act on.", "No clear choice.", "One or two of three offers.", "All three offers."),
        ],
      },
    }, [
      "Adult: snack, toy, song, one choice each. 'Choose one.' Bring items closer only if needed and record prompted.",
      "Adult: 'Choose one.' Three times.",
      "Adult: three offers with items in fixed places; reaches, gazes or button presses count.",
      "Three real two-item offers across the day. Record the reach, lean or gaze each time before any help and give the item at once. Stop if the learner signals done.",
    ]),

    // ── Skill 2 · ask for what I want ──
    play({
      id: "life-skills-prek-ask-instruction", title: "Teddy is up high: how do I ask?",
      skillId: request, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["high-shelf", "picture-exchange", "want-button"],
      prompt: "Adult: put the teddy on the shelf in view. Look at it: 'I want teddy. How do I ask?' Point to it: 'I can point.' Pick up the teddy's picture card and put it in a helper's hand: 'I can give the picture.' Press the want button: 'I can press want.' The helper hands you the teddy at once. Say: 'When I ask, I get it. Pointing, a picture or the button all work.'",
    }, [
      "Adult: teddy on the shelf. 'I want teddy.' Point. Give the picture card. Press want. The helper hands it over. 'Point, picture or button: I ask, I get it.'",
      "Adult: teddy up high. Point. Picture. Button. Get it.",
      "Adult: look at the teddy, point, give the card, press the button, receive the teddy, with a clear gesture for each. No words needed from the child.",
      "Set the teddy on a shelf in the learner's view; point, hand the big picture card to a helper, press the big want button, receive the teddy. Offer the card to the learner's hand. The learner watches, reaches or passes.",
    ]),
    play({
      id: "life-skills-prek-ask-guided", title: "How can you ask for teddy?",
      skillId: request, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["high-shelf", "want-button"],
      prompt: "Adult: teddy on the shelf, picture card and want button on the table. Ask: 'How can you ask for teddy?' Hold up the card and the button as you ask. Any way is right: pointing, giving the card, signing or pressing; the child does one or taps a picture of one. Give the teddy at once.",
      choices: [
        { id: "ask-point", label: "Point to it", correct: true },
        { id: "ask-picture", label: "Give the picture", correct: true },
        { id: "ask-button", label: "Press the want button", correct: true },
      ],
    }, [
      "Adult: teddy up, card and button out. 'How can you ask?' Hold up the card and the button. Any way counts; give the teddy at once.",
      "Adult: teddy. 'Ask?' Card, button up.",
      "Adult: card and button in fixed places; a point, a card hand-over, a sign, a gaze at the card or a press all count. Give the teddy at once.",
      "Set the big card and the big button within reach with the teddy in view and wait. Record any directed request, then give the teddy at once.",
    ]),
    play({
      id: "life-skills-prek-ask-independent", title: "Ask for the teddy",
      skillId: request, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["high-shelf", "picture-exchange"],
      prompt: "Adult: teddy on the shelf in view, card and button on the table. Look at the child expectantly and say nothing. Record independent if the child points, gives the card, signs or presses the button with no cue; prompted if you had to hold up the card or touch the button. Reaching toward the shelf is recorded as not yet and is honoured anyway: the teddy comes down every time.",
      choices: [
        { id: "card-to-hand", label: "Teddy picture card", value: "adult's hand", correct: true },
        { id: "press-want", label: "Want button", value: "pressed", correct: true },
      ],
    }, [
      "Adult: teddy in view, card and button out. Look expectantly, say nothing. Hold up the card only if needed and record prompted. Teddy comes down every time.",
      "Adult: teddy up. Wait. Honour any ask.",
      "Adult: card and button in fixed places; a point, card hand-over, sign, gaze at the card or press counts. Teddy comes down every time.",
      "Set the teddy in view with the big card and button in reach and wait with an expectant pause. Record any directed request before modeling; a reach alone is not yet but the teddy still comes down.",
    ]),
    play({
      id: "life-skills-prek-ask-independent-choices", title: "Any way to ask",
      skillId: request, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["want-button", "picture-exchange"],
      prompt: "Adult: a different wanted item (the bubbles) on the shelf, its card and the button out. Expectant pause, no words. Record independent if a directed request comes in any form with no cue. Give the bubbles at once.",
      choices: [
        { id: "any-point", label: "Point", correct: true },
        { id: "any-card", label: "Picture card", correct: true },
        { id: "any-button", label: "Button", correct: true },
      ],
    }, [
      "Adult: bubbles on the shelf, card and button out. Pause. Hold up the card only if needed and record prompted.",
      "Adult: bubbles up. Wait. Honour any ask.",
      "Adult: card and button in fixed places; any directed point, hand-over, sign, gaze or press counts.",
      "Set the bubbles in view with the big card and button in reach and wait. Record any directed request before modeling; bubbles come down every time.",
    ]),
    play({
      id: "life-skills-prek-ask-formative", title: "Did a request come?",
      skillId: request, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["high-shelf"],
      prompt: "Adult: four natural wanting moments across the day, each with the item in view, the card and button in reach and an expectant pause. If a directed request comes on three of four with no cue, the next step is saying no or all done. If requests come only after the card or button is held up, more asking play with the most-wanted item comes next. Record the observation level. Every request, and every reach, is honoured.",
      choices: preKChoices(["Pointed, gave the picture, signed or pressed with no cue", "Asked after the picture or button was held up", "Only reached toward it today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("requests a wanted item", "Requests the item in sight but out of reach by pointing, exchanging a picture, signing or pressing an AAC button on three of four opportunities after an expectant pause only", "Requests after the adult holds up the picture or touches the button."),
          preKAccuracyCriterion("directed-request", "The request is directed at the adult and clear enough to act on.", "Reaching toward the item only, or no request.", "A directed request on one or two of four opportunities.", "A directed request on three or four of four opportunities."),
        ],
      },
    }, [
      "Adult: four wanting moments today. A directed request on three of four with no cue?",
      "Adult: item up. Pause. Four times.",
      "Adult: four moments with the card and button in reach; points, hand-overs, signs, gazes or presses count.",
      "Four natural wanting moments with the big card and button in reach. Record any directed request each time before modeling; the item always comes down. Not observed is a valid record.",
    ]),
    play({
      id: "life-skills-prek-ask-reteach", title: "Card in the hand, teddy in the hand",
      skillId: request, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["picture-exchange"],
      prompt: "Adult: if asking does not come, shrink the distance. Hold the teddy just out of reach with your open hand right next to the child's hand and the card between you. The moment the card touches your hand, the teddy lands in theirs. Card in, teddy out, every time, no words. Move your hand a little farther away each day until the card travels across the table.",
    }, [
      "Adult: teddy just out of reach, your open hand next to theirs, the card between. Card touches your hand: teddy lands in theirs. Farther each day.",
      "Adult: card in. Teddy out. Again.",
      "Adult: open hand beside the child's with the card between, teddy ready; cheer and give at any touch of card to hand. The child watches or moves the card.",
      "Place the big card between the learner's hand and your open hand with the teddy ready; at any touch of card to hand, give the teddy at once, hand-under-hand if they reach. Record moving or watching; nothing is scored.",
    ]),
    play({
      id: "life-skills-prek-ask-transfer", title: "Ask for the swing",
      skillId: request, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:playground"],
      assetRefs: ["picture-exchange", "want-button"],
      prompt: "Adult, at the playground: the swing is in view, the swing card and the button are in your bag. Expectant pause. The child points, gives the card, signs or presses; on the screen the child matches 'want swing' to a way of asking.",
      choices: [
        { id: "swing-card", label: "Want the swing", value: "Point, card, sign or button", correct: true },
        { id: "swing-go", label: "Request honoured", value: "Lifted onto the swing at once", correct: true },
      ],
    }, [
      "Adult: swing in view, card and button out. Pause. Hold up the card only if needed. Swing at once.",
      "Adult: swing. Wait. Honour it.",
      "Adult: card and button in reach; any directed point, hand-over, sign, gaze or press counts.",
      "Hold the big swing card and button within reach at the playground and wait. Record any directed request before helping, then the swing at once.",
    ]),
    play({
      id: "life-skills-prek-ask-summative", title: "Four wanted things",
      skillId: request, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["high-shelf", "picture-exchange", "want-button"],
      prompt: "Adult: four natural wanting moments with different items, each in view and out of reach, card and button in reach, expectant pause only. Record the observation level for the set; a directed request on three of four with no cue is the skill demonstrated. Every request and every reach is honoured.",
      choices: [
        { id: "sum-card-1", label: "Picture card", value: "adult's hand", correct: true },
        { id: "sum-button-1", label: "Want button", value: "pressed", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("requests four wanted items", "Makes a directed request by pointing, picture exchange, sign or AAC on at least three of four opportunities after an expectant pause only", "Requests after the adult holds up the picture or touches the button."),
          preKAccuracyCriterion("four-requests", "Each opportunity gets a directed request to act on.", "Fewer than two of four.", "Two of four.", "Three or four of four."),
        ],
      },
    }, [
      "Adult: four wanting moments, different items. Pause. Hold up the card only if needed and record prompted. Item always comes down.",
      "Adult: item up. Pause. Four times.",
      "Adult: four moments with the card and button in reach; points, hand-overs, signs, gazes or presses count.",
      "Four natural wanting moments with the big card and button in reach. Record any directed request each time before modeling; the item always comes down. Stop if the learner signals done.",
    ]),

    // ── Skill 3 · finish first, then start the next ──
    play({
      id: "life-skills-prek-firstthen-instruction", title: "First the puzzle piece, then the music",
      skillId: firstThen, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["first-then-board"],
      prompt: "Adult: show the board. Touch the first picture: 'First, puzzle piece.' Put one piece in the puzzle. Touch the then picture: 'Then, music!' Turn the music on and dance for a moment. Say: 'The board shows two things. We finish the first, then we get the second. The second one always comes.'",
    }, [
      "Adult: touch first, 'puzzle piece', put one piece in. Touch then, 'music!', music on. 'Finish the first, then the second. It always comes.'",
      "Adult: first. Piece in. Then. Music!",
      "Adult: touch each picture, do the short first thing, then start the music, pointing from board to action. No words needed from the child.",
      "Lay the cloth board in the learner's view, touch the first picture and place one large puzzle piece, touch the then picture and start the music. Offer a piece to the learner's hand on the second round. The learner watches, reaches or passes.",
    ]),
    play({
      id: "life-skills-prek-firstthen-guided", title: "What comes first?",
      skillId: firstThen, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["first-then-board"],
      prompt: "Adult: show the board and ask: 'What comes first?' Tap the first box as you ask. The child taps the puzzle picture, points to it or reaches for the puzzle piece.",
      choices: preKChoices(["Puzzle piece", "Music"], 0),
    }, [
      "Adult: board. 'What comes first?' Tap the first box.",
      "Adult: 'First?' Tap the first box.",
      "Adult: hold the board steady and tap the first box; a reach for the piece, a gaze or AAC 'puzzle' counts.",
      "Hold the cloth board in the learner's view, touch the first box and wait with the large piece in reach. Record the reach or gaze before guiding.",
    ]),
    play({
      id: "life-skills-prek-firstthen-independent", title: "Do the board",
      skillId: firstThen, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["first-then-board"],
      prompt: "Adult: show the board (first puzzle piece, then music) and say only: 'Puzzle, then music.' Wait. Record independent if the child completes the short first activity and moves to or asks for the music from the board alone; prompted if you had to point to the then picture when the first part ended. The music is never withheld to override distress.",
      choices: [
        { id: "first-done", label: "Puzzle piece", value: "first-done", correct: true },
        { id: "then-start", label: "Music", value: "then-started", correct: true },
      ],
    }, [
      "Adult: board. 'Puzzle, then music.' Wait. Point to the then picture only if needed and record prompted.",
      "Adult: 'Puzzle. Then music.' Wait.",
      "Adult: board in view, piece in reach; completing the piece and then reaching or looking toward the music player, or pointing board-then-player, counts.",
      "Hold the cloth board in view with the large piece in reach and wait. Record the piece placed and the move or reach toward the music before any help; the music comes regardless.",
    ]),
    play({
      id: "life-skills-prek-firstthen-formative", title: "First done, then started?",
      skillId: firstThen, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["first-then-board"],
      prompt: "Adult: watch one first-then. If the first activity is finished and the child moves to or asks for the second from the board alone, the next step is putting two routine photos in order. If the move comes only after you point to the then picture, more first-then play with a very short first part comes next. Record the observation level.",
      choices: preKChoices(["Finished the first and moved to the then with the board alone", "Moved after the then picture was pointed to", "Did not start the first today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("completes the first pictured activity and starts the second", "Completes the short first activity and moves to or asks for the second from the first-then board alone", "Moves to the second after the adult points to the then picture when the first part ends."),
          preKAccuracyCriterion("first-then-done", "The first activity is finished and the second is started or asked for.", "The first activity not started.", "The first activity started but not finished, or finished with no move to the second.", "First finished and second started or asked for."),
        ],
      },
    }, [
      "Adult: watch one first-then. First finished? Moved to the then from the board alone?",
      "Adult: board. Watch. First? Then?",
      "Adult: board in view; watch for the first part done and a reach, move or gaze toward the second.",
      "Hold the cloth board in view with the large piece in reach and wait. Record the piece placed and the move or reach before any help. Not observed is a valid record.",
    ]),
    play({
      id: "life-skills-prek-firstthen-reteach", title: "A tiny first",
      skillId: firstThen, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["first-then-board"],
      prompt: "Adult: if the first part stalls, make it tiny. First: touch the puzzle piece. Then: music. The first part takes one second and the then arrives at once, so the board earns trust. Over days, the first part grows: touch the piece, then place the piece, then two pieces. The then always comes, and never later than promised.",
    }, [
      "Adult: first is tiny: touch the piece. Then: music at once. Grow the first part over days. The then always comes.",
      "Adult: touch. Music! Again. Bigger first later.",
      "Adult: touch the piece together, start the music at once, point from board to music. The child watches, touches or moves.",
      "Guide the learner's hand to touch the large piece, then start the music at once, pointing from the cloth board to the player. Record touching or watching; nothing is scored.",
    ]),
    play({
      id: "life-skills-prek-firstthen-transfer", title: "First coat, then outside",
      skillId: firstThen, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-doorway"],
      assetRefs: ["first-then-board"],
      prompt: "Adult, at the door: a board with coat first, then outside. Say only: 'Coat, then outside.' The child helps with the coat and moves to the door, or points to what comes first.",
      choices: preKChoices(["Coat", "Outside"], 0),
    }, [
      "Adult: board at the door: coat, then outside. 'Coat, then outside.' Wait; point to the then picture only if needed.",
      "Adult: 'Coat. Then outside.' Wait.",
      "Adult: board in view; helping with the coat and then a move or gaze toward the door, or a point to the first picture, counts.",
      "Hold the board at the door with the coat in reach and wait. Record arms toward the coat and the move or gaze toward the door before helping.",
    ]),
    play({
      id: "life-skills-prek-firstthen-summative", title: "Two boards in one morning",
      skillId: firstThen, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["first-then-board"],
      prompt: "Adult: two first-then boards in one morning (puzzle piece then music; cup to the table then bubbles), each with only the two words. Record the observation level for the set; both boards completed with the first finished and the second started from the board alone is the skill demonstrated. The then always comes.",
      choices: [
        { id: "sum-first", label: "Cup to the table", value: "first-done", correct: true },
        { id: "sum-then", label: "Bubbles", value: "then-started", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("completes two first-then boards", "Finishes the first activity and moves to or asks for the second from the board alone on both boards", "Moves to the second after the adult points to the then picture."),
          preKAccuracyCriterion("two-boards", "Each board ends with the first finished and the second started or asked for.", "Neither board completed.", "One board completed.", "Both boards completed."),
        ],
      },
    }, [
      "Adult: two boards this morning. Say the two words and wait; point to the then picture only if needed and record prompted.",
      "Adult: 'First. Then.' Two boards.",
      "Adult: each board in view; the first part done and a reach, move or gaze toward the second counts.",
      "Two cloth boards across the morning with the first items in reach. Record the first part and the move or reach each time before any help; the then always comes. Stop if the learner signals done.",
    ]),
  ],
};

export const lifeSkillsPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [chooseTwo, request, firstThen],
  "K12-5 B09: first PRE_K-labelled Compass life-skills pack. Teaches choosing one of two, asking for a wanted item by pointing, picture exchange, sign or AAC, and finishing the first pictured activity before the second through the Snack Time Helpers routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; which item is chosen is never scored, every request is honoured and the then activity is never withheld. Anchored on the draft k12w5-prek-life graph; early-childhood specialist review pending.",
);
