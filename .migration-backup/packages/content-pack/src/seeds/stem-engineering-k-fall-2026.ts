/**
 * STEM Engineering, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the
 * `ngss-engineering-design-k-2` graph (K-2-ETS1): ASK what a design must
 * do (ngss.engineering.K.ETS1), SKETCH a possible solution
 * (ngss.engineering.1.ETS1), and COMPARE test results to choose an
 * improvement (ngss.engineering.2.ETS1). The arc runs a classroom design
 * story — getting Teddy across the puddle — through the whole design
 * loop: direct instruction → guided practice → formative checks →
 * reteaching → independent practice → transfer → summative evidence.
 *
 * Inline-SVG assets (the ask-imagine-create-test-improve loop, the teddy
 * and puddle problem, two tested bridges, a block test chart, a pencil
 * sketch plan, a materials tray) keep the pack self-contained; every
 * asset is checksum-verified by the publish floor. Every activity
 * declares its functioning levels explicitly, and every LOW_VERBAL /
 * NON_VERBAL / PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const DESIGN_LOOP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 210'><rect x='85' y='8' width='70' height='26' rx='9' fill='#f39c12' stroke='#9c640c' stroke-width='2'/><text x='120' y='26' font-size='13' text-anchor='middle' fill='#3d2800'>ASK</text><rect x='165' y='62' width='70' height='26' rx='9' fill='#9b59b6' stroke='#5b2c6f' stroke-width='2'/><text x='200' y='80' font-size='12' text-anchor='middle' fill='#fff'>IMAGINE</text><rect x='140' y='150' width='70' height='26' rx='9' fill='#27ae60' stroke='#145a32' stroke-width='2'/><text x='175' y='168' font-size='12' text-anchor='middle' fill='#fff'>CREATE</text><rect x='30' y='150' width='70' height='26' rx='9' fill='#2980b9' stroke='#154360' stroke-width='2'/><text x='65' y='168' font-size='13' text-anchor='middle' fill='#fff'>TEST</text><rect x='5' y='62' width='70' height='26' rx='9' fill='#c0392b' stroke='#641e16' stroke-width='2'/><text x='40' y='80' font-size='12' text-anchor='middle' fill='#fff'>IMPROVE</text><g stroke='#555' stroke-width='3' fill='#555'><line x1='160' y1='31' x2='185' y2='56'/><polygon points='180,58 190,62 187,50'/><line x1='196' y1='92' x2='183' y2='144'/><polygon points='177,140 183,152 189,142'/><line x1='136' y1='163' x2='106' y2='163'/><polygon points='108,157 96,163 108,169'/><line x1='55' y1='146' x2='42' y2='94'/><polygon points='36,98 40,86 48,96'/><line x1='53' y1='58' x2='80' y2='33'/><polygon points='74,31 86,28 80,40'/></g></svg>`;
const PUDDLE_GAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 105'><line x1='5' y1='92' x2='235' y2='92' stroke='#8d6e63' stroke-width='4'/><circle cx='24' cy='30' r='6' fill='#8a5a2b'/><circle cx='44' cy='30' r='6' fill='#8a5a2b'/><circle cx='34' cy='41' r='13' fill='#b5651d'/><circle cx='29' cy='38' r='2.2' fill='#2c1600'/><circle cx='39' cy='38' r='2.2' fill='#2c1600'/><ellipse cx='34' cy='70' rx='16' ry='14' fill='#b5651d'/><ellipse cx='34' cy='72' rx='8' ry='7' fill='#e0b085'/><ellipse cx='120' cy='90' rx='52' ry='11' fill='#74b9ff' stroke='#3a77b5' stroke-width='2'/><g stroke='#a04000' stroke-width='2'><rect x='192' y='72' width='16' height='16' fill='#e67e22'/><rect x='210' y='72' width='16' height='16' fill='#f5b041'/><rect x='201' y='55' width='16' height='16' fill='#e67e22'/></g></svg>`;
const TWO_BRIDGES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 120'><line x1='5' y1='108' x2='255' y2='108' stroke='#8d6e63' stroke-width='4'/><rect x='20' y='80' width='13' height='28' fill='#8d6e63' stroke='#5d4636' stroke-width='2'/><rect x='92' y='80' width='13' height='28' fill='#8d6e63' stroke='#5d4636' stroke-width='2'/><path d='M26 82 Q62 104 99 82' stroke='#d5d8dc' stroke-width='6' fill='none'/><rect x='150' y='80' width='13' height='28' fill='#8d6e63' stroke='#5d4636' stroke-width='2'/><rect x='224' y='80' width='13' height='28' fill='#8d6e63' stroke='#5d4636' stroke-width='2'/><path d='M156 80 Q193 46 231 80' stroke='#e67e22' stroke-width='7' fill='none'/><rect x='180' y='50' width='26' height='11' rx='3' fill='#c0392b'/><circle cx='186' cy='63' r='4.5' fill='#333'/><circle cx='200' cy='63' r='4.5' fill='#333'/></svg>`;
const TEST_CHART_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 165'><line x1='12' y1='140' x2='188' y2='140' stroke='#333' stroke-width='3'/><g fill='#3498db' stroke='#1b567c' stroke-width='2'><rect x='44' y='124' width='24' height='15'/><rect x='44' y='108' width='24' height='15'/><rect x='44' y='92' width='24' height='15'/></g><g fill='#e67e22' stroke='#a04000' stroke-width='2'><rect x='124' y='124' width='24' height='15'/><rect x='124' y='108' width='24' height='15'/><rect x='124' y='92' width='24' height='15'/><rect x='124' y='76' width='24' height='15'/><rect x='124' y='60' width='24' height='15'/><rect x='124' y='44' width='24' height='15'/></g><text x='56' y='158' font-size='13' text-anchor='middle' fill='#333'>Tower 1</text><text x='136' y='158' font-size='13' text-anchor='middle' fill='#333'>Tower 2</text></svg>`;
const SKETCH_PLAN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 130'><g stroke='#dde6f0' stroke-width='1'><line x1='0' y1='25' x2='220' y2='25'/><line x1='0' y1='50' x2='220' y2='50'/><line x1='0' y1='75' x2='220' y2='75'/><line x1='0' y1='100' x2='220' y2='100'/><line x1='40' y1='0' x2='40' y2='130'/><line x1='90' y1='0' x2='90' y2='130'/><line x1='140' y1='0' x2='140' y2='130'/></g><line x1='30' y1='55' x2='160' y2='55' stroke='#555' stroke-width='3' stroke-dasharray='7 5'/><line x1='50' y1='55' x2='50' y2='100' stroke='#555' stroke-width='3' stroke-dasharray='7 5'/><line x1='140' y1='55' x2='140' y2='100' stroke='#555' stroke-width='3' stroke-dasharray='7 5'/><text x='95' y='45' font-size='13' text-anchor='middle' fill='#c0392b'>A</text><text x='60' y='85' font-size='13' fill='#c0392b'>B</text><polygon points='178,112 204,86 212,94 186,120' fill='#f4d03f' stroke='#a8830a' stroke-width='2'/><polygon points='178,112 186,120 174,124' fill='#f2c9a0'/></svg>`;
const MATERIALS_TRAY_ENG_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 115'><rect x='8' y='14' width='224' height='90' rx='12' fill='#f0e6d2' stroke='#b8a37e' stroke-width='3'/><g fill='#d9b382' stroke='#a67c52' stroke-width='2'><rect x='22' y='32' width='72' height='8' rx='4'/><rect x='28' y='46' width='72' height='8' rx='4'/><rect x='22' y='60' width='72' height='8' rx='4'/></g><circle cx='142' cy='52' r='19' fill='#95a5a6' stroke='#5f6a6a' stroke-width='2'/><circle cx='142' cy='52' r='8' fill='#f0e6d2'/><polygon points='188,30 216,30 211,66 193,66' fill='#ecf0f1' stroke='#aab7b8' stroke-width='2'/><path d='M24 88 q14 -12 28 0 t28 0 t28 0 t28 0' stroke='#8e44ad' stroke-width='3' fill='none'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "stem-engineering-k-fall-2026",
  title: "Stem Engineering K — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "stem_engineering",
  gradeBand: "K",
  skillGraphRefs: ["ngss-engineering-design-k-2"],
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
        "Full spoken and written prompts with design-loop and build visuals; learners respond by selecting, speaking, dragging materials, or drawing plans without additional scaffolds.",
      supports: ["read-aloud prompt audio", "design-loop stage highlighted during every activity"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Prompts are chunked into one design-loop step at a time with a modeled example before each practice item; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["modeled example before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Design items accept a single word ('bridge', 'more') or a touch; prompts are re-authored to ask for one word or a tap on the winning design instead of an explanation.",
      supports: ["single-word answer stems", "tap-the-design answering"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by pointing, tapping, or dragging; design evidence comes from tapping the stronger build, dragging materials onto the plan, or arranging picture pieces, never from speech.",
      supports: ["tap-the-winning-build answering", "drag-materials-to-plan boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real-object building and joint attention: the facilitator presents a toy bear, a water tray, blocks, and craft materials; design understanding is observed from the learner placing a plank across the gap, stacking blocks, pushing the car over a bridge, or reaching for the build that held, rather than symbol selection.",
      supports: ["bear, blocks, and water-tray kit mirrored on screen", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-design-loop",
      kind: "inline_svg",
      src: DESIGN_LOOP_SVG,
      alt: "The engineering design loop: five arrows connect the steps ASK, IMAGINE, CREATE, TEST, and IMPROVE in a circle.",
    },
    {
      id: "img-puddle-gap",
      kind: "inline_svg",
      src: PUDDLE_GAP_SVG,
      alt: "A brown teddy bear standing on one side of a wide blue puddle, with orange building blocks waiting on the other side.",
    },
    {
      id: "img-two-bridges",
      kind: "inline_svg",
      src: TWO_BRIDGES_SVG,
      alt: "Two block bridges side by side: the left bridge's flat gray paper deck sags in the middle, while the right bridge's orange arched deck holds a red toy car on top.",
    },
    {
      id: "img-test-chart",
      kind: "inline_svg",
      src: TEST_CHART_SVG,
      alt: "A block picture chart of test results: Tower 1's stack shows it held three blocks, and Tower 2's taller stack shows it held six blocks.",
    },
    {
      id: "img-sketch-plan",
      kind: "inline_svg",
      src: SKETCH_PLAN_SVG,
      alt: "A pencil sketch of a bridge plan on grid paper: a dashed deck labeled A, dashed legs labeled B, and a yellow pencil resting beside the drawing.",
    },
    {
      id: "img-materials-tray-eng",
      kind: "inline_svg",
      src: MATERIALS_TRAY_ENG_SVG,
      alt: "A tray of building materials: three craft sticks, a gray roll of tape, a white paper cup, and a wavy piece of purple string.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "eng-k-inst-01",
      title: "Engineers ask first",
      skillId: "ngss.engineering.K.ETS1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Meet our problem: Teddy is stuck! A big puddle blocks his path, and he must get across WITHOUT touching the water. Engineers never grab materials first — they ASK first. Watch me ask like an engineer: Who needs help? Teddy. What is the problem? The puddle blocks his path. What must our fix DO? Carry Teddy over the water. Now we know exactly what to build!",
      difficulty: "intro",
      assetRefs: ["img-puddle-gap", "img-design-loop"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Teddy. Puddle. Stuck! Ask: what must the fix do? Point to Teddy, then point across the puddle.",
            responseMode: "pointing",
            supports: ["scene parts highlight as they are named", "one question spoken at a time"],
          },
          NON_VERBAL: {
            prompt: "Tap Teddy, then tap the far side of the puddle he needs to reach.",
            responseMode: "pointing",
            supports: ["tap-along scene highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set a toy bear on one side of a water tray. Let the learner watch you try to walk the bear forward and stop at the water, saying 'uh oh.' Offer the bear and watch whether the learner reaches toward the far side, pushes the bear along the edge, or looks between bear and water.",
            responseMode: "gesture",
            supports: ["bear and water-tray kit", "problem-noticing observation protocol"],
          },
        },
      },
    },
    {
      id: "eng-k-inst-02",
      title: "Draw the plan before you build",
      skillId: "ngss.engineering.1.ETS1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Engineers draw their idea BEFORE they build it — that drawing is called a PLAN or a SKETCH. Look at this bridge plan: the dashed line A is the road part where Teddy walks, and the dashed lines B are the legs that hold the road up. A plan lets us see the whole idea, share it with friends, and fix mistakes with an eraser instead of a broken bridge!",
      difficulty: "intro",
      assetRefs: ["img-sketch-plan"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Draw first, build second. A: the road. B: the legs. Point to A. Point to B.",
            responseMode: "pointing",
            supports: ["plan parts highlight as they are named", "one label spoken at a time"],
          },
          NON_VERBAL: {
            prompt: "Tap the road part of the plan. Then tap a leg that holds it up.",
            responseMode: "pointing",
            supports: ["tap-along plan highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "eng-k-inst-03",
      title: "Test, count, compare",
      skillId: "ngss.engineering.2.ETS1",
      type: "narration",
      phase: "instruction",
      prompt:
        "How do engineers pick the best design? They TEST and COMPARE! Two teams built towers, and we tested each one by loading blocks on top until it wobbled. Read the chart: Tower 1 held three blocks, Tower 2 held six. The chart doesn't lie — comparing test results tells us Tower 2 is stronger, and that Tower 1 needs improving. Numbers from tests beat guessing every time!",
      difficulty: "intro",
      assetRefs: ["img-test-chart", "img-design-loop"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tower 1: three blocks. Tower 2: six blocks. Point to the taller stack — the winner.",
            responseMode: "pointing",
            supports: ["chart bars count aloud on touch", "one comparison spoken at a time"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "eng-k-guided-01",
      title: "Pick the engineer's question",
      skillId: "ngss.engineering.K.ETS1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's ask together. Teddy still needs to get across the puddle. Which question helps the engineer MOST before building?",
      difficulty: "intro",
      assetRefs: ["img-puddle-gap"],
      choices: [
        { id: "c1", label: "How wide is the puddle our bridge must cross?", correct: true },
        { id: "c2", label: "What color is Teddy's bow?", correct: false },
        { id: "c3", label: "What snack should we eat after building?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which question helps us build? Tap it.",
            responseMode: "selection",
            supports: ["questions read aloud on touch", "reduced choice set of two"],
          },
        },
      },
    },
    {
      id: "eng-k-guided-02",
      title: "Why draw it first?",
      skillId: "ngss.engineering.1.ETS1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Nia grabs a pencil and sketches her bridge idea before touching a single block. Think with me: why is drawing first a smart engineer move?",
      difficulty: "core",
      assetRefs: ["img-sketch-plan"],
      choices: [
        { id: "c1", label: "A drawing lets us share the idea and fix mistakes before we build", correct: true },
        { id: "c2", label: "Drawings magically make the blocks stronger", correct: false },
        { id: "c3", label: "Engineers only draw when they are bored", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "eng-k-guided-03",
      title: "Tap the bridge that passed",
      skillId: "ngss.engineering.2.ETS1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Test time together! Both bridges got the toy-car test. One deck sagged into the water line; one held the car high and dry. Tap the bridge that PASSED the test.",
      difficulty: "core",
      assetRefs: ["img-two-bridges"],
      choices: [
        { id: "arched", label: "The arched bridge holding the car", correct: true },
        { id: "saggy", label: "The flat bridge sagging in the middle", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the strong bridge.",
            responseMode: "pointing",
            supports: ["bridges replay their test on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Watch each bridge take the car test. Tap the bridge that held the car up.",
            responseMode: "pointing",
            supports: ["large bridge targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build one floppy paper bridge and one sturdy block bridge across a small gap. Help the learner push a toy car onto each; let the paper one sag. Then offer the car again and observe which bridge the learner pushes it toward.",
            responseMode: "manipulation",
            supports: ["two real mini-bridges and a toy car", "re-offer-the-car observation protocol"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "eng-k-form-01",
      title: "Check: the splashing water table",
      skillId: "ngss.engineering.K.ETS1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Now you try on your own. The classroom water table keeps splashing water all over the floor. What should a kindergarten engineer do FIRST?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "Ask what the fix must do — like 'keep the water off the floor'", correct: true },
        { id: "c2", label: "Grab tape and stick it everywhere as fast as possible", correct: false },
        { id: "c3", label: "Move the whole class to a different room forever", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the first-step card: the asking face with the question mark, or the grabbing hands.",
            responseMode: "selection",
            supports: ["icon cards replace text answers", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "eng-k-form-02",
      title: "Check: read the tower chart",
      skillId: "ngss.engineering.2.ETS1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Look at the test chart by yourself. Tower 1 held three blocks before wobbling; Tower 2 held six. The builders can keep improving one design. Which should they keep, and what says so?",
      difficulty: "core",
      assetRefs: ["img-test-chart"],
      choices: [
        { id: "c1", label: "Tower 2 — the test showed it held more blocks", correct: true },
        { id: "c2", label: "Tower 1 — three is a lucky number", correct: false },
        { id: "c3", label: "Neither — testing towers ruins them", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three blocks or six blocks — which tower won? Say one or two.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "chart bars count aloud on touch"],
          },
        },
      },
    },
    {
      id: "eng-k-form-03",
      title: "Check: name the engineer's drawing",
      skillId: "ngss.engineering.1.ETS1",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Before building, an engineer draws the idea on paper. What do we call that drawing? Say the word.",
      expectedAnswer: "a plan|plan|the plan|a sketch|sketch|a design|design",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The drawing of the idea. Say the word: plan.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "eng-k-reteach-01",
      title: "Reteach: three fingers, three questions",
      skillId: "ngss.engineering.K.ETS1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's learn the ASK step a hands-on way. Hold up three fingers! First finger — WHO needs help? Touch it and say: Teddy. Second finger — WHAT is in the way? The puddle. Third finger — what must the fix DO? Carry Teddy over the water. Three fingers, three questions, every time. When your fingers are done, you're ready to build!",
      difficulty: "intro",
      assetRefs: ["img-puddle-gap"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Finger one: who? Finger two: what's wrong? Finger three: fix does what? Touch each finger with me.",
            responseMode: "gesture",
            supports: ["finger-count modeling animation", "one question spoken per finger"],
          },
          NON_VERBAL: {
            prompt: "Copy me: hold up one finger, two fingers, three fingers as each question card appears.",
            responseMode: "gesture",
            supports: ["copy-the-motion modeling", "question cards use pictures, not words"],
          },
        },
      },
    },
    {
      id: "eng-k-reteach-02",
      title: "Reteach: slow-motion test day",
      skillId: "ngss.engineering.2.ETS1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Test day again, nice and slow. Bridge A held the toy car for one second, then drooped. Bridge B held the car through the whole recess. A test is a message from the design. What is the test telling us?",
      difficulty: "intro",
      assetRefs: ["img-two-bridges"],
      choices: [
        { id: "c1", label: "Bridge B's design is stronger — build like B", correct: true },
        { id: "c2", label: "Bridge A wins because it finished its test faster", correct: false },
        { id: "c3", label: "Tests don't tell us anything about bridges", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "eng-k-ind-01",
      title: "What must the door fix do?",
      skillId: "ngss.engineering.K.ETS1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "All by yourself now. The classroom door SLAMS with a bang every time someone walks through, and it scares the reading corner. Ask like an engineer: what must the fix DO?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "Make the door close softly and quietly", correct: true },
        { id: "c2", label: "Paint the door a prettier color", correct: false },
        { id: "c3", label: "Play music louder than the slam", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Door goes BANG. The fix makes the door...? Say 'quiet' or tap the answer.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "answers read aloud on touch"],
          },
        },
      },
    },
    {
      id: "eng-k-ind-02",
      title: "Match materials to the plan",
      skillId: "ngss.engineering.1.ETS1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Your sketch shows a road part, legs, and something to hold it all together. Drag each material from the tray to the plan part it fits best: craft sticks, paper cups, and tape.",
      difficulty: "core",
      assetRefs: ["img-materials-tray-eng", "img-sketch-plan"],
      choices: [
        { id: "sticks", label: "Craft sticks — long and flat", value: "zone-road" },
        { id: "cups", label: "Paper cups — strong when upside down", value: "zone-legs" },
        { id: "tape", label: "Tape — sticky holder", value: "zone-joints" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sticks to the road. Cups to the legs. Tape to the joins. Drag each one.",
            responseMode: "manipulation",
            supports: ["plan zones speak their name on touch", "one material offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each material onto the glowing plan part where it belongs.",
            responseMode: "manipulation",
            supports: ["plan zones glow one at a time", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay two blocks with a gap between them and offer a craft stick, a cup, and tape one at a time. Watch for the learner to lay the stick across the gap; celebrate any bridging placement and model the rest.",
            responseMode: "manipulation",
            supports: ["real blocks-and-stick kit", "bridging-placement observation protocol"],
          },
        },
      },
    },
    {
      id: "eng-k-ind-03",
      title: "Find the bridge to improve",
      skillId: "ngss.engineering.2.ETS1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Engineers love a design that fails a test — it shows exactly what to make better! One of these bridges droops in the middle. Tap the bridge that needs IMPROVING.",
      difficulty: "core",
      assetRefs: ["img-two-bridges"],
      choices: [
        { id: "saggy", label: "The sagging flat bridge", correct: true },
        { id: "arched", label: "The arched bridge with the car", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the droopy bridge — the one to fix next.",
            responseMode: "pointing",
            supports: ["large bridge targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "eng-k-ind-04",
      title: "Leo's floating road",
      skillId: "ngss.engineering.1.ETS1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Leo's sketch shows a bridge road floating in the air with NO legs holding it up. He hasn't built anything yet. What should Leo do?",
      difficulty: "stretch",
      assetRefs: ["img-sketch-plan"],
      choices: [
        { id: "c1", label: "Fix the sketch — draw legs under the road before building", correct: true },
        { id: "c2", label: "Build it anyway — drawings don't have to make sense", correct: false },
        { id: "c3", label: "Rip up the paper and never draw a plan again", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "eng-k-ind-05",
      title: "Spot a problem like an engineer",
      skillId: "ngss.engineering.K.ETS1",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Put on your engineer eyes and look around the room you are in. Say one problem you spot — something tippy, drippy, squeaky, or stuck — and what a fix for it would need to DO.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "problem-identified",
            description: "Names a real, observable problem in the environment",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names an object with no problem attached ('the chair').",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a real problem with adult prompting or pointing support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a real problem someone actually has ('the door squeaks').",
              },
            ],
          },
          {
            id: "need-stated",
            description: "States what the fix must do, not what to buy",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Jumps to an object to buy or gives no fix at all.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "States the need ('stop the squeak') when asked what the fix should do.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously states the job the fix must do in do-words.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Point to a problem in your room. Say one word about it, like 'wobbly' or 'stuck.'",
            responseMode: "single_word",
            supports: ["point-plus-word response accepted", "facilitator confirms the problem"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "eng-k-trans-01",
      title: "Paper airplane test at home",
      skillId: "ngss.engineering.2.ETS1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Engineering at home! You fold two paper airplanes and test them in the hallway. Plane A glides past the couch; Plane B flops onto your toes. Which design should you fold again, and what is your evidence?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "Plane A — the hallway test showed it flew farther", correct: true },
        { id: "c2", label: "Plane B — it stayed close because it loves you", correct: false },
        { id: "c3", label: "Neither — every throw is random magic, so tests mean nothing", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "eng-k-trans-02",
      title: "Grandpa's sliding glasses",
      skillId: "ngss.engineering.K.ETS1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At Grandpa's house, his reading glasses keep sliding off the smooth table onto the floor. Be the family engineer: which question do you ask FIRST?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "What does a glasses-holder need to do to keep them from sliding?", correct: true },
        { id: "c2", label: "Why does Grandpa read so many books?", correct: false },
        { id: "c3", label: "Can we just buy a robot butler to catch them?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "eng-k-summ-01",
      title: "Choose with the chart",
      skillId: "ngss.engineering.2.ETS1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final engineering decision! The class can keep improving only ONE tower design. Look at the block chart one last time — Tower 1 held three blocks, Tower 2 held six. Which tower should the class keep, and why?",
      difficulty: "core",
      assetRefs: ["img-test-chart"],
      choices: [
        { id: "c1", label: "Tower 2, because the test showed it held twice as many blocks", correct: true },
        { id: "c2", label: "Tower 1, because it is shorter and cuter", correct: false },
        { id: "c3", label: "Flip a coin — test numbers are just decorations", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "evidence-use",
            description: "Bases the choice on the recorded test results",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses by looks, luck, or preference and ignores the chart.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses Tower 2 after recounting the chart blocks with support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses Tower 2 unaided and points to the chart as the reason.",
              },
            ],
          },
          {
            id: "comparison-language",
            description: "Compares the two results with more/fewer language (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Restates the choice with no comparison." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says Tower 2 'won' and names both block counts when asked.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States that six is more than three, so Tower 2 held more.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Count each chart stack by tapping its blocks. Then tap the tower the class should keep.",
            responseMode: "selection",
            supports: ["tap-to-count chart blocks", "large tower targets"],
          },
        },
      },
    },
    {
      id: "eng-k-summ-02",
      title: "Draw your bridge plan",
      skillId: "ngss.engineering.1.ETS1",
      type: "draw",
      phase: "summative",
      prompt:
        "Time to be the lead engineer! Draw YOUR plan for a bridge that gets Teddy across the puddle: draw the road part he walks on, the legs that hold it up out of the water, and mark with a letter or little picture what material each part is made of.",
      difficulty: "stretch",
      assetRefs: ["img-puddle-gap", "img-materials-tray-eng"],
      rubric: {
        criteria: [
          {
            id: "plan-parts",
            description: "Plan shows a deck and supports as separate, connected parts",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws Teddy or the puddle but no structure parts.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Draws a deck but supports are missing or floating unattached.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Draws a deck resting on supports that reach the ground on both sides.",
              },
            ],
          },
          {
            id: "solves-problem",
            description: "Planned bridge would carry Teddy over the water",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Bridge misses the puddle or dips into the water.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Bridge spans the puddle after a prompt to check both ends.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Bridge clearly spans bank to bank above the water, with materials marked.",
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
              "Drag the plan pieces — road, legs, and material stickers — onto the puddle picture to build your bridge plan.",
            responseMode: "manipulation",
            supports: ["plan-piece palette replaces freehand drawing", "snap-to-bank assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at the water tray, offer blocks and a plank. Invite the learner to place the plank so it reaches across; steady the far end if needed, then walk the toy bear over together. Photograph the build as the work sample.",
            responseMode: "manipulation",
            supports: ["water tray, plank, and bear kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "eng-k-summ-03",
      title: "Tell your design story",
      skillId: "ngss.engineering.K.ETS1",
      type: "voice",
      phase: "summative",
      prompt:
        "Tell the story of your Teddy bridge like a real engineer, in three parts: the PROBLEM you started with, what your fix had to DO, and how you would TEST that it works.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "problem-and-need",
            description: "States the problem and what the fix must do",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Describes the bridge only, with no problem or need.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "States the puddle problem; states the need after one prompt.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States both the problem and the fix's job without help.",
              },
            ],
          },
          {
            id: "test-description",
            description: "Describes an observable test of the design",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Says the bridge 'is good' with no way to check.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a test ('walk Teddy across') when asked how to check it.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously describes a test and what result would count as passing.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three little answers: What was wrong? What does your bridge do? How do we check? One word each is great.",
            responseMode: "single_word",
            supports: ["one question asked at a time", "picture cards for problem, fix, and test"],
          },
        },
      },
    },
  ],
};

export const stemEngineeringKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["ngss.engineering.K.ETS1", "ngss.engineering.1.ETS1", "ngss.engineering.2.ETS1"],
  releaseNotes:
    "Version 2.0.0: replaces the 5-item placeholder with a complete kindergarten engineering-design instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) that runs the ask-imagine-create-test-improve loop through a Teddy-across-the-puddle design story; adds explicit five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});
