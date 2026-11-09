/**
 * Social-emotional learning, PreK — Fall 2026 (K12-5, Harmony).
 *
 * Circle Time with Pip: Pip is a soft hand puppet whose face the adult
 * changes (happy, sad, mad photo cards clipped to its hand). Three skills
 * from `k12w5-prek-social`:
 *   1. aivo.social.prek.match-feeling-faces — match a happy, sad or mad photo
 *      card to the feeling Pip shows;
 *   2. aivo.social.prek.copy-slow-breathing — copy "smell the flower, blow the
 *      pinwheel" for three breaths in a calm moment;
 *   3. aivo.social.prek.respond-to-greeting — answer a hello with a wave, nod,
 *      sign, look or greeting button.
 *
 * SEL evidence is the teachable move the learner made; it never declares a
 * feeling wrong, never requires eye contact or stillness, and never scores
 * a child's regulation state. Breathing is taught only in calm moments.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sealPreKPack, sequenceStrip } from "./prek-shared.js";

const faces = "aivo.social.prek.match-feeling-faces";
const breathing = "aivo.social.prek.copy-slow-breathing";
const greeting = "aivo.social.prek.respond-to-greeting";
const CTX = "circle-time-with-pip";

const assets: Asset[] = [
  labeledCards("feeling-cards", [{ label: "Happy", fill: "#fff3b0" }, { label: "Sad", fill: "#cfe3f5" }, { label: "Mad", fill: "#f7c5b8" }], "Three feeling photo cards: a happy child smiling, a sad child with a downturned mouth, a mad child with a furrowed brow."),
  labeledCards("pip", [{ label: "Pip the puppet", fill: "#e2c2f0" }], "Pip, a soft purple hand puppet with a clip on its hand for a feeling card."),
  sequenceStrip("breath-strip", ["Smell the flower", "Blow the pinwheel"], "A two-frame breathing strip: smell the flower (breathe in), blow the pinwheel (breathe out)."),
  labeledCards("greeting-ways", [{ label: "Wave", fill: "#eef4f1" }, { label: "Nod", fill: "#eef4f1" }, { label: "Hello button", fill: "#eef4f1" }], "Three ways to answer a hello: a wave, a nod, and a 'hello' AAC button."),
];

const activities: Activity[] = [
  play({
    id: "sel-prek-orient", title: "Circle time with Pip",
    skillId: greeting, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["pip"],
    prompt: "Adult: bring Pip out at circle. 'This is Pip. Pip says hello to everyone.' Today you only watch: does the child answer Pip's hello in any way, match a feeling card to Pip's face, and copy slow breathing in a calm moment? Record independent, prompted, partner-assisted or not observed. A look toward Pip counts as a response; eye contact is never required.",
  }, [
    "Adult: Pip says hello. Today we only watch how the child answers.",
    "Adult: 'Pip. Hello!'",
    "Adult: Pip waves slowly at the child's eye level; any response or none is simply noted.",
    "Bring Pip to the mat and wave slowly. Record engagement only.",
  ], CTX),

  // ── respond to a greeting ──
  play({
    id: "sel-prek-greet-instruction", title: "Pip says hello",
    skillId: greeting, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["pip", "greeting-ways"],
    prompt: "Adult: Pip waves to another adult, who waves back. 'Hello, Pip!' Pip waves to you; you nod. Pip waves to the hello button; you press it: 'Hello!' 'When someone says hello, we can wave, nod, sign, look or press. Any way is a good way.'",
  }, [
    "Adult: Pip waves to a grown-up who waves back, nods back, presses the button. 'Any way is a good way.'",
    "Adult: 'Hello!' Wave. Nod. Button.",
    "Adult: show the three ways slowly with the button in reach.",
    "Pip waves to another adult who waves, nods and presses the button in turn. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "sel-prek-greet-guided", title: "Pip says hello to you",
    skillId: greeting, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: Pip waves and says the child's name and 'hello'. Wait. If nothing comes, model a wave with your own hand and record prompted. Then ask 'Which way did you say hello?'",
    choices: choices(["Wave", "Nod", "Hello button"], 0),
  }, [
    "Adult: Pip waves to the child. Wait. Model a wave only if needed.",
    "Adult: 'Hello, [name]!' Wait.",
    "Adult: Pip waves with the button in reach; a look, reach or press counts.",
    "Pip waves at the learner's eye level with the button in reach. Record the level before modeling.",
  ], CTX),
  play({
    id: "sel-prek-greet-independent", title: "Hello at the door",
    skillId: greeting, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: at arrival, greet the child by name and wait. Record independent when the child responds (wave, nod, sign, sound, look toward you or button) to the greeting alone, on two of three mornings.",
    choices: choices(["Responded to the hello alone", "Responded after I modeled a wave", "No response this morning"], 0),
  }, [
    "Adult: 'Good morning, [name]!' Wait. Model only if needed.",
    "Adult: 'Hello!' Wait.",
    "Adult: greet with the button in reach; any directed response counts.",
    "Greet by name at eye level with the button in reach; wait. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-greet-independent-match", title: "Which way is a hello?",
    skillId: greeting, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: show three short clips or photos of classmates (a wave, a nod, a button press) and let the child place each on the matching way card.",
    choices: [
      { id: "g-wave", label: "Friend waving", value: "Wave", correct: true },
      { id: "g-nod", label: "Friend nodding", value: "Nod", correct: true },
      { id: "g-button", label: "Friend pressing the button", value: "Hello button", correct: true },
    ],
  }, [
    "Adult: 'Which way is this friend saying hello?' Place it.",
    "Adult: 'Which way?'",
    "Adult: the child drags or points photo-then-card.",
    "Lay the three way cards and the three photos; wait for reaches. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-greet-formative", title: "Answered the hello?",
    skillId: greeting, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: a peer says hello to the child. A response to the peer's hello alone means toy-passing play comes next. Needing your model means more Pip hellos at circle. Record the observation level.",
    choices: choices(["Answered the friend alone", "Answered after my model", "Did not respond today"], 0),
    rubric: observationRubric(
      ["answers a greeting", "Wave, nod, sign, sound, look toward the greeter or button press after the greeting alone", "Responds after the adult models a wave or taps the button."],
      ["directed", "The response is directed to the greeter.", "No response.", "A response not directed to the greeter.", "A directed response."],
    ),
  }, [
    "Adult: a friend says hello. Wait.",
    "Adult: friend: 'Hello!' Wait.",
    "Adult: button in reach; wait.",
    "A peer greets at eye level; wait. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-greet-reteach", title: "Hello with a high five",
    skillId: greeting, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["pip"],
    prompt: "Adult: if a wave is hard to start, give the hello something to land on. Pip holds up a flat hand: 'Hello! High five?' Any touch of Pip's hand is the answer. Then Pip's hand moves a little further away, so the child reaches, and later Pip just waves. Touch first, reach next, wave last.",
  }, [
    "Adult: Pip holds up a flat hand for a high five. Then a little further. Then a wave.",
    "Adult: 'Hello! High five?'",
    "Adult: Pip's flat hand in reach; a touch is the answer.",
    "Pip holds a flat hand within reach; wait for a touch. Record engagement.",
  ], CTX),
  play({
    id: "sel-prek-greet-transfer", title: "Hello to the neighbour",
    skillId: greeting, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-neighbour-greeting"],
    assetRefs: ["greeting-ways"],
    prompt: "Adult, at home: when a familiar neighbour or relative says hello, wait and watch how the child answers.",
    choices: choices(["Waved, nodded, looked or pressed", "No response"], 0),
  }, [
    "Adult: neighbour says hello. Wait.",
    "Adult: 'Hello!' Wait.",
    "Adult: button in reach; wait.",
    "Wait after the greeting; record the level.",
  ], CTX),
  play({
    id: "sel-prek-greet-summative", title: "Hellos across a week",
    skillId: greeting, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["greeting-ways"],
    prompt: "Adult: note the arrival greeting on four mornings. A directed response to the greeting alone on three of four mornings is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Three or four mornings alone", "One or two mornings", "Only after my model"], 0),
    rubric: observationRubric(
      ["answers greetings across the week", "Directed response after the greeting alone on three or four of four mornings", "After the adult models or taps the button."],
      ["mornings", "Mornings with a directed response.", "None.", "One or two.", "Three or four."],
    ),
  }, [
    "Adult: four mornings. Greet. Wait.",
    "Adult: 'Hello!' Four mornings.",
    "Adult: button in reach each morning.",
    "Greet at eye level each morning and wait; record each level.",
  ], CTX),

  // ── match feeling faces ──
  play({
    id: "sel-prek-faces-instruction", title: "Pip's face shows a feeling",
    skillId: faces, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["pip", "feeling-cards"],
    prompt: "Adult: clip the happy card to Pip. 'Pip's mouth goes up. Pip is happy.' Hold the happy photo card next to Pip: 'Same.' Swap to sad: 'Pip's mouth goes down. Sad. Same as this card.' Mad: 'Eyebrows down. Mad. Same.' 'We match the face to the card.'",
  }, [
    "Adult: Pip happy, match the happy card. Sad, sad card. Mad, mad card. 'Same.'",
    "Adult: 'Happy. Same.' 'Sad. Same.'",
    "Adult: hold each card next to Pip's face slowly.",
    "Clip each feeling to Pip in turn and hold the matching card beside it. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "sel-prek-faces-guided", title: "Which card is Pip?",
    skillId: faces, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["feeling-cards"],
    prompt: "Adult: Pip shows sad. Hold out the three cards. 'Which card is the same as Pip?' Wait. Name the feeling only if needed and record prompted.",
    choices: choices(["Happy", "Sad", "Mad"], 1),
  }, [
    "Adult: Pip sad. 'Which card is the same?' Wait.",
    "Adult: 'Pip. Which card?'",
    "Adult: cards fixed; a look or reach is the answer.",
    "Pip shows sad with the three cards in reach; wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-faces-independent", title: "Match Pip three times",
    skillId: faces, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["feeling-cards"],
    prompt: "Adult: Pip shows mad, then happy, then sad; after each, hold out the cards and wait. Record independent when three of three match with no cue. The child's own feeling is never asked here.",
    choices: choices(["Mad", "Happy", "Sad"], 0),
  }, [
    "Adult: mad, happy, sad. Cards out. Wait each time.",
    "Adult: 'Which card?' Three times.",
    "Adult: cards fixed; reach or gaze counts.",
    "Pip changes faces; cards in reach; wait each time. Record each level.",
  ], CTX),
  play({
    id: "sel-prek-faces-independent-match", title: "Match the storybook faces",
    skillId: faces, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["feeling-cards"],
    prompt: "Adult: open a storybook to three characters with clear expressions and let the child place a feeling card on each.",
    choices: [
      { id: "fc-happy", label: "Character smiling at a cake", value: "Happy", correct: true },
      { id: "fc-sad", label: "Character crying over a dropped ice cream", value: "Sad", correct: true },
      { id: "fc-mad", label: "Character stamping with eyebrows down", value: "Mad", correct: true },
    ],
  }, [
    "Adult: 'Which card is the same as this face?' One character at a time.",
    "Adult: 'Same?'",
    "Adult: the child drags or points card-then-character.",
    "Open the book flat with the cards in reach; wait for reaches. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-faces-formative", title: "Matched the face alone?",
    skillId: faces, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["feeling-cards"],
    prompt: "Adult: Pip shows happy; hold out the cards. A match with no cue means the feeling check-in board comes next. Needing the feeling named means more Pip face play. Record the observation level.",
    choices: choices(["Matched alone", "Matched after I named it", "Did not choose today"], 0),
    rubric: observationRubric(
      ["matches a feeling card to the face shown", "Three of four cards match after 'which card is the same?' alone", "Matches after the adult names the feeling."],
      ["matches", "Cards matching Pip's face.", "Fewer than two of four.", "Two of four.", "Three or four of four."],
    ),
  }, [
    "Adult: Pip happy. Cards out. Wait.",
    "Adult: 'Which card?'",
    "Adult: cards fixed; wait.",
    "Pip happy; cards in reach; wait. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-faces-reteach", title: "Make the face in the mirror",
    skillId: faces, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["feeling-cards"],
    prompt: "Adult: if photos are hard to read, feel the face first. Sit by a mirror together. Make a big happy face: 'Mouth up!' Hold the happy card next to the mirror. Big sad face: 'Mouth down.' Sad card. The child's own face in the mirror becomes the card. No one has to make a face they do not want to.",
  }, [
    "Adult: mirror. Happy face, happy card. Sad face, sad card. Nobody has to make a face.",
    "Adult: 'Mouth up. Happy.' Mirror.",
    "Adult: make each face in the mirror slowly and hold the card beside it.",
    "Sit at the mirror with the cards; make each face and hold the card beside the mirror. Record engagement.",
  ], CTX),
  play({
    id: "sel-prek-faces-transfer", title: "The feeling in the cartoon",
    skillId: faces, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-cartoon-pause"],
    assetRefs: ["feeling-cards"],
    prompt: "Adult, at home: pause a cartoon on a clearly sad face. Hold out two cards. 'Which card is the same?'",
    choices: choices(["Sad", "Happy"], 0),
  }, [
    "Adult: pause on a sad face. Two cards. Wait.",
    "Adult: 'Same?'",
    "Adult: two cards in hand; a look is the answer.",
    "Pause the screen; hold two cards; wait. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-faces-summative", title: "Six faces, six cards",
    skillId: faces, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["feeling-cards"],
    prompt: "Adult: Pip shows six faces across the session (two of each feeling, mixed); after each, hold out the cards and wait. Five of six matched with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six matched alone", "Three or four matched", "Matched only after I named them"], 0),
    rubric: observationRubric(
      ["matches feeling cards across a session", "Five or six of six cards match after 'which card is the same?' alone", "After the adult names the feeling."],
      ["matched", "Faces matched.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six faces, cards out each time.",
    "Adult: 'Which card?' Six times.",
    "Adult: cards fixed; wait each time.",
    "Six faces with cards in reach; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── copy slow breathing ──
  play({
    id: "sel-prek-breath-instruction", title: "Smell the flower, blow the pinwheel",
    skillId: breathing, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["breath-strip"],
    prompt: "Adult, in a calm moment only: hold a flower card to your nose. 'Smell the flower.' Breathe in slowly. Hold a pinwheel. 'Blow the pinwheel.' Breathe out slowly so it spins. Three times. 'Slow breaths are a tool we practise when we are calm, so they are ready when a big feeling comes.'",
  }, [
    "Adult: flower, breathe in. Pinwheel, breathe out so it spins. Three times. Only when calm.",
    "Adult: 'Smell.' In. 'Blow.' Out.",
    "Adult: model slowly with the pinwheel where the child can see it spin.",
    "In a calm moment, model three slow breaths with the pinwheel spinning. Let the learner watch, try or pass.",
  ], CTX),
  play({
    id: "sel-prek-breath-guided", title: "Breathe with me",
    skillId: breathing, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["breath-strip"],
    prompt: "Adult: hold the pinwheel in front of the child. 'Smell the flower... blow the pinwheel.' Breathe together for three breaths. Then ask 'What made the pinwheel spin?'",
    choices: choices(["Blowing out", "Smelling in"], 0),
  }, [
    "Adult: pinwheel in front of the child; breathe together three times. 'What made it spin?'",
    "Adult: 'Smell. Blow.' Together.",
    "Adult: hold the pinwheel close; the spin shows the breath; a look at the pinwheel counts.",
    "Hold the pinwheel close and breathe alongside; record whether the learner's breath moved it.",
  ], CTX),
  play({
    id: "sel-prek-breath-independent", title: "Three breaths after the model",
    skillId: breathing, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["breath-strip"],
    prompt: "Adult, calm moment: model one slow breath with the flower and pinwheel, then hold the pinwheel out and wait. Record independent when the child copies three slow breaths shown by the pinwheel moving or a hand on the belly rising, after the single model.",
    choices: choices(["Three slow breaths alone", "Breaths with me breathing alongside", "Not today"], 0),
  }, [
    "Adult: model once, then hold the pinwheel out. Wait for three breaths.",
    "Adult: 'Smell. Blow.' Your turn.",
    "Adult: pinwheel in reach of the breath; the spin is the evidence.",
    "Model once and hold the pinwheel close; count the spins. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-breath-independent-order", title: "Which comes first?",
    skillId: breathing, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["breath-strip"],
    prompt: "Adult: hold out the flower and the pinwheel. 'Which do we do first?' Wait for a point, look or tap.",
    choices: choices(["Smell the flower", "Blow the pinwheel"], 0),
  }, [
    "Adult: flower and pinwheel. 'First?' Wait.",
    "Adult: 'First?'",
    "Adult: both in fixed places; a look or reach is the answer.",
    "Hold both out and wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-breath-formative", title: "Did the pinwheel spin three times?",
    skillId: breathing, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["breath-strip"],
    prompt: "Adult: model once and wait. Three spins alone means the calm-space routine comes next. Fewer, or only alongside you, means more pinwheel play when calm. This records a learned strategy, never the child's calm. Record the observation level.",
    choices: choices(["Three spins alone", "Spins only with me", "No spins today"], 0),
    rubric: observationRubric(
      ["copies slow breathing in a calm moment", "Three slow breaths, shown by the pinwheel or a belly hand, after one model", "With the adult breathing alongside and holding the pinwheel."],
      ["breaths", "Slow breaths observed.", "None.", "One or two.", "Three."],
    ),
  }, [
    "Adult: model once. Wait. Count spins.",
    "Adult: 'Your turn.'",
    "Adult: pinwheel close; count spins.",
    "Model once; hold the pinwheel close; count. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-breath-reteach", title: "Blow the feather",
    skillId: breathing, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["breath-strip"],
    prompt: "Adult: if the pinwheel needs too strong a breath, use a feather on a flat palm. 'Smell the flower... blow the feather.' The lightest breath lifts it. Then a cotton ball across the table, then back to the pinwheel. Make the breath easy to see before making it long.",
  }, [
    "Adult: feather on your palm. Smell, then blow the feather. Then a cotton ball. Then the pinwheel.",
    "Adult: 'Blow the feather.'",
    "Adult: hold the feather close; the lift shows the breath.",
    "Hold a feather on your palm near the learner and model; wait for a breath that lifts it. Record engagement.",
  ], CTX),
  play({
    id: "sel-prek-breath-transfer", title: "Blow the bubbles slowly",
    skillId: breathing, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-bubbles"],
    assetRefs: ["breath-strip"],
    prompt: "Adult, at home with bubbles: 'Smell the flower... blow the bubbles.' A slow breath makes big bubbles. Wait for three.",
    choices: choices(["Three slow bubble breaths", "Quick puffs", "Not today"], 0),
  }, [
    "Adult: bubble wand. 'Smell... blow.' Wait for three slow breaths.",
    "Adult: 'Blow slow.'",
    "Adult: hold the wand close; bubbles show the breath.",
    "Hold the wand close and model once; count slow breaths. Record the level.",
  ], CTX),
  play({
    id: "sel-prek-breath-summative", title: "Slow breaths on three calm days",
    skillId: breathing, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["breath-strip"],
    prompt: "Adult: on three calm days, model one breath and hold out the pinwheel. Three slow breaths after the single model on two of three days is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Three breaths on two or three days", "Three breaths once", "Only alongside me"], 0),
    rubric: observationRubric(
      ["copies slow breathing across calm days", "Three slow breaths after one model on two or three of three days", "With the adult breathing alongside."],
      ["days", "Days with three slow breaths.", "None.", "One.", "Two or three."],
    ),
  }, [
    "Adult: three calm days, model once, wait.",
    "Adult: 'Your turn.' Three days.",
    "Adult: pinwheel close each day.",
    "Model once each calm day; count spins; record each level.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "sel-prek-fall-2026",
  title: "SEL · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-social"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("Circle Time with Pip", "the Pip puppet, feeling photo cards, a pinwheel, a feather and a hello button"),
  assets,
  activities,
};

export const selPreKFall2026: ContentPack = sealPreKPack(draft, [faces, breathing, greeting],
  "K12-5: first PRE_K-labelled Harmony pack. Circle Time with Pip: answering a hello, matching feeling faces, copying slow breathing in calm moments; observation-ladder rubrics, no feeling ever scored wrong, no eye contact or stillness required.");
