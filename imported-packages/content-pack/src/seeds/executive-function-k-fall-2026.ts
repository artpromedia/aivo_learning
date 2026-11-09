/**
 * Executive Function, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the
 * `cec-executive-function-k-12` progression: following short sequences
 * with first-then structure (EF.Sequence.K), keeping materials in their
 * assigned homes (EF.Organization.1 taught at a K-appropriate clean-up
 * level), and naming a first step before starting (EF.Planning.2 taught
 * as "plan it, say it, start it"). The unit theme is "First-Then Power":
 * routine strips, first-then boards, plan cards, and everything-has-a-home
 * storage.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const FIRST_THEN_BOARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 140'><rect x='6' y='6' width='120' height='128' rx='10' fill='#e8f1fb' stroke='#5a8fd6' stroke-width='3'/><text x='40' y='28' font-size='14' fill='#345f8a'>FIRST</text><path d='M40 44 h28 v10 h-10' fill='none' stroke='#7a8ba8' stroke-width='5'/><line x1='58' y1='58' x2='58' y2='68' stroke='#8ab4d8' stroke-width='3'/><ellipse cx='52' cy='84' rx='14' ry='9' fill='#f2c9a0'/><ellipse cx='74' cy='90' rx='14' ry='9' fill='#f2c9a0'/><circle cx='46' cy='72' r='4' fill='none' stroke='#8ab4d8' stroke-width='2'/><circle cx='82' cy='76' r='3' fill='none' stroke='#8ab4d8' stroke-width='2'/><text x='30' y='124' font-size='11' fill='#345f8a'>wash hands</text><rect x='134' y='6' width='120' height='128' rx='10' fill='#eaf7ea' stroke='#3f9c47' stroke-width='3'/><text x='172' y='28' font-size='14' fill='#2c6e32'>THEN</text><circle cx='194' cy='80' r='24' fill='#d43a2f'/><line x1='194' y1='56' x2='194' y2='46' stroke='#6b4a26' stroke-width='3'/><ellipse cx='204' cy='50' rx='8' ry='4' fill='#3f9c47'/><text x='170' y='124' font-size='11' fill='#2c6e32'>eat snack</text></svg>`;
const HANDWASH_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 110'><rect x='4' y='4' width='78' height='102' rx='6' fill='#fff' stroke='#7a9cc6' stroke-width='2'/><circle cx='16' cy='16' r='9' fill='#5a8fd6'/><text x='13' y='20' font-size='10' fill='#fff'>1</text><path d='M28 34 h26 v10 h-10' fill='none' stroke='#7a8ba8' stroke-width='5'/><line x1='44' y1='48' x2='44' y2='60' stroke='#8ab4d8' stroke-width='3'/><line x1='38' y1='52' x2='38' y2='62' stroke='#8ab4d8' stroke-width='2'/><text x='18' y='96' font-size='10' fill='#345f8a'>water on</text><rect x='88' y='4' width='78' height='102' rx='6' fill='#fff' stroke='#7a9cc6' stroke-width='2'/><circle cx='100' cy='16' r='9' fill='#5a8fd6'/><text x='97' y='20' font-size='10' fill='#fff'>2</text><rect x='104' y='44' width='40' height='22' rx='8' fill='#e884a8'/><circle cx='112' cy='34' r='4' fill='none' stroke='#8ab4d8' stroke-width='2'/><circle cx='126' cy='28' r='5' fill='none' stroke='#8ab4d8' stroke-width='2'/><circle cx='140' cy='34' r='3' fill='none' stroke='#8ab4d8' stroke-width='2'/><text x='112' y='96' font-size='10' fill='#345f8a'>soap</text><rect x='172' y='4' width='78' height='102' rx='6' fill='#fff' stroke='#7a9cc6' stroke-width='2'/><circle cx='184' cy='16' r='9' fill='#5a8fd6'/><text x='181' y='20' font-size='10' fill='#fff'>3</text><ellipse cx='200' cy='52' rx='14' ry='9' fill='#f2c9a0'/><ellipse cx='222' cy='58' rx='14' ry='9' fill='#f2c9a0'/><path d='M192 36 q18 -10 36 4' stroke='#8ab4d8' stroke-width='2' fill='none' stroke-dasharray='3 3'/><text x='192' y='96' font-size='10' fill='#345f8a'>scrub</text><rect x='256' y='4' width='78' height='102' rx='6' fill='#fff' stroke='#7a9cc6' stroke-width='2'/><circle cx='268' cy='16' r='9' fill='#5a8fd6'/><text x='265' y='20' font-size='10' fill='#fff'>4</text><rect x='272' y='34' width='34' height='38' rx='4' fill='#f4c430'/><line x1='272' y1='46' x2='306' y2='46' stroke='#d4a017' stroke-width='2'/><line x1='272' y1='58' x2='306' y2='58' stroke='#d4a017' stroke-width='2'/><ellipse cx='300' cy='78' rx='12' ry='8' fill='#f2c9a0'/><text x='276' y='96' font-size='10' fill='#345f8a'>dry</text></svg>`;
const STORAGE_WALL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 160'><rect x='6' y='6' width='248' height='148' fill='#f6f1e7' stroke='#8a5a33' stroke-width='3'/><line x1='90' y1='6' x2='90' y2='154' stroke='#8a5a33' stroke-width='2'/><line x1='172' y1='6' x2='172' y2='154' stroke='#8a5a33' stroke-width='2'/><path d='M46 30 q0 10 8 10' stroke='#555' stroke-width='4' fill='none'/><rect x='30' y='44' width='36' height='44' rx='10' fill='#d43a2f'/><rect x='38' y='52' width='20' height='14' rx='4' fill='#f2a09a'/><text x='30' y='140' font-size='11' fill='#6b4a26'>HOOK</text><line x1='104' y1='88' x2='160' y2='88' stroke='#8a5a33' stroke-width='4'/><rect x='116' y='52' width='12' height='36' fill='#4a7fb5'/><rect x='130' y='58' width='12' height='30' fill='#3f9c47'/><text x='108' y='140' font-size='11' fill='#6b4a26'>SHELF</text><polygon points='188,58 244,58 238,92 194,92' fill='#f4c430'/><rect x='198' y='46' width='12' height='12' fill='#d43a2f'/><rect x='214' y='46' width='12' height='12' fill='#4a7fb5'/><text x='184' y='140' font-size='11' fill='#6b4a26'>BLOCK BIN</text></svg>`;
const MORNING_ROUTINE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 120'><rect x='4' y='4' width='98' height='112' rx='6' fill='#fff' stroke='#c9a227' stroke-width='2'/><circle cx='18' cy='18' r='9' fill='#c9a227'/><text x='15' y='22' font-size='10' fill='#fff'>1</text><path d='M48 26 q0 10 8 10' stroke='#555' stroke-width='4' fill='none'/><rect x='36' y='40' width='32' height='40' rx='9' fill='#d43a2f'/><text x='14' y='106' font-size='10' fill='#8a6d3b'>hang backpack</text><rect x='110' y='4' width='98' height='112' rx='6' fill='#fff' stroke='#c9a227' stroke-width='2'/><circle cx='124' cy='18' r='9' fill='#c9a227'/><text x='121' y='22' font-size='10' fill='#fff'>2</text><rect x='128' y='62' width='56' height='20' fill='#a8763e'/><rect x='136' y='42' width='36' height='26' fill='#3f9c47' transform='rotate(-12 154 55)'/><text x='126' y='106' font-size='10' fill='#8a6d3b'>folder in bin</text><rect x='216' y='4' width='98' height='112' rx='6' fill='#fff' stroke='#c9a227' stroke-width='2'/><circle cx='230' cy='18' r='9' fill='#c9a227'/><text x='227' y='22' font-size='10' fill='#fff'>3</text><ellipse cx='264' cy='92' rx='38' ry='12' fill='#7aa8d6'/><circle cx='264' cy='52' r='11' fill='#f2c9a0'/><rect x='252' y='64' width='24' height='22' rx='7' fill='#8a5ba8'/><text x='228' y='106' font-size='10' fill='#8a6d3b'>sit on carpet</text></svg>`;
const BLOCK_PLAN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 190'><rect x='6' y='6' width='148' height='178' rx='10' fill='#fff' stroke='#5a8fd6' stroke-width='3'/><text x='42' y='30' font-size='13' fill='#345f8a'>MY PLAN</text><rect x='50' y='120' width='60' height='34' fill='#d43a2f' stroke='#8a2a22' stroke-width='2'/><rect x='50' y='86' width='60' height='34' fill='#4a7fb5' stroke='#2a4a75' stroke-width='2'/><rect x='50' y='52' width='60' height='34' fill='#f4c430' stroke='#a8821c' stroke-width='2'/><text x='118' y='142' font-size='12' fill='#8a2a22'>1st</text><text x='118' y='108' font-size='12' fill='#2a4a75'>2nd</text><text x='118' y='74' font-size='12' fill='#a8821c'>3rd</text><text x='28' y='172' font-size='11' fill='#345f8a'>red block first</text></svg>`;
const TOY_CAR_BOX_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 130'><polygon points='130,50 230,50 222,116 138,116' fill='#c89454' stroke='#8a5a33' stroke-width='3'/><rect x='150' y='66' width='60' height='24' rx='4' fill='#fff' stroke='#8a5a33'/><text x='162' y='83' font-size='12' fill='#8a5a33'>CARS</text><rect x='16' y='84' width='44' height='14' rx='5' fill='#d43a2f'/><rect x='26' y='74' width='22' height='12' rx='4' fill='#e8756b'/><circle cx='28' cy='100' r='6' fill='#333'/><circle cx='48' cy='100' r='6' fill='#333'/><rect x='62' y='44' width='44' height='14' rx='5' fill='#4a7fb5'/><rect x='72' y='34' width='22' height='12' rx='4' fill='#7fa8d0'/><circle cx='74' cy='60' r='6' fill='#333'/><circle cx='94' cy='60' r='6' fill='#333'/><path d='M104 78 q16 10 28 14' stroke='#3f9c47' stroke-width='3' fill='none' stroke-dasharray='5 4'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "executive-function-k-fall-2026",
  title: "Executive Function · Kindergarten · Fall 2026 — First-Then Power",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "executive_function",
  gradeBand: "K",
  skillGraphRefs: ["cec-executive-function-k-12"],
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
        "Full spoken and written routine prompts with first-then boards, routine strips, and plan cards on screen; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "routine strips and plan cards beside every item"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Routines are shown one step at a time with the completed steps check-marked; each practice item is preceded by a modeled walk-through, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: ["check-marked completed steps", "modeled walk-through before each item", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Sequence and plan items accept a single word, a short phrase, or a touch: next-step evidence comes from tapping the routine strip, and plan evidence from a two-word first step or a point at the plan card.",
      supports: ["single-word and short-phrase answer stems", "tappable routine-strip steps"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by pointing, tapping, or dragging: sequencing evidence comes from ordering step pictures, organization evidence from dragging items onto their outlined homes — never from speech.",
      supports: ["drag-to-order step boards with ghost outlines", "picture-card answers in place of word answers"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real routines and real objects with joint attention: the facilitator runs the actual hand-wash, clean-up, or block-stacking routine, and evidence is observed from the learner touching the next routine stop, placing an item in its labeled home, or reaching for the first planned block.",
      supports: ["real first-then board, storage spots, and block kits", "facilitator routine-walk observation script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-first-then-board",
      kind: "inline_svg",
      src: FIRST_THEN_BOARD_SVG,
      alt: "A first-then board: the FIRST card shows hands being washed under a faucet with soap bubbles, and the THEN card shows a red apple snack.",
    },
    {
      id: "img-handwash-steps",
      kind: "inline_svg",
      src: HANDWASH_STEPS_SVG,
      alt: "Four numbered hand-washing step cards: 1 turn the water on, 2 get soap, 3 scrub hands together, 4 dry hands on a yellow towel.",
    },
    {
      id: "img-storage-wall",
      kind: "inline_svg",
      src: STORAGE_WALL_SVG,
      alt: "A classroom storage wall with three labeled homes: a hook holding a red backpack, a shelf holding two books, and a yellow block bin with red and blue blocks.",
    },
    {
      id: "img-morning-routine",
      kind: "inline_svg",
      src: MORNING_ROUTINE_SVG,
      alt: "A three-step morning routine strip: 1 hang the backpack on the hook, 2 put the green folder in the bin, 3 sit on the carpet.",
    },
    {
      id: "img-block-plan",
      kind: "inline_svg",
      src: BLOCK_PLAN_SVG,
      alt: "A plan card for a block tower: a red block on the bottom marked 1st, a blue block in the middle marked 2nd, and a yellow block on top marked 3rd.",
    },
    {
      id: "img-toy-car-box",
      kind: "inline_svg",
      src: TOY_CAR_BOX_SVG,
      alt: "Two toy cars, one red and one blue, with a dashed green arrow showing them going into an open box labeled CARS.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "ef-k-inst-01",
      title: "First-then: order matters",
      skillId: "executive-function.K.sequence",
      type: "narration",
      phase: "instruction",
      prompt:
        "Some jobs have an order, and the order matters! This is a first-then board. FIRST, wash hands — see the soapy hands. THEN, eat snack — see the apple. Watch me use it: I point to FIRST and do that job. When it is finished, I slide my finger to THEN. Say it with me: FIRST wash, THEN snack. If we flip the order and snack first, our snack gets muddy-hand germs. Order keeps us on track!",
      difficulty: "intro",
      assetRefs: ["img-first-then-board"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "First: wash. Then: snack. Point to FIRST. Now point to THEN.",
            responseMode: "pointing",
            supports: ["cards highlight as each is named", "first and then words spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "The FIRST card glows, then the THEN card glows. Tap each card while it glows.",
            responseMode: "pointing",
            supports: ["tap-along card highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a real first-then board with two photo cards — washing hands and snack. Tap the FIRST card, do the real hand-wash together, then guide the learner's hand to the THEN card before snack begins.",
            responseMode: "manipulation",
            supports: ["real first-then board with photo cards", "hand-under-hand card touches inside the routine"],
          },
        },
      },
    },
    {
      id: "ef-k-inst-02",
      title: "Plan it, say it, start it",
      skillId: "executive-function.2.plan",
      type: "narration",
      phase: "instruction",
      prompt:
        "Big builders make a plan before they build! Here is my plan card for a block tower: red block on the bottom, blue in the middle, yellow on top. Before I touch a single block, I say my FIRST step out loud: 'First, I put the RED block down.' Plan it, say it, start it! Saying your first step is like turning on a flashlight — now you know exactly where to begin.",
      difficulty: "intro",
      assetRefs: ["img-block-plan"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "The plan: red, blue, yellow. Say the first block, or point to it on the card.",
            responseMode: "pointing",
            supports: ["plan-card blocks highlight bottom to top", "single-word answer invited"],
          },
          NON_VERBAL: {
            prompt: "Look at the plan card. Tap the block the plan says to place first.",
            responseMode: "pointing",
            supports: ["1st, 2nd, 3rd badges beside each block", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set the plan card beside three real blocks — red, blue, yellow. Tap the red block on the card, then wait and watch for the learner reaching for the real red block to stack first.",
            responseMode: "manipulation",
            supports: ["real block set with matching plan card", "wait-time and reach observation protocol"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "ef-k-guided-01",
      title: "Read the board together",
      skillId: "executive-function.K.sequence",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's read the first-then board together. It says: FIRST wash hands, THEN eat snack. Your hands are muddy from digging in the garden. Which job happens FIRST?",
      difficulty: "intro",
      assetRefs: ["img-first-then-board"],
      choices: [
        { id: "wash", label: "Wash the mud off your hands", correct: true },
        { id: "eat", label: "Eat the snack with muddy hands", correct: false },
        { id: "skip", label: "Skip both jobs and go play", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Muddy hands. Tap what comes first: wash or eat?",
            responseMode: "selection",
            supports: ["two-picture answer cards", "first-then board stays on screen"],
          },
          NON_VERBAL: {
            prompt: "Tap the FIRST card on the board.",
            responseMode: "pointing",
            supports: ["large card targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up the wash-hands photo card and the snack photo card. Ask 'first?' and watch which card the learner touches or looks at; guide gently toward the wash card if needed.",
            responseMode: "gesture",
            supports: ["photo card pair from the first-then board", "touch-or-gaze observation protocol"],
          },
        },
      },
    },
    {
      id: "ef-k-guided-02",
      title: "Order the hand-washing steps",
      skillId: "executive-function.K.sequence",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Let's put the hand-washing steps in order together. Drag each picture to its number: water on to 1, soap to 2, scrub to 3, dry to 4.",
      difficulty: "core",
      assetRefs: ["img-handwash-steps"],
      choices: [
        { id: "water", label: "Turn the water on", value: "slot-1" },
        { id: "soap", label: "Get soap", value: "slot-2" },
        { id: "scrub", label: "Scrub hands together", value: "slot-3" },
        { id: "dry", label: "Dry hands on the towel", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each picture to its number.",
            responseMode: "manipulation",
            supports: ["numbers spoken on touch", "one picture offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each step picture onto its numbered box, 1 to 4.",
            responseMode: "manipulation",
            supports: ["ghost outlines show each picture's box", "snap-to-box assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: do the real hand-wash slowly at the sink — water, soap, scrub, towel — guiding the learner to touch each real item as its step happens.",
            responseMode: "manipulation",
            supports: ["real soap-and-towel routine kit", "touch-each-step co-engagement"],
          },
        },
      },
    },
    {
      id: "ef-k-guided-03",
      title: "Where do the blocks live?",
      skillId: "executive-function.1.organize",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "The clean-up song is playing! Look at the storage wall — every toy has a home. Where do the blocks go?",
      difficulty: "core",
      assetRefs: ["img-storage-wall"],
      choices: [
        { id: "bin", label: "In the yellow block bin — the spot with the block picture", correct: true },
        { id: "rug", label: "Under the rug where no one can see them", correct: false },
        { id: "backpack", label: "In your backpack to take home", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Blocks away! Tap their home.",
            responseMode: "pointing",
            supports: ["storage spots speak their name on touch", "one-word prompt audio"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "ef-k-form-01",
      title: "Check: socks and shoes",
      skillId: "executive-function.K.sequence",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "First socks, then shoes — that is the getting-dressed order. What happens if you try to put your shoes on FIRST?",
      difficulty: "core",
      choices: [
        { id: "stuck", label: "The socks get stuck — they cannot go on over shoes", correct: true },
        { id: "any", label: "Nothing changes — clothes go on in any order", correct: false },
        { id: "right", label: "You did it right — shoes always come first", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Shoes before socks — what happens? Tap the answer picture.",
            responseMode: "selection",
            supports: ["picture cards show the stuck sock over the shoe", "choices read aloud"],
          },
        },
      },
    },
    {
      id: "ef-k-form-02",
      title: "Check: say your first step",
      skillId: "executive-function.2.plan",
      type: "voice",
      phase: "formative_check",
      prompt: "You want to draw a rainbow. Plan it, say it, start it! Say your FIRST step out loud before you begin.",
      expectedAnswer:
        "get paper|get the paper|find paper|get crayons|get the crayons|get markers|get my markers|pick a color|choose a color|get my colors",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say your first step — one or two words, like 'get paper'.",
            responseMode: "single_word",
            supports: ["short-phrase answer accepted", "picture menu of possible first steps"],
          },
        },
      },
    },
    {
      id: "ef-k-form-03",
      title: "Check: the backpack's home",
      skillId: "executive-function.1.organize",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Story time is next, and your backpack is still on the floor. Tap the spot on the storage wall where the backpack belongs.",
      difficulty: "core",
      assetRefs: ["img-storage-wall"],
      choices: [
        { id: "hook", label: "The hook", correct: true },
        { id: "bin", label: "The block bin", correct: false },
        { id: "shelf", label: "The book shelf", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the backpack's spot.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "spots named on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the hook — the hanging spot.",
            responseMode: "pointing",
            supports: ["large spot targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "ef-k-reteach-01",
      title: "Reteach: count the steps on your fingers",
      skillId: "executive-function.K.sequence",
      type: "narration",
      phase: "reteach",
      prompt:
        "Order is tricky sometimes, so let's make it a finger game. Hold up one finger: FIRST. Two fingers: NEXT. Three fingers: LAST. Now look at the morning strip and count it on your fingers with me — one finger, hang the backpack. Two fingers, folder in the bin. Three fingers, sit on the carpet. When you forget what to do, look at the strip, hold up your fingers, and find your number!",
      difficulty: "intro",
      assetRefs: ["img-morning-routine"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "One: backpack. Two: folder. Three: carpet. Point to each picture as we count.",
            responseMode: "pointing",
            supports: ["strip pictures highlight with each count", "numbers spoken and printed on each picture"],
          },
          NON_VERBAL: {
            prompt: "The strip pictures light up in order: 1, 2, 3. Tap each picture when it lights up.",
            responseMode: "pointing",
            supports: ["tap-along strip highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: walk the real morning route together — touch the hook, touch the folder bin, touch the carpet — pausing at each stop. Watch for the learner moving toward or touching the next stop on their own.",
            responseMode: "manipulation",
            supports: ["real classroom routine walk", "pause-and-watch at each routine stop"],
          },
        },
      },
    },
    {
      id: "ef-k-reteach-02",
      title: "Reteach: read the plan from the bottom",
      skillId: "executive-function.2.plan",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's read the plan card slowly, from the bottom up. The tower plan says: red on the bottom, blue in the middle, yellow on top. Which block does your plan tell you to pick up FIRST?",
      difficulty: "intro",
      assetRefs: ["img-block-plan"],
      choices: [
        { id: "red", label: "The red block — the bottom of the tower comes first", correct: true },
        { id: "yellow", label: "The yellow block — the top is the goal, so start there", correct: false },
        { id: "blue", label: "The blue block — middles are the easiest", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the block marked 1st on the plan card.",
            responseMode: "selection",
            supports: ["1st badge enlarged on the plan card", "large block targets"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "ef-k-ind-01",
      title: "The open coat in line",
      skillId: "executive-function.K.sequence",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Outside time! The order is: FIRST zip your coat, THEN line up at the door. You are already standing in line, but your coat is wide open. What do you do?",
      difficulty: "core",
      choices: [
        { id: "zip", label: "Step out, zip your coat, then come back to the line", correct: true },
        { id: "stay", label: "Stay in line with your coat open — you are already there", correct: false },
        { id: "later", label: "Zip it later, outside in the cold", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Open coat in line. Tap what to do.",
            responseMode: "selection",
            supports: ["picture answer cards", "choices read aloud one at a time"],
          },
        },
      },
    },
    {
      id: "ef-k-ind-02",
      title: "Everything back to its home",
      skillId: "executive-function.1.organize",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Clean-up time, all by yourself! Drag each thing to its home: the backpack to the hook, the book to the shelf, and the blocks to the block bin.",
      difficulty: "core",
      assetRefs: ["img-storage-wall"],
      choices: [
        { id: "backpack", label: "Backpack", value: "zone-hook" },
        { id: "book", label: "Book", value: "zone-shelf" },
        { id: "blocks", label: "Blocks", value: "zone-bin" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each thing to its home.",
            responseMode: "manipulation",
            supports: ["homes speak their name on touch", "one item offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each item onto its matching outline on the storage wall.",
            responseMode: "manipulation",
            supports: ["outline silhouettes mark each home", "snap-to-home assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at the real shelf, hand the learner one item at a time — backpack, book, block — and invite putting each in its labeled spot, guiding toward the matching label.",
            responseMode: "manipulation",
            supports: ["real labeled storage spots", "hand-under-hand placement guidance"],
          },
        },
      },
    },
    {
      id: "ef-k-ind-03",
      title: "What comes next on the strip?",
      skillId: "executive-function.K.sequence",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Look at the morning strip. You just hung your backpack on the hook — step 1 is done! Tap the picture of what comes NEXT.",
      difficulty: "core",
      assetRefs: ["img-morning-routine"],
      choices: [
        { id: "folder", label: "Folder in the bin", correct: true },
        { id: "carpet", label: "Sit on the carpet", correct: false },
        { id: "again", label: "Hang the backpack again", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Backpack done. Tap next.",
            responseMode: "pointing",
            supports: ["done check mark on step 1", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Step 1 has a check mark. Tap step 2.",
            responseMode: "pointing",
            supports: ["large step targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "ef-k-ind-04",
      title: "Pick the real first step",
      skillId: "executive-function.2.plan",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "You want to paint a picture of your cat. Which one is a real FIRST-step plan?",
      difficulty: "stretch",
      choices: [
        { id: "smock", label: "'First, I will put on my paint smock.'", correct: true },
        { id: "dry", label: "'First, I will hang my painting up to dry.'", correct: false },
        { id: "none", label: "'I do not need a first step — I will do everything at once.'", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "ef-k-ind-05",
      title: "Tell your bedtime order",
      skillId: "executive-function.K.sequence",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Think about bedtime at your house. Tell me what you do FIRST and what you do THEN — use the words 'first' and 'then'.",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "order-words",
            description: "Uses first/then order words while telling the routine",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Lists activities with no order words." },
              { score: 2, label: "Developing", descriptor: "Uses 'first' or 'then' after a prompt." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Uses both order words without prompting.",
              },
            ],
          },
          {
            id: "sensible-sequence",
            description: "Steps follow a workable real-life order",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Steps are unrelated or impossible in order (sleep before pajamas).",
              },
              { score: 2, label: "Developing", descriptor: "Steps become sensible after one re-order prompt." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Steps follow a workable order on the first telling.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say two bedtime steps: first ___, then ___.",
            responseMode: "single_word",
            supports: ["sentence frame with pauses", "picture menu of bedtime steps to point at"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "ef-k-trans-01",
      title: "A home for the toy cars",
      skillId: "executive-function.1.organize",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At school, the blocks live in the block bin. At home, your toy cars are scattered everywhere and hard to find. What could help at home, just like at school?",
      difficulty: "stretch",
      assetRefs: ["img-toy-car-box"],
      choices: [
        { id: "box", label: "Pick one spot — a car box — and park the cars there every time", correct: true },
        { id: "spread", label: "Spread the cars into every room so each room has some", correct: false },
        { id: "count", label: "Only clean up when a grown-up counts to three", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at home, set out one labeled car box. Hand the learner one car at a time and invite dropping it in the box; watch for the learner reaching toward the box with the next car on their own.",
            responseMode: "manipulation",
            supports: ["labeled home car box", "one-item-at-a-time hand-over routine"],
          },
        },
      },
    },
    {
      id: "ef-k-trans-02",
      title: "Why toast before jam?",
      skillId: "executive-function.K.sequence",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You are helping make toast for breakfast: FIRST the bread goes in the toaster, THEN the jam goes on top. Why can't the jam go first?",
      difficulty: "stretch",
      choices: [
        { id: "needs", label: "The jam needs warm toast to sit on — the order makes it work", correct: true },
        { id: "never", label: "It could — order never matters in cooking", correct: false },
        { id: "always", label: "Because jam is always the last food in every meal", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "ef-k-summ-01",
      title: "The snack routine: next step",
      skillId: "executive-function.K.sequence",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know! The snack routine is: wash hands, dry hands, sit at the table, eat. You just finished DRYING your hands. What comes next?",
      difficulty: "core",
      assetRefs: ["img-handwash-steps"],
      choices: [
        { id: "sit", label: "Sit at the table", correct: true },
        { id: "rewash", label: "Wash your hands again", correct: false },
        { id: "walk", label: "Start eating while walking around", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "next-step-recall",
            description: "Identifies the next step in a four-step routine",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Picks a step already completed or out of order." },
              { score: 2, label: "Developing", descriptor: "Picks the next step after the routine is re-read." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the next step immediately from memory of the routine.",
              },
            ],
          },
          {
            id: "routine-explanation",
            description: "Explains the step's place in the routine (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say or show why the step comes next." },
              { score: 2, label: "Developing", descriptor: "Repeats the routine list when asked why." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains the step's place ('we sit before we eat').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hands dry. Tap next.",
            responseMode: "selection",
            supports: ["routine pictures above the answers", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "The routine strip shows check marks on wash and dry. Tap the picture of the next step.",
            responseMode: "selection",
            supports: ["check-marked routine strip", "picture answer cards"],
          },
        },
      },
    },
    {
      id: "ef-k-summ-02",
      title: "Say your building plan",
      skillId: "executive-function.2.plan",
      type: "voice",
      phase: "summative",
      prompt:
        "Planner's challenge! Pick something you would love to build or make — a tower, a drawing, a sandcastle. Say your plan out loud: name your FIRST step and your THEN step.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "concrete-first-step",
            description: "Names a doable first step, not just the finished goal",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names the finished thing but no step ('a tower!')." },
              { score: 2, label: "Developing", descriptor: "Names a first step with adult prompting." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names a doable first step without prompting.",
              },
            ],
          },
          {
            id: "plan-order",
            description: "Gives first and then steps in a workable order",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives one step or steps in an impossible order." },
              { score: 2, label: "Developing", descriptor: "Gives two steps; the order is fixed after one prompt." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Gives a first and a then step in workable order on the first try.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pick a thing to build. Say step one — two words is great.",
            responseMode: "single_word",
            supports: ["short-phrase answer accepted", "build-idea picture menu"],
          },
        },
      },
    },
    {
      id: "ef-k-summ-03",
      title: "Draw your clean-up map",
      skillId: "executive-function.1.organize",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw a clean-up map! Draw one toy you use a lot, then draw the home where it lives — its bin, shelf, or hook — and draw an arrow from the toy to its home.",
      difficulty: "stretch",
      assetRefs: ["img-toy-car-box"],
      rubric: {
        criteria: [
          {
            id: "map-content",
            description: "Drawing shows the toy, a matching home, and the path between them",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Shows a toy or a home, but not both." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shows the toy and a home; the arrow or match is added after prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Shows the toy, a sensible home, and the arrow between them, unaided.",
              },
            ],
          },
          {
            id: "real-use",
            description: "Learner tells or shows how the map is used",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot tell or show what the map is for." },
              { score: 2, label: "Developing", descriptor: "Says the toy goes to its home when asked directly." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Tells when the map is used ('after playing, the cars go in the box').",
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
              "Build the map with stickers: drag a toy sticker, a home sticker (bin, shelf, or hook), and the arrow sticker onto the canvas.",
            responseMode: "manipulation",
            supports: ["clean-up sticker palette replaces freehand drawing", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: photograph the learner's real toy and its real storage spot. Invite the learner to place the toy photo card on top of the spot photo card; keep the pairing as the work sample.",
            responseMode: "manipulation",
            supports: ["photo cards of the learner's own toy and spot", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const executiveFunctionKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "executive-function.K.sequence",
    "executive-function.1.organize",
    "executive-function.2.plan",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity remediation stub with the complete 'First-Then Power' arc — direct instruction on first-then boards and plan-it-say-it-start-it, guided and independent practice with formative checks, reteaching through the count-on-your-fingers representation, home-transfer routines (car box, toast order), and summative evidence including rubric-scored plan talk and a clean-up map drawing. Adds explicit five-level adaptations with authored low-communication variants and six checksum-verified inline-SVG visuals (first-then board, hand-washing steps, storage wall, morning routine strip, block plan card, toy-car box).",
});
