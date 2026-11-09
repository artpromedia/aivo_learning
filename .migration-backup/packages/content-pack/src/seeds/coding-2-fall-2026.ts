/**
 * Coding, Grade 2 — Fall 2026.
 *
 * Complete authored instructional sequence for the `pixel` coding tutor,
 * anchored on CSTA Level-1A skills from
 * `@aivo/skill-graphs/seeds/csta-coding-k2`. Where the K and grade-1 packs
 * introduce plain step-following and robot-grid moves, this grade-2 arc
 * emphasizes EVENTS (what starts a program), CONDITIONALS in plain
 * IF-THEN language, DECOMPOSITION of big jobs into small steps, loops,
 * and debugging: direct instruction → guided practice → formative checks
 * → reteaching → independent practice → transfer → summative evidence.
 *
 * Inline-SVG assets (event blocks, an IF-THEN diagram, arrow-tile
 * programs, a bee garden maze, a repeat block, everyday devices) keep the
 * pack self-contained; every asset is checksum-verified by the publish
 * floor. Every activity declares its functioning levels explicitly, and
 * every LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an authored
 * variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const EVENT_BLOCKS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 115'><rect x='10' y='8' width='170' height='32' rx='8' fill='#f5b301' stroke='#8a6400' stroke-width='2'/><text x='95' y='29' font-size='13' text-anchor='middle' fill='#402f00'>WHEN space key pressed</text><line x1='95' y1='40' x2='95' y2='62' stroke='#555' stroke-width='3'/><polygon points='87,60 95,72 103,60' fill='#555'/><rect x='10' y='74' width='170' height='32' rx='6' fill='#3b7dd8' stroke='#173f78' stroke-width='2'/><text x='95' y='95' font-size='13' text-anchor='middle' fill='#fff'>character JUMPS up</text></svg>`;
const IF_THEN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 115'><ellipse cx='45' cy='30' rx='28' ry='15' fill='#9aa7b8'/><line x1='32' y1='48' x2='28' y2='58' stroke='#4a7dbf' stroke-width='3'/><line x1='45' y1='48' x2='41' y2='58' stroke='#4a7dbf' stroke-width='3'/><line x1='58' y1='48' x2='54' y2='58' stroke='#4a7dbf' stroke-width='3'/><polygon points='150,15 195,50 150,85 105,50' fill='#ffd76e' stroke='#8a6400' stroke-width='2'/><text x='150' y='54' font-size='13' text-anchor='middle' fill='#402f00'>IF raining?</text><line x1='195' y1='50' x2='230' y2='30' stroke='#2e7d32' stroke-width='3'/><polygon points='226,24 238,26 230,36' fill='#2e7d32'/><text x='205' y='24' font-size='11' fill='#2e7d32'>YES</text><path d='M245 42 Q265 22 285 42 Z' fill='#c0392b'/><line x1='265' y1='42' x2='265' y2='62' stroke='#7b241c' stroke-width='3'/><line x1='195' y1='55' x2='230' y2='80' stroke='#b26a1b' stroke-width='3'/><polygon points='226,74 238,84 228,88' fill='#b26a1b'/><text x='203' y='83' font-size='11' fill='#b26a1b'>NO</text><circle cx='262' cy='95' r='11' fill='#ffcc33'/><line x1='262' y1='78' x2='262' y2='84' stroke='#ffcc33' stroke-width='3'/><line x1='246' y1='95' x2='252' y2='95' stroke='#ffcc33' stroke-width='3'/><line x1='272' y1='95' x2='278' y2='95' stroke='#ffcc33' stroke-width='3'/></svg>`;
const ARROW_TILES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 70'><g fill='#eef4ff' stroke='#33699c' stroke-width='2'><rect x='5' y='7' width='55' height='55' rx='8'/><rect x='65' y='7' width='55' height='55' rx='8'/><rect x='125' y='7' width='55' height='55' rx='8'/><rect x='185' y='7' width='55' height='55' rx='8'/></g><g stroke='#1d4e79' stroke-width='5' fill='#1d4e79'><line x1='15' y1='34' x2='40' y2='34'/><polygon points='40,26 54,34 40,42'/><line x1='75' y1='34' x2='100' y2='34'/><polygon points='100,26 114,34 100,42'/><line x1='152' y1='52' x2='152' y2='28'/><polygon points='144,28 152,14 160,28'/><line x1='195' y1='34' x2='220' y2='34'/><polygon points='220,26 234,34 220,42'/></g></svg>`;
const BEE_MAZE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 190 190'><rect x='5' y='5' width='180' height='180' fill='#f2fbe9' stroke='#7fa65a' stroke-width='2'/><g stroke='#a9c98a' stroke-width='2'><line x1='65' y1='5' x2='65' y2='185'/><line x1='125' y1='5' x2='125' y2='185'/><line x1='5' y1='65' x2='185' y2='65'/><line x1='5' y1='125' x2='185' y2='125'/></g><polygon points='78,110 95,78 115,88 112,115 84,118' fill='#8d8d8d' stroke='#5c5c5c' stroke-width='2'/><ellipse cx='26' cy='144' rx='8' ry='5' fill='#dff1ff' stroke='#9ac6e8'/><ellipse cx='44' cy='144' rx='8' ry='5' fill='#dff1ff' stroke='#9ac6e8'/><circle cx='35' cy='155' r='12' fill='#ffcc33' stroke='#a87b00' stroke-width='2'/><line x1='27' y1='150' x2='43' y2='150' stroke='#3d2b00' stroke-width='3'/><line x1='26' y1='159' x2='44' y2='159' stroke='#3d2b00' stroke-width='3'/><g fill='#f79ac0'><circle cx='155' cy='22' r='9'/><circle cx='155' cy='48' r='9'/><circle cx='142' cy='35' r='9'/><circle cx='168' cy='35' r='9'/></g><circle cx='155' cy='35' r='7' fill='#e91e63'/></svg>`;
const BUGGY_PROGRAM_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 125'><g fill='#f79ac0'><circle cx='212' cy='12' r='7'/><circle cx='212' cy='32' r='7'/><circle cx='202' cy='22' r='7'/><circle cx='222' cy='22' r='7'/></g><circle cx='212' cy='22' r='5' fill='#e91e63'/><g fill='#eef4ff' stroke='#33699c' stroke-width='2'><rect x='5' y='62' width='55' height='55' rx='8'/><rect x='65' y='62' width='55' height='55' rx='8'/><rect x='125' y='62' width='55' height='55' rx='8'/></g><g stroke='#1d4e79' stroke-width='5' fill='#1d4e79'><line x1='15' y1='89' x2='40' y2='89'/><polygon points='40,81 54,89 40,97'/><line x1='75' y1='89' x2='100' y2='89'/><polygon points='100,81 114,89 100,97'/><line x1='152' y1='72' x2='152' y2='97'/><polygon points='144,97 152,111 160,97'/></g></svg>`;
const REPEAT_BLOCK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 95'><rect x='5' y='5' width='210' height='85' rx='12' fill='#ff9f43' stroke='#a55f13' stroke-width='3'/><text x='110' y='27' font-size='14' text-anchor='middle' fill='#4a2800'>REPEAT 3 TIMES</text><g fill='#fff' stroke='#33699c' stroke-width='2'><rect x='38' y='38' width='42' height='42' rx='6'/><rect x='128' y='38' width='42' height='42' rx='6'/></g><g stroke='#1d4e79' stroke-width='4' fill='#1d4e79'><line x1='45' y1='59' x2='62' y2='59'/><polygon points='62,53 73,59 62,65'/><line x1='149' y1='72' x2='149' y2='54'/><polygon points='143,54 149,44 155,54'/></g></svg>`;
const DEVICES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 95'><rect x='12' y='12' width='62' height='70' rx='8' fill='#3d4451' stroke='#22262e' stroke-width='2'/><rect x='19' y='19' width='48' height='48' fill='#9ecfff'/><circle cx='43' cy='75' r='3' fill='#c9d1dd'/><circle cx='118' cy='24' r='7' fill='#8a5a2b'/><circle cx='146' cy='24' r='7' fill='#8a5a2b'/><circle cx='132' cy='38' r='17' fill='#b5651d'/><circle cx='126' cy='34' r='2.5' fill='#2c1600'/><circle cx='138' cy='34' r='2.5' fill='#2c1600'/><ellipse cx='132' cy='45' rx='5' ry='3.5' fill='#7a4413'/><ellipse cx='132' cy='68' rx='19' ry='15' fill='#b5651d'/><ellipse cx='132' cy='70' rx='9' ry='8' fill='#e0b085'/><rect x='192' y='20' width='52' height='62' rx='4' fill='#2e86c1' stroke='#1a4f73' stroke-width='2'/><rect x='192' y='20' width='9' height='62' fill='#1a4f73'/><rect x='208' y='32' width='30' height='5' fill='#eaf4fb'/><rect x='208' y='44' width='30' height='5' fill='#eaf4fb'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "coding-2-fall-2026",
  title: "Coding — Grade 2 — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "2",
  skillGraphRefs: ["csta-coding-k2"],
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
        "Full spoken and written prompts with block-and-tile visuals; learners respond by selecting, speaking, dragging program tiles, or drawing programs without additional scaffolds.",
      supports: ["read-aloud prompt audio", "program tiles animate their effect on request"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Prompts are chunked to one coding idea at a time with a worked example before each practice item; programs stay at four tiles or fewer, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: ["worked example before each item", "reduced tile and choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Event, loop, and debugging items accept a single word or a touch: prompts are re-authored to ask for one word ('four', 'down') or a tap on the tile instead of an explanation.",
      supports: ["single-word answer stems", "tap-the-tile answering"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping blocks, dragging tiles, or pointing at the buggy step; program evidence comes from arranging tiles and triggering events by touch, never from speech.",
      supports: ["drag-and-snap tile boards", "tap-to-trigger event blocks"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real-object cause-and-effect and sequencing: the facilitator presents a big-button switch toy, printed arrow cards, and a toy bee on a floor mat; program understanding is observed from the learner pressing the switch, placing cards, or moving the bee one square per card.",
      supports: ["switch-toy and arrow-card kit mirrored on screen", "facilitator co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-event-blocks",
      kind: "inline_svg",
      src: EVENT_BLOCKS_SVG,
      alt: "Two program blocks: a yellow event block reading WHEN space key pressed, with an arrow down to a blue action block reading character JUMPS up.",
    },
    {
      id: "img-if-then",
      kind: "inline_svg",
      src: IF_THEN_SVG,
      alt: "An IF-THEN diagram: a rain cloud, a diamond asking IF raining?, a YES arrow leading to an umbrella, and a NO arrow leading to a sun.",
    },
    {
      id: "img-arrow-tiles",
      kind: "inline_svg",
      src: ARROW_TILES_SVG,
      alt: "A program strip of four arrow tiles reading right, right, up, right.",
    },
    {
      id: "img-bee-maze",
      kind: "inline_svg",
      src: BEE_MAZE_SVG,
      alt: "A three-by-three garden grid with a striped bee in the bottom-left square, a gray rock in the middle square, and a pink flower in the top-right square.",
    },
    {
      id: "img-buggy-program",
      kind: "inline_svg",
      src: BUGGY_PROGRAM_SVG,
      alt: "A three-tile program strip reading right, right, down, while the pink flower goal sits up and to the right of the strip.",
    },
    {
      id: "img-repeat-block",
      kind: "inline_svg",
      src: REPEAT_BLOCK_SVG,
      alt: "An orange REPEAT 3 TIMES block containing two tiles: move right and move up.",
    },
    {
      id: "img-devices",
      kind: "inline_svg",
      src: DEVICES_SVG,
      alt: "Three objects in a row: a tablet with a bright screen, a brown teddy bear, and a closed blue storybook.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "coding-2-inst-01",
      title: "Big jobs become small steps",
      skillId: "csta.1A.AP.8",
      type: "narration",
      phase: "instruction",
      prompt:
        "Coders have a superpower called DECOMPOSING: breaking one big job into small steps. Look at the bee's garden. 'Fly to the flower' is too big for a computer — so we chop it up: go right, go right, go up around the rock, go right. Small steps in the right order make the big job happen!",
      difficulty: "intro",
      assetRefs: ["img-bee-maze"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Big job: bee to flower. Small steps: right, right, up, right. Point to each square as the bee moves.",
            responseMode: "pointing",
            supports: ["one step spoken at a time", "the bee's next square glows"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the bee move one square at a time. Tap the square that lights up after each step.",
            responseMode: "pointing",
            supports: ["tap-along square highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay a floor mat of large squares with a toy bee and a felt flower. Move the bee one square each time the screen counts a step, guiding the learner's hand to slide it, and pause for the learner to reach or push the bee forward.",
            responseMode: "manipulation",
            supports: ["floor mat with toy bee kit", "facilitator co-engagement script"],
          },
        },
      },
    },
    {
      id: "coding-2-inst-02",
      title: "Events wake programs up",
      skillId: "csta.1A.AP.10",
      type: "narration",
      phase: "instruction",
      prompt:
        "A program waits quietly until an EVENT wakes it up. An event is the signal that starts the code — pressing the space key, clicking the green flag, tapping the screen. Read the blocks: WHEN the space key is pressed, the character jumps. No key press, no jump. The event always comes first!",
      difficulty: "intro",
      assetRefs: ["img-event-blocks"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Press key — program starts. That signal is an EVENT. Point to the yellow event block.",
            responseMode: "pointing",
            supports: ["blocks highlight as they are named", "one-idea-at-a-time audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the yellow block to press the key and watch the character jump.",
            responseMode: "pointing",
            supports: ["tap-to-trigger event block", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "coding-2-inst-03",
      title: "IF-THEN: programs that decide",
      skillId: "csta.1A.AP.10",
      type: "narration",
      phase: "instruction",
      prompt:
        "Programs can make choices with IF and THEN. Follow the diagram: IF it is raining, THEN the character opens the umbrella. If it is NOT raining, the umbrella stays closed and the sun path runs instead. The IF part is a question; the THEN part only happens when the answer is yes.",
      difficulty: "intro",
      assetRefs: ["img-if-then"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "coding-2-guided-01",
      title: "Find the starting block",
      skillId: "csta.1A.AP.10",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's build a program together. Every program needs its wake-up signal first. Tap the block that STARTS the program.",
      difficulty: "intro",
      assetRefs: ["img-event-blocks"],
      choices: [
        { id: "event", label: "WHEN space key pressed", correct: true },
        { id: "move", label: "Move two steps", correct: false },
        { id: "sound", label: "Play a pop sound", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the block that starts the program.",
            responseMode: "pointing",
            supports: ["block names spoken on touch", "one-line prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the yellow WHEN block — the one that wakes the program up.",
            responseMode: "selection",
            supports: ["large block targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a big-button switch connected to a spinning toy. Invite the learner to press the button and watch the toy start; the press IS the event. Accept a press, reach, or sustained touch as the response.",
            responseMode: "manipulation",
            supports: ["big-button switch toy", "cause-and-effect observation protocol"],
          },
        },
      },
    },
    {
      id: "coding-2-guided-02",
      title: "Program the bee together",
      skillId: "csta.1A.AP.8",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Let's decompose the bee's trip together. Drag the arrow tiles into the program slots in order: right, right, up, then right — so the bee goes around the rock to the flower.",
      difficulty: "core",
      assetRefs: ["img-bee-maze", "img-arrow-tiles"],
      choices: [
        { id: "t1", label: "Right arrow tile", value: "slot-1" },
        { id: "t2", label: "Second right arrow tile", value: "slot-2" },
        { id: "t3", label: "Up arrow tile", value: "slot-3" },
        { id: "t4", label: "Last right arrow tile", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag the tiles: right, right, up, right.",
            responseMode: "manipulation",
            supports: ["slots speak their number on touch", "one tile offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each arrow tile into the next empty slot. The bee moves after every tile.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "bee animates each placed tile"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner large printed arrow cards one at a time. Place each card on the floor-mat path, then help the learner move the toy bee one square to match the card just placed.",
            responseMode: "manipulation",
            supports: ["printed arrow-card kit", "hand-over-hand card placement with fading prompts"],
          },
        },
      },
    },
    {
      id: "coding-2-guided-03",
      title: "Read the IF-THEN together",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Look at the diagram with me. The rule is: IF it is raining, THEN open the umbrella. Today the sun is out and there is no rain. What does the character do?",
      difficulty: "core",
      assetRefs: ["img-if-then"],
      choices: [
        { id: "c1", label: "Nothing with the umbrella — the IF is only true when it rains", correct: true },
        { id: "c2", label: "Opens the umbrella anyway, just in case", correct: false },
        { id: "c3", label: "Makes it start raining so the rule can run", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "coding-2-form-01",
      title: "Check: count the loop moves",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Now you try on your own. The orange block says REPEAT 3 TIMES, and inside it are two tiles: move right, move up. How many moves does the program make in all?",
      difficulty: "core",
      assetRefs: ["img-repeat-block"],
      choices: [
        { id: "c1", label: "6 moves", correct: true },
        { id: "c2", label: "3 moves", correct: false },
        { id: "c3", label: "2 moves", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the repeat block to run it. Count the moves you see, then tap the number.",
            responseMode: "selection",
            supports: ["tap-to-run loop animation", "large answer targets"],
          },
        },
      },
    },
    {
      id: "coding-2-form-02",
      title: "Check: find the bug",
      skillId: "csta.1A.AP.14",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The bee should end up TWO squares right and ONE square up, where the flower is. The program reads: right, right, down. The bee misses the flower! Which tile is the bug?",
      difficulty: "core",
      assetRefs: ["img-buggy-program"],
      choices: [
        { id: "c1", label: "The third tile — down should be up", correct: true },
        { id: "c2", label: "The first tile — the bee never needs to go right", correct: false },
        { id: "c3", label: "No tile is wrong — the flower should move instead", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One tile is wrong. Tap it.",
            responseMode: "pointing",
            supports: ["tiles replay their move on touch", "one-line prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Watch the bee follow each tile. Tap the tile that sends it the wrong way.",
            responseMode: "pointing",
            supports: ["step-by-step replay animation", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "coding-2-form-03",
      title: "Check: say the repeat count",
      skillId: "csta.1A.AP.10",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Listen to this program: REPEAT 4 TIMES — stomp your feet. If you run it, how many stomps happen? Say the number.",
      expectedAnswer: "four|4|four stomps|4 stomps",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Repeat 4 times: stomp. How many stomps? Say one number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "coding-2-reteach-01",
      title: "Reteach: be a program detective",
      skillId: "csta.1A.AP.14",
      type: "narration",
      phase: "reteach",
      prompt:
        "When a program goes wrong, don't guess — be a detective! First say out loud what SHOULD happen: the bee reaches the flower. Then put your finger on tile one and walk the path square by square. The first tile where your finger goes somewhere the bee should not go — that's your bug. Fix only that tile and walk it again.",
      difficulty: "intro",
      assetRefs: ["img-buggy-program"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Finger on tile one. Walk each tile. Point where the path goes wrong.",
            responseMode: "pointing",
            supports: ["slowed tile-by-tile pacing", "path draws as the finger moves"],
          },
          NON_VERBAL: {
            prompt: "Trace the path with your finger, one tile at a time. Stop and tap where it goes wrong.",
            responseMode: "pointing",
            supports: ["finger-trace path drawing", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "coding-2-reteach-02",
      title: "Reteach: chop the job smaller",
      skillId: "csta.1A.AP.8",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's slow down and decompose a different job. 'Feed the class fish' is too big for one instruction. Which list chops it into small steps a helper robot could follow?",
      difficulty: "intro",
      choices: [
        { id: "c1", label: "Get the food jar, shake in one pinch, close the jar", correct: true },
        { id: "c2", label: "Shout 'eat, fish!' at the tank", correct: false },
        { id: "c3", label: "Feed the fish, feed the fish, feed the fish", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "coding-2-ind-01",
      title: "Program a new garden path",
      skillId: "csta.1A.AP.8",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "All by yourself now: the bee starts at the bottom-left again, but this time fly UP the left side first. Drag tiles into the slots in this order: up, up, right, right.",
      difficulty: "core",
      assetRefs: ["img-bee-maze"],
      choices: [
        { id: "t1", label: "Up arrow tile", value: "slot-1" },
        { id: "t2", label: "Second up arrow tile", value: "slot-2" },
        { id: "t3", label: "Right arrow tile", value: "slot-3" },
        { id: "t4", label: "Second right arrow tile", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the tiles so the bee flies up, up, right, right to the flower.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "bee animates each placed tile"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place the toy bee on the floor mat's bottom-left square. Offer arrow cards and invite the learner to move the bee along a new path to the felt flower, one square per card you name.",
            responseMode: "manipulation",
            supports: ["floor mat with toy bee kit", "one-card-at-a-time presentation"],
          },
        },
      },
    },
    {
      id: "coding-2-ind-02",
      title: "What makes the drum play?",
      skillId: "csta.1A.AP.10",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "In your music game, the drum sound plays WHEN you tap the screen. You watch the screen without touching it. Why is the drum silent?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "The tap event never happened, so the code never started", correct: true },
        { id: "c2", label: "The drum is deciding on its own when to play", correct: false },
        { id: "c3", label: "Watching the screen quietly uses up the sound", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The drum plays WHEN you tap. No tap — why silent? Tap the best answer.",
            responseMode: "selection",
            supports: ["answers read aloud on touch", "reduced choice set of two"],
          },
        },
      },
    },
    {
      id: "coding-2-ind-03",
      title: "Which one is a computer?",
      skillId: "csta.1A.CS.1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Events need a computer to listen for them. Look at the three objects. Tap the one that has a computer inside listening for your taps.",
      difficulty: "core",
      assetRefs: ["img-devices"],
      choices: [
        { id: "tablet", label: "The tablet", correct: true },
        { id: "teddy", label: "The teddy bear", correct: false },
        { id: "book", label: "The storybook", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the computer.",
            responseMode: "pointing",
            supports: ["object names spoken on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the object with a computer inside.",
            responseMode: "pointing",
            supports: ["large object targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "coding-2-ind-04",
      title: "Mia's mixed-up cat",
      skillId: "csta.1A.AP.14",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Mia's program says: WHEN the cat is clicked, play the MEOW sound. Mia clicks the cat and hears a BARK instead. Where is the bug hiding?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "In the sound block — it is set to the wrong sound", correct: true },
        { id: "c2", label: "In the event block — clicking must be broken", correct: false },
        { id: "c3", label: "There is no bug — some cats just bark", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "coding-2-ind-05",
      title: "Decompose watering a plant",
      skillId: "csta.1A.AP.8",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "A helper robot must water the classroom plant, but it only understands small steps. Say the small steps in order, starting from picking up the watering can.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "step-order",
            description: "Steps are given in a workable order",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Steps are out of order or would fail (e.g. pours before filling the can).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Steps mostly work; one step is out of order and self-corrected with a prompt.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All steps are in a workable order on the first telling.",
              },
            ],
          },
          {
            id: "step-size",
            description: "Job is broken into small, single-action steps",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Restates the big job ('water the plant') without breaking it apart.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives two small steps but bundles the rest into one big step.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Gives three or more single-action steps (pick up can, fill it, pour a little).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Robot waters the plant. Say step one — one or two words is great.",
            responseMode: "single_word",
            supports: ["one-step-at-a-time prompting", "picture strip of the routine to point at"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "coding-2-trans-01",
      title: "Decomposing at home",
      skillId: "csta.1A.AP.8",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "No screens now — just your coder brain at home. Your family is packing for a beach trip, and it feels like one giant job. What is the best coder move?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "Split it into small jobs — towels, snacks, toys — and do them one by one", correct: true },
        { id: "c2", label: "Stuff everything into one bag all at once", correct: false },
        { id: "c3", label: "Wait in the car until the packing finishes itself", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "coding-2-trans-02",
      title: "Computers helping your family",
      skillId: "csta.1A.IC.18",
      type: "voice",
      phase: "transfer",
      prompt:
        "Think about the computers hiding in your home — a phone, a tablet, maybe the washing machine. Tell me one way a computer helps someone in your family, and one rule that keeps you safe or kind when using it.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "help-example",
            description: "Names a real way a computing device helps a person",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names a device but not something it helps a person do.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a help ('grandma video calls us') with adult prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a device and the specific help it gives someone.",
              },
            ],
          },
          {
            id: "responsible-use",
            description: "States a safety or kindness rule for technology use",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No rule given, or the rule is unrelated to technology." },
              {
                score: 2,
                label: "Developing",
                descriptor: "States a rule ('ask before downloading') when prompted with an example.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously states a clear safety or kindness rule and who it protects.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "coding-2-summ-01",
      title: "Build the whole program",
      skillId: "csta.1A.AP.10",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show everything you know! Build the celebration program in order: first the block that starts it, then the block that repeats the dance moves, then the block that plays the cheer. Drag each block into its slot.",
      difficulty: "core",
      assetRefs: ["img-event-blocks", "img-repeat-block"],
      choices: [
        { id: "b1", label: "WHEN green flag clicked", value: "slot-first" },
        { id: "b2", label: "REPEAT 2 TIMES: wiggle, spin", value: "slot-middle" },
        { id: "b3", label: "Play the cheer sound", value: "slot-last" },
      ],
      rubric: {
        criteria: [
          {
            id: "event-first",
            description: "Places the event block at the start of the program",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Program starts with an action or sound block; event is missing or buried.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Places the event first after one hint about what wakes the program up.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Places the event block first, unaided, on the first attempt.",
              },
            ],
          },
          {
            id: "sequence-logic",
            description: "Orders the remaining blocks so the program runs as described",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Blocks placed in an order that would not produce the described program.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Correct order reached after one swap or self-correction.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Repeat block then cheer sound placed correctly on the first attempt.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the three blocks into order: the WHEN block, the REPEAT block, the sound block.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "each placed block plays its effect"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: line up the switch button, a spin-toy, and a bell. Invite the learner to press the button; help them notice the toy spins, then ring the bell together. Observe whether the learner presses the button first on a second try.",
            responseMode: "manipulation",
            supports: ["switch-toy and bell kit", "first-the-button observation protocol"],
          },
        },
      },
    },
    {
      id: "coding-2-summ-02",
      title: "Fix the dance program",
      skillId: "csta.1A.AP.14",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last bug hunt! The dance program should make the robot clap, spin, then bow. When it runs, the robot claps and bows but never spins. Which fix repairs the program?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "Add the spin step between clap and bow", correct: true },
        { id: "c2", label: "Delete the bow so the mistake is hidden", correct: false },
        { id: "c3", label: "Run the program louder so it tries harder", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "bug-location",
            description: "Identifies what is missing or wrong by comparing plan to behavior",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names a block that is not involved, or says nothing is wrong.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Notices the spin never happens after replaying the program once with support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States unaided that the spin step is missing between clap and bow.",
              },
            ],
          },
          {
            id: "fix-choice",
            description: "Chooses a fix that changes the program, not the goal",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a fix that deletes wanted behavior or changes nothing.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the right fix after eliminating one wrong option aloud.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the smallest fix that restores the planned dance on the first try.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "coding-2-summ-03",
      title: "Design your own arrow program",
      skillId: "csta.1A.AP.8",
      type: "draw",
      phase: "summative",
      prompt:
        "Be the game designer! Draw your own program of at least three arrow tiles that takes the bee from the bottom-left square to the flower — then draw the path the bee will fly so we can check your program works.",
      difficulty: "stretch",
      assetRefs: ["img-bee-maze"],
      rubric: {
        criteria: [
          {
            id: "program-completeness",
            description: "Drawn program has ordered, single-step arrow tiles",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws a picture of the bee or flower but no ordered tiles.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Draws two ordered tiles; the rest of the trip is missing or bundled.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Draws three or more ordered tiles, one move each, left to right.",
              },
            ],
          },
          {
            id: "path-match",
            description: "Drawn path matches what the drawn tiles would do",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Path and tiles disagree everywhere or the path crosses the rock.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Path matches the tiles except for one square.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Path matches every tile and reaches the flower around the rock.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag arrow stickers into a row to build your program, then trace the bee's path on the grid with your finger.",
            responseMode: "manipulation",
            supports: ["arrow-sticker palette replaces freehand drawing", "finger-trace path drawing"],
          },
        },
      },
    },
  ],
};

export const coding2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["csta.1A.CS.1", "csta.1A.AP.8", "csta.1A.AP.10", "csta.1A.AP.14", "csta.1A.IC.18"],
  releaseNotes:
    "Version 2.0.0: replaces the 5-item placeholder with a complete grade-2 instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) emphasizing events, plain-language conditionals, decomposition, loops, and debugging; adds explicit five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and seven checksum-verified inline-SVG assets.",
});
