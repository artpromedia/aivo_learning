/**
 * Starter content pack for Chrono (History & Social Studies, K–2).
 *
 * Complete authored instructional sequence anchored on the
 * `c3-social-studies-k2` skill graph (C3 inquiry arc). The arc teaches
 * kindergartners to be "history detectives": asking questions about the
 * past, telling long-ago from today, sequencing past → present → future,
 * recognizing community rules and helpers, reading a primary source
 * (an old photograph), and sharing what they learned — direct instruction
 * → guided practice → formative checks → reteaching → independent practice
 * → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset checksum is
 * computed by `sealAuthoredPack` and verified by the publish floor. Every
 * activity declares its functioning levels explicitly, and every
 * LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an authored variant.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const THEN_NOW_LIGHT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 120'><rect x='0' y='0' width='118' height='120' fill='#f3e7c9'/><rect x='122' y='0' width='118' height='120' fill='#e6f1fb'/><line x1='120' y1='0' x2='120' y2='120' stroke='#666' stroke-width='2'/><g><rect x='48' y='96' width='24' height='8' rx='2' fill='#8a5a2b'/><rect x='54' y='52' width='12' height='44' fill='#fdf6e3' stroke='#c9b98a'/><path d='M60 36 C55 44 55 50 60 52 C65 50 65 44 60 36 Z' fill='#f90' stroke='#c60'/><line x1='60' y1='48' x2='60' y2='54' stroke='#963' stroke-width='2'/></g><g><rect x='158' y='100' width='36' height='6' rx='3' fill='#456'/><rect x='174' y='64' width='4' height='36' fill='#456'/><polygon points='158,64 194,64 186,42 166,42' fill='#fc3' stroke='#c90'/><line x1='150' y1='38' x2='158' y2='46' stroke='#fc3' stroke-width='3'/><line x1='202' y1='38' x2='194' y2='46' stroke='#fc3' stroke-width='3'/><line x1='176' y1='30' x2='176' y2='38' stroke='#fc3' stroke-width='3'/></g></svg>`;
const THEN_NOW_TRAVEL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 120'><rect x='0' y='0' width='118' height='120' fill='#f3e7c9'/><rect x='122' y='0' width='118' height='120' fill='#e6f1fb'/><line x1='120' y1='0' x2='120' y2='120' stroke='#666' stroke-width='2'/><g stroke='#5a3a1a' fill='#8a5a2b'><ellipse cx='38' cy='62' rx='20' ry='11'/><rect x='50' y='44' width='8' height='16' rx='3'/><circle cx='58' cy='42' r='7'/><line x1='26' y1='72' x2='24' y2='92' stroke-width='3'/><line x1='36' y1='72' x2='36' y2='92' stroke-width='3'/><line x1='46' y1='72' x2='48' y2='92' stroke-width='3'/></g><g><line x1='58' y1='60' x2='76' y2='62' stroke='#5a3a1a' stroke-width='3'/><rect x='74' y='50' width='34' height='18' fill='#a9743d' stroke='#5a3a1a'/><circle cx='84' cy='80' r='12' fill='none' stroke='#333' stroke-width='3'/><circle cx='102' cy='80' r='12' fill='none' stroke='#333' stroke-width='3'/></g><g><rect x='140' y='62' width='80' height='22' rx='8' fill='#d33' stroke='#811'/><path d='M154 62 L164 46 L196 46 L206 62 Z' fill='#e66' stroke='#811'/><rect x='168' y='50' width='22' height='12' fill='#cef'/><circle cx='158' cy='88' r='10' fill='#222'/><circle cx='202' cy='88' r='10' fill='#222'/><circle cx='158' cy='88' r='4' fill='#999'/><circle cx='202' cy='88' r='4' fill='#999'/></g></svg>`;
const TIMELINE_GROW_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><line x1='10' y1='95' x2='240' y2='95' stroke='#333' stroke-width='3'/><polygon points='240,88 256,95 240,102' fill='#333'/><circle cx='45' cy='95' r='5' fill='#333'/><circle cx='130' cy='95' r='5' fill='#333'/><circle cx='215' cy='95' r='5' fill='#333'/><g stroke='#06b' fill='none' stroke-width='3'><circle cx='40' cy='74' r='7' fill='#fda'/><ellipse cx='52' cy='82' rx='11' ry='6' fill='#fda'/></g><g stroke='#06b' fill='none' stroke-width='3'><circle cx='130' cy='52' r='8' fill='#fda'/><line x1='130' y1='60' x2='130' y2='80' /><line x1='130' y1='66' x2='119' y2='74'/><line x1='130' y1='66' x2='141' y2='74'/><line x1='130' y1='80' x2='122' y2='90'/><line x1='130' y1='80' x2='138' y2='90'/></g><g stroke='#06b' fill='none' stroke-width='3'><circle cx='215' cy='28' r='9' fill='#fda'/><line x1='215' y1='37' x2='215' y2='72'/><line x1='215' y1='46' x2='200' y2='58'/><line x1='215' y1='46' x2='230' y2='58'/><line x1='215' y1='72' x2='204' y2='90'/><line x1='215' y1='72' x2='226' y2='90'/></g></svg>`;
const HELPERS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 270 110'><g><circle cx='45' cy='38' r='12' fill='#fda' stroke='#a86'/><path d='M28 32 Q45 14 62 32 Z' fill='#d22' stroke='#811'/><rect x='24' y='30' width='42' height='5' rx='2' fill='#d22' stroke='#811'/><rect x='31' y='52' width='28' height='34' rx='4' fill='#fb3' stroke='#a70'/><line x1='45' y1='52' x2='45' y2='86' stroke='#a70' stroke-width='2'/><path d='M22 70 Q10 78 16 90' stroke='#666' stroke-width='4' fill='none'/><circle cx='16' cy='92' r='4' fill='#39c'/></g><g><circle cx='135' cy='38' r='12' fill='#fda' stroke='#a86'/><path d='M121 34 A14 14 0 0 1 149 34 Z' fill='#26c' stroke='#114'/><rect x='119' y='33' width='32' height='4' rx='2' fill='#26c'/><rect x='121' y='52' width='28' height='34' rx='4' fill='#6ac' stroke='#248'/><rect x='146' y='60' width='20' height='16' rx='2' fill='#a75' stroke='#653'/><rect x='150' y='64' width='12' height='8' fill='#fff' stroke='#888'/><path d='M150 64 L156 69 L162 64' stroke='#888' fill='none'/></g><g><circle cx='225' cy='38' r='12' fill='#fda' stroke='#a86'/><rect x='211' y='52' width='28' height='34' rx='4' fill='#fff' stroke='#99a'/><line x1='225' y1='52' x2='225' y2='86' stroke='#99a' stroke-width='2'/><path d='M218 52 Q218 66 225 68 Q232 66 232 52' stroke='#444' stroke-width='2.5' fill='none'/><circle cx='225' cy='71' r='4' fill='#39c' stroke='#137'/><rect x='229' y='58' width='7' height='9' rx='1' fill='#e33'/><line x1='232.5' y1='59.5' x2='232.5' y2='65.5' stroke='#fff' stroke-width='1.5'/><line x1='230' y1='62.5' x2='235' y2='62.5' stroke='#fff' stroke-width='1.5'/></g></svg>`;
const OLD_PHOTO_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 150'><rect x='0' y='0' width='200' height='150' fill='#7a5a3a'/><rect x='10' y='10' width='180' height='130' fill='#e8d5b0'/><rect x='24' y='24' width='70' height='42' fill='#4a3a2a'/><line x1='30' y1='36' x2='88' y2='36' stroke='#d8c8a8' stroke-width='2'/><line x1='30' y1='48' x2='74' y2='48' stroke='#d8c8a8' stroke-width='2'/><rect x='40' y='96' width='56' height='8' fill='#8a6a44'/><rect x='44' y='104' width='6' height='24' fill='#8a6a44'/><rect x='86' y='104' width='6' height='24' fill='#8a6a44'/><rect x='52' y='84' width='30' height='12' rx='1' fill='#5a4632' stroke='#3a2c1c'/><ellipse cx='150' cy='104' rx='18' ry='22' fill='#3a3a3a'/><rect x='144' y='70' width='12' height='16' fill='#3a3a3a'/><rect x='140' y='124' width='20' height='6' fill='#3a3a3a'/><path d='M150 70 Q150 58 158 52' stroke='#777' stroke-width='3' fill='none'/><path d='M118 30 L126 30 L126 44 Q122 50 118 44 Z' fill='#c9a84a' stroke='#8a6a1a'/><line x1='122' y1='24' x2='122' y2='30' stroke='#555' stroke-width='2'/></svg>`;
const STOP_SIGN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 140'><rect x='46' y='70' width='8' height='64' fill='#888'/><polygon points='30,10 70,10 90,30 90,70 70,90 30,90 10,70 10,30' fill='#d22' stroke='#fff' stroke-width='4'/><text x='50' y='58' font-size='22' font-family='sans-serif' font-weight='bold' fill='#fff' text-anchor='middle'>STOP</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "chrono-history-k2-starter",
  title: "Chrono — History K–2 Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "social_studies",
  gradeBand: "K",
  skillGraphRefs: ["c3-social-studies-k2"],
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
        "Full spoken and written prompts with pictures of then-and-now scenes, timelines, and community helpers; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "picture support beside every history question"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Prompts are chunked one idea at a time with a modeled then-vs-now example before each practice item; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["modeled then/now example before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "History questions accept a single word ('old', 'today', 'doctor') or a touch; prompts are re-authored to ask for one word or a point instead of a sentence about the past.",
      supports: ["single-word answer stems", "picture cards labeled with one history word each"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by pointing, tapping, or dragging: learners tap the long-ago picture, drag events onto the timeline, and match helpers to tools — never by speech.",
      supports: ["tap-the-picture answer targets", "drag-to-timeline sequencing boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real objects and joint attention: the facilitator presents old and new household objects, family photos, and helper props the learner holds, orders, or hands over; past/present evidence is observed from the learner's reaching and placing rather than symbol selection.",
      supports: ["old-object and photo exploration kit", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-then-now-light",
      kind: "inline_svg",
      src: THEN_NOW_LIGHT_SVG,
      alt: "Two panels: on the left, a lit candle in a candlestick from long ago; on the right, an electric lamp shining today.",
    },
    {
      id: "img-then-now-travel",
      kind: "inline_svg",
      src: THEN_NOW_TRAVEL_SVG,
      alt: "Two panels: on the left, a horse pulling a wooden cart from long ago; on the right, a red car with round wheels from today.",
    },
    {
      id: "img-timeline-grow",
      kind: "inline_svg",
      src: TIMELINE_GROW_SVG,
      alt: "A timeline arrow with three figures growing along it: a crawling baby first, a child in the middle, and a tall grown-up last.",
    },
    {
      id: "img-community-helpers",
      kind: "inline_svg",
      src: HELPERS_SVG,
      alt: "Three community helpers in a row: a firefighter in a red helmet holding a hose, a mail carrier in a blue cap with a bag of letters, and a doctor in a white coat with a stethoscope and first-aid kit.",
    },
    {
      id: "img-old-classroom-photo",
      kind: "inline_svg",
      src: OLD_PHOTO_SVG,
      alt: "An old brown-framed photograph of a classroom from long ago: a chalkboard, a wooden bench desk with a chalk slate, an oil lamp on the wall, and a round iron stove.",
    },
    {
      id: "img-stop-sign",
      kind: "inline_svg",
      src: STOP_SIGN_SVG,
      alt: "A red eight-sided STOP sign on a gray pole.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "chrono-k-inst-01",
      title: "History detectives ask questions",
      skillId: "c3.k2.D1.Q1",
      type: "narration",
      phase: "instruction",
      prompt:
        "History detectives learn about long ago by asking questions. Look at this old photograph of a classroom. I wonder... and now I ask: 'What did children write on before paper was everywhere?' See the little chalk slate on the desk? My question helped me find a clue! A good history question starts with words like WHAT, WHO, or HOW and asks about the past.",
      difficulty: "intro",
      assetRefs: ["img-old-classroom-photo"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look at the old photo. Old desk. Old lamp. We ask: what is that? Point to something old you wonder about.",
            responseMode: "pointing",
            supports: ["each photo detail highlights as it is named", "one-word wonder words modeled"],
          },
          NON_VERBAL: {
            prompt:
              "Parts of the old photo light up one at a time while the question plays. Tap the part of the photo that lights up.",
            responseMode: "pointing",
            supports: ["tap-along photo highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place a real old object — a wooden spoon, an old key, or a printed family photo — in the learner's hands. Let the learner turn and explore it while you wonder aloud, 'What is this? Who used it?' Watch for sustained touch or looking as engagement.",
            responseMode: "manipulation",
            supports: ["old-object exploration kit", "facilitator wonder-aloud script"],
          },
        },
      },
    },
    {
      id: "chrono-k-inst-02",
      title: "Long ago and today",
      skillId: "c3.k2.D2.His.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Some things happened LONG AGO — before you, before your parents, even before your grandparents. Some things are TODAY — happening right now. Long ago, people lit a candle to see at night. Today, we click on an electric lamp. Long ago comes FIRST on the timeline; today comes AFTER. When you see something old, look for clues: flames instead of light bulbs, horses instead of cars.",
      difficulty: "intro",
      assetRefs: ["img-then-now-light"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Candle: long ago. Lamp: today. Point to the candle. Now point to the lamp.",
            responseMode: "pointing",
            supports: ["one panel shown at a time", "the words 'long ago' and 'today' spoken and printed"],
          },
          NON_VERBAL: {
            prompt:
              "The candle side glows while 'long ago' plays; the lamp side glows while 'today' plays. Tap the side that glows.",
            responseMode: "pointing",
            supports: ["tap-along panel highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up an unlit candle and a small flashlight. Let the learner hold each one. Turn the flashlight on together — hand over hand if needed — while the screen shows the lamp for 'today'.",
            responseMode: "manipulation",
            supports: ["candle and flashlight object pair", "facilitator co-engagement script"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "chrono-k-guided-01",
      title: "Spot the long-ago picture",
      skillId: "c3.k2.D2.His.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's look for old-time clues together. One side shows how people traveled long ago, the other shows today. Which one is from long ago?",
      difficulty: "intro",
      assetRefs: ["img-then-now-travel"],
      choices: [
        { id: "horse", label: "The horse pulling a wooden cart", correct: true },
        { id: "car", label: "The red car with headlights", correct: false },
        { id: "both", label: "Both pictures are from long ago", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which is old — horse or car? Say one word or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "panels named aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture that shows long ago.",
            responseMode: "pointing",
            supports: ["each panel is one large tap target", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "chrono-k-guided-02",
      title: "Meet the community helpers",
      skillId: "c3.k2.D2.Civ.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Communities have helpers with special jobs. Look at the three helpers: their hats and tools give us clues. Let's find one together — tap the helper whose job is putting out fires.",
      difficulty: "intro",
      assetRefs: ["img-community-helpers"],
      choices: [
        { id: "fire", label: "The firefighter with the red helmet and hose", correct: true },
        { id: "mail", label: "The mail carrier with the letter bag", correct: false },
        { id: "doc", label: "The doctor with the stethoscope", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Who fights fires? Tap the helper.",
            responseMode: "pointing",
            supports: ["helpers named aloud on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the helper with the red fire helmet.",
            responseMode: "pointing",
            supports: ["large helper tap targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a toy fire helmet, an envelope, and a toy stethoscope. Say 'fire!' and invite the learner to reach for the helper's tool. Accept a reach, touch, or sustained look at the helmet.",
            responseMode: "gesture",
            supports: ["helper prop kit", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    {
      id: "chrono-k-guided-03",
      title: "Build the growing-up timeline",
      skillId: "c3.k2.D2.His.1",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "A timeline shows what happened first, next, and last. People grow the same way! Drag each picture onto the timeline: the baby goes FIRST, the child goes NEXT, and the grown-up goes LAST.",
      difficulty: "core",
      assetRefs: ["img-timeline-grow"],
      choices: [
        { id: "baby", label: "Baby", value: "zone-first" },
        { id: "child", label: "Child", value: "zone-next" },
        { id: "adult", label: "Grown-up", value: "zone-last" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the baby, the child, and the grown-up onto the arrow from smallest to tallest.",
            responseMode: "manipulation",
            supports: ["snap-to-timeline assistance", "size cue outlines on each zone"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out three real photos of the learner or a family member — as a baby, as a small child, and now. Guide the learner's hand to place them left to right in growing order on a felt strip.",
            responseMode: "manipulation",
            supports: ["real family-photo ordering kit", "hand-under-hand placement guidance"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "chrono-k-form-01",
      title: "Check: today, yesterday, tomorrow",
      skillId: "c3.k2.D2.His.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Now you try on your own. Which word tells about something happening RIGHT NOW, like this very minute?",
      difficulty: "core",
      choices: [
        { id: "today", label: "Today", correct: true },
        { id: "yesterday", label: "Yesterday", correct: false },
        { id: "tomorrow", label: "Tomorrow", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Right now is... say or tap the word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "time words spoken on touch"],
          },
        },
      },
    },
    {
      id: "chrono-k-form-02",
      title: "Check: who helps when you are sick?",
      skillId: "c3.k2.D2.Civ.1",
      type: "voice",
      phase: "formative_check",
      prompt: "Communities have a helper for almost everything. Say the name of the helper you visit when you are sick.",
      expectedAnswer: "doctor|a doctor|the doctor|nurse|a nurse",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "You are sick. Who helps? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "chrono-k-form-03",
      title: "Check: find the long-ago clue",
      skillId: "c3.k2.D3.Src.1",
      type: "tap",
      phase: "formative_check",
      prompt:
        "An old photograph is a clue-keeper called a primary source. Look closely at the old classroom photo. Tap the clue that shows this school is from LONG AGO.",
      difficulty: "core",
      assetRefs: ["img-old-classroom-photo"],
      choices: [
        { id: "slate", label: "The chalk slate on the wooden desk", correct: true },
        { id: "screen", label: "A glowing computer screen", correct: false },
        { id: "bus", label: "A yellow school bus", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the old thing you can really see in the photo.",
            responseMode: "pointing",
            supports: ["photo details outlined as tap targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "chrono-k-reteach-01",
      title: "Reteach: old-thing clues, one at a time",
      skillId: "c3.k2.D2.His.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Telling old from new can be tricky, so here is a detective trick — look for ONE clue at a time. Clue one: does it need fire or flame? The candle does — that's long ago. Clue two: does it plug in or use batteries? The lamp does — that's today. Fire and horses usually mean long ago. Plugs, screens, and buttons usually mean today. One clue at a time, and you can't be fooled!",
      difficulty: "intro",
      assetRefs: ["img-then-now-light"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Fire? Old. Plug? New. Point to fire. Point to plug.",
            responseMode: "pointing",
            supports: ["slowed pacing with one clue per screen", "clue icons for fire and plug"],
          },
          NON_VERBAL: {
            prompt: "The fire clue flashes on the candle, then the plug clue flashes on the lamp. Tap each clue when it flashes.",
            responseMode: "pointing",
            supports: ["tap-along clue highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two real objects — a smooth old wooden spoon and a plastic toy with a button that lights up. Help the learner press the button, then hold the spoon. Name 'new' and 'old' as each is touched.",
            responseMode: "manipulation",
            supports: ["old-and-new object pair", "touch-and-name co-engagement routine"],
          },
        },
      },
    },
    {
      id: "chrono-k-reteach-02",
      title: "Reteach: why rules help everyone",
      skillId: "c3.k2.D2.Civ.1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's think about rules a new way — with a sign you know. This red sign tells every car to STOP. Imagine a corner with no stop sign: cars would bump, and people could not cross. Rules are not for spoiling fun. So why does the community put up stop signs?",
      difficulty: "intro",
      assetRefs: ["img-stop-sign"],
      choices: [
        { id: "safe", label: "To keep everyone on the road safe", correct: true },
        { id: "fast", label: "To make the cars drive faster", correct: false },
        { id: "pretty", label: "Because red signs look pretty on corners", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "chrono-k-ind-01",
      title: "Old home, new home",
      skillId: "c3.k2.D2.His.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Use your detective clues all by yourself. Long ago, homes had no electricity — no plugs at all! Which of these would you find in a home long ago?",
      difficulty: "core",
      assetRefs: ["img-then-now-light"],
      choices: [
        { id: "candle", label: "A candle for light at night", correct: true },
        { id: "tv", label: "A television with a remote", correct: false },
        { id: "micro", label: "A microwave that beeps", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "No plugs long ago. Which one is old? Say it or tap it.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "choices pictured and named on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the thing that needs NO plug — the long-ago thing.",
            responseMode: "selection",
            supports: ["picture choices with large targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "chrono-k-ind-02",
      title: "Match helpers to their tools",
      skillId: "c3.k2.D2.Civ.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Every helper needs the right tool for their role. Drag each tool to its helper: the hose to the firefighter, the letters to the mail carrier, and the stethoscope to the doctor.",
      difficulty: "core",
      assetRefs: ["img-community-helpers"],
      choices: [
        { id: "hose", label: "Water hose", value: "zone-firefighter" },
        { id: "letters", label: "Bag of letters", value: "zone-mail-carrier" },
        { id: "steth", label: "Stethoscope", value: "zone-doctor" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each tool onto the helper who uses it.",
            responseMode: "manipulation",
            supports: ["snap-to-helper assistance", "helper outlines glow when a tool is near"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a toy hose or spray bottle, an envelope, and a toy stethoscope beside pictures of the three helpers. Invite the learner to place one real tool on one helper picture; guide hand-under-hand if needed.",
            responseMode: "manipulation",
            supports: ["real helper-tool props", "hand-under-hand matching guidance"],
          },
        },
      },
    },
    {
      id: "chrono-k-ind-03",
      title: "Pick the family-history clue",
      skillId: "c3.k2.D3.Src.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Primary sources are things made in the past that we can still look at now. Which of these could teach you about your own family's past?",
      difficulty: "core",
      choices: [
        { id: "album", label: "Grandma's old photo album", correct: true },
        { id: "toy", label: "A brand-new toy from the store", correct: false },
        { id: "weather", label: "Tomorrow's weather report", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which one is old and tells about family? Tap it.",
            responseMode: "pointing",
            supports: ["choices pictured and named on touch", "one-word prompt audio"],
          },
        },
      },
    },
    {
      id: "chrono-k-ind-04",
      title: "Say the time word",
      skillId: "c3.k2.D2.His.1",
      type: "voice",
      phase: "independent_practice",
      prompt: "Time words put days in order. Say the word for the day that came just BEFORE today.",
      expectedAnswer: "yesterday",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The day before today. Say the word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "chrono-k-ind-05",
      title: "Choose the history question",
      skillId: "c3.k2.D1.Q1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "History detectives ask about the PAST. Which of these is a question a history detective would ask?",
      difficulty: "stretch",
      choices: [
        { id: "games", label: "What games did children play long ago?", correct: true },
        { id: "lunch", label: "What will I eat for lunch today?", correct: false },
        { id: "run", label: "How fast can I run right now?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "chrono-k-trans-01",
      title: "Be a history detective at home",
      skillId: "c3.k2.D1.Q1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Tonight you can be a history detective at your own dinner table! Think of a grown-up in your family. What is ONE question you could ask them about when they were your age? Say your question out loud now so we can practice it.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "asks-about-past",
            description: "The question asks about the past, not the present or future",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Says a statement or asks about right now ('Can I have dessert?').",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Asks about the past after a prompt such as 'ask about when they were little'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently asks a question clearly about the grown-up's childhood or the past.",
              },
            ],
          },
          {
            id: "question-form",
            description: "Uses question words and question form",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No question word; utterance is not a question." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses a question word (what, who, how) with adult help finishing the sentence.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently forms a complete question with a question word.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Pick one word to ask grandma or grandpa about long ago — like 'toys', 'school', or 'pets'. Say your word.",
            responseMode: "single_word",
            supports: ["single-word topic accepted", "topic picture menu to spark the word"],
          },
          NON_VERBAL: {
            prompt:
              "Pick what you want to find out about your family's past: tap the picture card for toys, school, food, or pets. A grown-up will ask your question with you.",
            responseMode: "aac_symbol",
            supports: ["question-topic picture cards", "facilitator voices the chosen question"],
          },
        },
      },
    },
    {
      id: "chrono-k-trans-02",
      title: "Rules at the swimming pool",
      skillId: "c3.k2.D2.Civ.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You know why school and road rules exist. Now try a brand-new place: the swimming pool! Which pool rule keeps swimmers safe?",
      difficulty: "stretch",
      choices: [
        { id: "walk", label: "Walk, don't run, near the water", correct: true },
        { id: "splash", label: "Splash swimmers who don't like water", correct: false },
        { id: "alone", label: "Swim alone without telling a grown-up", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "chrono-k-summ-01",
      title: "Show your timeline thinking",
      skillId: "c3.k2.D2.His.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Time for your history detective badge! Look at the growing-up timeline one last time. Which list shows the RIGHT order, from first to last?",
      difficulty: "core",
      assetRefs: ["img-timeline-grow"],
      choices: [
        { id: "correct", label: "Baby, then child, then grown-up", correct: true },
        { id: "reversed", label: "Grown-up, then child, then baby", correct: false },
        { id: "scrambled", label: "Child, then grown-up, then baby", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "sequencing",
            description: "Orders events from earliest to latest on a timeline",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses a scrambled or reversed order, or orders only with full adult modeling.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the correct order after re-checking the timeline picture or one hint.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently chooses baby → child → grown-up on the first attempt.",
              },
            ],
          },
          {
            id: "time-vocabulary",
            description: "Uses first / next / last language about the sequence (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Does not use any order words when asked to explain." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses one order word (first, next, or last) with prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains the order using first, next, and last (or before and after).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Who comes first on the timeline? Say it or tap the right order.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "orders shown as picture strips"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture strip that goes from smallest to tallest, like growing up.",
            responseMode: "selection",
            supports: ["picture-strip answer choices", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "chrono-k-summ-02",
      title: "Draw long ago",
      skillId: "c3.k2.D4.Com.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Share what you learned as a history detective! Draw ONE thing from long ago that is different from today — maybe a candle for light, a horse and cart, or a chalk slate at school. Your drawing will hang in our class history museum.",
      difficulty: "stretch",
      assetRefs: ["img-then-now-travel"],
      rubric: {
        criteria: [
          {
            id: "past-content",
            description: "The drawing shows something genuinely from long ago",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drawing shows a present-day object or cannot be connected to the past.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Drawing shows a long-ago object copied directly from a lesson picture, named with help.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Drawing clearly shows a long-ago object or scene the learner chose and can name.",
              },
            ],
          },
          {
            id: "communicates-learning",
            description: "The learner can tell (or show) what the drawing teaches about the past",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Cannot connect the drawing to long ago even with prompting.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says or signals one fact about the drawing when asked a guiding question.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains how the drawn thing was used long ago and what we use today instead.",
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
              "Build a long-ago picture: drag stickers of the candle, the horse and cart, or the chalk slate onto your museum page.",
            responseMode: "manipulation",
            supports: ["long-ago sticker palette replaces freehand drawing", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer the old-object kit (wooden spoon, old key, printed old photo) and a 'museum box'. Invite the learner to choose one object and place it in the box for the class museum; photograph the choice as the work sample.",
            responseMode: "manipulation",
            supports: ["real-object museum box", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "chrono-k-summ-03",
      title: "Read the old photograph",
      skillId: "c3.k2.D3.Src.1",
      type: "voice",
      phase: "summative",
      prompt:
        "One last look at our primary source — the old classroom photograph. Tell me ONE thing this photo shows about school long ago. Use your own words.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-old-classroom-photo"],
      rubric: {
        criteria: [
          {
            id: "evidence-from-source",
            description: "Names a detail actually visible in the photograph",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names something not in the photo, or gives no detail.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a visible detail (slate, stove, oil lamp, bench) after a pointing prompt.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a visible detail from the photograph.",
              },
            ],
          },
          {
            id: "past-inference",
            description: "Connects the detail to how school was different long ago",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Repeats the detail with no connection to the past." },
              {
                score: 2,
                label: "Developing",
                descriptor: "States the detail is 'old' or 'from long ago' without saying how school differed.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains what the detail meant for children then (wrote on slates, no electric lights).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the old photo. Say one word for an old thing you see.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "photo details highlight on touch"],
          },
          NON_VERBAL: {
            prompt:
              "Point to one old thing in the photograph. Then tap the matching picture card that tells what it is.",
            responseMode: "pointing",
            supports: ["photo details outlined as touch targets", "matching picture-card labels"],
          },
        },
      },
    },
  ],
};

export const chronoStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "c3.k2.D1.Q1",
    "c3.k2.D2.His.1",
    "c3.k2.D2.Civ.1",
    "c3.k2.D3.Src.1",
    "c3.k2.D4.Com.1",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 4-activity placeholder with a complete K-level history/social-studies instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) covering all five c3-social-studies-k2 skills, with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets (then/now scenes, growing-up timeline, community helpers, old classroom photograph, stop sign).",
});
