/**
 * Coding — Grade 1 — Fall 2026.
 *
 * Complete authored instructional sequence for the `pixel` coding
 * tutor at grade 1, anchored on CSTA 1A skills from
 * `@aivo/skill-graphs/seeds/csta-coding-k2`. Where the kindergarten
 * pack (`coding-k2-fall-2026`) builds unplugged sequencing and device
 * awareness, THIS pack owns loops and debugging: reading and writing
 * repeat blocks (1A-AP-10), finding and fixing bugs by checking one
 * step at a time (1A-AP-14), with precise sequencing (1A-AP-08) as the
 * bridge skill. The arc runs direct instruction → guided practice →
 * formative checks → reteaching → independent practice → transfer →
 * summative evidence.
 *
 * Inline-SVG assets (a repeat block, a bead pattern, a robot square
 * path, a buggy program strip, dance-move cards, a robot-bumps-wall
 * grid) keep the pack self-contained; every asset is checksum-verified
 * by the publish floor. Every activity declares its functioning levels
 * explicitly with authored variants for every low-communication claim.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const REPEAT_BLOCK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 120'><path d='M20 15 h150 a10 10 0 0 1 10 10 v20 h-110 v30 h110 v20 a10 10 0 0 1 -10 10 h-150 a10 10 0 0 1 -10 -10 v-70 a10 10 0 0 1 10 -10 Z' fill='#e67e22' stroke='#a65210' stroke-width='3'/><text x='30' y='40' font-family='sans-serif' font-size='18' fill='#fff'>repeat 4</text><rect x='80' y='50' width='100' height='24' rx='6' fill='#39c' stroke='#147' stroke-width='2'/><text x='100' y='67' font-family='sans-serif' font-size='15' fill='#fff'>hop</text></svg>`;
const BEAD_PATTERN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 60'><line x1='10' y1='30' x2='250' y2='30' stroke='#b8a' stroke-width='3'/><g stroke='#822' stroke-width='2'><circle cx='35' cy='30' r='15' fill='#e23'/><circle cx='115' cy='30' r='15' fill='#e23'/><circle cx='195' cy='30' r='15' fill='#e23'/></g><g stroke='#127' stroke-width='2'><circle cx='75' cy='30' r='15' fill='#36c'/><circle cx='155' cy='30' r='15' fill='#36c'/><circle cx='235' cy='30' r='15' fill='#36c'/></g></svg>`;
const SQUARE_PATH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 160'><g stroke='#2c7' stroke-width='5' stroke-linecap='round'><line x1='40' y1='130' x2='40' y2='40'/><line x1='40' y1='40' x2='130' y2='40'/><line x1='130' y1='40' x2='130' y2='130'/></g><line x1='130' y1='130' x2='40' y2='130' stroke='#aaa' stroke-width='4' stroke-dasharray='8,7'/><g fill='#2c7'><polygon points='40,55 33,70 47,70'/><polygon points='115,40 100,33 100,47'/><polygon points='130,115 123,100 137,100'/></g><rect x='118' y='118' width='26' height='26' rx='5' fill='#39c'/><circle cx='126' cy='127' r='2.5' fill='#fff'/><circle cx='136' cy='127' r='2.5' fill='#fff'/><rect x='124' y='134' width='14' height='3' fill='#fff'/><text x='12' y='20' font-family='sans-serif' font-size='12' fill='#555'>3 sides done...</text></svg>`;
const BUG_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><g fill='#fffbe8' stroke='#c8a05c' stroke-width='2'><rect x='10' y='20' width='80' height='70' rx='8'/><rect x='110' y='20' width='80' height='70' rx='8'/><rect x='210' y='20' width='80' height='70' rx='8'/></g><g fill='#e67e22'><polygon points='50,70 38,52 45,52 45,38 55,38 55,52 62,52'/><polygon points='167,55 149,43 149,50 137,50 137,60 149,60 149,67'/><polygon points='267,55 249,43 249,50 237,50 237,60 249,60 249,67'/></g><g font-family='sans-serif' font-size='13' fill='#036'><text x='14' y='16'>step 1</text><text x='114' y='16'>step 2</text><text x='214' y='16'>step 3</text></g><ellipse cx='172' cy='30' rx='12' ry='9' fill='#e23' stroke='#600' stroke-width='2'/><line x1='172' y1='21' x2='172' y2='39' stroke='#600' stroke-width='2'/><g fill='#600'><circle cx='166' cy='27' r='2'/><circle cx='178' cy='27' r='2'/><circle cx='167' cy='34' r='2'/><circle cx='177' cy='34' r='2'/></g><circle cx='172' cy='19' r='4' fill='#600'/></svg>`;
const DANCE_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 120'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='5' y='5' width='100' height='110' rx='8'/><rect x='115' y='5' width='100' height='110' rx='8'/></g><path d='M35 70 q-2 -25 12 -28 q16 -3 16 12 l0 16 q14 0 14 9 q0 8 -12 8 l-30 0 Z' fill='#c89b5f'/><ellipse cx='48' cy='92' rx='22' ry='6' fill='#ccc'/><g fill='#f2c9a0' stroke='#c8965f' stroke-width='2'><path d='M140 75 q-8 -20 4 -32 q6 -6 10 2 l6 14 Z'/><path d='M190 75 q8 -20 -4 -32 q-6 -6 -10 2 l-6 14 Z'/></g><g stroke='#e6a817' stroke-width='2.5' fill='none'><path d='M158 38 q7 -8 14 0'/><path d='M154 30 q11 -12 22 0'/></g><g font-family='sans-serif' font-size='13' fill='#036' text-anchor='middle'><text x='55' y='110'>stomp</text><text x='165' y='110'>clap</text></g></svg>`;
const GRID_BUMP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 140'><g fill='none' stroke='#999' stroke-width='2'><rect x='10' y='10' width='40' height='40'/><rect x='50' y='10' width='40' height='40'/><rect x='90' y='10' width='40' height='40'/><rect x='10' y='50' width='40' height='40'/><rect x='50' y='50' width='40' height='40'/><rect x='90' y='50' width='40' height='40'/><rect x='10' y='90' width='40' height='40'/><rect x='50' y='90' width='40' height='40'/><rect x='90' y='90' width='40' height='40'/></g><rect x='18' y='98' width='24' height='24' rx='4' fill='#39c'/><circle cx='25' cy='106' r='2.5' fill='#fff'/><circle cx='35' cy='106' r='2.5' fill='#fff'/><rect x='24' y='113' width='12' height='3' fill='#fff'/><polygon points='30,14 34,26 46,26 36,33 40,45 30,38 20,45 24,33 14,26 26,26' fill='#f9c22e' stroke='#d4a017' stroke-width='2'/><path d='M30 95 v-25 q0 -8 -8 -8 h-8' fill='none' stroke='#e23' stroke-width='4'/><g stroke='#e23' stroke-width='3'><line x1='8' y1='54' x2='2' y2='48'/><line x1='8' y1='62' x2='0' y2='62'/><line x1='8' y1='70' x2='2' y2='76'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "coding-1-fall-2026",
  title: "Coding — Grade 1 — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "1",
  skillGraphRefs: ["csta-coding-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Loop and debugging tasks are spoken and shown with block pictures; learners respond by tapping the buggy step, dragging blocks, or saying programs aloud.",
      supports: ["read-aloud prompt audio", "block-picture models beside every program"],
      responseModes: ["selection", "verbal", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Every program is acted out once before the learner answers; loops are counted on fingers together, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: ["acted-out model run before each item", "count-along finger cues", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Loop-reading and bug-finding items accept a single word or a touch; say-the-program tasks accept one word per block so no sentence-level speech is required.",
      supports: ["single-word answer stems", "one-word-per-block voice turns"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by tapping or dragging: buggy steps are tapped, loop blocks are dragged into numbered slots, and program runs animate on screen so no spoken explanation is ever required.",
      supports: ["tap-the-buggy-step overlays", "drag-to-build block slots with animated runs"],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Tasks reduce to facilitator-mediated repetition and fix-it routines with real objects: joining a repeated clap-tap game and requesting 'again', and finding the fallen block in a real tower and putting it back; evidence is observed from the learner's repetition, reach, and repair actions.",
      supports: ["real-object repetition and repair kits mirrored on screen", "facilitator again-and-fix-it script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-repeat-block",
      kind: "inline_svg",
      src: REPEAT_BLOCK_SVG,
      alt: "An orange coding block labeled repeat 4 wrapped around a smaller blue block labeled hop.",
    },
    {
      id: "img-bead-pattern",
      kind: "inline_svg",
      src: BEAD_PATTERN_SVG,
      alt: "A string of six beads in a repeating pattern: red, blue, red, blue, red, blue.",
    },
    {
      id: "img-square-path",
      kind: "inline_svg",
      src: SQUARE_PATH_SVG,
      alt: "A robot drawing a square: three green sides are done with turn arrows, and the fourth side is still a dashed line.",
    },
    {
      id: "img-bug-steps",
      kind: "inline_svg",
      src: BUG_STEPS_SVG,
      alt: "A program strip of three arrow step cards — down, right, right — with a red ladybug sitting on step 2.",
    },
    {
      id: "img-dance-cards",
      kind: "inline_svg",
      src: DANCE_CARDS_SVG,
      alt: "Two dance-move cards: a stomping foot labeled stomp and two clapping hands labeled clap.",
    },
    {
      id: "img-grid-bump",
      kind: "inline_svg",
      src: GRID_BUMP_SVG,
      alt: "A 3-by-3 grid with a blue robot at the bottom-left, a gold star two squares above it, and a red path showing the robot turning left into the wall with a crash mark.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "coding-1-inst-01",
      title: "Loops: say it once, do it again",
      skillId: "csta.1A.AP.10",
      type: "narration",
      phase: "instruction",
      prompt:
        "Watch my robot hop: hop, hop, hop, hop. I could write 'hop' four times... or I could use a LOOP! A loop is a repeat block: I put 'hop' inside and write 'repeat 4' on the outside. Same four hops, but I only wrote 'hop' once. The number on the repeat block tells the robot exactly how many times to do everything inside. Loops save coders a LOT of writing.",
      difficulty: "intro",
      assetRefs: ["img-repeat-block"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hop, hop, hop, hop. Or: repeat 4... hop. Same thing! Count the hops with me: say each number.",
            responseMode: "single_word",
            supports: ["count-along number words accepted", "robot hops highlight with each count"],
          },
          NON_VERBAL: {
            prompt: "Tap the robot once for every hop while the repeat block counts: 1, 2, 3, 4.",
            responseMode: "pointing",
            supports: ["tap-along hop counting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a clap-tap repeat game. Clap the learner's hands together gently four times, counting aloud, then pause with hands open. Observe whether the learner lifts their hands, rocks, or reaches to ask for the pattern AGAIN — asking for 'again' is the seed of a loop.",
            responseMode: "gesture",
            supports: ["repeated clap-tap game with pause-and-wait", "facilitator names the 'again' request aloud"],
          },
        },
      },
    },
    {
      id: "coding-1-inst-02",
      title: "Bugs and how coders fix them",
      skillId: "csta.1A.AP.14",
      type: "narration",
      phase: "instruction",
      prompt:
        "When a program doesn't do what we wanted, the mistake inside is called a BUG — and fixing it is called DEBUGGING. Coders debug the same way every time. RUN the program. WATCH what really happens. FIND the step where it goes wrong — check them one at a time, like a detective. FIX just that step. Then RUN it again to check. See the ladybug sitting on step 2 of my program? That's where mine went wrong!",
      difficulty: "intro",
      assetRefs: ["img-bug-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "A bug is a mistake. Run. Watch. Find. Fix. Run again. Point to the ladybug on the wrong step.",
            responseMode: "pointing",
            supports: ["five step-words shown as icons", "one-word audio chunks"],
          },
          NON_VERBAL: {
            prompt: "The steps light up one at a time. When the wrong step glows red, tap the ladybug on it.",
            responseMode: "pointing",
            supports: ["step-by-step glow trace", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build a three-block tower with one block sticking far out so the tower leans — that block is the 'bug'. Wobble it gently so the learner sees the problem, then observe whether the learner reaches to push the crooked block in or pulls it off and re-stacks it; celebrate the fix together.",
            responseMode: "manipulation",
            supports: ["leaning-tower real-block kit", "facilitator find-and-fix observation script"],
          },
        },
      },
    },
    {
      id: "coding-1-inst-03",
      title: "Robots do exactly what the steps say",
      skillId: "csta.1A.AP.8",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before we hunt bugs, remember the robot rule from kindergarten: a robot does EXACTLY what the steps say — nothing more, nothing less. Look at the grid: I wanted my robot to reach the star, two squares up. But my program said 'forward, turn left, forward' — so the robot went forward once, turned, and CRASH, drove into the wall. The robot wasn't broken. My steps were wrong. That's why the order and the exact words of every step matter.",
      difficulty: "intro",
      assetRefs: ["img-grid-bump"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Robot rule: do exactly the steps. Steps wrong: crash. Point to the star. Point to the crash.",
            responseMode: "pointing",
            supports: ["star and crash mark highlight in turn", "one-phrase audio chunks"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "coding-1-guided-01",
      title: "Turn the hops into a loop",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's do one together. The robot must go: hop, hop, hop, hop. Count the hops on your fingers... four! Which loop does the same job?",
      difficulty: "intro",
      assetRefs: ["img-repeat-block"],
      choices: [
        { id: "r4", label: "Repeat 4 times: hop", correct: true },
        { id: "r2", label: "Repeat 2 times: hop", correct: false },
        { id: "once", label: "Hop one time", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four hops. Which loop? Tap it, or say the number.",
            responseMode: "single_word",
            supports: ["single-word number answer accepted", "hops replay on request"],
          },
        },
      },
    },
    {
      id: "coding-1-guided-02",
      title: "Loop the bead pattern",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Look at the bead string: red, blue, red, blue, red, blue. The part that repeats is 'red bead, blue bead' — and it repeats three times. Which loop builds this exact string?",
      difficulty: "core",
      assetRefs: ["img-bead-pattern"],
      choices: [
        { id: "rb3", label: "Repeat 3 times: red bead, blue bead", correct: true },
        { id: "r6", label: "Repeat 6 times: red bead", correct: false },
        { id: "br3", label: "Repeat 3 times: blue bead, red bead", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the loop card whose beads match the string exactly — red first, then blue.",
            responseMode: "selection",
            supports: ["each loop card previews its bead string", "large answer targets"],
          },
        },
      },
    },
    {
      id: "coding-1-guided-03",
      title: "Find the crash step together",
      skillId: "csta.1A.AP.14",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "The robot was supposed to reach the star, two squares straight up. Its program: step 1 forward, step 2 turn left, step 3 forward. Let's trace it with a finger... it crashed at the turn! Tap the step that caused the bug.",
      difficulty: "core",
      assetRefs: ["img-grid-bump"],
      choices: [
        { id: "s1", label: "Step 1: forward", correct: false },
        { id: "s2", label: "Step 2: turn left", correct: true },
        { id: "s3", label: "Step 3: forward", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Trace the path. Where does it go wrong? Tap that step.",
            responseMode: "pointing",
            supports: ["finger-trace path overlay", "steps named aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Watch the robot replay each step. Tap the step card that makes it crash into the wall.",
            responseMode: "pointing",
            supports: ["step-by-step replay animation", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "coding-1-form-01",
      title: "Check: read the repeat block",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "No help this time. The program says: repeat 5 times — stomp. How many stomps will the robot do?",
      difficulty: "core",
      choices: [
        { id: "five", label: "5 stomps", correct: true },
        { id: "four", label: "4 stomps", correct: false },
        { id: "six", label: "6 stomps", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Repeat 5: stomp. How many stomps? Say the number.",
            responseMode: "single_word",
            supports: ["single-word number answer accepted", "block shown while counting"],
          },
        },
      },
    },
    {
      id: "coding-1-form-02",
      title: "Check: fix the hand-washing bug",
      skillId: "csta.1A.AP.14",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "A robot's hand-washing program says: wet hands, RINSE, scrub with soap. It ends with soapy hands! Where is the bug fix?",
      difficulty: "core",
      choices: [
        { id: "swap", label: "Move the rinse step to the end, after the soap scrub", correct: true },
        { id: "more", label: "Add two more rinse steps at the start", correct: false },
        { id: "remove", label: "Take the soap step out of the program", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "coding-1-form-03",
      title: "Check: pick the right block",
      skillId: "csta.1A.AP.10",
      type: "tap",
      phase: "formative_check",
      prompt: "Your robot must ring a bell ten times. You don't want to write 'ring' ten times! Tap the block that does the job.",
      difficulty: "core",
      assetRefs: ["img-repeat-block"],
      choices: [
        { id: "repeat", label: "The repeat block", correct: true },
        { id: "stop", label: "The stop block", correct: false },
        { id: "sound", label: "The one-ring block", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ten rings. Which block? Tap it.",
            responseMode: "pointing",
            supports: ["blocks named aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the wrap-around orange block — the one that makes things happen again and again.",
            responseMode: "pointing",
            supports: ["large block targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "coding-1-reteach-01",
      title: "Reteach: loop the dance",
      skillId: "csta.1A.AP.10",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's feel a loop in our bodies instead of reading it. Stand up and do this with me: stomp, clap. Again: stomp, clap. One more: stomp, clap. We just did 'repeat 3 times: stomp, clap'! Hold up a finger each time we finish a round — one, two, three fingers. The fingers are the loop counter: they tell us how many times we've done the moves inside.",
      difficulty: "intro",
      assetRefs: ["img-dance-cards"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Copy the dance without words: stomp, clap... stomp, clap... stomp, clap. Hold up fingers to count the rounds.",
            responseMode: "gesture",
            supports: ["animated model repeats each round", "finger-count overlay"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit facing the learner and repeat a two-beat body pattern — pat the table, then clap — slowly, three rounds, guiding the learner's hands. Then stop mid-pattern after a pat and wait. Observe whether the learner claps or moves to complete the round: continuing the pattern shows they feel the repeat.",
            responseMode: "gesture",
            supports: ["pat-clap body-pattern routine", "stop-and-wait completion probe"],
          },
        },
      },
    },
    {
      id: "coding-1-reteach-02",
      title: "Reteach: be a step detective",
      skillId: "csta.1A.AP.14",
      type: "narration",
      phase: "reteach",
      prompt:
        "If a bug is hiding, don't stare at the whole program — check ONE step at a time, slowly. Put your finger on step 1 and act it out. Did it work? Yes — move on. Finger on step 2, act it out. Uh-oh, THAT's where things went wrong — the bug lives there! You never need to fix steps that already work. Detectives check clues one by one, and step detectives check steps one by one.",
      difficulty: "intro",
      assetRefs: ["img-bug-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One step at a time. Finger on step 1: good. Step 2: bad — bug! Point to each step with me.",
            responseMode: "pointing",
            supports: ["steps highlight one at a time", "good/bad audio labels"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "coding-1-ind-01",
      title: "The square that came out a triangle",
      skillId: "csta.1A.AP.14",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "A robot should draw a SQUARE with this program: repeat 3 times — draw a side, turn. But it drew a triangle! Count the sides a square needs. What is the fix?",
      difficulty: "core",
      assetRefs: ["img-square-path"],
      choices: [
        { id: "r4", label: "Change it to repeat 4 times", correct: true },
        { id: "r5", label: "Change it to repeat 5 times", correct: false },
        { id: "longer", label: "Make each side longer", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "A square needs 4 sides. Tap the fix card that previews a finished square.",
            responseMode: "selection",
            supports: ["each fix card previews its drawing", "large answer targets"],
          },
        },
      },
    },
    {
      id: "coding-1-ind-02",
      title: "Loop the dance moves",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "The dance goes: stomp, clap, stomp, clap. Find the part that repeats, then pick the loop that plays the dance exactly.",
      difficulty: "core",
      assetRefs: ["img-dance-cards"],
      choices: [
        { id: "sc2", label: "Repeat 2 times: stomp, clap", correct: true },
        { id: "s4", label: "Repeat 4 times: stomp", correct: false },
        { id: "cs2", label: "Repeat 2 times: clap, stomp", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "coding-1-ind-03",
      title: "Build a loop program",
      skillId: "csta.1A.AP.10",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build a program that makes the robot jump three times using a loop. Drag the blocks into place: the 'repeat 3' block first, the 'jump' block inside it, and the 'stop' block at the end.",
      difficulty: "core",
      assetRefs: ["img-repeat-block"],
      choices: [
        { id: "rep", label: "Repeat 3 block", value: "slot-outer" },
        { id: "jump", label: "Jump block", value: "slot-inside" },
        { id: "stop", label: "Stop block", value: "slot-end" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag: repeat 3... jump inside... stop at the end.",
            responseMode: "manipulation",
            supports: ["blocks speak their name on touch", "one block offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each block to its glowing outline: the big wrap block, the little block inside it, the end block.",
            responseMode: "manipulation",
            supports: ["glowing outline slots with snap assistance", "run animation after each placement"],
          },
        },
      },
    },
    {
      id: "coding-1-ind-04",
      title: "The extra step doesn't belong",
      skillId: "csta.1A.AP.14",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Some bugs are EXTRA steps. The fish-feeding program says: get the fish food, sprinkle the food in, sprinkle a rock in, watch the fish eat. Poor fish! Tap the step that does not belong.",
      difficulty: "stretch",
      choices: [
        { id: "get", label: "Get the fish food", correct: false },
        { id: "food", label: "Sprinkle the food in", correct: false },
        { id: "rock", label: "Sprinkle a rock in", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "One step card would hurt the fish tank. Tap the card with the rock.",
            responseMode: "pointing",
            supports: ["picture icon on each step card", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "coding-1-ind-05",
      title: "Say the loop out loud",
      skillId: "csta.1A.AP.10",
      type: "voice",
      phase: "independent_practice",
      prompt: "Your robot must clap exactly three times. Say the loop instruction a coder would write.",
      expectedAnswer: "repeat 3 times clap|repeat 3 clap|repeat three times clap",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two words: repeat... three... clap. Say them your way.",
            responseMode: "single_word",
            supports: ["word-by-word turns accepted", "block picture shown while speaking"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "coding-1-trans-01",
      title: "Loops in music class",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Loops hide outside of coding too! Think about your favorite song from music class. Which part of a song works like a loop?",
      difficulty: "stretch",
      choices: [
        { id: "chorus", label: "The chorus — you sing it again after every verse", correct: true },
        { id: "title", label: "The title of the song", correct: false },
        { id: "lastnote", label: "The very last note", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "coding-1-trans-02",
      title: "Debug something real",
      skillId: "csta.1A.AP.14",
      type: "voice",
      phase: "transfer",
      prompt:
        "Debugging works on real things, not just robot programs. Tell me about a time something you built or made didn't work — a tower that fell, a drawing that smudged, a zipper that stuck. How did you find the problem, and how did you fix it?",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "problem-identification",
            description: "Locates a specific cause rather than saying 'it broke'",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Describes the failure only ('my tower fell') with no cause.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a cause after prompting ('which block made it fall?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names the specific cause ('the bottom block was crooked').",
              },
            ],
          },
          {
            id: "fix-and-retest",
            description: "Describes a fix and checking that it worked",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No fix described, or 'I threw it away'." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Describes a fix but not trying it again afterward.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Describes the fix AND re-testing ('I straightened it and built again, and it stayed up').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Something broke. One word: what? One word: the fix?",
            responseMode: "single_word",
            supports: ["two single-word turns accepted", "picture menu of common fix-it moments"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "coding-1-summ-01",
      title: "Unroll the loop",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know about loops! The program says: repeat 2 times — forward, forward, turn. Which long list of steps does the robot really do?",
      difficulty: "stretch",
      choices: [
        { id: "full", label: "Forward, forward, turn, forward, forward, turn", correct: true },
        { id: "alt", label: "Forward, turn, forward, turn", correct: false },
        { id: "clumped", label: "Forward, forward, forward, forward, turn, turn", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "loop-expansion",
            description: "Expands the repeat block into its full step list",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a list that ignores the loop body or the count.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks correctly after acting the loop out or one hint about 'the whole inside repeats'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the fully expanded list independently on the first try.",
              },
            ],
          },
          {
            id: "loop-reasoning",
            description: "Explains why the whole body repeats together (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No explanation, or 'I just knew'." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the steps happen twice without mentioning the body staying together.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains that everything inside the block runs in order, then runs again.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the step list whose robot animation matches the loop's animation exactly.",
            responseMode: "selection",
            supports: ["side-by-side run animations", "large answer targets"],
          },
        },
      },
    },
    {
      id: "coding-1-summ-02",
      title: "Find the bug in the letter L",
      skillId: "csta.1A.AP.14",
      type: "tap",
      phase: "summative",
      prompt:
        "Last bug hunt! The robot should draw the letter L: down, down, right. Someone typed: step 1 down, step 2 right, step 3 right. Trace it — that draws a corner too early! Tap the step where the bug lives.",
      difficulty: "core",
      assetRefs: ["img-bug-steps"],
      choices: [
        { id: "l1", label: "Step 1: down", correct: false },
        { id: "l2", label: "Step 2: right", correct: true },
        { id: "l3", label: "Step 3: right", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "bug-location",
            description: "Locates the first step where the program diverges from the goal",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Taps a step at random or says the robot is broken.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Finds the buggy step after tracing with support or a second look.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Traces independently and taps the exact diverging step first try.",
              },
            ],
          },
          {
            id: "fix-statement",
            description: "States the fix for the located bug (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say what the step should be." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the step is wrong but names the fix only with prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States the fix precisely ('step 2 should be down, not right').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Watch the robot draw. When the line goes the wrong way, tap the step card that did it.",
            responseMode: "pointing",
            supports: ["step-by-step drawing replay", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "coding-1-summ-03",
      title: "Teach the debugging recipe",
      skillId: "csta.1A.AP.14",
      type: "voice",
      phase: "summative",
      prompt:
        "Your friend's robot program isn't working and they're about to give up. Teach them your whole debugging recipe — every step a coder takes, in order, from running the program to knowing the bug is really gone.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "recipe-completeness",
            description: "Includes the core debugging moves: run, watch, find the step, fix, run again",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Offers a single move ('just fix it') or advice unrelated to the steps.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Includes finding and fixing, but skips re-running to check.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Includes all five moves, ending with running it again to confirm.",
              },
            ],
          },
          {
            id: "one-step-at-a-time",
            description: "Communicates checking steps one at a time rather than guessing",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Suggests rewriting everything or guessing randomly.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mentions looking at the steps but not checking them in order.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explicitly says to check each step in order until the wrong one is found.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Debug recipe, one word each: run... watch... find... fix... run. Say the words in order.",
            responseMode: "single_word",
            supports: ["five single-word turns accepted", "recipe icons shown in order"],
          },
        },
      },
    },
  ],
};

export const coding1Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["csta.1A.AP.8", "csta.1A.AP.10", "csta.1A.AP.14"],
  releaseNotes:
    "Version 2.0.0: replaces the 5-item placeholder with a complete grade-1 coding sequence (21 activities: instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) focused on loops (1A-AP-10) and debugging (1A-AP-14) with precise sequencing (1A-AP-08) as the bridge — a deliberately distinct emphasis from the kindergarten unplugged pack. Includes explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});
