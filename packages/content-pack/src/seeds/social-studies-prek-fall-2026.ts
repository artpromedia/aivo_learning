/**
 * Social studies, PreK — Fall 2026 (K12-5, Chrono).
 *
 * Our Classroom Day: the picture rules on the wall, the first-next-last
 * strip of the day, and the helpers-and-what-they-make cards. Three skills
 * from `k12w5-prek-social-studies`:
 *   1. aivo.social-studies.prek.follow-picture-rules — do the two pictured
 *      rules at circle time when the adult points to them;
 *   2. aivo.social-studies.prek.order-daily-photos — put arrive, play, go
 *      home in first-next-last order;
 *   3. aivo.social-studies.prek.match-worker-products — match the baker to
 *      the bread, the farmer to the vegetables, the builder to the house.
 *
 * Class photos are used with family consent; alternative seating and
 * movement needs are honoured and never recorded as "not following".
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sealPreKPack, sequenceStrip } from "./prek-shared.js";

const rules = "aivo.social-studies.prek.follow-picture-rules";
const dayOrder = "aivo.social-studies.prek.order-daily-photos";
const workers = "aivo.social-studies.prek.match-worker-products";
const CTX = "our-classroom-day";

const assets: Asset[] = [
  labeledCards("rule-cards", [{ label: "Sit on the rug", fill: "#d4edda" }, { label: "Hands to self", fill: "#dce9f7" }], "Two picture rule cards: a child sitting on the rug, and a child sitting next to a friend, holding their own toy, not touching the friend."),
  sequenceStrip("day-strip", ["Arrive", "Play", "Go home"], "A first-next-last strip of the class day: arriving with a backpack, playing with blocks, going home with a grown-up."),
  labeledCards("day-photos", [{ label: "Go home", fill: "#f5e6c8" }, { label: "Arrive", fill: "#cfe3f5" }, { label: "Play", fill: "#e2c2f0" }], "Three class photos out of order: going home, arriving, playing."),
  labeledCards("worker-cards", [{ label: "Baker", fill: "#f7c59f" }, { label: "Farmer", fill: "#d4edda" }, { label: "Builder", fill: "#e9d2b4" }], "Three worker cards: a baker in an apron, a farmer with a basket, a builder in a hard hat."),
  labeledCards("product-cards", [{ label: "Bread", fill: "#f7c59f" }, { label: "Vegetables", fill: "#d4edda" }, { label: "House", fill: "#e9d2b4" }], "Three product cards: a loaf of bread, a basket of vegetables, a small house."),
];

const activities: Activity[] = [
  play({
    id: "ss-prek-orient", title: "Our classroom day",
    skillId: rules, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["rule-cards", "day-strip"],
    prompt: "Adult: at circle time, point to the two rule cards and the day strip. 'These pictures show how our room works.' Today you only watch: does the child do a pictured rule when you point to it, put the day photos in order, and match a worker to what they make? Record independent, prompted, partner-assisted or not observed. Sitting in a wheelchair at the rug edge or kneeling counts as 'on the rug'.",
  }, [
    "Adult: point to the rule cards and the day strip. Today we only watch.",
    "Adult: 'Our pictures.' Point.",
    "Adult: show the cards at the child's eye level; nothing to answer yet.",
    "Bring the rule cards and the strip to the mat at the learner's eye level and name each once. Record engagement only.",
  ], CTX),

  // ── follow picture rules ──
  play({
    id: "ss-prek-rules-instruction", title: "The pictures tell us what to do",
    skillId: rules, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["rule-cards"],
    prompt: "Adult: point to the rug card. 'This picture says sit on the rug.' Sit. Point to the hands card. 'This one says hands to self: my hands stay on my own body and my own things.' Hold your own toy or rest your hands on your own knees. 'When I point to a picture, we do what it shows. Your body can do it your way: sitting, kneeling, or in your chair at the rug, and your hands can keep moving on your own body or things.'",
  }, [
    "Adult: point to the rug card and sit. Point to the hands card and hold your own toy: 'My hands stay on me and my things.' 'When I point, we do it.'",
    "Adult: point. Sit. Point. Hands.",
    "Adult: point to each card and do the action slowly where the child can see.",
    "Hold each card up, do the action, set the card down in reach. Let the learner watch, copy or pass.",
  ], CTX),
  play({
    id: "ss-prek-rules-guided", title: "Which picture is this?",
    skillId: rules, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["rule-cards"],
    prompt: "Adult: kneeling or standing by the rug, hold your own toy close to you and ask 'Which picture am I doing?' Wait for a point, look or tap.",
    choices: choices(["Sit on the rug", "Hands to self"], 1),
  }, [
    "Adult: hold your own toy. 'Which picture?' Wait.",
    "Adult: hands. 'Which?'",
    "Adult: do the action; cards in fixed places; a look or reach is the answer.",
    "Hold your own toy with the two cards in reach and wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-rules-independent", title: "Do the picture I point to",
    skillId: rules, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["rule-cards"],
    prompt: "Adult: at circle time, point to the rug card and wait, then the hands card and wait. Record independent when the child does both pictured actions in their own way after the point alone. Then ask which picture they did first.",
    choices: choices(["Sit on the rug", "Hands to self"], 0),
  }, [
    "Adult: point to the rug card, wait. Point to the hands card, wait. Name the rule only if needed and record prompted.",
    "Adult: point. Wait. Point. Wait.",
    "Adult: point to each card and wait; the child's own version of the action is the answer.",
    "Point to each card at the learner's eye level and wait. Adaptive seating counts. Record each level.",
  ], CTX),
  play({
    id: "ss-prek-rules-independent-match", title: "Match the friend to the rule",
    skillId: rules, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["rule-cards"],
    prompt: "Adult: show two consented class photos, one child sitting on the rug and one next to a friend, holding their own toy or resting their hands on their own knees, and let the child place each photo on the matching rule card.",
    choices: [
      { id: "r-sit", label: "Photo: friend sitting on the rug", value: "Sit on the rug", correct: true },
      { id: "r-hands", label: "Photo: friend with hands on their own toy or knees, not touching the child beside them", value: "Hands to self", correct: true },
    ],
  }, [
    "Adult: 'Which rule is this friend doing?' Place the photo on the card.",
    "Adult: 'Which rule?'",
    "Adult: the child drags or points photo-then-card for you to place.",
    "Lay the two rule cards and two photos; wait for a reach between a pair. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-rules-formative", title: "Point alone, or point plus words?",
    skillId: rules, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["rule-cards"],
    prompt: "Adult: point to the hands card and wait. Hands to self after the point alone means the day-order strip comes next. Needing the words too means more point-and-do turns at circle. Record the observation level.",
    choices: choices(["Did it after the point alone", "Did it after I said the rule", "Did not do it today"], 0),
    rubric: observationRubric(
      ["does a pictured rule when the adult points to it", "Does both pictured actions, in their own way, after the point alone", "Does the action after the adult names the rule and models it."],
      ["rules", "Pictured rules followed in the child's own way.", "Neither.", "One of two.", "Both."],
    ),
  }, [
    "Adult: point to the hands card. Wait.",
    "Adult: point. Wait.",
    "Adult: point and wait.",
    "Point to the hands card and wait. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-rules-reteach", title: "Photo of you doing it",
    skillId: rules, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["rule-cards"],
    prompt: "Adult: if a drawn card is hard to read, use the child's own photo. With consent from each pictured child's family, take a photo of the child sitting on the rug and one of the child next to a friend (or next to you or a puppet), holding their own toy or resting their hands on their knees, and tape them next to the rule cards. 'That is you, on the rug.' Point to the photo, then the card, then do it together. Own photo first, drawing second.",
  }, [
    "Adult: tape the child's own consented photos next to the cards. Point to the photo, then the card, then do it.",
    "Adult: 'You, on the rug.' Point. Do it.",
    "Adult: show the child's photo beside the card and do the action slowly.",
    "Place the learner's consented photo beside the card and do the action; offer to do it together. Record engagement.",
  ], CTX),
  play({
    id: "ss-prek-rules-transfer", title: "Picture rules at the library",
    skillId: rules, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:library-story-time"],
    assetRefs: ["rule-cards"],
    prompt: "Adult, at library story time: point to the 'sit on the carpet' picture on the wall (or hold up the rug card) and wait.",
    choices: choices(["Sat on the carpet in their own way", "Kept standing by the shelf"], 0),
  }, [
    "Adult: point to the carpet picture. Wait.",
    "Adult: point. Wait.",
    "Adult: hold up the rug card and wait.",
    "Hold up the rug card at the carpet and wait. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-rules-summative", title: "Three circle times",
    skillId: rules, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["rule-cards"],
    prompt: "Adult: across three circle times, point to both cards each time and wait. Both rules followed after the point alone at two of three circles is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Both rules at two or three circles", "Both rules once", "Needed the words every time"], 0),
    rubric: observationRubric(
      ["follows the pictured rules at circle time", "Both pictured actions after the point alone at two or three of three circles", "After the adult names the rule."],
      ["circles", "Circle times with both rules followed.", "None.", "One.", "Two or three."],
    ),
  }, [
    "Adult: point to both cards each circle. Wait.",
    "Adult: point. Wait. Three circles.",
    "Adult: point and wait each time.",
    "Point to both cards each circle and wait; record each level.",
  ], CTX),

  // ── order daily photos ──
  play({
    id: "ss-prek-order-instruction", title: "First we arrive, next we play, last we go home",
    skillId: dayOrder, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["day-strip", "day-photos"],
    prompt: "Adult: hold the three photos. 'First, we arrive.' Place the arrive photo in the First slot. 'Next, we play.' Place it. 'Last, we go home.' Place it. Run your finger along the strip: 'Arrive, play, go home. Our day, in order.'",
  }, [
    "Adult: place arrive, play, go home in the strip, saying first, next, last. Run a finger along it.",
    "Adult: 'First, arrive. Next, play. Last, home.'",
    "Adult: place each photo slowly and trace the strip left to right.",
    "Place the three large photos on the strip one at a time and trace it. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "ss-prek-order-guided", title: "What comes first?",
    skillId: dayOrder, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["day-photos"],
    prompt: "Adult: hold out the three photos mixed. 'What comes first in our day?' Wait for a point, look or tap, then place it in the First slot together.",
    choices: choices(["Arrive", "Play", "Go home"], 0),
  }, [
    "Adult: three photos. 'What comes first?' Wait. Place it together.",
    "Adult: 'First?'",
    "Adult: photos in fixed places; a look or reach is the answer.",
    "Lay the three photos and wait for a reach toward one. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-order-independent", title: "Put our day in order",
    skillId: dayOrder, type: "drag_drop", phase: "independent_practice", difficulty: "core",
    assetRefs: ["day-strip", "day-photos"],
    prompt: "Adult: hand over the three mixed photos and the empty strip. Say only 'Put our day in order.' Record independent when all three land in order with no cue.",
    choices: [
      { id: "d-arrive", label: "Arrive", value: "first", correct: true },
      { id: "d-play", label: "Play", value: "next", correct: true },
      { id: "d-home", label: "Go home", value: "last", correct: true },
    ],
  }, [
    "Adult: 'Put our day in order.' Wait. Place the first photo only if needed and record prompted.",
    "Adult: 'In order.' Wait.",
    "Adult: the child drags, or points photo-then-slot for you to place.",
    "Lay the strip and photos; wait for reaches. Record the level before placing anything.",
  ], CTX),
  play({
    id: "ss-prek-order-independent-last", title: "What comes last?",
    skillId: dayOrder, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["day-photos"],
    prompt: "Adult: with Arrive already in the First slot, hold out Play and Go home and ask 'What comes last?' Wait.",
    choices: choices(["Go home", "Play"], 0),
  }, [
    "Adult: arrive is placed. 'What comes last?' Wait.",
    "Adult: 'Last?'",
    "Adult: two photos in fixed places; a look or reach is the answer.",
    "Arrive on the strip; hold out the two photos and wait. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-order-formative", title: "In order alone?",
    skillId: dayOrder, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["day-strip"],
    prompt: "Adult: watch the three photos go onto the strip. In order with no cue means a four-photo day comes next. Out of order means more first-next-last talk while the day actually happens. Record the observation level.",
    choices: choices(["All three in order alone", "In order after I placed the first", "Out of order"], 0),
    rubric: observationRubric(
      ["orders the three photos of the class day", "All three photos in first-next-last order after 'put our day in order' alone", "In order after the adult places the first photo."],
      ["order", "Photos in the order the day happens.", "Random order.", "Two of three in order.", "All three in order."],
    ),
  }, [
    "Adult: watch the placing.",
    "Adult: watch.",
    "Adult: watch the reaches and placements.",
    "Watch the reaches; record the level.",
  ], CTX),
  play({
    id: "ss-prek-order-reteach", title: "Two photos, then three",
    skillId: dayOrder, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["day-strip"],
    prompt: "Adult: if three is too many, start with two that are far apart: arrive and go home. 'First we come in. Last we go home.' Two slots, two photos. When those land in order twice, add the play photo in the middle. Two, then three.",
  }, [
    "Adult: arrive and go home only, two slots. Then add play in the middle.",
    "Adult: 'First, arrive. Last, home.' Two photos.",
    "Adult: two photos and two slots; place slowly, then offer them to the child.",
    "Two large photos and a two-slot strip; place them, then offer them mixed. Record engagement.",
  ], CTX),
  play({
    id: "ss-prek-order-transfer", title: "Bath, pyjamas, bed",
    skillId: dayOrder, type: "drag_drop", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-bedtime-routine"],
    assetRefs: ["day-strip"],
    prompt: "Adult, at home: three photos of the bedtime routine (bath, pyjamas, bed). 'Put bedtime in order.' Wait.",
    choices: [
      { id: "b-bath", label: "Bath", value: "first", correct: true },
      { id: "b-pj", label: "Pyjamas", value: "next", correct: true },
      { id: "b-bed", label: "Bed", value: "last", correct: true },
    ],
  }, [
    "Adult: 'Put bedtime in order.' Wait.",
    "Adult: 'In order.'",
    "Adult: the child drags or points photo-then-slot.",
    "Lay the strip and the three photos; wait for reaches. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-order-summative", title: "Our day, two days running",
    skillId: dayOrder, type: "drag_drop", phase: "summative", difficulty: "core",
    assetRefs: ["day-strip", "day-photos"],
    prompt: "Adult: on two different days, hand over the mixed photos and the strip with only 'Put our day in order.' In order both days with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: [
      { id: "s-arrive", label: "Arrive", value: "first", correct: true },
      { id: "s-play", label: "Play", value: "next", correct: true },
      { id: "s-home", label: "Go home", value: "last", correct: true },
    ],
    rubric: observationRubric(
      ["orders the class day on repeated occasions", "All three photos in order on both days after the instruction alone", "In order after the adult places the first photo."],
      ["days", "Days on which the photos were in order.", "Neither.", "One.", "Both."],
    ),
  }, [
    "Adult: two days, same instruction, wait.",
    "Adult: 'In order.' Two days.",
    "Adult: the child drags or points each day.",
    "Lay the strip and photos each day and wait; record each level.",
  ], CTX),

  // ── match worker to product ──
  play({
    id: "ss-prek-workers-instruction", title: "Who makes what?",
    skillId: workers, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["worker-cards", "product-cards"],
    prompt: "Adult: hold the baker card. 'The baker makes bread.' Put the bread card under the baker. 'The farmer grows vegetables.' Vegetables under the farmer. 'The builder builds a house.' House under the builder. 'Each worker, the thing they make.'",
  }, [
    "Adult: baker, bread. Farmer, vegetables. Builder, house. Place each product under its worker.",
    "Adult: 'Baker. Bread.' 'Farmer. Vegetables.'",
    "Adult: place each product card slowly under its worker.",
    "Lay the three worker cards and place each product beneath, naming both. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "ss-prek-workers-guided", title: "Who makes the bread?",
    skillId: workers, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["worker-cards"],
    prompt: "Adult: hold up the bread card. 'Who makes the bread?' Wait for a point, look or tap on a worker.",
    choices: choices(["Baker", "Farmer", "Builder"], 0),
  }, [
    "Adult: bread card. 'Who makes it?' Wait.",
    "Adult: 'Bread. Who?'",
    "Adult: worker cards in fixed places; a look or reach is the answer.",
    "Hold up the bread card with the three workers in reach and wait. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-workers-independent", title: "Match all three",
    skillId: workers, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["worker-cards", "product-cards"],
    prompt: "Adult: lay out the three workers and hand over the three products mixed. Say only 'Match them.' Record independent when all three land under the right worker with no cue.",
    choices: [
      { id: "w-baker", label: "Bread", value: "Baker", correct: true },
      { id: "w-farmer", label: "Vegetables", value: "Farmer", correct: true },
      { id: "w-builder", label: "House", value: "Builder", correct: true },
    ],
  }, [
    "Adult: 'Match them.' Wait. Name what one worker does only if needed and record prompted.",
    "Adult: 'Match.'",
    "Adult: the child drags or points product-then-worker for you to place.",
    "Workers laid out, products in reach; wait for reaches. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-workers-independent-choice", title: "What does the farmer grow?",
    skillId: workers, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["product-cards"],
    prompt: "Adult: hold up the farmer card and ask 'What does the farmer grow?' Wait for a point, look or tap on a product.",
    choices: choices(["Vegetables", "House", "Bread"], 0),
  }, [
    "Adult: farmer card. 'What does the farmer grow?' Wait.",
    "Adult: 'Farmer. Grows?'",
    "Adult: product cards fixed; a look or reach is the answer.",
    "Hold up the farmer card with the three products in reach and wait. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-workers-formative", title: "Matched alone?",
    skillId: workers, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["worker-cards"],
    prompt: "Adult: watch the three matches. All three with no cue means the token-for-item store play comes next. Needing 'what does the baker do?' means more helper books and visits first. Record the observation level.",
    choices: choices(["All three matched alone", "Matched after I named the jobs", "Not today"], 0),
    rubric: observationRubric(
      ["matches workers to what they make", "All three products placed under the right worker after 'match them' alone", "Placed correctly after the adult names what each worker does."],
      ["matches", "Correct worker-product pairs.", "None or one.", "Two.", "Three."],
    ),
  }, [
    "Adult: watch the matching.",
    "Adult: watch.",
    "Adult: watch the reaches.",
    "Watch the reaches; record the level.",
  ], CTX),
  play({
    id: "ss-prek-workers-reteach", title: "Pretend to be the baker",
    skillId: workers, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["worker-cards"],
    prompt: "Adult: if cards stay abstract, act it out. Put on an apron: 'I am the baker.' Knead play dough into a loaf: 'I make bread!' Hand the loaf to the child. Then a hard hat and blocks: 'I am the builder. I build a house!' Doing the job makes the match real, then back to the cards.",
  }, [
    "Adult: apron and play-dough bread. 'Baker makes bread.' Hard hat and blocks. 'Builder builds a house.' Then cards.",
    "Adult: 'Baker. Bread!' Knead. 'Builder. House!' Build.",
    "Adult: act each job slowly and hand the product to the child.",
    "Put on an apron, knead a dough loaf and hand it over; then the hat and blocks. Record engagement.",
  ], CTX),
  play({
    id: "ss-prek-workers-transfer", title: "Who made this?",
    skillId: workers, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-bakery-visit"],
    assetRefs: ["worker-cards"],
    prompt: "Adult, at a bakery or with bread at home: 'Who made this bread?' Hold out two worker cards and wait.",
    choices: choices(["Baker", "Builder"], 0),
  }, [
    "Adult: bread in hand. 'Who made this?' Two cards.",
    "Adult: 'Bread. Who?'",
    "Adult: two cards in hand; a look is the answer.",
    "Hold the bread and two cards; wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "ss-prek-workers-summative", title: "Four workers, four products",
    skillId: workers, type: "match", phase: "summative", difficulty: "core",
    assetRefs: ["worker-cards", "product-cards"],
    prompt: "Adult: add a fourth pair (doctor and bandage). Lay out four workers and hand over four products mixed with only 'Match them.' Three of four correct with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: [
      { id: "s-baker", label: "Bread", value: "Baker", correct: true },
      { id: "s-farmer", label: "Vegetables", value: "Farmer", correct: true },
      { id: "s-builder", label: "House", value: "Builder", correct: true },
      { id: "s-doctor", label: "Bandage", value: "Doctor", correct: true },
    ],
    rubric: observationRubric(
      ["matches four workers to what they make or use", "Three or four of four products placed under the right worker after 'match them' alone", "Placed correctly after the adult names the jobs."],
      ["pairs", "Correct pairs.", "Fewer than two.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: four workers, four products. 'Match them.' Wait.",
    "Adult: 'Match.' Four.",
    "Adult: the child drags or points each pair.",
    "Four workers laid out, products in reach; wait for reaches. Record each level. Stop when the learner signals done.",
  ], CTX),
];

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
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("Our Classroom Day", "rule cards, class photos, the first-next-last strip, worker and product cards, an apron and a hard hat"),
  assets,
  activities,
};

export const socialStudiesPreKFall2026: ContentPack = sealPreKPack(draft, [rules, dayOrder, workers],
  "K12-5: first PRE_K-labelled Chrono pack. Our Classroom Day: pictured rules at circle time, the class day in first-next-last order, and workers matched to what they make; observation-ladder rubrics, adaptive seating honoured.");
