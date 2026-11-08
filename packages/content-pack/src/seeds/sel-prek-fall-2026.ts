/**
 * Social-emotional learning, PreK — Fall 2026 (K12-5 B09, Harmony).
 *
 * First PRE_K-labelled Harmony pack, on the draft `k12w5-prek-social`
 * repair graph (early-childhood specialist review pending). One play
 * routine, Puppet Friends: a bear puppet who shows clear feelings, three
 * feeling photo cards, a hello routine, and side-by-side play with a toy
 * car and a peer or a second puppet.
 *
 *   1. aivo.social.prek.match-feeling-faces — match a happy, sad or mad card
 *      to the puppet that feels the same way;
 *   2. aivo.social.prek.respond-to-greeting — wave, nod, look, sign or
 *      press a button when someone says hello;
 *   3. aivo.social.prek.exchange-toy-play — hand a toy to a friend or take a
 *      toy a friend offers while playing side by side.
 *
 * SEL evidence records the teachable move the learner made in context. It
 * never declares a feeling wrong, never requires eye contact, stillness or
 * emotional conformity, and never scores a child's regulation state. Checks
 * are observations on the PreK ladder (see prek-shared.ts). Nothing is
 * timed.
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

const feelingFaces = "aivo.social.prek.match-feeling-faces";
const greeting = "aivo.social.prek.respond-to-greeting";
const exchange = "aivo.social.prek.exchange-toy-play";

function face(cx: number, mouth: string, brows = ""): string {
  return `<circle cx="${cx}" cy="60" r="34" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><circle cx="${cx - 12}" cy="52" r="4" fill="#333"/><circle cx="${cx + 12}" cy="52" r="4" fill="#333"/>${mouth}${brows}`;
}
const FEELING_CARDS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 120"><rect width="330" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="115" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="220" y="10" width="100" height="100" rx="8" fill="#fff"/></g>${face(60, `<path d="M44 72 q16 14 32 0" stroke="#a66" stroke-width="3" fill="none"/>`)}${face(165, `<path d="M149 80 q16 -12 32 0" stroke="#a66" stroke-width="3" fill="none"/>`, `<path d="M145 42 l12 4 M185 42 l-12 4" stroke="#333" stroke-width="2"/>`)}${face(270, `<path d="M254 78 h32" stroke="#a66" stroke-width="3"/>`, `<path d="M252 40 l14 8 M288 40 l-14 8" stroke="#333" stroke-width="3"/>`)}</svg>`;
const PUPPET_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" fill="#fff"/><circle cx="50" cy="40" r="16" fill="#8d6e63"/><circle cx="110" cy="40" r="16" fill="#8d6e63"/><circle cx="80" cy="80" r="50" fill="#a1887f" stroke="#5d4037" stroke-width="3"/><circle cx="64" cy="70" r="5" fill="#333"/><circle cx="96" cy="70" r="5" fill="#333"/><ellipse cx="80" cy="92" rx="16" ry="11" fill="#d7ccc8"/><circle cx="80" cy="88" r="5" fill="#333"/><path d="M68 102 q12 10 24 0" stroke="#5d4037" stroke-width="3" fill="none"/></svg>`;
const HELLO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 120"><rect width="220" height="120" fill="#fff"/><path d="M40 100 v-40 q0 -10 10 -10 q10 0 10 10 v-20 q0 -10 10 -10 q10 0 10 10 v-10 q0 -10 10 -10 q10 0 10 10 v16 q0 -10 10 -10 q10 0 10 10 v44 q0 20 -20 20 h-30 q-20 0 -20 -20z" fill="#fcd7a1" stroke="#c8956c" stroke-width="3"/><path d="M130 40 q10 -10 20 0 M130 60 q15 -15 30 0 M130 80 q20 -20 40 0" stroke="#4a90d9" stroke-width="3" fill="none"/><rect x="160" y="20" width="50" height="50" rx="8" fill="#fff" stroke="#2e8b57" stroke-width="3"/><text x="185" y="52" font-family="sans-serif" font-size="14" text-anchor="middle" fill="#2e8b57">HI</text></svg>`;
const SIDE_BY_SIDE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 120"><rect width="260" height="120" fill="#fff"/><circle cx="60" cy="40" r="20" fill="#fcd7a1" stroke="#c8956c" stroke-width="2"/><rect x="40" y="62" width="40" height="40" rx="8" fill="#4a90d9"/><circle cx="200" cy="40" r="20" fill="#e8c39e" stroke="#b18a63" stroke-width="2"/><rect x="180" y="62" width="40" height="40" rx="8" fill="#e05252"/><rect x="105" y="78" width="50" height="20" rx="5" fill="#f4d35e" stroke="#9a7b10" stroke-width="2"/><circle cx="115" cy="100" r="6" fill="#333"/><circle cx="145" cy="100" r="6" fill="#333"/><path d="M85 85 h15 M160 85 h15" stroke="#333" stroke-width="3"/></svg>`;
const TOY_CAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 70"><rect width="120" height="70" fill="#fff"/><rect x="15" y="28" width="90" height="26" rx="6" fill="#f4d35e" stroke="#9a7b10" stroke-width="3"/><rect x="35" y="12" width="45" height="18" rx="4" fill="#fff59d" stroke="#9a7b10" stroke-width="3"/><circle cx="35" cy="56" r="9" fill="#333"/><circle cx="85" cy="56" r="9" fill="#333"/></svg>`;

const assets: Asset[] = [
  { id: "feeling-cards", kind: "inline_svg", src: FEELING_CARDS_SVG, alt: "Three feeling photo cards: a happy face with a smile, a sad face with a frown and drooping brows, and a mad face with a straight mouth and angled brows." },
  { id: "bear-puppet", kind: "inline_svg", src: PUPPET_SVG, alt: "A brown bear hand puppet with round ears and a small smile." },
  { id: "hello-card", kind: "inline_svg", src: HELLO_SVG, alt: "A waving hand with motion lines beside a green HI button." },
  { id: "side-by-side-play", kind: "inline_svg", src: SIDE_BY_SIDE_SVG, alt: "Two children sitting side by side with a yellow toy car between them, each reaching toward it." },
  { id: "toy-car", kind: "inline_svg", src: TOY_CAR_SVG, alt: "A small yellow toy car." },
];

const play = preKPlayFactory({
  contextTag: "context:puppet-friends",
  realObjects: "A large bear hand puppet, big laminated feeling photos, an AAC hello button and a chunky toy car too large to swallow are on the mat before each prompt",
});

const draft: Omit<ContentPack, "review"> = {
  id: "sel-prek-fall-2026",
  title: "Social-Emotional Learning · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-social"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult runs the puppet play with the real puppet, feeling photos and toy car beside the screen, which mirrors them; the child answers by pointing, waving, handing over a toy or saying a word. Evidence is recorded on the observation ladder as the move the child made, never as a judgement of how the child feels.",
      supports: ["adult-voiced puppet with real feeling photos beside the screen", "waving, nodding, pointing and handing over accepted in place of spoken answers"],
    },
    SUPPORTED: {
      description: "One puppet feeling, one hello or one toy at a time, with the adult modeling once before each new kind of task and then waiting; cards never exceed three and the puppet repeats a feeling or a hello on request.",
      supports: ["model-then-wait on every new task type", "one card or toy at a time with unlimited repeats"],
    },
    LOW_VERBAL: {
      description: "Pointing, a wave, a nod or one word ('sad', 'hi', 'car') is a complete answer; the adult names the cards before the child responds and never asks for a sentence or for eye contact.",
      supports: ["single-word, gesture or pointing answers", "adult names each card first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by pointing, eye gaze, reaching, a wave, handing over a toy or pressing a picture or greeting on AAC; nothing requires speech or eye contact, and the cards and toys stay in fixed places.",
      supports: ["eye gaze, reaching and waving recorded as answers", "AAC buttons for happy, sad, mad, hi and 'your turn'"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator voices the large puppet with big feeling photos and a chunky toy car on the mat; the screen only mirrors the table. The learner's reach, gaze, touch, hand-over or vocalization is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available. Regulation is never scored.",
      supports: ["large puppet, big feeling photos and chunky toy laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "sel-prek-orient", title: "Welcome, Puppet Friends",
      skillId: feelingFaces, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:puppet-friends"],
      assetRefs: ["bear-puppet", "feeling-cards"],
      prompt: "Bear the puppet is here to play. Adult: this first lesson only watches what the child already does. Bring out Bear, the three feeling cards and the toy car. Watch for three things: does the child match a feeling card to Bear's face, answer when Bear says hello, and pass a toy back and forth during play? Record each as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: bring out Bear, the feeling cards and the car. Say 'Bear came to play'. Today we only watch what the child already does.",
      "Adult: 'Bear! Cards. Car.' Bring them out and watch.",
      "Adult: place Bear, the cards and the car within reach and let the child look, reach or touch. Nothing to answer yet.",
      "Set the large puppet, the big feeling photos and the chunky car on the mat and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · match feeling faces ──
    play({
      id: "sel-prek-faces-instruction", title: "Bear feels happy, sad, mad",
      skillId: feelingFaces, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["bear-puppet", "feeling-cards"],
      prompt: "Adult: make Bear bounce and smile: 'Bear is happy!' Hold the happy card next to Bear's face: 'Same face. Happy.' Make Bear droop: 'Bear is sad.' Hold the sad card beside him: 'Same face. Sad.' Make Bear stamp: 'Bear is mad.' Mad card: 'Same face.' Say: 'We look at the face, we find the card with the same face. Every feeling is okay.'",
    }, [
      "Adult: Bear bounces, 'happy!', happy card beside his face. Bear droops, 'sad', sad card. Bear stamps, 'mad', mad card. 'Same face, same card.'",
      "Adult: Bear happy. Card. Bear sad. Card. Bear mad. Card.",
      "Adult: make each face with Bear slowly and hold the matching card beside it, pointing from face to card. No words needed from the child.",
      "Make each feeling with the large puppet and set the big matching photo beside its face. Offer the puppet to the learner's hands between feelings. The learner watches, reaches or passes.",
    ]),
    play({
      id: "sel-prek-faces-guided", title: "Bear is sad: which card?",
      skillId: feelingFaces, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["bear-puppet", "feeling-cards"],
      prompt: "Adult: make Bear droop and sniff. Say: 'Bear is sad. Which card has the sad face?' Point along the three cards. The child taps, points to or looks at the sad card.",
      choices: preKChoices(["Sad", "Happy", "Mad"], 0),
    }, [
      "Adult: Bear droops. 'Bear is sad. Which card is sad?' Point along the cards.",
      "Adult: Bear sad. 'Sad card?' Point along.",
      "Adult: hold Bear's sad face steady and the three cards in fixed places; wait for a reach, gaze or AAC 'sad'.",
      "Droop the large puppet and set the three big photos within reach. Record the reach or gaze before naming a card.",
    ]),
    play({
      id: "sel-prek-faces-independent", title: "Bear is mad: find the same face",
      skillId: feelingFaces, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["bear-puppet", "feeling-cards"],
      prompt: "Adult: make Bear stamp and huff, without naming the feeling. Say only: 'Find the same face.' Record independent if the child indicates the mad card with no cue; prompted if you had to say 'Bear is mad' first.",
      choices: preKChoices(["Happy", "Mad", "Sad"], 1),
    }, [
      "Adult: Bear stamps. 'Find the same face.' Wait. Say 'Bear is mad' only if needed and record prompted.",
      "Adult: Bear mad. 'Same face?' Wait.",
      "Adult: Bear's mad face steady, cards in fixed places; wait for a reach, gaze or button press.",
      "Make the puppet stamp and set the three photos in reach. Record the response level first; name the feeling only afterward if asked.",
    ]),
    play({
      id: "sel-prek-faces-formative", title: "Bear is happy: same face",
      skillId: feelingFaces, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["bear-puppet", "feeling-cards"],
      prompt: "Adult: make Bear bounce and grin, then say 'find the same face' and wait. If the child indicates the happy card with no cue, the next step is a feeling check-in board. If the child needs the feeling named, more puppet-face play with two cards comes next. Record the observation level.",
      choices: preKChoices(["Happy", "Sad", "Mad"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("matches a feeling card to the puppet's expression", "Picks the card with the same feeling as the puppet's face from three cards after 'find the same face' alone", "Picks the matching card after the adult names the feeling."),
          preKAccuracyCriterion("same-face", "The card chosen shows the same expression as the puppet.", "No card chosen, or a card chosen without looking at the puppet.", "A card chosen after a second look or a second showing.", "The matching card chosen after one showing."),
        ],
      },
    }, [
      "Adult: Bear bounces and grins. 'Find the same face.' Wait. Name the feeling only if needed.",
      "Adult: Bear happy. 'Same face?' Wait.",
      "Adult: Bear's happy face steady, cards fixed; wait for a reach, gaze or button press.",
      "Make the puppet grin and set the photos in reach. Record the level before any help. Not observed is a valid record.",
    ]),
    play({
      id: "sel-prek-faces-reteach", title: "Mirror faces",
      skillId: feelingFaces, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["feeling-cards"],
      prompt: "Adult: if the cards are hard to match, use your own face and a mirror. Hold the sad card, make a sad face in the mirror together: 'Sad face. Same as the card.' Then the happy card and a big grin. Faces that move, in a mirror, are easier to match than a still puppet. Then bring Bear back with two cards only.",
    }, [
      "Adult: mirror. Sad card, sad face together: 'same as the card'. Happy card, big grin. Then Bear with two cards.",
      "Adult: mirror. Sad face. Card. Happy face. Card. Then Bear.",
      "Adult: make each face in the mirror beside the card, pointing from your face to the card. The child watches or copies.",
      "Hold a large unbreakable mirror and one big photo at a time, making the face beside it. Offer the mirror to the learner. Record watching or copying; nothing is scored.",
    ]),
    play({
      id: "sel-prek-faces-transfer", title: "How does the rabbit in the book feel?",
      skillId: feelingFaces, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:storybook"],
      assetRefs: ["feeling-cards"],
      prompt: "Adult, at story time: open to a page where a character looks clearly sad or happy. 'Find the same face.' The child points to, looks at or presses the matching card.",
      choices: preKChoices(["Sad", "Happy"], 0),
    }, [
      "Adult: storybook page with a sad rabbit. 'Find the same face.' Wait.",
      "Adult: page. 'Same face?' Wait.",
      "Adult: page held steady, two cards fixed; wait for a reach, gaze or button press.",
      "Open a thick-page book to a clearly sad character and set two big photos in reach. Record the reach or gaze before helping.",
    ]),
    play({
      id: "sel-prek-faces-summative", title: "Four Bear faces",
      skillId: feelingFaces, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["bear-puppet", "feeling-cards"],
      prompt: "Adult: Bear shows four feelings in turn (mad, happy, sad, happy), each followed by 'find the same face' and a wait. Record the observation level for the set; three of four matched with no cue is the skill demonstrated.",
      choices: preKChoices(["Mad", "Happy"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("matches feeling cards to four puppet faces", "Picks the matching card for at least three of four puppet faces after 'find the same face' alone", "Picks matching cards after the adult names the feeling."),
          preKAccuracyCriterion("four-faces", "The card chosen matches the puppet's expression each time.", "Fewer than two of four matched.", "Two of four matched.", "Three or four of four matched."),
        ],
      },
    }, [
      "Adult: four Bear faces, one at a time. 'Find the same face.' Wait and record each; name the feeling only if needed.",
      "Adult: Bear face. 'Same face?' Wait. Four times.",
      "Adult: each face held steady, cards fixed; wait for a reach, gaze or button press each time.",
      "Four puppet faces in turn with the big photos in reach. Record the level for each before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · answer a hello ──
    play({
      id: "sel-prek-hello-instruction", title: "Bear says hello",
      skillId: greeting, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["bear-puppet", "hello-card"],
      prompt: "Adult: have Bear turn to you. Bear: 'Hello!' You wave back: 'Hello, Bear!' Bear turns to the AAC button; you press it: 'HI.' Bear nods; you nod back. Say: 'When someone says hello, we can wave, nod, look at them, make a sound or press the hi button. Any of those is a hello back.' Then Bear turns toward the child and waits.",
    }, [
      "Adult: Bear says 'hello'. You wave back. Bear nods, you nod. You press the hi button. 'Wave, nod, look, sound or button: any one is a hello back.'",
      "Adult: Bear: 'Hello!' Wave. Nod. Press hi.",
      "Adult: Bear says hello, you wave back slowly, nod, then press the hi button, pointing to each way. No words needed from the child.",
      "Have the large puppet greet you; wave, nod and press the big hi button in turn. Then turn the puppet toward the learner and wait. The learner watches, reaches or passes.",
    ]),
    play({
      id: "sel-prek-hello-guided", title: "How can you say hello back?",
      skillId: greeting, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["hello-card"],
      prompt: "Adult: Bear says hello to the child and the adult models a wave. Ask: 'How can you say hello back?' Any of the ways is right; the child waves, nods, presses the button or taps a picture of one.",
      choices: [
        { id: "hello-wave", label: "Wave", correct: true },
        { id: "hello-nod", label: "Nod", correct: true },
        { id: "hello-button", label: "Press the hi button", correct: true },
      ],
    }, [
      "Adult: Bear says hello, you wave. 'How can you say hello back?' Any way counts.",
      "Adult: Bear: 'Hello.' Wave. 'Your hello?'",
      "Adult: Bear says hello, you wave slowly, then hold the hi button and the wave picture steady; any gesture, look, sound or press counts.",
      "Have the puppet greet the learner and model a wave, with the big hi button in reach. Record any directed response: reach, look, sound or press. Eye contact is not required.",
    ]),
    play({
      id: "sel-prek-hello-independent", title: "Bear says hello to you",
      skillId: greeting, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["bear-puppet", "hello-card"],
      prompt: "Adult: Bear turns to the child and says 'Hello, [name]!' and then nothing else. Wait, in the child's own time. Record independent if the child waves, nods, looks toward Bear, makes a sound or presses the hi button with no model; prompted if you modelled a wave or tapped the button first.",
      choices: [
        { id: "back-wave", label: "Wave", correct: true },
        { id: "back-look", label: "Look or sound", correct: true },
        { id: "back-button", label: "Hi button", correct: true },
      ],
    }, [
      "Adult: Bear: 'Hello, [name]!' Then wait. Model a wave only if needed and record prompted.",
      "Adult: Bear: 'Hello!' Wait.",
      "Adult: Bear says hello and waits with the hi button in reach; any wave, look, sound or press counts.",
      "Have the puppet greet the learner by name and wait, with the big hi button in reach. Record any directed response before modeling. Not observed is a valid record.",
    ]),
    play({
      id: "sel-prek-hello-independent-match", title: "Hello back, bye back",
      skillId: greeting, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["hello-card", "bear-puppet"],
      prompt: "Adult: Bear says 'hello' then later 'bye-bye'. Say only: 'Answer Bear.' The child matches each greeting with a hello-back or a bye-back (wave, nod, button), on the screen or in real life. Record independent when both are answered with no model.",
      choices: [
        { id: "match-hello", label: "Bear says hello", value: "Hello back (wave, nod or HI button)", correct: true },
        { id: "match-bye", label: "Bear says bye-bye", value: "Bye back (wave or BYE button)", correct: true },
      ],
    }, [
      "Adult: Bear says hello, later bye-bye. 'Answer Bear.' Wait each time; model only if needed and record prompted.",
      "Adult: 'Hello.' Wait. 'Bye-bye.' Wait.",
      "Adult: Bear greets, then later says bye, with the hi and bye buttons in fixed places; any directed response counts.",
      "Have the puppet say hello and later bye-bye, with the big buttons in reach. Record any directed response each time before modeling.",
    ]),
    play({
      id: "sel-prek-hello-formative", title: "Did a hello come back?",
      skillId: greeting, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["hello-card"],
      prompt: "Adult: a familiar adult greets the child by name during the real arrival routine. If a wave, nod, look, sound or button press comes back with no model, the next step is passing a toy during play. If the child answers only after a modelled wave, more hello play with Bear comes next. Record the observation level.",
      choices: preKChoices(["Waved, nodded, looked, sounded or pressed hi", "Answered after a wave was modelled", "Did not respond today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("responds to a greeting", "Responds to 'hello, [name]' with a wave, nod, sign, vocalization, look toward the greeter or AAC greeting, within their own time and with no model", "Responds after the adult models a wave or taps the button."),
          preKAccuracyCriterion("directed-response", "The response is directed toward the greeter in some way.", "No response, or a response not directed at the greeter.", "A response after the greeting is repeated.", "A directed response after one greeting."),
        ],
      },
    }, [
      "Adult: real hello at arrival, by name. Wait. Did a hello come back without a model?",
      "Adult: 'Hello, [name].' Wait. Watch.",
      "Adult: greet by name with the hi button in reach; wait for any wave, look, sound or press.",
      "Greet the learner by name at arrival with the big hi button in reach and wait. Record any directed response before modeling. Not observed is a valid record.",
    ]),
    play({
      id: "sel-prek-hello-reteach", title: "Hello with a bounce",
      skillId: greeting, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["bear-puppet"],
      prompt: "Adult: if hellos go unanswered, add something the child loves to the hello. Bear says 'Hello!' and bounces into the child's lap, or the hi button makes a favorite sound. The hello becomes the start of a fun thing, so answering it starts to matter. Pair every hello with the bounce for a while; then let the bounce fade.",
    }, [
      "Adult: Bear says 'hello!' and bounces into the lap, or the hi button plays a favorite sound. Pair every hello with the fun thing for a while.",
      "Adult: Bear: 'Hello!' Bounce! Again.",
      "Adult: Bear says hello and bounces gently toward the child; the hi button plays a favorite sound. The child watches, reaches or presses.",
      "Have the puppet say hello and bounce gently onto the learner's lap or hands, with the big hi button set to a favorite sound. Record watching, reaching or pressing; nothing is scored.",
    ]),
    play({
      id: "sel-prek-hello-transfer", title: "Hello at the door",
      skillId: greeting, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-doorway"],
      assetRefs: ["hello-card"],
      prompt: "Adult, when a family member comes through the door: they say 'Hello, [name]!' and wait. The child waves, nods, looks, makes a sound or presses the hi button.",
      choices: [
        { id: "door-wave", label: "Wave", correct: true },
        { id: "door-button", label: "Hi button", correct: true },
      ],
    }, [
      "Adult: family member at the door: 'Hello, [name]!' Wait. Model a wave only if needed.",
      "Adult: 'Hello!' Wait.",
      "Adult: greeting at the door with the hi button in reach; any directed response counts.",
      "A family member greets by name at the door with the big hi button in reach and waits. Record any directed response before helping.",
    ]),
    play({
      id: "sel-prek-hello-summative", title: "Three hellos today",
      skillId: greeting, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["bear-puppet", "hello-card"],
      prompt: "Adult: three greetings across the day from familiar people (arrival, after nap, a peer at the table), each by name with a wait. Record the observation level for the set; two of three answered with a wave, nod, look, sound or button press and no model is the skill demonstrated.",
      choices: [
        { id: "sum-wave", label: "Wave or nod", correct: true },
        { id: "sum-look", label: "Look or sound", correct: true },
        { id: "sum-button", label: "Hi button", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("responds to three greetings across the day", "Responds with a directed wave, nod, sign, sound, look or AAC greeting to at least two of three greetings with no model", "Responds after the adult models a wave or taps the button."),
          preKAccuracyCriterion("three-hellos", "Each greeting gets a directed response in the learner's own time.", "No greeting answered.", "One of three answered.", "Two or three of three answered."),
        ],
      },
    }, [
      "Adult: three real greetings today, by name, then wait. Model only if needed and record prompted.",
      "Adult: 'Hello, [name].' Wait. Three times.",
      "Adult: each greeting with the hi button in reach; any directed response counts.",
      "Three greetings across the day with the big hi button in reach. Record any directed response each time before modeling. Stop if the learner signals done.",
    ]),

    // ── Skill 3 · pass a toy during play ──
    play({
      id: "sel-prek-toy-instruction", title: "Here you go, your turn",
      skillId: exchange, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["side-by-side-play", "toy-car"],
      prompt: "Adult: sit beside Bear with the toy car. Roll it once: 'Vroom.' Hold it out to Bear: 'Here you go, Bear.' Bear takes it and rolls it. Bear holds it out to you: 'Here you go.' You take it: 'Thank you!' Say: 'When we play side by side, we can hand a toy over and take a toy a friend holds out. Giving and taking, that is playing together.'",
    }, [
      "Adult: roll the car, hold it out to Bear: 'here you go'. Bear rolls it, holds it out to you, you take it: 'thank you'. 'Give and take.'",
      "Adult: 'Here you go.' Bear takes. Bear gives. 'Thank you.'",
      "Adult: hand the car to Bear slowly, then have Bear hold it out and take it back, pointing to each hand-over. No words needed from the child.",
      "Sit beside the large puppet with the chunky car. Hand it over, have the puppet hand it back, twice. Then hold the car out toward the learner and wait. The learner watches, reaches or passes.",
    ]),
    play({
      id: "sel-prek-toy-guided", title: "Who gets the car now?",
      skillId: exchange, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["side-by-side-play", "toy-car"],
      prompt: "Adult: the child has the car; Bear holds out his paws. Ask: 'Bear's paws are out. Who gets the car now?' The child hands the car to Bear, points to Bear or taps Bear on the screen.",
      choices: preKChoices(["Bear", "Me"], 0),
    }, [
      "Adult: Bear's paws out. 'Who gets the car now?' Wait.",
      "Adult: paws out. 'Car to who?'",
      "Adult: Bear's paws held out steady; a hand-over, a reach toward Bear, a gaze or AAC 'Bear' all count.",
      "Hold the puppet's paws out toward the learner holding the chunky car and wait. Record the hand-over, reach or gaze before guiding.",
    ]),
    play({
      id: "sel-prek-toy-independent", title: "Play side by side with the car",
      skillId: exchange, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["side-by-side-play", "toy-car"],
      prompt: "Adult: the child and a peer (or Bear) sit side by side with the car and a second toy. Say only: 'Play together.' Then wait and watch for at least two exchanges: handing a toy over, or taking a toy the friend holds out. Record independent if an exchange happens with no adult word or gesture; prompted if you said 'give one to Ana'.",
      choices: [
        { id: "car-to-friend", label: "Toy car", value: "friend's hands", correct: true },
        { id: "toy-from-friend", label: "Friend's toy", value: "my hands", correct: true },
      ],
    }, [
      "Adult: side by side with two toys. 'Play together.' Wait. Say 'give one to Ana' only if needed and record prompted.",
      "Adult: two toys. 'Play together.' Wait.",
      "Adult: toys within reach of both children; handing over, taking an offered toy, or pointing toy-then-friend for you to pass all count.",
      "Seat the learner beside the puppet or a peer with two chunky toys and wait. Record a hand-over or a take from an offered hand before guiding; hand-guided passing is partner-assisted.",
    ]),
    play({
      id: "sel-prek-toy-formative", title: "Was there a give or a take?",
      skillId: exchange, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["side-by-side-play"],
      prompt: "Adult: watch a few minutes of side-by-side play. If the child handed a toy over or took an offered toy with no adult word, the next step is rolling a ball back and forth. If exchanges only happened after 'give one to Ana', more side-by-side play with Bear comes next. Record the observation level. The exchange, not the smile or the look, is the evidence.",
      choices: preKChoices(["Handed a toy over or took an offered toy", "Exchanged after the adult said give one", "Kept all the toys today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("exchanges a toy during side-by-side play", "Hands a toy to a peer or takes a toy the peer holds out, at least twice in a session, with no adult word or gesture", "Exchanges after the adult says 'give one to Ana' or guides the peer to offer."),
          preKAccuracyCriterion("exchange-happened", "At least two exchanges happened in the session.", "No exchange in the session.", "One exchange in the session.", "Two or more exchanges in the session."),
        ],
      },
    }, [
      "Adult: watch side-by-side play. A give or a take with no word from you?",
      "Adult: watch. Give? Take?",
      "Adult: toys within reach of both; watch for a hand-over or a take from an offered hand.",
      "Seat the learner beside the puppet or a peer with chunky toys and wait. Record any give or take before any help. Not observed is a valid record.",
    ]),
    play({
      id: "sel-prek-toy-reteach", title: "Bear's paws are open",
      skillId: exchange, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["bear-puppet", "toy-car"],
      prompt: "Adult: if toys are not passing, make the give tiny and the take easy. Bear holds out open paws right under the child's car and waits, saying nothing. When the car touches the paws, Bear cheers and hands it straight back. A give that comes right back is a safe give. Do it many times; then let Bear keep the car for one little roll before giving it back.",
    }, [
      "Adult: Bear's open paws right under the car, silent. Car touches paws: Bear cheers and gives it straight back. Many times, then one little roll first.",
      "Adult: paws under the car. Wait. Cheer. Give back. Again.",
      "Adult: hold Bear's open paws just under the child's toy and wait; when it touches, cheer and return it at once. The child watches or releases.",
      "Hold the puppet's open paws right under the chunky car in the learner's hands and wait. Cheer at any release and return it at once. Record releasing or watching; nothing is scored.",
    ]),
    play({
      id: "sel-prek-toy-transfer", title: "Sandbox shovels",
      skillId: exchange, type: "match", phase: "transfer", difficulty: "stretch",
      tags: ["context:sandbox"],
      assetRefs: ["side-by-side-play"],
      prompt: "Adult, at the sandbox: the child and a friend each have a tool. Say only: 'Dig together.' Watch for a hand-over of a shovel or a take of a bucket a friend holds out; on the screen the child matches each toy to the hands it moves to.",
      choices: [
        { id: "sand-shovel", label: "My shovel", value: "Friend's hands", correct: true },
        { id: "sand-bucket", label: "Friend's bucket", value: "My hands", correct: true },
      ],
    }, [
      "Adult: sandbox, two tools. 'Dig together.' Wait; say 'give one' only if needed.",
      "Adult: sandbox. 'Dig together.' Wait.",
      "Adult: tools within reach of both; a hand-over, a take, or pointing tool-then-friend counts.",
      "Seat the learner beside a peer at the sand table with chunky tools and wait. Record a give or take before helping.",
    ]),
    play({
      id: "sel-prek-toy-summative", title: "Two play times, two friends",
      skillId: exchange, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["side-by-side-play", "toy-car"],
      prompt: "Adult: two side-by-side play times, with a different peer or puppet each time, each with only 'play together'. Record the observation level for the set; at least two exchanges in each play time with no adult word or gesture is the skill demonstrated.",
      choices: [
        { id: "sum-give", label: "My toy", value: "friend's hands", correct: true },
        { id: "sum-take", label: "Offered toy", value: "my hands", correct: true },
      ],
      rubric: {
        criteria: [
          preKObservationCriterion("exchanges toys across two play times", "Hands over or takes an offered toy at least twice in each of two play times with no adult word or gesture", "Exchanges after the adult says 'give one' or guides the peer to offer."),
          preKAccuracyCriterion("two-play-times", "Each play time has at least two exchanges.", "No exchange in either play time.", "Two exchanges in one play time.", "Two or more exchanges in both play times."),
        ],
      },
    }, [
      "Adult: two play times, different friend each time. 'Play together.' Wait; say 'give one' only if needed and record prompted.",
      "Adult: 'Play together.' Wait. Two play times.",
      "Adult: toys within reach of both children each time; gives, takes and pointing toy-then-friend all count.",
      "Two play times beside the puppet or a peer with chunky toys. Wait, record gives and takes each time before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const selPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [feelingFaces, greeting, exchange],
  "K12-5 B09: first PRE_K-labelled Harmony pack. Teaches matching feeling cards to a puppet's face, answering a hello and passing a toy during side-by-side play through the Puppet Friends routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; no task requires eye contact and no child's feeling or regulation is scored. Anchored on the draft k12w5-prek-social graph; early-childhood specialist review pending.",
);
