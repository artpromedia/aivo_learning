/**
 * Social studies, PreK — Fall 2026 (K12-5 B09, Chrono).
 *
 * First PRE_K-labelled Chrono pack, on the draft `k12w5-prek-social-studies`
 * repair graph (early-childhood specialist review pending). One play
 * routine, Our Day and the Little Shop: three photos of the class routine on
 * a first-next-last strip, a two-item choice board, and a pretend shop with
 * large tokens and a shopkeeper (adult or peer).
 *
 *   1. aivo.social-studies.prek.order-daily-photos — put arriving, playing
 *      and going home in first-next-last order;
 *   2. aivo.social-studies.prek.choose-and-give-up — pick one of two and
 *      stay with the choice when the other is put away;
 *   3. aivo.social-studies.prek.token-for-item — hand a token to the
 *      shopkeeper before taking one item.
 *
 * Photos are of the class's own routine, so no home arrangement is
 * assumed. Which item a child chooses is never scored; changing the mind
 * once is information, not failure. Checks are observations on the PreK
 * ladder (see prek-shared.ts). Nothing is timed.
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

const orderDay = "aivo.social-studies.prek.order-daily-photos";
const chooseOne = "aivo.social-studies.prek.choose-and-give-up";
const token = "aivo.social-studies.prek.token-for-item";

const DAY_PHOTOS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 120"><rect width="330" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#fff8e1"/><rect x="115" y="10" width="100" height="100" rx="8" fill="#e8f5e9"/><rect x="220" y="10" width="100" height="100" rx="8" fill="#e3f2fd"/></g><rect x="35" y="35" width="50" height="60" fill="#8d6e63"/><rect x="52" y="60" width="16" height="35" fill="#fff"/><circle cx="60" cy="48" r="6" fill="#f4d35e"/><circle cx="150" cy="55" r="12" fill="#e05252"/><rect x="170" y="45" width="25" height="25" fill="#4a90d9"/><rect x="140" y="75" width="40" height="15" fill="#f4d35e"/><rect x="240" y="40" width="60" height="30" rx="6" fill="#f4b400"/><circle cx="252" cy="78" r="7" fill="#333"/><circle cx="288" cy="78" r="7" fill="#333"/><g font-family="sans-serif" font-size="11" text-anchor="middle" fill="#222"><text x="60" y="104">Arrive</text><text x="165" y="104">Play</text><text x="270" y="104">Go home</text></g></svg>`;
const STRIP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 90"><rect width="330" height="90" fill="#fff"/><rect x="10" y="10" width="310" height="70" rx="10" fill="#f5f5f5" stroke="#666" stroke-width="2"/><g stroke="#666" stroke-width="2" stroke-dasharray="6 4" fill="#fff"><rect x="22" y="20" width="86" height="50" rx="6"/><rect x="122" y="20" width="86" height="50" rx="6"/><rect x="222" y="20" width="86" height="50" rx="6"/></g><g font-family="sans-serif" font-size="12" text-anchor="middle" fill="#444"><text x="65" y="50">first</text><text x="165" y="50">next</text><text x="265" y="50">last</text></g></svg>`;
const CHOICE_BOARD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><rect width="240" height="120" fill="#fff"/><rect x="10" y="10" width="220" height="100" rx="10" fill="#fffde7" stroke="#8a7a4a" stroke-width="3"/><circle cx="70" cy="60" r="30" fill="#e05252"/><rect x="67" y="25" width="6" height="12" fill="#5d4037"/><rect x="140" y="35" width="60" height="50" rx="6" fill="#d7a86e" stroke="#8d6e63" stroke-width="2"/><g fill="#8d6e63"><circle cx="155" cy="50" r="2"/><circle cx="185" cy="50" r="2"/><circle cx="170" cy="62" r="2"/><circle cx="155" cy="74" r="2"/><circle cx="185" cy="74" r="2"/></g></svg>`;
const SHOP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 130"><rect width="320" height="130" fill="#fff"/><rect x="20" y="20" width="280" height="24" fill="#e05252"/><rect x="20" y="70" width="280" height="50" fill="#a1887f" stroke="#5d4037" stroke-width="3"/><circle cx="80" cy="60" r="12" fill="#e05252"/><circle cx="130" cy="60" r="12" fill="#f4d35e"/><rect x="170" y="48" width="30" height="24" rx="4" fill="#4a90d9"/><circle cx="260" cy="60" r="14" fill="#f4b400" stroke="#9a7b10" stroke-width="3"/><circle cx="260" cy="60" r="6" fill="#fff"/></svg>`;
const TOKENS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 80"><rect width="200" height="80" fill="#fff"/><g fill="#f4b400" stroke="#9a7b10" stroke-width="3"><circle cx="40" cy="40" r="24"/><circle cx="100" cy="40" r="24"/><circle cx="160" cy="40" r="24"/></g><g fill="#fff"><circle cx="40" cy="40" r="9"/><circle cx="100" cy="40" r="9"/><circle cx="160" cy="40" r="9"/></g></svg>`;

const assets: Asset[] = [
  { id: "day-photos", kind: "inline_svg", src: DAY_PHOTOS_SVG, alt: "Three photo cards of the class day: arriving at the door, playing with toys, and going home on the yellow bus." },
  { id: "first-next-last-strip", kind: "inline_svg", src: STRIP_SVG, alt: "A strip with three empty dashed boxes labelled first, next and last." },
  { id: "choice-board", kind: "inline_svg", src: CHOICE_BOARD_SVG, alt: "A two-item choice board showing a red apple on the left and a pack of crackers on the right." },
  { id: "little-shop", kind: "inline_svg", src: SHOP_SVG, alt: "A pretend shop counter with a red awning, a few items on the shelf and a large gold token." },
  { id: "tokens", kind: "inline_svg", src: TOKENS_SVG, alt: "Three large gold tokens in a row." },
];

const play = preKPlayFactory({
  contextTag: "context:our-day-shop",
  realObjects: "Real laminated routine photos, a cloth first-next-last strip, two real snack or toy choices, and palm-sized wooden tokens too large to swallow are on the mat before each prompt",
});

const draft: Omit<ContentPack, "review"> = {
  id: "social-studies-prek-fall-2026",
  title: "Social Studies · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "social_studies",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-social-studies"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult reads every prompt aloud with the real photos, choice board and shop on the table while the screen mirrors them; the child answers by placing photos, pointing, handing over a token or saying a word. Evidence is recorded on the observation ladder; which snack or toy a child chooses is never scored.",
      supports: ["adult-read prompts with real photos and tokens beside the screen", "placing and handing over accepted in place of spoken answers"],
    },
    SUPPORTED: {
      description: "One photo, choice or purchase at a time, with the adult modeling once before each new kind of task and then waiting; choices never exceed three and a round can be replayed on request.",
      supports: ["model-then-wait on every new task type", "one photo or item at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Pointing, placing or saying one word ('first', 'apple', 'token') is a complete answer; the adult names the choices before the child responds and never asks for a sentence.",
      supports: ["single-word or pointing answers", "adult names each choice first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by placing a photo, pointing, eye gaze, reaching, handing over a token or pressing a picture on AAC; nothing requires speech, and the photos, items and shop stay in fixed places.",
      supports: ["eye gaze and reaching recorded as pointing", "AAC buttons for first, next, last, 'this one' and 'token'"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs the routine with large laminated photos, real items and palm-sized tokens; the screen only mirrors the table. The learner's reach, gaze, hand-over or placement is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available.",
      supports: ["large photos, real items and palm-sized tokens laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "social-studies-prek-orient", title: "Welcome to our day and the little shop",
      skillId: orderDay, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:our-day-shop"],
      assetRefs: ["day-photos", "little-shop"],
      prompt: "Here are photos of our day and here is our little shop. Adult: this first lesson only watches what the child already does. Lay out the three day photos, the choice board and the shop with tokens. Watch for three things: does the child put the day photos in order, pick one of two and stay with it, and hand over a token before taking something? Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: lay out the day photos, the choice board and the shop. Say 'our day, our shop'. Today we only watch what the child already does.",
      "Adult: 'Our day. Our shop.' Set things out and watch.",
      "Adult: place the photos, the two items and the tokens within reach and let the child look, reach or touch. Nothing to answer yet.",
      "Set the large photos, the two real items and the tokens on the mat and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · put my day in order ──
    play({
      id: "social-studies-prek-order-instruction", title: "First we arrive, next we play, last we go home",
      skillId: orderDay, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["day-photos", "first-next-last-strip"],
      prompt: "Adult: hold up the arriving photo. 'First, we come in the door.' Put it in the first box. 'Next, we play.' Put the play photo in the next box. 'Last, we go home on the bus.' Put it in the last box. Run your finger along the strip: 'First, next, last. That is our day.' Take the photos off and say: 'Your turn soon.'",
    }, [
      "Adult: 'First, we arrive.' Place it. 'Next, we play.' Place it. 'Last, we go home.' Place it. Finger along the strip: 'first, next, last'.",
      "Adult: 'First.' Place. 'Next.' Place. 'Last.' Place.",
      "Adult: place each photo on the strip slowly while pointing to its box, then run a finger along the strip. No words needed from the child.",
      "Lay the cloth strip on the mat. Place each large photo in its box, touching the box first. Run the learner's hand along the strip if they like. The learner watches, reaches or passes.",
    ]),
    play({
      id: "social-studies-prek-order-guided", title: "Which happens first?",
      skillId: orderDay, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["day-photos"],
      prompt: "Adult: spread the three photos out of order. Ask: 'Which happens first, when you come in the door?' Tap the first box on the strip as you ask. The child taps, points to or picks up the arriving photo.",
      choices: preKChoices(["Arrive", "Play", "Go home"], 0),
    }, [
      "Adult: three photos out of order. 'Which happens first?' Tap the first box.",
      "Adult: photos. 'First?' Tap the first box.",
      "Adult: hold the three photos in fixed places and tap the first box; wait for a reach, gaze or AAC 'first' toward a photo.",
      "Spread the three large photos within reach, touch the first box and wait. Record the reach or gaze before naming a photo.",
    ]),
    play({
      id: "social-studies-prek-order-independent", title: "Put our day on the strip",
      skillId: orderDay, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["day-photos", "first-next-last-strip"],
      prompt: "Adult: hand over the three photos mixed up and say only: 'Put our day in order.' Then wait. Record independent if all three land in first-next-last order with no cue; prompted if you had to place the first photo.",
      choices: [
        { id: "photo-arrive", label: "Arrive", value: "first", correct: true },
        { id: "photo-play", label: "Play", value: "next", correct: true },
        { id: "photo-home", label: "Go home", value: "last", correct: true },
      ],
    }, [
      "Adult: three photos mixed up. 'Put our day in order.' Wait. Place the first photo only if needed and record prompted.",
      "Adult: photos. 'In order.' Wait.",
      "Adult: photos within reach of the strip; the child places, or points photo-then-box for you to move.",
      "Set the three large photos beside the cloth strip and wait. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "social-studies-prek-order-independent-match", title: "Match each photo to its box",
      skillId: orderDay, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["first-next-last-strip"],
      prompt: "Adult: on the screen or with the real strip, say only: 'Each photo goes with first, next or last.' The child draws, drags or points each photo to a box. Record independent when all three are matched with no cue.",
      choices: [
        { id: "match-arrive", label: "Arrive", value: "First box", correct: true },
        { id: "match-play", label: "Play", value: "Next box", correct: true },
        { id: "match-home", label: "Go home", value: "Last box", correct: true },
      ],
    }, [
      "Adult: 'Each photo goes with first, next or last.' Wait. Point to an empty box only if needed and record prompted.",
      "Adult: 'Photo to box.' Wait.",
      "Adult: keep the strip and photos in fixed places; the child drags, or points photo-then-box for you to move.",
      "Set the strip and photos within reach and wait. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "social-studies-prek-order-formative", title: "What happens last?",
      skillId: orderDay, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["day-photos", "first-next-last-strip"],
      prompt: "Adult: after the child orders the photos, point to the empty or filled last box and ask: 'What happens last?' If the child indicates going home and the strip reads first-next-last, the next step is choosing between two. If photos are swapped, more ordering play with two photos comes next. Record the observation level.",
      choices: preKChoices(["Go home", "Arrive", "Play"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("orders three routine photos first, next, last", "Places or directs all three photos in the order the day happens after 'put our day in order' alone", "Completes the order after the adult places the first photo."),
          preKAccuracyCriterion("day-order", "The strip reads arrive, play, go home.", "Photos placed in no order, or not placed.", "Two of three photos in the right box.", "All three photos in the right box."),
        ],
      },
    }, [
      "Adult: point to the last box. 'What happens last?' Wait.",
      "Adult: last box. 'Last?' Wait.",
      "Adult: tap the last box and hold the photos steady; wait for a reach, gaze or button press.",
      "Touch the last box on the cloth strip and wait with the photos in reach. Record the level before any help. Not observed is a valid record.",
    ]),
    play({
      id: "social-studies-prek-order-reteach", title: "Photo as it happens",
      skillId: orderDay, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["first-next-last-strip"],
      prompt: "Adult: if the order is hard, build the strip during the real day. When the child comes in, hand them the arriving photo: 'First! Put it on.' At play time, the play photo: 'Next!' At home time, the bus photo: 'Last!' Living the order while placing the photos makes it stick. Then try the whole strip at once another day.",
    }, [
      "Adult: during the real day, hand each photo as it happens: 'First!' at arrival, 'Next!' at play, 'Last!' at home time. Then the whole strip another day.",
      "Adult: arrive, 'first', place. Play, 'next', place. Home, 'last', place.",
      "Adult: at each real moment, hold out the photo and tap its box; the child places it or points.",
      "At each real moment of the day, offer the large photo to the learner's hand and touch its box on the cloth strip. Record placing or watching; nothing is scored.",
    ]),
    play({
      id: "social-studies-prek-order-transfer", title: "Bath, then bed",
      skillId: orderDay, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-bedtime-routine"],
      assetRefs: ["first-next-last-strip"],
      prompt: "Adult, at home: two photos, bath and bed. 'Which comes first at night?' The child taps, points to or picks up the bath photo.",
      choices: preKChoices(["Bath", "Bed"], 0),
    }, [
      "Adult: bath photo, bed photo. 'Which comes first at night?' Wait.",
      "Adult: bath, bed. 'First?' Wait.",
      "Adult: hold the two photos steady and wait for a reach, gaze or button press.",
      "Set two large photos of bath and bed within reach and wait. Record the reach or gaze before helping.",
    ]),
    play({
      id: "social-studies-prek-order-summative", title: "Snack, outside, story",
      skillId: orderDay, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["first-next-last-strip"],
      prompt: "Adult: three new photos from today (snack, outside time, story time) mixed up. Say only: 'Put them in order.' Wait and record the observation level; all three in the order they happened, with no cue, is the skill demonstrated.",
      choices: [
        { id: "sum-snack", label: "Snack", value: "first", correct: true },
        { id: "sum-outside", label: "Outside", value: "next", correct: true },
        { id: "sum-story", label: "Story", value: "last", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("orders three new routine photos", "Places or directs three new photos in the order they happened with no cue", "Completes the order after the adult places the first photo."),
          preKAccuracyCriterion("new-photos", "The strip reads the order the three things happened today.", "No photo in the right box.", "Two of three in the right box.", "All three in the right box."),
        ],
      },
    }, [
      "Adult: three new photos. 'Put them in order.' Wait; place the first only if needed and record prompted.",
      "Adult: new photos. 'In order.' Wait.",
      "Adult: photos within reach of the strip; placing or pointing photo-then-box counts.",
      "Three large new photos beside the cloth strip. Set out, wait, record the level before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · choose one and let go of the other ──
    play({
      id: "social-studies-prek-choose-instruction", title: "Pick one, the other goes away",
      skillId: chooseOne, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["choice-board"],
      prompt: "Adult: hold up the apple and the crackers. 'Apple or crackers? I pick... apple!' Take the apple and put the crackers in the basket behind you. 'I picked apple, so crackers go away. Yum, apple.' Say: 'When we pick one, we get that one. The other one goes away, and that is okay.'",
    }, [
      "Adult: 'Apple or crackers? I pick apple!' Take it; crackers go in the basket. 'Pick one, the other goes away.'",
      "Adult: 'Apple? Crackers? Apple!' Crackers away.",
      "Adult: hold up both, take one with a clear nod, put the other behind you. No words needed from the child.",
      "Hold the two real items in front of the learner, take one and place the other in a basket behind you. Repeat once. The learner watches, reaches or passes.",
    ]),
    play({
      id: "social-studies-prek-choose-guided", title: "Apple or crackers: you pick",
      skillId: chooseOne, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["choice-board"],
      prompt: "Adult: hold up the apple and the crackers in turn, naming each. 'You pick.' The child taps, points to, reaches for or looks at one. Either choice is right; give it straight away and put the other in the basket.",
      choices: [
        { id: "pick-apple", label: "Apple", correct: true },
        { id: "pick-crackers", label: "Crackers", correct: true },
      ],
    }, [
      "Adult: hold up each one and name it. 'You pick.' Give the chosen one; the other goes in the basket.",
      "Adult: 'Apple? Crackers? You pick.' Give it.",
      "Adult: hold both items steady in fixed places and wait for a reach, gaze or AAC 'this one'. Give it at once.",
      "Offer the two real items within reach, one a little closer in turn, and wait. Record the reach or gaze, then give that item at once.",
    ]),
    play({
      id: "social-studies-prek-choose-independent", title: "Pick one and keep it",
      skillId: chooseOne, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["choice-board"],
      prompt: "Adult: set out the apple and the crackers and say only: 'Pick one.' Give the chosen one and put the other in the basket. Record independent if the child picks with no cue and does not ask for the basket item; prompted if you had to offer each item in turn. Changing the mind once is information, not failure.",
      choices: [
        { id: "keep-apple", label: "Apple", correct: true },
        { id: "keep-crackers", label: "Crackers", correct: true },
      ],
    }, [
      "Adult: apple and crackers out. 'Pick one.' Give it; the other goes away. Offer each in turn only if needed and record prompted.",
      "Adult: two things. 'Pick one.' Give it.",
      "Adult: both items in fixed places; wait for a reach, gaze or button press, then give that one and remove the other.",
      "Set the two real items in reach and wait. Record the reach or gaze first, give that item, and note whether the learner reaches for the removed item.",
    ]),
    play({
      id: "social-studies-prek-choose-formative", title: "Stayed with the choice?",
      skillId: chooseOne, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["choice-board"],
      prompt: "Adult: offer two songs by picture card, give the chosen one and put the other away. If the child picks and stays with it, the next step is trading a token at the shop. If the child keeps asking for the put-away card, more two-choice play with very different items comes next. Record the observation level.",
      choices: preKChoices(["Picked one and stayed with it", "Picked one, then asked for the other", "Did not pick today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("picks one of two and stays with the choice", "Indicates one of two items with no cue and does not request the removed item after it is put away", "Picks after the adult offers each item in turn."),
          preKAccuracyCriterion("stays-with-choice", "The choice is made and the removed item is not requested.", "No choice made, or the removed item requested repeatedly.", "Choice made; the removed item requested once, then settled.", "Choice made and the removed item not requested."),
        ],
      },
    }, [
      "Adult: two song cards. 'Pick one.' Give it, put the other away. Watch whether the child stays with it.",
      "Adult: two cards. 'Pick.' Give. Watch.",
      "Adult: two cards in fixed places; wait for a reach, gaze or button press, then remove the other and watch.",
      "Offer two large song cards in reach and wait. Record the reach or gaze, remove the other card, and note any reach for it. Not observed is a valid record.",
    ]),
    play({
      id: "social-studies-prek-choose-reteach", title: "Very different things",
      skillId: chooseOne, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["choice-board"],
      prompt: "Adult: if the put-away item keeps pulling, make the two choices very different: a favorite toy and a plain sock. 'Toy or sock? You pick.' The child will likely pick the toy; put the sock away with a cheerful 'bye, sock!' and play right away. Picking is easy when one thing is clearly wanted. Then bring the choices closer together another day.",
    }, [
      "Adult: favorite toy and a plain sock. 'You pick.' Put the sock away: 'bye, sock!'. Play right away. Closer choices another day.",
      "Adult: toy or sock. 'Pick.' 'Bye, sock.' Play.",
      "Adult: hold up a favorite toy and a sock, wait for a reach, then wave the sock away and play. The child watches or reaches.",
      "Offer a favorite large toy and a sock within reach. Record the reach, then put the sock in the basket with a wave and start play. Nothing is scored.",
    ]),
    play({
      id: "social-studies-prek-choose-transfer", title: "Red cup or blue cup",
      skillId: chooseOne, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-snack-table"],
      assetRefs: ["choice-board"],
      prompt: "Adult, at home snack time: 'Red cup or blue cup? You pick.' Give the chosen cup and put the other in the cupboard. Either choice is right.",
      choices: [
        { id: "cup-red", label: "Red cup", correct: true },
        { id: "cup-blue", label: "Blue cup", correct: true },
      ],
    }, [
      "Adult: two cups. 'You pick.' Give it; the other goes in the cupboard.",
      "Adult: 'Red? Blue? Pick.' Give it.",
      "Adult: hold both cups steady and wait for a reach, gaze or button press; give that cup.",
      "Hold two real cups within reach and wait. Record the reach or gaze, then hand over that cup and put the other away.",
    ]),
    play({
      id: "social-studies-prek-choose-summative", title: "Three picks across the morning",
      skillId: chooseOne, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["choice-board"],
      prompt: "Adult: three real choices across the morning (snack, song, toy), each time 'pick one' and the other put away. Record the observation level for the set; two of three picks made with no cue and the put-away item not requested is the skill demonstrated.",
      choices: [
        { id: "sum-song", label: "Song", correct: true },
        { id: "sum-book", label: "Book", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("picks one of two across three real choices", "Indicates one item with no cue and stays with it on at least two of three choices", "Picks after the adult offers each item in turn."),
          preKAccuracyCriterion("three-picks", "Each choice ends with one item taken and the other not requested.", "No choice ends settled.", "One of three ends settled.", "Two or three of three end settled."),
        ],
      },
    }, [
      "Adult: snack, song, toy, one choice each. 'Pick one.' Give it, put the other away; offer each in turn only if needed and record prompted.",
      "Adult: 'Pick one.' Give. Three times.",
      "Adult: each pair in fixed places; wait for a reach, gaze or button press, then give and remove.",
      "Three real two-item choices across the morning. Offer, wait, record the level and any reach for the removed item. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · trade a token for an item ──
    play({
      id: "social-studies-prek-token-instruction", title: "Token first, then the apple",
      skillId: token, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["little-shop", "tokens"],
      prompt: "Adult: be the shopkeeper. Hold out your hand. Pick up a token with your other hand: 'Here is my token.' Put it in the shopkeeper's hand. 'Now I take one thing. Apple, please.' Take the apple. Say: 'Token first, then one thing. That is how the shop works.' Do it again, slowly, with the child's hand on the token if they like.",
    }, [
      "Adult: hold out the shopkeeper hand. Token in: 'my token'. Then take one thing. 'Token first, then one thing.' Again slowly.",
      "Adult: 'Token.' In the hand. 'One thing.' Take it.",
      "Adult: place the token in the open hand, then take one item, pointing from token to item. No words needed from the child.",
      "Set the shop items and the palm-sized tokens on the mat. Hold out your open hand, place a token in it, take one item. Offer your hand for the learner's hand to rest on during a second round. The learner watches, reaches or passes.",
    ]),
    play({
      id: "social-studies-prek-token-guided", title: "What do we do first at the shop?",
      skillId: token, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["little-shop", "tokens"],
      prompt: "Adult: hold out the shopkeeper hand and ask: 'What do we do first, give the token or take the apple?' Tap your open palm as you ask. The child taps the token card, points to the token or puts it in your hand.",
      choices: preKChoices(["Give the token", "Take the apple"], 0),
    }, [
      "Adult: open hand out. 'What first: token or apple?' Tap your palm.",
      "Adult: hand out. 'First? Token? Apple?'",
      "Adult: hold the open hand steady beside the token and the apple; wait for a reach, gaze or AAC 'token'.",
      "Hold your open hand out with a palm-sized token and the apple within reach. Record the reach or gaze before guiding.",
    ]),
    play({
      id: "social-studies-prek-token-independent", title: "Buy something at the shop",
      skillId: token, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["little-shop", "tokens"],
      prompt: "Adult: hand the child one token, hold out the shopkeeper hand and say only: 'Buy something.' Then wait. Record independent if the token goes into your hand before an item is taken, with no cue; prompted if you had to hold your hand out a second time. Taking the item first is recorded as not yet.",
      choices: [
        { id: "token-to-hand", label: "Token", value: "shopkeeper-hand", correct: true },
      ],
    }, [
      "Adult: give one token, hold out your hand. 'Buy something.' Wait. Hold your hand out again only if needed and record prompted.",
      "Adult: token. Hand out. 'Buy.' Wait.",
      "Adult: token within reach, open hand steady; the child places the token or points token-then-hand for you to move it.",
      "Place a palm-sized token in reach, hold your open hand out and wait. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "social-studies-prek-token-formative", title: "Did the token go first?",
      skillId: token, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["little-shop"],
      prompt: "Adult: watch one purchase. If the token went into your hand before the item was taken, the child is ready to shop with a peer shopkeeper next time. If the item was taken first, or the token was held without giving it, more hand-out-token play comes next. Record the observation level.",
      choices: preKChoices(["Token first, then the apple", "Took the apple first", "Held the token and waited"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("gives a token before taking one item", "Places the token in the shopkeeper's hand and then takes one item after 'buy something' alone", "Gives the token after the shopkeeper holds out a hand a second time."),
          preKAccuracyCriterion("token-then-item", "The token is given before the item is taken, and one item is taken.", "Item taken with no token, or no exchange.", "Token given after the item, or two items taken.", "Token given first, then one item."),
        ],
      },
    }, [
      "Adult: one purchase. Watch: token in your hand first, then one thing?",
      "Adult: watch. Token first? One thing?",
      "Adult: open hand steady; watch for the token placement before any reach to the shelf.",
      "Hold your open hand out with a token and the items in reach. Record whether the token comes first before any help. Not observed is a valid record.",
    ]),
    play({
      id: "social-studies-prek-token-reteach", title: "Hand goes out, token goes in",
      skillId: token, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["tokens"],
      prompt: "Adult: if the item gets grabbed first, cover the shelf with a cloth. Only your open hand is showing. 'Hand goes out...' Tap the token. '...token goes in!' When the token lands, whisk the cloth off: 'Now one thing!' Covering the shelf makes the token the only first move. Then uncover the shelf before the next try.",
    }, [
      "Adult: cloth over the shelf, only your hand out. 'Hand out, token in!' Then whisk the cloth off: 'now one thing!'. Then try with the shelf uncovered.",
      "Adult: cover shelf. 'Token in.' Uncover. 'One thing.'",
      "Adult: cover the shelf, hold out your hand, tap the token, then uncover when it lands. The child watches or places.",
      "Cover the shop items with a cloth and hold your open hand out with a palm-sized token in reach. Guide the hand-over hand-under-hand if the learner reaches. Record watching or joining.",
    ]),
    play({
      id: "social-studies-prek-token-transfer", title: "The snack cart",
      skillId: token, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:snack-cart"],
      assetRefs: ["tokens"],
      prompt: "Adult, at the real snack cart or kitchen counter: the child has one token; you are the cart helper with your hand out. Say only: 'Snack time at the cart.' The token goes to the helper's hand and one snack is taken.",
      choices: [
        { id: "cart-token", label: "Token", value: "Helper's hand", correct: true },
        { id: "cart-snack", label: "One snack", value: "My tray", correct: true },
      ],
    }, [
      "Adult: at the cart, hand out. 'Snack time at the cart.' Wait; hold your hand out again only if needed.",
      "Adult: cart. Hand out. Wait.",
      "Adult: open hand steady beside the snacks; placing the token or pointing token-then-hand counts.",
      "At the real cart, hold your open hand out with a token in the learner's reach and wait. Record the hand-over before helping.",
    ]),
    play({
      id: "social-studies-prek-token-summative", title: "Three purchases",
      skillId: token, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["little-shop", "tokens"],
      prompt: "Adult: three purchases in a row, a new token each time and your hand out, with only 'buy something'. Wait each time and record the observation level for the set; two of three with the token given before the item is taken, with no cue, is the skill demonstrated.",
      choices: [
        { id: "buy-1", label: "Token one", value: "shopkeeper-hand", correct: true },
        { id: "buy-2", label: "Token two", value: "shopkeeper-hand", correct: true },
        { id: "buy-3", label: "Token three", value: "shopkeeper-hand", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("gives a token before taking an item across three purchases", "Gives the token before taking one item on at least two of three purchases with no cue", "Gives the token after the shopkeeper holds out a hand a second time."),
          preKAccuracyCriterion("three-purchases", "Each purchase is token first, then one item.", "No purchase is token first.", "One of three is token first.", "Two or three of three are token first."),
        ],
      },
    }, [
      "Adult: three purchases, a new token each time. 'Buy something.' Wait; hold your hand out again only if needed and record prompted.",
      "Adult: token. Hand out. 'Buy.' Three times.",
      "Adult: open hand steady each time; placing the token or pointing token-then-hand counts.",
      "Three purchases with palm-sized tokens. Hold your hand out, wait, record the level each time before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const socialStudiesPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [orderDay, chooseOne, token],
  "K12-5 B09: first PRE_K-labelled Chrono pack. Teaches ordering three routine photos first-next-last, choosing one of two and staying with it, and trading a token for one item through the Our Day and the Little Shop play routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; which item a child chooses is never scored. Anchored on the draft k12w5-prek-social-studies graph; early-childhood specialist review pending.",
);
