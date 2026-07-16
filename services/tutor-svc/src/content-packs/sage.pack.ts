/**
 * Starter content pack for Sage (English Language Arts, Kindergarten).
 *
 * Complete authored instructional sequence anchored on CCSS-ELA K skills
 * from `@aivo/skill-graphs/seeds/ccss-ela-k`. The arc is built around an
 * original mini-story — "Bun the Bunny and the Stuck Carrot" — and teaches
 * print concepts (how books work), phonological awareness (first sounds,
 * rhymes, syllables), phonics blending, story comprehension, and
 * drawing/dictating an opinion: direct instruction → guided practice →
 * formative checks → reteaching → independent practice → transfer →
 * summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset checksum is
 * computed by `sealAuthoredPack` and verified by the publish floor. Every
 * activity declares its functioning levels explicitly, and every
 * LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an authored variant.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const OPEN_BOOK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 70'><path d='M10 12 Q35 4 58 12 L58 60 Q35 52 10 60 Z' fill='#fdf6e3' stroke='#8a6d3b' stroke-width='2'/><path d='M110 12 Q85 4 62 12 L62 60 Q85 52 110 60 Z' fill='#fdf6e3' stroke='#8a6d3b' stroke-width='2'/><g stroke='#b0a58c'><line x1='16' y1='24' x2='52' y2='24'/><line x1='16' y1='32' x2='52' y2='32'/><line x1='16' y1='40' x2='52' y2='40'/><line x1='68' y1='24' x2='104' y2='24'/><line x1='68' y1='32' x2='104' y2='32'/><line x1='68' y1='40' x2='104' y2='40'/></g><g stroke='#c0392b' fill='#c0392b'><line x1='16' y1='50' x2='42' y2='50' stroke-width='2'/><polygon points='42,46 52,50 42,54'/></g></svg>`;
const LETTER_M_MOON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 60'><text x='8' y='46' font-size='38' font-family='sans-serif' fill='#2c3e70'>M m</text><circle cx='104' cy='30' r='18' fill='#f5d76e' stroke='#c9a227'/><circle cx='112' cy='24' r='15' fill='#ffffff'/></svg>`;
const STORY_GARDEN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 100'><rect x='0' y='78' width='220' height='22' fill='#7cb45b'/><circle cx='198' cy='18' r='11' fill='#f5c518'/><g stroke='#f5c518'><line x1='198' y1='2' x2='198' y2='0'/><line x1='182' y1='18' x2='178' y2='18'/><line x1='186' y1='6' x2='183' y2='3'/><line x1='210' y1='6' x2='213' y2='3'/></g><g fill='#b9bec6' stroke='#5c6169'><ellipse cx='40' cy='66' rx='16' ry='14'/><circle cx='40' cy='42' r='10'/><ellipse cx='34' cy='25' rx='4' ry='12'/><ellipse cx='46' cy='25' rx='4' ry='12'/></g><circle cx='37' cy='40' r='1.5' fill='#222'/><circle cx='43' cy='40' r='1.5' fill='#222'/><polygon points='106,58 122,58 114,90' fill='#e8763d' stroke='#8a3c12'/><g stroke='#3f9142' stroke-width='2'><line x1='114' y1='58' x2='108' y2='46'/><line x1='114' y1='58' x2='114' y2='44'/><line x1='114' y1='58' x2='120' y2='46'/></g><g fill='#d97230' stroke='#7a3c10'><circle cx='172' cy='58' r='13'/><polygon points='162,50 158,36 170,44'/><polygon points='182,50 186,36 174,44'/></g><circle cx='168' cy='56' r='1.5' fill='#222'/><circle cx='176' cy='56' r='1.5' fill='#222'/><ellipse cx='172' cy='63' rx='4' ry='3' fill='#fff'/></svg>`;
const WATERMELON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 60'><path d='M8 16 A42 42 0 0 0 92 16 Z' fill='#3f9142' stroke='#1d4d1d'/><path d='M16 16 A34 34 0 0 0 84 16 Z' fill='#e05252'/><g fill='#222'><ellipse cx='38' cy='28' rx='2.5' ry='4'/><ellipse cx='50' cy='36' rx='2.5' ry='4'/><ellipse cx='62' cy='28' rx='2.5' ry='4'/></g></svg>`;
const SUN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><circle cx='40' cy='40' r='18' fill='#f5c518' stroke='#c9a227' stroke-width='2'/><g stroke='#f5c518' stroke-width='3'><line x1='40' y1='6' x2='40' y2='16'/><line x1='40' y1='64' x2='40' y2='74'/><line x1='6' y1='40' x2='16' y2='40'/><line x1='64' y1='40' x2='74' y2='40'/><line x1='16' y1='16' x2='23' y2='23'/><line x1='57' y1='57' x2='64' y2='64'/><line x1='16' y1='64' x2='23' y2='57'/><line x1='57' y1='23' x2='64' y2='16'/></g></svg>`;
const LADYBUG_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 70'><ellipse cx='55' cy='38' rx='30' ry='22' fill='#d64545' stroke='#6e1414' stroke-width='2'/><circle cx='22' cy='38' r='11' fill='#222'/><line x1='55' y1='16' x2='55' y2='60' stroke='#6e1414' stroke-width='2'/><g fill='#222'><circle cx='42' cy='30' r='4'/><circle cx='68' cy='30' r='4'/><circle cx='45' cy='48' r='4'/><circle cx='65' cy='48' r='4'/></g><g stroke='#222'><line x1='16' y1='30' x2='9' y2='22'/><line x1='16' y1='46' x2='9' y2='54'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "sage-ela-k-starter",
  title: "Sage — ELA K Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "K",
  skillGraphRefs: ["ccss-ela-k"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 5000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Story text and prompts are read aloud while the printed words highlight; learners respond by speaking, tapping words or pictures, dragging, or drawing without added scaffolds.",
      supports: ["read-aloud with word-by-word highlighting", "picture support beside every story question"],
      responseModes: ["verbal", "selection", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "The story is replayed in short chunks with a comprehension pause after each chunk; sound tasks model the target sound twice before asking, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: ["chunked story replay with pauses", "target sound modeled twice before each item", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Sound and story items accept a single word, a sound effect, or a touch; prompts are re-authored as one-word answer stems and never require a full sentence.",
      supports: ["single-word and single-sound answer stems", "tappable picture answers for every question"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by tapping pictures, dragging word or picture cards, or pointing in a real book; listening evidence comes from selections, never from speech.",
      supports: ["picture-card answer sets", "drag-to-match word and picture boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items become facilitator-guided routines with real books and story props: the learner turns pages, hands over story puppets, and taps to rhythm; engagement and joint attention are read from the learner's actions.",
      supports: ["board book and story-prop kit mirrored on screen", "facilitator joint-attention script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-open-book",
      kind: "inline_svg",
      src: OPEN_BOOK_SVG,
      alt: "An open book with lines of text on both pages and a red arrow under the left page pointing from left to right.",
    },
    {
      id: "img-letter-m-moon",
      kind: "inline_svg",
      src: LETTER_M_MOON_SVG,
      alt: "The uppercase and lowercase letter M next to a crescent moon.",
    },
    {
      id: "img-story-garden",
      kind: "inline_svg",
      src: STORY_GARDEN_SVG,
      alt: "A garden scene from the story: a gray bunny and an orange fox stand on either side of a big carrot in the grass while the sun shines.",
    },
    {
      id: "img-watermelon",
      kind: "inline_svg",
      src: WATERMELON_SVG,
      alt: "A slice of watermelon with a green rind, red flesh, and three black seeds.",
    },
    {
      id: "img-sun",
      kind: "inline_svg",
      src: SUN_SVG,
      alt: "A bright yellow sun with rays.",
    },
    {
      id: "img-ladybug",
      kind: "inline_svg",
      src: LADYBUG_SVG,
      alt: "A red ladybug with black spots and antennae.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "sage-k-inst-01",
      title: "How readers hold a story",
      skillId: "ccss-ela.K.RF.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before we read our story about Bun the Bunny, let's learn how readers work. We start at the FRONT cover. We open to the first page. Our eyes start at the TOP LEFT word and slide to the right, like the red arrow shows. At the end of a line, we hop back down to the left and slide right again.",
      difficulty: "intro",
      assetRefs: ["img-open-book"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Watch the arrow. Reading goes this way. Slide your finger with the arrow.",
            responseMode: "pointing",
            supports: ["arrow animates across the line", "one short instruction at a time"],
          },
          NON_VERBAL: {
            prompt: "Follow the glowing dot across each line of the book with your finger.",
            responseMode: "pointing",
            supports: ["glowing dot traces the reading path", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a real board book right-side up. Guide their hand to open the front cover and sweep a finger left-to-right under the first line while you read it aloud.",
            responseMode: "manipulation",
            supports: ["real board book", "hand-under-hand page and sweep guidance"],
          },
        },
      },
    },
    {
      id: "sage-k-inst-02",
      title: "The sound at the start",
      skillId: "ccss-ela.K.RF.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every word begins with a sound. Watch my lips press together for /m/: mmm. Moon starts with /m/ — mmm-oon. Milk starts with /m/ — mmm-ilk. When we stretch the first sound long like bubble gum, we can hear it all by itself.",
      difficulty: "intro",
      assetRefs: ["img-letter-m-moon"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen: mmm. Moon. Mmm. Make the /m/ sound with me — just the sound.",
            responseMode: "single_word",
            supports: ["a single sound counts as the response", "mirror-my-lips close-up video loop"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "sage-k-guided-01",
      title: "Where do we start?",
      skillId: "ccss-ela.K.RF.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's open our book together. Remember the arrow trick! Tap the place on the page where a reader's eyes should start.",
      difficulty: "intro",
      assetRefs: ["img-open-book"],
      choices: [
        { id: "topleft", label: "The top left word", correct: true },
        { id: "bottomright", label: "The bottom right corner", correct: false },
        { id: "middle", label: "The middle of the page", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap where reading starts on this page.",
            responseMode: "pointing",
            supports: ["three large tap zones on the page", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: open a real book to the first page and ask, 'Where do we start?' Accept the learner touching or patting anywhere on the first page, then guide their finger to the first word and read it aloud together.",
            responseMode: "pointing",
            supports: ["real book with large clear print", "touch-then-guide co-reading routine"],
          },
        },
      },
    },
    {
      id: "sage-k-guided-02",
      title: "More /m/ words",
      skillId: "ccss-ela.K.RF.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's hunt for /m/ together. Stretch each word with me and listen to its first sound. Which word starts with /m/, like moon?",
      difficulty: "core",
      assetRefs: ["img-letter-m-moon"],
      choices: [
        { id: "mop", label: "mop", correct: true },
        { id: "sock", label: "sock", correct: false },
        { id: "leaf", label: "leaf", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which starts with mmm? Tap it, or say the word.",
            responseMode: "selection",
            supports: ["each choice plays its word aloud on touch", "one-word answers accepted"],
          },
        },
      },
    },
    {
      id: "sage-k-guided-03",
      title: "Clap the word parts",
      skillId: "ccss-ela.K.RF.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Long words break into parts we can clap. Clap with me: wa-ter-mel-on! One clap for each part. How many claps did watermelon need?",
      difficulty: "core",
      assetRefs: ["img-watermelon"],
      choices: [
        { id: "c1", label: "2 claps", correct: false },
        { id: "c2", label: "3 claps", correct: false },
        { id: "c3", label: "4 claps", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "sage-k-form-01",
      title: "Check: find the rhyme",
      skillId: "ccss-ela.K.RF.2",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Rhyming words end the same way: bun... sun... they both say -un! Now you try alone. Tap the word that rhymes with BUN.",
      difficulty: "core",
      assetRefs: ["img-sun"],
      choices: [
        { id: "sun", label: "sun", correct: true },
        { id: "bug", label: "bug", correct: false },
        { id: "net", label: "net", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Listen to the three words. Tap the picture-word that ends like BUN.",
            responseMode: "selection",
            supports: ["each choice plays its word aloud on touch", "word endings highlighted in color"],
          },
        },
      },
    },
    {
      id: "sage-k-form-02",
      title: "Check: the letter M's sound",
      skillId: "ccss-ela.K.RF.3",
      type: "voice",
      phase: "formative_check",
      prompt: "Here is the letter M. When you see M in a word, what sound do you say?",
      expectedAnswer: "mmm|m|muh",
      difficulty: "core",
      assetRefs: ["img-letter-m-moon"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "M says...? Make just the sound.",
            responseMode: "single_word",
            supports: ["a single sound counts as the response", "replay-the-letter button"],
          },
        },
      },
    },
    {
      id: "sage-k-form-03",
      title: "Check: who helped Bun?",
      skillId: "ccss-ela.K.RL.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Story time! Listen: 'Bun the Bunny found a big carrot in the garden. The carrot was stuck! Bun pulled and pulled. Fox trotted over to help, and together they pulled the carrot free. Then they shared it for lunch.' Now answer: WHO came to help Bun pull the carrot?",
      difficulty: "core",
      assetRefs: ["img-story-garden"],
      choices: [
        { id: "fox", label: "Fox", correct: true },
        { id: "bear", label: "A bear", correct: false },
        { id: "noone", label: "Nobody came", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Listen to the story of Bun and the carrot. Then tap the picture of the helper.",
            responseMode: "selection",
            supports: ["character picture cards as answers", "story replays on request"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "sage-k-reteach-01",
      title: "Reteach: sing the endings",
      skillId: "ccss-ela.K.RF.2",
      type: "narration",
      phase: "reteach",
      prompt:
        "If rhymes are tricky, let's SING them instead of saying them. Hold the ending long like a song: buuuu-UN. suuuu-UN. fuuuu-UN. Hear how the song ends the same every time? That same ending is the rhyme. Words that end their song differently — like bug — don't rhyme.",
      difficulty: "intro",
      assetRefs: ["img-sun"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sing with me: bun, sun, fun. Same ending! Hum the ending if the words are hard.",
            responseMode: "single_word",
            supports: ["humming or one word counts as joining in", "slow sung model of each ending"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: chant 'bun, sun, fun' in a steady beat while tapping rhythm sticks. Offer the learner a stick and watch for them to tap, rock, or vocalize on the beat — that joining-in is the response.",
            responseMode: "gesture",
            supports: ["rhythm sticks or a small drum", "steady-beat chant with pauses inviting the learner in"],
          },
        },
      },
    },
    {
      id: "sage-k-reteach-02",
      title: "Reteach: one page at a time",
      skillId: "ccss-ela.K.RF.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here is a slower way to think about pages. A book is like a path of stepping stones: each page is ONE stone. We finish all the words on this stone before we hop to the next. Watch me pinch the page corner and turn just one page — never a big handful.",
      difficulty: "intro",
      assetRefs: ["img-open-book"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner a sturdy board book. Model pinching one page and turning it, then invite the learner to turn the next page themselves; celebrate each single-page turn.",
            responseMode: "manipulation",
            supports: ["board book with thick pages", "model-then-invite turn-taking routine"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "sage-k-ind-01",
      title: "Blend and find the word",
      skillId: "ccss-ela.K.RF.3",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Blend these three sounds all by yourself: /b/ ... /u/ ... /g/. Slide them together. Which word did you make?",
      difficulty: "core",
      assetRefs: ["img-ladybug"],
      choices: [
        { id: "bug", label: "bug", correct: true },
        { id: "bag", label: "bag", correct: false },
        { id: "big", label: "big", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sage-k-ind-02",
      title: "First-sound hunt: /b/",
      skillId: "ccss-ela.K.RF.2",
      type: "tap",
      phase: "independent_practice",
      prompt: "Bun starts with /b/. Listen to each word, then tap the other word that also starts with /b/.",
      difficulty: "core",
      choices: [
        { id: "ball", label: "ball", correct: true },
        { id: "fish", label: "fish", correct: false },
        { id: "kite", label: "kite", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which starts with /b/? Tap it.",
            responseMode: "selection",
            supports: ["each choice plays its word aloud on touch", "two-word prompt audio"],
          },
        },
      },
    },
    {
      id: "sage-k-ind-03",
      title: "Match the rhyming partners",
      skillId: "ccss-ela.K.RF.2",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Every word card has a rhyming partner. Drag VAN to the word that ends like it, WIG to its partner, and MAP to its partner.",
      difficulty: "stretch",
      choices: [
        { id: "van", label: "van", value: "zone-pan" },
        { id: "wig", label: "wig", value: "zone-pig" },
        { id: "map", label: "map", value: "zone-cap" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each word card onto the card that sounds the same at the end.",
            responseMode: "manipulation",
            supports: ["cards speak their word when picked up", "matching endings glow when close"],
          },
        },
      },
    },
    {
      id: "sage-k-ind-04",
      title: "Talk about the story",
      skillId: "ccss-ela.K.RL.1",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Think back to Bun and the stuck carrot. What part of the story made you smile the most? Tell me about it in your own words.",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "story-reference",
            description: "Refers to an actual event or character from the story",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Talks about something not in the story or gives no story detail.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a story character or event after a prompt like 'what did Bun do?'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently retells a specific story moment with character and action.",
              },
            ],
          },
          {
            id: "expression",
            description: "Expresses a personal reaction to the chosen part",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reaction given; repeats the story words only." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a simple reaction ('it was funny') when asked why.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Connects the reaction to the moment ('I smiled when they pulled together').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sage-k-ind-05",
      title: "Where was the carrot?",
      skillId: "ccss-ela.K.RL.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Answer from the story of Bun the Bunny: WHERE was the big carrot stuck?",
      difficulty: "core",
      assetRefs: ["img-story-garden"],
      choices: [
        { id: "garden", label: "In the garden", correct: true },
        { id: "kitchen", label: "In the kitchen", correct: false },
        { id: "moon", label: "On the moon", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Where was the carrot? Say one word, or tap the place.",
            responseMode: "single_word",
            supports: ["one-word answers accepted", "place picture cards as answers"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "sage-k-trans-01",
      title: "Sound hunt in your home",
      skillId: "ccss-ela.K.RF.2",
      type: "voice",
      phase: "transfer",
      prompt:
        "Take your ears on a hunt around your home! Find one thing whose name starts with /b/ — like Bun — maybe in your room or the kitchen. Say its name.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "sound-match",
            description: "Finds a real object whose name begins with the target sound",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names an object that starts with a different sound.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a /b/ object with adult modeling of the sound first.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names an object that genuinely starts with /b/.",
              },
            ],
          },
          {
            id: "sound-isolation",
            description: "Isolates and says the first sound of the found word",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Says the whole word only, even with prompting." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Stretches the first sound ('b-b-ball') when asked to say it slowly.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Says the first sound by itself, then the word ('/b/ ... ball').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Hunt for something whose name starts with /b/. Bring it to the camera or point to it while a grown-up says its name.",
            responseMode: "gesture",
            supports: ["show-or-point response accepted", "facilitator names the object to confirm the match"],
          },
        },
      },
    },
    {
      id: "sage-k-trans-02",
      title: "Words out in the world",
      skillId: "ccss-ela.K.RF.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Print is everywhere, not just in books — on cereal boxes, street signs, and doors. When you read the word on a sign, which way do your eyes travel?",
      difficulty: "stretch",
      choices: [
        { id: "ltr", label: "Left to right", correct: true },
        { id: "rtl", label: "Right to left", correct: false },
        { id: "btt", label: "Bottom to top", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "sage-k-summ-01",
      title: "Show what you remember",
      skillId: "ccss-ela.K.RL.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last story question, all on your own: at the END of the story, what did Bun and Fox do with the carrot?",
      difficulty: "core",
      assetRefs: ["img-story-garden"],
      choices: [
        { id: "shared", label: "They shared it for lunch", correct: true },
        { id: "threw", label: "They threw it away", correct: false },
        { id: "planted", label: "They planted it again", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "key-detail-recall",
            description: "Recalls the story's ending without a replay",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses an ending that did not happen, even after a replay.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the correct ending after one story replay.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the correct ending immediately from memory.",
              },
            ],
          },
          {
            id: "question-word-understanding",
            description: "Responds to the question word 'what did they do' with an action",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Answers with a character or place instead of an action.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Answers with an action after the question is rephrased.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Answers the 'what' question with the correct action the first time.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "How did the story end? Tap the picture, or say one word like 'shared'.",
            responseMode: "selection",
            supports: ["ending picture cards as answers", "one-word answers accepted"],
          },
        },
      },
    },
    {
      id: "sage-k-summ-02",
      title: "Blend it yourself",
      skillId: "ccss-ela.K.RF.3",
      type: "voice",
      phase: "summative",
      prompt: "Show me your blending power. Listen: /s/ ... /u/ ... /n/. Slide the sounds together and say the word.",
      expectedAnswer: "sun",
      difficulty: "stretch",
      assetRefs: ["img-sun"],
      rubric: {
        criteria: [
          {
            id: "blending-accuracy",
            description: "Blends three phonemes into the correct word",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Repeats the separate sounds or says a different word.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Blends to 'sun' after hearing the sounds a second time closer together.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Blends to 'sun' on the first hearing.",
              },
            ],
          },
          {
            id: "blending-smoothness",
            description: "Produces the word as one smooth unit",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Says the sounds with full stops between them." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the word in stretched form ('sss-uuu-nnn') then normally.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Says the word smoothly at a natural speed right away.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "/s/ /u/ /n/ ... say the word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "sounds replay closer together on request"],
          },
        },
      },
    },
    {
      id: "sage-k-summ-03",
      title: "Draw your book opinion",
      skillId: "ccss-ela.K.W.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Time to be a book reviewer! Draw a picture that shows what YOU think of Bun's story: draw Bun under a big sun if you loved it, or under a rain cloud if you didn't — then add the story part that made you decide.",
      difficulty: "stretch",
      assetRefs: ["img-story-garden"],
      rubric: {
        criteria: [
          {
            id: "opinion-expressed",
            description: "The drawing communicates a clear opinion about the book",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drawing shows story content but no sun/cloud or other opinion marker.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Opinion marker appears after a reminder about the sun-or-cloud choice.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Drawing independently includes a clear opinion marker a viewer can read.",
              },
            ],
          },
          {
            id: "reason-connected",
            description: "The drawing (or dictation about it) links the opinion to a story detail",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No story detail appears or is dictated." },
              {
                score: 2,
                label: "Developing",
                descriptor: "A story detail appears but the learner cannot say how it connects.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "A story detail appears and the learner dictates why it drove the opinion.",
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
              "Build your book review: drag the sun sticker or the cloud sticker next to Bun, then drag one sticker of your favorite story thing beside it.",
            responseMode: "manipulation",
            supports: ["sun/cloud and story-object sticker palette", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a smiling-sun card and a rain-cloud card after re-reading a page. Invite the learner to pick up or push forward one card; photograph the chosen card with the book page as the work sample.",
            responseMode: "manipulation",
            supports: ["sun and cloud choice cards", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const sageStarterPack: ContentPack = sealAuthoredPack(draft, {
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
    "Version 2.0.0: replaces the 4-activity placeholder with a complete instructional sequence built around the original story 'Bun the Bunny and the Stuck Carrot' — 20 activities across instruction, guided practice, formative checks, reteaching, independent practice, transfer, and summative evidence covering print concepts, phonological awareness, phonics, comprehension, and opinion writing; explicit five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});
