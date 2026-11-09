/**
 * Social Studies, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the C3 inquiry arc
 * from `@aivo/skill-graphs/seeds/c3-social-studies-k2`: asking wondering
 * questions about the past (D1), sequencing long-ago / today on a timeline
 * and understanding rules and roles in a community (D2), using primary
 * sources as evidence (D3), and communicating what was learned (D4).
 * The unit theme is "Then and Now": how school, light, and everyday life
 * have changed, read through real-object and photo sources.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const LIGHTING_TIMELINE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 130'><line x1='15' y1='108' x2='305' y2='108' stroke='#666' stroke-width='3'/><polygon points='305,108 292,101 292,115' fill='#666'/><text x='34' y='126' font-size='11' fill='#666'>LONG AGO</text><text x='248' y='126' font-size='11' fill='#666'>TODAY</text><rect x='48' y='58' width='16' height='42' fill='#f6e7c1' stroke='#b89b5e' stroke-width='2'/><line x1='56' y1='58' x2='56' y2='50' stroke='#555' stroke-width='2'/><ellipse cx='56' cy='44' rx='6' ry='9' fill='#f90'/><ellipse cx='56' cy='46' rx='3' ry='5' fill='#fd5'/><rect x='146' y='52' width='30' height='44' rx='4' fill='none' stroke='#7a5230' stroke-width='3'/><rect x='151' y='58' width='20' height='30' fill='#ffe9a8'/><ellipse cx='161' cy='74' rx='5' ry='8' fill='#f90'/><path d='M148 52 q13 -16 26 0' fill='none' stroke='#7a5230' stroke-width='3'/><circle cx='266' cy='62' r='20' fill='#fff3b0' stroke='#c9a227' stroke-width='2'/><rect x='258' y='80' width='16' height='12' fill='#9a9a9a' stroke='#666'/><path d='M259 62 q7 -8 14 0' stroke='#c9a227' stroke-width='2' fill='none'/></svg>`;
const OLD_SCHOOL_PHOTO_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 130'><rect x='2' y='2' width='166' height='126' fill='#7a5c3a'/><rect x='12' y='12' width='146' height='106' fill='#e9dcbb'/><polygon points='40,62 130,62 85,32' fill='#8a5a33'/><rect x='48' y='62' width='74' height='44' fill='#c09262' stroke='#6b4a26' stroke-width='2'/><rect x='77' y='24' width='16' height='16' fill='#c09262' stroke='#6b4a26' stroke-width='2'/><polygon points='73,24 97,24 85,14' fill='#8a5a33'/><circle cx='85' cy='33' r='3' fill='#555'/><rect x='78' y='80' width='14' height='26' fill='#5c3d1e'/><rect x='56' y='72' width='12' height='12' fill='#f4ecd8' stroke='#6b4a26'/><rect x='102' y='72' width='12' height='12' fill='#f4ecd8' stroke='#6b4a26'/><text x='120' y='114' font-size='10' fill='#6b4a26'>1900</text></svg>`;
const RULES_CHART_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 150 190'><rect x='4' y='4' width='142' height='182' fill='#fdf6e3' stroke='#c9a227' stroke-width='3'/><rect x='4' y='4' width='142' height='30' fill='#c9a227'/><text x='24' y='24' font-size='14' fill='#fff'>OUR RULES</text><rect x='22' y='58' width='24' height='20' rx='8' fill='#f2b279'/><rect x='22' y='42' width='5' height='18' rx='2' fill='#f2b279'/><rect x='29' y='38' width='5' height='22' rx='2' fill='#f2b279'/><rect x='36' y='40' width='5' height='20' rx='2' fill='#f2b279'/><rect x='43' y='44' width='5' height='16' rx='2' fill='#f2b279'/><text x='56' y='68' font-size='10' fill='#6b5b2a'>Hand up to talk</text><ellipse cx='30' cy='110' rx='8' ry='13' fill='#5a8fd6'/><ellipse cx='46' cy='122' rx='8' ry='13' fill='#5a8fd6'/><text x='60' y='118' font-size='10' fill='#6b5b2a'>Walking feet</text><path d='M34 172 l-12 -12 a8 8 0 1 1 12 -10 a8 8 0 1 1 12 10 z' fill='#d65a7a'/><text x='54' y='164' font-size='10' fill='#6b5b2a'>Kind hands</text></svg>`;
const THEN_NOW_CLASSROOM_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 280 130'><rect x='5' y='5' width='130' height='120' fill='#efe3c4' stroke='#a08a5f' stroke-width='2'/><text x='30' y='22' font-size='11' fill='#6b5b2a'>LONG AGO</text><rect x='30' y='36' width='56' height='40' fill='#3f3f3f' stroke='#8a6d3b' stroke-width='3'/><path d='M38 62 q10 -12 20 0 q10 8 20 -4' stroke='#fff' stroke-width='2' fill='none'/><rect x='24' y='92' width='84' height='8' fill='#8a5a33'/><rect x='30' y='100' width='6' height='16' fill='#8a5a33'/><rect x='96' y='100' width='6' height='16' fill='#8a5a33'/><rect x='145' y='5' width='130' height='120' fill='#e8f1fb' stroke='#7a9cc6' stroke-width='2'/><text x='185' y='22' font-size='11' fill='#345f8a'>TODAY</text><rect x='170' y='38' width='60' height='42' rx='6' fill='#2b2b2b'/><rect x='176' y='44' width='48' height='30' fill='#9fd0ff'/><rect x='160' y='94' width='84' height='8' fill='#b0793f'/><rect x='166' y='102' width='6' height='16' fill='#b0793f'/><rect x='232' y='102' width='6' height='16' fill='#b0793f'/></svg>`;
const COMMUNITY_HELPERS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 130'><circle cx='45' cy='40' r='13' fill='#f7cdae'/><path d='M28 36 a17 12 0 0 1 34 0 z' fill='#d43a2f'/><rect x='30' y='54' width='30' height='38' rx='6' fill='#d43a2f'/><rect x='42' y='54' width='6' height='38' fill='#f4c430'/><text x='18' y='118' font-size='10' fill='#555'>Firefighter</text><circle cx='125' cy='40' r='13' fill='#e8b98a'/><rect x='110' y='54' width='30' height='38' rx='6' fill='#f4c430'/><line x1='152' y1='44' x2='152' y2='92' stroke='#888' stroke-width='3'/><polygon points='152,18 162,22 166,32 162,42 152,46 142,42 138,32 142,22' fill='#c62828'/><text x='143' y='35' font-size='7' fill='#fff'>STOP</text><text x='96' y='118' font-size='10' fill='#555'>Crossing guard</text><circle cx='215' cy='40' r='13' fill='#f7cdae'/><rect x='200' y='54' width='30' height='38' rx='6' fill='#4a7fb5'/><rect x='196' y='66' width='18' height='13' fill='#fff' stroke='#333'/><rect x='214' y='66' width='18' height='13' fill='#fff' stroke='#333'/><text x='196' y='118' font-size='10' fill='#555'>Teacher</text></svg>`;
const GRANDMA_THEN_NOW_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 130'><rect x='8' y='10' width='100' height='110' fill='#7a5c3a'/><rect x='16' y='18' width='84' height='84' fill='#e9dcbb'/><circle cx='58' cy='52' r='18' fill='#d9b98c'/><path d='M40 48 a18 14 0 0 1 36 0 l0 -8 a18 12 0 0 0 -36 0 z' fill='#5c3d1e'/><rect x='44' y='70' width='28' height='24' rx='6' fill='#a8763e'/><text x='24' y='114' font-size='9' fill='#f4ecd8'>GRANDMA 1965</text><rect x='132' y='10' width='100' height='110' fill='#4a7fb5'/><rect x='140' y='18' width='84' height='84' fill='#eef4fb'/><circle cx='182' cy='52' r='18' fill='#e8c39a'/><path d='M164 50 a18 14 0 0 1 36 0 l0 -10 a18 12 0 0 0 -36 0 z' fill='#cfcfcf'/><rect x='168' y='70' width='28' height='24' rx='6' fill='#7a5ba8'/><text x='146' y='114' font-size='9' fill='#fff'>GRANDMA TODAY</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "social-studies-k-fall-2026",
  title: "Social Studies · Kindergarten · Fall 2026 — Then and Now",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "social_studies",
  gradeBand: "K",
  skillGraphRefs: ["c3-social-studies-k2"],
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
        "Full spoken and written prompts with photo and timeline visuals; learners answer by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "zoomable source photos and timelines"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Inquiry prompts are chunked into one question at a time with a modeled example before each practice item; choice sets stay at three or fewer, sources are shown one at a time, and extra thinking time is always on.",
      supports: ["modeled think-aloud before each item", "one source picture at a time", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Timeline and rules items accept a single word or a touch instead of a sentence; time words (long ago / today) are always printed under their pictures so the learner can point rather than narrate.",
      supports: ["single-word answer stems", "time-word picture cards under every timeline item"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by pointing, tapping, or dragging: sequencing evidence comes from ordering picture cards, source evidence from tapping the photo or object, never from speech.",
      supports: ["picture-card answer strips in place of word answers", "drag-to-order timeline boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real objects and joint attention: the facilitator presents old-and-new object pairs (candle and flashlight, old and recent photos) that the learner touches, holds, sorts, or hands over; history evidence is observed from reach, gaze, and placement rather than symbol selection.",
      supports: ["old-and-new real-object kits mirrored on screen", "facilitator joint-attention script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-lighting-timeline",
      kind: "inline_svg",
      src: LIGHTING_TIMELINE_SVG,
      alt: "A timeline arrow from long ago to today showing three lights in order: a burning candle, then an oil lantern, then an electric light bulb.",
    },
    {
      id: "img-old-school-photo",
      kind: "inline_svg",
      src: OLD_SCHOOL_PHOTO_SVG,
      alt: "An old sepia photograph in a wooden frame showing a one-room schoolhouse with a bell tower, dated 1900.",
    },
    {
      id: "img-rules-chart",
      kind: "inline_svg",
      src: RULES_CHART_SVG,
      alt: "A classroom rules chart with three picture rules: a raised hand for hand up to talk, two blue footprints for walking feet, and a heart for kind hands.",
    },
    {
      id: "img-then-now-classroom",
      kind: "inline_svg",
      src: THEN_NOW_CLASSROOM_SVG,
      alt: "Two classroom pictures side by side: long ago, a chalk slate on a wooden bench; today, a tablet computer on a desk.",
    },
    {
      id: "img-community-helpers",
      kind: "inline_svg",
      src: COMMUNITY_HELPERS_SVG,
      alt: "Three community helpers: a firefighter in a red coat and helmet, a crossing guard in a yellow vest beside a stop sign, and a teacher holding an open book.",
    },
    {
      id: "img-grandma-then-now",
      kind: "inline_svg",
      src: GRANDMA_THEN_NOW_SVG,
      alt: "Two framed photos of the same person: a faded sepia photo of Grandma as a child in 1965 and a bright color photo of Grandma today with gray hair.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "ss-k-inst-01",
      title: "Historians ask wondering questions",
      skillId: "c3.k2.D1.Q1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Historians are people who learn about long ago — and they always start with a wondering question! Look at this old photograph of a school. Watch me wonder: WHAT did children learn inside? HOW did they get to school with no cars? A wondering question is one we can find out about by looking closely at old things. Today, YOU get to be a historian too.",
      difficulty: "intro",
      assetRefs: ["img-old-school-photo"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look at the old school picture. Historians ask: WHAT? HOW? Point to the photo each time you hear a question word.",
            responseMode: "pointing",
            supports: ["question words spoken and printed one at a time", "photo stays on screen while the words play"],
          },
          NON_VERBAL: {
            prompt:
              "Look at the old school photo. Each time a question mark pops up over a part of the picture, tap the question mark.",
            responseMode: "pointing",
            supports: ["animated question-mark tap targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up a real old photograph or postcard. Invite the learner to look at it, touch the frame edge, and follow your pointing finger to details while you wonder aloud about them.",
            responseMode: "gesture",
            supports: ["real photograph or postcard prop", "joint-attention pointing script"],
          },
        },
      },
    },
    {
      id: "ss-k-inst-02",
      title: "Time words: long ago, next, today",
      skillId: "c3.k2.D2.His.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Time words help us put things in order. LONG AGO means before you were born — even before Grandma was born! TODAY means right now. Look at the timeline of lights: FIRST, long ago, people lit candles. NEXT, they carried oil lanterns. TODAY, we flip a switch and a light bulb glows. First, next, today — that is a timeline!",
      difficulty: "intro",
      assetRefs: ["img-lighting-timeline"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look at the light timeline. Candle: long ago. Lantern: next. Bulb: today. Point to each light as it is named.",
            responseMode: "pointing",
            supports: ["one light highlighted at a time", "time words printed under each picture"],
          },
          NON_VERBAL: {
            prompt: "The lights on the timeline glow one at a time, in order. Tap each light while it glows.",
            responseMode: "pointing",
            supports: ["tap-along highlighting in timeline order", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a real unlit candle, a battery lantern, and a flashlight in a row. Guide the learner to touch each object left to right while the screen shows its picture and says its time word.",
            responseMode: "manipulation",
            supports: ["real light-object kit", "hand-under-hand left-to-right guidance"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "ss-k-guided-01",
      title: "Pick the wondering question together",
      skillId: "c3.k2.D1.Q1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's practice picking a wondering question together. We are looking at the old photograph of the school. Which question could this photo help us answer?",
      difficulty: "intro",
      assetRefs: ["img-old-school-photo"],
      choices: [
        { id: "c1", label: "What did the school building look like long ago?", correct: true },
        { id: "c2", label: "Do I like pizza better than tacos?", correct: false },
        { id: "c3", label: "Which crayon in my box is my favorite?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which question is about the old school? Tap it.",
            responseMode: "selection",
            supports: ["choices read aloud one at a time", "photo stays beside the choices"],
          },
          NON_VERBAL: {
            prompt: "Tap the question card that matches the old school photo.",
            responseMode: "selection",
            supports: ["picture icons on each question card", "large answer targets"],
          },
        },
      },
    },
    {
      id: "ss-k-guided-02",
      title: "Find the long-ago light together",
      skillId: "c3.k2.D2.His.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's read the timeline together, starting from the left. Tap the light people used FIRST, long ago — before lanterns and before bulbs.",
      difficulty: "intro",
      assetRefs: ["img-lighting-timeline"],
      choices: [
        { id: "candle", label: "The candle", correct: true },
        { id: "lantern", label: "The oil lantern", correct: false },
        { id: "bulb", label: "The light bulb", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the long-ago light. One tap.",
            responseMode: "pointing",
            supports: ["timeline start marked with a green dot", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the first light on the timeline, at the very start of the arrow.",
            responseMode: "pointing",
            supports: ["large tap targets on each light", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer the unlit candle, battery lantern, and flashlight. Ask for the candle — the long-ago light — and accept a reach, sustained touch, or hand-over as the response.",
            responseMode: "manipulation",
            supports: ["real light-object kit", "reach-and-give observation protocol"],
          },
        },
      },
    },
    {
      id: "ss-k-guided-03",
      title: "Why is walking feet a rule?",
      skillId: "c3.k2.D2.Civ.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Our rules chart shows walking feet inside the classroom. Let's think together: WHY do we have the walking-feet rule?",
      difficulty: "core",
      assetRefs: ["img-rules-chart"],
      choices: [
        { id: "c1", label: "So nobody trips or crashes — it keeps bodies safe", correct: true },
        { id: "c2", label: "So recess can last longer", correct: false },
        { id: "c3", label: "Because running makes the floor dirty", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "ss-k-form-01",
      title: "Check: the light we use today",
      skillId: "c3.k2.D2.His.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Your turn, all by yourself. Look at the timeline of lights. Which light do we use TODAY?",
      difficulty: "core",
      assetRefs: ["img-lighting-timeline"],
      choices: [
        { id: "c1", label: "The light bulb", correct: true },
        { id: "c2", label: "The candle", correct: false },
        { id: "c3", label: "The oil lantern", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the light we use today — the one at the arrow end of the timeline.",
            responseMode: "selection",
            supports: ["timeline picture beside the choices", "large answer targets"],
          },
        },
      },
    },
    {
      id: "ss-k-form-02",
      title: "Check: say a classroom rule",
      skillId: "c3.k2.D2.Civ.1",
      type: "voice",
      phase: "formative_check",
      prompt: "Rules help everyone at school. Say ONE rule our class follows inside the classroom.",
      expectedAnswer:
        "walking feet|walk|use walking feet|raise your hand|hand up|kind hands|be kind|take turns|share|listen|clean up|quiet voice|line up|keep hands to yourself",
      difficulty: "core",
      assetRefs: ["img-rules-chart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say one rule. One or two words is great — like 'walk' or 'share'.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "rules-chart pictures as reminders"],
          },
        },
      },
    },
    {
      id: "ss-k-form-03",
      title: "Check: pick the best clue",
      skillId: "c3.k2.D3.Src.1",
      type: "tap",
      phase: "formative_check",
      prompt:
        "We want to find out what school was REALLY like long ago. Tap the best clue a historian could use.",
      difficulty: "core",
      assetRefs: ["img-old-school-photo"],
      choices: [
        { id: "photo", label: "An old photograph of a real classroom", correct: true },
        { id: "cartoon", label: "A cartoon about a robot school", correct: false },
        { id: "guess", label: "A guess from a friend", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the old photograph.",
            responseMode: "pointing",
            supports: ["large tap targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "ss-k-reteach-01",
      title: "Reteach: Grandma then and now",
      skillId: "c3.k2.D2.His.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try time words a new way — with a real person! This is Grandma. In the brown, faded photo, Grandma is a little girl. That was LONG AGO. In the bright photo, Grandma has gray hair. That is TODAY. The same person, two different times! Here is the trick: brown and faded usually means long ago; bright and new usually means today.",
      difficulty: "intro",
      assetRefs: ["img-grandma-then-now"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Brown photo: long ago. Bright photo: today. Point to long ago. Now point to today.",
            responseMode: "pointing",
            supports: ["photos highlighted as each is named", "time words printed under each photo"],
          },
          NON_VERBAL: {
            prompt: "The two photos light up one at a time with their time word. Tap each photo when it lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: bring one old family photo and one recent photo. Let the learner hold each while you say 'long ago' and 'today', and watch for looking or reaching toward the photo you name.",
            responseMode: "gesture",
            supports: ["real family photo pair", "look-and-reach observation protocol"],
          },
        },
      },
    },
    {
      id: "ss-k-reteach-02",
      title: "Reteach: the find-out test",
      skillId: "c3.k2.D1.Q1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Here is a trick for wondering questions: ask yourself, 'Can looking at the photo help me find out?' If yes, it is a wondering question for that photo. Try it with the old school photo. Which question can the photo help us find out?",
      difficulty: "core",
      assetRefs: ["img-old-school-photo"],
      choices: [
        { id: "c1", label: "How many windows did the schoolhouse have?", correct: true },
        { id: "c2", label: "What will I eat for lunch tomorrow?", correct: false },
        { id: "c3", label: "Why is purple the silliest color?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which question is about the photo? Tap it.",
            responseMode: "selection",
            supports: ["choices read aloud with picture icons", "photo enlarges on request"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "ss-k-ind-01",
      title: "Build the light timeline",
      skillId: "c3.k2.D2.His.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build the light timeline yourself! Drag the candle to FIRST, the oil lantern to NEXT, and the light bulb to TODAY.",
      difficulty: "core",
      assetRefs: ["img-lighting-timeline"],
      choices: [
        { id: "candle", label: "Candle", value: "slot-first" },
        { id: "lantern", label: "Oil lantern", value: "slot-next" },
        { id: "bulb", label: "Light bulb", value: "slot-today" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each light to its spot: first, next, today.",
            responseMode: "manipulation",
            supports: ["slots speak their time word on touch", "one light offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each light onto its matching timeline slot.",
            responseMode: "manipulation",
            supports: ["ghost outlines show where each light fits", "snap-to-slot assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay a left-to-right timeline strip on the table. Hand the learner the candle, lantern, and flashlight one at a time and invite placing each on the strip, guiding left to right.",
            responseMode: "manipulation",
            supports: ["table-top timeline strip and light-object kit", "hand-under-hand left-to-right guidance"],
          },
        },
      },
    },
    {
      id: "ss-k-ind-02",
      title: "The crossing guard's job",
      skillId: "c3.k2.D2.Civ.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Look at the three helpers. The crossing guard stands by the street holding a stop sign. What is the crossing guard's job in our community?",
      difficulty: "core",
      assetRefs: ["img-community-helpers"],
      choices: [
        { id: "c1", label: "Helping children cross the street safely", correct: true },
        { id: "c2", label: "Teaching children to read books", correct: false },
        { id: "c3", label: "Putting out fires with a hose", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the answer card that shows children crossing the street.",
            responseMode: "selection",
            supports: ["picture icons on each answer card", "large answer targets"],
          },
        },
      },
    },
    {
      id: "ss-k-ind-03",
      title: "Which clue shows the real past?",
      skillId: "c3.k2.D3.Src.1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "You are wondering what toys Grandma played with long ago. Tap the clue that shows the REAL past.",
      difficulty: "core",
      assetRefs: ["img-grandma-then-now"],
      choices: [
        { id: "bear", label: "Grandma's real teddy bear from when she was little", correct: true },
        { id: "drawing", label: "A drawing you made today of an old toy", correct: false },
        { id: "story", label: "A story you make up about toys", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the real old toy clue.",
            responseMode: "pointing",
            supports: ["choices read aloud", "one-word prompt audio"],
          },
        },
      },
    },
    {
      id: "ss-k-ind-04",
      title: "Grandma's writing tool",
      skillId: "c3.k2.D2.His.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Look at the two classrooms, long ago and today. Grandma went to school LONG AGO. Which writing tool did she probably use?",
      difficulty: "stretch",
      assetRefs: ["img-then-now-classroom"],
      choices: [
        { id: "c1", label: "A chalk slate", correct: true },
        { id: "c2", label: "A tablet computer", correct: false },
        { id: "c3", label: "A glowing video game", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the long-ago writing tool.",
            responseMode: "selection",
            supports: ["side-by-side pictures enlarged", "large answer targets"],
          },
        },
      },
    },
    {
      id: "ss-k-ind-05",
      title: "Ask your own wondering question",
      skillId: "c3.k2.D1.Q1",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Be the historian! Look at the long-ago classroom picture. Ask YOUR own wondering question about it out loud. Start with What, How, or Who.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-then-now-classroom"],
      rubric: {
        criteria: [
          {
            id: "question-form",
            description: "Produces an actual question about the pictured past",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Makes a statement or names objects instead of asking a question.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Asks a question with adult support or a sentence starter.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently asks a clear question that starts with a question word.",
              },
            ],
          },
          {
            id: "past-focus",
            description: "Question targets the long-ago picture, not the present",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Question is about self or today (lunch, recess, favorites).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Question relates to school in general but not to the long-ago picture.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Question asks about a specific detail of the long-ago classroom.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "ss-k-trans-01",
      title: "Rules live at home too",
      skillId: "c3.k2.D2.Civ.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Rules live at home too! At home, one rule might be: wash your hands before dinner. Why do families make rules like that one?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "Rules keep everyone healthy and safe — at home and at school", correct: true },
        { id: "c2", label: "Rules are just for stopping fun", correct: false },
        { id: "c3", label: "Dinner cannot start unless someone says a rule out loud", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: before a real meal or snack, walk through the family hand-washing rule together at the sink. Watch for the learner moving toward the sink or holding out hands when the rule is named.",
            responseMode: "gesture",
            supports: ["real home routine practice", "photo card of the hand-washing rule"],
          },
        },
      },
    },
    {
      id: "ss-k-trans-02",
      title: "History hunt at home",
      skillId: "c3.k2.D3.Src.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Go on a history hunt at home! Find one OLD thing — a photo of a grown-up as a child, an old coin, or an old toy. Say what you found and one thing it shows about long ago.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "source-choice",
            description: "Selects a genuinely old object or photo as the source",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses a new object, or cannot choose one." },
              { score: 2, label: "Developing", descriptor: "Chooses an old object with adult help." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently chooses a genuinely old object or photo from the home.",
              },
            ],
          },
          {
            id: "evidence-talk",
            description: "States something the source shows about the past",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names the object only, with no link to the past." },
              {
                score: 2,
                label: "Developing",
                descriptor: "States a fact about the object after adult prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States what the object shows about life long ago in their own words.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find one old thing at home. Say its name — one word is great.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "example photos of old objects"],
          },
          NON_VERBAL: {
            prompt:
              "Find one old thing at home. Show it to the camera, or point to it while your grown-up helps.",
            responseMode: "gesture",
            supports: ["show-or-point response accepted", "facilitator confirms the find"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "ss-k-summ-01",
      title: "Order the lights on the timeline",
      skillId: "c3.k2.D2.His.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know about timelines! Think about the lights people have used. Which order goes from LONG AGO to TODAY?",
      difficulty: "core",
      assetRefs: ["img-lighting-timeline"],
      choices: [
        { id: "c1", label: "Candle, then oil lantern, then light bulb", correct: true },
        { id: "c2", label: "Light bulb, then candle, then oil lantern", correct: false },
        { id: "c3", label: "Oil lantern, then light bulb, then candle", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "sequencing",
            description: "Orders past-to-present items on a timeline",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Places or picks items in a random order." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Orders the items correctly while leaning on the picture timeline.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Orders the items correctly without support and can point to first and last.",
              },
            ],
          },
          {
            id: "time-vocabulary",
            description: "Uses time-order words (first, next, today, long ago)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Uses no time words when talking about the order." },
              { score: 2, label: "Developing", descriptor: "Uses one time word after adult prompting." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Uses two or more time words correctly while explaining the order.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the picture strip whose lights go candle, then lantern, then bulb.",
            responseMode: "selection",
            supports: ["picture strips replace word answers", "large answer targets"],
          },
        },
      },
    },
    {
      id: "ss-k-summ-02",
      title: "Teach a rule to a new student",
      skillId: "c3.k2.D2.Civ.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "A brand-new student joins your class and does not know any rules yet. Which rule from our chart should you teach FIRST so bodies stay safe inside?",
      difficulty: "stretch",
      assetRefs: ["img-rules-chart"],
      choices: [
        { id: "c1", label: "Use walking feet inside the classroom", correct: true },
        { id: "c2", label: "Always pick the red crayon first", correct: false },
        { id: "c3", label: "Finish your snack the fastest", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "rule-selection",
            description: "Distinguishes a real safety rule from a preference",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses a preference or made-up rule." },
              { score: 2, label: "Developing", descriptor: "Chooses a real classroom rule after prompting." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently chooses the safety rule and names it as a rule.",
              },
            ],
          },
          {
            id: "purpose-reasoning",
            description: "Explains why the rule exists (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no reason, or says only 'because the teacher said'." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a reason connected to the classroom with adult support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains that the rule keeps people safe or keeps the class fair.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the rule that keeps bodies safe.",
            responseMode: "selection",
            supports: ["rules read aloud with chart pictures", "one-word prompt audio"],
          },
        },
      },
    },
    {
      id: "ss-k-summ-03",
      title: "Draw then and now",
      skillId: "c3.k2.D4.Com.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Teach someone what you learned! Draw a THEN-AND-NOW picture: on one side, draw school long ago; on the other side, draw school today. Show at least one thing that changed.",
      difficulty: "stretch",
      assetRefs: ["img-then-now-classroom"],
      rubric: {
        criteria: [
          {
            id: "then-now-content",
            description: "Drawing shows a past detail and a present detail",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drawing shows only one time, or the details do not match past and present.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Drawing shows both times, but the change is unclear or heavily coached.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Drawing clearly shows one thing long ago and how the same thing looks today.",
              },
            ],
          },
          {
            id: "communication",
            description: "Work communicates the learning to another person",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot tell or show what the drawing teaches." },
              { score: 2, label: "Developing", descriptor: "Explains the drawing with adult prompting." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently tells or shows what changed from then to now.",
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
              "Build the then-and-now picture with stickers: drag long-ago stickers to one side of the canvas and today stickers to the other side.",
            responseMode: "manipulation",
            supports: ["then/now sticker palette replaces freehand drawing", "snap-to-side assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a sorting mat with an old-photo side and a new-photo side, plus real object cards (slate and tablet, candle and flashlight). Invite the learner to place each card on a side; photograph the finished mat as the work sample.",
            responseMode: "manipulation",
            supports: ["real object-card sorting mat", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const socialStudiesKFall2026: ContentPack = sealAuthoredPack(draft, {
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
    "Version 2.0.0: replaces the 5-activity remediation stub with a complete 'Then and Now' C3 inquiry arc — direct instruction on wondering questions and timeline words, guided and independent practice with formative checks, reteaching through a family-photo representation, home-transfer source hunts, and summative evidence including a rubric-scored then-and-now drawing. Adds explicit five-level adaptations with authored low-communication variants and six checksum-verified inline-SVG sources (timeline, primary-source photos, rules chart, community helpers).",
});
