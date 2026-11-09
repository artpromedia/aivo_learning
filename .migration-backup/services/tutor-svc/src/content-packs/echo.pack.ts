/**
 * Echo — Speech & Language, early childhood (PRE_K) starter pack.
 *
 * Complete authored instructional sequence for the `echo` speech tutor,
 * anchored on ASHA-aligned early speech-and-language skills from
 * `@aivo/skill-graphs/seeds/asha-speech-early`. The arc teaches the initial
 * /s/ sound, a first core-vocabulary set (MORE / HELP / STOP / WANT /
 * ALL DONE / PLAY), requesting through speech or AAC, conversational
 * turn-taking, and telling one thing that happened today: direct
 * instruction → guided practice → independent practice with formative
 * checks → reteaching → transfer to home routines → summative evidence.
 *
 * A speech pack must serve learners who cannot yet speak: every voice
 * activity that claims LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC authors a
 * real alternative — AAC symbol presses, pointing, gesture, and
 * facilitator-mediated object exchange — because producing communication
 * in ANY modality is the goal, not producing sound.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const S_MOUTH_CUE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 100'><circle cx='50' cy='50' r='40' fill='#fcd7a0' stroke='#b5813c' stroke-width='2'/><circle cx='36' cy='40' r='4' fill='#333'/><circle cx='64' cy='40' r='4' fill='#333'/><path d='M32 62 Q50 76 68 62' fill='none' stroke='#333' stroke-width='3'/><line x1='36' y1='65' x2='64' y2='65' stroke='#fff' stroke-width='4'/><text x='100' y='52' font-size='30' fill='#2a7' font-family='sans-serif'>S</text><path d='M122 40 q12 -5 24 0' fill='none' stroke='#7cc' stroke-width='2'/><path d='M122 50 q14 -3 28 0' fill='none' stroke='#7cc' stroke-width='2'/><path d='M122 60 q12 5 24 0' fill='none' stroke='#7cc' stroke-width='2'/></svg>`;
const S_OBJECTS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 100'><g stroke='#e8a000' stroke-width='3'><line x1='40' y1='8' x2='40' y2='20'/><line x1='40' y1='60' x2='40' y2='72'/><line x1='8' y1='40' x2='20' y2='40'/><line x1='60' y1='40' x2='72' y2='40'/><line x1='18' y1='18' x2='26' y2='26'/><line x1='54' y1='54' x2='62' y2='62'/><line x1='62' y1='18' x2='54' y2='26'/><line x1='26' y1='54' x2='18' y2='62'/></g><circle cx='40' cy='40' r='18' fill='#fc3' stroke='#e8a000' stroke-width='2'/><text x='24' y='94' font-size='12' fill='#555' font-family='sans-serif'>sun</text><path d='M110 15 v28 q0 20 20 20 h14 q10 0 10 -10 q0 -8 -8 -9 h-14 v-29 z' fill='#48f' stroke='#226' stroke-width='2'/><line x1='110' y1='24' x2='132' y2='24' stroke='#fff' stroke-width='3'/><text x='108' y='94' font-size='12' fill='#555' font-family='sans-serif'>sock</text><rect x='185' y='38' width='56' height='30' rx='10' fill='#9cf' stroke='#369' stroke-width='2'/><circle cx='196' cy='26' r='5' fill='none' stroke='#9cf' stroke-width='2'/><circle cx='212' cy='18' r='7' fill='none' stroke='#9cf' stroke-width='2'/><circle cx='228' cy='28' r='4' fill='none' stroke='#9cf' stroke-width='2'/><text x='196' y='94' font-size='12' fill='#555' font-family='sans-serif'>soap</text></svg>`;
const EVERYDAY_OBJECTS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 100'><circle cx='42' cy='45' r='24' fill='#e55' stroke='#922' stroke-width='2'/><path d='M20 40 q22 -14 44 0' fill='none' stroke='#fff' stroke-width='3'/><path d='M20 52 q22 14 44 0' fill='none' stroke='#fff' stroke-width='3'/><text x='30' y='92' font-size='12' fill='#555' font-family='sans-serif'>ball</text><path d='M108 26 h44 l-6 40 h-32 z' fill='#7b5' stroke='#463' stroke-width='2'/><path d='M152 32 q16 4 0 20' fill='none' stroke='#463' stroke-width='3'/><text x='116' y='92' font-size='12' fill='#555' font-family='sans-serif'>cup</text><g stroke='#e8a000' stroke-width='3'><line x1='218' y1='10' x2='218' y2='20'/><line x1='218' y1='68' x2='218' y2='78'/><line x1='189' y1='44' x2='199' y2='44'/><line x1='237' y1='44' x2='247' y2='44'/></g><circle cx='218' cy='44' r='16' fill='#fc3' stroke='#e8a000' stroke-width='2'/><text x='208' y='92' font-size='12' fill='#555' font-family='sans-serif'>sun</text></svg>`;
const CORE_BOARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 246 166'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='2' y='2' width='78' height='78' rx='6'/><rect x='84' y='2' width='78' height='78' rx='6'/><rect x='166' y='2' width='78' height='78' rx='6'/><rect x='2' y='84' width='78' height='78' rx='6'/><rect x='84' y='84' width='78' height='78' rx='6'/><rect x='166' y='84' width='78' height='78' rx='6'/></g><g stroke='#27c' stroke-width='6' stroke-linecap='round'><line x1='41' y1='18' x2='41' y2='46'/><line x1='27' y1='32' x2='55' y2='32'/></g><text x='24' y='70' font-size='13' fill='#333' font-family='sans-serif'>MORE</text><rect x='113' y='16' width='16' height='26' rx='6' fill='#fb6'/><g stroke='#fb6' stroke-width='5' stroke-linecap='round'><line x1='108' y1='20' x2='108' y2='40'/><line x1='134' y1='20' x2='134' y2='40'/><line x1='121' y1='12' x2='121' y2='18'/></g><text x='105' y='70' font-size='13' fill='#333' font-family='sans-serif'>HELP</text><polygon points='205,12 219,12 227,20 227,34 219,42 205,42 197,34 197,20' fill='#d33'/><text x='188' y='70' font-size='13' fill='#333' font-family='sans-serif'>STOP</text><path d='M41 102 q-10 -10 -18 0 q-6 8 18 24 q24 -16 18 -24 q-8 -10 -18 0' fill='#e6a'/><text x='23' y='152' font-size='13' fill='#333' font-family='sans-serif'>WANT</text><path d='M104 118 l12 12 l24 -24' fill='none' stroke='#2a7' stroke-width='7' stroke-linecap='round'/><text x='89' y='152' font-size='12' fill='#333' font-family='sans-serif'>ALL DONE</text><circle cx='205' cy='114' r='16' fill='#e55'/><path d='M191 110 q14 -9 28 0' fill='none' stroke='#fff' stroke-width='2'/><text x='187' y='152' font-size='13' fill='#333' font-family='sans-serif'>PLAY</text></svg>`;
const SNACK_CHOICE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 110'><circle cx='55' cy='60' r='30' fill='#e33' stroke='#811' stroke-width='2'/><rect x='52' y='22' width='6' height='14' rx='3' fill='#653'/><path d='M58 28 q18 -12 22 4 q-16 8 -22 -4' fill='#5a3'/><text x='38' y='104' font-size='13' fill='#555' font-family='sans-serif'>apple</text><rect x='135' y='34' width='54' height='54' rx='8' fill='#e9b96b' stroke='#a67a30' stroke-width='2'/><g fill='#a67a30'><circle cx='150' cy='50' r='2.5'/><circle cx='174' cy='50' r='2.5'/><circle cx='150' cy='72' r='2.5'/><circle cx='174' cy='72' r='2.5'/><circle cx='162' cy='61' r='2.5'/></g><text x='138' y='104' font-size='13' fill='#555' font-family='sans-serif'>cracker</text></svg>`;
const DAY_STRIP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='2' y='2' width='92' height='88' rx='6'/><rect x='104' y='2' width='92' height='88' rx='6'/><rect x='206' y='2' width='92' height='88' rx='6'/></g><line x1='8' y1='62' x2='88' y2='62' stroke='#795' stroke-width='3'/><path d='M28 62 a20 20 0 0 1 40 0 z' fill='#fc3' stroke='#e8a000' stroke-width='2'/><g stroke='#e8a000' stroke-width='2'><line x1='48' y1='30' x2='48' y2='38'/><line x1='30' y1='38' x2='36' y2='44'/><line x1='66' y1='38' x2='60' y2='44'/></g><text x='24' y='84' font-size='11' fill='#555' font-family='sans-serif'>wake up</text><rect x='124' y='52' width='24' height='18' fill='#e55' stroke='#922'/><rect x='150' y='52' width='24' height='18' fill='#48f' stroke='#226'/><rect x='137' y='32' width='24' height='18' fill='#fc3' stroke='#a80'/><text x='136' y='84' font-size='11' fill='#555' font-family='sans-serif'>play</text><path d='M226 44 h48 l-6 22 h-36 z' fill='#7b5' stroke='#463' stroke-width='2'/><ellipse cx='250' cy='44' rx='24' ry='6' fill='#ada' stroke='#463' stroke-width='2'/><line x1='276' y1='30' x2='284' y2='50' stroke='#888' stroke-width='3'/><text x='234' y='84' font-size='11' fill='#555' font-family='sans-serif'>snack</text></svg>`;
const BUBBLES_BLOCKS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 110'><line x1='40' y1='96' x2='58' y2='58' stroke='#a6c' stroke-width='4'/><circle cx='62' cy='50' r='12' fill='none' stroke='#a6c' stroke-width='4'/><g fill='none' stroke='#8ac' stroke-width='2'><circle cx='84' cy='34' r='7'/><circle cx='98' cy='50' r='5'/><circle cx='88' cy='16' r='4'/></g><text x='26' y='108' font-size='12' fill='#555' font-family='sans-serif'>bubbles</text><rect x='150' y='68' width='28' height='28' fill='#e55' stroke='#922' stroke-width='2'/><rect x='180' y='68' width='28' height='28' fill='#48f' stroke='#226' stroke-width='2'/><rect x='165' y='38' width='28' height='28' fill='#fc3' stroke='#a80' stroke-width='2'/><text x='152' y='108' font-size='12' fill='#555' font-family='sans-serif'>blocks</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "echo-speech-early-starter",
  title: "Echo — Speech & Language Early Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "PRE_K",
  skillGraphRefs: ["asha-speech-early"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 7000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Spoken prompts with picture support on every item; learners answer with words and short phrases, and voice items model the target before asking for it.",
      supports: ["modeled target word before every voice item", "picture beside every prompt"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    SUPPORTED: {
      description:
        "One instruction at a time, an extra model of every target sound and word, choice sets of three or fewer, and unlimited replays of the model before the learner responds.",
      supports: ["extra modeled repetition on request", "reduced choice sets", "extended wait time"],
      responseModes: ["verbal", "single_word", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Every speaking item accepts a single word, a word approximation, or a point to a picture instead of a phrase; prompts are re-authored to ask for exactly one word with the printed word and picture shown together.",
      supports: ["single-word and approximation scoring", "point-to-picture alternative on every voice item"],
      responseModes: ["single_word", "pointing", "selection", "aac_symbol"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable without any speech: core-word items run on an AAC symbol board, picture items accept a tap or point, and turn-taking items accept a wave, sign, or symbol press as a full conversational turn.",
      supports: ["on-screen AAC core board mirroring the lesson vocabulary", "tap and gesture responses accepted as complete turns"],
      responseModes: ["aac_symbol", "pointing", "selection", "gesture"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-object exchanges: the facilitator sets up snack, bubble, and toy routines, pauses at a choice point, and treats a reach, lean, hand-over, or sustained look as the learner's communication; the screen scripts each routine step by step.",
      supports: ["facilitator routine scripts for every claimed activity", "real-object kits (bubbles, snack, blocks) mirrored on screen"],
      responseModes: ["gesture", "manipulation", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-s-mouth-cue",
      kind: "inline_svg",
      src: S_MOUTH_CUE_SVG,
      alt: "A smiling face with teeth gently closed, next to a large letter S with thin air-stream lines flowing out.",
    },
    {
      id: "img-s-objects",
      kind: "inline_svg",
      src: S_OBJECTS_SVG,
      alt: "Three labeled pictures in a row: a yellow sun with rays, a blue sock, and a bar of soap with bubbles.",
    },
    {
      id: "img-everyday-objects",
      kind: "inline_svg",
      src: EVERYDAY_OBJECTS_SVG,
      alt: "Three labeled pictures in a row: a red ball, a green cup, and a yellow sun.",
    },
    {
      id: "img-core-board",
      kind: "inline_svg",
      src: CORE_BOARD_SVG,
      alt: "A six-cell AAC core board with a symbol in each cell: MORE (plus sign), HELP (raised hand), STOP (red octagon), WANT (heart), ALL DONE (check mark), and PLAY (ball).",
    },
    {
      id: "img-snack-choice",
      kind: "inline_svg",
      src: SNACK_CHOICE_SVG,
      alt: "Two labeled snack pictures side by side: a red apple with a stem and leaf, and a square cracker with holes.",
    },
    {
      id: "img-day-strip",
      kind: "inline_svg",
      src: DAY_STRIP_SVG,
      alt: "A three-panel picture strip of a day: the sun rising (wake up), stacked blocks (play), and a bowl with a spoon (snack).",
    },
    {
      id: "img-bubbles-blocks",
      kind: "inline_svg",
      src: BUBBLES_BLOCKS_SVG,
      alt: "Two labeled choices side by side: a bubble wand with floating bubbles, and three stacked toy blocks.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "echo-inst-01",
      title: "The snake sound /s/",
      skillId: "asha.early.artic.initial",
      type: "narration",
      phase: "instruction",
      prompt:
        "Today we learn the snake sound: sss! Watch my mouth. My teeth come together, my lips make a little smile, and the air slides out slow and quiet: sssss. It starts words like SSSun. Put your teeth together, smile, and let your air hiss with me: sssss.",
      difficulty: "intro",
      assetRefs: ["img-s-mouth-cue"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Snake sound. Teeth together. Smile. Blow slow: sss. Try one little sss with me.",
            responseMode: "single_word",
            supports: ["one cue at a time with the mouth picture enlarged", "any hiss or approximation counts"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the mouth picture. When the S lights up, touch the S. Feel the quiet air on your hand while the sound plays.",
            responseMode: "pointing",
            supports: ["tap-along S highlighting", "no spoken response required — watching and touching is joining in"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's hand palm-up near your mouth and make a long sss so they feel the airstream. Pause, offer your hand, and repeat each time the learner reaches, looks, or leans toward you.",
            responseMode: "gesture",
            supports: ["feel-the-air routine script", "repeat-on-request: any reach or look restarts the sound"],
          },
        },
      },
    },
    {
      id: "echo-inst-02",
      title: "Six power words",
      skillId: "asha.early.vocab.core",
      type: "narration",
      phase: "instruction",
      prompt:
        "These six power words work everywhere: MORE, HELP, STOP, WANT, ALL DONE, PLAY. You can say them, sign them, or press them on your board — every way counts as talking! Watch: the bubbles pop and I want them again, so I press MORE. My zipper is stuck, so I say HELP.",
      difficulty: "intro",
      assetRefs: ["img-core-board"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Six words: MORE. HELP. STOP. WANT. ALL DONE. PLAY. Touch each one as it is named. Say any one you like.",
            responseMode: "pointing",
            supports: ["one board cell lights at a time", "single-word imitation invited, never required"],
          },
          NON_VERBAL: {
            prompt: "Your talking board! Each symbol lights up while its word plays. Press the symbol that lights up to hear it again.",
            responseMode: "aac_symbol",
            supports: ["press-to-hear on every cell", "board layout matches the learner's own device"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: run a bubbles routine. Blow bubbles, then cap the wand and wait. When the learner reaches, leans, or vocalizes, say 'MORE!', press MORE on the board, and blow again — pairing their signal with the word.",
            responseMode: "gesture",
            supports: ["pause-and-wait bubbles script", "facilitator voices and presses the word the learner's body asked for"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "echo-guided-01",
      title: "Say it with me: sun",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Let's say a snake-sound word together. Teeth together, little smile... sss-un. Sun! Now say 'sun' with me.",
      expectedAnswer: "sun|ssun|s un",
      difficulty: "intro",
      assetRefs: ["img-s-objects"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the sun. Say 'sun' — just the one word, any way you can.",
            responseMode: "single_word",
            supports: ["approximations like 'thun' or 'un' are praised and shaped", "model replays on request"],
          },
          NON_VERBAL: {
            prompt: "Listen: sss-un. Now touch the sun picture when you hear its word.",
            responseMode: "pointing",
            supports: ["sound-to-picture matching replaces speaking", "sun picture enlarged as a single target"],
          },
        },
      },
    },
    {
      id: "echo-guided-02",
      title: "Find the ball",
      skillId: "asha.early.vocab.core",
      type: "tap",
      phase: "guided_practice",
      prompt: "Let's find things together. One of these pictures is a BALL — it is round and it bounces. Tap the ball.",
      difficulty: "intro",
      assetRefs: ["img-everyday-objects"],
      choices: [
        { id: "ball", label: "Ball", correct: true },
        { id: "cup", label: "Cup", correct: false },
        { id: "sun", label: "Sun", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Where is the ball? Tap it.",
            responseMode: "pointing",
            supports: ["picture names spoken on touch", "two-picture field if three is too many"],
          },
          NON_VERBAL: {
            prompt: "Tap the round toy that bounces.",
            responseMode: "pointing",
            supports: ["large picture targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set a real ball and a real cup in front of the learner. Say 'ball!' and wait. A reach, touch, or look toward the ball is the answer — then roll it back and forth as the reward.",
            responseMode: "gesture",
            supports: ["real-object field of two", "reach-and-look observation protocol with play reward"],
          },
        },
      },
    },
    {
      id: "echo-guided-03",
      title: "Ask for more bubbles",
      skillId: "asha.early.aac.request",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Pop! Pop! The bubbles stopped. You want them again! Ask me with your word: say 'more' — or sign it, or press MORE on your board. Ready? Ask for more.",
      expectedAnswer: "more|more bubbles|more please|want more",
      difficulty: "core",
      assetRefs: ["img-core-board"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bubbles stopped. Want them? Say 'more'.",
            responseMode: "single_word",
            supports: ["single word or approximation accepted", "MORE symbol shown while the learner speaks"],
          },
          NON_VERBAL: {
            prompt: "Bubbles stopped. Press MORE on your board to make them come back.",
            responseMode: "aac_symbol",
            supports: ["MORE cell enlarged and pulsing gently", "bubbles restart instantly on the press"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: blow real bubbles, then hold the closed wand at the learner's eye level and wait up to ten seconds. Treat a reach toward the wand, a lean, or a look between you and the wand as 'more' — name it ('More!') and blow again.",
            responseMode: "gesture",
            supports: ["pause-and-wait request routine", "immediate real reward for any communicative signal"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "echo-form-01",
      title: "Check: say soap",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "formative_check",
      prompt: "Your turn on your own now. Listen once: sss-oap. Look at the soap picture and say 'soap'.",
      expectedAnswer: "soap|ssoap|s oap",
      difficulty: "core",
      assetRefs: ["img-s-objects"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Soap. Your turn — say 'soap'.",
            responseMode: "single_word",
            supports: ["one replay of the model on request", "approximation with any starting hiss accepted"],
          },
        },
      },
    },
    {
      id: "echo-form-02",
      title: "Check: which word asks for it again?",
      skillId: "asha.early.vocab.core",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "The bubbles are all gone and you want to keep playing. Which power word tells me that?",
      difficulty: "core",
      assetRefs: ["img-core-board"],
      choices: [
        { id: "more", label: "MORE", correct: true },
        { id: "stop", label: "STOP", correct: false },
        { id: "alldone", label: "ALL DONE", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bubbles gone. You want them back. Which word? Tap it.",
            responseMode: "selection",
            supports: ["symbols spoken aloud on touch", "field reduced to two symbols if needed"],
          },
          NON_VERBAL: {
            prompt: "You want the bubbles back. Press the symbol that asks for them again.",
            responseMode: "aac_symbol",
            supports: ["board cells as answer targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "echo-form-03",
      title: "Check: hear the snake sound",
      skillId: "asha.early.artic.initial",
      type: "tap",
      phase: "formative_check",
      prompt: "Listen with your best ears: sss. One of these pictures starts with that sound. Tap the picture whose name starts with sss.",
      difficulty: "core",
      assetRefs: ["img-everyday-objects"],
      choices: [
        { id: "sun", label: "Sun", correct: true },
        { id: "ball", label: "Ball", correct: false },
        { id: "cup", label: "Cup", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "sss... Which picture starts with sss? Tap it.",
            responseMode: "pointing",
            supports: ["sound replays on request", "picture names whispered on touch"],
          },
          NON_VERBAL: {
            prompt: "Listen to the hissing sound, then tap the picture that starts with it.",
            responseMode: "pointing",
            supports: ["large picture targets", "listening-only task — no speech asked for"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "echo-reteach-01",
      title: "Reteach: feel the quiet air",
      skillId: "asha.early.artic.initial",
      type: "narration",
      phase: "reteach",
      prompt:
        "Is the snake sound tricky? Let's try a new way — with your hand! Hold your hand flat in front of your mouth. Now blow air slow and thin, like blowing through a tiny straw: sss. Feel it? The snake sound is AIR you can feel, not a loud voice. Cold slow air on your hand means you found it.",
      difficulty: "intro",
      assetRefs: ["img-s-mouth-cue"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hand up. Blow slow: sss. Feel the air. Try again, slow.",
            responseMode: "single_word",
            supports: ["one step at a time with long pauses", "any felt airstream celebrated before asking for the sound"],
          },
          NON_VERBAL: {
            prompt: "Hold your hand in front of your mouth and blow a slow, thin stream of air. Show a thumbs-up when you feel it.",
            responseMode: "gesture",
            supports: ["airflow practice without voicing", "thumbs-up or nod as the response"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold a small feather or tissue strip in front of your mouth and make it flutter with a long sss. Offer it to the learner and gently guide their hand to hold it near their own mouth; any breath that moves it gets a cheer.",
            responseMode: "manipulation",
            supports: ["feather-and-breath co-engagement kit", "hand-under-hand guidance with immediate praise"],
          },
        },
      },
    },
    {
      id: "echo-reteach-02",
      title: "Reteach: the asking ladder",
      skillId: "asha.early.aac.request",
      type: "narration",
      phase: "reteach",
      prompt:
        "Asking has a ladder, and every step is real talking. Step one: reach or point at what you want — that asks! Step two: press its picture on your board — that asks too! Step three: say the word. Watch me want the apple: I point at it... I press APPLE... I say 'apple, please'. You can ask from ANY step of the ladder.",
      difficulty: "intro",
      assetRefs: ["img-snack-choice"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Asking ladder: point... press... say the word. Point at the apple with me. Now say 'apple' if you can.",
            responseMode: "pointing",
            supports: ["each ladder step modeled twice, slowly", "word invited only after pointing succeeds"],
          },
          NON_VERBAL: {
            prompt: "Point at the snack you want. Then press its picture. Pointing and pressing are both real asking.",
            responseMode: "aac_symbol",
            supports: ["point-then-press practice with no speech step", "snack pictures mirrored on the AAC board"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold a real apple slice and a cracker, one in each open palm, and wait quietly. Give whichever one the learner reaches for or looks at longest, naming it warmly ('Apple! You asked for apple!').",
            responseMode: "gesture",
            supports: ["two-palm real-object offer routine", "reach or gaze honored and named as asking"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "echo-ind-01",
      title: "Say sock all by yourself",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "independent_practice",
      prompt: "Here is a sock — the thing that keeps your toes warm. All by yourself, no model this time: say 'sock'.",
      expectedAnswer: "sock|ssock|s ock",
      difficulty: "core",
      assetRefs: ["img-s-objects"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sock. Say 'sock' by yourself.",
            responseMode: "single_word",
            supports: ["extended wait time before any help", "approximation with a starting hiss accepted"],
          },
        },
      },
    },
    {
      id: "echo-ind-02",
      title: "Snack time: find the apple",
      skillId: "asha.early.vocab.core",
      type: "tap",
      phase: "independent_practice",
      prompt: "Snack time! You may pick one snack. Tap the apple — the red fruit with the stem on top.",
      difficulty: "core",
      assetRefs: ["img-snack-choice"],
      choices: [
        { id: "apple", label: "Apple", correct: true },
        { id: "cracker", label: "Cracker", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Snack time. Tap the apple.",
            responseMode: "pointing",
            supports: ["names spoken on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the red fruit to choose your snack.",
            responseMode: "pointing",
            supports: ["two large picture targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at real snack time, hold up an apple slice and a cracker. Say 'apple?' while lifting the apple slightly. Give the learner whichever they reach for or gaze at, and name their choice out loud.",
            responseMode: "gesture",
            supports: ["real snack choice routine", "choice honored immediately so asking pays off"],
          },
        },
      },
    },
    {
      id: "echo-ind-03",
      title: "Ask for help with the lid",
      skillId: "asha.early.aac.request",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Oh no — the bubble jar lid is stuck tight and your hands can't open it. Ask me to help you: use your HELP word, your sign, or your board.",
      expectedAnswer: "help|help me|help please|open it",
      difficulty: "core",
      assetRefs: ["img-core-board"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Lid is stuck. Say 'help'.",
            responseMode: "single_word",
            supports: ["single word or approximation accepted", "HELP symbol highlighted while asking"],
          },
          NON_VERBAL: {
            prompt: "The lid is stuck. Press HELP on your board so I know to open it.",
            responseMode: "aac_symbol",
            supports: ["HELP cell enlarged as the single target", "jar opens on screen the moment HELP is pressed"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a clear jar with a favorite item inside, lid on tight. Wait. When the learner pushes the jar back to you, reaches to you, or looks between you and the jar, say 'Help! You asked for help!' and open it right away.",
            responseMode: "gesture",
            supports: ["stuck-jar request routine with a motivating item", "hand-back or gaze treated as a full request"],
          },
        },
      },
    },
    {
      id: "echo-ind-04",
      title: "Your turn to say hi",
      skillId: "asha.early.convo.turn",
      type: "voice",
      phase: "independent_practice",
      prompt: "Talking is like rolling a ball back and forth. I roll first: 'Hi!' Now the turn is yours — roll it back. Say 'hi' to me.",
      expectedAnswer: "hi|hello|hi echo|hiya",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "I say 'hi'. Your turn: say 'hi'.",
            responseMode: "single_word",
            supports: ["single word closes the turn", "wave accepted alongside the word"],
          },
          NON_VERBAL: {
            prompt: "I say 'hi!' Take your turn back: wave to me, or press HI on your board.",
            responseMode: "gesture",
            supports: ["wave or symbol press counts as a full conversational turn", "on-screen hand waves back"],
          },
        },
      },
    },
    {
      id: "echo-ind-05",
      title: "Put your day in order",
      skillId: "asha.early.narrate.event",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "A day is a little story with an order. First we wake up, next we play, last we have snack. Drag the three pictures into story order: first, next, last.",
      difficulty: "stretch",
      assetRefs: ["img-day-strip"],
      choices: [
        { id: "wake", label: "Waking up with the sun", value: "zone-first" },
        { id: "play", label: "Playing with blocks", value: "zone-next" },
        { id: "snack", label: "Eating snack", value: "zone-last" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "First... next... last. Drag each picture to its spot.",
            responseMode: "manipulation",
            supports: ["zones speak 'first / next / last' on touch", "one picture offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag the day pictures into order along the arrow: morning first, snack last.",
            responseMode: "manipulation",
            supports: ["arrow guide under the zones", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use the learner's real object schedule — a spoon for snack, a block for play, a small blanket for waking up. Hand objects one at a time and guide the learner to place each in the left-to-right schedule tray as you narrate the day.",
            responseMode: "manipulation",
            supports: ["real object-schedule tray", "hand-under-hand placement with spoken narration"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "echo-trans-01",
      title: "Ask at bath time",
      skillId: "asha.early.aac.request",
      type: "voice",
      phase: "transfer",
      prompt:
        "Tonight at bath time, there will be something you want — your duck, more splashing, or warm water. Ask a grown-up for it using your ladder: point, press, or say the word. Tell me now: what will you ask for, and how?",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "request-form",
            description: "Produces a recognizable request (gesture, symbol, or word) aimed at a partner",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Shows wanting (fussing, grabbing) without directing a request to a partner." },
              { score: 2, label: "Developing", descriptor: "Directs a point, symbol press, or word to the partner after a prompt or model." },
              { score: 3, label: "Secure", descriptor: "Directs a clear point, symbol press, or word to the partner without prompting." },
            ],
          },
          {
            id: "request-specificity",
            description: "The request identifies WHAT is wanted",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Request does not identify an item (general reaching or 'uh')." },
              { score: 2, label: "Developing", descriptor: "Identifies the item when the partner offers two choices." },
              { score: 3, label: "Secure", descriptor: "Names, signs, or selects the specific item unaided." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bath time tonight. What will you ask for? Say the one word — 'duck', 'more', 'water'.",
            responseMode: "single_word",
            supports: ["single-word plan accepted", "bath picture choices to point at while planning"],
          },
          NON_VERBAL: {
            prompt: "Bath time is coming. Press the symbol for the thing you will ask for tonight.",
            responseMode: "aac_symbol",
            supports: ["bath-time symbol page (duck, more, water, bubbles)", "family gets a note explaining the plan"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator note for home: at bath time, hold the duck just out of reach and wait five seconds before giving it. Treat any reach, kick, look, or vocalization as the ask — name it ('Duck!') and give it immediately.",
            responseMode: "gesture",
            supports: ["home routine card for caregivers", "pause-and-wait script embedded in a real routine"],
          },
        },
      },
    },
    {
      id: "echo-trans-02",
      title: "Tell me about your day",
      skillId: "asha.early.narrate.event",
      type: "voice",
      phase: "transfer",
      prompt:
        "You are the storyteller now! Think about YOUR real day today — not the pictures, your own day. Tell me one thing that happened. You can start with 'I...' or 'We...'.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-day-strip"],
      rubric: {
        criteria: [
          {
            id: "event-content",
            description: "Communicates a real event from the learner's day",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No event conveyed, or repeats the screen's example verbatim." },
              { score: 2, label: "Developing", descriptor: "Conveys a real event with adult questions ('Did you play? With what?')." },
              { score: 3, label: "Secure", descriptor: "Conveys a real event unprompted, in any modality." },
            ],
          },
          {
            id: "sequence-language",
            description: "Marks order or completeness (first/then, one clear who-did-what)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Single word with no event structure ('ball')." },
              { score: 2, label: "Developing", descriptor: "Two linked ideas or an agent plus action ('I played blocks')." },
              { score: 3, label: "Secure", descriptor: "Ordered telling with a sequence word or two connected events." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Your day. Tell me one thing — one word is a great story start. 'Play'? 'Park'? 'Snack'?",
            responseMode: "single_word",
            supports: ["single-word event accepted and expanded by the tutor", "picture strip as a reminder menu"],
          },
          NON_VERBAL: {
            prompt: "Point to the picture that is most like something YOU did today — or show me with your board.",
            responseMode: "pointing",
            supports: ["day-picture menu as the response field", "tutor narrates the learner's selection back as a story"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: gather two real objects from today — for example the cup from snack and a block from play. Offer both and ask 'What did you do today?' The object the learner takes, taps, or looks at is their telling; narrate it back warmly.",
            responseMode: "manipulation",
            supports: ["remnant-object storytelling kit", "facilitator narrates the chosen object into a sentence"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "echo-summ-01",
      title: "Snake-sound picture walk",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "summative",
      evidenceClaim: { demand: "reconstruction", note: "The picture names are modelled in the prompt: evidences /s/ articulation on imitation, not spontaneous naming." },
      prompt:
        "Show me everything you learned about the snake sound! Walk across the three pictures and say each name: sun... sock... soap. Say all three.",
      expectedAnswer: "sun sock soap|sun, sock, soap|ssun ssock ssoap",
      difficulty: "core",
      assetRefs: ["img-s-objects"],
      rubric: {
        criteria: [
          {
            id: "initial-s-accuracy",
            description: "Produces an initial /s/ (or shaped approximation) on the target words",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Initial /s/ absent or replaced on all three words even after a model." },
              { score: 2, label: "Developing", descriptor: "Recognizable initial /s/ or close approximation on at least two of three words." },
              { score: 3, label: "Secure", descriptor: "Clear initial /s/ on all three words without a fresh model." },
            ],
          },
          {
            id: "independence",
            description: "Level of prompting needed to complete the picture walk",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Needs a word-by-word model to attempt each picture." },
              { score: 2, label: "Developing", descriptor: "Completes the walk after one reminder or one replayed model." },
              { score: 3, label: "Secure", descriptor: "Completes all three pictures independently on the first try." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three pictures. Say each name, one at a time: sun. Sock. Soap.",
            responseMode: "single_word",
            supports: ["one picture presented at a time", "long pauses between words with no time pressure"],
          },
        },
      },
    },
    {
      id: "echo-summ-02",
      title: "Pick the power word",
      skillId: "asha.early.vocab.core",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last power-word question! Your block tower crashes and you cannot fix it alone. Which word from your board tells someone what you need?",
      difficulty: "core",
      assetRefs: ["img-core-board"],
      choices: [
        { id: "help", label: "HELP", correct: true },
        { id: "play", label: "PLAY", correct: false },
        { id: "stop", label: "STOP", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "word-selection",
            description: "Selects the core word that matches the communicative need",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Selects an unrelated word even with the scene re-explained." },
              { score: 2, label: "Developing", descriptor: "Selects HELP after the scene is re-told or choices are reduced to two." },
              { score: 3, label: "Secure", descriptor: "Selects HELP immediately from the full field." },
            ],
          },
          {
            id: "functional-use",
            description: "Shows the word is usable, not just recognizable (says, signs, or presses it toward a partner)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Taps the answer but does not direct it to anyone." },
              { score: 2, label: "Developing", descriptor: "Directs the word to the tutor or facilitator after a prompt." },
              { score: 3, label: "Secure", descriptor: "Spontaneously directs the word to a partner (looks, says, signs, or presses toward them)." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tower crashed. You need someone. Which word? Tap it.",
            responseMode: "selection",
            supports: ["symbols spoken on touch", "field of two if three overwhelms"],
          },
          NON_VERBAL: {
            prompt: "Your tower crashed and you cannot fix it. Press the symbol that gets someone to come.",
            responseMode: "aac_symbol",
            supports: ["board cells as answer targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "echo-summ-03",
      title: "Our little conversation",
      skillId: "asha.early.convo.turn",
      type: "voice",
      phase: "summative",
      prompt:
        "Time for a real back-and-forth, like big talkers do. I ask: 'Do you like bubbles or blocks better?' Take your turn and answer me — then wait, because the next turn is mine!",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-bubbles-blocks"],
      rubric: {
        criteria: [
          {
            id: "turn-taking",
            description: "Takes a turn after the partner's turn and yields the floor back",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No response turn, or responds while the partner is still talking." },
              { score: 2, label: "Developing", descriptor: "Takes a turn with a prompt ('your turn!') and pauses afterward." },
              { score: 3, label: "Secure", descriptor: "Takes a turn unprompted at the right moment and waits for the reply." },
            ],
          },
          {
            id: "contingent-response",
            description: "The turn answers the question that was asked",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Turn is unrelated to the bubbles-or-blocks question." },
              { score: 2, label: "Developing", descriptor: "Indicates a preference after the choices are repeated or shown." },
              { score: 3, label: "Secure", descriptor: "Indicates bubbles or blocks clearly on the first ask, in any modality." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bubbles or blocks? Your turn — say the one you like.",
            responseMode: "single_word",
            supports: ["single-word answer completes the turn", "both pictures shown while choosing"],
          },
          NON_VERBAL: {
            prompt: "Bubbles or blocks — which do you like better? Take your turn by tapping your answer.",
            responseMode: "selection",
            supports: ["two-picture answer field", "tutor voices the learner's choice back to keep the conversation going"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the real bubble wand in one hand and a block in the other. Ask 'bubbles... or blocks?' lifting each as you name it. Give whichever the learner reaches for or looks at longest, then take your own turn: play with it together.",
            responseMode: "gesture",
            supports: ["two-object conversation routine", "facilitator turn follows the learner's turn to model back-and-forth"],
          },
        },
      },
    },
  ],
};

export const echoStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "asha.early.artic.initial",
    "asha.early.vocab.core",
    "asha.early.aac.request",
    "asha.early.convo.turn",
    "asha.early.narrate.event",
  ],
  releaseNotes:
    "Version 2.0.0: full instructional sequence for early speech-and-language — initial /s/ articulation, a six-word core vocabulary, requesting through speech or AAC, conversational turn-taking, and first narratives — with authored AAC, pointing, gesture, and facilitator-mediated real-object variants on every low-communication level claimed, rubrics for all constructed-response and summative evidence, and seven checksum-verified inline-SVG visuals.",
});
