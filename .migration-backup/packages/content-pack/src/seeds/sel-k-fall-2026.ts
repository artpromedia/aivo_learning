/**
 * Social-Emotional Learning, Kindergarten — Fall 2026 (first semester).
 *
 * Complete authored instructional sequence anchored on `casel-sel-k2`.
 * First-semester emphasis: SELF — naming feelings from face and body
 * clues (Self-Awareness), sizing feelings with a feelings thermometer and
 * calming with the flower-candle breath (Self-Management), and reading a
 * friend's feelings from observable clues (Social Awareness). The
 * second-semester pack (`sel-k2-fall-2026`) continues into relationship
 * skills and responsible decision-making.
 *
 * SEL rubrics score OBSERVABLE behaviors (what the learner says, points
 * to, or does), never inner states. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const FEELING_FACES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 240'><circle cx='60' cy='55' r='36' fill='#ffd94d' stroke='#c9a227' stroke-width='2'/><circle cx='48' cy='47' r='4' fill='#333'/><circle cx='72' cy='47' r='4' fill='#333'/><path d='M44 66 q16 14 32 0' stroke='#333' stroke-width='3' fill='none'/><text x='42' y='108' font-size='12' fill='#555'>HAPPY</text><circle cx='170' cy='55' r='36' fill='#ffd94d' stroke='#c9a227' stroke-width='2'/><circle cx='158' cy='47' r='4' fill='#333'/><circle cx='182' cy='47' r='4' fill='#333'/><path d='M154 74 q16 -14 32 0' stroke='#333' stroke-width='3' fill='none'/><path d='M186 54 q3 6 0 10' stroke='#4a90d9' stroke-width='3' fill='none'/><text x='158' y='108' font-size='12' fill='#555'>SAD</text><circle cx='60' cy='165' r='36' fill='#ffd94d' stroke='#c9a227' stroke-width='2'/><line x1='42' y1='150' x2='56' y2='157' stroke='#333' stroke-width='3'/><line x1='78' y1='150' x2='64' y2='157' stroke='#333' stroke-width='3'/><circle cx='48' cy='161' r='3' fill='#333'/><circle cx='72' cy='161' r='3' fill='#333'/><path d='M46 184 q14 -10 28 0' stroke='#333' stroke-width='3' fill='none'/><text x='40' y='222' font-size='12' fill='#555'>ANGRY</text><circle cx='170' cy='165' r='36' fill='#ffd94d' stroke='#c9a227' stroke-width='2'/><circle cx='158' cy='157' r='6' fill='#fff' stroke='#333' stroke-width='2'/><circle cx='158' cy='157' r='2.5' fill='#333'/><circle cx='182' cy='157' r='6' fill='#fff' stroke='#333' stroke-width='2'/><circle cx='182' cy='157' r='2.5' fill='#333'/><ellipse cx='170' cy='183' rx='6' ry='8' fill='#333'/><text x='146' y='222' font-size='12' fill='#555'>SCARED</text></svg>`;
const BODY_CLUES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 210'><circle cx='85' cy='32' r='20' fill='#f2c9a0' stroke='#b98a5e' stroke-width='2'/><rect x='61' y='54' width='48' height='74' rx='16' fill='#9fc3e8' stroke='#5a8fd6' stroke-width='2'/><rect x='35' y='62' width='24' height='12' rx='6' fill='#9fc3e8'/><rect x='111' y='62' width='24' height='12' rx='6' fill='#9fc3e8'/><circle cx='30' cy='68' r='9' fill='#f2c9a0' stroke='#d43a2f' stroke-width='3'/><circle cx='140' cy='68' r='9' fill='#f2c9a0' stroke='#d43a2f' stroke-width='3'/><path d='M85 78 l-8 -8 a5.5 5.5 0 1 1 8 -7 a5.5 5.5 0 1 1 8 7 z' fill='#d65a7a'/><circle cx='85' cy='108' r='12' fill='none' stroke='#f4a532' stroke-width='2' stroke-dasharray='4 3'/><rect x='65' y='128' width='16' height='48' rx='6' fill='#7a8ba8'/><rect x='89' y='128' width='16' height='48' rx='6' fill='#7a8ba8'/><text x='4' y='94' font-size='9' fill='#a8332f'>tight fists</text><text x='104' y='94' font-size='9' fill='#c15d5a'>fast heart</text><text x='104' y='114' font-size='9' fill='#b07a1c'>butterflies</text></svg>`;
const FLOWER_CANDLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 110'><rect x='6' y='6' width='88' height='98' rx='8' fill='#fdeef4' stroke='#e884a8' stroke-width='2'/><circle cx='50' cy='42' r='7' fill='#f4c430'/><circle cx='50' cy='28' r='7' fill='#e884a8'/><circle cx='62' cy='35' r='7' fill='#e884a8'/><circle cx='62' cy='49' r='7' fill='#e884a8'/><circle cx='50' cy='56' r='7' fill='#e884a8'/><circle cx='38' cy='49' r='7' fill='#e884a8'/><circle cx='38' cy='35' r='7' fill='#e884a8'/><line x1='50' y1='63' x2='50' y2='84' stroke='#5a8f5a' stroke-width='3'/><text x='26' y='98' font-size='10' fill='#a84a6e'>SMELL IN</text><rect x='106' y='6' width='88' height='98' rx='8' fill='#fff8e1' stroke='#c9a227' stroke-width='2'/><rect x='142' y='40' width='14' height='44' fill='#f6e7c1' stroke='#b89b5e' stroke-width='2'/><ellipse cx='149' cy='31' rx='5' ry='8' fill='#f90'/><path d='M118 26 q10 4 20 2' stroke='#8ab4d8' stroke-width='2' fill='none'/><path d='M116 34 q12 3 24 0' stroke='#8ab4d8' stroke-width='2' fill='none'/><text x='122' y='98' font-size='10' fill='#8a6d3b'>BLOW OUT</text></svg>`;
const FEELINGS_THERMOMETER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 200'><rect x='56' y='12' width='28' height='142' rx='14' fill='#eee' stroke='#888' stroke-width='2'/><rect x='62' y='20' width='16' height='42' fill='#d43a2f'/><rect x='62' y='66' width='16' height='42' fill='#f4c430'/><rect x='62' y='112' width='16' height='38' fill='#3f9c47'/><circle cx='70' cy='170' r='22' fill='#3f9c47' stroke='#888' stroke-width='2'/><text x='92' y='44' font-size='11' fill='#d43a2f'>BIG</text><text x='92' y='90' font-size='11' fill='#a8821c'>MEDIUM</text><text x='92' y='134' font-size='11' fill='#2c6e32'>SMALL</text></svg>`;
const CALM_CORNER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 150'><rect x='0' y='0' width='220' height='150' fill='#f6f1e7'/><text x='12' y='16' font-size='11' fill='#8a6d3b'>CALM CORNER</text><ellipse cx='70' cy='122' rx='48' ry='18' fill='#bcd9c2'/><ellipse cx='62' cy='108' rx='30' ry='18' fill='#7aa8d6'/><ellipse cx='62' cy='96' rx='20' ry='10' fill='#8fb8e0'/><rect x='120' y='20' width='84' height='58' fill='#fff' stroke='#c9a227' stroke-width='2'/><circle cx='142' cy='44' r='5' fill='#f4c430'/><circle cx='134' cy='38' r='5' fill='#e884a8'/><circle cx='150' cy='38' r='5' fill='#e884a8'/><circle cx='134' cy='50' r='5' fill='#e884a8'/><circle cx='150' cy='50' r='5' fill='#e884a8'/><line x1='142' y1='52' x2='142' y2='66' stroke='#5a8f5a' stroke-width='2'/><rect x='172' y='42' width='10' height='24' fill='#f6e7c1' stroke='#b89b5e'/><ellipse cx='177' cy='36' rx='4' ry='6' fill='#f90'/><text x='126' y='74' font-size='8' fill='#8a6d3b'>SMELL... BLOW...</text><circle cx='150' cy='116' r='10' fill='#b98a5e'/><circle cx='143' cy='108' r='4' fill='#b98a5e'/><circle cx='157' cy='108' r='4' fill='#b98a5e'/><ellipse cx='150' cy='132' rx='12' ry='9' fill='#a8763e'/></svg>`;
const RECESS_BENCH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 140'><rect x='0' y='104' width='260' height='36' fill='#bcd9a0'/><line x1='20' y1='104' x2='40' y2='40' stroke='#888' stroke-width='4'/><line x1='60' y1='104' x2='40' y2='40' stroke='#888' stroke-width='4'/><line x1='40' y1='42' x2='40' y2='76' stroke='#666' stroke-width='2'/><rect x='32' y='76' width='16' height='6' fill='#d4772f'/><circle cx='40' cy='64' r='8' fill='#f2c9a0'/><path d='M36 66 q4 4 8 0' stroke='#333' stroke-width='1.5' fill='none'/><polygon points='96,44 112,44 132,104 116,104' fill='#e8c058'/><rect x='92' y='44' width='12' height='60' fill='#c89838'/><circle cx='104' cy='34' r='9' fill='#e8b98a'/><path d='M100 36 q4 4 8 0' stroke='#333' stroke-width='1.5' fill='none'/><rect x='176' y='84' width='64' height='8' fill='#8a5a33'/><rect x='182' y='92' width='6' height='16' fill='#6b4a26'/><rect x='228' y='92' width='6' height='16' fill='#6b4a26'/><circle cx='206' cy='58' r='11' fill='#f2c9a0'/><path d='M200 64 q6 -5 12 0' stroke='#333' stroke-width='2' fill='none'/><rect x='196' y='68' width='20' height='16' rx='6' fill='#b06fb0'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "sel-k-fall-2026",
  title: "Social-Emotional Learning · Kindergarten · Fall 2026 — Feelings Detectives",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "K",
  skillGraphRefs: ["casel-sel-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
    reducedMotion: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full spoken and written scenario prompts with feeling-face and body-clue visuals; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "feeling-face visuals beside every scenario"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Scenarios are told one sentence at a time with the feeling clue acted out before each question; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["scenario acted out before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Feeling identification accepts a single feeling word or a touch on a feeling face; strategy items are answerable by tapping picture cards instead of explaining.",
      supports: ["single-word feeling stems", "tappable feeling-face and strategy cards"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by pointing, tapping, or dragging: feeling evidence comes from touching the matching face card and strategy evidence from picture-card choices, never from speech.",
      supports: ["feeling-face answer cards in place of word answers", "drag-to-match body-clue boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real faces, mirrors, and objects with joint attention: the facilitator models expressions, offers feeling photo cards and breathing props (pinwheel, scented card), and reads the response from the learner's reach, touch, gaze, or imitation.",
      supports: ["mirror, feeling photo cards, and pinwheel breathing kit", "facilitator observation script for reach and gaze"],
      responseModes: ["gesture", "manipulation"],
    },
  },
  assets: [
    {
      id: "img-feeling-faces",
      kind: "inline_svg",
      src: FEELING_FACES_SVG,
      alt: "Four yellow feeling faces in a labeled grid: a smiling happy face, a frowning sad face with a tear, an angry face with slanted eyebrows, and a scared face with wide eyes and an open mouth.",
    },
    {
      id: "img-body-clues",
      kind: "inline_svg",
      src: BODY_CLUES_SVG,
      alt: "An outline of a child's body with feeling clues labeled: a heart on the chest for a fast heartbeat, a dashed circle on the tummy for butterflies, and red-circled tight fists.",
    },
    {
      id: "img-flower-candle",
      kind: "inline_svg",
      src: FLOWER_CANDLE_SVG,
      alt: "Two breathing cards: a pink card with a flower for smelling while breathing in, and a yellow card with a candle and puff lines for blowing out while breathing out.",
    },
    {
      id: "img-feelings-thermometer",
      kind: "inline_svg",
      src: FEELINGS_THERMOMETER_SVG,
      alt: "A feelings thermometer with three labeled zones: green at the bottom for small feelings, yellow in the middle for medium feelings, and red at the top for big feelings.",
    },
    {
      id: "img-calm-corner",
      kind: "inline_svg",
      src: CALM_CORNER_SVG,
      alt: "A cozy calm-down corner with a blue beanbag on a green rug, a teddy bear, and a breathing poster showing a flower to smell and a candle to blow.",
    },
    {
      id: "img-recess-bench",
      kind: "inline_svg",
      src: RECESS_BENCH_SVG,
      alt: "A playground where two smiling children play on a swing and a slide while one child sits alone on a bench with a turned-down mouth.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "sel-k-inst-01",
      title: "Faces and bodies give feeling clues",
      skillId: "casel.k2.self_awareness.feelings",
      type: "narration",
      phase: "instruction",
      prompt:
        "Feelings have names, and our faces and bodies give us clues! Look at the four faces. A smiling mouth means HAPPY. A turned-down mouth with a tear means SAD. Eyebrows pushed down means ANGRY. Wide-open eyes and a round mouth mean SCARED. When you can name a feeling, you can choose what to do next — that is a detective superpower.",
      difficulty: "intro",
      assetRefs: ["img-feeling-faces"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the faces. Happy. Sad. Angry. Scared. Point to each face as it is named.",
            responseMode: "pointing",
            supports: ["faces highlight one at a time", "feeling words printed under each face"],
          },
          NON_VERBAL: {
            prompt: "Each face lights up while its feeling word plays. Tap the face that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit with a mirror. Make a big happy face, then a sad face, naming each feeling. Invite the learner to look at your face or the mirror, and to touch the matching feeling photo card.",
            responseMode: "gesture",
            supports: ["mirror and feeling photo cards", "facilitator modeled expressions"],
          },
        },
      },
    },
    {
      id: "sel-k-inst-02",
      title: "The flower-candle breath",
      skillId: "casel.k2.self_management.calm",
      type: "narration",
      phase: "instruction",
      prompt:
        "When a feeling grows too big, we can calm our bodies with the flower-candle breath. Watch me: I hold up my flower card and SMELL the flower — breathing in slowly through my nose. Then I hold up my candle card and BLOW out the candle — breathing out slowly through my mouth. Smell the flower, blow the candle, three times. That is our calm-down tool!",
      difficulty: "intro",
      assetRefs: ["img-flower-candle"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Watch. Smell the flower: breathe in. Blow the candle: breathe out. Point to the flower. Now point to the candle.",
            responseMode: "pointing",
            supports: ["cards highlight with each breath", "breath sound cues"],
          },
          NON_VERBAL: {
            prompt: "The flower card and the candle card take turns glowing with the breathing sounds. Tap the card that glows.",
            responseMode: "pointing",
            supports: ["tap-along glowing cards", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold a real flower or scented card up to smell, then a pinwheel to blow. Guide the learner to smell and blow, hand over hand if needed, and watch for the pinwheel spinning.",
            responseMode: "manipulation",
            supports: ["flower-and-pinwheel breathing kit", "hand-over-hand breath modeling"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "sel-k-guided-01",
      title: "Find the angry face together",
      skillId: "casel.k2.self_awareness.feelings",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's be feelings detectives together. Look at the four faces. Tap the face that shows ANGRY — look for the pushed-down eyebrows.",
      difficulty: "intro",
      assetRefs: ["img-feeling-faces"],
      choices: [
        { id: "angry", label: "Angry face", correct: true },
        { id: "happy", label: "Happy face", correct: false },
        { id: "scared", label: "Scared face", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap angry.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "faces speak their feeling on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the face with the pushed-down eyebrows.",
            responseMode: "pointing",
            supports: ["large face targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sel-k-guided-02",
      title: "Read the body clues",
      skillId: "casel.k2.self_awareness.feelings",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Body clues tell us about feelings. Right before you sing at circle time, your heart beats fast and your tummy feels fluttery, like butterflies. Which feeling might your body be telling you about?",
      difficulty: "core",
      assetRefs: ["img-body-clues"],
      choices: [
        { id: "nervous", label: "Nervous", correct: true },
        { id: "sleepy", label: "Sleepy", correct: false },
        { id: "sick", label: "Sick", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Fast heart. Butterfly tummy. Which feeling? Say one word or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "body picture with clues highlighted"],
          },
        },
      },
    },
    {
      id: "sel-k-guided-03",
      title: "When do we use the breath?",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's practice picking the right time for our calm-down tool. When is the BEST time to use the flower-candle breath?",
      difficulty: "core",
      assetRefs: ["img-flower-candle"],
      choices: [
        { id: "growing", label: "When you feel a big feeling starting to grow", correct: true },
        { id: "bedtime", label: "Only at bedtime, even if you are calm", correct: false },
        { id: "toldto", label: "Only when a grown-up tells you to", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "sel-k-form-01",
      title: "Check: find the scared face",
      skillId: "casel.k2.self_awareness.feelings",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Now you try on your own. Tap the face that shows SCARED — look for the wide eyes and the round open mouth.",
      difficulty: "core",
      assetRefs: ["img-feeling-faces"],
      choices: [
        { id: "scared", label: "Scared face", correct: true },
        { id: "sad", label: "Sad face", correct: false },
        { id: "happy", label: "Happy face", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap scared.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "larger face pictures"],
          },
          NON_VERBAL: {
            prompt: "Tap the face with the big wide eyes.",
            responseMode: "pointing",
            supports: ["large face targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sel-k-form-02",
      title: "Check: name a calm-down tool",
      skillId: "casel.k2.self_management.calm",
      type: "voice",
      phase: "formative_check",
      prompt: "Your block tower crashes and your body starts to feel hot. Say ONE calm-down tool you can use.",
      expectedAnswer:
        "breathe|take a breath|deep breath|flower|candle|flower candle breath|count|count to ten|take a break|calm corner|squeeze|hug|ask for help|drink water",
      difficulty: "core",
      assetRefs: ["img-calm-corner"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say one calm-down tool. One word is great — like 'breathe'.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "calm-tool picture cards as reminders"],
          },
        },
      },
    },
    {
      id: "sel-k-form-03",
      title: "Check: the child on the bench",
      skillId: "casel.k2.social_awareness.perspective",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Look at the playground picture. Two friends are playing, and one child sits alone on the bench with a turned-down mouth. How might that child feel?",
      difficulty: "core",
      assetRefs: ["img-recess-bench"],
      choices: [
        { id: "lonely", label: "Lonely", correct: true },
        { id: "excited", label: "Excited", correct: false },
        { id: "silly", label: "Silly", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the feeling face that matches the child on the bench.",
            responseMode: "selection",
            supports: ["feeling-face answer cards", "large answer targets"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "sel-k-reteach-01",
      title: "Reteach: the feelings thermometer",
      skillId: "casel.k2.self_awareness.feelings",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's learn about feelings a new way — with a feelings thermometer! Feelings come in sizes. GREEN at the bottom means a small feeling, like a tiny bother. YELLOW in the middle means a medium feeling — your body starts to wiggle and warm up. RED at the top means a BIG feeling — hot body, tight fists, fast heart. Check your body, find your color, and you will know how big your feeling is.",
      difficulty: "intro",
      assetRefs: ["img-feelings-thermometer"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Green: small feeling. Yellow: medium. Red: big. Point to each color as it is named.",
            responseMode: "pointing",
            supports: ["thermometer zones highlight one at a time", "color words printed in each zone"],
          },
          NON_VERBAL: {
            prompt: "Each thermometer color glows in turn. Tap the color that glows.",
            responseMode: "pointing",
            supports: ["tap-along zone highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer three textured cards — smooth green, bumpy yellow, rough red. Guide the learner to touch each card while the screen shows its zone, and note which card the learner pats when you name a big feeling.",
            responseMode: "manipulation",
            supports: ["textured feeling-size cards", "touch-and-watch observation protocol"],
          },
        },
      },
    },
    {
      id: "sel-k-reteach-02",
      title: "Reteach: the breath, step by step",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's slow the flower-candle breath way down. The IN breath always comes first. Which step STARTS the flower-candle breath?",
      difficulty: "intro",
      assetRefs: ["img-flower-candle"],
      choices: [
        { id: "smell", label: "Smell the flower — breathe in slowly through your nose", correct: true },
        { id: "blowfirst", label: "Blow the candle fast before smelling anything", correct: false },
        { id: "hold", label: "Hold your breath and squeeze your eyes shut", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which comes first? Tap it: flower or candle.",
            responseMode: "selection",
            supports: ["flower and candle picture answers", "choices read aloud"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "sel-k-ind-01",
      title: "Find the sad face",
      skillId: "casel.k2.self_awareness.feelings",
      type: "tap",
      phase: "independent_practice",
      prompt: "All by yourself now: tap the face that shows SAD.",
      difficulty: "core",
      assetRefs: ["img-feeling-faces"],
      choices: [
        { id: "sad", label: "Sad face", correct: true },
        { id: "angry", label: "Angry face", correct: false },
        { id: "scared", label: "Scared face", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap sad.",
            responseMode: "pointing",
            supports: ["single-word prompt audio", "faces enlarged on request"],
          },
          NON_VERBAL: {
            prompt: "Tap the face with the turned-down mouth and the tear.",
            responseMode: "pointing",
            supports: ["large face targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out two feeling photo cards — happy and sad. Tell a one-line story: 'The teddy lost his ball. He is sad.' Invite the learner to touch a card, and record which card gets the touch or reach.",
            responseMode: "manipulation",
            supports: ["feeling photo card pair", "story-and-touch observation protocol"],
          },
        },
      },
    },
    {
      id: "sel-k-ind-02",
      title: "Red-zone plan",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Someone knocks your crayons off the table, and your feeling shoots up to the RED zone — hot body, tight fists. What can you do FIRST?",
      difficulty: "core",
      assetRefs: ["img-feelings-thermometer"],
      choices: [
        { id: "breath", label: "Take a flower-candle breath, then use words to ask for help", correct: true },
        { id: "rip", label: "Rip their paper so it feels fair", correct: false },
        { id: "yell", label: "Yell as loud as your voice can go", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sel-k-ind-03",
      title: "Match the clue to the feeling",
      skillId: "casel.k2.self_awareness.feelings",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Match each body clue to its feeling! Drag the tear to SAD, the big smile to HAPPY, and the tight fists to ANGRY.",
      difficulty: "core",
      assetRefs: ["img-body-clues", "img-feeling-faces"],
      choices: [
        { id: "tear", label: "A tear on the cheek", value: "zone-sad" },
        { id: "smile", label: "A big smile", value: "zone-happy" },
        { id: "fists", label: "Tight, squeezed fists", value: "zone-angry" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each clue to its feeling.",
            responseMode: "manipulation",
            supports: ["zones speak their feeling on touch", "one clue offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each body-clue card onto its matching feeling face.",
            responseMode: "manipulation",
            supports: ["feeling faces replace word labels", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use three photo cards of real faces — smiling, crying, angry. Hold up one card at a time and invite the learner to place it on the matching big feeling face on the table mat.",
            responseMode: "manipulation",
            supports: ["real-face photo cards and table mat", "hand-under-hand placement guidance"],
          },
        },
      },
    },
    {
      id: "sel-k-ind-04",
      title: "How does Ava feel?",
      skillId: "casel.k2.social_awareness.perspective",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Ava's drawing rips right down the middle, and her eyes fill with tears. How does Ava feel — and which clue tells you?",
      difficulty: "core",
      choices: [
        { id: "sad", label: "Sad — the tears in her eyes are the clue", correct: true },
        { id: "happy", label: "Happy — ripping paper is funny", correct: false },
        { id: "scared", label: "Scared — the rip was too loud", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ava's eyes have tears. Say how Ava feels — one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "choices also tappable"],
          },
        },
      },
    },
    {
      id: "sel-k-ind-05",
      title: "Check your own feeling",
      skillId: "casel.k2.self_awareness.feelings",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Feelings detective, check yourself! Notice your own face and body right now. Say one feeling word that matches how you feel.",
      expectedAnswer:
        "happy|sad|angry|mad|scared|excited|calm|tired|sleepy|silly|proud|nervous|okay|good|bored",
      difficulty: "core",
      assetRefs: ["img-feeling-faces"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say one feeling word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "feeling faces as reminders"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "sel-k-trans-01",
      title: "Calm-down tools travel with you",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At home, your baby brother knocks over your puzzle and your body gets hot — but the calm corner is at school! What can you do?",
      difficulty: "stretch",
      choices: [
        { id: "anywhere", label: "Take a flower-candle breath right where you are — it works anywhere", correct: true },
        { id: "wait", label: "Wait until you are back at school to calm down", correct: false },
        { id: "corneronly", label: "Decide calm-down tools only work in the calm corner", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at home, play a gentle tower game and knock the tower down on purpose. Offer the pinwheel right after, and watch for the learner reaching for it or blowing when the tower falls.",
            responseMode: "manipulation",
            supports: ["home pinwheel breathing kit", "planned small-frustration practice script"],
          },
        },
      },
    },
    {
      id: "sel-k-trans-02",
      title: "Feelings detective at home",
      skillId: "casel.k2.social_awareness.perspective",
      type: "voice",
      phase: "transfer",
      prompt:
        "Be a feelings detective at home! Watch a grown-up or a pet today. Look at their face and body. Say how you think they feel and which clue told you.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "feeling-identification",
            description: "Names a feeling that fits the observed person or pet",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names no feeling, or names a feeling unrelated to what was observed.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a fitting feeling after an adult points out the face or body clue.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a feeling that matches the observed face or body.",
              },
            ],
          },
          {
            id: "clue-evidence",
            description: "Reports an observable clue for the feeling",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no clue, or says 'I just know'." },
              { score: 2, label: "Developing", descriptor: "Points to or repeats one clue when asked." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the observed clue on their own (smile, tears, loud voice, wagging tail).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Watch someone at home. Say one feeling word for them.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "feeling word cards to point at"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "sel-k-summ-01",
      title: "Read Leo's clues",
      skillId: "casel.k2.self_awareness.feelings",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Leo's dog is sick today. Leo's shoulders droop, his head hangs down, and his voice is very quiet. Which feeling word fits Leo?",
      difficulty: "core",
      assetRefs: ["img-feeling-faces"],
      choices: [
        { id: "sad", label: "Sad", correct: true },
        { id: "angry", label: "Angry", correct: false },
        { id: "excited", label: "Excited", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "clue-reading",
            description: "Identifies the feeling from described body clues",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Picks a feeling that does not match the clues." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the matching feeling after the clues are re-read or acted out.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the matching feeling from the described clues on the first try.",
              },
            ],
          },
          {
            id: "naming-evidence",
            description: "Connects the feeling to an observable clue (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say or show which clue helped." },
              { score: 2, label: "Developing", descriptor: "Points to or repeats one clue when asked." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names a clue (drooping shoulders, quiet voice) that revealed the feeling.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the feeling face that matches Leo: drooping shoulders and a quiet voice.",
            responseMode: "selection",
            supports: ["feeling-face answer cards", "scenario acted out in a short animation"],
          },
        },
      },
    },
    {
      id: "sel-k-summ-02",
      title: "Pick a plan that fits the feeling",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "The classroom is loud, your ears feel too full, and your feeling is climbing into the YELLOW zone. Which plan matches your feeling size?",
      difficulty: "stretch",
      assetRefs: ["img-calm-corner"],
      choices: [
        { id: "corner", label: "Ask to visit the calm corner and take three flower-candle breaths", correct: true },
        { id: "scream", label: "Scream so the room gets quiet", correct: false },
        { id: "chair", label: "Knock over your chair on the way out", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "strategy-match",
            description: "Chooses a calming strategy sized to the feeling",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses an action that grows the feeling instead of calming it." },
              { score: 2, label: "Developing", descriptor: "Chooses a calming strategy with adult prompting." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently chooses a calming strategy that fits a medium-size feeling.",
              },
            ],
          },
          {
            id: "safe-actions",
            description: "Plan keeps self and others safe",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Plan includes actions that hurt or scare others." },
              { score: 2, label: "Developing", descriptor: "Plan is safe but needs an adult to start every step." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Plan is safe and the learner can start it on their own (ask, walk, breathe).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ears too full. Yellow-zone feeling. Tap the plan picture that calms.",
            responseMode: "selection",
            supports: ["picture icons on each plan card", "choices read aloud slowly"],
          },
        },
      },
    },
    {
      id: "sel-k-summ-03",
      title: "Draw the feeling and its clue",
      skillId: "casel.k2.social_awareness.perspective",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw a friend's face showing how they would feel if a balloon popped right behind them — surprise! Add one body clue: think about the eyes, the mouth, or the hands.",
      difficulty: "stretch",
      assetRefs: ["img-feeling-faces"],
      rubric: {
        criteria: [
          {
            id: "expression-accuracy",
            description: "Drawn face shows a startled or scared expression",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Face shows no startled or scared features." },
              { score: 2, label: "Developing", descriptor: "Face shows the feeling after a model face is offered." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Face clearly shows startled or scared features on the first attempt.",
              },
            ],
          },
          {
            id: "body-clue",
            description: "Adds an observable body clue that matches the feeling",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No body clue beyond the face outline." },
              { score: 2, label: "Developing", descriptor: "Adds a body clue when reminded to include one." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently adds a matching clue (wide eyes, open mouth, raised hands).",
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
              "Build the face instead of drawing it: drag eyes, a mouth, and hands from the parts tray to show how the friend feels after the balloon pops.",
            responseMode: "manipulation",
            supports: ["face-parts sticker tray replaces freehand drawing", "snap-to-face assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: tell the balloon-pop story with a safe, already-popped balloon as a prop. Offer two big feeling photo cards — scared and happy — and invite the learner to touch the one that matches the story; photograph the choice for the portfolio.",
            responseMode: "manipulation",
            supports: ["feeling photo card pair and story props", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const selKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "casel.k2.self_awareness.feelings",
    "casel.k2.self_management.calm",
    "casel.k2.social_awareness.perspective",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity remediation stub with a complete first-semester 'Feelings Detectives' arc — direct instruction on face/body feeling clues and the flower-candle breath, guided and independent practice with formative checks, reteaching through the feelings-thermometer representation, home-transfer practice, and summative evidence with rubrics that score observable behaviors. Adds explicit five-level adaptations with authored low-communication variants and six checksum-verified inline-SVG visuals (feeling faces, body clues, breathing cards, thermometer, calm corner, playground scene).",
});
