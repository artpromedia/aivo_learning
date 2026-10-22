/**
 * Speech and Communication, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on ASHA early-childhood
 * skills from `@aivo/skill-graphs/seeds/asha-speech-early`. Where the PRE_K
 * pack teaches lips-together sounds and single-word requests, this pack
 * moves the same skill graph up a step for kindergartners: the fricatives
 * /s/ (smile-teeth snake sound) and /f/ (bunny-teeth wind sound), asking in
 * a WHOLE sentence with an I + WANT + ___ strip, keeping a conversation
 * going by answering AND asking back, and telling a first/next/last story.
 *
 * The low-communication ladder stays central: LOW_VERBAL variants accept
 * single words and close approximations, NON_VERBAL variants run on
 * tapping, dragging, and sentence-strip symbols, and PRE_SYMBOLIC variants
 * are facilitator-mediated real-object routines (feel the airstream, act
 * out the story steps with real paper and paint).
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const S_MOUTH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 100'><path d='M15 50 q45 -32 90 0 q-45 32 -90 0 Z' fill='#d9534f' stroke='#8a2f2d' stroke-width='2'/><rect x='33' y='41' width='54' height='8' fill='#fff' stroke='#999'/><rect x='33' y='51' width='54' height='8' fill='#fff' stroke='#999'/><line x1='46' y1='41' x2='46' y2='59' stroke='#bbb'/><line x1='60' y1='41' x2='60' y2='59' stroke='#bbb'/><line x1='74' y1='41' x2='74' y2='59' stroke='#bbb'/><path d='M108 50 h14' stroke='#336699' stroke-width='3'/><polygon points='126,50 118,45 118,55' fill='#336699'/><text x='102' y='36' font-size='12' fill='#336699'>sss</text></svg>`;
const F_MOUTH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 100'><path d='M15 46 q45 -28 90 0 q-45 40 -90 0 Z' fill='#d9534f' stroke='#8a2f2d' stroke-width='2'/><rect x='36' y='39' width='48' height='13' fill='#fff' stroke='#999'/><line x1='48' y1='39' x2='48' y2='52' stroke='#bbb'/><line x1='60' y1='39' x2='60' y2='52' stroke='#bbb'/><line x1='72' y1='39' x2='72' y2='52' stroke='#bbb'/><path d='M36 52 q24 16 48 0' fill='#e8836f' stroke='#8a2f2d' stroke-width='2'/><path d='M104 58 l16 10' stroke='#336699' stroke-width='3'/><polygon points='123,71 112,69 117,61' fill='#336699'/><text x='102' y='48' font-size='12' fill='#336699'>fff</text></svg>`;
const SUN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><circle cx='40' cy='40' r='17' fill='#f7d154' stroke='#d4a017' stroke-width='2'/><g stroke='#d4a017' stroke-width='3'><line x1='40' y1='6' x2='40' y2='16'/><line x1='40' y1='64' x2='40' y2='74'/><line x1='6' y1='40' x2='16' y2='40'/><line x1='64' y1='40' x2='74' y2='40'/><line x1='16' y1='16' x2='23' y2='23'/><line x1='57' y1='57' x2='64' y2='64'/><line x1='16' y1='64' x2='23' y2='57'/><line x1='57' y1='23' x2='64' y2='16'/></g></svg>`;
const SOCK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 80'><path d='M24 8 H46 V44 Q46 52 40 56 L26 66 Q16 73 10 64 Q5 55 13 49 L24 41 Z' fill='#7fb3d5' stroke='#34608a' stroke-width='2'/><rect x='24' y='8' width='22' height='9' fill='#fff' stroke='#34608a' stroke-width='2'/><line x1='24' y1='26' x2='46' y2='26' stroke='#34608a' stroke-width='2'/><line x1='24' y1='33' x2='46' y2='33' stroke='#34608a' stroke-width='2'/></svg>`;
const FISH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 60'><ellipse cx='45' cy='32' rx='28' ry='16' fill='#5aa9e6' stroke='#2d6da3' stroke-width='2'/><polygon points='70,32 92,18 92,46' fill='#5aa9e6' stroke='#2d6da3' stroke-width='2'/><circle cx='32' cy='28' r='3' fill='#112233'/><path d='M40 32 q6 6 12 0' stroke='#2d6da3' fill='none' stroke-width='2'/><circle cx='16' cy='14' r='2.5' fill='none' stroke='#99cccc' stroke-width='1.5'/><circle cx='10' cy='7' r='1.8' fill='none' stroke='#99cccc' stroke-width='1.5'/></svg>`;
const FAN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 100'><circle cx='40' cy='36' r='26' fill='none' stroke='#666' stroke-width='3'/><circle cx='40' cy='36' r='5' fill='#666'/><path d='M40 36 q-18 -14 -6 -24 q10 6 6 24' fill='#9cc3e5' stroke='#5588aa'/><path d='M40 36 q22 -2 24 12 q-12 6 -24 -12' fill='#9cc3e5' stroke='#5588aa'/><path d='M40 36 q-6 22 -20 16 q0 -14 20 -16' fill='#9cc3e5' stroke='#5588aa'/><rect x='36' y='62' width='8' height='22' fill='#888'/><rect x='24' y='84' width='32' height='6' rx='3' fill='#888'/></svg>`;
const SENTENCE_STRIP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 80'><rect x='2' y='8' width='236' height='64' rx='8' fill='#f5f5f5' stroke='#666' stroke-width='2'/><rect x='10' y='16' width='66' height='48' rx='6' fill='#fff' stroke='#336699' stroke-width='2'/><circle cx='43' cy='30' r='7' fill='#fcd7a1' stroke='#c8956c'/><path d='M35 48 q8 -10 16 0' fill='#7fb3d5' stroke='#34608a'/><text x='43' y='60' font-size='11' fill='#333' text-anchor='middle'>I</text><rect x='87' y='16' width='66' height='48' rx='6' fill='#fff' stroke='#2e8b57' stroke-width='2'/><path d='M100 30 q10 8 16 12' stroke='#2e8b57' stroke-width='3' fill='none'/><polygon points='118,44 108,42 113,35' fill='#2e8b57'/><path d='M140 30 q-10 8 -16 12' stroke='#2e8b57' stroke-width='3' fill='none'/><polygon points='122,44 132,42 127,35' fill='#2e8b57'/><text x='120' y='60' font-size='11' fill='#333' text-anchor='middle'>want</text><rect x='164' y='16' width='66' height='48' rx='6' fill='#fff' stroke='#999' stroke-width='2' stroke-dasharray='5 4'/><text x='197' y='45' font-size='20' fill='#999' text-anchor='middle'>?</text></svg>`;
const STORY_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 270 100'><rect x='4' y='10' width='78' height='80' rx='6' fill='#fff' stroke='#666' stroke-width='2'/><text x='12' y='28' font-size='14' fill='#336699'>1</text><rect x='24' y='30' width='40' height='50' fill='#fefefe' stroke='#999' stroke-width='2'/><rect x='96' y='10' width='78' height='80' rx='6' fill='#fff' stroke='#666' stroke-width='2'/><text x='104' y='28' font-size='14' fill='#336699'>2</text><rect x='114' y='30' width='40' height='50' fill='#fefefe' stroke='#999' stroke-width='2'/><path d='M134 70 q-3 -10 0 -18' stroke='#2e8b57' stroke-width='2' fill='none'/><circle cx='134' cy='48' r='6' fill='#e05252'/><line x1='140' y1='34' x2='150' y2='22' stroke='#8a5a3b' stroke-width='3'/><polygon points='138,38 143,31 147,35' fill='#444'/><rect x='188' y='10' width='78' height='80' rx='6' fill='#fff' stroke='#666' stroke-width='2'/><text x='196' y='28' font-size='14' fill='#336699'>3</text><line x1='192' y1='26' x2='262' y2='26' stroke='#8a5a3b' stroke-width='2'/><rect x='207' y='28' width='4' height='8' fill='#c8956c'/><rect x='243' y='28' width='4' height='8' fill='#c8956c'/><rect x='207' y='32' width='40' height='48' fill='#fefefe' stroke='#999' stroke-width='2'/><path d='M227 72 q-3 -9 0 -16' stroke='#2e8b57' stroke-width='2' fill='none'/><circle cx='227' cy='50' r='6' fill='#e05252'/><polygon points='86,50 94,45 94,55' fill='#888'/><polygon points='178,50 186,45 186,55' fill='#888'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "speech-k-fall-2026",
  title: "Speech and Communication · Kindergarten · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "K",
  skillGraphRefs: ["asha-speech-early"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Prompts are spoken and pictured; speaking turns follow a see-it, hear-it, say-it rhythm with the mouth picture on screen. Learners answer with sentences, taps, drags, or drawings, and sound targets sit at the word and short-sentence level.",
      supports: ["mouth-position picture beside every sound target", "adult model before each new speaking turn"],
      responseModes: ["verbal", "selection", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Every task is chunked to one step with a fresh model right before the learner's turn; choice sets stay at three, wait time is extended, and sentence frames (I want ___) are spoken and displayed before any sentence is requested.",
      supports: ["sentence frames displayed and spoken first", "one-step directions with extended wait time", "unlimited model replays"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Whole-sentence targets shrink to one strong word or a two-symbol strip press (WANT + CRACKERS); sound targets accept close approximations, and every check item can be answered by pointing instead of speaking.",
      supports: ["one-word and approximation answers earn full credit", "two-symbol sentence-strip alternative for every sentence task"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item runs without speech: sound items become listen-and-find taps, sentence items are built by dragging symbols onto the I + WANT + ___ strip, and story items are sequenced by moving picture cards.",
      supports: ["drag-to-build sentence strip on screen", "listen-and-find versions of all sound items"],
      responseModes: ["selection", "pointing", "aac_symbol", "manipulation", "drawing"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items become facilitator-mediated real-object routines: feeling the /s/ and /f/ airstream on the hand, requesting real snack items through reach and gaze in a pause-and-wait script, and acting out story steps with real paper and paint. Evidence is read from reach, gaze, body orientation, and vocalization.",
      supports: ["feel-the-airstream and real-snack request routines", "facilitator observation checklist for reach, gaze, and vocalization"],
      responseModes: ["gesture", "manipulation", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-s-mouth",
      kind: "inline_svg",
      src: S_MOUTH_SVG,
      alt: "A smiling open mouth with the top and bottom teeth held lightly together and an arrow showing air streaming straight forward for the s sound.",
    },
    {
      id: "img-f-mouth",
      kind: "inline_svg",
      src: F_MOUTH_SVG,
      alt: "A mouth with the top front teeth resting gently on the bottom lip and an arrow showing air blowing down and out for the f sound.",
    },
    { id: "img-sun", kind: "inline_svg", src: SUN_SVG, alt: "A bright yellow sun with eight rays." },
    { id: "img-sock", kind: "inline_svg", src: SOCK_SVG, alt: "A blue sock with a white cuff and two stripes." },
    { id: "img-fish", kind: "inline_svg", src: FISH_SVG, alt: "A blue fish with a round eye, a smile, and bubbles rising in front of it." },
    { id: "img-fan", kind: "inline_svg", src: FAN_SVG, alt: "An electric fan with three blades inside a round cage, on a stand." },
    {
      id: "img-sentence-strip",
      kind: "inline_svg",
      src: SENTENCE_STRIP_SVG,
      alt: "A talker sentence strip with three cells: I with a small person, want with two arrows pulling inward, and an empty dashed slot with a question mark for the thing you want.",
    },
    {
      id: "img-story-steps",
      kind: "inline_svg",
      src: STORY_STEPS_SVG,
      alt: "A three-step picture story with arrows: 1 a clean sheet of paper, 2 painting a red flower with a brush, 3 the finished flower painting hanging on a line with two clothespins.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "speech-k-inst-01",
      title: "The smile-teeth snake sound: sss",
      skillId: "asha.early.artic.initial",
      type: "narration",
      phase: "instruction",
      prompt:
        "Today we wake up the snake sound! Make a big smile so your teeth almost touch — top teeth and bottom teeth together, like a gate. Now blow a skinny stream of air right through the middle of the gate: sss. Do you hear the snake? SSS is how SUN starts: sss—UN, SUN. If it sounds like TH, check that your tongue is hiding BEHIND the gate, not peeking out!",
      difficulty: "intro",
      assetRefs: ["img-s-mouth", "img-sun"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Smile. Teeth together. Blow skinny air: sss. Any hissy sound counts — try it once with me.",
            responseMode: "single_word",
            supports: ["a hiss alone earns full credit", "slow-motion mouth picture stays on screen"],
          },
          NON_VERBAL: {
            prompt: "Watch the mouth picture. When the teeth close into a gate, tap the teeth. When the air arrow streams out, trace the arrow with your finger.",
            responseMode: "pointing",
            supports: ["teeth and air arrow highlight in turn", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: make a long sss near the learner's hand so they feel the thin, steady airstream, then pause. Watch for stilling, smiling, reaching, or any vocal play — imitate every sound the learner offers and repeat the airstream on any reach.",
            responseMode: "gesture",
            supports: ["feel-the-airstream routine on the hand", "facilitator imitates every learner vocalization"],
          },
        },
      },
    },
    {
      id: "speech-k-inst-02",
      title: "Asking with a whole sentence",
      skillId: "asha.early.aac.request",
      type: "narration",
      phase: "instruction",
      prompt:
        "In kindergarten, our asks grow into whole sentences! Watch my sentence strip: I ... WANT ... and then the thing. I want juice. I want a turn. I want the red crayon, please. A whole sentence tells your listener WHO wants it and WHAT they want — no guessing. You can say the sentence with your voice or build it on your strip: press I, press WANT, then press your thing.",
      difficulty: "intro",
      assetRefs: ["img-sentence-strip"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Big asks can be small: WANT + the thing. Want juice. Want turn. Point to the strip cells with me: want ... juice.",
            responseMode: "pointing",
            supports: ["two-symbol asks modeled as full sentences", "strip cells speak when touched"],
          },
          NON_VERBAL: {
            prompt: "Watch the sentence build on the strip: I ... WANT ... juice. Now you press the cells in order while they light up.",
            responseMode: "aac_symbol",
            supports: ["press-along cell highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at snack, hold up two real items — cracker and banana. Wait. When the learner reaches toward or looks longer at one, say the whole sentence for them — you want the cracker! — and give it instantly, pairing their body's ask with the sentence they will grow into.",
            responseMode: "gesture",
            supports: ["two-item choice-making routine", "facilitator voices the sentence the learner's body asked"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "speech-k-guided-01",
      title: "Say it with me: sun",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "guided_practice",
      prompt: "Here comes the sun! Start your snake: sss. Now let the snake slide into the word with me: sss—UN. SUN. Your turn — say SUN.",
      expectedAnswer: "sun|sss sun|the sun|ssun",
      difficulty: "core",
      assetRefs: ["img-sun"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hiss: sss. Now say: sun. A hiss plus any try counts!",
            responseMode: "single_word",
            supports: ["approximations accepted as full credit", "hiss-first model replays on request"],
          },
        },
      },
    },
    {
      id: "speech-k-guided-02",
      title: "Find the sss picture",
      skillId: "asha.early.artic.initial",
      type: "tap",
      phase: "guided_practice",
      prompt: "Listen: sss. One of these pictures starts with the snake sound. Make the sound with me first — sss — then tap the picture that starts with it.",
      difficulty: "core",
      assetRefs: ["img-sock", "img-fish", "img-fan"],
      choices: [
        { id: "sock", label: "Sock", correct: true },
        { id: "fish", label: "Fish", correct: false },
        { id: "fan", label: "Fan", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen: sss. Tap the sss picture.",
            responseMode: "pointing",
            supports: ["pictures speak their names when touched", "sound replay button"],
          },
          NON_VERBAL: {
            prompt: "Listen to the sound: sss. Tap the picture whose name begins with it.",
            responseMode: "pointing",
            supports: ["large picture targets", "sound replays on every card touch"],
          },
        },
      },
    },
    {
      id: "speech-k-guided-03",
      title: "The blue crayon ask",
      skillId: "asha.early.aac.request",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "You are coloring an ocean and you need the blue crayon — but it is sitting right next to Sam. Let's pick the whole-sentence ask that gets the crayon AND keeps Sam as your friend.",
      difficulty: "core",
      assetRefs: ["img-sentence-strip"],
      choices: [
        { id: "sentence", label: "Say: I want the blue crayon, please.", correct: true },
        { id: "take", label: "Reach over and pull it out of Sam's hand", correct: false },
        { id: "silent", label: "Say nothing and color the ocean purple, feeling grumpy", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "You need the blue crayon. Tap the best ask. (Want blue, please also works!)",
            responseMode: "selection",
            supports: ["choices spoken aloud one at a time", "two-word ask modeled as an equal answer"],
          },
          NON_VERBAL: {
            prompt: "You need the blue crayon by Sam. Tap the picture of the best asking move.",
            responseMode: "selection",
            supports: ["each choice illustrated, not just written", "sentence strip visible during the item"],
          },
        },
      },
    },
    {
      id: "speech-k-guided-04",
      title: "Match the sound to the mouth",
      skillId: "asha.early.artic.initial",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Two sounds, two mouth pictures! Listen: sss keeps the teeth together like a gate; fff rests the top teeth on the bottom lip like a bunny. Match each sound to its mouth picture.",
      difficulty: "core",
      assetRefs: ["img-s-mouth", "img-f-mouth"],
      choices: [
        { id: "s-sound", label: "sss", value: "teeth-together gate mouth" },
        { id: "f-sound", label: "fff", value: "teeth-on-lip bunny mouth" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Listen to each sound, then drag it onto its mouth picture: sss or fff.",
            responseMode: "manipulation",
            supports: ["sounds replay on every drag", "snap-to-target assistance"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "speech-k-form-01",
      title: "Check: say fish",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "formative_check",
      prompt: "Your turn, all by yourself. Bunny teeth on your lip, blow the wind — fff — and name this swimmer. Say FISH.",
      expectedAnswer: "fish|a fish|ffish|fish fish",
      difficulty: "core",
      assetRefs: ["img-fish"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Blow: fff. Say: fish.",
            responseMode: "single_word",
            supports: ["fff plus any try counts", "model replays before each try"],
          },
        },
      },
    },
    {
      id: "speech-k-form-02",
      title: "Check: the fallen tower",
      skillId: "asha.early.vocab.core",
      type: "tap",
      phase: "formative_check",
      prompt: "Crash! Your block tower fell and the big blocks are too heavy to lift alone. Tap the core word that gets a grown-up to your side.",
      difficulty: "core",
      choices: [
        { id: "help", label: "HELP", correct: true },
        { id: "more", label: "MORE", correct: false },
        { id: "stop", label: "STOP", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tower fell! Tap the word that brings a grown-up.",
            responseMode: "pointing",
            supports: ["words speak when touched", "one-step prompt audio"],
          },
          NON_VERBAL: {
            prompt: "The blocks are too heavy. Tap the word that asks a grown-up to lift with you.",
            responseMode: "selection",
            supports: ["large word targets with symbols", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "speech-k-form-03",
      title: "Check: what happened first?",
      skillId: "asha.early.narrate.event",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Look at the painting story — three pictures, in order. What happened FIRST?",
      difficulty: "core",
      assetRefs: ["img-story-steps"],
      choices: [
        { id: "paper", label: "She got a clean sheet of paper", correct: true },
        { id: "hang", label: "She hung the painting up to dry", correct: false },
        { id: "paint", label: "She painted the red flower", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the story. Tap picture number one — what happened first?",
            responseMode: "pointing",
            supports: ["panels numbered and spoken aloud", "one-step prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture that shows the very first thing in the painting story.",
            responseMode: "selection",
            supports: ["story panels as large tap targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "speech-k-reteach-01",
      title: "Reteach: the bunny-teeth wind sound",
      skillId: "asha.early.artic.initial",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's slow down and meet fff a new way. Gently rest your top teeth on your bottom lip — like a bunny nibbling a carrot. Soft! No biting. Now blow a warm little wind over your lip: fff. Hold your hand up — feel the wind on your fingers? That wind is the whole trick. SSS keeps teeth together; FFF puts teeth on the lip. Bunny for fff, gate for sss.",
      difficulty: "intro",
      assetRefs: ["img-f-mouth", "img-s-mouth"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bunny teeth on your lip. Blow soft wind: fff. Feel it on your hand? Try once with me.",
            responseMode: "single_word",
            supports: ["a soft blow alone earns credit", "one cue at a time with long waits"],
          },
          NON_VERBAL: {
            prompt: "Tap the bunny mouth when you hear fff. Tap the gate mouth when you hear sss.",
            responseMode: "pointing",
            supports: ["sounds play one at a time with replays", "both mouth pictures stay on screen"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: blow a gentle fff onto the back of the learner's hand, then pause with your hand open. Watch for the learner pushing their hand back toward you, stilling, or vocalizing — treat any of these as ask for more wind and repeat immediately.",
            responseMode: "gesture",
            supports: ["wind-on-the-hand routine with pause-and-wait", "repeat honored on any reach or hand push"],
          },
        },
      },
    },
    {
      id: "speech-k-reteach-02",
      title: "Reteach: first, next, last on your fingers",
      skillId: "asha.early.narrate.event",
      type: "narration",
      phase: "reteach",
      prompt:
        "Stories can live on your hand! Hold up your thumb: FIRST — she got clean paper. Pointer finger: NEXT — she painted the red flower. Tall finger: LAST — the painting dried on the line. Thumb, pointer, tall finger: first, next, last. Now tell the painting story again, touching one finger for each part. Your fingers keep the story in order so no part gets lost!",
      difficulty: "intro",
      assetRefs: ["img-story-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "One finger, one word. Thumb: paper. Pointer: paint. Tall finger: dry. Touch each finger and say its word.",
            responseMode: "single_word",
            supports: ["one word per story part", "finger-touch pacing modeled on screen"],
          },
          NON_VERBAL: {
            prompt: "Touch one finger for each story picture as it lights up: first the paper, next the painting, last the drying line.",
            responseMode: "gesture",
            supports: ["story panels light in order", "finger-count gestures replace spoken retelling"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: act the story out with real things — hand the learner a clean sheet of paper, make one brush stroke together hand-under-hand, then clip the paper to a line. Name each step as one word: paper... paint... dry. Watch which step the learner reaches toward to do again.",
            responseMode: "manipulation",
            supports: ["real paper-paint-dry routine", "step repeated whenever the learner reaches for it"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "speech-k-ind-01",
      title: "Find both fff pictures",
      skillId: "asha.early.artic.initial",
      type: "tap",
      phase: "independent_practice",
      prompt: "All by yourself now! Two of these pictures start with the bunny-teeth wind sound, fff. Tap BOTH of them.",
      difficulty: "core",
      assetRefs: ["img-fish", "img-fan", "img-sun"],
      choices: [
        { id: "fish", label: "Fish", correct: true },
        { id: "fan", label: "Fan", correct: true },
        { id: "sun", label: "Sun", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the two pictures whose names start with fff.",
            responseMode: "pointing",
            supports: ["pictures speak their names on touch", "chosen pictures stay highlighted"],
          },
        },
      },
    },
    {
      id: "speech-k-ind-02",
      title: "Snack-time sentence",
      skillId: "asha.early.aac.request",
      type: "voice",
      phase: "independent_practice",
      prompt: "Snack time! The crackers are on the teacher's table and your tummy is rumbling. Ask in a WHOLE sentence — who wants them, and what you want.",
      expectedAnswer:
        "i want crackers|i want crackers please|i want a cracker|i want the crackers|can i have crackers|can i have crackers please|may i have crackers please",
      difficulty: "core",
      assetRefs: ["img-sentence-strip"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Crackers, please! Say: want crackers — or press WANT then CRACKERS on your strip.",
            responseMode: "single_word",
            supports: ["two-word ask earns full credit", "sentence strip available as backup"],
          },
        },
      },
    },
    {
      id: "speech-k-ind-03",
      title: "Keep the puppy talk going",
      skillId: "asha.early.convo.turn",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Ava bounces over and says: I have a new puppy! Now it is your turn. Which turn answers Ava AND asks her something back?",
      difficulty: "core",
      choices: [
        { id: "both", label: "Say: A puppy! What is its name?", correct: true },
        { id: "jump", label: "Say: I like trucks.", correct: false },
        { id: "leave", label: "Turn around and line up for recess", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ava has a new puppy. Tap the turn that stays with Ava's puppy.",
            responseMode: "selection",
            supports: ["choices spoken aloud one at a time", "puppy picture cue beside the on-topic choice"],
          },
        },
      },
    },
    {
      id: "speech-k-ind-04",
      title: "Put the painting story in order",
      skillId: "asha.early.narrate.event",
      type: "drag_drop",
      phase: "independent_practice",
      prompt: "The painting story got shuffled! Drag each picture card to its spot: the clean paper to FIRST, the flower painting to NEXT, and the drying line to LAST.",
      difficulty: "core",
      assetRefs: ["img-story-steps"],
      choices: [
        { id: "paper", label: "Clean sheet of paper", value: "zone-first" },
        { id: "paint", label: "Painting the red flower", value: "zone-next" },
        { id: "dry", label: "Painting drying on the line", value: "zone-last" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the three story cards into order: first, next, last.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "cards speak their step when touched"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out three real items from the routine you just did together — the clean paper, the paintbrush, and the clothespin. Invite the learner to hand them to you in the order they happened, guiding hand-under-hand only as needed.",
            responseMode: "manipulation",
            supports: ["real objects from a just-completed routine", "hand-under-hand guidance that fades"],
          },
        },
      },
    },
    {
      id: "speech-k-ind-05",
      title: "The stuck playdough jar",
      skillId: "asha.early.vocab.core",
      type: "voice",
      phase: "independent_practice",
      prompt: "You twist and twist but the playdough jar will NOT open. Use your words to bring a grown-up over — say HELP, PLEASE.",
      expectedAnswer: "help please|help|help me please|help me|i need help",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Jar stuck! Say: help.",
            responseMode: "single_word",
            evidenceClaim: { demand: "reconstruction", note: "Imitates the modelled core word 'help': evidences using the core word on a model, not a spontaneous request phrase." },
            supports: ["single-word answer accepted", "grown-up arrives the moment any attempt is made"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "speech-k-trans-01",
      title: "Tell your recess story",
      skillId: "asha.early.narrate.event",
      type: "voice",
      phase: "transfer",
      prompt:
        "Story time about YOUR real day! Think about recess. Use your finger trick — thumb, pointer, tall finger — and tell what happened first, next, and last at recess today.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "sequence-structure",
            description: "Recount includes ordered parts (first / next / last)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Shares a single word or idea with no sequence, even with the finger cue modeled." },
              { score: 2, label: "Developing", descriptor: "Gives two ordered parts, or three parts with adult prompts between each." },
              { score: 3, label: "Secure", descriptor: "Independently gives three parts in the order they happened." },
            ],
          },
          {
            id: "topic-truthfulness",
            description: "Content stays on the real recess event and is verifiable by the listener",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Content drifts off recess or cannot be connected to the day's events." },
              { score: 2, label: "Developing", descriptor: "Mostly on-topic; one detail needs a clarifying question to place." },
              { score: 3, label: "Secure", descriptor: "All parts clearly describe the learner's actual recess." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Recess story, one word a part: first... (slide?) next... (run?) last... (line?). Say your three words.",
            responseMode: "single_word",
            supports: ["one-word-per-part recount accepted", "adult repeats each word back as a full sentence"],
          },
          NON_VERBAL: {
            prompt: "Show your recess story: put three picture cards (or act out three moves) in the order they happened — first, next, last.",
            responseMode: "manipulation",
            supports: ["recess picture-card set", "acted-out recounts honored as full stories"],
          },
        },
      },
    },
    {
      id: "speech-k-trans-02",
      title: "Lunch-line ask",
      skillId: "asha.early.aac.request",
      type: "multiple_choice",
      phase: "transfer",
      prompt: "New place, same super-skill! In the lunch line, the server smiles and asks: What would you like? What do you do?",
      difficulty: "stretch",
      choices: [
        { id: "ask", label: "Look at the server and say: I want pizza, please", correct: true },
        { id: "freeze", label: "Shrug and stay silent, even though you are hungry", correct: false },
        { id: "point-away", label: "Point at the ceiling and giggle", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The server asks what you would like. Tap your move. (Pizza, please is a great ask too!)",
            responseMode: "selection",
            supports: ["choices spoken aloud", "two-word ask modeled as an equal answer"],
          },
          NON_VERBAL: {
            prompt: "The server asks what you would like. Tap the move that tells them — pointing straight at the pizza counts as asking!",
            responseMode: "selection",
            supports: ["point-to-the-food modeled as a full ask", "each choice illustrated"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "speech-k-summ-01",
      title: "Sound show: sun, sock, fish, fan",
      skillId: "asha.early.artic.initial",
      type: "voice",
      phase: "summative",
      evidenceClaim: { demand: "reconstruction", note: "The picture names are modelled in the prompt: evidences initial-sound articulation on imitation, not spontaneous naming." },
      prompt:
        "Time for your sound show! Four pictures will appear one by one. Name each with its strong starting sound — gate teeth for the S words, bunny teeth for the F words: SUN, SOCK, FISH, FAN. Say all four names.",
      expectedAnswer: "sun sock fish fan|sun, sock, fish, fan",
      difficulty: "core",
      assetRefs: ["img-sun", "img-sock", "img-fish", "img-fan"],
      rubric: {
        criteria: [
          {
            id: "fricative-accuracy",
            description: "Initial /s/ and /f/ are produced with correct placement (teeth-gate for s, teeth-on-lip for f)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Initial sounds are omitted or replaced (tun for sun, pih for fish) on three or more words." },
              { score: 2, label: "Developing", descriptor: "Correct placement on at least two words, or on all four with a fresh model before each." },
              { score: 3, label: "Secure", descriptor: "Correct, independent placement on all four words with no fresh models." },
            ],
          },
          {
            id: "sound-contrast",
            description: "Keeps /s/ and /f/ distinct from each other across the set",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Uses one placement for both sounds; sun and fun would sound the same." },
              { score: 2, label: "Developing", descriptor: "Contrasts the sounds with one mix-up, or self-corrects after hearing the difference." },
              { score: 3, label: "Secure", descriptor: "The s words and f words are clearly different on every attempt." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One picture at a time. Say: sun. Say: sock. Say: fish. Say: fan. One word each — close tries count!",
            responseMode: "single_word",
            supports: ["one card shown at a time", "model-then-imitate on each card"],
          },
        },
      },
    },
    {
      id: "speech-k-summ-02",
      title: "The favorite-animal talk",
      skillId: "asha.early.convo.turn",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Big conversation test! Your friend asks: What is your favorite animal? Pick the turn that answers AND keeps the talk alive.",
      difficulty: "stretch",
      choices: [
        { id: "full-turn", label: "Say: A tiger! What is yours?", correct: true },
        { id: "half-turn", label: "Say: A tiger. Then walk away to the blocks", correct: false },
        { id: "no-turn", label: "Say: Why are you always asking me things?", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "turn-completion",
            description: "Recognizes a turn that both responds to the partner and hands the turn back",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses a turn that ignores or ends the exchange, even after the choices are re-read." },
              { score: 2, label: "Developing", descriptor: "Chooses the answering-only turn, or the full turn after one think-aloud prompt." },
              { score: 3, label: "Secure", descriptor: "Independently chooses the turn that answers and asks back." },
            ],
          },
          {
            id: "reasoning",
            description: "Explains why the chosen turn keeps the conversation going (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say why, or restates the answer only." },
              { score: 2, label: "Developing", descriptor: "Points to one feature, such as they asked back, with prompting." },
              { score: 3, label: "Secure", descriptor: "Explains that a good turn answers the friend and gives them a new turn." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Your friend asks your favorite animal. Tap the turn that keeps the talk going.",
            responseMode: "selection",
            supports: ["choices spoken aloud one at a time", "keep-talking arrow icon beside the item"],
          },
        },
      },
    },
    {
      id: "speech-k-summ-03",
      title: "Draw and tell your morning story",
      skillId: "asha.early.narrate.event",
      type: "draw",
      phase: "summative",
      prompt:
        "Grand finale! Draw your morning in three boxes — FIRST, NEXT, LAST. Maybe: woke up, ate breakfast, rode to school. Then use your drawing to tell the story out loud or with your device.",
      difficulty: "stretch",
      assetRefs: ["img-story-steps"],
      rubric: {
        criteria: [
          {
            id: "sequence-completeness",
            description: "The three boxes show three different, ordered moments",
            levels: [
              { score: 1, label: "Emerging", descriptor: "One drawing repeated, boxes left empty, or moments in no recognizable order." },
              { score: 2, label: "Developing", descriptor: "Two clear ordered moments, or three with adult prompting between boxes." },
              { score: 3, label: "Secure", descriptor: "Three distinct moments drawn in the order they happened." },
            ],
          },
          {
            id: "telling-connection",
            description: "The telling (spoken, signed, or device) matches and links the drawings",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No telling, or the telling does not connect to what was drawn." },
              { score: 2, label: "Developing", descriptor: "Names each box with a word or short phrase that matches the drawing." },
              { score: 3, label: "Secure", descriptor: "Tells a connected story across the boxes using order words like first, next, or last." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Draw your morning in the three boxes — first, next, last — then point to each box in order to tell your story without words.",
            responseMode: "drawing",
            supports: ["point-to-tell accepted as the telling", "photo stickers offered if drawing is hard today"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: gather three real objects from the learner's actual morning — a spoon from breakfast, the backpack, a classroom toy. Hold up each and invite the learner to touch, hold, or look at them in the order the morning happened; photograph the lineup as the story.",
            responseMode: "manipulation",
            supports: ["real objects from the learner's own morning", "photographed object lineup as the work sample"],
          },
        },
      },
    },
  ],
};

export const speechKFall2026: ContentPack = sealAuthoredPack(draft, {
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
    "Version 2.0.0: replaces the 5-activity starter with a complete 21-activity instructional sequence for kindergarten communication — the fricatives /s/ and /f/ with placement cues (teeth-gate, bunny-teeth), whole-sentence requesting on an I + WANT + ___ strip, answer-and-ask-back conversational turns, and first/next/last recounts — with authored LOW_VERBAL, NON_VERBAL, and PRE_SYMBOLIC variants (approximations, drag-to-build sentence strips, facilitator-mediated real-object story routines), rubrics for all constructed-response evidence, and eight checksum-verified inline-SVG supports including two articulation placement diagrams.",
});
