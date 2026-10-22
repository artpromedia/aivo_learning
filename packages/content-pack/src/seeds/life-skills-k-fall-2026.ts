/**
 * Life Skills, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the
 * `cec-life-skills-k-5` graph: following daily routines
 * (life-skills.K.independence) and practicing personal safety
 * (life-skills.1.independence). The arc teaches two real routines with
 * task-analysis steps — hand washing and packing a school backpack —
 * alongside first/then sequencing and safe-choice/trusted-adult skills:
 * direct instruction → guided practice → independent practice with
 * formative checks → reteaching with new representations → transfer to
 * home and community → summative evidence scored on accuracy AND
 * independence level (full physical prompt → gesture prompt → independent).
 *
 * PRE_SYMBOLIC support is central, not bolted on: object schedules,
 * first/then boards, and hand-under-hand practice at a real sink appear
 * throughout, because these learners are the core audience for early
 * life-skills routines.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const HANDWASH_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 100'><g font-family='sans-serif' font-size='8' text-anchor='middle'><rect x='4' y='4' width='70' height='80' rx='6' fill='#eef6ff' stroke='#369' stroke-width='2'/><path d='M24 26 h18 v8 h-8 v6' fill='none' stroke='#369' stroke-width='3'/><path d='M34 44 q-2 8 0 12 M30 46 q-1 6 0 9 M38 46 q1 6 0 9' stroke='#5af' stroke-width='2' fill='none'/><text x='39' y='76'>1. Water on</text><rect x='84' y='4' width='70' height='80' rx='6' fill='#fef6ea' stroke='#a70' stroke-width='2'/><rect x='106' y='22' width='16' height='24' rx='3' fill='#fc6' stroke='#a70'/><rect x='110' y='16' width='8' height='7' fill='#a70'/><ellipse cx='134' cy='44' rx='5' ry='3' fill='#fda'/><text x='119' y='76'>2. Soap</text><rect x='164' y='4' width='70' height='80' rx='6' fill='#f2fbee' stroke='#470' stroke-width='2'/><ellipse cx='190' cy='34' rx='11' ry='7' fill='#fc9' stroke='#963'/><ellipse cx='206' cy='38' rx='11' ry='7' fill='#fc9' stroke='#963'/><circle cx='186' cy='22' r='4' fill='none' stroke='#7bd'/><circle cx='200' cy='18' r='3' fill='none' stroke='#7bd'/><circle cx='212' cy='24' r='4' fill='none' stroke='#7bd'/><text x='199' y='76'>3. Scrub, bubbles</text><rect x='244' y='4' width='70' height='80' rx='6' fill='#fdf0f4' stroke='#a07' stroke-width='2'/><rect x='262' y='18' width='34' height='30' rx='3' fill='#fff' stroke='#a07' stroke-width='2'/><line x1='262' y1='28' x2='296' y2='28' stroke='#a07'/><line x1='262' y1='38' x2='296' y2='38' stroke='#a07'/><text x='279' y='76'>4. Dry hands</text></g></svg>`;
const BACKPACK_ITEMS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><path d='M40 40 q0 -18 25 -18 q25 0 25 18 v50 q0 8 -8 8 h-34 q-8 0 -8 -8 z' fill='#e66' stroke='#922' stroke-width='2'/><rect x='52' y='58' width='26' height='22' rx='4' fill='#fbb' stroke='#922'/><path d='M52 22 q13 -14 26 0' fill='none' stroke='#922' stroke-width='3'/><text x='65' y='106' font-size='8' text-anchor='middle' font-family='sans-serif'>Backpack</text><rect x='120' y='24' width='40' height='24' rx='4' fill='#6b6' stroke='#252' stroke-width='2'/><line x1='120' y1='32' x2='160' y2='32' stroke='#252'/><text x='140' y='60' font-size='8' text-anchor='middle' font-family='sans-serif'>Lunchbox</text><rect x='180' y='20' width='30' height='38' rx='2' fill='#7ae' stroke='#247' stroke-width='2'/><line x1='185' y1='30' x2='205' y2='30' stroke='#fff' stroke-width='2'/><line x1='185' y1='38' x2='205' y2='38' stroke='#fff' stroke-width='2'/><text x='195' y='70' font-size='8' text-anchor='middle' font-family='sans-serif'>Folder</text><rect x='226' y='22' width='14' height='34' rx='6' fill='#9cf' stroke='#369' stroke-width='2'/><rect x='229' y='16' width='8' height='7' fill='#369'/><text x='233' y='70' font-size='8' text-anchor='middle' font-family='sans-serif'>Bottle</text></svg>`;
const FIRST_THEN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><rect x='6' y='6' width='115' height='98' rx='8' fill='#fffbe6' stroke='#a70' stroke-width='3'/><text x='63' y='26' font-size='13' text-anchor='middle' font-family='sans-serif' font-weight='bold'>FIRST</text><ellipse cx='50' cy='58' rx='12' ry='8' fill='#fc9' stroke='#963'/><ellipse cx='70' cy='62' rx='12' ry='8' fill='#fc9' stroke='#963'/><circle cx='48' cy='44' r='4' fill='none' stroke='#7bd'/><circle cx='66' cy='40' r='3' fill='none' stroke='#7bd'/><text x='63' y='92' font-size='10' text-anchor='middle' font-family='sans-serif'>wash hands</text><rect x='139' y='6' width='115' height='98' rx='8' fill='#eefaf0' stroke='#470' stroke-width='3'/><text x='196' y='26' font-size='13' text-anchor='middle' font-family='sans-serif' font-weight='bold'>THEN</text><circle cx='196' cy='58' r='16' fill='#fda' stroke='#a70' stroke-width='2'/><path d='M188 52 a10 10 0 0 1 16 0' fill='none' stroke='#a70'/><circle cx='191' cy='58' r='2' fill='#a70'/><circle cx='201' cy='58' r='2' fill='#a70'/><text x='196' y='92' font-size='10' text-anchor='middle' font-family='sans-serif'>snack</text><polygon points='124,50 136,55 124,60' fill='#555'/></svg>`;
const MORNING_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 100'><g font-family='sans-serif' font-size='8' text-anchor='middle'><rect x='4' y='4' width='70' height='80' rx='6' fill='#f3eefc' stroke='#749' stroke-width='2'/><path d='M27 22 h24 l-4 14 h-16 z' fill='#b9e' stroke='#749'/><rect x='31' y='36' width='16' height='20' fill='#b9e' stroke='#749'/><text x='39' y='74'>Get dressed</text><rect x='84' y='4' width='70' height='80' rx='6' fill='#fef6ea' stroke='#a70' stroke-width='2'/><ellipse cx='119' cy='36' rx='20' ry='9' fill='#fff' stroke='#a70' stroke-width='2'/><ellipse cx='119' cy='33' rx='12' ry='4' fill='#fda'/><line x1='95' y1='46' x2='143' y2='46' stroke='#a70'/><text x='119' y='74'>Eat breakfast</text><rect x='164' y='4' width='70' height='80' rx='6' fill='#eef6ff' stroke='#369' stroke-width='2'/><rect x='192' y='20' width='7' height='26' rx='3' fill='#9cf' stroke='#369'/><ellipse cx='195' cy='16' rx='9' ry='5' fill='#fff' stroke='#369'/><line x1='189' y1='14' x2='201' y2='14' stroke='#369'/><text x='199' y='74'>Brush teeth</text><rect x='244' y='4' width='70' height='80' rx='6' fill='#fdeef0' stroke='#922' stroke-width='2'/><path d='M266 34 q0 -10 13 -10 q13 0 13 10 v24 q0 5 -5 5 h-16 q-5 0 -5 -5 z' fill='#e66' stroke='#922'/><text x='279' y='74'>Backpack on</text></g></svg>`;
const CROSSING_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 110'><rect x='0' y='70' width='240' height='40' fill='#ccc'/><g fill='#fff'><rect x='20' y='76' width='22' height='28'/><rect x='60' y='76' width='22' height='28'/><rect x='100' y='76' width='22' height='28'/><rect x='140' y='76' width='22' height='28'/><rect x='180' y='76' width='22' height='28'/></g><rect x='196' y='8' width='22' height='46' rx='4' fill='#333'/><circle cx='207' cy='20' r='8' fill='#e33'/><path d='M203 34 h8 v6 h-3 v8 h-4 v-8 h-3 z' fill='#fb0' transform='translate(0,2)'/><circle cx='60' cy='26' r='9' fill='#fc9' stroke='#963'/><line x1='60' y1='35' x2='60' y2='62' stroke='#963' stroke-width='3'/><line x1='60' y1='44' x2='76' y2='50' stroke='#963' stroke-width='3'/><circle cx='86' cy='38' r='7' fill='#fc9' stroke='#963'/><line x1='86' y1='45' x2='86' y2='64' stroke='#963' stroke-width='3'/><line x1='86' y1='52' x2='76' y2='50' stroke='#963' stroke-width='3'/><text x='73' y='16' font-size='9' text-anchor='middle' font-family='sans-serif'>Hold hands, wait for the light</text></svg>`;
const OBJECT_SCHEDULE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 90'><rect x='2' y='10' width='296' height='70' rx='8' fill='#f7f3ea' stroke='#875' stroke-width='3'/><g font-family='sans-serif' font-size='8' text-anchor='middle'><rect x='16' y='22' width='80' height='44' rx='6' fill='#fff' stroke='#875' stroke-width='2'/><ellipse cx='56' cy='40' rx='14' ry='8' fill='#fff' stroke='#a70' stroke-width='2'/><ellipse cx='56' cy='37' rx='8' ry='3' fill='#fda'/><text x='56' y='60'>cup = snack time</text><rect x='110' y='22' width='80' height='44' rx='6' fill='#fff' stroke='#875' stroke-width='2'/><rect x='146' y='28' width='6' height='20' rx='3' fill='#9cf' stroke='#369'/><ellipse cx='149' cy='26' rx='7' ry='4' fill='#fff' stroke='#369'/><text x='150' y='60'>brush = teeth time</text><rect x='204' y='22' width='80' height='44' rx='6' fill='#fff' stroke='#875' stroke-width='2'/><path d='M228 44 q0 -6 8 -6 h10 q8 0 8 6 l-2 6 h-22 z' fill='#b86' stroke='#642'/><text x='244' y='60'>shoe = going out</text></g></svg>`;
const SINK_SCENE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 110'><rect x='30' y='60' width='140' height='16' rx='8' fill='#dde' stroke='#88a' stroke-width='2'/><ellipse cx='100' cy='68' rx='44' ry='9' fill='#fff' stroke='#88a' stroke-width='2'/><path d='M76 34 h16 v10 h-8 v8' fill='none' stroke='#88a' stroke-width='4'/><path d='M84 54 q-2 8 0 10 M80 55 q-1 6 0 8 M88 55 q1 6 0 8' stroke='#5af' stroke-width='2' fill='none'/><rect x='120' y='36' width='13' height='18' rx='3' fill='#fc6' stroke='#a70' stroke-width='2'/><rect x='123' y='31' width='7' height='6' fill='#a70'/><rect x='146' y='30' width='26' height='22' rx='3' fill='#fff' stroke='#a07' stroke-width='2'/><line x1='146' y1='37' x2='172' y2='37' stroke='#a07'/><text x='100' y='96' font-size='9' text-anchor='middle' font-family='sans-serif'>Sink with soap and towel ready</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "life-skills-k-fall-2026",
  title: "Life Skills · Kindergarten · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "life_skills",
  gradeBand: "K",
  skillGraphRefs: ["cec-life-skills-k-5"],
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
        "Routine steps are shown as picture cards with short spoken prompts; learners respond by tapping, dragging step cards into order, or telling the routine in their own words.",
      supports: ["picture card for every routine step", "read-aloud prompt audio"],
      responseModes: ["selection", "verbal", "manipulation"],
    },
    SUPPORTED: {
      description:
        "One routine step is presented at a time with a modeled demonstration before each try; choice sets stay at two or three, and every correct step is celebrated before the next appears.",
      supports: [
        "video-model of each step before the learner tries",
        "reduced choice sets",
        "step-by-step praise and pacing",
      ],
      responseModes: ["selection", "pointing", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Routine talk is reduced to single words ('soap', 'dry', 'stop'); learners answer by naming one step, pointing to the next picture card, or finishing a spoken sequence with one word.",
      supports: ["single-word answer stems", "step cards that speak their name on touch"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every routine item is answerable by tapping the next step card, dragging cards onto a strip, or pointing at the real object; first/then boards carry the expectations without any speech.",
      supports: ["first/then board rendered beside every task", "drag-to-order step strips with snap assistance"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Routines are practiced with real objects and hand-under-hand support: an object schedule (cup, toothbrush, shoe) announces each routine, the facilitator guides the learner's hands at a real sink or backpack, and evidence is the learner's participation — reaching, grasping, tolerating, or completing a step as support fades.",
      supports: [
        "object schedule kit (cup, toothbrush, shoe, soap)",
        "hand-under-hand guidance with planned fading",
        "first/then board with real objects velcroed on",
      ],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-handwash-steps",
      kind: "inline_svg",
      src: HANDWASH_STEPS_SVG,
      alt: "Four hand-washing step cards in order: 1 water on at the faucet, 2 soap from the pump bottle, 3 scrubbing hands with bubbles, 4 drying hands on a towel.",
    },
    {
      id: "img-backpack-items",
      kind: "inline_svg",
      src: BACKPACK_ITEMS_SVG,
      alt: "A red backpack next to the things that go inside it: a green lunchbox, a blue folder, and a water bottle.",
    },
    {
      id: "img-first-then",
      kind: "inline_svg",
      src: FIRST_THEN_SVG,
      alt: "A first/then board: the FIRST box shows hands with bubbles for washing hands, an arrow points to the THEN box showing a snack cookie.",
    },
    {
      id: "img-morning-cards",
      kind: "inline_svg",
      src: MORNING_CARDS_SVG,
      alt: "Four morning routine picture cards: get dressed, eat breakfast, brush teeth, and put the backpack on.",
    },
    {
      id: "img-crossing",
      kind: "inline_svg",
      src: CROSSING_SVG,
      alt: "A child holding a grown-up's hand at a crosswalk while the signal shows a red hand, with the caption 'hold hands, wait for the light'.",
    },
    {
      id: "img-object-schedule",
      kind: "inline_svg",
      src: OBJECT_SCHEDULE_SVG,
      alt: "An object schedule strip with three real-object cards: a cup means snack time, a toothbrush means teeth time, and a shoe means going out.",
    },
    {
      id: "img-sink-scene",
      kind: "inline_svg",
      src: SINK_SCENE_SVG,
      alt: "A bathroom sink with running water, a soap pump, and a towel ready to use.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "life-k-inst-01",
      title: "How we wash hands: four steps",
      skillId: "life-skills.K.independence",
      type: "narration",
      phase: "instruction",
      prompt:
        "Washing hands has four steps, and they always go in the same order. Step one: turn the water on and get your hands wet. Step two: push the soap pump one time. Step three: scrub, scrub, scrub until you see bubbles — count to ten while you scrub the front, the back, and between your fingers. Step four: rinse and dry your hands on the towel. Watch each card light up as we do the steps together.",
      difficulty: "intro",
      assetRefs: ["img-handwash-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four steps. Water. Soap. Scrub. Dry. Point to each card as you hear its word.",
            responseMode: "pointing",
            supports: ["one word per step", "cards light up one at a time"],
          },
          NON_VERBAL: {
            prompt: "Watch the step cards light up in order. Tap each card when it lights up.",
            responseMode: "pointing",
            supports: ["tap-along card highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: take the learner to a real sink. Place the soap pump in reach as the object cue for washing. Guide hand-under-hand through water, soap, scrub, dry — narrating one word per step — and let the learner feel the water and bubbles before each new step.",
            responseMode: "manipulation",
            supports: ["real sink with soap-pump object cue", "hand-under-hand guidance with one-word narration"],
          },
        },
      },
    },
    {
      id: "life-k-inst-02",
      title: "First, then: how our board works",
      skillId: "life-skills.K.independence",
      type: "narration",
      phase: "instruction",
      prompt:
        "This is a first/then board, and it tells us what is happening now and what comes next. The FIRST box shows what we do now: wash hands. The THEN box shows what comes after: snack! First wash hands, then snack. When the first thing is done, we move its picture off the board — and the then thing begins. The board keeps its promise every time.",
      difficulty: "intro",
      assetRefs: ["img-first-then"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "First: wash. Then: snack. Point to FIRST. Now point to THEN.",
            responseMode: "pointing",
            supports: ["board boxes speak on touch", "two-word script"],
          },
          NON_VERBAL: {
            prompt: "Tap the FIRST box. Watch it finish. Now tap the THEN box to start snack.",
            responseMode: "pointing",
            supports: ["boxes enlarge when tappable", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use the physical first/then board with a real soap pump velcroed to FIRST and a real cracker cup on THEN. Guide the learner to touch the soap, do a quick hand wash together, then immediately hand over the snack so the board's promise is felt, not just seen.",
            responseMode: "manipulation",
            supports: ["first/then board with real objects attached", "immediate delivery of the THEN item"],
          },
        },
      },
    },
    {
      id: "life-k-inst-03",
      title: "Safe choice, trusted grown-up",
      skillId: "life-skills.1.independence",
      type: "narration",
      phase: "instruction",
      prompt:
        "Some things are for grown-ups to handle, and knowing that IS the safe choice. Hot stove? Stay back and tell a grown-up. Busy street? Stop at the edge, hold a grown-up's hand, and wait for the walk light. Something spilled and broken? Don't touch — go get help. Your trusted grown-ups are people like your teacher, your family, and the school nurse. Safe choice means: stop, stay back, tell a trusted grown-up.",
      difficulty: "intro",
      assetRefs: ["img-crossing"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hot? Stop. Street? Stop, hold hands. Broken? Get help. Say 'stop' with me.",
            responseMode: "single_word",
            supports: ["one safety word per picture", "stop-hand gesture modeled with the word"],
          },
          NON_VERBAL: {
            prompt: "When the danger picture appears, tap the big STOP hand. Then tap the grown-up.",
            responseMode: "pointing",
            supports: ["large STOP-hand tap target", "grown-up figure highlighted after each stop"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: practice the stopping routine in the hallway. Walk together holding hands; when you say 'stop' and show a flat-hand cue, gently stop together. Praise any pause, lean-back, or hand-squeeze the learner gives at the cue.",
            responseMode: "gesture",
            supports: ["hand-holding walk-and-stop routine", "flat-hand visual cue paired with the spoken word"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "life-k-guided-01",
      title: "Put the washing steps in order",
      skillId: "life-skills.K.independence",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "The hand-washing cards got mixed up! Let's fix them together. Drag each card to its place on the strip: what do we do first, next, next, and last?",
      difficulty: "intro",
      assetRefs: ["img-handwash-steps"],
      choices: [
        { id: "water", label: "Water on", value: "slot-1" },
        { id: "soap", label: "Soap", value: "slot-2" },
        { id: "scrub", label: "Scrub with bubbles", value: "slot-3" },
        { id: "dry", label: "Dry hands", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Fix the cards. Water, soap, scrub, dry — drag each one to its spot.",
            responseMode: "manipulation",
            supports: ["cards speak one word on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag the step cards onto the strip in order. The strip shows a shadow of each card.",
            responseMode: "manipulation",
            supports: ["shadow outlines on the strip", "snap-to-slot assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner real objects one at a time — soap pump, then towel — at the sink. Guide the learner to use each object in order, hand-under-hand, and pause before the towel to see if the learner reaches for it on their own.",
            responseMode: "manipulation",
            supports: ["real soap and towel as sequence objects", "pause-and-wait probe before the last step"],
          },
        },
      },
    },
    {
      id: "life-k-guided-02",
      title: "Pack the backpack together",
      skillId: "life-skills.K.independence",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "It's almost time for school! Look at the table. Tap everything that goes INSIDE your backpack for school today.",
      difficulty: "core",
      assetRefs: ["img-backpack-items"],
      choices: [
        { id: "lunch", label: "Lunchbox", correct: true },
        { id: "folder", label: "Folder", correct: true },
        { id: "bottle", label: "Water bottle", correct: true },
        { id: "pillow", label: "Your bed pillow", correct: false },
        { id: "remote", label: "The TV remote", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "School things go in. Tap lunchbox. Tap folder. Tap bottle.",
            responseMode: "pointing",
            supports: ["items named one at a time", "wrong items shake and stay put"],
          },
          NON_VERBAL: {
            prompt: "Tap each thing that belongs in the backpack. Tapped items zip inside.",
            responseMode: "selection",
            supports: ["items animate into the backpack when tapped", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "life-k-guided-03",
      title: "The red hand at the crosswalk",
      skillId: "life-skills.1.independence",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "You and your grown-up reach the crosswalk, and the signal shows a red hand. Let's decide together: what do we do?",
      difficulty: "core",
      assetRefs: ["img-crossing"],
      choices: [
        { id: "wait", label: "Stop, hold hands, and wait for the walk light", correct: true },
        { id: "run", label: "Run across fast before cars come", correct: false },
        { id: "letgo", label: "Let go of hands and step into the street", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Red hand is up. Tap the picture that shows the safe thing to do.",
            responseMode: "selection",
            supports: ["picture answer choices instead of sentences", "red hand pulses as the cue"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "life-k-form-01",
      title: "Check: what comes after soap?",
      skillId: "life-skills.K.independence",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Your hands are wet and you just pushed the soap pump. What do you do next?",
      difficulty: "core",
      assetRefs: ["img-handwash-steps"],
      choices: [
        { id: "scrub", label: "Scrub until you see bubbles", correct: true },
        { id: "dry", label: "Dry your hands on the towel right away", correct: false },
        { id: "off", label: "Turn the water off and walk away", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Soap is on. What's next? Say it or tap it: scrub, dry, or done?",
            responseMode: "single_word",
            supports: ["one-word choices", "step cards shown as the answers"],
          },
          NON_VERBAL: {
            prompt: "Soap card is done. Tap the card that comes next.",
            responseMode: "selection",
            supports: ["step cards as tap targets", "finished steps fade out"],
          },
        },
      },
    },
    {
      id: "life-k-form-02",
      title: "Check: read the first/then board",
      skillId: "life-skills.K.independence",
      type: "tap",
      phase: "formative_check",
      prompt: "The board says: FIRST wash hands, THEN snack. Tap the picture of what we do FIRST.",
      difficulty: "core",
      assetRefs: ["img-first-then"],
      choices: [
        { id: "wash", label: "Wash hands", correct: true },
        { id: "snack", label: "Eat the snack", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "First? Tap it.",
            responseMode: "pointing",
            supports: ["single-word prompt audio", "FIRST box glows gently"],
          },
          NON_VERBAL: {
            prompt: "Tap the FIRST picture on the board.",
            responseMode: "pointing",
            supports: ["large picture targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up the real first/then board with the soap object on FIRST and the snack cup on THEN. Ask 'what's first?' and wait. Accept the learner reaching for, touching, or looking at the soap as the answer; then head to the sink together.",
            responseMode: "eye_gaze",
            supports: ["real-object first/then board", "reach-or-gaze accepted as the response"],
          },
        },
      },
    },
    {
      id: "life-k-form-03",
      title: "Check: who can help you?",
      skillId: "life-skills.1.independence",
      type: "voice",
      phase: "formative_check",
      prompt:
        "You spilled juice all over the floor at school and it's too big to clean alone. Say the name or the job of a grown-up you would tell.",
      expectedAnswer: "teacher|my teacher|the teacher|nurse|the nurse|principal|helper|mom|dad|grandma|grandpa",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Big spill! Who helps? Say one word — teacher? nurse?",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "photos of school helpers shown as hints"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "life-k-reteach-01",
      title: "Reteach: the scrubby bubble song",
      skillId: "life-skills.K.independence",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's learn the washing steps a new way — with a song! Sing with me while we scrub: 'Bubbles on the front, bubbles on the back, bubbles in between, and now we're on track!' Sing it two times through — that's exactly how long good scrubbing takes. When the song ends, it's rinse and towel time. The song remembers the steps FOR you.",
      difficulty: "intro",
      assetRefs: ["img-sink-scene"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sing the bubble song with humming or claps. Clap when the song says 'track!'",
            responseMode: "gesture",
            supports: ["hum-or-clap participation accepted", "song plays with bouncing-ball words"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at the real sink, sing the bubble song slowly while guiding the learner's hands through the scrub — front, back, between. Let the song's rhythm set the pace, and fade your hands on the second verse to feel whether the learner keeps scrubbing.",
            responseMode: "manipulation",
            supports: ["song-paced hand-under-hand scrubbing", "support fading on the repeat verse"],
          },
        },
      },
    },
    {
      id: "life-k-reteach-02",
      title: "Reteach: objects that tell the schedule",
      skillId: "life-skills.K.independence",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here is another way to know what's next — objects that talk without words! On our schedule strip, the cup means snack time is next. The toothbrush means teeth time. The shoe means we're going outside. When you hold the object, you know the plan. Touch the cup... snack is coming. Objects keep the promise, just like the board.",
      difficulty: "intro",
      assetRefs: ["img-object-schedule"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Cup means snack. Brush means teeth. Shoe means outside. Tap the object when its routine is named.",
            responseMode: "pointing",
            supports: ["object cards enlarge on their turn", "routine photo appears after each tap"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner the real cup right before snack, the real toothbrush right before brushing, the real shoe right before going out — every time, all week. Give the object, say one word, wait, then start the routine so the object becomes the signal.",
            responseMode: "manipulation",
            supports: ["consistent object-then-routine pairing across the week", "one-word label with each object handoff"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "life-k-ind-01",
      title: "Order your morning all by yourself",
      skillId: "life-skills.K.independence",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Now it's your turn, no hints! Drag the four morning cards into the order you do them: getting dressed, breakfast, teeth, backpack.",
      difficulty: "core",
      assetRefs: ["img-morning-cards"],
      choices: [
        { id: "dress", label: "Get dressed", value: "slot-1" },
        { id: "breakfast", label: "Eat breakfast", value: "slot-2" },
        { id: "teeth", label: "Brush teeth", value: "slot-3" },
        { id: "pack", label: "Backpack on", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the morning cards onto the strip in order, first to last.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "cards chime softly when placed"],
          },
        },
      },
    },
    {
      id: "life-k-ind-02",
      title: "Muddy hands at the sink",
      skillId: "life-skills.K.independence",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You come in from the playground with muddy hands. You're standing at the sink. What is the very FIRST thing you do?",
      difficulty: "core",
      assetRefs: ["img-sink-scene"],
      choices: [
        { id: "water", label: "Turn the water on and get your hands wet", correct: true },
        { id: "towel", label: "Grab the towel and wipe the mud on it", correct: false },
        { id: "shirt", label: "Wipe your hands on your shirt", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Muddy hands. First thing? Say it or tap it: water, towel, or shirt?",
            responseMode: "single_word",
            supports: ["one-word choices", "sink picture with each choice highlighted"],
          },
        },
      },
    },
    {
      id: "life-k-ind-03",
      title: "Lost at the store",
      skillId: "life-skills.1.independence",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You are at the grocery store and suddenly you can't see your grown-up anywhere. What is the safe choice?",
      difficulty: "stretch",
      choices: [
        { id: "stay", label: "Stay right where you are and tell a store worker with a name tag", correct: true },
        { id: "parking", label: "Walk out to the parking lot to look for the car", correct: false },
        { id: "hide", label: "Hide somewhere quiet so nobody sees you", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "You can't see your grown-up. Tap the safe picture: stay and show a worker your help card.",
            responseMode: "selection",
            supports: ["picture choices with a help-card option", "store-worker name tag circled"],
          },
        },
      },
    },
    {
      id: "life-k-ind-04",
      title: "Say the washing steps",
      skillId: "life-skills.K.independence",
      type: "voice",
      phase: "independent_practice",
      prompt: "Tell me the four hand-washing steps in order, all by yourself.",
      expectedAnswer:
        "water soap scrub dry|water on soap scrub dry|wet soap scrub dry|turn on the water soap scrub dry",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say the four steps, one word each: water... soap... scrub... dry.",
            responseMode: "single_word",
            supports: ["one word per step accepted with pauses", "step cards appear as each word is said"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "life-k-trans-01",
      title: "Dinner at grandma's house",
      skillId: "life-skills.K.independence",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You're at grandma's house and you were just petting her dog. Grandma calls, 'Dinner is ready!' What do you do FIRST?",
      difficulty: "stretch",
      choices: [
        { id: "wash", label: "Go wash your hands, then come to the table", correct: true },
        { id: "sit", label: "Sit down and start eating right away", correct: false },
        { id: "pants", label: "Wipe your hands on your pants — that counts", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at home before any meal, hand the learner the soap pump — the same object cue from school — and walk to the sink together. The routine transfers when the familiar object starts the familiar steps in the new place.",
            responseMode: "manipulation",
            supports: ["same soap-pump object cue used at home", "family coached on the wash-then-eat routine"],
          },
        },
      },
    },
    {
      id: "life-k-trans-02",
      title: "The ball rolls toward the street",
      skillId: "life-skills.1.independence",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You're playing at the park and your ball rolls toward the street. It's rolling away fast! What is the safe choice?",
      difficulty: "stretch",
      assetRefs: ["img-crossing"],
      choices: [
        { id: "adult", label: "Stop at the grass edge and ask your grown-up to get it", correct: true },
        { id: "chase", label: "Chase it into the street as fast as you can", correct: false },
        { id: "quick", label: "Cross without looking — the ball is close", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ball goes to the street. You say... 'STOP'. Then point to your grown-up. Show me.",
            responseMode: "single_word",
            supports: ["stop word plus pointing accepted", "grown-up figure large in the scene"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "life-k-summ-01",
      title: "Show the whole hand wash",
      skillId: "life-skills.K.independence",
      type: "drag_drop",
      phase: "summative",
      evidenceClaim: { demand: "reconstruction", note: "The prompt states the routine in order: evidences following the stated hand-washing routine and leaving out the distractor card, not independent recall of the sequence." },
      prompt:
        "Time to show everything you learned! Here are five cards — one extra sneaked in. Build the hand-washing strip in order: water on, soap, scrub with bubbles, dry hands. Leave the card that doesn't belong off the strip.",
      difficulty: "core",
      assetRefs: ["img-handwash-steps", "img-sink-scene"],
      choices: [
        { id: "water", label: "Water on", value: "slot-1" },
        { id: "soap", label: "Soap", value: "slot-2" },
        { id: "scrub", label: "Scrub with bubbles", value: "slot-3" },
        { id: "dry", label: "Dry hands", value: "slot-4" },
        { id: "toy", label: "Play with a toy truck", value: "off-strip" },
      ],
      rubric: {
        criteria: [
          {
            id: "sequence-accuracy",
            description: "Places the four routine steps in the correct order and excludes the non-step",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Two or more steps out of order, or the non-step card placed on the strip.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One ordering error or one self-corrected placement; non-step excluded.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All four steps ordered correctly on the first attempt; non-step left off.",
              },
            ],
          },
          {
            id: "independence-level",
            description: "Level of prompting needed to complete the sequence (task-analysis independence scale)",
            levels: [
              {
                score: 1,
                label: "Full physical prompt",
                descriptor: "Adult guides the learner's hand to place most cards (hand-over-hand).",
              },
              {
                score: 2,
                label: "Gesture prompt",
                descriptor: "Learner places cards after an adult points to or taps near the next card.",
              },
              {
                score: 3,
                label: "Verbal reminder",
                descriptor: "Learner places cards after a spoken hint like 'what's next?' with no pointing.",
              },
              {
                score: 4,
                label: "Independent",
                descriptor: "Learner completes the whole sequence with no prompts of any kind.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Build the washing strip: drag the four real steps in order. Leave the toy card off.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "cards read aloud with captions on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at the real sink, present the routine start-to-finish and record the learner's step-by-step participation on the independence scale — note for each step whether it needed full physical, gesture, or no support. Celebrate every step the learner starts on their own.",
            responseMode: "manipulation",
            supports: ["real-sink observation protocol per step", "independence-level recording sheet for the portfolio"],
          },
        },
      },
    },
    {
      id: "life-k-summ-02",
      title: "The safe-choice quiz",
      skillId: "life-skills.1.independence",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last safety question! You find a lighter on the floor of the living room. Nobody else has seen it. What is the safe choice?",
      difficulty: "stretch",
      choices: [
        { id: "tell", label: "Leave it where it is and tell a grown-up right away", correct: true },
        { id: "try", label: "Try clicking it one time to see the flame", correct: false },
        { id: "pocket", label: "Put it in your pocket to play with later", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "safe-choice",
            description: "Identifies the stay-back-and-tell response for a dangerous found object",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses to handle or keep the dangerous object.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the safe response after a reminder of the 'stop, stay back, tell' rule.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently chooses to leave the object and tell a grown-up.",
              },
            ],
          },
          {
            id: "reasoning",
            description: "Explains why the object is a grown-up's job (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason given, or says it looked fun." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says it is 'not safe' or 'hot' when asked why.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States that fire things can hurt you and grown-ups handle them.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "A lighter is on the floor. Tap the safe picture: leave it and get a grown-up.",
            responseMode: "selection",
            supports: ["picture answer choices", "grown-up figure highlighted in the correct choice"],
          },
        },
      },
    },
    {
      id: "life-k-summ-03",
      title: "Tell me your getting-ready story",
      skillId: "life-skills.K.independence",
      type: "voice",
      phase: "summative",
      prompt:
        "Tell me how you get ready for school in the morning — at least three things, in the order you really do them.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "routine-steps",
            description: "Names at least three real routine steps in a workable order",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names fewer than two steps, or steps unrelated to getting ready.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names two or three steps but the order would not work (backpack before dressed).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names three or more real steps in an order that would actually work.",
              },
            ],
          },
          {
            id: "sequence-words",
            description: "Uses order words to connect the steps",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Lists steps with no connecting words." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses 'and then' or 'next' at least once, with prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously uses first/next/then/last to link the steps.",
              },
            ],
          },
          {
            id: "independence-level",
            description: "Prompting needed to produce the routine account",
            levels: [
              {
                score: 1,
                label: "Full prompt",
                descriptor: "Adult names each step and the learner confirms or repeats.",
              },
              {
                score: 2,
                label: "Partial prompt",
                descriptor: "Learner tells the routine with one or two 'what's next?' nudges.",
              },
              {
                score: 3,
                label: "Independent",
                descriptor: "Learner tells the whole routine with no adult nudges.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Your morning, one word at a time: dressed... breakfast... teeth... Tell me yours.",
            responseMode: "single_word",
            supports: ["one word per step accepted", "morning cards shown as reminders"],
          },
          NON_VERBAL: {
            prompt: "Show me your morning: drag the cards into YOUR order — the way you really do it at home.",
            responseMode: "manipulation",
            supports: ["card sequencing replaces the spoken account", "extra blank card for a step we didn't draw"],
          },
        },
      },
    },
  ],
};

export const lifeSkillsKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["life-skills.K.independence", "life-skills.1.independence"],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity placeholder with a complete 20-activity instructional sequence teaching real routines with task-analysis steps — hand washing, backpack packing, morning sequencing, first/then boards, and safe-choice/trusted-adult skills — through instruction, guided and independent practice, formative checks, reteaching (song pacing, object schedules), home/community transfer, and summative evidence scored on both accuracy and independence level (full physical prompt to independent). PRE_SYMBOLIC support authored throughout: object schedules, real-object first/then boards, and hand-under-hand routines at a real sink, with seven checksum-verified inline-SVG assets.",
});
