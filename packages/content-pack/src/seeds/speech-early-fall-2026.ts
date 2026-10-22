/**
 * Speech and Communication, Early Years (PRE_K) — Fall 2026.
 *
 * Complete authored instructional sequence anchored on ASHA early-childhood
 * skills from `@aivo/skill-graphs/seeds/asha-speech-early`. The arc targets
 * the earliest communication wins: bilabial first sounds (/m/ and /b/ —
 * lips together, hum or pop), a first core-word set (MORE, STOP, GO, HELP),
 * requesting with a word, a point, or an AAC button, one back-and-forth
 * conversational turn, and telling one thing that happened today.
 *
 * Because this is a speech pack, the low-communication ladder is the core
 * design, not an afterthought: every LOW_VERBAL variant accepts a single
 * word or word approximation, every NON_VERBAL variant routes through
 * pointing, tapping, or the on-screen AAC core board, and every
 * PRE_SYMBOLIC variant is a facilitator-mediated real-object routine
 * (bubbles, snack, favorite toy) where a reach, gaze shift, or vocalization
 * IS the communication being taught and honored.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const LIPS_TOGETHER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 120'><circle cx='70' cy='62' r='48' fill='#fcd7a1' stroke='#c8956c' stroke-width='2'/><circle cx='54' cy='50' r='5' fill='#333'/><circle cx='86' cy='50' r='5' fill='#333'/><path d='M66 62 q4 6 8 0' stroke='#c8956c' stroke-width='2' fill='none'/><ellipse cx='70' cy='86' rx='20' ry='7' fill='#d9534f'/><line x1='50' y1='86' x2='90' y2='86' stroke='#8a2f2d' stroke-width='2'/><path d='M18 42 q4 -4 8 0 q4 4 8 0' stroke='#666' stroke-width='2' fill='none'/><text x='12' y='32' font-size='11' fill='#666'>mmm</text><path d='M104 82 l8 -6 M104 86 l10 0 M104 90 l8 6' stroke='#369' stroke-width='2'/><text x='102' y='70' font-size='11' fill='#369'>buh!</text></svg>`;
const BALL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><circle cx='30' cy='30' r='24' fill='#e05252' stroke='#993322' stroke-width='2'/><path d='M8 24 q22 14 44 0' stroke='#993322' stroke-width='2' fill='none'/><path d='M8 36 q22 -14 44 0' stroke='#993322' stroke-width='2' fill='none'/><circle cx='21' cy='19' r='5' fill='#f5a3a3'/></svg>`;
const MOON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 60'><rect width='60' height='60' fill='#1b2a4a'/><path d='M40 8 a22 22 0 1 0 0 44 a17 17 0 1 1 0 -44' fill='#f7e07a'/><circle cx='14' cy='14' r='2' fill='#fff'/><circle cx='20' cy='44' r='1.5' fill='#fff'/><circle cx='10' cy='30' r='1.5' fill='#fff'/></svg>`;
const BUS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 80'><rect x='8' y='16' width='118' height='40' rx='8' fill='#f4b400' stroke='#a67c00' stroke-width='2'/><rect x='18' y='24' width='18' height='14' fill='#bde0fe' stroke='#a67c00'/><rect x='44' y='24' width='18' height='14' fill='#bde0fe' stroke='#a67c00'/><rect x='70' y='24' width='18' height='14' fill='#bde0fe' stroke='#a67c00'/><rect x='98' y='24' width='20' height='28' fill='#bde0fe' stroke='#a67c00'/><circle cx='36' cy='60' r='9' fill='#333'/><circle cx='36' cy='60' r='4' fill='#999'/><circle cx='96' cy='60' r='9' fill='#333'/><circle cx='96' cy='60' r='4' fill='#999'/><line x1='0' y1='72' x2='140' y2='72' stroke='#888' stroke-width='2'/></svg>`;
const AAC_CORE_BOARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 210'><rect x='2' y='2' width='206' height='206' rx='10' fill='#f5f5f5' stroke='#666' stroke-width='2'/><rect x='12' y='12' width='90' height='90' rx='8' fill='#fff' stroke='#e0a800' stroke-width='3'/><rect x='53' y='30' width='8' height='40' fill='#e0a800'/><rect x='37' y='46' width='40' height='8' fill='#e0a800'/><text x='57' y='96' font-size='14' fill='#333' text-anchor='middle'>MORE</text><rect x='108' y='12' width='90' height='90' rx='8' fill='#fff' stroke='#d9534f' stroke-width='3'/><polygon points='176,40 163,27 143,27 130,40 130,60 143,73 163,73 176,60' fill='#d9534f'/><rect x='140' y='45' width='26' height='8' rx='3' fill='#fff'/><text x='153' y='96' font-size='14' fill='#333' text-anchor='middle'>STOP</text><rect x='12' y='108' width='90' height='90' rx='8' fill='#fff' stroke='#2e8b57' stroke-width='3'/><circle cx='57' cy='146' r='24' fill='#2e8b57'/><polygon points='46,140 60,140 60,132 72,146 60,160 60,152 46,152' fill='#fff'/><text x='57' y='192' font-size='14' fill='#333' text-anchor='middle'>GO</text><rect x='108' y='108' width='90' height='90' rx='8' fill='#fff' stroke='#e8833a' stroke-width='3'/><circle cx='153' cy='150' r='11' fill='#e8833a'/><rect x='142' y='128' width='5' height='16' rx='2' fill='#e8833a'/><rect x='150' y='125' width='5' height='19' rx='2' fill='#e8833a'/><rect x='158' y='127' width='5' height='17' rx='2' fill='#e8833a'/><rect x='131' y='142' width='12' height='5' rx='2' fill='#e8833a'/><text x='177' y='132' font-size='16' fill='#d9534f'>!</text><text x='153' y='192' font-size='14' fill='#333' text-anchor='middle'>HELP</text></svg>`;
const SNACK_SCENE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 110'><rect x='10' y='60' width='180' height='10' fill='#a9744f'/><rect x='20' y='70' width='10' height='34' fill='#8a5a3b'/><rect x='170' y='70' width='10' height='34' fill='#8a5a3b'/><ellipse cx='75' cy='46' rx='26' ry='7' fill='#fff' stroke='#888' stroke-width='2'/><path d='M49 46 a26 14 0 0 0 52 0' fill='#e9ecef' stroke='#888' stroke-width='2'/><path d='M128 30 h30 l-4 30 h-22 Z' fill='#bde0fe' stroke='#336699' stroke-width='2'/><line x1='131' y1='52' x2='153' y2='52' stroke='#336699' stroke-dasharray='3 2'/><circle cx='114' cy='57' r='2' fill='#c8a165'/><circle cx='121' cy='55' r='1.5' fill='#c8a165'/></svg>`;
const TURN_FACES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 80'><circle cx='35' cy='40' r='22' fill='#fcd7a1' stroke='#c8956c' stroke-width='2'/><circle cx='28' cy='34' r='3' fill='#333'/><circle cx='42' cy='34' r='3' fill='#333'/><path d='M27 48 q8 7 16 0' stroke='#a66' stroke-width='2' fill='none'/><circle cx='135' cy='40' r='22' fill='#e8c39e' stroke='#b18a63' stroke-width='2'/><circle cx='128' cy='34' r='3' fill='#333'/><circle cx='142' cy='34' r='3' fill='#333'/><path d='M127 48 q8 7 16 0' stroke='#a66' stroke-width='2' fill='none'/><path d='M62 24 q23 -14 46 0' stroke='#2e8b57' stroke-width='3' fill='none'/><polygon points='108,24 96,18 100,29' fill='#2e8b57'/><path d='M108 58 q-23 14 -46 0' stroke='#336699' stroke-width='3' fill='none'/><polygon points='62,58 74,64 70,53' fill='#336699'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "speech-early-fall-2026",
  title: "Speech and Communication · Early Years · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "PRE_K",
  skillGraphRefs: ["asha-speech-early"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 10000,
    forceSubtitles: true,
    reducedMotion: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Every prompt is spoken aloud with a picture beside it; speaking turns follow an adult model, and learners answer by talking, tapping, or dragging. Sound targets stay at the word level (/m/ and /b/ words the child already knows).",
      supports: ["adult voice model before every speaking turn", "picture card beside every spoken word"],
      responseModes: ["verbal", "selection", "pointing", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Prompts arrive one short step at a time with a model-then-you rhythm; choice sets never exceed three, wait time is extended, and every speaking item can be repeated as often as the learner wants.",
      supports: ["model-then-imitate on every speaking item", "one-step prompts with extended wait time", "unlimited prompt replays"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Speaking items accept a single word or a recognizable word approximation (buh for ball, moo for moon); sound-play items accept a hum or lip pop as full credit, and a pointing alternative is always on screen.",
      supports: ["word approximations accepted as full credit", "single-word answer stems", "always-available pointing alternative"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: articulation items become listen-and-find (tap the picture that starts with the sound), and requesting items route through the on-screen MORE / STOP / GO / HELP core board.",
      supports: ["AAC core board mirrored on screen at all times", "tap, point, or drag response on every item"],
      responseModes: ["selection", "pointing", "aac_symbol", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-object routines — bubbles, snack, a favorite toy — built on pause-and-wait: the facilitator sets up something the learner wants, pauses, and treats any reach, gaze shift, lean, or vocalization as the request, rewarding it immediately so asking becomes powerful.",
      supports: ["real-object request routines with a pause-and-wait script", "facilitator observation checklist for reach, gaze, and vocalization"],
      responseModes: ["gesture", "manipulation", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-lips-together",
      kind: "inline_svg",
      src: LIPS_TOGETHER_SVG,
      alt: "A face with lips pressed together: wavy hum lines and the word mmm near the nose, and a small puff of air with the word buh next to the lips.",
    },
    { id: "img-ball", kind: "inline_svg", src: BALL_SVG, alt: "A round red ball with curved seams and a shiny spot." },
    { id: "img-moon", kind: "inline_svg", src: MOON_SVG, alt: "A yellow crescent moon in a dark blue night sky with three small stars." },
    { id: "img-bus", kind: "inline_svg", src: BUS_SVG, alt: "A yellow school bus with windows, a door, and two wheels on a road." },
    {
      id: "img-aac-core-board",
      kind: "inline_svg",
      src: AAC_CORE_BOARD_SVG,
      alt: "A talker board with four buttons: MORE with a plus sign, STOP with a red stop sign, GO with a green circle and white arrow, and HELP with a reaching hand.",
    },
    {
      id: "img-snack-scene",
      kind: "inline_svg",
      src: SNACK_SCENE_SVG,
      alt: "A snack table with an empty bowl and an empty cup, and a few crumbs left on the table.",
    },
    {
      id: "img-turn-faces",
      kind: "inline_svg",
      src: TURN_FACES_SVG,
      alt: "Two smiling faces with a green arrow going one way and a blue arrow coming back, showing my turn, then your turn.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "speech-early-inst-01",
      title: "Lips-together sounds: mmm and buh",
      skillId: "asha.early.artic.initial",
      type: "narration",
      phase: "instruction",
      prompt:
        "Some sounds start with our lips touching! Press your lips together and hum — mmm — that is how MOON starts. Now press your lips together, fill your cheeks, and pop them open — buh! — that is how BALL starts. Watch my lips: they touch for both sounds. Touch your own lips and feel them close.",
      difficulty: "intro",
      assetRefs: ["img-lips-together"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Watch my lips. Lips touch. Hum: mmm. Pop: buh. Touch your lips. Hum or pop with me — any lip sound counts!",
            responseMode: "single_word",
            supports: ["hums and lip pops accepted as the response", "slow-motion lip close-up on screen"],
          },
          NON_VERBAL: {
            prompt: "Watch the face on screen. When the lips press together, tap the lips. Feel your own lips with one finger while you watch.",
            responseMode: "pointing",
            supports: ["lips highlight each time they close", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hum mmm with your lips near the learner's hand so they feel the buzz, then pop buh so they feel the puff of air. Pause between turns and watch for stilling, smiling, reaching, or any vocalization — imitate every sound the learner makes.",
            responseMode: "gesture",
            supports: ["feel-the-hum and feel-the-puff routine", "facilitator imitates every learner vocalization"],
          },
        },
      },
    },
    {
      id: "speech-early-inst-02",
      title: "Three ways to ask",
      skillId: "asha.early.aac.request",
      type: "narration",
      phase: "instruction",
      prompt:
        "When you want something, you can ask three ways: SAY the word, POINT to its picture, or PRESS its button on your talker. Watch me want a ball: I can say ball, point to the ball picture, or press the button. All three ways work — grown-ups understand every one of them. Asking works much better than grabbing or crying, because then everyone knows exactly what you want!",
      difficulty: "intro",
      assetRefs: ["img-aac-core-board"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "You can ask with ONE word or ONE button. Watch: I want the ball. I say BALL. Or I press my button. Point to the button you would press.",
            responseMode: "pointing",
            supports: ["one asking way shown at a time", "single-word asking stems modeled"],
          },
          NON_VERBAL: {
            prompt: "Watch each talker button light up while its word plays: MORE, STOP, GO, HELP. Press the button that lights up.",
            responseMode: "aac_symbol",
            supports: ["press-along button highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold a favorite toy just out of reach. Pause and wait. The moment the learner reaches, looks at you, leans, or vocalizes, name it — you want the ball! — and hand it over right away, so asking with the body gets an instant answer.",
            responseMode: "gesture",
            supports: ["favorite-toy pause-and-wait routine", "instant reward for any reach, look, or vocalization"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "speech-early-guided-01",
      title: "Say it with me: moon",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Here is the moon! Start with your hum: mmm. Now let the hum open into the word with me: mmm—OON. MOON. Your turn — say MOON.",
      expectedAnswer: "moon|moo|mmm moon|the moon",
      difficulty: "core",
      assetRefs: ["img-moon"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hum: mmm. Now say: moon. Moo counts too!",
            responseMode: "single_word",
            supports: ["word approximations accepted as full credit", "hum-first model replays on request"],
          },
        },
      },
    },
    {
      id: "speech-early-guided-02",
      title: "Find the mmm picture",
      skillId: "asha.early.artic.initial",
      type: "tap",
      phase: "guided_practice",
      prompt: "Listen with your best ears: mmm. One of these pictures starts with mmm. Let's hum first — mmm — now tap the picture that starts that way.",
      difficulty: "core",
      assetRefs: ["img-moon", "img-ball", "img-bus"],
      choices: [
        { id: "moon", label: "Moon", correct: true },
        { id: "ball", label: "Ball", correct: false },
        { id: "bus", label: "Bus", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen: mmm. Tap the mmm picture.",
            responseMode: "pointing",
            supports: ["each picture speaks its name when touched", "sound replay button"],
          },
          NON_VERBAL: {
            prompt: "Listen to the sound: mmm. Tap the picture whose name begins with it.",
            responseMode: "pointing",
            supports: ["large picture targets", "sound replays on every card touch"],
          },
        },
      },
    },
    {
      id: "speech-early-guided-03",
      title: "Help Mia ask for bubbles",
      skillId: "asha.early.aac.request",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Mia's bubbles all popped and the jar is closed. She wants MORE bubbles! Let's help her ask so her teacher knows exactly what she wants. Which way works best?",
      difficulty: "core",
      assetRefs: ["img-aac-core-board"],
      choices: [
        { id: "ask", label: "Press MORE on her talker and point to the bubble jar", correct: true },
        { id: "cry", label: "Cry until the teacher guesses", correct: false },
        { id: "grab", label: "Grab the bubble jar off the shelf", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Mia wants more bubbles. Tap how she asks.",
            responseMode: "selection",
            supports: ["choices spoken aloud one at a time", "asking choice shown with a picture"],
          },
          NON_VERBAL: {
            prompt: "Mia wants more bubbles. Tap the picture that shows her best asking move.",
            responseMode: "selection",
            supports: ["each choice illustrated, not just written", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: blow real bubbles, then stop and hold the wand still. Wait. When the learner reaches toward the wand, looks at you, or vocalizes, say more bubbles! and blow again immediately — their reach is the ask.",
            responseMode: "gesture",
            supports: ["real bubble pause-and-wait routine", "reach or gaze honored instantly as the request"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "speech-early-form-01",
      title: "Check: which button asks again?",
      skillId: "asha.early.vocab.core",
      type: "tap",
      phase: "formative_check",
      prompt: "The bubbles stopped and you want them again — all by yourself now. Tap the talker button that asks for them.",
      difficulty: "core",
      assetRefs: ["img-aac-core-board"],
      choices: [
        { id: "more", label: "MORE", correct: true },
        { id: "stop", label: "STOP", correct: false },
        { id: "go", label: "GO", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bubbles again? Tap your asking button.",
            responseMode: "pointing",
            supports: ["buttons speak their word when touched", "one-step prompt audio"],
          },
          NON_VERBAL: {
            prompt: "The bubbles stopped. Press the button that gets them back.",
            responseMode: "aac_symbol",
            supports: ["core board buttons as large targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "speech-early-form-02",
      title: "Check: say bus",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "formative_check",
      prompt: "Pop your lips like a bubble: buh! Now name this picture — it drives you to school. Say BUS.",
      expectedAnswer: "bus|buh|bus bus|the bus|big bus",
      difficulty: "core",
      assetRefs: ["img-bus"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pop: buh. Say: bus.",
            responseMode: "single_word",
            supports: ["buh accepted as an approximation", "model replays before each try"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "speech-early-reteach-01",
      title: "Reteach: feel the hum, feel the pop",
      skillId: "asha.early.artic.initial",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try our lip sounds a brand-new way — with feeling hands! Put one finger on the side of your nose and hum mmm. Do you feel the tickle-buzz? That buzz means mmm is working. Now hold your palm in front of your mouth and say buh. Do you feel the tiny puff of wind on your hand? Buzz on the nose is mmm; puff on the hand is buh. Your hands can check your sounds every time!",
      difficulty: "intro",
      assetRefs: ["img-lips-together"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Finger on your nose. Hum: mmm. Feel the buzz? Hand by your mouth. Pop: buh. Feel the puff?",
            responseMode: "single_word",
            supports: ["one feeling-check at a time", "hums and pops accepted as the response"],
          },
          NON_VERBAL: {
            prompt: "Touch your nose when the screen hums mmm. Hold up your palm when the screen pops buh.",
            responseMode: "gesture",
            supports: ["screen models each sound with a matching hand cue", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: gently guide the learner's fingertips to the side of your nose while you hum mmm, then to the front of your mouth while you pop buh. Watch for stilling, smiling, or the learner pulling your hand back for more — repeat every time they ask with their body.",
            responseMode: "gesture",
            supports: ["hand-to-face feel-the-sound routine", "repeat honored on any reach or lean-in"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "speech-early-ind-01",
      title: "Find both buh pictures",
      skillId: "asha.early.artic.initial",
      type: "tap",
      phase: "independent_practice",
      prompt: "All by yourself now! Two of these pictures start with buh. Tap BOTH of them.",
      difficulty: "core",
      assetRefs: ["img-ball", "img-bus", "img-moon"],
      choices: [
        { id: "ball", label: "Ball", correct: true },
        { id: "bus", label: "Bus", correct: true },
        { id: "moon", label: "Moon", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the two pictures whose names start with the lip-pop sound: buh.",
            responseMode: "pointing",
            supports: ["pictures speak their names on touch", "chosen pictures stay highlighted"],
          },
        },
      },
    },
    {
      id: "speech-early-ind-02",
      title: "Your power word: stop",
      skillId: "asha.early.vocab.core",
      type: "voice",
      phase: "independent_practice",
      prompt: "The music is too loud for your ears! You have a power word that makes loud things end. Use it — say STOP.",
      expectedAnswer: "stop|stop it|stop stop|stop please",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Too loud! Say: stop.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "music quiets the moment any attempt is made"],
          },
        },
      },
    },
    {
      id: "speech-early-ind-03",
      title: "Put each button where it helps",
      skillId: "asha.early.vocab.core",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Your talker buttons want jobs! Drag MORE to the empty snack bowl, drag GO to the car waiting at the start line, and drag STOP to the too-loud drum.",
      difficulty: "core",
      assetRefs: ["img-aac-core-board", "img-snack-scene"],
      choices: [
        { id: "more", label: "MORE", value: "zone-empty-bowl" },
        { id: "go", label: "GO", value: "zone-waiting-car" },
        { id: "stop", label: "STOP", value: "zone-loud-drum" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each button onto the picture where it helps: MORE, GO, STOP.",
            responseMode: "manipulation",
            supports: ["snap-to-zone assistance", "zones speak their scene when touched"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out an empty snack bowl and a toy car with three real symbol cards. Offer one card at a time and invite the learner to set it on or push it toward the matching object, guiding hand-under-hand if needed. Any placement near the right object counts.",
            responseMode: "manipulation",
            supports: ["real symbol cards with real objects", "hand-under-hand guidance that fades"],
          },
        },
      },
    },
    {
      id: "speech-early-ind-04",
      title: "Whose turn in the ball game?",
      skillId: "asha.early.convo.turn",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "You rolled the ball to Ben — that was YOUR turn. Now the game needs Ben's part. What happens next?",
      difficulty: "core",
      assetRefs: ["img-turn-faces"],
      choices: [
        { id: "back", label: "Ben rolls the ball back — his turn!", correct: true },
        { id: "keep", label: "You run after the ball and keep it", correct: false },
        { id: "over", label: "The game is all done forever", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "speech-early-ind-05",
      title: "Ready, set...",
      skillId: "asha.early.convo.turn",
      type: "voice",
      phase: "independent_practice",
      prompt: "The puppet starts the race game and leaves you the best part: Ready... set... — finish the turn with your word!",
      expectedAnswer: "go|go go|ready set go",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ready... set... say: GO!",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "puppet leans in and waits as a visual cue"],
          },
        },
      },
    },
    // ─────────────────── formative check + reteach round 2 ──────────────
    {
      id: "speech-early-form-03",
      title: "Check: the stuck jar",
      skillId: "asha.early.aac.request",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "The lid on the bubble jar is stuck tight and your hands cannot open it. Which button tells your grown-up what you need?",
      difficulty: "core",
      assetRefs: ["img-aac-core-board"],
      choices: [
        { id: "help", label: "HELP", correct: true },
        { id: "more", label: "MORE", correct: false },
        { id: "go", label: "GO", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Jar stuck! Tap the button that brings a grown-up.",
            responseMode: "pointing",
            supports: ["buttons speak their word when touched", "one-step prompt audio"],
          },
          NON_VERBAL: {
            prompt: "The jar will not open. Press the button that gets a grown-up to open it.",
            responseMode: "aac_symbol",
            supports: ["core board buttons as large targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "speech-early-reteach-02",
      title: "Reteach: ask once, then wait",
      skillId: "asha.early.aac.request",
      type: "narration",
      phase: "reteach",
      prompt:
        "Sometimes we ask and nothing happens right away — that's when we use ASK, THEN WAIT. First, ask one time: say it, point to it, or press it. Then hold your hands still and count in your head — one banana, two banana. Look at your grown-up's face: their eyes tell you they heard. If they are helping someone else, your ask is still working — it is just in line! Grabbing jumps out of line; waiting keeps your ask first.",
      difficulty: "intro",
      assetRefs: ["img-snack-scene"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ask one time — one word or one button. Then hands still. Look at the grown-up's face. Wait... they heard you!",
            responseMode: "pointing",
            supports: ["ask-then-wait shown as two picture steps", "counting visual during the wait"],
          },
          NON_VERBAL: {
            prompt: "Press your button one time. Then hands in your lap and eyes on the grown-up. The screen counts the wait with you.",
            responseMode: "aac_symbol",
            supports: ["on-screen waiting timer with pictures", "single button press honored — no re-pressing needed"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: run the snack routine with a two-second wait. When the learner reaches for the cracker, say you asked! then pause briefly with a warm face before giving it, slowly stretching the wait across turns. The learner learns the ask still works even when the answer takes a moment.",
            responseMode: "gesture",
            supports: ["stretch-the-wait snack routine", "warm eye contact held through every wait"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "speech-early-trans-01",
      title: "Tell your grown-up about today",
      skillId: "asha.early.narrate.event",
      type: "voice",
      phase: "transfer",
      prompt:
        "Talk time at home! Think about your day — snack, the playground, a song, a friend. Tell your grown-up ONE thing you did today. You can start with: I...",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "event-content",
            description: "Communicates a real event, person, or thing from the learner's day",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Vocalizes or gestures without a recognizable link to a specific event, even with prompting." },
              { score: 2, label: "Developing", descriptor: "Names or shows one element of the day (a word, picture, or object) after an adult prompt or choice offer." },
              { score: 3, label: "Secure", descriptor: "Spontaneously communicates one specific event or referent from the day that the listener can verify." },
            ],
          },
          {
            id: "listener-understanding",
            description: "How much a familiar listener understands without guessing",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Listener cannot identify the message; repeated guessing is needed." },
              { score: 2, label: "Developing", descriptor: "Listener understands after one clarifying question or a second attempt." },
              { score: 3, label: "Secure", descriptor: "Listener understands the message on the first attempt." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say ONE word about your day. Park? Juice? Nap? Any word about today is perfect.",
            responseMode: "single_word",
            supports: ["single-word recount accepted", "grown-up offers two spoken choices if the learner pauses"],
          },
          NON_VERBAL: {
            prompt: "Show your grown-up one thing about your day: point to a photo, bring them an object from the activity, or act it out with your body.",
            responseMode: "gesture",
            supports: ["photo review on the caregiver's phone as a prompt", "object and gesture recounts honored as full stories"],
          },
        },
      },
    },
    {
      id: "speech-early-trans-02",
      title: "Pancake talk at dinner",
      skillId: "asha.early.convo.turn",
      type: "multiple_choice",
      phase: "transfer",
      prompt: "At dinner, Grandpa says: I made pancakes today! Now it is your turn to talk. Which turn keeps the pancake talk going?",
      difficulty: "stretch",
      assetRefs: ["img-turn-faces"],
      choices: [
        { id: "reply", label: "Look at Grandpa and say: Yum! Pancakes!", correct: true },
        { id: "silent", label: "Look at your plate and say nothing", correct: false },
        { id: "topic", label: "Sing a song about trucks", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Grandpa made pancakes. Your turn! Tap the talk that stays with Grandpa.",
            responseMode: "selection",
            supports: ["choices spoken aloud one at a time", "one-word reply modeled: yum!"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "speech-early-summ-01",
      title: "Picture parade: your best lip sounds",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "summative",
      evidenceClaim: { demand: "reconstruction", note: "The picture names are modelled in the prompt: evidences initial-sound articulation on imitation, not spontaneous naming." },
      prompt: "Picture parade! Three pictures will march by. Name each one with your best lips-together sound: BALL... MOON... BUS. Say all three names.",
      expectedAnswer: "ball moon bus|ball, moon, bus|a ball a moon a bus",
      difficulty: "core",
      assetRefs: ["img-ball", "img-moon", "img-bus"],
      rubric: {
        criteria: [
          {
            id: "bilabial-placement",
            description: "Lips visibly close at the start of each /b/ and /m/ word",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Lips do not close on any target; initial sounds are omitted or replaced with open-mouth sounds." },
              { score: 2, label: "Developing", descriptor: "Lips close on at least two of three targets, or on all three with an adult model immediately before each word." },
              { score: 3, label: "Secure", descriptor: "Lips close independently on all three targets without a fresh model." },
            ],
          },
          {
            id: "word-recognizability",
            description: "Each attempted word is recognizable to a listener as the target",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No attempt is recognizable as its target word." },
              { score: 2, label: "Developing", descriptor: "At least two of three attempts are recognizable, including accepted approximations like buh for ball." },
              { score: 3, label: "Secure", descriptor: "All three attempts are recognizable as ball, moon, and bus." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One picture at a time. Say: ball. Now say: moon. Now say: bus. One word each — approximations count!",
            responseMode: "single_word",
            supports: ["one card shown at a time", "model-then-imitate on each card"],
          },
        },
      },
    },
    {
      id: "speech-early-summ-02",
      title: "Snack-time asking test-drive",
      skillId: "asha.early.aac.request",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Snack-time test-drive! Your cup is empty and you are still thirsty. The pitcher is with your grown-up. Show the best asking move.",
      difficulty: "core",
      assetRefs: ["img-snack-scene", "img-aac-core-board"],
      choices: [
        { id: "ask", label: "Press MORE, then point at your cup", correct: true },
        { id: "push", label: "Push the cup off the table so someone looks", correct: false },
        { id: "wait", label: "Sit very quietly and hope somebody notices", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "initiation",
            description: "Starts the request without an adult prompt",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Does not direct any behavior toward a communication partner; acts on the object or waits passively." },
              { score: 2, label: "Developing", descriptor: "Initiates the ask after one adult cue, such as an expectant look or the board being tapped." },
              { score: 3, label: "Secure", descriptor: "Initiates the ask fully independently as soon as the need appears." },
            ],
          },
          {
            id: "message-precision",
            description: "The chosen word, symbol, or gesture tells the listener the exact need",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Behavior signals distress but not the need; the listener must guess." },
              { score: 2, label: "Developing", descriptor: "Selects a related symbol or gesture; the listener narrows the need with one question." },
              { score: 3, label: "Secure", descriptor: "Combines symbol and point (or word and point) so the listener knows the need with no guessing." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Empty cup, still thirsty. Tap the picture that shows the strongest way to ask.",
            responseMode: "selection",
            supports: ["each choice illustrated, not just written", "core board available on screen during the item"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set an empty cup in front of the learner and hold the pitcher visibly. Wait. Record how the learner requests — pushing the cup toward you, reaching for the pitcher, shifting gaze between you and the cup, or vocalizing — and pour immediately when any request appears.",
            responseMode: "gesture",
            supports: ["real cup-and-pitcher routine", "observation notes on the request behavior used"],
          },
        },
      },
    },
    {
      id: "speech-early-summ-03",
      title: "Button jobs: show what you know",
      skillId: "asha.early.vocab.core",
      type: "match",
      phase: "summative",
      prompt:
        "Last one — show off your core words! Match each talker button to the moment it helps: MORE to the empty snack bowl, STOP to the too-loud drum, GO to the car at the start line.",
      difficulty: "stretch",
      assetRefs: ["img-aac-core-board", "img-snack-scene"],
      choices: [
        { id: "more", label: "MORE", value: "the empty snack bowl" },
        { id: "stop", label: "STOP", value: "the too-loud drum" },
        { id: "go", label: "GO", value: "the car at the start line" },
      ],
      rubric: {
        criteria: [
          {
            id: "symbol-meaning",
            description: "Links each core symbol to the situation it controls",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Matches none or one symbol to its situation, even with a model." },
              { score: 2, label: "Developing", descriptor: "Matches two of three symbols correctly, or all three after one repeated model." },
              { score: 3, label: "Secure", descriptor: "Matches all three symbols to their situations on the first independent try." },
            ],
          },
          {
            id: "independence",
            description: "Amount of adult prompting needed to complete the matches",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Needs hand-over-hand guidance for each match." },
              { score: 2, label: "Developing", descriptor: "Completes matches with gesture or verbal prompts but no physical guidance." },
              { score: 3, label: "Secure", descriptor: "Completes all matches with no prompts after the directions." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each button onto its matching picture: MORE, STOP, GO.",
            responseMode: "manipulation",
            supports: ["snap-to-target assistance", "pictures speak their scene when touched"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out the real snack bowl, a small drum, and the toy car with the three symbol cards. Hand the learner one card at a time and watch where they place, push, or look; celebrate and act out each match — bang the drum, then STOP it with the card.",
            responseMode: "manipulation",
            supports: ["real-object matching kit", "each match acted out as an immediate reward"],
          },
        },
      },
    },
  ],
};

export const speechEarlyFall2026: ContentPack = sealAuthoredPack(draft, {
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
    "Version 2.0.0: replaces the 7-activity starter with a complete 20-activity instructional sequence for early communication — bilabial first sounds (/m/, /b/), the MORE/STOP/GO/HELP core-word set, AAC and gesture requesting, conversational turn-taking, and first event recounts — with authored LOW_VERBAL, NON_VERBAL, and PRE_SYMBOLIC variants (word approximations, core-board responses, facilitator-mediated real-object routines), rubrics for all constructed-response evidence, and seven checksum-verified inline-SVG picture supports.",
});
