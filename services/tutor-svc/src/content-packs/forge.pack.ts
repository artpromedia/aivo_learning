/**
 * Forge — STEM & Engineering Design, grades 3–5 starter pack.
 *
 * Complete authored instructional sequence for the `forge` engineering
 * tutor, anchored on the NGSS 3-5 Engineering Design slice from
 * `@aivo/skill-graphs/seeds/ngss-engineering-design-3-5`. One anchor
 * challenge threads the whole arc — a paper bridge that must span a 20 cm
 * gap between two book stacks and hold 20 pennies — framed on Forge's
 * design cycle (ASK → IMAGINE → PLAN → CREATE → IMPROVE): direct
 * instruction → guided practice → independent practice with formative
 * checks → reteaching → transfer to kitchens and bedrooms → summative
 * evidence including a data-driven redesign.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const DESIGN_CYCLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 240'><g fill='#e8f2ff' stroke='#369' stroke-width='2'><rect x='95' y='6' width='70' height='30' rx='8'/><rect x='186' y='72' width='70' height='30' rx='8'/><rect x='152' y='186' width='70' height='30' rx='8'/><rect x='38' y='186' width='70' height='30' rx='8'/><rect x='4' y='72' width='70' height='30' rx='8'/></g><g font-size='13' fill='#124' font-family='sans-serif'><text x='113' y='26'>ASK</text><text x='194' y='92'>IMAGINE</text><text x='168' y='206'>PLAN</text><text x='48' y='206'>CREATE</text><text x='10' y='92'>IMPROVE</text></g><g fill='none' stroke='#69c' stroke-width='3'><path d='M172 32 q34 12 44 36'/><path d='M216 106 q0 44 -22 76'/><path d='M150 202 q-22 0 -40 0'/><path d='M64 184 q-24 -30 -24 -78'/><path d='M46 68 q18 -28 46 -36'/></g><g fill='#69c'><polygon points='216,68 208,58 220,56'/><polygon points='194,182 186,172 198,171'/><polygon points='110,202 120,195 120,209'/><polygon points='40,106 32,116 46,117'/><polygon points='92,32 84,42 98,44'/></g></svg>`;
const BRIDGE_PROBLEM_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 150'><g stroke='#555' stroke-width='2'><rect x='10' y='70' width='80' height='18' fill='#c96'/><rect x='14' y='88' width='76' height='18' fill='#9b6'/><rect x='8' y='106' width='84' height='18' fill='#69b'/><rect x='210' y='70' width='80' height='18' fill='#b69'/><rect x='214' y='88' width='76' height='18' fill='#6a9'/><rect x='208' y='106' width='84' height='18' fill='#c85'/></g><line x1='90' y1='68' x2='210' y2='68' stroke='#888' stroke-width='3' stroke-dasharray='8 6'/><line x1='90' y1='134' x2='210' y2='134' stroke='#333' stroke-width='2'/><polygon points='90,134 100,129 100,139' fill='#333'/><polygon points='210,134 200,129 200,139' fill='#333'/><text x='124' y='128' font-size='13' fill='#333' font-family='sans-serif'>20 cm gap</text><g fill='#d9a520' stroke='#8a6a10' stroke-width='1.5'><circle cx='128' cy='40' r='9'/><circle cx='148' cy='40' r='9'/><circle cx='168' cy='40' r='9'/><circle cx='138' cy='22' r='9'/><circle cx='158' cy='22' r='9'/></g><text x='118' y='60' font-size='11' fill='#555' font-family='sans-serif'>20 pennies</text></svg>`;
const BRIDGE_DESIGNS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 150'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='2' y='2' width='154' height='146' rx='6'/><rect x='164' y='2' width='154' height='146' rx='6'/></g><text x='12' y='24' font-size='14' fill='#333' font-family='sans-serif'>Design A: flat sheet</text><rect x='14' y='84' width='30' height='40' fill='#c96' stroke='#555'/><rect x='114' y='84' width='30' height='40' fill='#c96' stroke='#555'/><path d='M44 88 q34 14 70 0' fill='none' stroke='#e3b23c' stroke-width='5'/><text x='174' y='24' font-size='14' fill='#333' font-family='sans-serif'>Design B: folded</text><rect x='176' y='84' width='30' height='40' fill='#c96' stroke='#555'/><rect x='276' y='84' width='30' height='40' fill='#c96' stroke='#555'/><path d='M206 86 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8 l10 -8 l10 8' fill='none' stroke='#e3b23c' stroke-width='5'/><line x1='206' y1='86' x2='276' y2='86' stroke='#b8860b' stroke-width='2'/></svg>`;
const FAIR_TEST_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 170'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='2' y='2' width='154' height='126' rx='6'/><rect x='164' y='2' width='154' height='126' rx='6'/></g><text x='14' y='22' font-size='13' fill='#333' font-family='sans-serif'>Test 1</text><rect x='14' y='70' width='26' height='36' fill='#c96' stroke='#555'/><rect x='118' y='70' width='26' height='36' fill='#c96' stroke='#555'/><path d='M40 74 q39 10 78 0' fill='none' stroke='#e3b23c' stroke-width='4'/><g fill='#d9a520' stroke='#8a6a10'><circle cx='72' cy='58' r='6'/><circle cx='86' cy='58' r='6'/><circle cx='79' cy='46' r='6'/></g><text x='176' y='22' font-size='13' fill='#333' font-family='sans-serif'>Test 2</text><rect x='176' y='70' width='26' height='36' fill='#c96' stroke='#555'/><rect x='280' y='70' width='26' height='36' fill='#c96' stroke='#555'/><path d='M202 72 l8 -7 l8 7 l8 -7 l8 7 l8 -7 l8 7 l8 -7 l8 7 l8 -7 l8 7' fill='none' stroke='#e3b23c' stroke-width='4'/><g fill='#d9a520' stroke='#8a6a10'><circle cx='234' cy='56' r='6'/><circle cx='248' cy='56' r='6'/><circle cx='241' cy='44' r='6'/></g><text x='14' y='150' font-size='12' fill='#276' font-family='sans-serif'>Same: gap, tape, pennies.</text><text x='164' y='150' font-size='12' fill='#a33' font-family='sans-serif'>Different: paper shape only.</text></svg>`;
const TEST_DATA_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 180'><line x1='40' y1='10' x2='40' y2='150' stroke='#333' stroke-width='2'/><line x1='40' y1='150' x2='250' y2='150' stroke='#333' stroke-width='2'/><text x='6' y='16' font-size='11' fill='#333' font-family='sans-serif'>pennies</text><text x='16' y='154' font-size='10' fill='#666' font-family='sans-serif'>0</text><line x1='36' y1='100' x2='44' y2='100' stroke='#333' stroke-width='2'/><text x='12' y='104' font-size='10' fill='#666' font-family='sans-serif'>10</text><line x1='36' y1='50' x2='44' y2='50' stroke='#333' stroke-width='2'/><text x='12' y='54' font-size='10' fill='#666' font-family='sans-serif'>20</text><rect x='70' y='110' width='56' height='40' fill='#e3b23c' stroke='#8a6a10' stroke-width='2'/><text x='84' y='104' font-size='13' fill='#333' font-family='sans-serif'>8</text><text x='76' y='166' font-size='12' fill='#333' font-family='sans-serif'>Flat</text><rect x='170' y='25' width='56' height='125' fill='#4a8a4a' stroke='#1a4a1a' stroke-width='2'/><text x='188' y='19' font-size='13' fill='#333' font-family='sans-serif'>25</text><text x='168' y='166' font-size='12' fill='#333' font-family='sans-serif'>Folded</text></svg>`;
const NOTEBOOK_PAGE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 200'><rect x='4' y='4' width='232' height='192' rx='6' fill='#fffdf5' stroke='#999' stroke-width='2'/><circle cx='20' cy='30' r='4' fill='none' stroke='#bbb' stroke-width='2'/><circle cx='20' cy='100' r='4' fill='none' stroke='#bbb' stroke-width='2'/><circle cx='20' cy='170' r='4' fill='none' stroke='#bbb' stroke-width='2'/><text x='40' y='26' font-size='13' fill='#345' font-family='sans-serif'>My sketch:</text><rect x='40' y='34' width='120' height='70' fill='#fff' stroke='#88a' stroke-width='1.5'/><rect x='48' y='76' width='14' height='20' fill='#c96'/><rect x='138' y='76' width='14' height='20' fill='#c96'/><path d='M62 78 l7 -6 l7 6 l7 -6 l7 6 l7 -6 l7 6 l7 -6 l7 6 l7 -6 l7 6' fill='none' stroke='#e3b23c' stroke-width='3'/><text x='170' y='60' font-size='10' fill='#767' font-family='sans-serif'>folds</text><line x1='168' y1='64' x2='128' y2='72' stroke='#767' stroke-width='1.5'/><text x='40' y='128' font-size='13' fill='#345' font-family='sans-serif'>What I tried: folded beam</text><text x='40' y='152' font-size='13' fill='#345' font-family='sans-serif'>What happened: held 25</text><line x1='36' y1='138' x2='220' y2='138' stroke='#ddd' stroke-width='1'/><line x1='36' y1='162' x2='220' y2='162' stroke='#ddd' stroke-width='1'/><line x1='36' y1='184' x2='220' y2='184' stroke='#ddd' stroke-width='1'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "forge-engineering-3-5-starter",
  title: "Forge — Engineering Design 3–5 Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "stem_engineering",
  gradeBand: "3",
  skillGraphRefs: ["ngss-engineering-design-3-5"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "The bridge challenge runs with full spoken and written prompts, labeled diagrams, and data charts; learners respond by explaining, selecting, sorting, and sketching in the engineering notebook.",
      supports: ["labeled diagrams beside every scenario", "design-cycle map pinned on screen throughout"],
      responseModes: ["verbal", "selection", "drawing", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Each design-cycle step is introduced one at a time with a worked example before practice; scenarios are re-read on request, choice sets stay at three or fewer, and key words (criterion, constraint, fair test) get a picture card.",
      supports: ["worked example before each practice item", "vocabulary picture cards for criterion / constraint / fair test"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Explaining tasks reduce to one-word labels or a point at the diagram: learners tag designs as 'stronger', sort cards instead of describing rules, and read the data chart by tapping the taller bar.",
      supports: ["one-word answer stems for every explain task", "tap-the-diagram alternatives to spoken answers"],
      responseModes: ["single_word", "pointing", "selection", "manipulation"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by tapping, dragging, or arranging: criteria/constraint sorts run as card drags, data questions as tap-the-bar, and notebook entries as sticker-sketch arrangements — no speech anywhere in the loop.",
      supports: ["drag-and-drop versions of all sorting and planning tasks", "sticker-sketch notebook that replaces freehand labeling"],
      responseModes: ["selection", "pointing", "manipulation", "drawing"],
    },
    PRE_SYMBOLIC: {
      description:
        "The bridge problem becomes a real-materials exploration: the facilitator offers flat and folded paper strips to hold, bend, and press, guides hand-under-hand testing over a real gap, and reads reaches, presses, and sustained attention as the learner's engineering decisions.",
      supports: ["flat-vs-folded paper strip kit with a real book-stack gap", "facilitator co-testing script with pause-and-wait choice points"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-design-cycle",
      kind: "inline_svg",
      src: DESIGN_CYCLE_SVG,
      alt: "The five-step design cycle drawn as a loop of arrows connecting boxes labeled ASK, IMAGINE, PLAN, CREATE, and IMPROVE.",
    },
    {
      id: "img-bridge-problem",
      kind: "inline_svg",
      src: BRIDGE_PROBLEM_SVG,
      alt: "Two stacks of books separated by a gap labeled 20 cm, with a dashed line showing where a bridge must go and a pile of 20 pennies above it.",
    },
    {
      id: "img-bridge-designs",
      kind: "inline_svg",
      src: BRIDGE_DESIGNS_SVG,
      alt: "Two bridge design sketches side by side: Design A, a flat paper sheet sagging between two books, and Design B, an accordion-folded paper beam spanning the same gap.",
    },
    {
      id: "img-fair-test",
      kind: "inline_svg",
      src: FAIR_TEST_SVG,
      alt: "Two test setups side by side with the same books, gap, and pennies; only the paper shape differs — flat in Test 1, folded in Test 2. Captions read 'Same: gap, tape, pennies' and 'Different: paper shape only'.",
    },
    {
      id: "img-test-data",
      kind: "inline_svg",
      src: TEST_DATA_SVG,
      alt: "A bar chart of pennies held before collapse: the Flat bridge bar reaches 8 and the Folded bridge bar reaches 25.",
    },
    {
      id: "img-notebook-page",
      kind: "inline_svg",
      src: NOTEBOOK_PAGE_SVG,
      alt: "An engineering notebook page with a sketch box showing a folded paper bridge labeled 'folds', and lines reading 'What I tried: folded beam' and 'What happened: held 25'.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "forge-inst-01",
      title: "Ask: what exactly is the problem?",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Welcome to the Forge! Engineers never start by building — they start at ASK on the design cycle: what is the problem, and what are the rules? Here is our challenge: build a paper bridge across a 20 cm gap between two book stacks. Engineers split the rules into two kinds. CRITERIA are how we win: the bridge must hold 20 pennies without collapsing. CONSTRAINTS are limits we cannot break: only two sheets of paper, one arm's length of tape, and it must be done by the end of class. Win conditions and limits — say them apart and you're already thinking like an engineer.",
      difficulty: "intro",
      assetRefs: ["img-design-cycle", "img-bridge-problem"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The bridge challenge. WIN: hold 20 pennies. RULES: two papers, little tape. Touch the pennies for the win, touch the paper for the rule. Say 'win' or 'rule' if you can.",
            responseMode: "pointing",
            supports: ["one idea per screen with its picture", "single-word labels 'win' and 'rule' instead of criteria/constraints"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the challenge picture. When the pennies glow, tap them — that's the goal. When the paper glows, tap it — that's the limit.",
            responseMode: "pointing",
            supports: ["tap-along highlighting of goal and limit", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build the real setup — two book stacks with a gap. Give the learner a paper strip to hold and lay across the gap, hand-under-hand if needed. Drop one penny on together and feel it hold or fall; narrate simply ('bridge... pennies... uh-oh!').",
            responseMode: "manipulation",
            supports: ["real book-gap and paper kit", "co-built bridge with narrated cause and effect"],
          },
        },
      },
    },
    {
      id: "forge-inst-02",
      title: "Imagine: more than one way",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Next stop on the cycle: IMAGINE. Rookie builders grab the first idea; engineers collect ideas and compare them against the criteria. Look at two ideas for our bridge. Design A: lay a flat sheet across the gap. Design B: fold the sheet back and forth like a fan to make a folded beam. Here's the secret the fan-fold hides — folds act like tiny walls standing on edge, and paper standing on its edge is much harder to bend than paper lying flat. Same paper, different shape, different strength. That's why engineers imagine MORE than one way before they build.",
      difficulty: "intro",
      assetRefs: ["img-bridge-designs"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two ideas. Flat paper: floppy. Folded paper: strong. Touch flat. Touch folded. Say 'strong' for the folded one if you can.",
            responseMode: "pointing",
            supports: ["one design shown at a time", "single-word label 'strong' in place of an explanation"],
          },
          NON_VERBAL: {
            prompt: "Design A bends down when pennies land. Design B stays up. Watch both, then tap the design that stays up.",
            responseMode: "pointing",
            supports: ["animated sag comparison", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "forge-guided-01",
      title: "Spot the constraint",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's sort one together. Remember: constraints are LIMITS — things you cannot go over or break. In the bridge challenge, which of these is a constraint?",
      difficulty: "core",
      assetRefs: ["img-bridge-problem"],
      choices: [
        { id: "materials", label: "You may use only two sheets of paper and one arm's length of tape", correct: true },
        { id: "criterion", label: "The bridge must hold 20 pennies without collapsing", correct: false },
        { id: "pretty", label: "The bridge should look beautiful", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "A constraint is a limit. Tap the card that shows a limit on materials.",
            responseMode: "selection",
            supports: ["cards read aloud on touch with limit icon", "choices reduced to two on a miss"],
          },
        },
      },
    },
    {
      id: "forge-guided-02",
      title: "Compare the two bridges",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Time to compare ideas against our criterion — holding 20 pennies. Think about the tiny standing walls the folds make. Tap the design more likely to meet the criterion.",
      difficulty: "core",
      assetRefs: ["img-bridge-designs"],
      choices: [
        { id: "folded", label: "Design B: the folded beam", correct: true },
        { id: "flat", label: "Design A: the flat sheet", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which bridge holds more pennies? Tap it.",
            responseMode: "pointing",
            supports: ["designs spoken aloud on touch", "one-question prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the bridge that will NOT sag when the pennies land.",
            responseMode: "pointing",
            supports: ["two large design targets", "sag animation replays on request"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a flat paper strip, then an accordion-folded strip. Let them bend, press, and wave each. Then hold both out and see which they reach for or press on when you push a penny into their hands — narrate 'floppy' and 'strong' as they explore.",
            responseMode: "manipulation",
            supports: ["flat-vs-folded strip exploration kit", "reach-and-press observation with narrated labels"],
          },
        },
      },
    },
    {
      id: "forge-guided-03",
      title: "Plan a fair test",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "PLAN time. We want to find out whether folding — and only folding — makes the bridge stronger. A fair test changes exactly ONE thing between tries. Between Test 1 and Test 2, what should be different?",
      difficulty: "core",
      assetRefs: ["img-fair-test"],
      choices: [
        { id: "one-var", label: "Only the paper shape — flat in one test, folded in the other", correct: true },
        { id: "two-var", label: "The paper shape AND the size of the gap", correct: false },
        { id: "no-var", label: "Nothing — keep both tests exactly the same", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "A fair test changes one thing. Tap the plan card where only the paper shape is different.",
            responseMode: "selection",
            supports: ["same/different icons on each plan card", "side-by-side test picture stays on screen"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "forge-form-01",
      title: "Check: define a new problem",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "New situation, same ASK skill. At recess, soccer balls keep rolling off the field into the creek. Which sentence best DEFINES the problem the way an engineer would?",
      difficulty: "core",
      choices: [
        {
          id: "define",
          label: "Balls roll into the creek; we need a way to stop them that doesn't block the players",
          correct: true,
        },
        { id: "solution", label: "We should build a big fence right away", correct: false },
        { id: "complaint", label: "Recess is basically ruined now", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the card that tells WHAT goes wrong and WHAT a fix must do — not a fix, not a complaint.",
            responseMode: "selection",
            supports: ["problem/solution/feeling icons on the cards", "cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "forge-form-02",
      title: "Check: read the test data",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The class ran the fair test and charted the results: the flat bridge held 8 pennies, the folded bridge held 25. Which claim does this data actually support?",
      difficulty: "core",
      assetRefs: ["img-test-data"],
      choices: [
        { id: "folds-help", label: "Folding the paper made the bridge hold more pennies", correct: true },
        { id: "flat-wins", label: "The flat bridge held more pennies than the folded one", correct: false },
        { id: "never", label: "Paper bridges can never hold pennies", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the chart. Which bridge won? Tap its bar, then say 'folded' if you can.",
            responseMode: "pointing",
            supports: ["taller-bar comparison highlighted", "single-word answer accepted"],
          },
          NON_VERBAL: {
            prompt: "Tap the bar on the chart that shows the stronger bridge.",
            responseMode: "pointing",
            supports: ["bars as tap targets with penny counts spoken", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "forge-form-03",
      title: "Check: what goes in the notebook?",
      skillId: "ngss.eng.3-5.notebook",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Your test just finished and your engineering notebook is open. Tap BOTH things that belong on the page so future-you can use it.",
      difficulty: "core",
      assetRefs: ["img-notebook-page"],
      choices: [
        { id: "sketch", label: "A quick sketch of the bridge you tested", correct: true },
        { id: "result", label: "The number of pennies it held before collapsing", correct: true },
        { id: "vague", label: "Just the words 'it went fine' and nothing else", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the two cards a notebook needs: the drawing card and the number card.",
            responseMode: "selection",
            supports: ["cards shown with sketch and number icons", "confirmation chime after each correct tap"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "forge-reteach-01",
      title: "Reteach: win conditions vs. rules of the game",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Criteria and constraints still tangled? Forget the fancy words — think about a board game. Every game has a way to WIN, and rules you MUST follow while playing. You win checkers by capturing all the pieces; the rule is you can only move on the dark squares. Our bridge is a game too. Way to win: hold 20 pennies. Rules while playing: two sheets of paper, a little tape, finish today. When you meet a new challenge, ask two game questions: 'How do I win?' — those are your criteria. 'What am I not allowed to do?' — those are your constraints.",
      difficulty: "intro",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Like a game. How do you WIN? Hold the pennies. What are the RULES? Two papers. Touch the win card, touch the rules card, and say 'win' or 'rules' as you go.",
            responseMode: "pointing",
            supports: ["win/rules cards with trophy and stop-sign icons", "single-word echo invited at each card"],
          },
        },
      },
    },
    {
      id: "forge-reteach-02",
      title: "Reteach: the head-start race",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here's another way to feel what 'fair test' means. Imagine two runners race — but one starts halfway down the track. When she wins, can you tell if she's faster? No! The head start ruins the answer. Tests work the same way. If we test the folded bridge over a small gap and the flat bridge over a big gap, the folded bridge got a head start — so the pennies can't tell us if the FOLDS did the work. Keep everything identical except the one thing you're curious about. Then the result has only one possible explanation.",
      difficulty: "intro",
      assetRefs: ["img-fair-test"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two runners. One starts in the middle. Not fair! Point at the runner with the head start, and say 'not fair' if you can.",
            responseMode: "pointing",
            supports: ["race picture with one idea at a time", "two-word response invited, pointing accepted alone"],
          },
          NON_VERBAL: {
            prompt: "Watch the race where one runner starts halfway. Tap the runner whose head start makes the race unfair.",
            responseMode: "pointing",
            supports: ["animated race replay", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: roll two toy cars down one ramp together — a fair race. Then give one car a big shove — unfair. Repeat the pair a few times, then pause with both cars at the top and wait; let the learner reach for or push a car to restart, narrating 'same... fair!' and 'push... not fair!'.",
            responseMode: "gesture",
            supports: ["two-car ramp kit", "repeat-on-reach routine with fair/unfair narration"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "forge-ind-01",
      title: "Constraint hunt: the pet-food scoop",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "On your own now. A new challenge card reads: 'Design a pet-food scoop. It must hold exactly one cup of kibble. You may only use materials from the recycling bin.' Which part is the CONSTRAINT?",
      difficulty: "core",
      choices: [
        { id: "bin", label: "Only materials from the recycling bin may be used", correct: true },
        { id: "cup", label: "The scoop must hold exactly one cup of kibble", correct: false },
        { id: "fact", label: "Most dogs eat two meals a day", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Find the LIMIT in the scoop challenge. Tap the card with the stop-sign icon that matches it.",
            responseMode: "selection",
            supports: ["limit and goal icons on the cards", "cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "forge-ind-02",
      title: "Sort the bridge rules",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Here are four statements from the bridge challenge, shuffled. Drag each one into the right bucket: CRITERIA (how we win) or CONSTRAINTS (limits we can't break).",
      difficulty: "core",
      assetRefs: ["img-bridge-problem"],
      choices: [
        { id: "hold", label: "Holds 20 pennies without collapsing", value: "zone-criteria" },
        { id: "span", label: "Reaches all the way across the 20 cm gap", value: "zone-criteria" },
        { id: "paper", label: "Uses no more than two sheets of paper", value: "zone-constraints" },
        { id: "time", label: "Is finished before the end of class", value: "zone-constraints" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two buckets: WIN and RULES. Drag each card where it belongs.",
            responseMode: "manipulation",
            supports: ["buckets renamed win/rules with icons", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each statement card into the trophy bucket (goals) or the stop-sign bucket (limits).",
            responseMode: "manipulation",
            supports: ["icon-labeled buckets", "snap-to-zone assistance"],
          },
        },
      },
    },
    {
      id: "forge-ind-03",
      title: "Improve the sagging bridge",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "IMPROVE step. Your bridge held 12 pennies, then slowly sagged in the middle until they spilled. Use that clue from the test. What's the smartest next move?",
      difficulty: "stretch",
      choices: [
        { id: "target", label: "Strengthen the middle — add a fold or a rolled tube right where it sagged", correct: true },
        { id: "restart", label: "Throw the design away and start over with a brand-new material", correct: false },
        { id: "hope", label: "Test the same design again without changing anything", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The middle sagged. Fix the middle. Tap the fix-the-middle card.",
            responseMode: "selection",
            supports: ["sag location highlighted on the bridge picture", "cards read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "The bridge picture shows where it drooped. Tap the repair card that fixes that exact spot.",
            responseMode: "selection",
            supports: ["droop spot pulsing on the diagram", "repair cards with icons"],
          },
        },
      },
    },
    {
      id: "forge-ind-04",
      title: "Notebook entry: sketch your test",
      skillId: "ngss.eng.3-5.notebook",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Open your engineering notebook and record today's test so future-you can trust it: draw the bridge you tested, add an arrow labeling the folds, and write the number of pennies it held.",
      difficulty: "core",
      assetRefs: ["img-notebook-page"],
      rubric: {
        criteria: [
          {
            id: "sketch-content",
            description: "The sketch shows the tested design's key feature (the folds) recognizably",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Drawing does not show a bridge or omits the folds entirely." },
              { score: 2, label: "Developing", descriptor: "Bridge recognizable; folds present but unlabeled or unclear." },
              { score: 3, label: "Secure", descriptor: "Bridge with folds clearly drawn and labeled with an arrow or word." },
            ],
          },
          {
            id: "data-recording",
            description: "The result (pennies held) is recorded with the sketch",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No result recorded anywhere on the page." },
              { score: 2, label: "Developing", descriptor: "Result recorded after a reminder, or number present but unlabeled." },
              { score: 3, label: "Secure", descriptor: "Penny count recorded and connected to the sketch unprompted." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Build your notebook page with stickers: drag the bridge sticker, the folds arrow, and the penny-number tile onto the page.",
            responseMode: "manipulation",
            supports: ["sticker palette replaces freehand drawing and writing", "page zones highlight where each sticker goes"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: after co-testing the real paper bridge, help the learner press the folded strip onto a glue page and stamp penny prints beside it — a real-object record of what was tried. Photograph the page as the notebook entry.",
            responseMode: "manipulation",
            supports: ["glue-page real-object recording kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "forge-ind-05",
      title: "Design your own fair test",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You wonder: does MORE TAPE make the folded bridge stronger? Design the fair test yourself. Which plan will actually answer your question?",
      difficulty: "stretch",
      choices: [
        {
          id: "fair",
          label: "Build two identical folded bridges over the same gap; give one 2 tape strips and the other 4",
          correct: true,
        },
        { id: "twovars", label: "Give the flat bridge 2 strips and the folded bridge 4 strips", correct: false },
        { id: "gap", label: "Put the 4-strip bridge over a wider gap to make it a real challenge", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "forge-trans-01",
      title: "Engineer thinking at breakfast",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "The design cycle follows you home. Saturday morning: your first pancake comes out burned on the outside and gooey inside. You have batter left. What would an engineer at the IMPROVE step do?",
      difficulty: "stretch",
      choices: [
        { id: "iterate", label: "Change one thing — turn the heat down — and cook the next pancake as a new test", correct: true },
        { id: "quit", label: "Give up — this pan clearly can't make pancakes", correct: false },
        { id: "everything", label: "Change the heat, the pan, AND the recipe all at once", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pancake burned. Change ONE thing. Tap the one-change card.",
            responseMode: "selection",
            supports: ["'1' badge on the correct strategy icon", "cards read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "The pancake test failed. Tap the plan card that changes exactly one thing for the next try.",
            responseMode: "selection",
            supports: ["change-count icons on each card", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "forge-trans-02",
      title: "Find a problem worth solving",
      skillId: "ngss.eng.3-5.ETS1-2",
      type: "voice",
      phase: "transfer",
      prompt:
        "Real engineers find their own problems. Look around the room you're in right now and pick one small annoyance — a door that slams, tangled charger cables, a backpack that tips over. Tell me the problem, then describe TWO different ways you could fix it, and say which one you'd build first and why.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "multiple-solutions",
            description: "Generates more than one distinct solution to the chosen problem",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names a problem but offers no solution, or one solution restated twice." },
              { score: 2, label: "Developing", descriptor: "Offers two solutions but they differ only in a tiny detail." },
              { score: 3, label: "Secure", descriptor: "Offers two genuinely different approaches to the same problem." },
            ],
          },
          {
            id: "reasoned-comparison",
            description: "Chooses between solutions using a reason tied to criteria or constraints",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Picks a favorite with no reason ('it's cooler')." },
              { score: 2, label: "Developing", descriptor: "Gives a reason, but not tied to a criterion or constraint (cost, materials, effectiveness)." },
              { score: 3, label: "Secure", descriptor: "Justifies the choice with a criterion or constraint ('cheaper', 'uses stuff we have', 'stops the slam better')." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find one problem in your room. Point at it or say its name. Then point at or name one thing that could fix it.",
            responseMode: "single_word",
            supports: ["problem-and-fix reduced to two single-word turns", "photo menu of common room problems to point at"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "forge-summ-01",
      title: "The garden guard brief",
      skillId: "ngss.eng.3-5.ETS1-1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final challenge briefing. The school garden's seedlings are being eaten by birds. Your build must let sunlight through, use only mesh and craft sticks, and be finished by Friday. Which pair correctly labels one criterion and one constraint?",
      difficulty: "stretch",
      choices: [
        {
          id: "correct-pair",
          label: "Criterion: lets sunlight reach the seedlings. Constraint: only mesh and craft sticks.",
          correct: true,
        },
        {
          id: "swapped",
          label: "Criterion: only mesh and craft sticks. Constraint: lets sunlight reach the seedlings.",
          correct: false,
        },
        {
          id: "solution-pair",
          label: "Criterion: birds are annoying. Constraint: build a scarecrow instead.",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "term-discrimination",
            description: "Distinguishes criteria (success measures) from constraints (limits) in a novel scenario",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Labels are swapped or applied to non-requirements even after re-reading." },
              { score: 2, label: "Developing", descriptor: "Correct pair chosen after one hint recalling the win/rules game frame." },
              { score: 3, label: "Secure", descriptor: "Correct pair chosen unaided on the first read." },
            ],
          },
          {
            id: "brief-comprehension",
            description: "Extracts requirements from a written design brief",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot point to where the brief states each requirement." },
              { score: 2, label: "Developing", descriptor: "Locates one requirement in the brief when asked." },
              { score: 3, label: "Secure", descriptor: "Points to the sunlight, materials, and deadline lines in the brief on request." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Read the garden brief. Tap the answer card where the trophy icon marks sunlight and the stop-sign icon marks the materials.",
            responseMode: "selection",
            supports: ["trophy/stop-sign icons embedded in each pair card", "brief lines highlighted as each card is previewed"],
          },
        },
      },
    },
    {
      id: "forge-summ-02",
      title: "Why test three times?",
      skillId: "ngss.eng.3-5.ETS1-3.test",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Maya tested her folded bridge three separate times and recorded 24, 25, and 23 pennies. Her friend says once was enough. Why is Maya's way better engineering?",
      difficulty: "stretch",
      assetRefs: ["img-test-data"],
      choices: [
        {
          id: "reliability",
          label: "Repeating the test shows the result is dependable, not a one-time fluke",
          correct: true,
        },
        { id: "first-wrong", label: "Because the first result of any test is always wrong", correct: false },
        { id: "pennies", label: "Because she needed to use up all the pennies in the jar", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "repetition-reasoning",
            description: "Explains repetition as evidence of reliability",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses a non-reliability reason, or 'more is better' with no why." },
              { score: 2, label: "Developing", descriptor: "Chooses correctly; explanation restates 'to be sure' without mentioning results agreeing." },
              { score: 3, label: "Secure", descriptor: "Chooses correctly and notes the three close results (23–25) back each other up." },
            ],
          },
          {
            id: "data-use",
            description: "Reads and uses the actual numbers from Maya's tests",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Does not reference any of Maya's numbers." },
              { score: 2, label: "Developing", descriptor: "References one of the results when prompted." },
              { score: 3, label: "Secure", descriptor: "Cites that all three results cluster near 24 without prompting." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Maya tested three times: 24, 25, 23. Tap the reason card showing three check marks that agree.",
            responseMode: "selection",
            supports: ["three-check-marks icon on the reliability card", "cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "forge-summ-03",
      title: "Redesign for the 30 cm gap",
      skillId: "ngss.eng.3-5.ETS1-3.iterate",
      type: "draw",
      phase: "summative",
      prompt:
        "Your final commission: the class record bridge (folded, 25 pennies) must now cross a WIDER gap — 30 cm. Use everything the data taught you. Draw your improved design, label the change you made, and write one sentence saying which test result convinced you to make it.",
      difficulty: "stretch",
      assetRefs: ["img-test-data"],
      rubric: {
        criteria: [
          {
            id: "data-driven-change",
            description: "The redesign responds to evidence from testing, not random novelty",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Change is unrelated to any test result (decoration, color, random shape)." },
              { score: 2, label: "Developing", descriptor: "Change plausibly helps but the cited evidence is vague ('folds are good')." },
              { score: 3, label: "Secure", descriptor: "Change targets the wider-span problem and cites the flat-vs-folded data as the reason." },
            ],
          },
          {
            id: "design-communication",
            description: "The drawing communicates the design clearly enough for someone else to build",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Drawing cannot be read as a bridge; no labels." },
              { score: 2, label: "Developing", descriptor: "Bridge and gap recognizable; the changed part labeled or pointed to." },
              { score: 3, label: "Secure", descriptor: "Bridge, 30 cm gap, and labeled change all clear; a classmate could build it." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Build your improved 30 cm bridge on the canvas: drag fold pieces, tube pieces, and tape stickers into place, then drag the label arrow to your big change.",
            responseMode: "manipulation",
            supports: ["parts palette replaces freehand drawing", "label arrow sticker replaces the written sentence"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: widen the real book gap and offer paper strips folded three different ways. Let the learner place, press, and re-place strips across the gap; when one holds the pennies, celebrate and photograph the build as their design record.",
            responseMode: "manipulation",
            supports: ["real wider-gap testing kit with pre-folded strips", "photographed build as the summative work sample"],
          },
        },
      },
    },
  ],
};

export const forgeStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ngss.eng.3-5.ETS1-1",
    "ngss.eng.3-5.ETS1-2",
    "ngss.eng.3-5.ETS1-3.test",
    "ngss.eng.3-5.ETS1-3.iterate",
    "ngss.eng.3-5.notebook",
  ],
  releaseNotes:
    "Version 2.0.0: full engineering-design instructional sequence built around one anchor challenge (a 20 cm paper bridge holding 20 pennies) and Forge's ASK–IMAGINE–PLAN–CREATE–IMPROVE cycle — defining problems with criteria and constraints, comparing solutions, planning fair tests, improving from data, and keeping an engineering notebook — with authored pointing, selection, manipulation, and real-materials variants on every low-communication level claimed, rubrics for notebook, performance, and summative evidence, and six checksum-verified inline-SVG diagrams including a fair-test comparison and a results bar chart.",
});
