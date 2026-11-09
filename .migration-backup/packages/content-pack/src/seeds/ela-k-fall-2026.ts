/**
 * ELA, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence for the `sage` ELA tutor,
 * anchored on CCSS-ELA K skills from `@aivo/skill-graphs/seeds/ccss-ela-k`.
 * The arc teaches print concepts (how books work), phonological awareness
 * (rhyme, syllables, blending), letter-sound phonics, answering questions
 * about a story, and sharing an opinion through drawing and dictation:
 * direct instruction → guided practice → formative checks → reteaching →
 * independent practice → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const LETTER_CARDS_MST_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 80'><g fill='#fff' stroke='#358'><rect x='5' y='5' width='60' height='70' rx='8'/><rect x='80' y='5' width='60' height='70' rx='8'/><rect x='155' y='5' width='60' height='70' rx='8'/></g><g font-size='44' font-family='sans-serif' fill='#246' text-anchor='middle'><text x='35' y='56'>M</text><text x='110' y='56'>S</text><text x='185' y='56'>T</text></g></svg>`;
const LETTER_B_CARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 110 80'><rect x='5' y='5' width='100' height='70' rx='8' fill='#fff' stroke='#358'/><text x='38' y='58' font-size='44' font-family='sans-serif' fill='#246' text-anchor='middle'>B</text><text x='76' y='58' font-size='36' font-family='sans-serif' fill='#822' text-anchor='middle'>b</text></svg>`;
const WORD_SUN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 65'><circle cx='38' cy='32' r='15' fill='#fc3' stroke='#c90'/><g stroke='#c90' stroke-width='3'><line x1='38' y1='6' x2='38' y2='14'/><line x1='38' y1='50' x2='38' y2='58'/><line x1='12' y1='32' x2='20' y2='32'/><line x1='56' y1='32' x2='64' y2='32'/><line x1='19' y1='13' x2='25' y2='19'/><line x1='51' y1='45' x2='57' y2='51'/><line x1='19' y1='51' x2='25' y2='45'/><line x1='51' y1='19' x2='57' y2='13'/></g><text x='120' y='45' font-size='30' font-family='sans-serif' fill='#333' text-anchor='middle'>sun</text></svg>`;
const WORD_CAT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 75'><polygon points='24,24 30,4 42,21' fill='#986' stroke='#543'/><polygon points='56,24 50,4 38,21' fill='#986' stroke='#543'/><circle cx='40' cy='40' r='22' fill='#ca8' stroke='#543'/><circle cx='32' cy='35' r='3' fill='#222'/><circle cx='48' cy='35' r='3' fill='#222'/><polygon points='37,44 43,44 40,49' fill='#d66'/><g stroke='#543'><line x1='14' y1='42' x2='30' y2='45'/><line x1='14' y1='52' x2='30' y2='49'/><line x1='66' y1='42' x2='50' y2='45'/><line x1='66' y1='52' x2='50' y2='49'/></g><text x='125' y='52' font-size='30' font-family='sans-serif' fill='#333' text-anchor='middle'>cat</text></svg>`;
const BOOK_OPEN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 105'><path d='M10 12q45 -10 88 0v80q-43 -10 -88 0z' fill='#fefbf0' stroke='#875'/><path d='M190 12q-45 -10 -88 0v80q43 -10 88 0z' fill='#fefbf0' stroke='#875'/><g stroke='#bbb' stroke-width='3'><line x1='22' y1='42' x2='86' y2='42'/><line x1='22' y1='56' x2='86' y2='56'/><line x1='22' y1='70' x2='86' y2='70'/><line x1='114' y1='42' x2='178' y2='42'/><line x1='114' y1='56' x2='178' y2='56'/><line x1='114' y1='70' x2='178' y2='70'/></g><circle cx='22' cy='28' r='5' fill='#2a2'/><line x1='22' y1='28' x2='74' y2='28' stroke='#c22' stroke-width='3'/><polygon points='74,22 86,28 74,34' fill='#c22'/></svg>`;
const RHYME_HAT_CAT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 95'><rect x='12' y='50' width='66' height='9' rx='4' fill='#369' stroke='#124'/><rect x='27' y='18' width='36' height='34' fill='#47a' stroke='#124'/><text x='45' y='80' font-size='20' font-family='sans-serif' fill='#333' text-anchor='middle'>hat</text><polygon points='128,28 134,10 145,25' fill='#986' stroke='#543'/><polygon points='158,28 152,10 141,25' fill='#986' stroke='#543'/><circle cx='143' cy='42' r='19' fill='#ca8' stroke='#543'/><circle cx='136' cy='38' r='2.5' fill='#222'/><circle cx='150' cy='38' r='2.5' fill='#222'/><polygon points='140,46 146,46 143,50' fill='#d66'/><text x='143' y='80' font-size='20' font-family='sans-serif' fill='#333' text-anchor='middle'>cat</text></svg>`;
const STORY_PIP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 100'><rect x='0' y='84' width='200' height='16' fill='#8c5'/><line x1='24' y1='84' x2='24' y2='66' stroke='#375' stroke-width='3'/><circle cx='24' cy='60' r='7' fill='#e6a'/><circle cx='24' cy='60' r='2.5' fill='#fd3'/><ellipse cx='85' cy='70' rx='30' ry='17' fill='#b97' stroke='#654'/><circle cx='120' cy='54' r='14' fill='#b97' stroke='#654'/><polygon points='112,44 108,30 120,40' fill='#875' stroke='#654'/><circle cx='124' cy='51' r='2.5' fill='#222'/><circle cx='129' cy='58' r='2' fill='#333'/><path d='M55 66q-12 -12 -4 -20' stroke='#654' stroke-width='4' fill='none'/><circle cx='165' cy='76' r='11' fill='#d33' stroke='#711'/><path d='M154 76h22M165 65v22' stroke='#fff' stroke-width='2'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "ela-k-fall-2026",
  title: "ELA · Kindergarten · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "K",
  skillGraphRefs: ["ccss-ela-k"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 5000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full spoken and written prompts with letter cards, word-and-picture pairs, and story scenes beside every item; learners respond by speaking, selecting, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "picture support beside every word"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Sounds and story events are presented one at a time with a modeled example before each practice item; choice sets stay at three or fewer, prompts can be replayed at slow speed, and extra thinking time is always on.",
      supports: [
        "modeled example before each item",
        "slow-replay button for every sound prompt",
        "reduced choice sets",
      ],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Letter-sound and rhyming items accept a single word or sound, or a touch on a picture card; prompts are re-authored to ask for one word or one tap instead of a sentence.",
      supports: ["single-word and single-sound answer stems", "tappable picture-card answers"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping, pointing, or dragging: rhymes by tapping matching picture pairs, letters by tapping cards, story answers by tapping scene pictures — never by speech.",
      supports: ["picture-card answer boards", "tap-along highlighting during read-alouds"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to shared-book and real-object routines with a facilitator: orienting a sturdy book, patting pictures during joint reading, handing over named objects, and choosing between two toys to show a preference; evidence is observed from the learner's reaching, orienting, and joint-attention behaviors.",
      supports: [
        "sturdy board-book and object kits mirrored on screen",
        "facilitator co-engagement script with observable-response checklist",
      ],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-letter-cards-mst",
      kind: "inline_svg",
      src: LETTER_CARDS_MST_SVG,
      alt: "Three letter cards in a row showing the capital letters M, S, and T.",
    },
    {
      id: "img-letter-b-card",
      kind: "inline_svg",
      src: LETTER_B_CARD_SVG,
      alt: "A letter card showing capital B and lowercase b together.",
    },
    {
      id: "img-word-sun",
      kind: "inline_svg",
      src: WORD_SUN_SVG,
      alt: "A shining yellow sun picture next to the printed word 'sun'.",
    },
    {
      id: "img-word-cat",
      kind: "inline_svg",
      src: WORD_CAT_SVG,
      alt: "A cat face with pointy ears and whiskers next to the printed word 'cat'.",
    },
    {
      id: "img-book-open",
      kind: "inline_svg",
      src: BOOK_OPEN_SVG,
      alt: "An open book with lines of text on both pages; a green dot marks the top left corner of the left page and a red arrow points from it across the first line, left to right.",
    },
    {
      id: "img-rhyme-hat-cat",
      kind: "inline_svg",
      src: RHYME_HAT_CAT_SVG,
      alt: "A blue hat labeled 'hat' beside a cat face labeled 'cat' — a rhyming picture pair.",
    },
    {
      id: "img-story-pip",
      kind: "inline_svg",
      src: STORY_PIP_SVG,
      alt: "A brown puppy in a garden with a flower, standing next to a red ball.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "ela-k-inst-01",
      title: "How a book works",
      skillId: "ccss-ela.K.RF.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Books have their own rules! We hold the book with the cover in front. We open it and read the WORDS — not just the pictures — starting at the top left. Our eyes move left to right across the line, just like the arrow shows, then swoop down to the next line. Every word we say matches one printed word on the page.",
      difficulty: "intro",
      assetRefs: ["img-book-open"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look. Start here, top left. Eyes go this way. Then down. Follow the arrow.",
            responseMode: "pointing",
            supports: ["arrow animates slowly across the line", "one instruction spoken at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the arrow slide across each line of the book. Trace the arrow's path with your finger.",
            responseMode: "pointing",
            supports: ["trace-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: share a sturdy board book. Place the learner's hand on the cover, open it together, and sweep their finger under each line left to right while you read aloud.",
            responseMode: "manipulation",
            supports: ["board-book kit", "hand-under-hand finger sweeps"],
          },
        },
      },
    },
    {
      id: "ela-k-inst-02",
      title: "Sound twins: what rhyming means",
      skillId: "ccss-ela.K.RF.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Rhyming words are sound twins — their endings match! Listen: hat... cat. Both end with -at: h-AT, c-AT. Only the first sound is different. When two words end with the very same sound, they rhyme. Whisper them with me: hat, cat!",
      difficulty: "intro",
      assetRefs: ["img-rhyme-hat-cat"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen. Hat. Cat. Same ending: -at. They rhyme. Point to each picture as it is named.",
            responseMode: "pointing",
            supports: ["pictures highlight as each word plays", "single-word echo invited, not required"],
          },
          NON_VERBAL: {
            prompt: "The hat and the cat light up while their words play. Tap the picture that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up a real toy hat and a toy cat. Say each name slowly while helping the learner pat the matching object, exaggerating the shared -at ending.",
            responseMode: "manipulation",
            supports: ["real-object rhyme pair kit", "pat-the-object joint routine"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "ela-k-guided-01",
      title: "Where does reading start?",
      skillId: "ccss-ela.K.RF.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's open our book together. Remember the arrow! Where do our eyes go FIRST when we start to read a page? Tap the answer.",
      difficulty: "intro",
      assetRefs: ["img-book-open"],
      choices: [
        { id: "tl", label: "The top left corner of the page", correct: true },
        { id: "bot", label: "The bottom of the page", correct: false },
        { id: "mid", label: "The middle of the page", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap where reading starts.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "green dot marks the answer zone on the picture"],
          },
          NON_VERBAL: {
            prompt: "Tap the corner of the page where the arrow begins.",
            responseMode: "pointing",
            supports: ["arrow replays before answering", "large tap targets"],
          },
        },
      },
    },
    {
      id: "ela-k-guided-02",
      title: "Rhyme together: dog",
      skillId: "ccss-ela.K.RF.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's rhyme together! Say it with me: dog. Now listen for the sound twin — the word that ends the same way. Which word rhymes with DOG?",
      difficulty: "core",
      choices: [
        { id: "frog", label: "frog", correct: true },
        { id: "dig", label: "dig — it starts the same but ends differently", correct: false },
        { id: "puppy", label: "puppy — a baby dog, but not a sound twin", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Dog. Which word rhymes? Say one word or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "each choice plays audio on touch"],
          },
        },
      },
    },
    {
      id: "ela-k-guided-03",
      title: "Hunt for the /m/ word",
      skillId: "ccss-ela.K.RF.3",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "This card shows the letter M. M says /m/, like the hum at the start of 'moon'. Now you hunt: which of these words starts with the /m/ sound?",
      difficulty: "core",
      assetRefs: ["img-letter-cards-mst"],
      choices: [
        { id: "map", label: "map", correct: true },
        { id: "sun", label: "sun — that starts with /s/", correct: false },
        { id: "ten", label: "ten — that starts with /t/", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the picture card whose word starts with the /m/ sound.",
            responseMode: "selection",
            supports: ["picture cards replace word labels", "each card plays its word on first touch"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "ela-k-form-01",
      title: "Check: the B sound",
      skillId: "ccss-ela.K.RF.3",
      type: "voice",
      phase: "formative_check",
      prompt: "Look at this letter card. What sound does the letter B make? Say it out loud.",
      expectedAnswer: "buh|b",
      difficulty: "core",
      assetRefs: ["img-letter-b-card"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say the B sound.",
            responseMode: "single_word",
            supports: ["single-sound answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "ela-k-form-02",
      title: "Check: clap the word parts",
      skillId: "ccss-ela.K.RF.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Clap the word parts with me: ap-ple. How many claps — how many syllables — does 'apple' have?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "1", correct: false },
        { id: "c2", label: "2", correct: true },
        { id: "c3", label: "3", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the drum once for each word part you hear in 'apple', then tap the number.",
            responseMode: "selection",
            supports: ["on-screen drum counts the taps", "large number targets"],
          },
        },
      },
    },
    {
      id: "ela-k-form-03",
      title: "Check: picture or word?",
      skillId: "ccss-ela.K.RF.1",
      type: "tap",
      phase: "formative_check",
      prompt: "One of these is a picture, and one is a word made of letters. Tap the WORD.",
      difficulty: "core",
      assetRefs: ["img-word-sun"],
      choices: [
        { id: "word", label: "The printed letters s-u-n", correct: true },
        { id: "pic", label: "The shining sun picture", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the word.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "both regions outlined as tap targets"],
          },
          NON_VERBAL: {
            prompt: "Tap the part made of letters, not the picture.",
            responseMode: "pointing",
            supports: ["letters wiggle briefly as a hint", "large tap regions"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "ela-k-reteach-01",
      title: "Reteach: stretch the endings",
      skillId: "ccss-ela.K.RF.2",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's slow rhyming way down and stretch the endings like bubble gum. Cat: c...aaaat. Hat: h...aaaat. Hear it? The end part -at is exactly the same — only the first sound changes. If the stretched endings match, the words rhyme every single time.",
      difficulty: "intro",
      assetRefs: ["img-rhyme-hat-cat"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Stretch it. C...aaat. H...aaat. Same end. Point to each picture as its word stretches.",
            responseMode: "pointing",
            supports: ["extra-slow audio playback", "ending letters glow during the stretch"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the ending of each word glow while it stretches. Tap the glowing ending both times.",
            responseMode: "pointing",
            supports: ["glowing word-ending highlight", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the toy hat and toy cat. Stretch each name slowly while moving the object toward the learner, and pause for the learner to reach for or touch the named object.",
            responseMode: "gesture",
            supports: ["real-object rhyme pair kit", "reach-on-name observation protocol"],
          },
        },
      },
    },
    {
      id: "ela-k-reteach-02",
      title: "Reteach: letter sounds with body clues",
      skillId: "ccss-ela.K.RF.3",
      type: "narration",
      phase: "reteach",
      prompt:
        "Letter sounds stick better with a body clue! S says /sss/ — slide your arm like a slithering snake. M says /mmm/ — rub your tummy like something smells yummy. T says /t/ /t/ — tap two fingers like a ticking clock. Make each motion while its letter lights up.",
      difficulty: "intro",
      assetRefs: ["img-letter-cards-mst"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "S: slide your arm. M: rub your tummy. T: tap your fingers. Make the move for each letter.",
            responseMode: "gesture",
            supports: ["one letter and motion at a time", "video model of each motion"],
          },
          NON_VERBAL: {
            prompt: "Copy the motion for each letter as it lights up: slide, rub, tap.",
            responseMode: "gesture",
            supports: ["video model of each motion", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: guide the learner's arm through each motion — slide for S, tummy rub for M, finger taps for T — while the screen plays the sound; fade your guidance and watch for the learner starting any motion alone.",
            responseMode: "gesture",
            supports: ["hand-over-hand motion guidance", "fading-prompt observation checklist"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "ela-k-ind-01",
      title: "Rhyme detective: sun",
      skillId: "ccss-ela.K.RF.2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Your turn, rhyme detective — no help this time. Which word rhymes with SUN?",
      difficulty: "core",
      choices: [
        { id: "run", label: "run", correct: true },
        { id: "sand", label: "sand — it starts the same", correct: false },
        { id: "moon", label: "moon — you see it in the sky, but no rhyme", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sun. Which rhymes? One word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "each choice plays audio on touch"],
          },
        },
      },
    },
    {
      id: "ela-k-ind-02",
      title: "Blend the sounds into a word",
      skillId: "ccss-ela.K.RF.3",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Sound out each letter, then blend them together: /c/... /a/... /t/. Which word did you build?",
      difficulty: "core",
      assetRefs: ["img-word-cat"],
      choices: [
        { id: "cat", label: "cat", correct: true },
        { id: "cot", label: "cot — that has a different middle sound", correct: false },
        { id: "cap", label: "cap — that has a different last sound", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "ela-k-ind-03",
      title: "Find the letter by its sound",
      skillId: "ccss-ela.K.RF.3",
      type: "tap",
      phase: "independent_practice",
      prompt: "Find the letter by its sound: tap the letter card that says /t/, like the tick-tock start of 'turtle'.",
      difficulty: "core",
      assetRefs: ["img-letter-cards-mst"],
      choices: [
        { id: "t", label: "T", correct: true },
        { id: "m", label: "M", correct: false },
        { id: "s", label: "S", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the letter that says /t/.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "cards enlarge on hover"],
          },
          NON_VERBAL: {
            prompt: "Listen to the sound, then tap its letter card.",
            responseMode: "selection",
            supports: ["sound replays on request", "large letter-card targets"],
          },
        },
      },
    },
    {
      id: "ela-k-ind-04",
      title: "Where did Pip find his ball?",
      skillId: "ccss-ela.K.RL.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Listen to this little story: 'Pip the puppy lost his red ball. He sniffed under the bed. Then he dug in the garden — and there it was!' Now answer: WHERE did Pip finally find his ball?",
      difficulty: "core",
      assetRefs: ["img-story-pip"],
      choices: [
        { id: "garden", label: "In the garden", correct: true },
        { id: "bed", label: "Under the bed — he only looked there", correct: false },
        { id: "park", label: "At the park", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Where was Pip's ball? Say one word or tap the picture.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "story replays on request"],
          },
        },
      },
    },
    {
      id: "ela-k-ind-05",
      title: "Glue the word back together",
      skillId: "ccss-ela.K.RF.2",
      type: "voice",
      phase: "independent_practice",
      prompt: "I will say a word broken into pieces, and you glue it back together: /s/ ... /un/. What word did I say?",
      expectedAnswer: "sun",
      difficulty: "stretch",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "/s/ ... /un/. Say the word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "sound pieces replay slowly"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "ela-k-trans-01",
      title: "Show me your book at home",
      skillId: "ccss-ela.K.RF.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Go get your favorite book from your shelf. Show me the front cover, then open it and point to the exact spot where the reading starts. Tell me how you knew where to begin.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "book-handling",
            description: "Orients the book and locates the front cover",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Holds the book upside down or shows a middle page as the cover.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Finds the front cover after a hint or one self-correction.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Immediately shows the front cover right side up.",
              },
            ],
          },
          {
            id: "start-point",
            description: "Points to where reading begins and explains the choice",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Points to a picture or a random spot on the page.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Points to the first word with prompting, or points correctly but cannot say why.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Points to the top-left first word and mentions starting at the top left.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Get a book. Show the front. Point where reading starts.",
            responseMode: "pointing",
            supports: ["pointing accepted as the full answer", "one instruction at a time"],
          },
          NON_VERBAL: {
            prompt: "Bring a book to the camera. Show its front, open it, and point to the first word.",
            responseMode: "pointing",
            supports: ["show-to-camera response accepted", "facilitator confirms the pointing"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a favorite sturdy book upside down and back to front. Observe whether the learner turns it over, opens the front cover, and pats or looks at the first page; model the sequence once if needed.",
            responseMode: "manipulation",
            supports: ["board-book kit", "orientation observation checklist"],
          },
        },
      },
    },
    {
      id: "ela-k-trans-02",
      title: "Sounds on street signs",
      skillId: "ccss-ela.K.RF.3",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Letters live out in the world, not just in books! A big red sign on the street corner says STOP. What sound does the word on that sign start with?",
      difficulty: "stretch",
      choices: [
        { id: "s", label: "/s/", correct: true },
        { id: "t", label: "/t/ — that letter is inside the word, not first", correct: false },
        { id: "p", label: "/p/ — that is the very last sound", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "STOP. Say the first sound.",
            responseMode: "single_word",
            supports: ["single-sound answer accepted", "first letter glows red"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "ela-k-summ-01",
      title: "Show your rhyming ears",
      skillId: "ccss-ela.K.RF.2",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Show me your rhyming ears. Listen to three words: pig, wig, cup. Which two words rhyme?",
      difficulty: "core",
      choices: [
        { id: "pw", label: "pig and wig", correct: true },
        { id: "pc", label: "pig and cup", correct: false },
        { id: "wc", label: "wig and cup", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "rhyme-identification",
            description: "Selects the pair whose endings match",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a pair that does not share an ending, even after replay.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks pig and wig after hearing the words stretched or repeated.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks pig and wig on the first listen.",
              },
            ],
          },
          {
            id: "rhyme-explanation",
            description: "Tells why the pair rhymes (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason given, or repeats the words only." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says they 'sound the same' without isolating the ending.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Points out the shared -ig ending in both words.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pig. Wig. Cup. Tap the two that rhyme.",
            responseMode: "pointing",
            supports: ["each word replays on touch", "picture support for each word"],
          },
        },
      },
    },
    {
      id: "ela-k-summ-02",
      title: "Tell Pip's whole story",
      skillId: "ccss-ela.K.RL.1",
      type: "voice",
      phase: "summative",
      prompt:
        "Tell me Pip's whole story in your own words: who lost something, where he looked first, and where he found it in the end.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-story-pip"],
      rubric: {
        criteria: [
          {
            id: "story-recall",
            description: "Recalls the key story elements (character, problem, resolution)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names Pip or the ball but no story events.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Recalls two of the three elements (lost ball, looked under the bed, found in garden).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Recalls all three elements without prompting.",
              },
            ],
          },
          {
            id: "sequence",
            description: "Retells the events in the order they happened",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Events are named in a jumbled order or as one event." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Keeps the order with prompts like 'what happened next?'",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Retells lost, looked, found in order without prompts.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pip's story: what was lost? Where found? One word each.",
            responseMode: "single_word",
            supports: ["one question asked at a time", "picture prompts for each question"],
          },
        },
      },
    },
    {
      id: "ela-k-summ-03",
      title: "Draw your best-pet opinion",
      skillId: "ccss-ela.K.W.1",
      type: "draw",
      phase: "summative",
      prompt:
        "What is the very best pet? Draw your answer, then write the first letter of your pet's name — or tell a grown-up your reason so they can write it down for you.",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "opinion-expressed",
            description: "Communicates a clear preference through drawing, dictation, or writing",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drawing shows no identifiable pet and no preference is dictated.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Drawing shows an identifiable pet, or a preference is dictated, but not both.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Drawing shows an identifiable pet AND a letter, label, or dictated statement names it as the favorite.",
              },
            ],
          },
          {
            id: "supporting-reason",
            description: "Gives a reason for the opinion",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason offered even when asked." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a reason when prompted ('why that one?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Volunteers a reason tied to the pet ('dogs play fetch with me').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag the picture stamp of your favorite pet onto the page, then stamp a heart next to what it likes best.",
            responseMode: "manipulation",
            supports: ["pet-stamp palette replaces freehand drawing", "heart stamp marks the reason"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two toy animals. Observe which one the learner reaches for or holds longer, name it aloud as their choice, and glue a matching picture onto the page together.",
            responseMode: "gesture",
            supports: ["two-object preference protocol", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const elaKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ccss-ela.K.RF.1",
    "ccss-ela.K.RF.2",
    "ccss-ela.K.RF.3",
    "ccss-ela.K.RL.1",
    "ccss-ela.K.W.1",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 6-item placeholder with a complete kindergarten ELA instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) covering print concepts, rhyme and syllable awareness, letter-sound phonics and blending, answering questions about a story, and opinion drawing with dictation — with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and checksum-verified inline-SVG letter cards, word-picture pairs, and story scenes.",
});
