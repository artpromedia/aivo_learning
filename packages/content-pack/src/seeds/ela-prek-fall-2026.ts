/**
 * Reading (ELA), PreK — Fall 2026 (K12-5 B09, Sage).
 *
 * First PRE_K-labelled Sage pack, on the draft `k12w5-prek-reading` repair
 * graph (early-childhood specialist review pending). One play routine, the
 * Story Basket: a sturdy board book, "Farm Friends" (Dog, Duck and Cow),
 * three toy animals and a few picture cards, read aloud by an adult.
 *
 *   1. aivo.reading.prek.find-front-cover — show the front of the book and
 *      open it to start;
 *   2. aivo.reading.prek.find-named-pictures — point to the dog, the ball or
 *      the cup on a page when the word is said;
 *   3. aivo.reading.prek.find-the-character — point to the named character on
 *      a page showing two or more characters.
 *
 * Listening comprehension is recorded as listening, never as decoding; no
 * PreK task here asks the child to read. Checks are observations on the
 * PreK ladder (see prek-shared.ts). A child who is not attending to the
 * book is "not observed", never failure. Nothing is timed.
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

const frontCover = "aivo.reading.prek.find-front-cover";
const namedPictures = "aivo.reading.prek.find-named-pictures";
const character = "aivo.reading.prek.find-the-character";

const COVER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240"><rect width="200" height="240" fill="#fff"/><rect x="20" y="15" width="160" height="210" rx="8" fill="#9ccc65" stroke="#33691e" stroke-width="4"/><rect x="40" y="35" width="120" height="90" rx="6" fill="#fff" stroke="#33691e" stroke-width="2"/><circle cx="70" cy="80" r="18" fill="#c98b4a"/><circle cx="100" cy="80" r="18" fill="#f4d35e"/><circle cx="130" cy="80" r="18" fill="#eee" stroke="#333" stroke-width="2"/><circle cx="135" cy="76" r="5" fill="#333"/><text x="100" y="170" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#1b5e20">Farm Friends</text></svg>`;
const BOOK_DOWN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240"><rect width="200" height="240" fill="#fff"/><rect x="20" y="15" width="160" height="210" rx="8" fill="#7cb342" stroke="#33691e" stroke-width="4"/><rect x="60" y="180" width="80" height="24" rx="4" fill="#fff" stroke="#33691e" stroke-width="2"/><rect x="30" y="25" width="8" height="190" fill="#558b2f"/></svg>`;
const FARM_PAGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 130"><rect width="320" height="130" fill="#fff"/><rect x="0" y="95" width="320" height="35" fill="#a5d6a7"/><g stroke="#333" stroke-width="2"><ellipse cx="60" cy="75" rx="32" ry="22" fill="#c98b4a"/><circle cx="60" cy="42" r="16" fill="#c98b4a"/><circle cx="54" cy="40" r="2.5" fill="#222"/><circle cx="66" cy="40" r="2.5" fill="#222"/><ellipse cx="160" cy="78" rx="28" ry="20" fill="#f4d35e"/><circle cx="160" cy="46" r="13" fill="#f4d35e"/><path d="M170 46 l14 4 l-14 4z" fill="#f08c00"/><circle cx="156" cy="43" r="2.5" fill="#222"/><ellipse cx="260" cy="72" rx="40" ry="26" fill="#eee"/><circle cx="260" cy="38" r="17" fill="#eee"/><ellipse cx="248" cy="70" rx="9" ry="7" fill="#333"/><circle cx="254" cy="35" r="2.5" fill="#222"/><circle cx="266" cy="35" r="2.5" fill="#222"/></g><g font-family="sans-serif" font-size="12" text-anchor="middle" fill="#222"><text x="60" y="120">Dog</text><text x="160" y="120">Duck</text><text x="260" y="120">Cow</text></g></svg>`;
const TWO_FRIENDS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 130"><rect width="240" height="130" fill="#fff"/><rect x="0" y="95" width="240" height="35" fill="#a5d6a7"/><g stroke="#333" stroke-width="2"><ellipse cx="70" cy="75" rx="32" ry="22" fill="#c98b4a"/><circle cx="70" cy="42" r="16" fill="#c98b4a"/><circle cx="64" cy="40" r="2.5" fill="#222"/><circle cx="76" cy="40" r="2.5" fill="#222"/><ellipse cx="170" cy="78" rx="28" ry="20" fill="#f4d35e"/><circle cx="170" cy="46" r="13" fill="#f4d35e"/><path d="M180 46 l14 4 l-14 4z" fill="#f08c00"/><circle cx="166" cy="43" r="2.5" fill="#222"/></g></svg>`;
const CARDS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 120"><rect width="330" height="120" fill="#fff"/><g stroke="#333" stroke-width="2"><rect x="10" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="115" y="10" width="100" height="100" rx="8" fill="#fff"/><rect x="220" y="10" width="100" height="100" rx="8" fill="#fff"/></g><circle cx="60" cy="60" r="28" fill="#e05252"/><path d="M38 52 q22 16 44 0" stroke="#8a2a2a" stroke-width="3" fill="none"/><path d="M140 40 h50 l-6 45 h-38z" fill="#4a90d9" stroke="#1f4e85" stroke-width="2"/><path d="M190 50 q18 5 0 22" stroke="#1f4e85" stroke-width="3" fill="none"/><ellipse cx="270" cy="75" rx="36" ry="10" fill="#8d6e63"/><path d="M250 75 q0 -40 20 -40 q20 0 20 40z" fill="#a1887f" stroke="#5d4037" stroke-width="2"/></svg>`;

const assets: Asset[] = [
  { id: "farm-book-cover", kind: "inline_svg", src: COVER_SVG, alt: "The front cover of a green board book called Farm Friends, with a brown dog, a yellow duck and a white cow on the cover picture." },
  { id: "book-face-down", kind: "inline_svg", src: BOOK_DOWN_SVG, alt: "The same board book lying face down, showing its plain green back cover and spine." },
  { id: "farm-page", kind: "inline_svg", src: FARM_PAGE_SVG, alt: "A page from the book with three animals standing on grass: Dog, Duck and Cow, each with its name underneath." },
  { id: "two-friends-page", kind: "inline_svg", src: TWO_FRIENDS_SVG, alt: "A page showing two characters on the grass: Dog on the left and Duck on the right." },
  { id: "picture-cards", kind: "inline_svg", src: CARDS_SVG, alt: "Three picture cards: a red ball, a blue cup and a brown hat." },
];

const play = preKPlayFactory({
  contextTag: "context:story-basket",
  realObjects: "A real thick-page board book, three large toy animals (dog, duck, cow) and big picture cards are in the basket before each prompt",
});

const draft: Omit<ContentPack, "review"> = {
  id: "ela-prek-fall-2026",
  title: "Reading · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-reading"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_K12W5_DATE,
  defaultAdaptations: PREK_DEFAULT_ADAPTATIONS,
  levelAdaptations: preKLevelAdaptations({
    STANDARD: {
      description: "An adult reads the book aloud with the real book in the child's hands while the screen mirrors the page; the child answers by pointing, touching the page, placing a toy animal or saying a word. Evidence is recorded on the observation ladder as listening and attending, never as reading.",
      supports: ["adult reads every page aloud with the real book beside the screen", "toy animals accepted in place of spoken names"],
    },
    SUPPORTED: {
      description: "One page at a time, with the adult pointing once before each new kind of task and then waiting; pages show two or three things and the adult rereads a page as often as the child wants.",
      supports: ["point-then-wait on every new task type", "one page at a time with unlimited rereads"],
    },
    LOW_VERBAL: {
      description: "Pointing, touching the page or saying one word ('dog', 'duck') is a complete answer; the adult names the pictures before asking and never asks for a sentence.",
      supports: ["single-word or pointing answers", "adult names each picture first"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by pointing, eye gaze, reaching, placing a toy animal on the page or pressing a picture on AAC; nothing requires speech, and the pictures stay in fixed places on the page and the screen.",
      supports: ["eye gaze and reaching recorded as pointing", "AAC buttons for dog, duck, cow, ball, cup and 'again'"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator holds a thick-page adapted book with large toy animals on the mat and the screen only mirrors the page. The learner's reach, gaze or hand on the page is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available.",
      supports: ["thick-page book, large mouth-safe toy animals and big cards laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
    },
  }),
  assets,
  activities: [
    // ── Orientation probe ──
    play({
      id: "ela-prek-orient", title: "Welcome to the story basket",
      skillId: namedPictures, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:story-basket"],
      assetRefs: ["farm-book-cover", "farm-page"],
      prompt: "Dog, Duck and Cow live in this book. Adult: this first lesson only checks what the child already shows with books. Hand over the book and watch for three things: does the child turn it to the front and open it, point to a picture you name, and find the character you name on a page with two friends? Record what you see as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: say 'story time with Dog, Duck and Cow'. Hand over the book and the three toy animals. Today we only watch what the child already does with a book.",
      "Adult: 'Dog, Duck, Cow. Story time!' Hand over the book.",
      "Adult: place the book and the toy animals in front of the child and let them look, reach or turn pages. Nothing to answer yet.",
      "Set the thick-page book and the three large animals on the mat. Say the animals' names slowly and let the learner explore. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · find the front of the book ──
    play({
      id: "ela-prek-cover-instruction", title: "The front has the picture",
      skillId: frontCover, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["book-face-down", "farm-book-cover"],
      prompt: "Adult: lay the book face down. 'Hmm, no picture. This is the back.' Turn it over slowly. 'There they are! Dog, Duck and Cow. This is the front.' Tap the picture. 'When we find the front, we open it here and the story starts.' Open the cover. Close it, turn it face down again, and say: 'Your turn soon.'",
    }, [
      "Adult: book face down, 'no picture, the back'. Turn it, 'the front!'. Tap the picture, open it. 'Front, then open.'",
      "Adult: 'Back.' Turn. 'Front!' Open.",
      "Adult: turn the book from back to front slowly, tap the cover picture, open it. No words needed from the child.",
      "Lay the thick-page book face down on the mat, turn it over slowly, tap the big cover picture and open it. Repeat once with the learner's hand resting on yours if they like. The learner watches, reaches or passes.",
    ]),
    play({
      id: "ela-prek-cover-guided", title: "Which side is the front?",
      skillId: frontCover, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["farm-book-cover", "book-face-down"],
      prompt: "Adult: hold the book up and show the child both sides slowly. Ask: 'Which side is the front? Show me.' The child taps the side with the picture, points to it or turns the real book.",
      choices: preKChoices(["The side with the picture", "The plain side"], 0),
    }, [
      "Adult: show both sides slowly. 'Which is the front? Show me.' Point to the two pictures on the screen.",
      "Adult: both sides. 'Front? Show me.'",
      "Adult: hold the real book steady with both sides shown in turn, then hold the two screen pictures in fixed places. Reach, gaze or AAC 'front' all count.",
      "Show both sides of the thick-page book slowly and lay it within reach. Record the learner's reach or gaze toward the picture side before naming it.",
    ]),
    play({
      id: "ela-prek-cover-independent", title: "Find the front and open it",
      skillId: frontCover, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["book-face-down"],
      prompt: "Adult: hand the child the book sideways and face down. Say only: 'Let's read. Find the front.' Record independent if the child turns it to the front and opens it with no cue; prompted if you had to tap the cover picture; partner-assisted if your hands turned it with theirs.",
      choices: preKChoices(["Front cover", "Back cover"], 0),
    }, [
      "Adult: hand over the book sideways and face down. 'Let's read. Find the front.' Wait. Tap the cover picture only if needed and record prompted.",
      "Adult: book, wrong way up. 'Find the front.' Wait.",
      "Adult: set the book face down within reach and wait; turning it, pointing to the picture side or tapping the screen card all count.",
      "Place the thick-page book face down in reach and wait. Record the turn, reach or gaze first; hand-under-hand turning is partner-assisted.",
    ]),
    play({
      id: "ela-prek-cover-formative", title: "Ready to start the story?",
      skillId: frontCover, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["farm-book-cover"],
      prompt: "Adult: hand the book over face down and say 'start the story'. If the child turns it to the front and opens it, the next step is finding named pictures inside. If the child opens it from the back or holds it closed, more front-finding play with a sticker on the cover comes next. Record the observation level.",
      choices: preKChoices(["Turned it to the front and opened it", "Opened it from the back", "Held it closed and looked away"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds the front of a book and opens it", "Turns the closed book to show the front cover and opens it after 'start the story' alone", "Finds the front after the adult taps the cover picture."),
          preKAccuracyCriterion("front-then-open", "The book is turned to the front and opened to begin.", "The book stays closed, or opens from the back.", "The front is found but the book is not opened, or opened sideways.", "Front found and book opened to begin."),
        ],
      },
    }, [
      "Adult: book face down. 'Start the story.' Watch for the turn and the open.",
      "Adult: book. 'Start.' Watch.",
      "Adult: book face down within reach; wait for a turn, a point to the picture side, or a reach for help turning.",
      "Lay the book face down in reach and wait. Record the turn, reach or gaze before any help. Not observed is a valid record.",
    ]),
    play({
      id: "ela-prek-cover-reteach", title: "Star on the front",
      skillId: frontCover, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["farm-book-cover"],
      prompt: "Adult: if the front is hard to find, put a big felt star on the front cover. 'Find the star, find the front!' Turn the book around in your hands: 'No star... no star... star! Front!' Open it. Let the child feel the star with a finger. A thing to feel makes the front easy before the picture does. Then take the star off and try again.",
    }, [
      "Adult: felt star on the front. 'Find the star, find the front.' Turn the book: 'star! front!'. Open it. Then try without the star.",
      "Adult: star on front. 'Star? Front!' Open. Then no star.",
      "Adult: turn the book slowly until the star shows, tap it, open the book. The child watches, reaches or feels the star.",
      "Use a large felt star on the thick-page book. Turn it until the star shows, guide the learner's hand to feel it, open the book. Record watching and reaching; nothing is scored.",
    ]),
    play({
      id: "ela-prek-cover-transfer", title: "The bedtime book",
      skillId: frontCover, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:bedtime-story"],
      assetRefs: ["book-face-down"],
      prompt: "Adult, at bedtime: hand over tonight's book any way up and say 'find the front so we can start'. The child turns it to the front and opens it, or points to the front side.",
      choices: preKChoices(["Front", "Back"], 0),
    }, [
      "Adult: bedtime book, any way up. 'Find the front so we can start.' Wait.",
      "Adult: book. 'Front?' Wait.",
      "Adult: set the bedtime book within reach and wait for a turn, a point or a gaze toward the picture side.",
      "Place the bedtime book face down in reach and wait. Record the turn, reach or gaze before helping.",
    ]),
    play({
      id: "ela-prek-cover-summative", title: "Three books, three fronts",
      skillId: frontCover, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["farm-book-cover", "book-face-down"],
      prompt: "Adult: three different board books, handed over one at a time face down, sideways and upside down. Say only 'find the front' each time and wait. Record the observation level for the set; two of three turned to the front and opened independently is the skill demonstrated.",
      choices: preKChoices(["Side with the picture", "Plain side"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds the front of three books handed over any way up", "Turns at least two of three books to the front and opens them after 'find the front' alone", "Finds the front after the adult taps the cover picture."),
          preKAccuracyCriterion("three-books", "Each book ends turned to the front and open.", "No book turned to the front.", "One of three turned to the front and opened.", "Two or three of three turned to the front and opened."),
        ],
      },
    }, [
      "Adult: three books, one at a time, each handed over the wrong way. 'Find the front.' Wait and record each; tap the picture only if needed.",
      "Adult: book. 'Front.' Wait. Three times.",
      "Adult: each book set within reach in turn; turning, pointing to the picture side or tapping the screen all count.",
      "Three thick-page books offered one at a time, each face down. Wait and record the level for each before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 2 · find the picture I hear ──
    play({
      id: "ela-prek-pictures-instruction", title: "Dog, Duck, Cow: I point when I hear",
      skillId: namedPictures, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["farm-page"],
      prompt: "Adult: open to the page with Dog, Duck and Cow. 'Dog.' Point to Dog and leave your finger there. 'Duck.' Point to Duck. 'Cow.' Point to Cow. Say: 'When I hear a name, my finger finds the picture.' Say each name once more and point again, this time with the child's hand resting on yours if they like.",
    }, [
      "Adult: 'Dog' and point. 'Duck' and point. 'Cow' and point. 'I hear it, my finger finds it.' Again with the child's hand on yours.",
      "Adult: 'Dog.' Point. 'Duck.' Point. 'Cow.' Point.",
      "Adult: say each name and point slowly, leaving your finger on each picture. No words needed from the child.",
      "Open the thick-page book to the three animals. Say each name and set a large toy animal on its picture. Offer your hand for the learner to rest on during a second round. Record watching or joining; nothing is scored.",
    ]),
    play({
      id: "ela-prek-pictures-guided", title: "Where is the duck?",
      skillId: namedPictures, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["farm-page"],
      prompt: "Adult: with the farm page open, say: 'Where is the duck? Show me.' Point along the page as you ask. The child taps, touches the page or looks at the duck.",
      choices: preKChoices(["Duck", "Dog", "Cow"], 0),
    }, [
      "Adult: farm page open. 'Where is the duck? Show me.' Point along the row.",
      "Adult: 'Duck? Show me.' Point along the row.",
      "Adult: hold the page steady and wait for a reach, gaze or AAC 'duck' after you say the word.",
      "Open the page and say 'duck' with the three large animals in reach. Record the learner's reach, gaze or hand on the page before pointing.",
    ]),
    play({
      id: "ela-prek-pictures-independent", title: "Find the cow",
      skillId: namedPictures, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["farm-page"],
      prompt: "Adult: with the farm page open, say only: 'Find the cow.' Then wait. Record independent if the child points to, touches or looks at the cow with no gesture from you; prompted if you had to narrow the page to two choices with your hand.",
      choices: preKChoices(["Dog", "Cow", "Duck"], 1),
    }, [
      "Adult: farm page. 'Find the cow.' Wait. Cover one picture with your hand only if needed and record prompted.",
      "Adult: 'Cow.' Wait.",
      "Adult: page steady; wait for a reach, gaze or button press toward the cow.",
      "Open the page, say 'cow' once and wait with the three animals in reach. Record the response level first; model only afterward if asked.",
    ]),
    play({
      id: "ela-prek-pictures-independent-match", title: "Put each friend on its picture",
      skillId: namedPictures, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["farm-page"],
      prompt: "Adult: set the three toy animals beside the open farm page and say only: 'Dog on Dog, Duck on Duck, Cow on Cow.' The child places or points each toy to its picture. Record independent when all three end on the matching picture with no cue.",
      choices: [
        { id: "match-dog", label: "Toy dog", value: "Dog picture", correct: true },
        { id: "match-duck", label: "Toy duck", value: "Duck picture", correct: true },
        { id: "match-cow", label: "Toy cow", value: "Cow picture", correct: true },
      ],
    }, [
      "Adult: three toys by the page. 'Dog on Dog, Duck on Duck, Cow on Cow.' Wait. Point to one picture only if needed and record prompted.",
      "Adult: toys. 'Each on its picture.' Wait.",
      "Adult: keep the page and toys in fixed places; the child places, or points toy-then-picture for you to move.",
      "Set the three large animals beside the open page and wait. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "ela-prek-pictures-formative", title: "Find the dog",
      skillId: namedPictures, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["farm-page"],
      prompt: "Adult: say 'find the dog' and wait. If the child finds the dog with no gesture from you, the next step is finding a named character on a two-friend page. If the child needs the page narrowed to two, more picture-finding play with favorite books comes next. Record the observation level.",
      choices: preKChoices(["Dog", "Duck", "Cow"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds a named picture on a page", "Points to, looks at or touches the named picture on a page of two to four things after the word alone", "Finds it after the adult narrows the page to two choices with a hand."),
          preKAccuracyCriterion("named-picture", "The picture indicated is the one named.", "No picture indicated, or a different one each time the word is said.", "The named picture indicated after a second saying of the word.", "The named picture indicated after one saying of the word."),
        ],
      },
    }, [
      "Adult: 'Find the dog.' Wait. Narrow to two with your hand only if needed.",
      "Adult: 'Dog.' Wait.",
      "Adult: page steady; wait for a reach, gaze or button press toward the dog.",
      "Say 'dog' once with the page open and the animals in reach. Record the level before any help. Not observed is a valid record.",
    ]),
    play({
      id: "ela-prek-pictures-reteach", title: "Two at a time with a hand",
      skillId: namedPictures, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["farm-page"],
      prompt: "Adult: if three pictures are too many, cover one with your hand. 'Dog or Duck?' Say 'Duck' and point. Then uncover and cover a different one: 'Duck or Cow?' Say 'Cow' and point. Two pictures make the ear and the eye meet more easily. Then try the whole page again.",
    }, [
      "Adult: cover one picture. 'Dog or Duck? Duck!' Point. Cover another. 'Duck or Cow? Cow!' Point. Then the whole page.",
      "Adult: cover one. 'Duck.' Point. Cover another. 'Cow.' Point. Then all three.",
      "Adult: cover one picture with your hand, say a name, point. Change which one is covered. The child watches or reaches.",
      "Cover one picture with a card and set two large animals in reach. Say one name and set that animal on its picture. Offer an animal to the learner's hand. Record watching or joining.",
    ]),
    play({
      id: "ela-prek-pictures-transfer", title: "Find the apple at the shop",
      skillId: namedPictures, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:grocery-store"],
      assetRefs: ["picture-cards"],
      prompt: "Adult, at the shop or with the shop flyer: 'Find the apple.' The child points to, touches or looks at the apple among two or three things.",
      choices: preKChoices(["Apple", "Banana"], 0),
    }, [
      "Adult: shop flyer or shelf. 'Find the apple.' Wait. Narrow to two only if needed.",
      "Adult: 'Apple.' Wait.",
      "Adult: hold the flyer steady with two or three things showing; wait for a reach, gaze or button press.",
      "Hold a real apple and a banana within reach, say 'apple' once and wait. Record the reach or gaze before helping.",
    ]),
    play({
      id: "ela-prek-pictures-summative", title: "Five things in the book",
      skillId: namedPictures, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["farm-page", "picture-cards"],
      prompt: "Adult: across the book, name five things one at a time (dog, cow, ball, cup, duck), each on a page with two to four things, and wait after each. Record the observation level for the set; four of five found with no gesture from you is the skill demonstrated.",
      choices: preKChoices(["Ball", "Cup", "Hat"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds five named pictures across the book", "Points to, looks at or touches at least four of five named pictures after the word alone", "Finds pictures after the adult narrows each page to two choices with a hand."),
          preKAccuracyCriterion("five-named", "The picture indicated matches the word each time.", "Fewer than three of five matched.", "Three of five matched.", "Four or five of five matched."),
        ],
      },
    }, [
      "Adult: five names across the book, one at a time. Say the name once and wait. Narrow to two only if needed and record prompted.",
      "Adult: name. Wait. Five times.",
      "Adult: each page held steady; wait for a reach, gaze or button press after each name.",
      "Five names across the thick-page book with large animals and cards in reach. Say each once and wait. Record the level for each before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · find the character ──
    play({
      id: "ela-prek-character-instruction", title: "Dog and Duck on one page",
      skillId: character, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["two-friends-page"],
      prompt: "Adult: open to the page where Dog and Duck are together. Read: 'Dog and Duck went to the pond.' Ask yourself out loud: 'Where is Dog?' Point to Dog. 'There is Dog.' 'Where is Duck?' Point to Duck. 'There is Duck.' Say: 'Two friends on one page. When I hear a friend's name, I find that friend.'",
    }, [
      "Adult: two-friend page. Read the line. 'Where is Dog?' Point. 'Where is Duck?' Point. 'I hear the name, I find the friend.'",
      "Adult: 'Dog?' Point. 'Duck?' Point.",
      "Adult: read the line, then say each name and point slowly, finger resting on each friend. No words needed from the child.",
      "Open the thick-page book to the two friends and set the large toy dog and duck beside it. Say each name and set the toy on its friend. The learner watches, reaches or passes.",
    ]),
    play({
      id: "ela-prek-character-guided", title: "Point to Duck",
      skillId: character, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["two-friends-page"],
      prompt: "Adult: read the page again, then ask: 'Point to Duck.' Run your finger slowly under both friends as you ask. The child taps, touches the page or looks at Duck.",
      choices: preKChoices(["Duck", "Dog"], 0),
    }, [
      "Adult: read the page. 'Point to Duck.' Run your finger under both friends.",
      "Adult: 'Duck? Point.' Finger under both.",
      "Adult: hold the page steady after reading; wait for a reach, gaze or AAC 'duck'.",
      "Read the page with the two large toys in reach. Say 'duck' and record the reach, gaze or hand on the page before pointing.",
    ]),
    play({
      id: "ela-prek-character-independent", title: "Put the toy on the friend I name",
      skillId: character, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["two-friends-page"],
      prompt: "Adult: set the toy dog and toy duck beside the open two-friend page. Say only: 'Put the toy on Dog.' Wait. Then: 'Put the toy on Duck.' Record independent if each toy lands on the named friend with no cue; prompted if you had to cover the other friend.",
      choices: [
        { id: "toy-dog", label: "Toy dog", value: "dog-on-page", correct: true },
        { id: "toy-duck", label: "Toy duck", value: "duck-on-page", correct: true },
      ],
    }, [
      "Adult: toys by the page. 'Put the toy on Dog.' Wait. 'Put the toy on Duck.' Wait. Cover the other friend only if needed and record prompted.",
      "Adult: 'Toy on Dog.' Wait. 'Toy on Duck.' Wait.",
      "Adult: page and toys in fixed places; the child places, or points toy-then-friend for you to move.",
      "Set the two large toys beside the open page and say one name at a time. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "ela-prek-character-formative", title: "Where is Dog on the pond page?",
      skillId: character, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["two-friends-page"],
      prompt: "Adult: open the two-friend page and say 'where is Dog?' and wait. If the child finds Dog with no gesture from you, the child is ready to join in the repeated line next time. If the child needs one friend covered, more two-friend pages with favorite characters come next. Record the observation level.",
      choices: preKChoices(["Found Dog with no help", "Found Dog after Duck was covered", "Did not look at the page today"], 0),
      rubric: {
        criteria: [
          preKObservationCriterion("finds a named character on a two-friend page", "Points to, looks at or touches the named character on a page showing two or more after the name alone", "Finds the character after the adult covers the other one."),
          preKAccuracyCriterion("named-friend", "The character indicated is the one named.", "No character indicated, or the page not attended to.", "The named character indicated after the name is said again.", "The named character indicated after one saying of the name."),
        ],
      },
    }, [
      "Adult: two-friend page. 'Where is Dog?' Wait. Cover Duck only if needed.",
      "Adult: 'Dog?' Wait.",
      "Adult: page steady; wait for a reach, gaze or button press toward Dog.",
      "Open the two-friend page with the toys in reach, say 'dog' once and wait. Record the level before any help. Not observed is a valid record.",
    ]),
    play({
      id: "ela-prek-character-reteach", title: "Hide one friend",
      skillId: character, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["two-friends-page"],
      prompt: "Adult: if two friends are too many, hide one with a card. 'Who is left? Dog!' Point. Slide the card to hide Dog: 'Who is left? Duck!' Point. Then lift the card: 'Both friends. Where is Dog?' Point. Hiding one friend first makes the other easy to find; then both can be seen together.",
    }, [
      "Adult: card over Duck. 'Who is left? Dog!' Card over Dog. 'Duck!' Lift the card. 'Where is Dog?' Point.",
      "Adult: hide one. 'Dog!' Hide the other. 'Duck!' Both. 'Dog?' Point.",
      "Adult: slide a card over one friend, say the other's name, point. Swap. Then lift the card and point to Dog. The child watches or reaches.",
      "Use a large card to hide one friend on the thick page, name the other and set its toy on it. Swap. Offer a toy to the learner's hand. Record watching or joining.",
    ]),
    play({
      id: "ela-prek-character-transfer", title: "Which puppet is Cow?",
      skillId: character, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:puppet-show"],
      assetRefs: ["farm-page"],
      prompt: "Adult, at puppet play: hold up two puppets and say 'Cow and Duck are at the show. Where is Cow?' The child points to, reaches for or looks at the Cow puppet.",
      choices: preKChoices(["Cow", "Duck"], 0),
    }, [
      "Adult: two puppets up. 'Where is Cow?' Wait. Lower one puppet only if needed.",
      "Adult: puppets. 'Cow?' Wait.",
      "Adult: hold the two puppets steady and wait for a reach, gaze or button press toward Cow.",
      "Hold two large puppets within reach, say 'cow' once and wait. Record the reach or gaze before helping.",
    ]),
    play({
      id: "ela-prek-character-summative", title: "Four pages, four friends",
      skillId: character, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["two-friends-page", "farm-page"],
      prompt: "Adult: read four pages where two or three friends appear together. After each page, name one friend and wait. Record the observation level for the set; three of four found with no gesture from you is the skill demonstrated.",
      choices: preKChoices(["Dog", "Cow"], 1),
      rubric: {
        criteria: [
          preKObservationCriterion("finds the named character across four pages", "Points to, looks at or touches the named character on at least three of four pages after the name alone", "Finds characters after the adult covers one on each page."),
          preKAccuracyCriterion("four-pages", "The character indicated matches the name on each page.", "Fewer than two of four matched.", "Two of four matched.", "Three or four of four matched."),
        ],
      },
    }, [
      "Adult: four pages. Read, name one friend, wait. Cover a friend only if needed and record prompted.",
      "Adult: page. Name. Wait. Four times.",
      "Adult: each page held steady after reading; wait for a reach, gaze or button press each time.",
      "Four pages of the thick-page book with the large toys in reach. Name one friend per page and wait. Record the level each time before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const elaPreKFall2026: ContentPack = sealPreKPack(
  draft,
  [frontCover, namedPictures, character],
  "K12-5 B09: first PRE_K-labelled Sage pack. Teaches finding the front of a book, finding a named picture and finding a named character through the Story Basket read-aloud routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring; listening is recorded as listening, never as decoding. Anchored on the draft k12w5-prek-reading graph; early-childhood specialist review pending.",
);
